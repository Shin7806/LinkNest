import { validateLibrary } from "./model.mjs";

export const SYNC_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
export const BACKUP_NAME = "linknest-library-v1.json";
// Backups made when the app was called Framekeep are still found, and updated in place.
const EARLIER_NAME = "framekeep-library-v1.json";
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const LIMIT = 28 * 1024 * 1024;

export class SyncConflictError extends Error {
  constructor(
    message = "The Google backup changed on another device. Check Google backup again before choosing which library to keep.",
  ) {
    super(message);
    this.name = "SyncConflictError";
  }
}

// Save timestamps are device bookkeeping, not meaningful content changes.
export function libraryContent(library) {
  const normalized = validateLibrary(library);
  normalized.updatedAt = 0;
  normalized.videos.forEach(video=>{if(!video.progressUpdatedAt)delete video.progressUpdatedAt});
  // OAuth client configuration belongs to this deployment/device.
  normalized.settings.clientId = "";
  normalized.settings.lastBackupAt = 0;
  delete normalized.settings.lastExportAt;
  normalized.settings.driveAutoSave = false;
  normalized.settings.driveSyncCheckpoint = null;
  return JSON.stringify(normalized);
}
export async function libraryHash(library) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(libraryContent(library)),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

// A common ancestor belongs to a Google account and OAuth app, never just a
// browser token. Unknown account identity must be reviewed after reconnecting.
export function driveAccountKey(session) {
  const account = session?.account?.permissionId || session?.account?.emailAddress?.toLowerCase();
  return session?.clientId && account ? session.clientId + "|" + account : null;
}

/** Recognize reviewed backups made before UI preferences and folder pins were added. */
export async function reviewedRemote(library, remoteHash, checkpoint, accountKey) {
  if (!accountKey || checkpoint?.account !== accountKey) return false;
  if (checkpoint.hash === remoteHash) return true;
  const old = JSON.parse(libraryContent(library));
  if (old.folders.some(folder=>folder.pinned)) return false;
  delete old.settings.showWatchingSpace; delete old.settings.closedFolderIds;
  old.folders.forEach(folder=>{delete folder.pinned});
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(old)));
  const legacy=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  return legacy === checkpoint.hash;
}

// A running operation is authorized by exactly one grant. Disconnecting,
// replacing that token, or switching its account/client cancels further I/O.
export function createSyncOperation(session) {
  const controller = new AbortController();
  const token = session?.token;
  const clientId = session?.clientId;
  const account = driveAccountKey(session);
  return {
    signal: controller.signal,
    abort: () => controller.abort(),
    sessionChanged(next) {
      if (!next?.valid || next.token !== token || next.clientId !== clientId || driveAccountKey(next) !== account)
        controller.abort();
    },
  };
}

export function autoSyncDecision(localHash, remoteHash, checkpoint, accountKey) {
  if (!remoteHash) return "missing";
  if (localHash === remoteHash) return "matching";
  return accountKey && checkpoint?.account === accountKey && checkpoint.hash === remoteHash ? "save" : "review";
}

/**
 * UI-independent automatic sync step. It never restores remote data locally;
 * a different remote ancestor is returned for explicit review instead.
 * @param {any} library @param {any} session
 * @param {{fetchImpl?:any,signal?:AbortSignal}} options
 */
export async function syncLocalChanges(library, session, options = {}) {
  if (library.settings.driveAutoSave !== true) return { kind: "disabled", snapshot: null, accountKey: null };
  if (!session?.valid || session.clientId !== library.settings.clientId || !session.scopes?.includes(SYNC_SCOPE))
    return { kind: "disconnected", snapshot: null, accountKey: null };
  const accountKey = driveAccountKey(session);
  const snapshot = await readCloudBackup(session.token, options);
  options.signal?.throwIfAborted();
  const localHash = await libraryHash(library);
  options.signal?.throwIfAborted();
  const kind = autoSyncDecision(localHash, snapshot?.hash || null, library.settings.driveSyncCheckpoint, accountKey);
  if (kind === "save" || (snapshot && kind === "review" && await reviewedRemote(snapshot.library,snapshot.hash,library.settings.driveSyncCheckpoint,accountKey))) {
    const saved = await writeCloudBackup(library, session.token, snapshot, options);
    return { kind: "saved", snapshot: saved, accountKey };
  }
  return { kind, snapshot, accountKey };
}

async function checked(fetchImpl, url, options) {
  options.signal?.throwIfAborted();
  const response = await fetchImpl(url, options);
  if (response.ok) return response;
  if (response.status === 409 || response.status === 412)
    throw new SyncConflictError();
  const message =
    response.status === 401
      ? "Google authorization expired. Reconnect to continue syncing."
      : response.status === 403
        ? "Google did not allow backup access. Check the Drive API, app-data scope and available storage, then reconnect."
        : response.status === 404
          ? "The Google backup is no longer available. Check Google backup again."
          : "Google backup could not be reached. Your local library is unchanged. Try again.";
  throw new Error(message);
}

