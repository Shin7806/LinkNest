import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronRight, CloudDownload, FolderPlus, LoaderCircle, X } from "lucide-react";
import { fetchPlaylistName, fetchPlaylistVideos, importNamedPlaylist, playlistId } from "./playlist.mjs";
import { fetchVideoMetadata } from "./providers.mjs";
import { normalizeTag, startTimeOf, tagCounts } from "./annotations.mjs";
import { addLinks, formatTime, parseSource, uid } from "./model.mjs";
import { FolderGlyph, FolderIconPicker } from "./Personalization";
import { Select } from "./Select";
import { TagInput } from "./TagInput";
import { Cover, CoverPicker, Modal } from "./ui";
import type { Commit, Folder, Library, Tell, Video } from "./types";

export function FolderSelect({ folders, value, onChange, exclude = [], id }: { folders: Folder[]; value: string | null; onChange: (v: string | null) => void; exclude?: string[]; id?: string }) {
  const name = (f: Folder): string => {
    const parent = folders.find((p) => p.id === f.parentId);
    return parent ? name(parent) + " / " + f.name : f.name;
  };
  return <Select id={id} value={value || ""} onChange={(v) => onChange(v || null)} label="Destination folder" options={[
    { value: "", label: "Home · no folder", icon: <FolderGlyph folder={{ id: "root", name: "Home", parentId: null }} size={16} /> },
    ...folders.filter((f) => !exclude.includes(f.id)).map((f) => ({ value: f.id, label: name(f), icon: <FolderGlyph folder={f} size={16} /> })),
  ]} />;
}

type Artwork = { cover: string; coverData: string | null; custom: boolean };
type Details = { title?: string; creator?: string; thumbnail?: string | null } | null;
const source = (url: string) => { try { return parseSource(url); } catch { return null; } };

