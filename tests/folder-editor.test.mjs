import test from "node:test";
import assert from "node:assert/strict";
import { emptyLibrary, validateLibrary } from "../src/model.mjs";
import * as choices from "../src/customization.mjs";
import { libraryContent } from "../src/sync.mjs";

test("folder descriptions survive validation and JSON backup with bounded plain text", () => {
  const library = emptyLibrary();
  library.folders = [{ id: "folder-1", name: "Cinema", parentId: null, description: "A watchlist for quieter evenings.\nKeep the original notes." }];
  const safe = validateLibrary(JSON.parse(JSON.stringify(library)));
  assert.equal(safe.folders[0].description, library.folders[0].description);
  assert.equal(JSON.parse(libraryContent(safe)).folders[0].description, library.folders[0].description);
  assert.equal(validateLibrary({ ...library, folders: [{ ...library.folders[0], description: "x".repeat(2500) }] }).folders[0].description.length, 2000);
  assert.equal(validateLibrary({ ...library, folders: [{ ...library.folders[0], description: { invalid: true } }] }).folders[0].description, "");
});

test("expanded folder choices remain unique, searchable by name, and accepted by validation", () => {
  assert.ok(choices.FOLDER_ICONS.length >= 60);
  assert.ok(choices.FOLDER_EMOJIS.length >= 80);
  assert.equal(new Set(choices.FOLDER_ICONS).size, choices.FOLDER_ICONS.length);
  assert.equal(new Set(choices.FOLDER_EMOJIS).size, choices.FOLDER_EMOJIS.length);
  assert.ok(choices.findFolderChoices("line", "camera").flatMap((group) => group.items).some((item) => item.value === "camera"));
  assert.ok(choices.findFolderChoices("emoji", "popcorn").flatMap((group) => group.items).some((item) => item.value === "🍿"));
  assert.equal(choices.findFolderChoices("line", "not-a-real-choice").length, 0);
  for (const [iconType, values] of [["line", choices.FOLDER_ICONS], ["emoji", choices.FOLDER_EMOJIS]]) {
    const library = emptyLibrary();
    library.folders = values.map((icon, index) => ({ id: `folder-${index}`, name: icon, parentId: null, iconType, icon }));
    assert.deepEqual(validateLibrary(library).folders.map((folder) => folder.icon), values);
  }
});