/** @param {string} token @param {{fetchImpl?:any,signal?:AbortSignal}} options */
export async function readCloudBackup(
  token,
  { fetchImpl = fetch, signal } = {},
) {
  if (!token) throw new Error("Connect Google backup first.");
  const headers = { Authorization: "Bearer " + token };
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    q: `(name = '${BACKUP_NAME}' or name = '${EARLIER_NAME}') and trashed = false`,
    fields: "nextPageToken,files(id,version,modifiedTime,size)",
    pageSize: "100",
  });
  const list = await (
    await checked(fetchImpl, API + "?" + params, { headers, signal })
  ).json();
  if (!Array.isArray(list.files))
    throw new Error("Google returned an invalid backup list. Try again.");
  if (list.files.length > 1 || list.nextPageToken)
    throw new SyncConflictError(
      "More than one Google backup exists, possibly from simultaneous first saves. Automatic sync is paused to protect both copies. Export your local library and resolve the duplicate backups before continuing.",
    );
  if (!list.files.length) return null;
  const meta = list.files[0];
  if (!meta.id || !meta.version)
    throw new Error(
      "Google returned incomplete backup information. Try again.",
    );
  if (Number(meta.size) > LIMIT)
    throw new Error("The Google backup exceeds the 28 MB library limit.");
  const response = await checked(
    fetchImpl,
    API + "/" + encodeURIComponent(meta.id) + "?alt=media",
    { headers, signal },
  );
  if (Number(response.headers?.get("Content-Length")) > LIMIT)
    throw new Error("The Google backup exceeds the 28 MB library limit.");
  const text = await response.text();
  if (new TextEncoder().encode(text).length > LIMIT)
    throw new Error("The Google backup exceeds the 28 MB library limit.");
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    throw new Error(
      "The Google backup is not valid JSON. Your local library is unchanged.",
    );
  }
  const library = validateLibrary(input);
  // Bind content to a file-resource version and use that resource's ETag, not
  // an unrelated media-response ETag. A concurrent download is reviewed again.
  const metadataResponse = await checked(
    fetchImpl,
    API + "/" + encodeURIComponent(meta.id) + "?fields=id,version,modifiedTime",
    { headers, signal },
  );
  const verified = await metadataResponse.json();
  if (
    String(verified.version) !== String(meta.version) ||
    verified.id !== meta.id
  )
    throw new SyncConflictError();
  return {
    id: String(meta.id),
    version: String(meta.version),
    modifiedTime: verified.modifiedTime || meta.modifiedTime || null,
    etag: metadataResponse.headers?.get("ETag") || null,
    hash: await libraryHash(library),
    library,
  };
}

/**
 * Never blindly overwrite: caller must supply the snapshot they reviewed (or
 * null after checking an empty account). Drive's exposed ETag is also sent as
 * If-Match when available. Without an exposed ETag the preflight version/hash
 * guard cannot make simultaneous writes atomic; UI discloses this limitation.
 * @param {any} library @param {string} token @param {any|null} expected
 * @param {{fetchImpl?:any,signal?:AbortSignal}} options
 */
export async function writeCloudBackup(
  library,
  token,
  expected,
  { fetchImpl = fetch, signal } = {},
) {
  const normalized = validateLibrary(library);
  const body = JSON.stringify(normalized);
  const current = await readCloudBackup(token, { fetchImpl, signal });
  if (
    expected === undefined ||
    Boolean(current) !== Boolean(expected) ||
    (current &&
      (current.id !== expected.id ||
        current.version !== expected.version ||
        current.hash !== expected.hash))
  )
    throw new SyncConflictError();
  const headers = { Authorization: "Bearer " + token };
  if (current?.etag) headers["If-Match"] = current.etag;
  const method = current ? "PATCH" : "POST";
  const endpoint =
    UPLOAD + (current ? "/" + encodeURIComponent(current.id) : "");
  const metadata = current
    ? { mimeType: "application/json" }
    : {
        name: BACKUP_NAME,
        parents: ["appDataFolder"],
        mimeType: "application/json",
      };
  const bytes = new TextEncoder().encode(body).length;
  let response;
  if (bytes <= 5 * 1024 * 1024) {
    const boundary = "linknest_" + crypto.randomUUID();
    const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
    response = await checked(
      fetchImpl,
      endpoint + "?uploadType=multipart&fields=id,version,modifiedTime",
      {
        method,
        headers: {
          ...headers,
          "Content-Type": "multipart/related; boundary=" + boundary,
        },
        body: multipart,
        signal,
      },
    );
  } else {
    const start = await checked(
      fetchImpl,
      endpoint + "?uploadType=resumable&fields=id,version,modifiedTime",
      {
        method,
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "X-Upload-Content-Type": "application/json",
          "X-Upload-Content-Length": String(bytes),
        },
        body: JSON.stringify(metadata),
        signal,
      },
    );
    const location = start.headers.get("Location");
    let upload;
    try {
      upload = new URL(location);
    } catch {
      throw new Error("Google did not provide an upload address. Try again.");
    }
    if (
      upload.protocol !== "https:" ||
      upload.hostname !== "www.googleapis.com"
    )
      throw new Error(
        "Google returned an unexpected upload address. Backup stopped.",
      );
    response = await checked(fetchImpl, upload.href, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body,
      signal,
    });
  }
  const saved = await response.json();
  if (!saved.id || !saved.version)
    throw new Error(
      "Google did not confirm the backup. Check Google backup before retrying.",
    );
  return {
    id: String(saved.id),
    version: String(saved.version),
    modifiedTime: saved.modifiedTime || null,
    etag: response.headers?.get("ETag") || null,
    hash: await libraryHash(normalized),
    library: normalized,
  };
}
