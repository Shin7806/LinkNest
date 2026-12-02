import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { getDriveSession, getDriveConnectionHistory, subscribeDriveSession, prepareDriveAuth, requestDriveToken, DRIVE_READONLY_SCOPE } from './drive.mjs';
import { SYNC_SCOPE } from './sync.mjs';
import { backupPrompt } from './backup-policy.mjs';
import type { Library } from './types';
export function DriveConnectionPrompt({ library, onBackup }: {
    library: Library;
    onBackup: () => void;
}) {
    const latest = useRef({ library, onBackup });
    latest.current = { library, onBackup };
    const seen = useRef('');
    const reconnecting = useRef(false);
    useEffect(() => {
        const clientId = library.settings.clientId;
        seen.current = '';
        if (!clientId)
            return;
        void prepareDriveAuth().catch(() => { });
        const reconnect = () => {
            if (reconnecting.current)
                return;
            reconnecting.current = true;
            // Google's popup keeps the app and its current page mounted.
            void requestDriveToken(clientId, SYNC_SCOPE + ' ' + DRIVE_READONLY_SCOPE).then(() => {
                toast('Google Drive connected. No backup has been made.', { id: 'drive-backup-reminder', duration: 10000, action: { label: 'Back up', onClick: () => latest.current.onBackup() } });
            }).catch((error: unknown) => { toast((error as Error).message, { id: 'drive-backup-reminder', duration: 10000, action: { label: 'Reconnect', onClick: reconnect } }); }).finally(() => { reconnecting.current = false; seen.current = getDriveSession()?.valid ? 'manual-backup' : 'reconnect'; });
        };
        const check = () => {
            if (reconnecting.current)
                return;
            const s = getDriveSession();
            const mode = backupPrompt({ configured: !!clientId, previouslyConnected: getDriveConnectionHistory(clientId) || !!latest.current.library.settings.lastBackupAt, valid: !!s?.valid && s.clientId === clientId && s.scopes.includes(SYNC_SCOPE) });
            // Backup age is shown in the sidebar, so only a lost connection needs a notice.
            if (mode !== 'reconnect' || mode === seen.current)
                return;
            seen.current = mode;
            toast('Google Drive is disconnected. Reconnect when you want to back up or restore.', { id: 'drive-backup-reminder', duration: 12000, action: { label: 'Reconnect', onClick: reconnect } });
        };
        check();
        const off = subscribeDriveSession(check);
        window.addEventListener('focus', check);
        document.addEventListener('visibilitychange', check);
        return () => { off(); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
    }, [library.settings.clientId]);
    return null;
}
