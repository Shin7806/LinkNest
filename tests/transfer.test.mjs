import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { addLinks, emptyLibrary, validateLibrary } from "../src/model.mjs";
import { backupHealth, exportBookmarks, importBookmarks, isVideoLink, mergeLibraries, parseBookmarks } from "../src/transfer.mjs";
import { libraryChannel, openLibraryDB, readLibrary, readRawLibrary, readRecovery, setAsideLibrary, updateLibrary, writeLibrary } from "../src/storage.mjs";
import { enqueue, loadQueue, moveInQueue, saveQueue } from "../src/queue.mjs";
import { filterVideos, matchingMoment, videoMatches, EMPTY_FILTER } from "../src/library-search.mjs";
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

test("exported bookmarks import back with folders, tags, titles and notes", () => {
  let s = { ...emptyLibrary(), folders: [{ id: "a", name: "Wood & <craft>", parentId: null }, { id: "b", name: "Hinges", parentId: "a" }] };
  s = addLinks(s, [YT], "b").state;
  Object.assign(s.videos[0], { title: 'Say "hi" & more', tags: ["wood", "how to"], note: "Great part" });
  const html = exportBookmarks(s);
  assert.equal(html.includes("<craft>"), false);
  const result = importBookmarks(emptyLibrary(), parseBookmarks(html, "bookmarks.html"));
  assert.equal(result.added, 1);
  const [video] = result.state.videos, folder = result.state.folders.find((f) => f.id === video.folderId);
  assert.deepEqual([video.title, video.tags, video.note, folder.name, result.state.folders.length], ['Say "hi" & more', ["wood", "how to"], "Great part", "Hinges", 2]);
  assert.equal(importBookmarks(result.state, parseBookmarks(html)).duplicates, 1);
  validateLibrary(result.state);
});
test("CSV and plain text imports handle quoting, missing columns and unsafe links", () => {
  const items = parseBookmarks('title,url,folder,tags\r\n"One, ""two""",' + YT + ',A/B,"x,y"\r\nBad,javascript:alert(1),,\r\n', "export.csv");
  const result = importBookmarks(emptyLibrary(), items);
  assert.deepEqual([result.added, result.invalid, result.state.videos[0].title, result.state.folders.map((f) => f.name)], [1, 1, 'One, "two"', ["A", "B"]]);
  assert.throws(() => parseBookmarks("a,b\n1,2", "x.csv"), /URL or Link/);
  assert.throws(() => parseBookmarks("nothing here"), /No links/);
  assert.equal(parseBookmarks(`see ${YT}, and https://example.com/a.`).length, 2);
  assert.deepEqual([{ url: YT }, { url: "https://example.com/a" }, { url: "ftp://x" }].map(isVideoLink), [true, false, false]);
});
test("merging a backup adds and enriches without overwriting this device", () => {
  const local = addLinks({ ...emptyLibrary(), folders: [{ id: "x", name: "Films", parentId: null }] }, [YT], "x").state;
  Object.assign(local.videos[0], { title: "My title", note: "mine", customTitle: true, tags: ["a"] });
  const other = addLinks({ ...emptyLibrary(), folders: [{ id: "y", name: "films", parentId: null }, { id: "z", name: "New", parentId: "y" }] }, [YT, "https://example.com/a.mp4"], "z").state;
  Object.assign(other.videos[0], { note: "theirs", tags: ["b"], moments: [{ time: 9, text: "m" }] });
  other.profile.name = "Other";
  const merged = mergeLibraries(validateLibrary(local), validateLibrary(other));
  assert.deepEqual([merged.added, merged.updated, merged.unchanged, merged.folders], [1, 1, 0, 1]);
  const mine = merged.state.videos[0];
  assert.deepEqual([mine.title, mine.note, mine.tags, mine.moments.length, mine.folderId], ["My title", "mine", ["a", "b"], 1, "x"]);
  assert.equal(merged.state.profile.name, "Your space");
  assert.equal(merged.state.folders.find((f) => f.name === "New").parentId, "x");
  const twice = mergeLibraries(merged.state, validateLibrary(other));
  assert.deepEqual([twice.added, twice.updated, twice.folders], [0, 0, 0]);
});
test("replacing a library keeps a recovery copy in the same transaction", async () => {
  const db = await openLibraryDB("recovery-test");
  await writeLibrary(db, addLinks(emptyLibrary(), [YT]).state);
  await updateLibrary(db, (s) => s);
  assert.equal(await readRecovery(db), null);
  await assert.rejects(updateLibrary(db, () => ({ version: 9 }), { recovery: "x" }));
  assert.equal(await readRecovery(db), null);
  await updateLibrary(db, () => emptyLibrary(), { recovery: "Restored a backup" });
  const saved = await readRecovery(db);
  assert.deepEqual([saved.library.videos.length, saved.reason, (await readLibrary(db)).videos.length], [1, "Restored a backup", 0]);
  db.close();
});
test("a damaged record can be read raw and set aside without being destroyed", async () => {
  const db = await openLibraryDB("damaged-test");
  await new Promise((done) => { const tx = db.transaction("library", "readwrite"); tx.objectStore("library").put({ version: 1, videos: "broken" }, "current"); tx.oncomplete = done; });
  await assert.rejects(readLibrary(db));
  assert.equal((await readRawLibrary(db)).videos, "broken");
  await setAsideLibrary(db);
  assert.equal((await readLibrary(db)).videos.length, 0);
  const keys = await new Promise((done) => { const r = db.transaction("library").objectStore("library").getAllKeys(); r.onsuccess = () => done(r.result); });
  assert.ok(keys.some((k) => String(k).startsWith("damaged-")));
  db.close();
});
test("other tabs hear about changes and the announcing tab does not", async () => {
  let a = 0, b = 0;
  const first = libraryChannel(() => a++, "channel-test"), second = libraryChannel(() => b++, "channel-test");
  first.announce(); first.announce();
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual([a, b], [0, 1]);
  first.close(); second.close();
});
test("queue edits are pure, ordered and survive storage problems", () => {
  assert.deepEqual(moveInQueue(["a", "b", "c"], "c", -1), ["a", "c", "b"]);
  assert.deepEqual(moveInQueue(["a", "b"], "a", -1), ["a", "b"]);
  assert.deepEqual(enqueue(["a", "b", "c"], ["c"], "a", "next"), ["a", "c", "b"]);
  assert.deepEqual(enqueue(["a", "b"], ["a", "d"], "x"), ["b", "a", "d"]);
  const data = new Map(), storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  saveQueue(storage, ["a", "b"]);
  assert.deepEqual(loadQueue(storage), ["a", "b"]);
  assert.deepEqual(loadQueue({ getItem: () => "{bad" }), []);
  saveQueue({ setItem() { throw new Error("full"); } }, ["a"]);
});
test("one search contract covers titles, notes, tags, moments and providers", () => {
  const video = { title: "Cabinet build", creator: "Anna", url: YT, note: "Use oak", tags: ["wood"], moments: [{ time: 134, text: "hinge explanation" }], progress: 0, duration: 0 };
  for (const query of ["cabinet anna", "OAK", "#wood", "hinge", "youtube"]) assert.ok(videoMatches(video, query), query);
  assert.equal(videoMatches(video, "cabinet missing"), false);
  assert.equal(matchingMoment(video, "hinge").time, 134);
  assert.equal(matchingMoment(video, "cabinet"), null);
  assert.equal(filterVideos([video], { ...EMPTY_FILTER, tag: "Wood", status: "unwatched", source: "youtube" }).length, 1);
  assert.equal(filterVideos([video], { ...EMPTY_FILTER, status: "watched" }).length, 0);
});
test("backup health reports only completed backups", () => {
  const day = 86400000, lib = (n, createdAt, settings = {}) => ({ videos: Array.from({ length: n }, () => ({ createdAt })), settings });
  assert.equal(backupHealth(lib(0, 0)).level, "empty");
  assert.equal(backupHealth(lib(2, 1)).level, "new");
  assert.equal(backupHealth(lib(6, 1)).level, "none");
  assert.equal(backupHealth(lib(6, 5, { lastExportAt: 10 }), day).level, "good");
  assert.equal(backupHealth(lib(6, 50, { lastBackupAt: 10 }), 15 * day).level, "stale");
});
