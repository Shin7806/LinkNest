import test from "node:test";
import assert from "node:assert/strict";
import {
  ACTIONS,
  DEFAULT_SHORTCUTS,
  matchesShortcut,
  normalizeShortcut,
  shortcutFromEvent,
  validateShortcutMap,
} from "../src/shortcuts.mjs";

test("default shortcut maps upgrade partial settings and remain unique", () => {
  assert.equal(Object.keys(ACTIONS).length, 11);
  assert.deepEqual(validateShortcutMap(), DEFAULT_SHORTCUTS);
  assert.deepEqual(validateShortcutMap({}), DEFAULT_SHORTCUTS);
  assert.equal(
    validateShortcutMap({ search: "Shift + CMD + K" }).search,
    "mod+shift+k",
  );
  assert.equal(
    validateShortcutMap({ search: "shift+k" }).addLink,
    "mod+shift+l",
  );
});

test("physical event codes normalize shifted punctuation, platform modifiers and letters", () => {
  assert.equal(normalizeShortcut("SHIFT + Control + ,"), "mod+shift+comma");
  assert.equal(normalizeShortcut("?"), "shift+slash");
  assert.equal(
    shortcutFromEvent({ code: "Slash", key: "?", shiftKey: true }),
    "shift+slash",
  );
  assert.equal(
    shortcutFromEvent({
      code: "Comma",
      key: "<",
      ctrlKey: true,
      shiftKey: true,
    }),
    "mod+shift+comma",
  );
  assert.equal(
    shortcutFromEvent({ code: "KeyK", key: "л", metaKey: true }),
    "mod+k",
  );
  assert.equal(shortcutFromEvent({ key: " " }), "space");
  assert.equal(
    matchesShortcut({ code: "KeyK", key: "k", ctrlKey: true }, "mod+k"),
    true,
  );
  assert.equal(
    matchesShortcut(
      { code: "KeyK", key: "K", ctrlKey: true, shiftKey: true },
      "mod+k",
    ),
    false,
  );
});

test("all actions reject duplicates, including partial maps colliding with defaults", () => {
  assert.throws(
    () => validateShortcutMap({ search: "m" }),
    /“Mute”/,
  );
  assert.throws(
    () => validateShortcutMap({ close: "f" }),
    /“Fullscreen”/,
  );
  assert.throws(
    () => validateShortcutMap({ search: "escape" }),
    /reserved for closing/,
  );
  assert.throws(
    () => validateShortcutMap({ search: "mod+escape" }),
    /reserved for closing/,
  );
  assert.equal(validateShortcutMap({ close: "shift+x" }).close, "shift+x");
  assert.throws(() => validateShortcutMap({ unknown: "z" }), /Unknown/);
  assert.throws(() => validateShortcutMap([]), /map/);
  assert.throws(() => validateShortcutMap(null), /map/);
});

test("browser destructive shortcuts, invalid keys and ambiguous modifiers cannot bind", () => {
  for (const binding of [
    "mod+w",
    "mod+r",
    "mod+t",
    "mod+n",
    "mod+l",
    "mod+q",
    "mod+shift+w",
    "alt+f4",
    "mod+f4",
    "f5",
    "mod+1",
    "tab",
    "enter",
    "mod+tab",
    "shift",
    "mod",
    "mod+ctrl+k",
    "k+m",
    "",
    "mod+",
  ])
    assert.throws(() => normalizeShortcut(binding), undefined, binding);
  assert.equal(normalizeShortcut("mod+shift+l"), DEFAULT_SHORTCUTS.addLink);
  assert.equal(normalizeShortcut("mod+shift+f"), DEFAULT_SHORTCUTS.newFolder);
  assert.equal(normalizeShortcut("escape"), DEFAULT_SHORTCUTS.close);
  assert.equal(
    shortcutFromEvent({ code: "KeyW", key: "w", ctrlKey: true }),
    null,
  );
  assert.equal(
    shortcutFromEvent({ code: "ShiftLeft", key: "Shift", shiftKey: true }),
    null,
  );
  assert.equal(
    shortcutFromEvent({ code: "KeyK", key: "k", ctrlKey: true, metaKey: true }),
    null,
  );
  assert.equal(
    shortcutFromEvent({ code: "KeyK", key: "k", isComposing: true }),
    null,
  );
  assert.equal(matchesShortcut({ code: "KeyK", key: "k" }, "bad+combo"), false);
});
