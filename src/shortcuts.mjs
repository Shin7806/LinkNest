export const ACTIONS = Object.freeze({
  search: "Search library",
  addLink: "Add a video link",
  newFolder: "Create a folder",
  settings: "Open settings",
  help: "Show keyboard shortcuts",
  playPause: "Play or pause",
  seekBack: "Seek back 5 seconds",
  seekForward: "Seek forward 5 seconds",
  mute: "Mute",
  fullscreen: "Fullscreen",
  close: "Close a menu or dialog",
});

export const DEFAULT_SHORTCUTS = Object.freeze({
  search: "mod+k",
  addLink: "mod+shift+l",
  newFolder: "mod+shift+f",
  settings: "mod+shift+comma",
  help: "shift+slash",
  playPause: "space",
  seekBack: "arrowleft",
  seekForward: "arrowright",
  mute: "m",
  fullscreen: "f",
  close: "escape",
});

const MODIFIERS = ["mod", "alt", "shift"];
const aliases = {
  ctrl: "mod",
  control: "mod",
  cmd: "mod",
  command: "mod",
  meta: "mod",
  option: "alt",
  esc: "escape",
  " ": "space",
  spacebar: "space",
  ",": "comma",
  "/": "slash",
  "?": "slash",
  left: "arrowleft",
  right: "arrowright",
  up: "arrowup",
  down: "arrowdown",
  del: "delete",
  return: "enter",
};
const names = new Set([
  "space",
  "escape",
  "comma",
  "slash",
  "period",
  "semicolon",
  "quote",
  "bracketleft",
  "bracketright",
  "backslash",
  "backquote",
  "minus",
  "equal",
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "home",
  "end",
  "pageup",
  "pagedown",
  "insert",
  "delete",
  "backspace",
]);
const invalid = () =>
  new Error(
    "Choose a letter, number, navigation key or supported punctuation key. Tab, Enter and modifier-only shortcuts are unavailable.",
  );

/** Canonical physical-key binding. Invalid or browser-reserved combinations throw. */
export function normalizeShortcut(binding) {
  if (typeof binding !== "string" || !binding.trim() || binding.length > 80)
    throw invalid();
  const raw = binding
    .trim()
    .toLowerCase()
    .split("+")
    .map((part) => part.trim());
  if (raw.some((part) => !part)) throw invalid();
  const parts = raw.map((part) => aliases[part] || part);
  if (new Set(parts).size !== parts.length) throw invalid();
  const keys = parts.filter((part) => !MODIFIERS.includes(part));
  if (keys.length !== 1) throw invalid();
  const key = keys[0];
  if (
    !/^[a-z0-9]$/.test(key) &&
    !/^f(?:[1-9]|1[0-2])$/.test(key) &&
    !names.has(key)
  )
    throw invalid();
  const modifiers = MODIFIERS.filter((part) => parts.includes(part));
  if (raw.includes("?") && !modifiers.includes("shift"))
    modifiers.push("shift");
  const normalized = [...modifiers, key].join("+");
  const hasMod = modifiers.includes("mod"),
    hasAlt = modifiers.includes("alt");
  const dangerous =
    (hasMod &&
      !modifiers.includes("shift") &&
      !hasAlt &&
      [
        "w",
        "r",
        "t",
        "n",
        "l",
        "q",
        "f",
        "s",
        "p",
        "o",
        "h",
        "j",
        "u",
        "d",
        "e",
        "g",
      ].includes(key)) ||
    (hasMod &&
      modifiers.includes("shift") &&
      ["w", "r", "t", "n", "q", "i", "j", "c", "delete"].includes(key)) ||
    (hasMod && /^[1-9]$/.test(key)) ||
    (hasAlt && ["f4", "arrowleft", "arrowright", "home"].includes(key)) ||
    (hasMod && ["f4", "backspace"].includes(key)) ||
    ["f5", "f11", "f12"].includes(key);
  if (dangerous)
    throw new Error(
      "That shortcut is reserved by your browser or operating system. Choose another combination.",
    );
  return normalized;
}

/** Uses code for layout-independent letters and punctuation, including Shift+/. */
export function shortcutFromEvent(event) {
  if (
    !event ||
    event.isComposing ||
    event.key === "Dead" ||
    event.key === "Process"
  )
    return null;
  if (event.ctrlKey && event.metaKey) return null;
  const code = typeof event.code === "string" ? event.code : "";
  let key;
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3).toLowerCase();
  else if (/^(Digit|Numpad)[0-9]$/.test(code)) key = code.at(-1);
  else if (code) key = code.toLowerCase();
  else key = typeof event.key === "string" ? event.key.toLowerCase() : "";
  if (key === " ") key = "space";
  key = aliases[key] || key;
  const parts = [
    event.ctrlKey || event.metaKey ? "mod" : "",
    event.altKey ? "alt" : "",
    event.shiftKey || (!code && event.key === "?") ? "shift" : "",
    key,
  ].filter(Boolean);
  try {
    return normalizeShortcut(parts.join("+"));
  } catch {
    return null;
  }
}

export function matchesShortcut(event, binding) {
  try {
    return shortcutFromEvent(event) === normalizeShortcut(binding);
  } catch {
    return false;
  }
}

/** Partial maps upgrade to defaults; unknown actions, invalid keys and duplicates fail. */
export function validateShortcutMap(raw) {
  if (
    raw !== undefined &&
    (!raw || typeof raw !== "object" || Array.isArray(raw))
  )
    throw new Error("Keyboard shortcuts must be an action-to-shortcut map.");
  const result = { ...DEFAULT_SHORTCUTS };
  for (const [action, binding] of Object.entries(raw || {})) {
    if (!Object.hasOwn(DEFAULT_SHORTCUTS, action))
      throw new Error(`Unknown keyboard shortcut action: ${action}.`);
    result[action] = normalizeShortcut(binding);
  }
  const used = new Map();
  for (const [action, binding] of Object.entries(result)) {
    if (binding.split("+").at(-1) === "escape" && action !== "close")
      throw new Error("Escape is reserved for closing menus and dialogs.");
    const previous = used.get(binding);
    if (previous)
      throw new Error(
        `“${ACTIONS[previous]}” and “${ACTIONS[action]}” cannot use the same shortcut. Choose another combination.`,
      );
    used.set(binding, action);
  }
  return result;
}

export function formatShortcut(binding) {
  const labels = {
    mod: "Ctrl / ⌘",
    alt: "Alt",
    shift: "Shift",
    comma: ",",
    slash: "/",
    space: "Space",
    escape: "Esc",
    arrowleft: "←",
    arrowright: "→",
    arrowup: "↑",
    arrowdown: "↓",
    period: ".",
    semicolon: ";",
    quote: "'",
    bracketleft: "[",
    bracketright: "]",
    backslash: "\\",
    backquote: "`",
    minus: "−",
    equal: "=",
  };
  return normalizeShortcut(binding)
    .split("+")
    .map(
      (part) =>
        labels[part] ||
        (part.length === 1
          ? part.toUpperCase()
          : part[0].toUpperCase() + part.slice(1)),
    )
    .join(" + ");
}
