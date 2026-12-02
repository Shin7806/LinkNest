import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Bookmark, ListFilter, X } from "lucide-react";
import { EMPTY_FILTER, SOURCE_LABELS, isFiltering } from "./library-search.mjs";
import { tagCounts } from "./annotations.mjs";
import { parseSource } from "./model.mjs";
import type { Filter, Video } from "./types";

const STATUS: [string, string][] = [["all", "Any"], ["unwatched", "Unwatched"], ["watching", "In progress"], ["watched", "Watched"]];
const labels = SOURCE_LABELS as Record<string, string>;

export function FilterButton({ videos, value, onChange }: { videos: Video[]; value: Filter; onChange: (filter: Filter) => void }) {
  const active = Number(value.source !== "all") + Number(value.status !== "all") + Number(!!value.tag);
  return <Popover.Root>
    <Popover.Trigger className="control" aria-label={active ? `Filter videos, ${active} active` : "Filter videos"} data-active={active > 0 || undefined}><ListFilter size={15} /><span>Filter</span>{active > 0 && <b>{active}</b>}</Popover.Trigger>
    <Popover.Portal><Popover.Positioner className="floating-layer" align="end" sideOffset={6} collisionPadding={8}>
      <Popover.Popup className="filter-popup glass"><FilterOptions videos={videos} value={value} onChange={onChange} /></Popover.Popup>
    </Popover.Positioner></Popover.Portal>
  </Popover.Root>;
}
function FilterOptions({ videos, value, onChange }: { videos: Video[]; value: Filter; onChange: (filter: Filter) => void }) {
  const kinds = [...new Set(videos.map((v) => parseSource(v.url).kind).map((k) => (k === "hls" ? "direct" : k)))].sort();
  const tags = tagCounts(videos).sort((a, b) => b.count - a.count).slice(0, 16);
  const group = (title: string, key: keyof Filter, options: [string, string][]) => <fieldset><legend>{title}</legend><div className="chips">
    {options.map(([id, label]) => <button type="button" className="chip" key={id} aria-pressed={value[key] === id} onClick={() => onChange({ ...value, [key]: id })}>{label}</button>)}
  </div></fieldset>;
  return <>
    {group("Watch status", "status", STATUS)}
    {kinds.length > 1 && group("Source", "source", [["all", "Any"], ...kinds.map((k): [string, string] => [k, labels[k]])])}
    {tags.length > 0 && group("Tag", "tag", [["", "Any"], ...tags.map(({ tag }): [string, string] => [tag, "#" + tag])])}
  </>;
}
/** Shows what is narrowing the list, and lets a useful combination be kept. */
export function ActiveFilters({ value, count, onChange, onSave }: { value: Filter; count: number; onChange: (filter: Filter) => void; onSave?: (name: string) => void }) {
  const [naming, setNaming] = useState(false), [name, setName] = useState("");
  if (!isFiltering(value)) return null;
  const chip = (label: string, patch: Partial<Filter>) => <button className="chip" key={label} aria-label={`Remove filter ${label}`} onClick={() => onChange({ ...value, ...patch })}>{label}<X size={12} /></button>;
  return <div className="active-filters">
    {value.query.trim() && chip(`“${value.query.trim()}”`, { query: "" })}
    {value.status !== "all" && chip(STATUS.find(([id]) => id === value.status)?.[1] || value.status, { status: "all" })}
    {value.source !== "all" && chip(labels[value.source] || value.source, { source: "all" })}
    {value.tag && chip("#" + value.tag, { tag: "" })}
    <button className="text-button" onClick={() => onChange({ ...EMPTY_FILTER })}>Clear</button>
    <span className="filter-count" role="status">{count} {count === 1 ? "video" : "videos"}</span>
    {onSave && (naming
      ? <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onSave(name.trim()); setNaming(false); setName(""); } }}><input autoFocus aria-label="Name this view" placeholder="Name this view" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setNaming(false); } }} /><button className="secondary" disabled={!name.trim()}>Save</button></form>
      : <button className="text-button" onClick={() => setNaming(true)}><Bookmark size={14} />Save as view</button>)}
  </div>;
}
