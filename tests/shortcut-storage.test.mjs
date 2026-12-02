import test from "node:test";
import assert from "node:assert/strict";
import { emptyLibrary, validateLibrary } from "../src/model.mjs";
import { DEFAULT_SHORTCUTS } from "../src/shortcuts.mjs";
test("shortcut overrides persist through validated library backups", () => {
  const s = emptyLibrary();
  s.settings.shortcuts = { ...DEFAULT_SHORTCUTS, search: "mod+shift+k" };
  assert.equal(validateLibrary(s).settings.shortcuts.search, "mod+shift+k");
});
test("duplicate imported bindings reject the backup before it can overwrite saved settings", () => {
  const s = emptyLibrary();
  s.settings.shortcuts = { ...DEFAULT_SHORTCUTS, search: "mod+shift+l" };
  assert.throws(
    () => validateLibrary(s),
    /already|duplicate|used|same shortcut/i,
  );
});
