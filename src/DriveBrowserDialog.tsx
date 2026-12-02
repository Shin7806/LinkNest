import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronRight,
  CloudDownload,
  Folder,
  LoaderCircle,
  LogOut,
  Search,
  Film,
  Play,
  X,
} from "lucide-react";
import { Modal } from "./ui";
import { parseSource, mergeDriveImport } from "./model.mjs";
import {
  disconnectDriveSession,
  DRIVE_READONLY_SCOPE,
  getDriveSession,
  listDriveFolders,
  prepareDriveAuth,
  requestDriveToken,
  scanDriveFolder,
  subscribeDriveSession,
} from "./drive.mjs";
import type { Library } from "./types";

type Props = {
  library: Library;
  parentId: string | null;
  onClose: () => void;
  commit: (change: (library: Library) => Library) => Promise<boolean>;
  tell: (message: string) => void;
  onSettings: () => void;
  initialURL?: string;
};
type DriveFolder = { id: string; name: string; resourceKey?: string };
type DriveVideo = DriveFolder & { mimeType?: string };

export function DriveBrowserDialog({
  library,
  parentId,
  onClose,
  commit,
  tell,
  onSettings,
  initialURL = "",
}: Props) {
  const [session, setSession] = useState<any>(() => getDriveSession());
  const [path, setPath] = useState<DriveFolder[]>([
    { id: "root", name: "My Drive" },
  ]);
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [videos, setVideos] = useState<DriveVideo[]>([]);
  const [preview, setPreview] = useState<DriveVideo | null>(null);
  const [selected, setSelected] = useState<DriveFolder | null>(null);
  const [query, setQuery] = useState("");
  const submittedQuery = useRef("");
  const [pageToken, setPageToken] = useState("");
  const [url, setURL] = useState(initialURL);
  const [batch, setBatch] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const listAbort = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const current = path[path.length - 1];
  const connected =
    !!session?.valid &&
    session.clientId === library.settings.clientId &&
    session.scopes.includes(DRIVE_READONLY_SCOPE);
  useEffect(() => {
    alive.current = true;
    const unsubscribe = subscribeDriveSession((next: any) => setSession(next));
    if (library.settings.clientId) prepareDriveAuth().catch(() => {});
    return () => {
      alive.current = false;
      unsubscribe();
      abort.current?.abort();
      listAbort.current?.abort();
    };
  }, [library.settings.clientId]);
  const close = () => {
    abort.current?.abort();
    listAbort.current?.abort();
    onClose();
  };
  const browse = async (append = false, search = query) => {
    if (!connected) return;
    listAbort.current?.abort();
    const controller = new AbortController();
    listAbort.current = controller;
    setListing(true);
    setError("");
    try {
      const page = await listDriveFolders(session.token, current.id, {
        signal: controller.signal,
        query: append ? submittedQuery.current : search,
        pageToken: append ? pageToken : "",
        includeVideos: true,
      });
      controller.signal.throwIfAborted();
      if (!alive.current) return;
      if (!append) submittedQuery.current = search;
      setFolders((existing) =>
        append
          ? [
              ...existing,
              ...page.folders.filter(
                (item: DriveFolder) =>
                  !existing.some((old) => old.id === item.id),
              ),
            ]
          : page.folders,
      );
      setPageToken(page.pageToken);
      setVideos((existing) => append
        ? [...existing, ...(page.videos || []).filter((item: DriveVideo) => !existing.some((old) => old.id === item.id))]
        : page.videos || []);
    } catch (err) {
      if (alive.current && (err as Error).name !== "AbortError")
        setError((err as Error).message);
    } finally {
      if (alive.current && listAbort.current === controller) setListing(false);
    }
  };
  useEffect(() => {
    setFolders([]);
    setVideos([]);
    setPreview(null);
    setSelected(null);
    setPageToken("");
    setQuery("");
    if (connected) void browse(false, "");
    return () => listAbort.current?.abort();
  }, [connected, session?.token, current.id]);
  const connect = async () => {
    setBusy(true);
    setError("");
    setBatch(null);
    setStatus("Waiting for Google permission…");
    try {
      await requestDriveToken(library.settings.clientId);
      if (alive.current) {
        setPath([{ id: "root", name: "My Drive" }]);
        setStatus("");
      }
    } catch (err) {
      if (alive.current) setError((err as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const scan = async () => {
    setError("");
    setBatch(null);
    setBusy(true);
    listAbort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      let folder = selected || (current.id !== "root" ? current : null);
      if (url.trim()) {
        const source = parseSource(url);
        if (source.kind !== "drive-folder")
          throw new Error("Paste a Google Drive folder link.");
        folder = {
          id: source.id!,
          name: "Drive folder",
          resourceKey:
            new URL(source.url).searchParams.get("resourcekey") || undefined,
        };
      }
      if (!folder) throw new Error("Choose a folder to import.");
      setStatus(
        connected ? "Reading folder…" : "Waiting for Google permission…",
      );
      const token = await requestDriveToken(library.settings.clientId);
      controller.signal.throwIfAborted();
      setStatus("Reading folders and video links…");
      const result = await scanDriveFolder(folder.id, token, {
        signal: controller.signal,
        resourceKey: folder.resourceKey,
        onProgress: (progress: any) => {
          if (alive.current)
            setStatus(
              `${progress.folders} folders · ${progress.videos} videos found`,
            );
        },
      });
      controller.signal.throwIfAborted();
      if (!alive.current) return;
      const account = getDriveSession()?.account;
      setBatch({
        ...result,
        account: account?.emailAddress || account?.permissionId || "",
      });
      setStatus("Ready to import.");
    } catch (err) {
      if (alive.current) {
        setStatus("");
        setError(
          (err as Error).name === "AbortError"
            ? "Import cancelled."
            : (err as Error).message,
        );
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const account = session?.clientId === library.settings.clientId ? session.account : null;
  const openFolder = (folder: DriveFolder) => {
    if (busy) return;
    setPath((previous) => [...previous, folder]);
    setSelected(null);
    setPreview(null);
    setURL("");
  };
  const goTo = (index: number) => {
    if (busy) return;
    setPath((previous) => previous.slice(0, index + 1));
    setPreview(null);
    setURL("");
  };
  const previewURL = preview
    ? `https://drive.google.com/file/d/${encodeURIComponent(preview.id)}/preview${preview.resourceKey ? "?resourcekey=" + encodeURIComponent(preview.resourceKey) : ""}`
    : "";
  return (
    <Modal
      title="Import from Google Drive"
      description="Choose a folder. Its videos and subfolders are added as links."
      onClose={close}
      wide
    >
      <div className="drive-browser">
        <div className="drive-browser-top">
          <label className="field-label" htmlFor="drive-folder-url">Google Drive folder link</label>
          <input
            id="drive-folder-url"
            value={url}
            onChange={(event) => {
              setURL(event.target.value);
              setSelected(null);
              setBatch(null);
              setStatus("");
            }}
            placeholder="https://drive.google.com/drive/folders/…"
            disabled={busy}
          />
        </div>
        <div className="drive-browser-body">
          {!library.settings.clientId ? (
            <div className="drive-browser-connect">
              <CloudDownload size={19} />
              <p>Set up your Google connection to browse and import Drive folders.</p>
              <button type="button" className="secondary" onClick={onSettings}>Open Google settings</button>
            </div>
          ) : !connected ? (
            <div className="drive-browser-connect">
              <p>{account ? "Reconnect to browse your Drive folders." : "Connect Google Drive to browse your folders and video files."}</p>
              <button type="button" className="primary" disabled={busy} onClick={connect}>
                {busy ? <LoaderCircle className="spin" size={16} /> : <CloudDownload size={16} />}
                {account ? "Reconnect Google Drive" : "Connect Google Drive"}
              </button>
              <button type="button" className="text-button" disabled={busy} onClick={onSettings}>Connection settings</button>
            </div>
          ) : null}
          {connected && !batch && (
            <>
              <div className="drive-browser-location-row">
              <nav className="drive-browser-path" aria-label="Drive folder path">
                <button type="button" className="icon-button" disabled={busy || path.length === 1} aria-label="Up one folder" title="Up one folder" onClick={() => goTo(path.length - 2)}><ArrowUp size={16} /></button>
                <div>
                  {path.map((folder, index) => (
                    <span key={folder.id}>
                      {index > 0 && <ChevronRight size={12} />}
                      {index === path.length - 1
                        ? <strong title={folder.name}>{folder.name}</strong>
                        : <button type="button" disabled={busy} onClick={() => goTo(index)} title={folder.name}>{folder.name}</button>}
                    </span>
                  ))}
                </div>
              </nav>
              <span className="drive-browser-connected" title={account?.emailAddress || account?.displayName || undefined}><i className="connection-dot"/>Google Drive connected</span>
              </div>
              {!preview && <form className="drive-browser-search" onSubmit={(event) => { event.preventDefault(); setSelected(null); void browse(false); }}>
                <input aria-label="Search files in current Drive folder" placeholder="Search this folder…" value={query} disabled={busy} onChange={(event) => setQuery(event.target.value)} />
                <button type="submit" className="secondary" disabled={busy || listing} aria-label="Search Drive files"><Search size={15} /></button>
              </form>}
            </>
          )}
          {preview ? (
            <section className="drive-video-preview" aria-label={`Preview ${preview.name}`}>
              <div className="drive-video-preview-heading">
                <strong>{preview.name}</strong>
                <button type="button" className="icon-button" aria-label="Close video preview" onClick={() => setPreview(null)}><X size={17} /></button>
              </div>
              <iframe key={previewURL} src={previewURL} title={`Google Drive preview: ${preview.name}`} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
              <p className="field-hint">Private previews may ask you to sign in to Google. Previewing does not import this video.</p>
            </section>
          ) : connected && !batch ? (
            <>
              <div className="drive-browser-files" aria-label="Google Drive folders and videos" aria-busy={listing}>
                {folders.map((folder) => (
                  <button
                    type="button"
                    className={"drive-file-row drive-folder-row" + (selected?.id === folder.id ? " selected" : "")}
                    key={folder.id}
                    disabled={busy}
                    aria-label={`${folder.name}, folder. Select, then click again to open.`}
                    aria-pressed={selected?.id === folder.id}
                    onClick={() => { if(selected?.id === folder.id) openFolder(folder); else {setSelected(folder);setURL("");} }}
                    onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); openFolder(folder); } }}
                  >
                    <Folder size={17} /><span>{folder.name}</span><small>Folder</small>
                    {selected?.id === folder.id ? <Check size={14} /> : <ChevronRight size={14} />}
                  </button>
                ))}
                {videos.map((video) => <button type="button" className="drive-file-row drive-video-row" key={video.id} disabled={busy} onClick={() => setPreview(video)} aria-label={`Preview ${video.name}`}>
                  <Film size={17} /><span>{video.name}</span><small>Video</small><Play size={14} />
                </button>)}
                {listing && <p className="scan-status"><LoaderCircle className="spin" size={15} /> Reading files…</p>}
                {!listing && !folders.length && !videos.length && <p className="drive-browser-empty">{query ? "No matching folders or videos." : "No folders or videos here."}{current.id !== "root" && " You can still import videos from nested folders."}</p>}
              </div>
              {pageToken && <button type="button" className="text-button drive-browser-more" disabled={listing || busy} onClick={() => void browse(true)}>Show more files</button>}
              <p className="field-hint drive-browser-instruction">Select a folder to import. Click the selected folder again, or press Enter, to browse inside.</p>
            </>
          ) : null}
          {batch && !preview && (
            <section className="drive-import-review" aria-label="Import preview">
              <div className="drive-import-review-heading"><strong>{batch.folders[0]?.name}</strong><span>{batch.folders.length} folders · {batch.videos.length} videos</span></div>
              {batch.folders.slice(1, 7).map((folder: DriveFolder) => <p key={folder.id}><Folder size={14} />{folder.name}</p>)}
              {batch.videos.slice(0, 10).map((video: DriveVideo) => <button type="button" className="drive-file-row drive-video-row" key={video.id} onClick={() => setPreview(video)} disabled={busy} aria-label={`Preview ${video.name}`}><Film size={16} /><span>{video.name}</span><Play size={14} /></button>)}
              {batch.videos.length > 10 && <p className="field-hint">{batch.videos.length - 10} more videos included in this import.</p>}
              {batch.errors.length > 0 && <p className="error-note">{batch.errors.length} folders could not be read and will be skipped.</p>}
              {batch.skipped > 0 && <p className="field-hint">{batch.skipped} non-video files or shortcuts skipped.</p>}
            </section>
          )}
          {status && <div className="scan-status" role="status">{busy ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}{status}</div>}
          {error && <p className="error-note" role="alert">{error}</p>}
          <p className="field-hint drive-browser-privacy">Only folder names and video links are imported. Google access is remembered on this browser until it expires or you disconnect.</p>
        </div>
        <footer className="dialog-footer drive-browser-footer">
          <button type="button" className="secondary" onClick={close}>{busy ? "Cancel import" : "Cancel"}</button>
          <div>
            {preview ? <button type="button" className="secondary" disabled={busy} onClick={() => setPreview(null)}>Back to files</button>
              : batch && <button type="button" className="secondary" disabled={busy} onClick={() => { setBatch(null); setStatus(""); }}>Choose another folder</button>}
            {batch ? <button type="button" className="primary" disabled={busy || !batch.videos.length} onClick={async () => {
              setBusy(true);
              try {
                if (await commit((state) => mergeDriveImport(state, batch, parentId) as Library)) {
                  tell("Drive folders imported. Existing videos were kept."); close();
                }
              } finally { if (alive.current) setBusy(false); }
            }}><Check size={16} />Import {batch.videos.length} videos</button>
              : <button type="button" className="primary" disabled={busy || !library.settings.clientId || (!url.trim() && !selected && current.id === "root")} onClick={scan}><CloudDownload size={16} />Preview import</button>}
          </div>
        </footer>
      </div>
    </Modal>
  );
}

export default DriveBrowserDialog;
