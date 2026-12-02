import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Grid2X2, List, ChevronDown, Minus, Plus } from "lucide-react";
import { normalizeLayout } from "./layout.mjs";

export type LayoutValue = { mode: "grid" | "list"; columns: number; rows: number };
type Props = { label: string; value: LayoutValue; onChange: (value: LayoutValue) => void };

export function LayoutPicker({ label, value, onChange }: Props) {
  const normalized = normalizeLayout(value);
  const [rowText,setRowText]=useState(String(normalized.rows));
  useEffect(()=>setRowText(String(normalized.rows)),[normalized.rows]);
  const applyRows=(rows:number)=>{const bounded=Math.max(1,Math.min(50,Math.round(rows)));setRowText(String(bounded));onChange({...normalized,mode:'list',rows:bounded})};
  const [open, setOpen] = useState(false);
  const [pendingMode, setPendingMode] = useState<LayoutValue["mode"]>(normalized.mode);
  const [preview, setPreview] = useState({ columns: normalized.columns, rows: normalized.rows });
  const [position, setPosition] = useState<CSSProperties>({ visibility: "hidden" });
  const id = useId();
  const listId = `fk-layout-${id}`;
  const root = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const close = (restore = false) => {
    setOpen(false);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  const focusCell = (columns: number, rows: number) => {
    setPreview({ columns, rows });
    cells.current[(rows - 1) * 5 + columns - 1]?.focus({ preventScroll: true });
  };
  const select = (columns: number, rows: number) => {
    onChange({ mode: pendingMode, columns, rows });
    close(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const leftEdge = viewport?.offsetLeft || 0;
      const topEdge = viewport?.offsetTop || 0;
      const width = viewport?.width || window.innerWidth;
      const height = viewport?.height || window.innerHeight;
      const popupWidth = Math.min(224, Math.max(0, width - 16));
      const popupHeight = Math.min(popup.current?.offsetHeight || 224, Math.max(0, height - 16));
      const below = topEdge + height - rect.bottom - 6;
      const above = rect.top - topEdge - 6;
      const flip = below < popupHeight && above > below;
      const top = flip ? rect.top - popupHeight - 6 : rect.bottom + 6;
      setPosition({
        width: popupWidth,
        maxHeight: Math.max(0, height - 16),
        left: Math.max(leftEdge + 8, Math.min(rect.right - popupWidth, leftEdge + width - popupWidth - 8)),
        top: Math.max(topEdge + 8, Math.min(top, topEdge + height - popupHeight - 8)),
        visibility: "visible",
      });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !popup.current?.contains(target)) close();
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !popup.current?.contains(event.target)) place();
    };
    const fullscreen = () => close(true);
    place();
    if(pendingMode==="list")popup.current?.querySelector<HTMLInputElement>("input")?.focus();
    else focusCell(normalized.columns, normalized.rows);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", scroll, true);
    document.addEventListener("fullscreenchange", fullscreen);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", scroll, true);
      document.removeEventListener("fullscreenchange", fullscreen);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open, pendingMode]);

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault(); event.stopPropagation(); close(true); return;
    }
    if (event.key === "Tab") { close(); return; }
    if(pendingMode==="list")return;
    const focusedIndex = cells.current.findIndex(cell => cell === document.activeElement);
    let columns = focusedIndex >= 0 ? focusedIndex % 5 + 1 : normalized.columns;
    let rows = focusedIndex >= 0 ? Math.floor(focusedIndex / 5) + 1 : normalized.rows;
    if (event.key === "ArrowLeft") columns = Math.max(1, columns - 1);
    else if (event.key === "ArrowRight") columns = Math.min(5, columns + 1);
    else if (event.key === "ArrowUp") rows = Math.max(1, rows - 1);
    else if (event.key === "ArrowDown") rows = Math.min(5, rows + 1);
    else if (event.key === "Home") { columns = 1; rows = 1; }
    else if (event.key === "End") { columns = 5; rows = 5; }
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault(); event.stopPropagation(); select(columns, rows); return;
    } else return;
    event.preventDefault(); event.stopPropagation(); focusCell(columns, rows);
  };

  return (
    <div className="view-toggle fk-layout-picker" ref={root}>
      {(["grid", "list"] as const).map((mode) => (
        <div className={"layout-mode " + (normalized.mode === mode ? "active" : "")} key={mode}>
          <button type="button" aria-label={`${label}: ${mode} view`} aria-pressed={normalized.mode === mode}
            // A grid's few rows make a very short list, so start a list with a useful page.
            onClick={() => {setOpen(false); onChange({...normalized,mode,rows:mode==="list"&&normalized.mode==="grid"?15:normalized.rows});}}>
            {mode === "grid" ? <Grid2X2 size={16}/> : <List size={16}/>}
          </button>
          {normalized.mode === mode && <button type="button" className="layout-arrow" aria-label={`${label}: layout size`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? listId : undefined}
            onClick={event => {trigger.current=event.currentTarget;setPreview({columns:normalized.columns,rows:normalized.rows});setPendingMode(mode);setOpen(!open);}}>
            <ChevronDown size={16} style={{transform:open ? "rotate(180deg)" : undefined}}/>
          </button>}
        </div>
      ))}
      {open && createPortal(
        <div
          ref={popup}
          id={listId}
          role="dialog"
          aria-label={`${label} layout options`}
          className="fk-layout-popup"
          style={position}
          onKeyDown={keyDown}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null) && !root.current?.contains(event.relatedTarget as Node | null)) close();
          }}
        >
          {pendingMode==="list"?<div className="list-row-picker"><label htmlFor={`${listId}-rows`}>Rows per page</label><div className="row-stepper"><button type="button" aria-label="Fewer rows" disabled={normalized.rows<=1} onClick={()=>applyRows(normalized.rows-1)}><Minus size={17}/></button><input id={`${listId}-rows`} type="text" inputMode="numeric" pattern="[0-9]*" aria-label="Rows per page" value={rowText} onFocus={event=>event.target.select()} onChange={event=>{const value=event.target.value;if(!/^\d*$/.test(value))return;setRowText(value);if(value)applyRows(Number(value))}} onBlur={()=>setRowText(String(normalized.rows))}/><button type="button" aria-label="More rows" disabled={normalized.rows>=50} onClick={()=>applyRows(normalized.rows+1)}><Plus size={17}/></button></div></div>:<>
          <div className="fk-layout-grid" role="grid" aria-label={`${label} ${pendingMode} rectangle size`} aria-rowcount={5} aria-colcount={5}>
            {Array.from({ length: 5 }, (_, row) => (
              <div className="fk-layout-row" role="row" key={row}>
                {Array.from({ length: 5 }, (_, column) => {
                  const columns = column + 1, rows = row + 1;
                  const active = preview.columns === columns && preview.rows === rows;
                  return <button
                    key={column}
                    ref={(node) => { cells.current[row * 5 + column] = node; }}
                    type="button"
                    role="gridcell"
                    className={`fk-layout-cell${columns <= preview.columns && rows <= preview.rows ? " is-preview" : ""}${active ? " is-active" : ""}`}
                    aria-label={`${columns} columns by ${rows} rows`}
                    aria-selected={columns === normalized.columns && rows === normalized.rows}
                    aria-rowindex={rows}
                    aria-colindex={columns}
                    tabIndex={columns === normalized.columns && rows === normalized.rows ? 0 : -1}
                    onPointerEnter={(event) => { if (event.pointerType !== "touch") setPreview({ columns, rows }); }}
                    onFocus={() => setPreview({ columns, rows })}
                    onClick={() => select(columns, rows)}
                  />;
                })}
              </div>
            ))}
          </div>
          <p className="fk-layout-caption" role="status" aria-live="polite">{preview.columns} × {preview.rows} · {preview.columns * preview.rows} per page</p></>}

        </div>, document.fullscreenElement || document.body,
      )}
    </div>
  );
}

export default LayoutPicker;
