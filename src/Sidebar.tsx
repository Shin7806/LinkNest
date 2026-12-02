import { brand } from "./brand.mjs";
import { useState } from "react";
import { Bookmark, CheckCircle2, ChevronRight, Film, Hash, Heart, Home, Pencil, Pin, PinOff, Plus, Settings, ShieldAlert, Trash2, X } from "lucide-react";
import { ActionMenu } from "./Menu";
import { FolderGlyph } from "./Personalization";
import { Mark, Wordmark } from "./ui";
import { tagCounts } from "./annotations.mjs";
import { backupHealth } from "./transfer.mjs";
import type { Folder, Library } from "./types";

type Props = {
  library: Library;
  demo: boolean;
  view: string | null;
  collapsed: Set<string>;
  selectedFolders: string[] | null;
  onNavigate: (view: string) => void;
  onToggleFolder: (id: string, open: boolean) => void;
  onNewFolder: () => void;
  onEditFolder: (folder: Folder) => void;
  onRemoveFolder: (folder: Folder) => void;
  onPinFolder: (id: string) => void;
  onSelectFolder: (id: string) => void;
  onToggleSelected: (id: string) => void;
  onRenameTag: (tag: string) => void;
  onRemoveView: (id: string) => void;
  onDrop: (event: React.DragEvent, target: string | null) => void;
  onSettings: (tab?: string) => void;
  onClose: () => void;
};
export const dropTarget = (onDrop: (event: React.DragEvent) => void) => ({
  onDragOver: (e: React.DragEvent) => { e.preventDefault(); e.currentTarget.classList.add("drag-over"); },
  onDragLeave: (e: React.DragEvent) => e.currentTarget.classList.remove("drag-over"),
  onDrop: (e: React.DragEvent) => { e.stopPropagation(); e.currentTarget.classList.remove("drag-over"); onDrop(e); },
});

