import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, CloudDownload, HardDrive, History, Keyboard, Monitor, Moon, MousePointerClick, Palette, Sun, Trash2, Upload, UserRound } from "lucide-react";
import { CaptureSettings } from "./CaptureSettings";
import { HistorySettings } from "./HistorySettings";
import { AccentPicker } from "./Personalization";
import { Select } from "./Select";
import { ShortcutSettings } from "./ShortcutSettings";
import { Avatar } from "./Sidebar";
import { StorageSettings } from "./StorageSettings";
import { SyncPanel } from "./SyncPanel";
import { imageFromFile } from "./ui";
import type { Commit, Library, Tell } from "./types";

const SECTIONS = [
  ["profile", "Profile", UserRound], ["appearance", "Appearance", Palette], ["capture", "Quick save", MousePointerClick], ["storage", "Backup & import", HardDrive],
  ["sync", "Google Drive", CloudDownload], ["history", "History", History], ["shortcuts", "Keyboard shortcuts", Keyboard],
] as const;
type Props = { library: Library; db?: any; onClose: () => void; commit: Commit; tell: Tell; initialTab?: string; onPlayHistory: (id: string) => void; onResetHistory: (id: string) => void; onTabChange?: (tab: string) => void };

export function SettingsPage({ library, db = null, onClose, commit, tell, initialTab = "profile", onPlayHistory, onResetHistory, onTabChange }: Props) {
  const [tab, setTab] = useState(initialTab);
  useEffect(() => setTab(initialTab), [initialTab]);
  const choose = (id: string) => { setTab(id); onTabChange?.(id); };
  return <section className="settings" aria-labelledby="settings-page-title">
    <header className="page-heading"><div><button className="text-button settings-back" onClick={onClose}><ArrowLeft size={15} />Back to library</button><h1 id="settings-page-title" tabIndex={-1}>Settings</h1></div></header>
    <div className="settings-layout">
      <div className="settings-mobile-nav"><Select label="Settings category" value={tab === "drive" ? "sync" : tab} onChange={choose} options={SECTIONS.map(([value, label, Icon]) => ({ value, label, icon: <Icon size={16} /> }))} /></div>
      <nav className="settings-nav" aria-label="Settings sections">{SECTIONS.map(([id, label, Icon]) => <button key={id} className="nav-item" aria-current={tab === id || (tab === "drive" && id === "sync") ? "page" : undefined} onClick={() => choose(id)}><Icon size={17} /><span>{label}</span></button>)}</nav>
      <div className="settings-content">
        {tab === "profile" && <ProfileSettings library={library} commit={commit} tell={tell} />}
        {tab === "appearance" && <AppearanceSettings library={library} commit={commit} />}
        {tab === "capture" && <CaptureSettings tell={tell} />}
        {tab === "storage" && <StorageSettings library={library} db={db} commit={commit} tell={tell} onDrive={() => choose("sync")} />}
        {tab === "sync" && <SyncPanel library={library} commit={commit} tell={tell} onManage={() => setTab("drive")} />}
        {tab === "drive" && <DriveSettings library={library} commit={commit} tell={tell} onBack={() => setTab("sync")} />}
        {tab === "history" && <HistorySettings library={library} onPlay={onPlayHistory} onReset={onResetHistory} />}
        {tab === "shortcuts" && <ShortcutSettings library={library} commit={commit} tell={tell} />}
      </div>
    </div>
  </section>;
}
export default SettingsPage;