export function AddDialog({ library, folderId, onClose, commit, tell, onDrive, edit, initialURL = "", initialTitle = "" }: {
  library: Library; folderId: string | null; onClose: () => void; commit: Commit; tell: Tell; onDrive: (url?: string) => void; edit?: Video; initialURL?: string; initialTitle?: string;
}) {
  const [text, setText] = useState(edit?.url || initialURL);
  const [title, setTitle] = useState(edit?.title || initialTitle);
  const [folder, setFolder] = useState(edit ? edit.folderId : folderId);
  const [tags, setTags] = useState<string[]>(edit?.tags || []);
  const [note, setNote] = useState(edit?.note || "");
  const [details, setDetails] = useState<Record<string, Details>>({});
  const [artwork, setArtwork] = useState<Record<string, Artwork>>({});
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [playlistKey, setPlaylistKey] = useState(() => { try { return window.localStorage.getItem("linknest-youtube-key") || ""; } catch { return ""; } });
  const form = useRef<HTMLFormElement>(null);
  const lines = [...new Set(text.split(/\s+/).map((s) => s.trim()).filter(Boolean))];
  const single = lines.length === 1 ? lines[0] : "", preview = single ? source(single) : null;
  const playlist = single && !edit ? playlistId(single) : null;
  const current = lines.includes(selected) ? selected : lines[0] || "";
  const initialArt: Artwork = { cover: edit?.cover || "ember", coverData: edit?.coverData || null, custom: edit ? edit.useProviderThumbnail === false || !!edit.coverData : false };
  const art = artwork[current] || initialArt;

  // Titles and thumbnails are read once per link and reused when saving.
  useEffect(() => {
    const controller = new AbortController(), pending = lines.filter((url) => !(url in details) && source(url));
    const worker = async () => {
      for (let url = pending.shift(); url && !controller.signal.aborted; url = pending.shift()) {
        const data = await fetchVideoMetadata(source(url)!.url, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]) }).catch(() => null);
        if (!controller.signal.aborted) setDetails((old) => ({ ...old, [url]: data as Details }));
      }
    };
    const timer = setTimeout(() => { for (let i = 0; i < 4; i++) void worker(); }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (!lines.length) return setError("Paste at least one video link.");
    if (preview?.kind === "drive-folder") return onDrive(single);
    setBusy(true);
    try {
      if (playlist) {
        const signal = AbortSignal.timeout(60000);
        const name = await fetchPlaylistName(single, playlistKey, { signal }), items = await fetchPlaylistVideos(single, playlistKey, { signal });
        let count = 0;
        if (await commit((s) => { const result = importNamedPlaylist(s, items, { id: playlist, name, parentId: folder }); count = result.added; return result.state; })) {
          tell(`${count} videos imported into “${name}”.`);
          onClose();
        }
        return;
      }
      const known = new Map<string, Details>();
      await Promise.all(lines.map(async (url) => {
        const parsed = source(url);
        if (!parsed) return;
        known.set(parsed.url, url in details ? details[url] : ((await fetchVideoMetadata(parsed.url, { signal: AbortSignal.timeout(4000) }).catch(() => null)) as Details));
      }));
      if (edit) {
        if (!single) throw new Error("Edit one link at a time.");
        const next = parseSource(single), same = parseSource(edit.url).identity === next.identity, data = known.get(next.url), named = title.trim();
        if (library.videos.some((v) => v.id !== edit.id && parseSource(v.url).identity === next.identity)) throw new Error("This video is already in your library.");
        const keepTitle = !!named && named !== next.titleHint;
        if (await commit((s) => ({ ...s, videos: s.videos.map((v) => (v.id !== edit.id ? v : {
          ...v,
          url: next.url,
          title: keepTitle ? named : data?.title || next.titleHint,
          customTitle: keepTitle && named !== data?.title,
          creator: data?.creator || (same ? v.creator : " "),
          providerThumbnail: data?.thumbnail || (same ? v.providerThumbnail : null),
          ...(same ? {} : { progress: 0, duration: 0, progressUpdatedAt: 0, watched: undefined, moments: undefined }),
          startAt: startTimeOf(single) || (same ? v.startAt : undefined),
          folderId: folder, tags, note: note.trim() || undefined,
          cover: art.cover, coverData: art.coverData, useProviderThumbnail: !art.custom,
        })) }))) { tell("Changes saved."); onClose(); }
        return;
      }
      const result = addLinks(library, lines, folder);
      if (result.invalid.length) throw new Error(result.invalid.slice(0, 3).map((v: { error: string }) => v.error).join(" "));
      if (!result.added && !result.moments) throw new Error(lines.length === 1 ? "This video is already in your library." : "These videos are already in your library.");
      const ok = await commit((s) => {
        const before = new Set(s.videos.map((v) => v.id)), trashed = new Set((s.trash || []).map((v) => v.id));
        const next = addLinks(s, lines, folder).state as Library;
        return { ...next, videos: next.videos.map((v) => {
          if (before.has(v.id)) return v;
          const line = lines.find((url) => source(url)?.identity === parseSource(v.url).identity) || "", data = known.get(source(line)?.url || ""), choice = artwork[line];
          const named = single ? title.trim() : "", restored = trashed.has(v.id);
          return {
            ...v,
            title: named || (restored && v.customTitle ? v.title : data?.title || v.title),
            customTitle: !!named || (restored && v.customTitle),
            creator: data?.creator || v.creator || "",
            providerThumbnail: data?.thumbnail || v.providerThumbnail || null,
            tags: [...(v.tags || []), ...tags],
            note: (single && note.trim()) || v.note,
            ...(choice?.custom ? { cover: choice.cover, coverData: choice.coverData, useProviderThumbnail: false } : {}),
          };
        }) };
      });
      if (!ok) return;
      const parts = [result.added && `${result.added} ${result.added === 1 ? "video" : "videos"} saved`, result.restored && `${result.restored} brought back from trash`, result.moments && `${result.moments} ${result.moments === 1 ? "moment" : "moments"} added to saved videos`, result.duplicates && `${result.duplicates} already saved`].filter(Boolean);
      tell(parts.join(" · ") + ".");
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const isDriveFolder = preview?.kind === "drive-folder";
  return <Modal className="editor" title={edit ? "Edit video" : "Add videos"} onClose={onClose}>
    <form ref={form} onSubmit={submit} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.current?.requestSubmit(); } }}>
      <div className="dialog-body">
        <label className="field-label" htmlFor="video-links">{edit ? "Video link" : "Video link or links"}</label>
        <textarea id="video-links" className="link-field" data-autofocus={!edit && !initialURL ? true : undefined} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste one or more links" rows={edit || lines.length < 2 ? 1 : Math.min(5, lines.length)} spellCheck={false} required />
        {playlist && <section className="inline-panel"><strong>YouTube playlist</strong><p>Imports every available video. Public and unlisted playlists only.</p>
          <label className="field-label" htmlFor="playlist-key">YouTube Data API key</label>
          <input id="playlist-key" type="password" autoComplete="off" value={playlistKey} placeholder="Paste your API key" onChange={(e) => { setPlaylistKey(e.target.value); try { window.localStorage.setItem("linknest-youtube-key", e.target.value); } catch { /* Used for this import only. */ } }} />
          <p>Kept in this browser only and never included in backups. <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">Get a key <ArrowUpRight size={12} /></a></p></section>}
        {isDriveFolder && <button type="button" className="callout" onClick={() => onDrive(single)}><CloudDownload size={18} /><span>This is a Drive folder. Import its videos instead.</span><ChevronRight size={16} /></button>}
        {!edit && !playlist && !isDriveFolder && lines.length > 0 && <section className="batch" aria-label="Videos to add">
          {lines.map((url, index) => {
            const parsed = source(url), data = details[url], choice = artwork[url];
            const video = { id: url, url: parsed?.url || "https://example.com", title: data?.title || parsed?.titleHint || url, cover: choice?.cover || "ember", coverData: choice?.coverData || null, providerThumbnail: data?.thumbnail || parsed?.thumbnail, useProviderThumbnail: !choice?.custom } as Video;
            const time = startTimeOf(url);
            return <div className="batch-row" data-selected={(lines.length > 1 && current === url) || undefined} key={url}>
              <button type="button" className="batch-select" aria-pressed={current === url} aria-label={`Customize video ${index + 1}: ${video.title}`} onClick={() => setSelected(url)}>
                <Cover video={video} /><span><strong>{video.title}</strong><small>{parsed ? [data?.creator || new URL(parsed.url).hostname.replace(/^www\./, ""), time ? `starts at ${formatTime(time)}` : "", parsed.kind === "website" ? "bookmark only" : ""].filter(Boolean).join(" · ") : "This is not a valid link"}</small></span>
              </button>
              {lines.length > 1 && <button type="button" className="icon-button" aria-label={`Remove video ${index + 1}`} onClick={() => setText(lines.filter((_, i) => i !== index).join("\n"))}><X size={15} /></button>}
            </div>;
          })}
        </section>}
        {!playlist && !isDriveFolder && <>
          <div className={single || edit ? "field-row" : ""}>
            {(single || edit) && <div><label className="field-label" htmlFor="video-title">Title</label><input id="video-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={details[single]?.title || preview?.titleHint || "Title"} /></div>}
            <div><label className="field-label" htmlFor="video-folder">Folder</label><FolderSelect id="video-folder" folders={library.folders} value={folder} onChange={setFolder} /></div>
          </div>
          <label className="field-label" htmlFor="video-tags">Tags</label>
          <TagInput id="video-tags" value={tags} onChange={setTags} suggestions={tagCounts(library.videos).map((t) => t.tag)} />
          {(single || edit) && <><label className="field-label" htmlFor="video-note">Note</label><textarea id="video-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={5000} rows={2} placeholder="Why are you keeping this?" /></>}
          {lines.length > 0 && <CoverPicker cover={art.cover} coverData={art.coverData} automaticThumbnail={details[current]?.thumbnail || edit?.providerThumbnail || source(current)?.thumbnail || null} automaticSelected={!art.custom} onError={setError}
            onAutomatic={() => setArtwork((old) => ({ ...old, [current]: { ...art, coverData: null, custom: false } }))} onChange={(cover, coverData) => setArtwork((old) => ({ ...old, [current]: { cover, coverData, custom: true } }))} />}
        </>}
        {playlist && <><label className="field-label" htmlFor="playlist-folder">Create the playlist folder in</label><FolderSelect id="playlist-folder" folders={library.folders} value={folder} onChange={setFolder} /></>}
        {error && <p role="alert" className="error-note">{error}</p>}
      </div>
      <footer className="dialog-footer">
        <button type="button" className="secondary" onClick={onClose}>Cancel</button>
        <button className="primary" data-autofocus={!edit && initialURL ? true : undefined} disabled={busy || !lines.length}>{busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}{playlist ? "Import playlist" : edit ? "Save changes" : isDriveFolder ? "Import folder" : "Save to library"}</button>
      </footer>
    </form>
  </Modal>;
}

export function FolderDialog({ library, parentId, onClose, commit, tell, edit }: { library: Library; parentId: string | null; onClose: () => void; commit: Commit; tell: Tell; edit?: Folder }) {
  const [icon, setIcon] = useState<Folder>({ ...edit, id: edit?.id || "draft", name: edit?.name || "", parentId, icon: edit?.icon || "folder", iconType: edit?.iconType || "line", iconData: edit?.iconData || null });
  const [name, setName] = useState(edit?.name || ""), [description, setDescription] = useState(edit?.description || ""), [parent, setParent] = useState(parentId);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  return <Modal className="editor" title={edit ? "Edit folder" : "New folder"} onClose={onClose}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return setError("Give your folder a name.");
      setBusy(true);
      const fields = { name: name.trim(), description: description.trim(), icon: icon.icon, iconType: icon.iconType, iconData: icon.iconData };
      const ok = await commit((s) => ({ ...s, folders: edit ? s.folders.map((f) => (f.id === edit.id ? { ...f, ...fields } : f)) : [...s.folders, { id: uid(), parentId: parent, createdAt: Date.now(), ...fields }] }));
      setBusy(false);
      if (ok) { tell(edit ? "Folder updated." : "Folder created."); onClose(); }
    }}>
      <div className="dialog-body">
        <div className="folder-title-row">
          <FolderIconPicker value={icon} onChange={(v) => setIcon((f) => ({ ...f, ...v }))} onError={setError} />
          <input id="folder-name" aria-label="Folder name" data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Folder name" required />
        </div>
        <textarea aria-label="Folder description, optional" placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={2} />
        {!edit && library.folders.length > 0 && <><label className="field-label" htmlFor="folder-parent">Inside</label><FolderSelect id="folder-parent" folders={library.folders} value={parent} onChange={setParent} /></>}
        {error && <p className="error-note" role="alert">{error}</p>}
      </div>
      <footer className="dialog-footer"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{edit ? <Check size={16} /> : <FolderPlus size={16} />}{edit ? "Save" : "Create folder"}</button></footer>
    </form>
  </Modal>;
}

