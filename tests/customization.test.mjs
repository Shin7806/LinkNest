import test from "node:test";
import assert from "node:assert/strict";
import { emptyLibrary, validateLibrary } from "../src/model.mjs";
test("customization persists with safe defaults for older libraries", () => {
  const s = emptyLibrary();
  s.settings.accent = "blue";
  s.settings.sidebarCollapsed = true;
  s.folders = [
    {
      id: "f",
      name: "Films",
      parentId: null,
      icon: "film",
      iconType: "line",
      iconData: null,
    },
  ];
  const safe = validateLibrary(s);
  assert.equal(safe.settings.accent, "blue");
  assert.equal(safe.settings.sidebarCollapsed, true);
  assert.equal(safe.folders[0].icon, "film");
  delete s.settings.accent;
  assert.equal(validateLibrary(s).settings.accent, "amber");
});
test("invalid customizations use allowed defaults and image payloads are checked", () => {
  const s = emptyLibrary();
  s.settings.accent = "red-alert";
  s.folders = [
    {
      id: "f",
      name: "x",
      parentId: null,
      icon: "<script>",
      iconType: "emoji",
      iconData: null,
    },
  ];
  const safe = validateLibrary(s);
  assert.equal(safe.settings.accent, "amber");
  assert.equal(safe.folders[0].icon, "folder");
  s.folders[0].iconType = "image";
  s.folders[0].iconData = "data:image/svg+xml,evil";
  assert.throws(() => validateLibrary(s));
});

test("folder and video layouts survive backup validation independently", () => {
  const s = emptyLibrary();
  s.settings.viewLayouts = { folders: { mode: "list", columns: 2, rows: 4 }, videos: { mode: "grid", columns: 5, rows: 5 } };
  const roundtrip = validateLibrary(JSON.parse(JSON.stringify(validateLibrary(s))));
  assert.deepEqual(roundtrip.settings.viewLayouts, s.settings.viewLayouts);
  s.settings.viewLayouts.videos.columns = 6;
  assert.deepEqual(validateLibrary(s).settings.viewLayouts.videos, { mode: "grid", columns: 3, rows: 5 });
  assert.deepEqual(validateLibrary(emptyLibrary()).settings.viewLayouts.folders, { mode: "grid", columns: 3, rows: 3 });
});
