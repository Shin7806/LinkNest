import { useEffect, useRef, useState } from "react";
import {
  ACTIONS,
  DEFAULT_SHORTCUTS,
  formatShortcut,
  shortcutFromEvent,
  validateShortcutMap,
} from "./shortcuts.mjs";
import type { Library } from "./types";

type Action = keyof typeof DEFAULT_SHORTCUTS;
type Props = {
  library: Library;
  commit: (change: (library: Library) => Library) => Promise<boolean>;
  tell: (message: string) => void;
};
const storedBindings = (library: Library) =>
  (
    library.settings as Library["settings"] & {
      shortcuts?: Record<string, string>;
    }
  ).shortcuts;

export function ShortcutSettings({ library, commit, tell }: Props) {
  const [recording, setRecording] = useState<Action | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef({ library, commit, tell });
  latest.current = { library, commit, tell };
  const buttons = useRef<Partial<Record<Action, HTMLButtonElement | null>>>({});
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  let bindings = { ...DEFAULT_SHORTCUTS };
  let invalidStored = "";
  try {
    bindings = validateShortcutMap(storedBindings(library));
  } catch (err) {
    invalidStored = (err as Error).message;
  }

  useEffect(() => {
    if (!recording) return;
    let submitted = false;
    const capture = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (submitted || event.repeat || event.isComposing) return;
      if (event.key === "Escape") {
        setRecording(null);
        setError("");
        buttons.current[recording]?.focus();
        return;
      }
      if (["Control", "Meta", "Alt", "Shift"].includes(event.key)) return;
      const candidate = shortcutFromEvent(event);
      if (!candidate) {
        setError(
          "Choose another combination. Browser shortcuts, Tab, Enter and modifier-only keys cannot be assigned.",
        );
        return;
      }
      try {
        validateShortcutMap({
          ...validateShortcutMap(storedBindings(latest.current.library)),
          [recording]: candidate,
        });
      } catch (err) {
        setError((err as Error).message);
        return;
      }
      submitted = true;
      setSaving(true);
      setRecording(null);
      setError("");
      void (async () => {
        try {
          const saved = await latest.current.commit((state) => {
            // Validate again inside the serialized commit: another edit may have won the race.
            const current = validateShortcutMap(storedBindings(state));
            const shortcuts = validateShortcutMap({
              ...current,
              [recording]: candidate,
            });
            return { ...state, settings: { ...state.settings, shortcuts } };
          });
          if (!mounted.current) return;
          if (saved)
            latest.current.tell(`${ACTIONS[recording]} shortcut saved.`);
          else setError("The shortcut could not be saved. Try again.");
        } catch (err) {
          if (mounted.current) setError((err as Error).message);
        } finally {
          if (mounted.current) {
            setSaving(false);
            requestAnimationFrame(() => buttons.current[recording]?.focus());
          }
        }
      })();
    };
    document.addEventListener("keydown", capture, true);
    return () => document.removeEventListener("keydown", capture, true);
  }, [recording]);

  return (
    <section
      className="shortcut-settings shortcuts-panel"
      aria-labelledby="shortcut-settings-title"
      aria-busy={saving}
    >
      <h2 id="shortcut-settings-title">Keyboard shortcuts</h2>
      <p className="field-hint">
        Select a shortcut, then press the new keys. Ctrl and Command count as
        the same key. Press Escape to cancel.
      </p>
      <dl className="shortcut-list">
        {(Object.entries(ACTIONS) as [Action, string][]).map(
          ([action, label]) => (
            <div
              className={`shortcut-row${recording === action ? " is-recording" : ""}`}
              key={action}
            >
              <dt>{label}</dt>
              <dd>
                <button
                  ref={(node) => {
                    buttons.current[action] = node;
                  }}
                  type="button"
                  className="shortcut-capture secondary"
                  aria-label={`Change ${label} shortcut, currently ${formatShortcut(bindings[action])}`}
                  aria-pressed={recording === action}
                  aria-describedby={
                    recording === action
                      ? "shortcut-recording-status"
                      : undefined
                  }
                  disabled={saving}
                  onClick={() => {
                    setError("");
                    setRecording(recording === action ? null : action);
                  }}
                >
                  <kbd>
                    {recording === action
                      ? "Press new keys…"
                      : formatShortcut(bindings[action])}
                  </kbd>
                </button>
              </dd>
            </div>
          ),
        )}
      </dl>
      <p
        id="shortcut-recording-status"
        className="field-hint"
        role="status"
        aria-live="polite"
      >
        {recording
          ? `Recording ${ACTIONS[recording]}. Press Escape to cancel.`
          : saving
            ? "Saving shortcut…"
            : "Shortcuts pause while you type. Playback shortcuts work with direct videos, streams and YouTube."}
      </p>
      {(error || invalidStored) && (
        <p className="error-note" role="alert">
          {error || invalidStored}
        </p>
      )}
      <button
        type="button"
        className="secondary shortcut-reset"
        disabled={saving}
        onClick={async () => {
          setRecording(null);
          setSaving(true);
          setError("");
          try {
            const saved = await commit((state) => ({
              ...state,
              settings: {
                ...state.settings,
                shortcuts: { ...DEFAULT_SHORTCUTS },
              },
            }));
            if (mounted.current) {
              if (saved) tell("Default keyboard shortcuts restored.");
              else setError("Defaults could not be saved. Try again.");
            }
          } catch (err) {
            if (mounted.current) setError((err as Error).message);
          } finally {
            if (mounted.current) setSaving(false);
          }
        }}
      >
        Reset to defaults
      </button>
    </section>
  );
}

export default ShortcutSettings;
