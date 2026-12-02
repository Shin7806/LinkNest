import { brand } from "./brand.mjs";
import { useEffect, useRef, useState } from "react";
import { CloudDownload, Download, FileUp, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { backupDate } from "./display-date.mjs";
import { FolderSelect } from "./dialogs";
import { downloadFile, today } from "./download";
import { validateLibrary } from "./model.mjs";
import { readRecovery } from "./storage.mjs";
import { backupHealth, exportBookmarks, importBookmarks, isVideoLink, mergeLibraries, parseBookmarks } from "./transfer.mjs";
import type { Commit, Library, Tell } from "./types";

type Backup = { kind: "backup"; library: Library };
type Bookmarks = { kind: "bookmarks"; items: ReturnType<typeof parseBookmarks>; videoOnly: boolean; folder: string | null };
type Recovery = { savedAt: number; reason: string; library: Library };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
function safely<T>(run: () => T): { value?: T; error?: string } {
  try { return { value: run() }; } catch (error) { return { error: (error as Error).message }; }
}

export function StorageSettings({ library, db, commit, tell, onDrive }: { library: Library; db: any; commit: Commit; tell: Tell; onDrive: () => void }) {
  const [incoming, setIncoming] = useState<Backup | Bookmarks | null>(null), [replace, setReplace] = useState(false);
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [usage, setUsage] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const refreshRecovery = () => { if (db) void readRecovery(db).then((value) => setRecovery(value as Recovery | null)).catch(() => {}); };
  useEffect(refreshRecovery, [db]);
  const health = backupHealth(library);

  const exportLibrary = () => {
    downloadFile(`${brand.slug}-backup-${today()}.json`, JSON.stringify(validateLibrary(library)), "application/json");
    void commit((s) => ({ ...s, settings: { ...s.settings, lastExportAt: Date.now() } }));
    tell("Backup downloaded. Keep it somewhere safe.");
  };
  /** Every import keeps the library it changes, so it can be undone from this page. */
  const apply = async (change: (s: Library) => Library, message: () => string, recoveryReason: string) => {
    setBusy(true);
    if (await commit(change, { recovery: recoveryReason })) { tell(message()); setIncoming(null); setReplace(false); refreshRecovery(); }
    setBusy(false);
  };
  const read = async (chosen: File) => {
    setError(""); setIncoming(null); setReplace(false);
    try {
      if (chosen.size > 30 * 1024 * 1024) throw new Error("Choose a file smaller than 30 MB.");
      const text = await chosen.text();
      if (/^\s*\{/.test(text)) {
        let parsed;
        try { parsed = JSON.parse(text); } catch { throw new Error("This backup file is incomplete or damaged."); }
        setIncoming({ kind: "backup", library: validateLibrary(parsed) as Library });
      } else {
        const items = parseBookmarks(text, chosen.name);
        setIncoming({ kind: "bookmarks", items, videoOnly: items.some(isVideoLink), folder: null });
      }
    } catch (err) { setError((err as Error).message); }
  };
  const merge = incoming?.kind === "backup" && !replace ? safely(() => mergeLibraries(library, incoming.library)) : null;
  const links = incoming?.kind === "bookmarks" ? (incoming.videoOnly ? incoming.items.filter(isVideoLink) : incoming.items) : [];
  const bookmarks = incoming?.kind === "bookmarks" ? safely(() => importBookmarks(library, links, incoming.folder)) : null;

  return <>
    <h2>Backup & import</h2><p className="section-note">Your library is saved in this browser only. A backup brings it back if site data is cleared, and moves it to another browser.</p>
    <div className="health" data-level={health.level}>
      {health.level === "none" || health.level === "stale" ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
      <span><strong>{health.level === "empty" ? "Nothing to back up yet" : !health.last ? "No backup yet" : health.added ? `${plural(health.added, "video")} added since your last backup` : "Every saved video is in your last backup"}</strong>
        <small>{health.last ? `Last backup ${backupDate(health.last)}` : `${plural(library.videos.length, "video")}, ${plural(library.folders.length, "folder")}`}</small></span>
      <button className="primary" disabled={!library.videos.length && !library.folders.length} onClick={exportLibrary}><Download size={15} />Download backup</button>
    </div>
    <div className="setting-list">
      <div className="setting-row"><span><strong>Google Drive backup</strong><small>Save a copy to your own Drive when you choose.</small></span><button className="secondary" onClick={onDrive}><CloudDownload size={15} />Open</button></div>
      <div className="setting-row"><span><strong>Export as bookmarks</strong><small>An HTML file that browsers and other bookmark apps can read.</small></span><button className="secondary" disabled={!library.videos.length} onClick={() => downloadFile(`${brand.slug}-bookmarks-${today()}.html`, exportBookmarks(library), "text/html")}><Download size={15} />Export</button></div>
    </div>

    <h3>Import</h3><p className="section-note">A {brand.name} backup, browser bookmarks (HTML), a CSV with a URL column, or a text file of links. You’ll see what changes first.</p>
    <button className="secondary" onClick={() => file.current?.click()}><FileUp size={15} />Choose a file</button>
    <input ref={file} aria-label="Import file" type="file" accept=".json,.html,.htm,.csv,.txt,application/json,text/html,text/csv,text/plain" hidden onChange={async (e) => { const input = e.currentTarget; if (input.files?.[0]) await read(input.files[0]); input.value = ""; }} />
    {error && <p role="alert" className="error-note">{error}</p>}
    {incoming?.kind === "backup" && <div className="inline-panel">
      <strong>{plural(incoming.library.videos.length, "video")} and {plural(incoming.library.folders.length, "folder")} in this backup</strong>
      <div className="segmented" role="group" aria-label="How to import"><button aria-pressed={!replace} onClick={() => setReplace(false)}>Merge</button><button aria-pressed={replace} onClick={() => setReplace(true)}>Replace</button></div>
      {replace ? <p>This backup takes the place of your current library, including profile and settings. Your current library is kept below so you can go back.</p>
        : merge?.error ? <p className="error-note">{merge.error}</p>
          : merge?.value && <p>Adds {plural(merge.value.added, "video")} and {plural(merge.value.folders, "folder")}, and fills in details on {merge.value.updated}. {merge.value.unchanged} already match. Nothing is removed.</p>}
      <div className="button-row"><button className="secondary" onClick={() => setIncoming(null)}>Cancel</button>
        {replace
          ? <button className="danger-button" disabled={busy} onClick={() => void apply((s) => ({ ...incoming.library, settings: { ...incoming.library.settings, clientId: incoming.library.settings.clientId || s.settings.clientId } }), () => "Backup restored.", "Before restoring a backup")}>Replace library</button>
          : <button className="primary" disabled={busy || !(merge?.value && (merge.value.added || merge.value.updated || merge.value.folders))} onClick={() => {
            let result = merge!.value!;
            void apply((s) => (result = mergeLibraries(s, incoming.library)).state as Library, () => `${plural(result.added, "video")} added, ${result.updated} updated.`, "Before merging a backup");
          }}>Merge backup</button>}
      </div>
    </div>}
    {incoming?.kind === "bookmarks" && <div className="inline-panel">
      <strong>{plural(incoming.items.length, "link")} found</strong>
      {incoming.items.some(isVideoLink) && !incoming.items.every(isVideoLink) && <label className="check-row"><input type="checkbox" checked={incoming.videoOnly} onChange={(e) => setIncoming({ ...incoming, videoOnly: e.target.checked })} />Only links to known video sites and video files</label>}
      <label className="field-label" htmlFor="import-folder">Import into</label><FolderSelect id="import-folder" folders={library.folders} value={incoming.folder} onChange={(folder) => setIncoming({ ...incoming, folder })} />
      {bookmarks?.error && <p className="error-note">{bookmarks.error}</p>}
      {bookmarks?.value && <p>Adds {plural(bookmarks.value.added, "video")} with their folders and tags. {bookmarks.value.duplicates} already saved{bookmarks.value.invalid ? `, ${bookmarks.value.invalid} not supported` : ""}.</p>}
      <div className="button-row"><button className="secondary" onClick={() => setIncoming(null)}>Cancel</button><button className="primary" disabled={busy || !bookmarks?.value?.added} onClick={() => {
        let result = bookmarks!.value!;
        void apply((s) => (result = importBookmarks(s, links, incoming.folder)).state as Library, () => `${plural(result.added, "video")} imported.`, "Before importing bookmarks");
      }}>Import</button></div>
    </div>}

    {recovery && <><h3>Earlier library</h3><div className="setting-list"><div className="setting-row"><span><strong>{recovery.reason || "Before the last import"}</strong><small>{backupDate(recovery.savedAt)} · {plural(recovery.library.videos.length, "video")}, {plural(recovery.library.folders.length, "folder")}</small></span>
      <button className="secondary" disabled={busy} onClick={() => void apply(() => recovery.library, () => "Earlier library restored. The one you just left is kept here instead.", "Before going back")}><RotateCcw size={14} />Go back to this</button></div></div></>}

    <h3>Browser storage</h3>
    <p className="section-note">{usage || `${(new Blob([JSON.stringify(library)]).size / 1024).toFixed(0)} KB of library data. Browsers may clear site data when space runs low unless storage is protected.`}</p>
    <button className="secondary" onClick={async () => {
      try {
        const persisted = await navigator.storage?.persist?.(), estimate = await navigator.storage?.estimate?.();
        setUsage(`${((estimate?.usage || 0) / 1024 / 1024).toFixed(1)} MB used. ${persisted ? "Your browser agreed to protect this storage." : "Your browser did not agree to protect this storage. Keep a backup."}`);
      } catch { setUsage("Your browser does not support protected storage. Keep a backup."); }
    }}><ShieldCheck size={15} />Ask browser to protect storage</button>
    <p className="field-hint">Backups include your saved links, notes and images, so keep them private. They never include Google access. Opening {brand.name} at a different web address starts a separate, empty library.</p>
  </>;
}