export function Sidebar(props: Props) {
  const { library, view, onNavigate } = props;
  const [allTags, setAllTags] = useState(false);
  const tags = tagCounts(library.videos), shownTags = allTags ? tags : tags.slice(0, 8);
  const health = backupHealth(library), trash = library.trash?.length || 0;
  const item = (id: string, label: string, Icon: typeof Home, count?: number, extra = {}) =>
    <button className="nav-item" aria-label={label} aria-current={view === id ? "page" : undefined} onClick={() => onNavigate(id)} {...extra}>
      <Icon size={17} /><span>{label}</span>{!!count && <small>{count}</small>}
    </button>;

  const tree = (folder: Folder, ancestors: string[] = []): React.ReactNode => {
    const children = library.folders.filter((c) => c.parentId === folder.id && !ancestors.includes(c.id));
    const open = !props.collapsed.has(folder.id), title = folder.driveAccount ? `${folder.name} · ${folder.driveAccount}` : folder.name;
    const glyph = <FolderGlyph folder={{ ...folder, driveId: ancestors.length ? undefined : folder.driveId }} size={17} />;
    return <div key={folder.id}>
      <div className="folder-row" data-active={view === folder.id || undefined} style={{ "--depth": ancestors.length } as React.CSSProperties} {...dropTarget((e) => props.onDrop(e, folder.id))}>
        {children.length > 0
          ? <button type="button" className="folder-expand" aria-label={`${open ? "Collapse" : "Expand"} folder ${folder.name}`} aria-expanded={open} aria-controls={`folder-children-${folder.id}`} onClick={() => props.onToggleFolder(folder.id, !open)}>{glyph}<ChevronRight size={15} className="folder-chevron" /></button>
          : <span className="folder-expand" aria-hidden="true">{glyph}</span>}
        <button type="button" className="folder-name" title={title} aria-label={title} aria-current={view === folder.id ? "page" : undefined}
          onKeyDown={(e) => { if (children.length && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); props.onToggleFolder(folder.id, e.key === "ArrowRight"); } }}
          onClick={() => { onNavigate(folder.id); if (children.length && !open) props.onToggleFolder(folder.id, true); }}>{folder.name}</button>
        {folder.pinned && <Pin size={12} className="folder-pinned" aria-label="Pinned" />}
        {props.selectedFolders
          ? <input type="checkbox" checked={props.selectedFolders.includes(folder.id)} aria-label={`Select folder ${folder.name}`} onChange={() => props.onToggleSelected(folder.id)} />
          : <ActionMenu className="row-menu" label={`Options for folder ${folder.name}`} entries={[
            { label: "Edit folder", icon: <Pencil size={15} />, onSelect: () => props.onEditFolder(folder) },
            !folder.parentId && { label: folder.pinned ? "Unpin" : "Pin to top", icon: folder.pinned ? <PinOff size={15} /> : <Pin size={15} />, onSelect: () => props.onPinFolder(folder.id) },
            { label: "Select", icon: <CheckCircle2 size={15} />, onSelect: () => props.onSelectFolder(folder.id) },
            "separator",
            { label: "Remove folder", icon: <Trash2 size={15} />, danger: true, onSelect: () => props.onRemoveFolder(folder) },
          ]} />}
      </div>
      {children.length > 0 && <div id={`folder-children-${folder.id}`} hidden={!open}>{children.map((c) => tree(c, [...ancestors, folder.id]))}</div>}
    </div>;
  };

  return <>
    <div className="sidebar-brand">
      <button className="brand" aria-label={brand.name + " home"} onClick={() => onNavigate("home")}><Mark small /><Wordmark /></button>
      <button className="icon-button sidebar-close" onClick={props.onClose} aria-label="Close navigation"><X size={18} /></button>
    </div>
    <div className="sidebar-scroll">
      <nav aria-label="Library">
        {item("home", "Home", Home, undefined, dropTarget((e) => props.onDrop(e, null)))}
        {item("all", "All videos", Film, library.videos.length)}
        {item("favorites", "Favorites", Heart)}
      </nav>
      <div className="sidebar-label"><h2>Folders</h2><button className="icon-button" onClick={props.onNewFolder} aria-label="Create folder"><Plus size={15} /></button></div>
      <nav aria-label="Your folders">
        {library.folders.filter((f) => !f.parentId).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)).map((f) => tree(f))}
        {!library.folders.length && <button className="nav-item quiet" onClick={props.onNewFolder}><Plus size={16} /><span>New folder</span></button>}
      </nav>
      {!!library.views?.length && <>
        <div className="sidebar-label"><h2>Saved views</h2></div>
        <nav aria-label="Saved views">{library.views.map((v) => <div className="folder-row" key={v.id} data-active={view === "saved:" + v.id || undefined}>
          <span className="folder-expand" aria-hidden="true"><Bookmark size={16} /></span>
          <button className="folder-name" aria-current={view === "saved:" + v.id ? "page" : undefined} onClick={() => onNavigate("saved:" + v.id)}>{v.name}</button>
          <ActionMenu className="row-menu" label={`Options for view ${v.name}`} entries={[{ label: "Remove view", icon: <Trash2 size={15} />, danger: true, onSelect: () => props.onRemoveView(v.id) }]} />
        </div>)}</nav>
      </>}
      {tags.length > 0 && <>
        <div className="sidebar-label"><h2>Tags</h2></div>
        <nav aria-label="Tags">{shownTags.map(({ tag, count }) => <div className="folder-row" key={tag} data-active={view === "tag:" + tag || undefined}>
          <span className="folder-expand" aria-hidden="true"><Hash size={15} /></span>
          <button className="folder-name" aria-current={view === "tag:" + tag ? "page" : undefined} onClick={() => onNavigate("tag:" + tag)}>{tag}</button>
          <small>{count}</small>
          <ActionMenu className="row-menu" label={`Options for tag ${tag}`} entries={[{ label: "Rename or remove", icon: <Pencil size={15} />, onSelect: () => props.onRenameTag(tag) }]} />
        </div>)}
          {tags.length > 8 && <button className="nav-item quiet" onClick={() => setAllTags(!allTags)}><span>{allTags ? "Show fewer" : `Show all ${tags.length}`}</span></button>}
        </nav>
      </>}
    </div>
    <div className="sidebar-foot">
      {!props.demo && (health.level === "none" || health.level === "stale") && <button className="backup-nudge" onClick={() => props.onSettings("storage")}>
        <ShieldAlert size={17} /><span><strong>{health.level === "none" ? "Not backed up yet" : `${health.added} new since backup`}</strong><small>Keep a copy somewhere safe</small></span>
      </button>}
      {(trash > 0 || view === "trash") && item("trash", "Trash", Trash2, trash)}
      <div className="profile-row">
        <button className="nav-item" aria-label="Your profile" onClick={() => props.onSettings("profile")}><Avatar library={library} /><span>{library.profile.name}</span></button>
        <button className="icon-button" aria-label="Settings" onClick={() => props.onSettings()}><Settings size={17} /></button>
      </div>
    </div>
  </>;
}
export function Avatar({ library }: { library: Library }) {
  return <span className="avatar">{library.profile.avatar ? <img src={library.profile.avatar} alt="" /> : <span aria-hidden="true">{library.profile.name.trim()[0]?.toLocaleUpperCase() || "F"}</span>}</span>;
}
