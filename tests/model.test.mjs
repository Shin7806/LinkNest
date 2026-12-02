import test from "node:test";
import assert from "node:assert/strict";
import {
  parseSource,
  emptyLibrary,
  addLinks,
  validateLibrary,
  moveFolder,
  removeFolder,
  mergeDriveImport,
} from "../src/model.mjs";
test("YouTube and Drive aliases have stable source identities", () => {
  assert.equal(
    parseSource("https://youtu.be/ERFeOgqk324?t=30").identity,
    parseSource("https://youtube.com/watch?v=ERFeOgqk324").identity,
  );
  assert.equal(
    parseSource(
      "https://drive.google.com/file/d/abcdefghijklmnop/view?usp=sharing",
    ).identity,
    "drive:abcdefghijklmnop",
  );
  assert.equal(
    parseSource("https://drive.google.com/drive/folders/abcdefghijklmnop").kind,
    "drive-folder",
  );
});
test("unsafe URLs and embedded credentials are rejected; signed media queries survive", () => {
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,test",
    "file:///C:/test.mp4",
    "https://user:password@example.com/v.mp4",
  ])
    assert.throws(() => parseSource(value));
  assert.equal(
    parseSource("https://example.com/v.mp4?signature=secret&expires=2").url,
    "https://example.com/v.mp4?signature=secret&expires=2",
  );
  assert.equal(parseSource("https://example.com/page").kind, "website");
});
test("bulk add deduplicates canonical sources and reports invalid inputs", () => {
  const r = addLinks(emptyLibrary(), [
    "https://youtu.be/ERFeOgqk324",
    "https://youtube.com/watch?v=ERFeOgqk324",
    "javascript:bad",
  ]);
  assert.equal(r.added, 1);
  assert.equal(r.duplicates, 1);
  assert.equal(r.invalid.length, 1);
});
test("folder cycles are rejected and removing folders preserves video links", () => {
  const s = addLinks(emptyLibrary(), ["https://example.com/test.mp4"]).state;
  s.folders = [
    { id: "a", name: "A", parentId: null },
    { id: "b", name: "B", parentId: "a" },
  ];
  s.videos[0].folderId = "b";
  assert.throws(() => moveFolder(s, "a", "b"));
  const next = removeFolder(s, "a");
  assert.equal(next.folders.length, 0);
  assert.equal(next.videos.length, 1);
  assert.equal(next.videos[0].folderId, null);
});
test("backup validation rejects missing parents, duplicate IDs and poisoned links", () => {
  const s = emptyLibrary();
  s.folders = [{ id: "a", name: "A", parentId: "missing" }];
  assert.throws(() => validateLibrary(s));
  s.folders = [
    { id: "a", name: "A", parentId: null },
    { id: "a", name: "B", parentId: null },
  ];
  assert.throws(() => validateLibrary(s));
  const v = addLinks(emptyLibrary(), ["https://example.com/test.mp4"]).state;
  v.videos[0].url = "javascript:alert(1)";
  assert.throws(() => validateLibrary(v));
});
test("backup projection strips credentials and unknown fields", () => {
  const s = emptyLibrary();
  s.settings.accessToken = "secret";
  s.profile.password = "secret";
  const safe = validateLibrary(s);
  assert.equal(safe.settings.accessToken, undefined);
  assert.equal(safe.profile.password, undefined);
});
test("Drive import preserves nested hierarchy and refresh respects custom titles/covers", () => {
  const batch = {
    rootId: "root",
    folders: [
      { id: "root", name: "Collection", parentId: null },
      { id: "sub", name: "Season 1", parentId: "root" },
    ],
    videos: [{ id: "file12345", name: "Episode.mp4", parentId: "sub" }],
  };
  const first = mergeDriveImport(emptyLibrary(), batch);
  assert.equal(first.folders.length, 2);
  assert.equal(first.videos.length, 1);
  first.videos[0].title = "My episode";
  first.videos[0].cover = "forest";
  first.videos[0].customTitle = true;
  const next = mergeDriveImport(first, batch);
  assert.equal(next.videos.length, 1);
  assert.equal(next.videos[0].title, "My episode");
  assert.equal(next.videos[0].cover, "forest");
  assert.equal(
    next.videos[0].folderId,
    next.folders.find((f) => f.driveId === "sub").id,
  );
});

test("Drive import fails atomically at capacity and never edits last existing video", () => {
  const s = emptyLibrary();
  s.videos = Array.from({ length: 10000 }, (_, i) => ({
    id: "v" + i,
    url: `https://example.com/${i}.mp4`,
    title: "Existing",
    folderId: null,
  }));
  const batch = {
    rootId: "root",
    folders: [{ id: "root", name: "Root", parentId: null }],
    videos: [{ id: "newfile123", name: "New title", parentId: "root" }],
  };
  assert.throws(() => mergeDriveImport(s, batch), /limit|10,000/i);
  assert.equal(s.videos.at(-1).title, "Existing");
});
test("Drive refresh updates source metadata while preserving personal organization", () => {
  const batch = {
    rootId: "root",
    folders: [{ id: "root", name: "Root", parentId: null }],
    videos: [{ id: "file12345", name: "Old", parentId: "root" }],
  };
  const s = mergeDriveImport(emptyLibrary(), batch);
  batch.videos[0].name = "Updated";
  batch.videos[0].resourceKey = "newkey";
  const next = mergeDriveImport(s, batch);
  assert.equal(next.videos[0].title, "Updated");
  assert.match(next.videos[0].url, /resourcekey=newkey/);
  assert.equal(s.videos[0].title, "Old");
});
