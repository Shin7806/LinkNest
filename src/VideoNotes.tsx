import { useEffect, useRef, useState } from "react";
import { BookmarkPlus, Check, CheckCircle2, X } from "lucide-react";
import { TagInput } from "./TagInput";
import { normalizeMoments, parseTimestamp, watchStatus } from "./annotations.mjs";
import { formatTime } from "./model.mjs";
import type { Moment, Video } from "./types";

type Props = {
  video: Video;
  /** Reads the player's position, or null when this provider does not share it. */
  position: (() => number) | null;
  onSeek: (time: number) => void;
  /** Changes are applied to the newest saved copy, so quick edits never overwrite each other. */
  onUpdate: (change: (v: Video) => Partial<Video>) => void;
  onWatched: (watched: boolean) => void;
  tags: string[];
};
export function VideoNotes({ video, position, onSeek, onUpdate, onWatched, tags }: Props) {
  const [note, setNote] = useState(video.note || ""), [at, setAt] = useState(""), [focus, setFocus] = useState<number | null>(null);
  const draft = useRef(note), saved = useRef(video.note || ""), update = useRef(onUpdate);
  draft.current = note;
  update.current = onUpdate;
  const flush = () => {
    if (draft.current === saved.current) return;
    saved.current = draft.current;
    const note = draft.current.trim() ? draft.current : undefined;
    update.current(() => ({ note }));
  };
  useEffect(() => { const timer = setTimeout(flush, 800); return () => clearTimeout(timer); }, [note]);
  useEffect(() => () => flush(), []);
  // Accept edits from elsewhere unless something is being typed here.
  useEffect(() => { if (draft.current === saved.current && (video.note || "") !== saved.current) { saved.current = video.note || ""; setNote(saved.current); } }, [video.note]);

  const moments = video.moments || [], status = watchStatus(video);
  const setMoments = (change: (moments: Moment[]) => Moment[]) => onUpdate((v) => ({ moments: normalizeMoments(change(v.moments || [])) }));
  const add = (time: number) => {
    const second = Math.floor(time);
    setMoments((list) => [...list, { time: second, text: "" }]);
    setFocus(second);
    setAt("");
  };
  const typed = parseTimestamp(at) || (/^0(:0?0)?$/.test(at.trim()) ? 0 : null);
  return <div className="notes-panel">
    <section aria-labelledby="moments-title">
      <header><h3 id="moments-title">Moments</h3>{position && <button className="secondary" onClick={() => add(position())}><BookmarkPlus size={15} />Mark this moment</button>}</header>
      {moments.length > 0 && <ol className="moments">{moments.map((m) => <MomentRow key={m.time} moment={m} autoFocus={focus === m.time} onSeek={() => onSeek(m.time)} onText={(text) => setMoments((list) => list.map((x) => (x.time === m.time ? { ...x, text } : x)))} onRemove={() => setMoments((list) => list.filter((x) => x.time !== m.time))} />)}</ol>}
      {!moments.length && <p className="field-hint">{position ? "Pause on something useful and mark it. You can jump back to it and find it in search." : "This player doesn’t share its position. Type a time to mark a moment."}</p>}
      {!position && <form className="moment-form" onSubmit={(e) => { e.preventDefault(); if (typed !== null) add(typed); }}><input aria-label="Time of the moment" placeholder="2:14" value={at} onChange={(e) => setAt(e.target.value)} /><button className="secondary" disabled={typed === null}>Mark</button></form>}
    </section>
    <section><label className="field-label" htmlFor="player-note">Note</label><textarea id="player-note" value={note} onChange={(e) => setNote(e.target.value)} onBlur={flush} rows={4} maxLength={5000} placeholder="Why are you keeping this?" /></section>
    <section><label className="field-label" htmlFor="player-tags">Tags</label><TagInput id="player-tags" value={video.tags || []} onChange={(next) => onUpdate(() => ({ tags: next }))} suggestions={tags} /></section>
    <button className="watched-toggle" aria-pressed={status === "watched"} onClick={() => onWatched(status !== "watched")}>{status === "watched" ? <><Check size={16} />Watched</> : <><CheckCircle2 size={16} />Mark as watched</>}</button>
  </div>;
}

function MomentRow({ moment, autoFocus, onSeek, onText, onRemove }: { moment: Moment; autoFocus: boolean; onSeek: () => void; onText: (text: string) => void; onRemove: () => void }) {
  const [text, setText] = useState(moment.text), input = useRef<HTMLInputElement>(null);
  useEffect(() => setText(moment.text), [moment.text]);
  useEffect(() => { if (autoFocus) input.current?.focus(); }, [autoFocus]);
  const save = () => { if (text.trim() !== moment.text) onText(text.trim()); };
  return <li>
    <button className="moment-time" onClick={onSeek} aria-label={`Play from ${formatTime(moment.time)}${moment.text ? ", " + moment.text : ""}`}>{formatTime(moment.time)}</button>
    <input ref={input} aria-label={`Description of ${formatTime(moment.time)}`} value={text} maxLength={500} placeholder="What happens here?" onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    <button className="icon-button" aria-label={`Remove moment at ${formatTime(moment.time)}`} onClick={onRemove}><X size={14} /></button>
  </li>;
}
