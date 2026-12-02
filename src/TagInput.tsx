import { useId, useState } from "react";
import { X } from "lucide-react";
import { normalizeTag, normalizeTags } from "./annotations.mjs";

/** Type and press Enter or comma. Suggestions come from tags already in the library. */
export function TagInput({ value, onChange, suggestions = [], id, label = "Tags" }: { value: string[]; onChange: (tags: string[]) => void; suggestions?: string[]; id?: string; label?: string }) {
  const [text, setText] = useState(""), list = useId();
  const add = (raw: string) => {
    if (raw.split(",").some((part) => normalizeTag(part))) onChange(normalizeTags([...value, ...raw.split(",")]));
    setText("");
  };
  const used = new Set(value.map((t) => t.toLocaleLowerCase()));
  return <div className="tag-input">
    {value.map((tag) => <span className="tag-chip" key={tag}>{tag}<button type="button" aria-label={`Remove tag ${tag}`} onClick={() => onChange(value.filter((t) => t !== tag))}><X size={12} /></button></span>)}
    <input id={id} aria-label={label} list={list} value={text} placeholder={value.length ? "" : "Add a tag…"} maxLength={200}
      onChange={(e) => {
        const next = e.target.value;
        if (next.includes(",")) add(next);
        // Picking a datalist suggestion fires a plain input event without a typed character.
        else if (!(e.nativeEvent as InputEvent).inputType && suggestions.includes(next)) add(next);
        else setText(next);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && text.trim()) { e.preventDefault(); add(text); }
        else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
      }}
      onBlur={() => { if (text.trim()) add(text); }} />
    <datalist id={list}>{suggestions.filter((t) => !used.has(t.toLocaleLowerCase())).map((t) => <option key={t} value={t} />)}</datalist>
  </div>;
}
