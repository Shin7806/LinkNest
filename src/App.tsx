import { brand } from "./brand.mjs";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowRight, ChevronLeft, ChevronRight, CloudDownload, Film, FolderPlus, Heart, Link2, Menu, PanelLeft, Play, Plus, Search } from "lucide-react";
import { accentInk, readableAccent } from "./accent-color.mjs";
import { enqueue, loadQueue, moveInQueue, saveQueue } from "./queue.mjs";
import { expiredTrash, hasTag, purgeTrash, renameTag, restoreVideos, setWatched, trashVideos } from "./annotations.mjs";
import { recordPlaybackProgress } from "./history.mjs";
import { libraryInsights } from "./insights.mjs";
import { EMPTY_FILTER, filterVideos, folderMatches, isFiltering, sortVideos } from "./library-search.mjs";
import { normalizeLayout, paginateItems } from "./layout.mjs";
import { emptyLibrary, descendants, moveFolder, parseSource, removeFolder, uid } from "./model.mjs";
import { DEFAULT_SHORTCUTS, formatShortcut, matchesShortcut } from "./shortcuts.mjs";
import { libraryChannel, openLibraryDB, readLibrary, readRawLibrary, setAsideLibrary, updateLibrary } from "./storage.mjs";
import { appPath, takeCapture } from "./paths";
import { demoLibrary } from "./demo";
import { downloadFile, today } from "./download";
import { useMetadataRepair } from "./useMetadataRepair";
import { useSettingsRoute } from "./useSettingsRoute";
import { ContinueRow, FolderCard, VideoCard, type VideoActions } from "./Cards";
import { Dashboard } from "./Dashboard";
import { ActiveFilters, FilterButton } from "./FilterBar";
import { LayoutPicker } from "./LayoutPicker";
import { NavigationPanel } from "./NavigationPanel";
import { Notifications, notify } from "./Notifications";
import { Select } from "./Select";
import { Sidebar } from "./Sidebar";
import { TrashView } from "./TrashView";
import { Modal } from "./ui";
import type { Filter, Folder, Library, Tell, Video } from "./types";

// Opened on demand, and fetched while the browser is idle so they still open instantly.
const loadDialogs = () => import("./dialogs"), loadPalette = () => import("./CommandPalette"), loadPlayer = () => import("./Player");
const AddDialog = lazy(() => loadDialogs().then((m) => ({ default: m.AddDialog })));
const FolderDialog = lazy(() => loadDialogs().then((m) => ({ default: m.FolderDialog })));
const MoveDialog = lazy(() => loadDialogs().then((m) => ({ default: m.MoveDialog })));
const TagDialog = lazy(() => loadDialogs().then((m) => ({ default: m.TagDialog })));
const CommandPalette = lazy(() => loadPalette().then((m) => ({ default: m.CommandPalette })));
const BulkActions = lazy(() => import("./BulkActions").then((m) => ({ default: m.BulkActions })));
const Player = lazy(loadPlayer);
const SettingsPage = lazy(() => import("./SettingsPage"));
const DriveDialog = lazy(() => import("./DriveBrowserDialog"));
const DriveConnectionPrompt = lazy(() => import("./DriveConnectionPrompt").then((m) => ({ default: m.DriveConnectionPrompt })));

type Dialog =
  | { kind: "search" }
  | { kind: "add"; links?: string; title?: string; destination?: string | null; captured?: boolean }
  | { kind: "edit" | "move"; video: Video }
  | { kind: "folder"; folder?: Folder }
  | { kind: "folder-choice" }
  | { kind: "drive"; folder?: Folder; url?: string }
  | { kind: "remove-folder"; folder: Folder }
  | { kind: "tag"; tag: string }
  | null;

