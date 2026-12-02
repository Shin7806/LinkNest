import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string; icon?: ReactNode };
export type SelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label: string;
  id?: string;
};

/** A select-only combobox. Focus stays on its trigger, including inside dialogs. */
export function Select({ value, onChange, options, label, id }: SelectProps) {
  const generatedId = useId();
  const triggerId = id || `fk-select-${generatedId}`;
  const listId = `${triggerId}-list`;
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<CSSProperties>({
    visibility: "hidden",
  });
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = options[selectedIndex];
  const activeIndex =
    active >= 0 && active < options.length ? active : selectedIndex;

  const close = (restoreFocus = false) => {
    setOpen(false);
    search.current = { text: "", time: 0 };
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  };
  const expand = (index = selectedIndex >= 0 ? selectedIndex : 0) => {
    if (!options.length) return;
    search.current = { text: "", time: 0 };
    setActive(index);
    setOpen(true);
  };
  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    close(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop || 0;
      const viewportLeft = viewport?.offsetLeft || 0;
      const viewportWidth = viewport?.width || window.innerWidth;
      const viewportHeight = viewport?.height || window.innerHeight;
      const margin = 8;
      const gap = 6;
      const below = viewportTop + viewportHeight - rect.bottom - gap - margin;
      const above = rect.top - viewportTop - gap - margin;
      const desiredHeight = Math.min(320, options.length * 40 + 10);
      const flipped = below < desiredHeight && above > below;
      const maxHeight = Math.max(0, Math.min(320, flipped ? above : below));
      const width = Math.min(
        rect.width,
        Math.max(0, viewportWidth - margin * 2),
      );
      setPosition({
        width,
        maxHeight,
        left: Math.max(
          viewportLeft + margin,
          Math.min(rect.left, viewportLeft + viewportWidth - width - margin),
        ),
        top: flipped ? undefined : rect.bottom + gap,
        bottom: flipped ? window.innerHeight - rect.top + gap : undefined,
        visibility: "visible",
      });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !menu.current?.contains(target))
        setOpen(false);
    };
    const scrolled = (event: Event) => {
      if (event.target instanceof Node && menu.current?.contains(event.target))
        return;
      place();
    };
    place();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", scrolled, true);
    const fullscreenChanged = () => setOpen(false);
    document.addEventListener("fullscreenchange", fullscreenChanged);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", scrolled, true);
      document.removeEventListener("fullscreenchange", fullscreenChanged);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    const list = menu.current;
    const item = list?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    if (!list || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }, [open, activeIndex, position]);

  useEffect(() => {
    if (!options.length) setOpen(false);
  }, [options.length]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const count = options.length;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      close();
      return;
    }
    if (!count) return;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? count - 1
            : !open
              ? selectedIndex >= 0
                ? selectedIndex
                : event.key === "ArrowUp"
                  ? count - 1
                  : 0
              : (activeIndex + (event.key === "ArrowDown" ? 1 : -1) + count) %
                count;
      if (!open) expand(next);
      else setActive(next);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      // Space continues an in-progress typeahead query (e.g. "Google Drive").
      if (
        event.key !== " " ||
        !search.current.text ||
        Date.now() - search.current.time > 700
      ) {
        event.preventDefault();
        if (open) choose(activeIndex);
        else expand();
        return;
      }
    }
    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      const now = Date.now();
      const previous =
        now - search.current.time < 700 ? search.current.text : "";
      const query = (previous + event.key).toLocaleLowerCase();
      search.current = { text: query, time: now };
      const repeated = [...query].every((character) => character === query[0]);
      const prefix = repeated ? query[0] : query;
      const start = repeated
        ? Math.max(-1, open ? activeIndex : selectedIndex) + 1
        : Math.max(0, open ? activeIndex : selectedIndex);
      const match = Array.from(
        { length: count },
        (_, offset) => (start + offset) % count,
      ).find((index) =>
        options[index].label.toLocaleLowerCase().startsWith(prefix),
      );
      if (match !== undefined) {
        if (open) setActive(match);
        else onChange(options[match].value);
      }
    }
  };

  return (
    <>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        className={`fk-select${open ? " is-open" : ""}`}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={
          open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
        }
        disabled={!options.length}
        onKeyDown={onKeyDown}
        onBlur={() => close()}
        onClick={() => (open ? close() : expand())}
      >
        {selected?.icon && (
          <span className="fk-select-icon" aria-hidden="true">
            {selected.icon}
          </span>
        )}
        <span className="fk-select-value">{selected?.label || label}</span>
        <ChevronDown className="fk-select-caret" size={14} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={listId}
            role="listbox"
            aria-label={label}
            className="fk-select-menu"
            style={position}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.value === value}
                data-option-index={index}
                className={`fk-select-option${index === activeIndex ? " is-active" : ""}`}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(index)}
              >
                {option.icon && (
                  <span className="fk-select-icon" aria-hidden="true">
                    {option.icon}
                  </span>
                )}
                <span className="fk-select-value">{option.label}</span>
                {option.value === value && (
                  <Check
                    className="fk-select-check"
                    size={14}
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>,
          document.fullscreenElement || document.body,
        )}
    </>
  );
}

export default Select;
