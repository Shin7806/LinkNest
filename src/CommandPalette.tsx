import { useMemo, useState } from "react";
import { Command } from "cmdk";
import { Dialog } from "@base-ui/react/dialog";
import { Film, FolderPlus, Hash, Heart, Home, Link2, Play, Search, Settings, SunMoon, Trash2, Upload } from "lucide-react";
import { Cover, sourceLabel } from "./ui";
import { FolderGlyph } from "./Personalization";
import { matchingMoment, searchLibrary } from "./library-search.mjs";
import { tagCounts } from "./annotations.mjs";
import { formatTime, parseSource } from "./model.mjs";
import type { Folder, Library, Video } from "./types";

const LIMIT = 8;
/** Search and jump anywhere. Results use the same matching as the library itself. */
export function CommandPalette({ library, onClose, onView, onVideo, onResults, onAdd, onNewFolder, onSettings, onTheme }: {
  library: Library; onClose: () => void; onView: (view: string) => void; onVideo: (video: Video, at?: number) => void; onResults: (query: string) => void;
  onAdd: (links?: string) => void; onNewFolder: () => void; onSettings: (tab?: string) => void; onTheme: () => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim();
  const { folders, videos }: { folders: Folder[]; videos: Video[] } = useMemo(() => searchLibrary(library, query), [library, query]);
  const tags = useMemo(() => (q ? tagCounts(library.videos).filter(({ tag }) => ("#" + tag).toLocaleLowerCase().includes(q.toLocaleLowerCase())).slice(0, 4) : []), [library.videos, q]);
  const run = (action: () => void) => () => { onClose(); action(); };
  const isLink = /^https?:\/\/\S+$/i.test(q);
  const commands = [
    { label: "Add a video link", icon: <Link2 size={16} />, action: () => onAdd() },
    { label: "New folder", icon: <FolderPlus size={16} />, action: onNewFolder },
    { label: "Go to Home", icon: <Home size={16} />, action: () => onView("home") },
    { label: "All videos", icon: <Film size={16} />, action: () => onView("all") },
    { label: "Favorites", icon: <Heart size={16} />, action: () => onView("favorites") },
    { label: "Import or export", icon: <Upload size={16} />, action: () => onSettings("storage") },
    { label: "Switch light or dark theme", icon: <SunMoon size={16} />, action: onTheme },
    { label: "Trash", icon: <Trash2 size={16} />, action: () => onView("trash") },
    { label: "Settings", icon: <Settings size={16} />, action: () => onSettings() },
  ].filter((c) => !q || c.label.toLocaleLowerCase().includes(q.toLocaleLowerCase()));
  return <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Backdrop className="dialog-backdrop" />
      <Dialog.Popup className="palette glass" aria-label="Search your library">
        <Command label="Search your library" shouldFilter={false} loop>
          <div className="palette-input"><Search size={18} /><Command.Input autoFocus value={query} onValueChange={setQuery} placeholder="Search titles, notes, tags and moments…" /><kbd>Esc</kbd></div>
          <Command.List>
            <Command.Empty>Nothing in your library matches “{q}”.</Command.Empty>
            {isLink && <Command.Item value="save-link" onSelect={run(() => onAdd(q))}><Link2 size={16} /><span>Save this link</span></Command.Item>}
            {videos.length > 0 && !isLink && <Command.Group heading={q ? "Videos" : "Recent videos"}>
              {videos.slice(0, LIMIT).map((v) => {
                const moment = matchingMoment(v, query);
                return <Command.Item key={v.id} value={"v" + v.id} onSelect={run(() => onVideo(v, moment?.time))}>
                  <Cover video={v} /><span><strong>{v.title}</strong><small>{moment ? `${formatTime(moment.time)} · ${moment.text}` : [sourceLabel(parseSource(v.url).kind), v.creator?.trim()].filter(Boolean).join(" · ")}</small></span><Play size={14} />
                </Command.Item>;
              })}
              {q && videos.length > LIMIT && <Command.Item value="all-results" onSelect={run(() => onResults(q))}><Search size={16} /><span>Show all {videos.length} results</span></Command.Item>}
            </Command.Group>}
            {folders.length > 0 && !isLink && <Command.Group heading="Folders">{folders.slice(0, 6).map((f) => <Command.Item key={f.id} value={"f" + f.id} onSelect={run(() => onView(f.id))}><FolderGlyph folder={f} size={16} /><span><strong>{f.name}</strong>{f.description && <small>{f.description}</small>}</span></Command.Item>)}</Command.Group>}
            {tags.length > 0 && <Command.Group heading="Tags">{tags.map(({ tag, count }) => <Command.Item key={tag} value={"t" + tag} onSelect={run(() => onView("tag:" + tag))}><Hash size={16} /><span>{tag}</span><small>{count}</small></Command.Item>)}</Command.Group>}
            {commands.length > 0 && !isLink && <Command.Group heading="Actions">{commands.map((c) => <Command.Item key={c.label} value={"c" + c.label} onSelect={run(c.action)}>{c.icon}<span>{c.label}</span></Command.Item>)}</Command.Group>}
          </Command.List>
        </Command>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