export function MoveDialog({ library, item, onClose, commit, tell }: { library: Library; item: Video; onClose: () => void; commit: Commit; tell: Tell }) {
  const [folder, setFolder] = useState(item.folderId);
  return <Modal title="Move video" description={item.title} onClose={onClose}>
    <FolderSelect folders={library.folders} value={folder} onChange={setFolder} />
    <footer className="dialog-footer"><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={folder === item.folderId} onClick={async () => { if (await commit((s) => ({ ...s, videos: s.videos.map((v) => (v.id === item.id ? { ...v, folderId: folder } : v)) }))) { tell("Video moved."); onClose(); } }}>Move</button></footer>
  </Modal>;
}

export function TagDialog({ tag, library, onClose, onSave }: { tag: string; library: Library; onClose: () => void; onSave: (next: string) => void }) {
  const [name, setName] = useState(tag);
  const next = normalizeTag(name), merging = !!next && next.toLocaleLowerCase() !== tag.toLocaleLowerCase() && tagCounts(library.videos).some((t) => t.tag.toLocaleLowerCase() === next.toLocaleLowerCase());
  return <Modal title={`Edit #${tag}`} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (next) onSave(next); }}>
    <label className="field-label" htmlFor="tag-name">Name</label><input id="tag-name" data-autofocus value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />
    {merging && <p className="field-hint">#{next} already exists. The two tags will be combined.</p>}
    <footer className="dialog-footer"><button type="button" className="danger-outline" onClick={() => onSave("")}>Remove from all videos</button><button className="primary" disabled={!next || next === tag}>{merging ? "Combine tags" : "Rename"}</button></footer>
  </form></Modal>;
}
