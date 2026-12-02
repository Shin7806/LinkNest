import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { openLibraryDB, readLibrary, writeLibrary } from "../src/storage.mjs";
import { emptyLibrary } from "../src/model.mjs";
test("library persists across connections; invalid replacement does not erase saved data", async () => {
  const db = await openLibraryDB("linknest-test-" + Date.now());
  const s = emptyLibrary();
  s.profile.name = "My name";
  await writeLibrary(db, s);
  assert.equal((await readLibrary(db)).profile.name, "My name");
  await assert.rejects(() => writeLibrary(db, { version: 0 }));
  assert.equal((await readLibrary(db)).profile.name, "My name");
  db.close();
});

test("concurrent tab edits apply to latest saved record atomically", async () => {
  const { updateLibrary } = await import("../src/storage.mjs");
  const { addLinks } = await import("../src/model.mjs");
  const name = "concurrent-" + Date.now(),
    a = await openLibraryDB(name),
    b = await openLibraryDB(name);
  await writeLibrary(a, emptyLibrary());
  await Promise.all([
    updateLibrary(a, (s) => addLinks(s, ["https://example.com/a.mp4"]).state),
    updateLibrary(b, (s) => ({
      ...s,
      profile: { ...s.profile, name: "Second tab" },
    })),
  ]);
  const result = await readLibrary(a);
  assert.equal(result.videos.length, 1);
  assert.equal(result.profile.name, "Second tab");
  a.close();
  b.close();
});

test("a library saved under the earlier name is brought along once and never overwritten", async () => {
  const library = (name) => ({ ...emptyLibrary(), profile: { name, avatar: null } });
  const old = await openLibraryDB("framekeep-library-v1");
  await writeLibrary(old, library("From before"));
  let db = await openLibraryDB();
  assert.equal((await readLibrary(db)).profile.name, "From before");
  await writeLibrary(db, library("Changed since"));
  db.close();
  db = await openLibraryDB();
  assert.equal((await readLibrary(db)).profile.name, "Changed since");
  assert.equal((await readLibrary(old)).profile.name, "From before");
  db.close(); old.close();
});
