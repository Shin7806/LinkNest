import {backupDate} from './display-date.mjs';
import { useEffect, useRef, useState } from 'react';
import { CloudDownload, CloudUpload, Settings, LoaderCircle } from 'lucide-react';
import { getDriveSession, subscribeDriveSession, requestDriveToken, disconnectDriveSession, invalidateDriveSession, prepareDriveAuth, DRIVE_READONLY_SCOPE } from './drive.mjs';
import { SYNC_SCOPE, readCloudBackup, writeCloudBackup, libraryContent, libraryHash, driveAccountKey, SyncConflictError } from './sync.mjs';
import type { Commit, Library } from './types';
type Props = {
    library: Library;
    commit: Commit;
    tell: (text: string) => void;
    onManage: () => void;
};
type Snapshot = NonNullable<Awaited<ReturnType<typeof readCloudBackup>>>;
export function SyncPanel({ library, commit, tell, onManage }: Props) {
    const [session, setSession] = useState<any>(() => getDriveSession());
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('Backups are manual. Connecting does not create or replace a backup.');
    const [error, setError] = useState('');
    const [remote, setRemote] = useState<Snapshot | null>(null);
    const [checked, setChecked] = useState(false);
    const [review, setReview] = useState<{
        snapshot: Snapshot;
        local: string;
        mode: 'save' | 'restore';
        account: string | null;
    } | null>(null);
    const current = useRef(library);
    current.current = library;
    const active = useRef(true);
    const operation = useRef<AbortController | null>(null);
    const lock = useRef(false);
    const connected = !!session?.valid && session.clientId === library.settings.clientId && session.scopes.includes(SYNC_SCOPE);
    useEffect(() => { active.current = true; const off = subscribeDriveSession((next: any) => { operation.current?.abort(); setSession(next); setRemote(null); setChecked(false); setReview(null); }); if (library.settings.clientId)
        void prepareDriveAuth().catch(() => { }); return () => { active.current = false; operation.current?.abort(); off(); }; }, [library.settings.clientId]);
    const run = async (fn: (signal: AbortSignal) => Promise<void>) => { if (lock.current)
        return; lock.current = true; const controller = new AbortController(); operation.current = controller; setBusy(true); setError(''); try {
        await fn(controller.signal);
    }
    catch (e) {
        if (active.current && (e as Error).name !== 'AbortError') {
            setError((e as Error).message);
            if (/authorization expired/.test((e as Error).message))
                invalidateDriveSession();
        }
    }
    finally {
        lock.current = false;
        if (active.current)
            setBusy(false);
    } };
    const token = () => { const s = getDriveSession(); if (!s?.valid || s.clientId !== current.current.settings.clientId || !s.scopes.includes(SYNC_SCOPE))
        throw new Error('Reconnect Google Drive to back up or restore. Your local library is safe.'); return s.token; };
    const ensureAccount = (key: string | null) => { if (!key || key !== driveAccountKey(getDriveSession()))
        throw new Error('Google account changed. Check its backup again.'); };
    const save = async (signal: AbortSignal, snapshot: Snapshot | null) => { const key = driveAccountKey(getDriveSession()); ensureAccount(key); const saved = await writeCloudBackup({ ...current.current, settings: { ...current.current.settings, driveAutoSave: false } }, token(), snapshot, { signal }); signal.throwIfAborted(); ensureAccount(key); if (!await commit(local => ({ ...local, settings: { ...local.settings, driveAutoSave: false, lastBackupAt: Date.now(), driveSyncCheckpoint: { account: key!, hash: saved.hash } } })))
        throw new Error('Google saved the backup, but this device could not record its completion.'); if (active.current) {
        setRemote(saved);
        setChecked(true);
        setReview(null);
        setStatus('Backup complete. Later changes stay on this device until you back up again.');
        tell('Google Drive backup complete.');
    } };
    const check = async (signal: AbortSignal) => { const snapshot = await readCloudBackup(token(), { signal }); signal.throwIfAborted(); setRemote(snapshot); setChecked(true); setReview(null); setStatus(snapshot ? 'An existing backup is available. Checking it did not change either copy.' : 'No backup found in this Google account. Choose Back up now to create one.'); return snapshot; };
    const requestSave = async (signal: AbortSignal) => { const snapshot = await check(signal); if (snapshot && snapshot.hash !== await libraryHash(current.current)) {
        setReview({ snapshot, local: libraryContent(current.current), mode: 'save', account: driveAccountKey(getDriveSession()) });
        setStatus('An existing Google backup will be updated only after you confirm below.');
        return;
    } await save(signal, snapshot); };
    return <section aria-labelledby="sync-heading" aria-busy={busy}>
  <h2 id="sync-heading">Google Drive</h2><p className="section-note">Save a copy of your library to your own Drive when you choose. Nothing is sent automatically, and video files are never uploaded.</p>
  <div className="health" data-level={connected ? 'good' : 'empty'}><CloudDownload size={20}/><span><strong>{connected ? session.account?.emailAddress || 'Connected' : 'Not connected'}</strong><small>{library.settings.lastBackupAt ? 'Last Drive backup ' + backupDate(library.settings.lastBackupAt) : 'No completed backup recorded'}</small></span>
   <button className="text-button" onClick={onManage}><Settings size={15}/>Manage</button>
   {!connected && <button className="primary" disabled={busy} onClick={() => { if (!library.settings.clientId) {
        onManage();
        return;
    } void run(async () => { await requestDriveToken(library.settings.clientId, SYNC_SCOPE + ' ' + DRIVE_READONLY_SCOPE); if (active.current) {
        setSession(getDriveSession());
        setStatus('Connected. Choose Back up now or Check for a backup. Nothing has been uploaded.');
    } }); }}>{busy ? <LoaderCircle size={15} className="spin"/> : <CloudDownload size={15}/>}{library.settings.clientId ? 'Reconnect' : 'Connect'}</button>}</div>
  <div className="button-row">{!connected ? null : <><button className="primary" disabled={busy} onClick={() => void run(requestSave)}><CloudUpload size={15}/>Back up now</button><button className="secondary" disabled={busy} onClick={() => void run(async (signal) => { await check(signal); })}><CloudDownload size={15}/>Check for a backup</button><button className="danger-outline" disabled={busy} onClick={() => { disconnectDriveSession(); setStatus('Disconnected. Your local library and existing Google backup are kept.'); }}>Disconnect</button></>}</div>
  <p className="field-hint" role="status">{busy ? 'Working with Google Drive…' : status}</p>
  {checked && remote && <div className="inline-panel"><strong>Existing Google backup</strong><p>{remote.library.videos.length} links · {remote.library.folders.length} folders{remote.modifiedTime ? ' · saved ' + backupDate(remote.modifiedTime) : ''}. Your previous backup stays available until you explicitly update it.</p><button className="secondary" disabled={busy} onClick={() => setReview({ snapshot: remote, local: libraryContent(current.current), mode: 'restore', account: driveAccountKey(getDriveSession()) })}>Restore this backup…</button></div>}
  {review && <div className="inline-panel"><strong>{review.mode === 'save' ? 'Update your Google backup?' : 'Restore your Google backup?'}</strong><p>{review.mode === 'save' ? 'This replaces the existing Google backup with this device’s current library.' : 'This replaces this device’s library with the Google backup, including its profile and artwork.'} {review.mode === 'restore' && 'Your current library is kept under Backup & import.'}</p><div className="button-row"><button className="secondary" disabled={busy} onClick={() => setReview(null)}>Cancel</button><button className="primary" disabled={busy} onClick={() => void run(async (signal) => { ensureAccount(review.account); if (libraryContent(current.current) !== review.local)
        throw new Error('Your library changed. Review the backup again.'); if (review.mode === 'save') {
        await save(signal, review.snapshot);
        return;
    } const fresh = await readCloudBackup(token(), { signal }); signal.throwIfAborted(); ensureAccount(review.account); if (!fresh || fresh.id !== review.snapshot.id || fresh.version !== review.snapshot.version || fresh.hash !== review.snapshot.hash)
        throw new SyncConflictError(); if (await commit(local => { if (libraryContent(local) !== review.local)
        throw new Error('Your library changed. Review it again.'); return { ...(fresh.library as Library), settings: { ...fresh.library.settings, clientId: local.settings.clientId, driveAutoSave: false, lastBackupAt: local.settings.lastBackupAt, driveSyncCheckpoint: { account: review.account!, hash: fresh.hash } } }; }, { recovery: 'Before restoring from Google Drive' })) {
        setReview(null);
        setStatus('Backup restored. No new Google backup was created.');
        tell('Google Drive backup restored.');
    } })}>{review.mode === 'save' ? 'Update Google backup' : 'Restore to this device'}</button></div></div>}
  {remote && libraryContent(library) !== libraryContent(remote.library) && <p className="field-hint">This device has changes that are not in the checked Google backup. Choose Back up now to save them.</p>}
  {error && <p className="error-note" role="alert">{error}</p>}
  <p className="field-hint">Google access expires after about an hour. Reconnect whenever you need it; your library and earlier backup are not affected.</p>
 </section>;
}