function ProfileSettings({ library, commit, tell }: { library: Library; commit: Commit; tell: Tell }) {
  const [name, setName] = useState(library.profile.name), [avatar, setAvatar] = useState(library.profile.avatar), [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  return <form onSubmit={async (e) => { e.preventDefault(); if (await commit((s) => ({ ...s, profile: { name: name.trim() || "Your space", avatar } }))) tell("Profile saved."); }}>
    <h2>Profile</h2><p className="section-note">Only used to greet you in this browser.</p>
    <div className="profile-editor">
      <Avatar library={{ ...library, profile: { name: name || "F", avatar } }} />
      <button type="button" className="secondary" onClick={() => file.current?.click()}><Upload size={14} />Choose picture</button>
      {avatar && <button type="button" className="text-button" onClick={() => setAvatar(null)}><Trash2 size={14} />Remove</button>}
    </div>
    <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={async (e) => {
      const input = e.currentTarget;
      try { if (input.files?.[0]) setAvatar(await imageFromFile(input.files[0])); } catch (err) { setError((err as Error).message); }
      input.value = "";
    }} />
    <label className="field-label" htmlFor="profile-name">Your name</label>
    <input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="What should we call you?" />
    {error && <p role="alert" className="error-note">{error}</p>}
    <div className="button-row"><button className="primary"><Check size={15} />Save profile</button></div>
  </form>;
}

function AppearanceSettings({ library, commit }: { library: Library; commit: Commit }) {
  const { settings } = library;
  const set = (patch: Partial<Library["settings"]>) => void commit((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  const toggle = (label: string, note: string, checked: boolean, change: (value: boolean) => void) => <label className="setting-row"><span><strong>{label}</strong><small>{note}</small></span><input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => change(e.target.checked)} /></label>;
  return <>
    <h2>Appearance</h2>
    <div className="theme-options" role="group" aria-label="Theme">{([["dark", "Dark", Moon], ["light", "Light", Sun], ["system", "System", Monitor]] as const).map(([value, label, Icon]) => <button key={value} aria-pressed={settings.theme === value} onClick={() => set({ theme: value })}><Icon size={17} />{label}</button>)}</div>
    <AccentPicker library={library} commit={commit} />
    <div className="setting-list">
      <div className="setting-row"><span><strong>Spacing</strong><small>How close together items sit.</small></span><Select label="Content density" value={settings.density || "comfortable"} onChange={(v) => set({ density: v as "comfortable" })} options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]} /></div>
      <div className="setting-row"><span><strong>Text size</strong><small>Applies across the app.</small></span><Select label="Text size" value={settings.textSize || "standard"} onChange={(v) => set({ textSize: v as "standard" })} options={[{ value: "standard", label: "Standard" }, { value: "large", label: "Larger" }]} /></div>
      {toggle("Continue watching", "Show unfinished videos on Home.", settings.showWatchingSpace !== false, (v) => set({ showWatchingSpace: v }))}
      {toggle("Daily fact", "Show a short line under the greeting.", settings.showDailyFact !== false, (v) => set({ showDailyFact: v }))}
      {toggle("Reduce motion", "Keep transitions still and immediate.", settings.reducedMotion, (v) => set({ reducedMotion: v }))}
    </div>
  </>;
}

function DriveSettings({ library, commit, tell, onBack }: { library: Library; commit: Commit; tell: Tell; onBack: () => void }) {
  const [clientId, setClientId] = useState(library.settings.clientId), [error, setError] = useState("");
  return <form onSubmit={async (e) => {
    e.preventDefault();
    const value = clientId.trim();
    if (value && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(value)) return setError("Use a Google OAuth web client ID ending in .apps.googleusercontent.com.");
    if (await commit((s) => ({ ...s, settings: { ...s.settings, clientId: value } }))) { setError(""); tell("Google connection saved."); }
  }}>
    <button type="button" className="text-button settings-back" onClick={onBack}><ArrowLeft size={14} />Google Drive</button>
    <h2>Connection setup</h2><p className="section-note">Only needed for Drive backup and Drive folder imports. Everything else works without it.</p>
    <label className="field-label" htmlFor="google-client">Google web client ID</label>
    <input id="google-client" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="…apps.googleusercontent.com" spellCheck={false} />
    <p className="field-hint">A client ID is public. Never paste a client secret, password or access token here.</p>
    {error && <p role="alert" className="error-note">{error}</p>}
    <div className="button-row"><button className="primary"><Check size={15} />Save</button></div>
    <h3>One-time setup</h3>
    <ol className="steps">
      <li>In Google Cloud Console, create a project and enable the Google Drive API.</li>
      <li>Set up the consent screen. While it is in testing, add your own account as a test user.</li>
      <li>Create an OAuth client of type Web application and add this exact origin: <code>{window.location.origin}</code></li>
      <li>Paste its client ID above.</li>
    </ol>
    <a className="text-button" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">Open Google Cloud Console <ArrowUpRight size={13} /></a>
    <p className="field-hint">Folder access is read-only. Backups use a private app folder in your Drive. Google access lasts about an hour, is remembered in this browser until it expires, and is never included in backups.</p>
  </form>;
}
