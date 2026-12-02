import test from "node:test";
import assert from "node:assert/strict";
import { addLinks, emptyLibrary, validateLibrary } from "../src/model.mjs";
import { addTags, expiredTrash, linkAt, normalizeMoments, normalizeTags, parseTimestamp, renameTag, restoreVideos, setWatched, startTimeOf, tagCounts, trashVideos, watchStatus } from "../src/annotations.mjs";
import { libraryContent } from "../src/sync.mjs";
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

test("pasted start times survive beside the canonical identity", () => {
  const { state } = addLinks(emptyLibrary(), [YT + "&t=90s"]);
  assert.equal(state.videos[0].url, YT);
  assert.equal(state.videos[0].startAt, 90);
  assert.equal(validateLibrary(state).videos[0].startAt, 90);
  assert.equal(startTimeOf("https://youtu.be/dQw4w9WgXcQ?t=1m5s"), 65);
  assert.equal(startTimeOf("https://vimeo.com/123#t=2m"), 120);
  assert.equal(startTimeOf("https://example.com/a.mp4?t=90"), 0);
  for (const [text, seconds] of [["1:02:03", 3723], ["2:14", 134], ["-5", 0], ["abc", 0], ["", 0]]) assert.equal(parseTimestamp(text), seconds);
  assert.equal(linkAt(YT, 134), YT + "&t=134s");
  assert.equal(linkAt("https://example.com/a.mp4", 10), "https://example.com/a.mp4");
});
test("pasting a saved video at a new time adds a moment, not a duplicate", () => {
  const first = addLinks(emptyLibrary(), [YT]).state;
  const second = addLinks(first, [YT + "&t=134"]);
  assert.deepEqual([second.added, second.duplicates, second.moments], [0, 0, 1]);
  assert.deepEqual(second.state.videos[0].moments, [{ time: 134, text: "" }]);
  assert.equal(addLinks(second.state, [YT + "&t=134"]).duplicates, 1);
});
test("notes, tags, moments, watch state, trash and views round-trip; junk is bounded", () => {
  let s = addLinks(emptyLibrary(), [YT, "https://example.com/a.mp4"]).state;
  Object.assign(s.videos[0], { note: "Hinge section", tags: ["#Wood", "wood", " joinery  tips "], moments: [{ time: 134.6, text: "hinge" }, { time: -1 }, { time: 5 }], watched: true });
  s = trashVideos(s, [s.videos[1].id], 1000);
  s.views = [{ id: "view", name: "To watch", status: "unwatched", tag: "#wood", query: "", source: "all" }];
  const safe = validateLibrary(JSON.parse(JSON.stringify(validateLibrary(s))));
  assert.deepEqual(safe.videos[0].tags, ["Wood", "joinery tips"]);
  assert.deepEqual(safe.videos[0].moments, [{ time: 5, text: "" }, { time: 134, text: "hinge" }]);
  assert.equal(safe.videos[0].note, "Hinge section");
  assert.equal(safe.videos[0].watched, true);
  assert.equal(safe.trash[0].deletedAt, 1000);
  assert.equal(safe.views[0].tag, "wood");
  assert.equal(normalizeTags(Array.from({ length: 50 }, (_, i) => "t" + i)).length, 20);
  assert.equal(normalizeMoments(Array.from({ length: 500 }, (_, i) => ({ time: i }))).length, 200);
});
test("libraries without new fields keep the content of earlier releases", () => {
  const text = libraryContent(addLinks(emptyLibrary(), [YT]).state);
  for (const key of ["trash", "views", "note", "tags", "moments", "watched", "startAt", "lastExportAt", "autoplay"]) assert.equal(text.includes(`"${key}"`), false, key);
});
test("trash restores everything, tolerates a missing folder, and expires after 30 days", () => {
  let s = { ...emptyLibrary(), folders: [{ id: "f", name: "F", parentId: null }] };
  s = addLinks(s, [YT], "f").state;
  s.videos[0].note = "keep me";
  const id = s.videos[0].id, t = trashVideos(s, [id], 0);
  assert.equal(t.videos.length, 0);
  assert.equal(restoreVideos(t, [id]).videos[0].folderId, "f");
  const orphan = restoreVideos({ ...t, folders: [] }, [id]);
  assert.deepEqual([orphan.videos[0].folderId, orphan.videos[0].note, orphan.trash.length, "deletedAt" in orphan.videos[0]], [null, "keep me", 0, false]);
  assert.equal(validateLibrary({ ...t, folders: [] }).trash[0].folderId, null);
  assert.equal(expiredTrash(t.trash, 31 * 86400000).length, 1);
  assert.equal(expiredTrash(t.trash, 29 * 86400000).length, 0);
  const again = addLinks(t, [YT]);
  assert.deepEqual([again.restored, again.state.videos[0].note, again.state.trash.length], [1, "keep me", 0]);
});
test("watch status is derived, with a manual override for videos seen elsewhere", () => {
  const v = { progress: 0, duration: 100 };
  assert.equal(watchStatus(v), "unwatched");
  assert.equal(watchStatus({ ...v, progress: 40 }), "watching");
  assert.equal(watchStatus({ ...v, progress: 96 }), "watched");
  assert.equal(watchStatus(setWatched(v, true)), "watched");
  assert.equal(watchStatus(setWatched({ ...v, progress: 96, watched: true }, false)), "unwatched");
});
test("bulk tags, counts, renaming and removal ignore case", () => {
  let s = addLinks(emptyLibrary(), [YT, "https://example.com/a.mp4"]).state;
  s = addTags(s, s.videos.map((v) => v.id), ["Design"]);
  s = addTags(s, [s.videos[0].id], ["design", "Type"]);
  assert.deepEqual(tagCounts(s.videos), [{ tag: "Design", count: 2 }, { tag: "Type", count: 1 }]);
  assert.deepEqual(tagCounts(renameTag(s, "design", "Type").videos), [{ tag: "Type", count: 2 }]);
  assert.deepEqual(tagCounts(renameTag(s, "DESIGN", "").videos), [{ tag: "Type", count: 1 }]);
});
