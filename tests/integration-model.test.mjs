import test from "node:test";
import assert from "node:assert/strict";
import {
  addLinks,
  emptyLibrary,
  validateLibrary,
  parseSource,
} from "../src/model.mjs";
test("public social content uses provider identities rather than generic bookmarks", () => {
  const a = parseSource(
    "https://www.instagram.com/reel/Dffzp53lJv6/?tracking=test",
  );
  assert.equal(a.kind, "instagram");
  assert.equal(a.url, "https://www.instagram.com/reel/Dffzp53lJv6/");
  assert.equal(a.embedUrl, "https://www.instagram.com/reel/Dffzp53lJv6/embed/");
  assert.equal(addLinks(emptyLibrary(), [a.url, a.url + "?x=y"]).added, 1);
});
test("creator thumbnail and folder age survive backup projection; unsafe thumbnails never persist", () => {
  const s = addLinks(emptyLibrary(), ["https://youtu.be/ERFeOgqk324"]).state;
  s.videos[0].creator = "A creator";
  s.videos[0].providerThumbnail =
    "https://i.ytimg.com/vi/ERFeOgqk324/hqdefault.jpg";
  s.folders = [{ id: "test", name: "Test", parentId: null, createdAt: 123 }];
  const safe = validateLibrary(s);
  assert.equal(safe.videos[0].creator, "A creator");
  assert.equal(safe.videos[0].providerThumbnail, s.videos[0].providerThumbnail);
  assert.equal(safe.folders[0].createdAt, 123);
  s.videos[0].providerThumbnail = "https://evil.example/private";
  assert.equal(validateLibrary(s).videos[0].providerThumbnail, null);
});

test("backup content identity ignores the local last-backup label", async () => {
  const { libraryHash } = await import("../src/sync.mjs");
  const s = emptyLibrary();
  const first = await libraryHash(s);
  s.settings.lastBackupAt = Date.now();
  assert.equal(await libraryHash(s), first);
});
test("Drive folder account labels survive validated backup export", () => {
  const s = emptyLibrary();
  s.folders = [
    {
      id: "f",
      name: "Drive",
      parentId: null,
      driveAccount: "example@example.com",
      createdAt: 123,
    },
  ];
  assert.equal(
    validateLibrary(s).folders[0].driveAccount,
    "example@example.com",
  );
});