const tell: Tell = (text) => notify({ text });
const viewFromURL = () => new URLSearchParams(window.location.search).get("view") || "home";
const links = (text: string) => (text.match(/https?:\/\/[^\s<>"']+/gi) || []).join("\n");

export default function App() {
  const { settingsTab, openSettings: openSettingsRoute, closeSettings } = useSettingsRoute();
  const [library, setLibrary] = useState<Library>(() => emptyLibrary() as Library);
  const [demo, setDemo] = useState<Library | null>(null);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [damaged, setDamaged] = useState(false);
  const [view, setView] = useState(viewFromURL);
  const [filter, setFilter] = useState<Filter>({ ...EMPTY_FILTER });
  const [sort, setSort] = useState("recent");
  const [folderSort, setFolderSort] = useState("recent");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [seek, setSeek] = useState<{ id: string; time: number; key: number } | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [queueIds, setQueueIds] = useState<string[]>(() => { try { return loadQueue(window.localStorage); } catch { return []; } });
  const [pinnedQueue, setPinnedQueue] = useState(() => queueIds.length > 0);
  const [selecting, setSelecting] = useState(false);
  const [selectedVideos, setSelectedVideos] = useState<string[]>([]);
  const [selectedFolders, setSelectedFolders] = useState<string[]>([]);
  const [videoPage, setVideoPage] = useState(1);
  const [folderPage, setFolderPage] = useState(1);

  const actual = demo || library;
  const { settings } = actual;
  const db = useRef<any>(null), channel = useRef<ReturnType<typeof libraryChannel> | null>(null), serial = useRef(Promise.resolve());
  const latest = useRef({ library, demo });
  latest.current = { library, demo };
  const shortcuts = settings.shortcuts || DEFAULT_SHORTCUTS;

  // ---- Storage -------------------------------------------------------------
  const load = useCallback(async (connection: any) => {
    const saved = (await readLibrary(connection)) as Library | null;
    if (!saved) return;
    latest.current.library = saved;
    setLibrary(saved);
    return saved;
  }, []);
  const commit = useCallback((change: (s: Library) => Library, options?: { recovery?: string }): Promise<boolean> => {
    const inDemo = !!latest.current.demo;
    const task = serial.current.then(async () => {
      if (inDemo) {
        const next = change(latest.current.demo || (emptyLibrary() as Library));
        latest.current.demo = next;
        setDemo((current) => (current ? next : current));
      } else {
        if (!db.current) throw new Error("Local storage is unavailable. Reload to try again.");
        const saved = (await updateLibrary(db.current, change, options)) as Library;
        latest.current.library = saved;
        setLibrary(saved);
        channel.current?.announce();
      }
      return true;
    }).catch((error: Error) => { notify({ text: "Could not save: " + error.message }); return false; });
    serial.current = task.then(() => {});
    return task;
  }, []);
  useEffect(() => {
    let cancelled = false, connection: any;
    openLibraryDB().then(async (value) => {
      connection = value;
      if (cancelled) return connection.close();
      let saved;
      try { saved = await load(connection); }
      catch (error) {
        if (cancelled) return;
        db.current = connection;
        setDamaged(true);
        setStorageError((error as Error).message);
        return setReady(true);
      }
      if (cancelled) return;
      db.current = connection;
      channel.current = libraryChannel(() => { serial.current = serial.current.then(async () => { await load(connection); }).catch(() => {}); });
      if (saved) setCollapsed(new Set(saved.settings.closedFolderIds ?? saved.folders.map((f) => f.id)));
      setReady(true);
      const expired = expiredTrash(saved?.trash).map((v: Video) => v.id);
      if (expired.length) void commit((s) => purgeTrash(s, expired) as Library);
      openCapture();
    }).catch((error: Error) => {
      if (cancelled) return;
      setStorageError("Local storage could not open. " + error.message);
      setReady(true);
    });
    return () => { cancelled = true; channel.current?.close(); connection?.close(); };
  }, []);
  // The quick-save button reuses one window, so later saves arrive as a change of fragment.
  const openCapture = () => { const capture = takeCapture(); if (capture) setDialog({ kind: "add", ...capture, captured: true }); };
  useEffect(() => { window.addEventListener("hashchange", openCapture); return () => window.removeEventListener("hashchange", openCapture); }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => { for (const load of [loadPlayer, loadDialogs, loadPalette]) void load().catch(() => {}); }, 400);
    return () => clearTimeout(timer);
  }, [ready]);
  useMetadataRepair(actual, ready && !damaged, commit);
  useEffect(() => { if (!demo) { try { saveQueue(window.localStorage, pinnedQueue ? queueIds : []); } catch { /* Storage is blocked. */ } } }, [queueIds, pinnedQueue, demo]);

  // ---- Appearance ----------------------------------------------------------
  useEffect(() => {
    if (!ready) return; // Until then theme.js keeps the last theme, so nothing flashes.
    const root = document.documentElement, media = matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const theme = settings.theme === "system" ? (media.matches ? "light" : "dark") : settings.theme;
      const color = readableAccent(settings.customAccent || "#8763d0", theme);
      Object.assign(root.dataset, { theme, accent: settings.accent || "amber", density: settings.density || "comfortable", textSize: settings.textSize || "standard", reducedMotion: String(settings.reducedMotion) });
      root.style.setProperty("--custom-color", color);
      root.style.setProperty("--custom-ink", accentInk(color));
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg").trim() || "#100f0e");
      try { window.localStorage.setItem("linknest-theme", theme); } catch { /* Only used to avoid a flash on load. */ }
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [settings.theme, settings.accent, settings.customAccent, settings.density, settings.textSize, settings.reducedMotion, ready]);

  // ---- Navigation ----------------------------------------------------------
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const openSettings = useCallback((tab = "profile") => {
    setDialog(null);
    setMobileOpen(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    openSettingsRoute(tab);
  }, [openSettingsRoute]);
  const showView = useCallback((next: string) => {
    setView(next);
    const saved = next.startsWith("saved:") && (latest.current.demo || latest.current.library).views?.find((v) => "saved:" + v.id === next);
    setFilter(saved ? { source: saved.source, status: saved.status, tag: saved.tag, query: saved.query } : { ...EMPTY_FILTER });
    setMobileOpen(false);
    setMinimized(true);
  }, []);
  const navigate = useCallback((next: string, query = "") => {
    closeSettings();
    const url = appPath("library") + (next === "home" ? "" : "?view=" + encodeURIComponent(next));
    if (url !== window.location.pathname + window.location.search) window.history.pushState(null, "", url);
    showView(next);
    if (query) setFilter({ ...EMPTY_FILTER, query });
    window.scrollTo?.({ top: 0 });
  }, [closeSettings, showView]);
  useEffect(() => {
    const pop = () => { if (!/settings\/?$/.test(window.location.pathname)) showView(viewFromURL()); };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [showView]);
  // A saved view opened from a bookmark or refresh needs its filter once the library has loaded.
  useEffect(() => { if (ready && view.startsWith("saved:")) showView(view); }, [ready]);
  useEffect(() => { if (dialog) setMobileOpen(false); }, [dialog]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const editing = !!target?.closest?.('input,textarea,select,[contenteditable="true"]');
      if (e.defaultPrevented || document.querySelector('[role="listbox"],[role="menu"],[role="dialog"],.fk-layout-popup')) return;
      const run = (action: () => void) => { e.preventDefault(); action(); };
      if ((!editing || e.ctrlKey || e.metaKey) && matchesShortcut(e, shortcuts.search)) return run(() => setDialog({ kind: "search" }));
      if (editing || dialog) return;
      if (matchesShortcut(e, shortcuts.close) || e.key === "Escape") { if (selecting) run(clearSelection); else if (activeId && !minimized) run(() => setMinimized(true)); }
      else if (ready && matchesShortcut(e, shortcuts.addLink)) run(() => setDialog({ kind: "add" }));
      else if (ready && matchesShortcut(e, shortcuts.newFolder)) run(() => setDialog({ kind: "folder-choice" }));
      else if (matchesShortcut(e, shortcuts.settings)) run(() => openSettings());
      else if (matchesShortcut(e, shortcuts.help)) run(() => openSettings("shortcuts"));
    };
    // Pasting a link anywhere outside a field is the quickest way to save it.
    const paste = (e: ClipboardEvent) => {
      if (!ready || (e.target as HTMLElement | null)?.closest?.('input,textarea,[contenteditable="true"],[role="dialog"]') || document.querySelector('[role="dialog"]')) return;
      const found = links(e.clipboardData?.getData("text/plain") || "");
      if (found) { e.preventDefault(); setDialog({ kind: "add", links: found }); }
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("paste", paste);
    return () => { window.removeEventListener("keydown", keys); window.removeEventListener("paste", paste); };
  }, [dialog, ready, shortcuts, openSettings, selecting, activeId, minimized]);

  // ---- What is on screen ---------------------------------------------------
  const currentFolder = actual.folders.find((f) => f.id === view), folderId = currentFolder?.id || null;
  const tag = view.startsWith("tag:") ? view.slice(4) : "";
  const savedView = actual.views?.find((v) => "saved:" + v.id === view);
  const filtering = isFiltering(filter);
  const scoped = useMemo(() => actual.videos.filter((v) => (view === "favorites" ? v.favorite : tag ? hasTag(v, tag) : folderId ? v.folderId === folderId : true)), [actual.videos, view, tag, folderId]);
  const videos = useMemo(() => sortVideos(filterVideos(scoped, filter), sort) as Video[], [scoped, filter, sort]);
  const showFolders = !filtering && (view === "home" || !!currentFolder);
  const folders = useMemo(() => {
    const list = actual.folders.filter((f) => (filter.query.trim() && view === "all" ? folderMatches(f, filter.query) : showFolders && f.parentId === folderId));
    return list.sort((a, b) => (folderSort === "title" ? a.name.localeCompare(b.name) : folderSort === "oldest" ? (a.createdAt || 0) - (b.createdAt || 0) : (b.createdAt || 0) - (a.createdAt || 0)));
  }, [actual.folders, filter.query, view, showFolders, folderId, folderSort]);
  const videoLayout = normalizeLayout(settings.viewLayouts?.videos), folderLayout = normalizeLayout(settings.viewLayouts?.folders);
  useEffect(() => { setVideoPage(1); setFolderPage(1); }, [view, filter, sort, folderSort, videoLayout.columns, videoLayout.rows, videoLayout.mode, folderLayout.columns, folderLayout.rows, folderLayout.mode]);
  const videoSlice = paginateItems(videos, videoPage, videoLayout), folderSlice = paginateItems(folders, folderPage, folderLayout);
  const folderNames = useMemo(() => new Map(actual.folders.map((f) => [f.id, f.name])), [actual.folders]);
  const folderCounts = useMemo(() => new Map(folderSlice.items.map((f) => { const ids = descendants(actual, f.id); return [f.id, actual.videos.filter((v) => ids.has(v.folderId)).length]; })), [actual, folderSlice.items]);
  const crumbs: Folder[] = [];
  for (let f = currentFolder; f; f = actual.folders.find((p) => p.id === f?.parentId)) crumbs.unshift(f);
  const active = actual.videos.find((v) => v.id === activeId);
  const queue = useMemo(() => { const byId = new Map(actual.videos.map((v) => [v.id, v])); return queueIds.map((id) => byId.get(id)).filter(Boolean) as Video[]; }, [queueIds, actual.videos]);
  const empty = ready && !damaged && !actual.videos.length && !actual.folders.length;

  // ---- Actions -------------------------------------------------------------
  const clearSelection = () => { setSelecting(false); setSelectedVideos([]); setSelectedFolders([]); };
  const toggle = (id: string) => (ids: string[]) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const play = (video: Video, at?: number) => {
    closeSettings();
    if (!queueIds.includes(video.id)) {
      if (pinnedQueue && queueIds.length) setQueueIds(enqueue(queueIds, [video.id], activeId, "next"));
      else { const ids = videos.map((v) => v.id); setQueueIds(ids.includes(video.id) ? ids : [video.id]); }
    }
    setSeek(at === undefined ? null : { id: video.id, time: at, key: Date.now() });
    setActiveId(video.id);
    setMinimized(false);
  };
  const updateVideo = useCallback((id: string, change: (v: Video) => Video) => commit((s) => ({ ...s, videos: s.videos.map((v) => (v.id === id ? change(v) : v)) })), [commit]);
  const progress = useCallback((id: string, time: number, duration: number) => void updateVideo(id, (v) => recordPlaybackProgress(v, time, duration)), [updateVideo]);
  const favorite = async (id: string) => {
    const added = !actual.videos.find((v) => v.id === id)?.favorite;
    if (await updateVideo(id, (v) => ({ ...v, favorite: added })))
      notify({ text: added ? "Added to favorites." : "Removed from favorites.", label: added ? "View" : "Undo", action: () => (added ? navigate("favorites") : void updateVideo(id, (v) => ({ ...v, favorite: true }))) });
  };
  const handlers: VideoActions = {
    play,
    favorite: (id) => void favorite(id),
    edit: (video) => setDialog({ kind: "edit", video }),
    move: (video) => setDialog({ kind: "move", video }),
    remove: async (video) => {
      if (!(await commit((s) => trashVideos(s, [video.id]) as Library))) return;
      if (activeId === video.id) setActiveId(null);
      notify({ text: "Moved to trash.", label: "Undo", action: () => void commit((s) => restoreVideos(s, [video.id]) as Library) });
    },
    select: (id) => { setSelecting(true); setSelectedVideos((ids) => (ids.includes(id) ? ids : [...ids, id])); },
    toggleSelected: (id) => setSelectedVideos(toggle(id)),
    queue: (id, position) => { setQueueIds((ids) => enqueue(pinnedQueue || activeId ? ids : [], [id], activeId, position)); setPinnedQueue(true); tell(position === "next" ? "Playing next." : "Added to your queue."); },
    watched: async (id, watched) => {
      const old = actual.videos.find((v) => v.id === id);
      if (old && (await updateVideo(id, (v) => setWatched(v, watched)))) notify({ text: watched ? "Marked as watched." : "Marked as unwatched.", label: "Undo", action: () => void updateVideo(id, (v) => ({ ...v, watched: old.watched, progress: old.progress, progressUpdatedAt: old.progressUpdatedAt })) });
    },
    copy: (video) => void navigator.clipboard.writeText(video.url).then(() => tell("Link copied.")).catch(() => tell("Your browser blocked copying. Open Edit details to copy the link.")),
    tag: (name) => navigate("tag:" + name),
  };
  // Cards are memoized; this object stays the same while always calling the newest handlers.
  const current = useRef(handlers);
  current.current = handlers;
  const actions = useMemo(() => Object.fromEntries(Object.keys(handlers).map((key) => [key, (...args: any[]) => (current.current as any)[key](...args)])) as VideoActions, []);

  const dropOn = (e: React.DragEvent, target: string | null) => {
    e.preventDefault();
    const video = e.dataTransfer.getData("application/x-linknest-video"), folder = e.dataTransfer.getData("application/x-linknest-folder");
    if (video) void updateVideo(video, (v) => ({ ...v, folderId: target })).then((ok) => ok && tell(target ? `Moved to ${folderNames.get(target)}.` : "Moved to Home."));
    else if (folder) { if (folder !== target) void commit((s) => moveFolder(s, folder, target) as Library); }
    else {
      const found = links(e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"));
      if (found) setDialog({ kind: "add", links: found, destination: target });
    }
  };
  const setFolderOpen = (id: string, open: boolean) => {
    const next = new Set(collapsed);
    if (open) next.delete(id); else next.add(id);
    setCollapsed(next);
    void commit((s) => ({ ...s, settings: { ...s.settings, closedFolderIds: [...next] } }));
  };
  const deleteFolder = async (folder: Folder) => {
    const ids = descendants(actual, folder.id), removed = actual.folders.filter((f) => ids.has(f.id));
    const homes = new Map(actual.videos.filter((v) => ids.has(v.folderId)).map((v) => [v.id, v.folderId]));
    if (!(await commit((s) => removeFolder(s, folder.id) as Library))) return;
    setDialog(null);
    if (ids.has(view)) navigate(folder.parentId || "home");
    notify({ text: "Folder removed. Its videos were kept.", label: "Undo", action: () => void commit((s) => {
      const known = new Set(s.folders.map((f) => f.id)), restored = removed.filter((f) => !known.has(f.id)).map((f) => ({ ...f, parentId: f.parentId && (known.has(f.parentId) || ids.has(f.parentId)) ? f.parentId : null }));
      return { ...s, folders: [...s.folders, ...restored], videos: s.videos.map((v) => (homes.has(v.id) && v.folderId === (folder.parentId || null) ? { ...v, folderId: homes.get(v.id) || null } : v)) };
    }) });
  };
  const setSettings = (patch: Partial<Library["settings"]>) => void commit((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  const selectFolder = (id: string) => { setSelecting(true); setSelectedFolders((ids) => (ids.includes(id) ? ids : [...ids, id])); };

  const title = savedView?.name || currentFolder?.name || (tag ? "#" + tag : filter.query.trim() && view === "all" ? `Results for “${filter.query.trim()}”` : view === "favorites" ? "Favorites" : "All videos");
  const folderSection = (folders.length > 0 || (view === "home" && !empty)) && <section aria-labelledby="folders-title">
    <div className="section-heading"><h2 id="folders-title">Folders</h2><div className="controls">
      {folders.length > 1 && <Select value={folderSort} onChange={setFolderSort} label="Sort folders" options={[{ value: "recent", label: "Recently added" }, { value: "oldest", label: "Oldest first" }, { value: "title", label: "Name A–Z" }]} />}
      <LayoutPicker label="Folder view" value={folderLayout} onChange={(value) => setSettings({ viewLayouts: { ...settings.viewLayouts, folders: value } })} />
      <button className="control icon-only" aria-label="New folder" title="New folder" onClick={() => setDialog({ kind: "folder-choice" })}><FolderPlus size={16} /></button>
    </div></div>
    <div className={folderLayout.mode === "grid" ? "folder-grid" : "folder-grid as-list"} style={{ "--cols": folderLayout.columns } as React.CSSProperties}>
      {folderSlice.items.map((f) => <FolderCard key={f.id} folder={f} count={folderCounts.get(f.id) || 0} selecting={selecting} selected={selectedFolders.includes(f.id)} onOpen={() => navigate(f.id)} onToggle={() => setSelectedFolders(toggle(f.id))} onSelect={() => selectFolder(f.id)} onEdit={() => setDialog({ kind: "folder", folder: f })} onRemove={() => setDialog({ kind: "remove-folder", folder: f })} onRefresh={() => setDialog({ kind: "drive", folder: f })} onDrop={(e) => dropOn(e, f.id)} />)}
      {!folders.length && <button className="folder-card add-card" onClick={() => setDialog({ kind: "folder-choice" })}><Plus size={18} />Create a folder</button>}
    </div>
    <PageControls page={folderSlice.page} pages={folderSlice.pages} count={folders.length} capacity={folderSlice.capacity} onChange={setFolderPage} label="Folders" />
  </section>;

  const content = damaged ? <DamagedLibrary message={storageError} onDownload={async () => downloadFile(`${brand.slug}-recovered-${today()}.json`, JSON.stringify(await readRawLibrary(db.current)), "application/json")} onReset={async () => { await setAsideLibrary(db.current); window.location.reload(); }} />
    : view === "trash" ? <TrashView library={actual} commit={commit} tell={tell} />
      : empty && view === "home" ? <Welcome onAdd={(text) => setDialog({ kind: "add", links: text })} onDemo={() => { setDemo(demoLibrary()); navigate("home"); }} onImport={() => openSettings("storage")} />
        : <>
          {view === "home" ? <Dashboard library={actual} /> : <header className="page-heading"><div><h1>{title}</h1>{currentFolder?.description && <p>{currentFolder.description}</p>}</div></header>}
          {view === "home" && !filtering && settings.showWatchingSpace !== false && <ContinueRow videos={libraryInsights(actual).continuing} onPlay={(v) => play(v)} />}
          {folderSection}
          <section aria-labelledby="videos-title">
            <div className="section-heading"><h2 id="videos-title">{currentFolder || view === "home" ? "Videos" : <span className="sr-only">Videos</span>}{!filtering && <small>{videos.length}</small>}</h2><div className="controls">
              {scoped.length > 1 && <><FilterButton videos={scoped} value={filter} onChange={setFilter} /><Select value={sort} onChange={setSort} label="Sort videos" options={[{ value: "recent", label: "Recently added" }, { value: "played", label: "Recently played" }, { value: "oldest", label: "Oldest first" }, { value: "title", label: "Title A–Z" }, { value: "progress", label: "Watch progress" }]} /></>}
              {scoped.length > 0 && <LayoutPicker label="Video view" value={videoLayout} onChange={(value) => setSettings({ viewLayouts: { ...settings.viewLayouts, videos: value } })} />}
            </div></div>
            <ActiveFilters value={filter} count={videos.length} onChange={setFilter} onSave={savedView || currentFolder || view === "favorites" || tag ? undefined : (name) => { const id = uid(); void commit((s) => ({ ...s, views: [...(s.views || []), { id, name, ...filter }] })).then((ok) => { if (ok) navigate("saved:" + id); }); }} />
            {videos.length > 0
              ? <div className={videoLayout.mode === "grid" ? "video-grid" : "video-list"} style={{ "--cols": videoLayout.columns } as React.CSSProperties}>
                {videoSlice.items.map((v) => <VideoCard key={v.id} video={v} row={videoLayout.mode === "list"} selecting={selecting} selected={selectedVideos.includes(v.id)} folder={!currentFolder && v.folderId ? folderNames.get(v.folderId) : undefined} actions={actions} />)}
              </div>
              : <div className="empty">{filtering ? <Search size={22} /> : view === "favorites" ? <Heart size={22} /> : <Film size={22} />}
                <h2>{filtering ? "No videos match" : view === "favorites" ? "No favorites yet" : "No videos here yet"}</h2>
                <p>{filtering ? "Try removing a filter or searching for something else." : view === "favorites" ? "Use the heart on a video to keep it here." : "Paste a link anywhere on this page, or add one below."}</p>
                {filtering ? <button className="secondary" onClick={() => setFilter({ ...EMPTY_FILTER })}>Clear filters</button> : view !== "favorites" && <button className="secondary" onClick={() => setDialog({ kind: "add" })}><Plus size={15} />Add video</button>}
              </div>}
            <PageControls page={videoSlice.page} pages={videoSlice.pages} count={videos.length} capacity={videoSlice.capacity} onChange={setVideoPage} label="Videos" />
          </section>
        </>;

  return <div className="app-shell" data-sidebar={settings.sidebarCollapsed ? "collapsed" : "open"}>
    <a className="skip-link" href="#library-content">Skip to library</a>
    {!demo && settings.clientId && <Suspense fallback={null}><DriveConnectionPrompt library={actual} onBackup={() => openSettings("sync")} /></Suspense>}
    <NavigationPanel open={mobileOpen} onClose={closeMobile}>
      <Sidebar library={actual} demo={!!demo} view={settingsTab ? null : view} collapsed={collapsed} selectedFolders={selecting ? selectedFolders : null} onNavigate={navigate} onToggleFolder={setFolderOpen} onNewFolder={() => setDialog({ kind: "folder-choice" })} onEditFolder={(folder) => setDialog({ kind: "folder", folder })} onRemoveFolder={(folder) => setDialog({ kind: "remove-folder", folder })}
        onPinFolder={(id) => void commit((s) => ({ ...s, folders: s.folders.map((f) => (f.id === id && !f.parentId ? { ...f, pinned: !f.pinned } : f)) }))} onSelectFolder={selectFolder} onToggleSelected={(id) => setSelectedFolders(toggle(id))} onRenameTag={(name) => setDialog({ kind: "tag", tag: name })}
        onRemoveView={(id) => { void commit((s) => ({ ...s, views: (s.views || []).filter((v) => v.id !== id) })); if (view === "saved:" + id) navigate("all"); }} onDrop={dropOn} onSettings={openSettings} onClose={closeMobile} />
    </NavigationPanel>
    <main className="main-shell" id="library-content" tabIndex={-1}>
      <header className="topbar glass">
        <button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={19} /></button>
        <button className="icon-button sidebar-toggle" aria-label={settings.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!settings.sidebarCollapsed} onClick={() => setSettings({ sidebarCollapsed: !settings.sidebarCollapsed })}><PanelLeft size={18} /></button>
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          {settingsTab ? <><button onClick={() => navigate("home")}>Library</button><ChevronRight size={13} /><span aria-current="page">Settings</span></>
            : crumbs.length > 0 && <><button onClick={() => navigate("home")}>Library</button>{crumbs.map((f, i) => <span key={f.id}><ChevronRight size={13} />{i === crumbs.length - 1 ? <span aria-current="page">{f.name}</span> : <button onClick={() => navigate(f.id)}>{f.name}</button>}</span>)}</>}
        </nav>
        <button className="search-launch" aria-label="Search your library" onClick={() => setDialog({ kind: "search" })}><Search size={16} /><span>Search</span><kbd>{formatShortcut(shortcuts.search).replace("Ctrl / ⌘", /Mac|iP/.test(navigator.platform) ? "⌘" : "Ctrl").replaceAll(" + ", " ")}</kbd></button>
        <button className="primary add-button" aria-label="Add link" onClick={() => setDialog({ kind: "add" })} disabled={!ready || damaged}><Plus size={17} /><span>Add</span></button>
      </header>
      {demo && <div className="banner"><span>You’re looking at sample videos. Nothing here is saved.</span><button className="text-button" onClick={() => { setDemo(null); latest.current.demo = null; setActiveId(null); setQueueIds([]); setPinnedQueue(false); clearSelection(); navigate("home"); }}>Go to my library <ArrowRight size={14} /></button></div>}
      {storageError && !damaged && <div className="banner error" role="alert">{storageError} Changes cannot be saved. Reload to try again.</div>}
      {settingsTab
        ? ready && <Suspense fallback={<p className="page-loading" role="status">Opening settings…</p>}><SettingsPage library={actual} db={demo ? null : db.current} initialTab={settingsTab} onTabChange={openSettingsRoute} onClose={closeSettings} commit={commit} tell={tell}
          onPlayHistory={(id) => { const video = actual.videos.find((v) => v.id === id); if (video) play(video); }}
          onResetHistory={async (id) => { const old = actual.videos.find((v) => v.id === id); if (activeId === id) flushSync(() => setActiveId(null)); if (old && (await updateVideo(id, (v) => setWatched(v, false)))) notify({ text: "Playback progress reset.", label: "Undo", action: () => void updateVideo(id, (v) => ({ ...v, watched: old.watched, progress: old.progress, progressUpdatedAt: old.progressUpdatedAt })) }); }} /></Suspense>
        : <div className="library-content" hidden={!!active && !minimized}>{ready && content}</div>}
      {!active && pinnedQueue && queue.length > 0 && !settingsTab && view === "home" && <button className="queue-resume glass" onClick={() => play(queue[0])}><Play size={15} fill="currentColor" />Play queue<small>{queue.length}</small></button>}
      {active && <Suspense fallback={null}><Player video={active} queue={queue.length ? queue : [active]} minimized={minimized || !!settingsTab} shortcuts={shortcuts} seekTo={seek?.id === active.id ? seek : null} autoplay={settings.autoplay !== false} tags={[...new Set(actual.videos.flatMap((v) => v.tags || []))]}
        onMinimize={() => setMinimized(true)} onExpand={() => { closeSettings(); setMinimized(false); }} onClose={() => { setActiveId(null); setSeek(null); }} onSelect={(id) => { setSeek(null); setActiveId(id); }} onProgress={progress} onFavorite={() => void favorite(active.id)}
        onUpdate={(id, change) => void updateVideo(id, (v) => ({ ...v, ...change(v) }))} onWatched={(watched) => handlers.watched(active.id, watched)} onAutoplay={(value) => setSettings({ autoplay: value })}
        onQueueMove={(id, offset) => { setQueueIds((ids) => moveInQueue(ids, id, offset)); setPinnedQueue(true); }} onQueueRemove={(id) => { setQueueIds((ids) => ids.filter((x) => x !== id)); setPinnedQueue(true); }} onQueueClear={() => { setQueueIds([active.id]); setPinnedQueue(false); }} tell={tell} /></Suspense>}
    </main>
    <Suspense fallback={null}>
    {selecting && <BulkActions library={actual} videos={selectedVideos} folders={selectedFolders} onClear={clearSelection} onSelectAll={() => setSelectedVideos(videos.map((v) => v.id))} commit={commit} tell={tell} />}

    {dialog?.kind === "search" && <CommandPalette library={actual} onClose={() => setDialog(null)} onView={navigate} onVideo={play} onResults={(q) => navigate("all", q)} onAdd={(text) => setDialog({ kind: "add", links: text })} onNewFolder={() => setDialog({ kind: "folder-choice" })} onSettings={openSettings} onTheme={() => setSettings({ theme: document.documentElement.dataset.theme === "light" ? "dark" : "light" })} />}
    {dialog?.kind === "folder-choice" && <Modal title="Add a folder" onClose={() => setDialog(null)}><div className="choice-list">
      <button onClick={() => setDialog({ kind: "folder" })}><FolderPlus size={20} /><span><strong>New folder</strong><small>Start an empty collection</small></span><ChevronRight size={16} /></button>
      <button onClick={() => setDialog({ kind: "drive" })}><CloudDownload size={20} /><span><strong>Google Drive folder</strong><small>Import its videos and subfolders</small></span><ChevronRight size={16} /></button>
    </div></Modal>}
    {dialog?.kind === "add" && <AddDialog key={dialog.links} library={actual} initialURL={dialog.links} initialTitle={dialog.title} folderId={dialog.destination === undefined ? folderId : dialog.destination} commit={commit} tell={tell} onClose={() => { setDialog(null); if (dialog.captured && window.name === "linknest") window.close(); }} onDrive={(url) => setDialog({ kind: "drive", url })} />}
    {dialog?.kind === "edit" && <AddDialog library={actual} edit={dialog.video} folderId={folderId} commit={commit} tell={tell} onClose={() => setDialog(null)} onDrive={(url) => setDialog({ kind: "drive", url })} />}
    {dialog?.kind === "folder" && <FolderDialog edit={dialog.folder} library={actual} parentId={folderId} onClose={() => setDialog(null)} commit={commit} tell={tell} />}
    {dialog?.kind === "move" && <MoveDialog library={actual} item={dialog.video} onClose={() => setDialog(null)} commit={commit} tell={tell} />}
    {dialog?.kind === "tag" && <TagDialog tag={dialog.tag} library={actual} onClose={() => setDialog(null)} onSave={async (next) => { const from = dialog.tag; if (await commit((s) => renameTag(s, from, next) as Library)) { setDialog(null); if (view === "tag:" + from) navigate(next ? "tag:" + next : "all"); } }} />}
    {dialog?.kind === "drive" && <Suspense fallback={null}><DriveDialog library={actual} parentId={dialog.folder?.parentId || folderId} initialURL={dialog.url || (dialog.folder?.driveId ? `https://drive.google.com/drive/folders/${dialog.folder.driveId}` : "")} onClose={() => setDialog(null)} commit={commit} tell={tell} onSettings={() => openSettings("sync")} /></Suspense>}
    {dialog?.kind === "remove-folder" && <Modal title={`Remove “${dialog.folder.name}”?`} description="Its subfolders are removed too. Every video inside is kept and moves up one level." onClose={() => setDialog(null)}>
      <footer className="dialog-footer"><button className="secondary" onClick={() => setDialog(null)}>Keep folder</button><button className="danger-button" onClick={() => void deleteFolder(dialog.folder)}>Remove folder</button></footer>
    </Modal>}
    </Suspense>
    <Notifications theme={settings.theme} />
  </div>;
}

function Welcome({ onAdd, onDemo, onImport }: { onAdd: (links: string) => void; onDemo: () => void; onImport: () => void }) {
  const [text, setText] = useState("");
  return <section className="welcome">
    <h1>Save your first video</h1>
    <p>Paste a link from YouTube, Vimeo, TikTok, Instagram, Google Drive or anywhere else. Your library stays in this browser.</p>
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAdd(text.trim()); }}>
      <Link2 size={18} /><input autoFocus aria-label="Video link" placeholder="Paste a video link" value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const found = links(e.clipboardData.getData("text/plain")); if (found) { e.preventDefault(); onAdd(found); } }} />
      <button className="primary" disabled={!text.trim()}>Save</button>
    </form>
    <div><button className="text-button" onClick={onDemo}>Look around with sample videos</button><button className="text-button" onClick={onImport}>Import bookmarks or a backup</button></div>
  </section>;
}
function DamagedLibrary({ message, onDownload, onReset }: { message: string; onDownload: () => void; onReset: () => void }) {
  const [saved, setSaved] = useState(false);
  return <section className="welcome" role="alert">
    <h1>Your library could not be opened</h1>
    <p>The data saved in this browser is still here and has not been changed. Download a copy first, then you can start a new library and restore a backup.</p>
    <p className="field-hint">{message}</p>
    <div className="button-row"><button className="primary" onClick={() => { onDownload(); setSaved(true); }}>Download saved data</button><button className="secondary" disabled={!saved} onClick={onReset}>Start a new library</button></div>
  </section>;
}
function PageControls({ page, pages, count, capacity, onChange, label }: { page: number; pages: number; count: number; capacity: number; onChange: (n: number) => void; label: string }) {
  if (pages <= 1) return null;
  return <nav className="pagination" aria-label={label + " pages"}>
    <button className="icon-button" aria-label={`Previous ${label} page`} disabled={page === 1} onClick={() => onChange(page - 1)}><ChevronLeft size={17} /></button>
    <span>{(page - 1) * capacity + 1}–{Math.min(page * capacity, count)} of {count}</span>
    <button className="icon-button" aria-label={`Next ${label} page`} disabled={page === pages} onClick={() => onChange(page + 1)}><ChevronRight size={17} /></button>
  </nav>;
}
