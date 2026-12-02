import { memo } from "react";
import { Check, CheckCircle2, Copy, ExternalLink, Folder as FolderIcon, Heart, ListEnd, ListStart, MoveRight, Pencil, Play, RefreshCw, RotateCcw, StickyNote, Trash2 } from "lucide-react";
import { ActionMenu, ContextActions, type MenuEntry } from "./Menu";
import { FolderGlyph } from "./Personalization";
import { dropTarget } from "./Sidebar";
import { Cover, sourceLabel } from "./ui";
import { formatTime, parseSource } from "./model.mjs";
import { watchStatus } from "./annotations.mjs";
import type { Folder, Video } from "./types";

export type VideoActions = {
  play: (video: Video, at?: number) => void;
  favorite: (id: string) => void;
  edit: (video: Video) => void;
  move: (video: Video) => void;
  remove: (video: Video) => void;
  select: (id: string) => void;
  toggleSelected: (id: string) => void;
  queue: (id: string, position: "next" | "end") => void;
  watched: (id: string, watched: boolean) => void;
  copy: (video: Video) => void;
  tag: (tag: string) => void;
};
export const VideoCard = memo(function VideoCard({ video, row, selecting, selected, folder, actions }: { video: Video; row: boolean; selecting: boolean; selected: boolean; folder?: string; actions: VideoActions }) {
  const source = parseSource(video.url), status = watchStatus(video);
  const percent = status === "watched" ? 100 : video.duration ? Math.min(100, (video.progress / video.duration) * 100) : 0;
  const activate = () => (selecting ? actions.toggleSelected(video.id) : actions.play(video));
  const notes = (video.note ? 1 : 0) + (video.moments?.length || 0);
  const entries: MenuEntry[] = [
    { label: "Play next", icon: <ListStart size={15} />, onSelect: () => actions.queue(video.id, "next") },
    { label: "Add to queue", icon: <ListEnd size={15} />, onSelect: () => actions.queue(video.id, "end") },
    "separator",
    { label: "Edit details", icon: <Pencil size={15} />, onSelect: () => actions.edit(video) },
    { label: "Move to folder", icon: <MoveRight size={15} />, onSelect: () => actions.move(video) },
    { label: status === "watched" ? "Mark as unwatched" : "Mark as watched", icon: status === "watched" ? <RotateCcw size={15} /> : <CheckCircle2 size={15} />, onSelect: () => actions.watched(video.id, status !== "watched") },
    { label: "Select", icon: <Check size={15} />, onSelect: () => actions.select(video.id) },
    "separator",
    { label: "Copy link", icon: <Copy size={15} />, onSelect: () => actions.copy(video) },
    { label: "Open original", icon: <ExternalLink size={15} />, href: video.url },
    "separator",
    { label: "Move to trash", icon: <Trash2 size={15} />, danger: true, onSelect: () => actions.remove(video) },
  ];
  return <ContextActions entries={entries} className={"video-card" + (row ? " as-row" : "") + (selected ? " selected" : "")} draggable
    onDragStart={(e) => { e.dataTransfer.setData("application/x-linknest-video", video.id); e.dataTransfer.effectAllowed = "move"; }}>
    <div className="card-media">
      <button className="card-picture" onClick={activate} aria-label={`${selecting ? "Select" : "Play"} ${video.title}`}>
        <Cover video={video} />
        {!selecting && <span className="card-play"><Play size={18} fill="currentColor" /></span>}
        {status === "watched" ? <span className="media-badge"><Check size={12} />Watched</span> : video.duration > 0 && <span className="media-badge">{formatTime(video.duration)}</span>}
        {percent > 0 && status !== "watched" && <span className="watch-progress"><i style={{ width: percent + "%" }} /></span>}
      </button>
      {selecting
        ? <label className="card-check"><input type="checkbox" checked={selected} aria-label={`Select video ${video.title}`} onChange={() => actions.toggleSelected(video.id)} /></label>
        : <button className="card-heart" aria-label={`${video.favorite ? "Remove from" : "Add to"} favorites: ${video.title}`} aria-pressed={video.favorite} onClick={() => actions.favorite(video.id)}><Heart size={16} fill={video.favorite ? "currentColor" : "none"} /></button>}
    </div>
    <div className="card-info">
      <button className="card-title" onClick={activate} title={video.title}>{video.title}</button>
      <p className="card-meta">
        <span>{video.creator?.trim() || sourceLabel(source.kind)}</span>
        {folder && <span className="card-folder"><FolderIcon size={12} />{folder}</span>}
        {notes > 0 && <span title={`${notes} ${notes === 1 ? "note" : "notes"}`}><StickyNote size={12} />{notes}</span>}
      </p>
      {!!video.tags?.length && <p className="card-tags">{video.tags.slice(0, 3).map((t) => <button key={t} onClick={() => actions.tag(t)}>#{t}</button>)}{video.tags.length > 3 && <span>+{video.tags.length - 3}</span>}</p>}
      <ActionMenu className="card-menu-button" label={`Options for ${video.title}`} entries={entries} />
    </div>
  </ContextActions>;
});

export function ContinueRow({ videos, onPlay }: { videos: Video[]; onPlay: (video: Video) => void }) {
  if (!videos.length) return null;
  return <section className="continue" aria-labelledby="continue-title">
    <h2 id="continue-title">Continue watching</h2>
    <div className="continue-row">{videos.map((v) => {
      const left = v.duration > 0 ? Math.max(0, v.duration - v.progress) : 0;
      return <button key={v.id} onClick={() => onPlay(v)} aria-label={`Resume ${v.title} at ${formatTime(v.progress)}`}>
        <Cover video={v} />
        <span><strong>{v.title}</strong><small>{left ? `${left >= 60 ? Math.round(left / 60) + " min" : Math.ceil(left) + " sec"} left` : `At ${formatTime(v.progress)}`}</small>
          {v.duration > 0 && <span className="watch-progress"><i style={{ width: Math.min(100, (v.progress / v.duration) * 100) + "%" }} /></span>}</span>
      </button>;
    })}</div>
  </section>;
}

export function FolderCard({ folder, count, selecting, selected, onOpen, onToggle, onSelect, onEdit, onRemove, onRefresh, onDrop }: {
  folder: Folder; count: number; selecting: boolean; selected: boolean; onOpen: () => void; onToggle: () => void; onSelect: () => void; onEdit: () => void; onRemove: () => void; onRefresh: () => void; onDrop: (e: React.DragEvent) => void;
}) {
  const entries: MenuEntry[] = [
    { label: "Edit folder", icon: <Pencil size={15} />, onSelect: onEdit },
    { label: "Select", icon: <Check size={15} />, onSelect },
    !!folder.driveId && { label: "Refresh from Drive", icon: <RefreshCw size={15} />, onSelect: onRefresh },
    "separator",
    { label: "Remove folder", icon: <Trash2 size={15} />, danger: true, onSelect: onRemove },
  ];
  return <ContextActions entries={entries} className={"folder-card" + (selected ? " selected" : "")} draggable
    onDragStart={(e) => { e.dataTransfer.setData("application/x-linknest-folder", folder.id); e.dataTransfer.effectAllowed = "move"; }} {...dropTarget(onDrop)}>
    {selecting && <input type="checkbox" checked={selected} aria-label={`Select folder ${folder.name}`} onChange={onToggle} />}
    <button className="folder-open" onClick={selecting ? onToggle : onOpen}>
      <span className="folder-icon"><FolderGlyph folder={folder} size={20} /></span>
      <span><strong>{folder.name}</strong><small title={folder.driveAccount}>{count} {count === 1 ? "video" : "videos"}{folder.driveId ? " · Drive" : ""}</small></span>
    </button>
    <ActionMenu label={`Options for folder ${folder.name}`} entries={entries} />
  </ContextActions>;
}
