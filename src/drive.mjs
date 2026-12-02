/** @param {string} rootId @param {string} token @param {{fetchImpl?:any,signal?:AbortSignal,onProgress?:(progress:any)=>void,resourceKey?:string|null}} options */
export async function scanDriveFolder(
  rootId,
  token,
  {
    fetchImpl = fetch,
    signal,
    onProgress = (_progress) => {},
    resourceKey,
  } = {},
) {
  const headers = { Authorization: "Bearer " + token };
  if (resourceKey)
    headers["X-Goog-Drive-Resource-Keys"] = rootId + "/" + resourceKey;
  const get = async (url) => {
    signal?.throwIfAborted();
    const r = await fetchImpl(url, { headers, signal });
    if (!r.ok) {
      if (r.status === 401) invalidateDriveSession(token);
      throw new Error(
        r.status === 401
          ? "Google authorization expired. Reconnect and try again."
          : r.status === 403
            ? "Google did not allow access. Check the folder permissions and Drive API configuration."
            : r.status === 404
              ? "This Drive folder is unavailable."
              : "Drive could not be reached. Try again shortly.",
      );
    }
    return r.json();
  };
  const meta = await get(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(rootId)}?fields=id,name,mimeType&supportsAllDrives=true`,
  );
  if (meta.mimeType !== "application/vnd.google-apps.folder")
    throw new Error("Paste a Google Drive folder link.");
  const batch = {
    rootId,
    folders: [{ id: rootId, name: meta.name, parentId: null }],
    videos: [],
    errors: [],
    skipped: 0,
  };
  const pending = [rootId],
    visited = new Set();
  while (pending.length) {
    signal?.throwIfAborted();
    const parentId = pending.shift();
    if (visited.has(parentId)) continue;
    visited.add(parentId);
    let pageToken = "";
    const pages = new Set();
    do {
      const params = new URLSearchParams({
        q: `'${parentId.replace(/'/g, "\\'")}' in parents and trashed = false`,
        fields: "nextPageToken,files(id,name,mimeType,resourceKey)",
        pageSize: "1000",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
      });
      if (pageToken) params.set("pageToken", pageToken);
      let page;
      try {
        page = await get("https://www.googleapis.com/drive/v3/files?" + params);
      } catch (e) {
        if (
          e.name === "AbortError" ||
          /expired/.test(e.message) ||
          parentId === rootId
        )
          throw e;
        batch.errors.push({
          folder:
            batch.folders.find((f) => f.id === parentId)?.name || parentId,
          message: e.message,
        });
        break;
      }
      for (const f of page.files || []) {
        if (f.mimeType === "application/vnd.google-apps.folder") {
          if (!batch.folders.some((x) => x.id === f.id)) {
            batch.folders.push({ id: f.id, name: f.name, parentId });
            pending.push(f.id);
          }
        } else if (f.mimeType?.startsWith("video/"))
          batch.videos.push({
            id: f.id,
            name: f.name,
            parentId,
            resourceKey: f.resourceKey,
          });
        else batch.skipped++;
      }
      if (batch.videos.length > 10000 || batch.folders.length > 1000)
        throw new Error(
          "This import exceeds 10,000 videos or 1,000 folders. Choose a smaller folder.",
        );
      onProgress({
        folders: batch.folders.length,
        videos: batch.videos.length,
        current: batch.folders.find((f) => f.id === parentId)?.name || "",
      });
      pageToken = page.nextPageToken || "";
      if (pageToken && pages.has(pageToken))
        throw new Error("Drive returned a repeated page. Cancel and retry.");
      pages.add(pageToken);
    } while (pageToken);
  }
  return batch;
}
export const DRIVE_READONLY_SCOPE =
  "https://www.googleapis.com/auth/drive.readonly";
let driveSession = null;
let sessionRevision = 0;
let expirationTimer;
let hydrated = false;
let accountHint = null;
let pendingAuth = null;
const GRANT_KEY = "linknest.google.access.v1";
const ACCOUNT_KEY = "linknest.google.account.v1";
const validClientId = (value) =>
  typeof value === "string" &&
  /^[\w.-]+\.apps\.googleusercontent\.com$/.test(value);
const sessionListeners = new Set();
const splitScopes = (value) => [
  ...new Set(
    String(value || "")
      .split(/\s+/)
      .filter(Boolean),
  ),
];
const sessionValid = (session) =>
  !!session && session.expiresAt > Date.now() + 10000;
function stored(key, value) {
  // Reuse only short-lived, expiry-validated grants. No refresh token is stored.
  let fallback = null;
  for (const kind of ["localStorage", "sessionStorage"]) {
    try {
      const storage = globalThis[kind];
      if (!storage) continue;
      if (value === undefined) { fallback = storage.getItem(key); if (fallback) return fallback; }
      else if (value === null) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(value));
    } catch { /* Restricted storage falls back to this page's in-memory grant. */ }
  }
  return fallback;
}
const HISTORY_KEY = "linknest.google.connection-history.v1";
export function getDriveConnectionHistory(clientId) {
  hydrateSession();
  try {
    const record=JSON.parse(stored(HISTORY_KEY)||"null");
    if(record?.clientId===clientId && record.connected===true) return true;
  } catch {}
  return driveSession?.clientId===clientId && Boolean(driveSession.account || sessionValid(driveSession));
}
function cleanAccount(value) {
  if (!value || typeof value !== "object") return null;
  const clean = (text) =>
    typeof text === "string"
      ? text.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 250)
      : "";
  const account = {
    displayName: clean(value.displayName),
    emailAddress: clean(value.emailAddress),
    permissionId: clean(value.permissionId),
  };
  return Object.values(account).some(Boolean) ? account : null;
}
function expireGrant() {
  if (driveSession?.token && !sessionValid(driveSession)) {
    driveSession = { ...driveSession, token: "", expiresAt: 0 };
    stored(GRANT_KEY, null);
  }
}
function armExpiration() {
  clearTimeout(expirationTimer);
  if (!sessionValid(driveSession)) return;
  expirationTimer = setTimeout(
    () => {
      expireGrant();
      publishSession();
    },
    Math.min(
      Math.max(driveSession.expiresAt - Date.now() - 10000 + 1, 1),
      2147483647,
    ),
  );
  expirationTimer.unref?.();
}
function hydrateSession() {
  if (hydrated) {
    expireGrant();
    return;
  }
  hydrated = true;
  try {
    const hint = JSON.parse(stored(ACCOUNT_KEY) || "null");
    if (
      hint?.version === 1 &&
      validClientId(hint.clientId) &&
      cleanAccount(hint.account)
    )
      accountHint = {
        clientId: hint.clientId,
        account: cleanAccount(hint.account),
      };
    else stored(ACCOUNT_KEY, null);
  } catch {
    stored(ACCOUNT_KEY, null);
  }
  try {
    const grant = JSON.parse(stored(GRANT_KEY) || "null");
    const scopes = grant?.scopes;
    const validScopes =
      Array.isArray(scopes) &&
      scopes.length > 0 &&
      scopes.length <= 50 &&
      scopes.every(
        (item) =>
          typeof item === "string" &&
          item.length <= 300 &&
          /^(https:\/\/www\.googleapis\.com\/auth\/[a-zA-Z\d._/-]+|openid|email|profile)$/.test(
            item,
          ),
      );
    if (
      grant?.version === 1 &&
      validClientId(grant.clientId) &&
      typeof grant.token === "string" &&
      grant.token.length <= 8192 &&
      /^[A-Za-z\d._~+/-]+=*$/.test(grant.token) &&
      validScopes &&
      Number.isFinite(grant.issuedAt) &&
      grant.issuedAt > 0 &&
      grant.issuedAt <= Date.now() + 60000 &&
      Number.isFinite(grant.expiresAt) &&
      grant.expiresAt > grant.issuedAt &&
      grant.expiresAt <= grant.issuedAt + 86400000 &&
      sessionValid(grant)
    ) {
      driveSession = {
        token: grant.token,
        clientId: grant.clientId,
        scopes: [...new Set(scopes)],
        scope: [...new Set(scopes)].join(" "),
        issuedAt: grant.issuedAt,
        expiresAt: grant.expiresAt,
        account: cleanAccount(grant.account),
      };
      if (driveSession.account)
        accountHint = {
          clientId: driveSession.clientId,
          account: driveSession.account,
        };
      armExpiration();
    } else stored(GRANT_KEY, null);
  } catch {
    stored(GRANT_KEY, null);
  }
  if (!driveSession && accountHint)
    driveSession = {
      clientId: accountHint.clientId,
      account: accountHint.account,
      token: "",
      scopes: [],
      scope: "",
      expiresAt: 0,
    };
}
let listeningWindow;
function bindSharedConnection() {
  if (typeof window === "undefined" || !window.addEventListener || listeningWindow === window) return;
  listeningWindow = window;
  window.addEventListener("storage", event => {
    if (event.key !== GRANT_KEY && event.key !== ACCOUNT_KEY && event.key !== null) return;
    // A different tab connected, disconnected or rejected this grant.
    try { globalThis.sessionStorage?.removeItem(GRANT_KEY); globalThis.sessionStorage?.removeItem(ACCOUNT_KEY); } catch {}
    clearTimeout(expirationTimer);
    sessionRevision++;
    const previous=pendingAuth; pendingAuth=null;
    previous?.reject(new Error("Google connection changed in another tab. Try again."));
    driveSession=null;accountHint=null;hydrated=false;
    publishSession();
  });
}
export function getDriveSession() {
  bindSharedConnection();
  hydrateSession();
  return driveSession
    ? {
        ...driveSession,
        scopes: [...driveSession.scopes],
        account: driveSession.account ? { ...driveSession.account } : null,
        valid: sessionValid(driveSession),
      }
    : null;
}
function publishSession() {
  for (const listener of sessionListeners) listener(getDriveSession());
}
export function subscribeDriveSession(listener) {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}
/** Forget this tab's connection and its short-lived cached access grant. */
export function disconnectDriveSession() {
  hydrated = true;
  sessionRevision++;
  const previous = pendingAuth;
  pendingAuth = null;
  previous?.reject(new Error("Google connection changed. Connect again."));
  clearTimeout(expirationTimer);
  driveSession = null;
  accountHint = null;
  stored(GRANT_KEY, null);
  stored(ACCOUNT_KEY, null);
  publishSession();
}
export function invalidateDriveSession(token) {
  hydrateSession();
  if (!driveSession || (token && driveSession.token !== token)) return;
  sessionRevision++;
  const previous = pendingAuth;
  pendingAuth = null;
  previous?.reject(
    new Error("Google authorization expired. Reconnect to continue."),
  );
  driveSession = { ...driveSession, token: "", expiresAt: 0 };
  stored(GRANT_KEY, null);
  stored(ACCOUNT_KEY, null);
  accountHint = null;
  clearTimeout(expirationTimer);
  publishSession();
}

/** Drive's existing read scope provides this account label; no profile scope needed.
 * @param {string} token
 * @param {{fetchImpl?:typeof fetch,signal?:AbortSignal}} options
 */
export async function loadDriveAccount(
  token,
  { fetchImpl = fetch, signal } = {},
) {
  const response = await fetchImpl(
    "https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,permissionId)",
    { headers: { Authorization: `Bearer ${token}` }, signal },
  );
  if (response.status === 401) {
    invalidateDriveSession(token);
    throw new Error("Google authorization expired. Reconnect to continue.");
  }
  if (!response.ok) return null;
  const user = (await response.json()).user;
  if (!user || typeof user !== "object") return null;
  const clean = (value) =>
    typeof value === "string" ? value.slice(0, 250) : "";
  return {
    displayName: clean(user.displayName),
    emailAddress: clean(user.emailAddress),
    permissionId: clean(user.permissionId),
  };
}

/** A single folder-list page; query searches names within the selected parent.
 * @param {string} token
 * @param {string} parent
 * @param {{signal?:AbortSignal,query?:string,pageToken?:string,includeVideos?:boolean,fetchImpl?:typeof fetch}} options
 */
export async function listDriveFolders(
  token,
  parent = "root",
  { signal, query = "", pageToken = "", includeVideos = false, fetchImpl = fetch } = {},
) {
  if (typeof parent !== "string" || !/^[\w-]{1,200}$/.test(parent))
    throw new Error("Choose a valid Drive folder.");
  const escape = (value) => value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  let q = `'${parent}' in parents and trashed = false and ${includeVideos ? "(mimeType = 'application/vnd.google-apps.folder' or mimeType contains 'video/')" : "mimeType = 'application/vnd.google-apps.folder'"}`;
  if (query.trim())
    q += ` and name contains '${escape(query.trim().slice(0, 100))}'`;
  const params = new URLSearchParams({
    q,
    fields: "nextPageToken,files(id,name,mimeType,resourceKey)",
    pageSize: "100",
    orderBy: "name_natural",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  if (pageToken) params.set("pageToken", pageToken);
  signal?.throwIfAborted();
  const response = await fetchImpl(
    `https://www.googleapis.com/drive/v3/files?${params}`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
  );
  if (!response.ok) {
    if (response.status === 401) invalidateDriveSession(token);
    throw new Error(
      response.status === 401
        ? "Google authorization expired. Reconnect to continue."
        : "Could not browse this folder. Check its permissions and try again.",
    );
  }
  const page = await response.json();
  return {
    folders: (page.files || []).filter(
      (file) =>
        file.mimeType === "application/vnd.google-apps.folder" &&
        typeof file.id === "string" &&
        typeof file.name === "string",
    ),
    videos: includeVideos ? (page.files || []).filter(file => typeof file.id === "string" && /^[\w-]{1,200}$/.test(file.id) && typeof file.name === "string" && typeof file.mimeType === "string" && file.mimeType.startsWith("video/")) : [],
    pageToken: typeof page.nextPageToken === "string" ? page.nextPageToken : "",
  };
}

let gisPromise;
export function prepareDriveAuth() {
  if (!gisPromise)
    gisPromise = new Promise((resolve, reject) => {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisPromise = null;
        reject(
          new Error(
            "Google sign-in could not load. Check your connection or browser blocking settings.",
          ),
        );
      };
      document.head.append(script);
    });
  return gisPromise;
}
export function requestDriveToken(clientId, scope = DRIVE_READONLY_SCOPE) {
  if (!validClientId(clientId))
    return Promise.reject(
      new Error(
        "Add your Google web client ID in Settings → Google Drive first.",
      ),
    );
  const requested = splitScopes(scope);
  if (!requested.length)
    return Promise.reject(new Error("Choose a Google permission to connect."));
  hydrateSession();
  if (
    driveSession?.clientId === clientId &&
    sessionValid(driveSession) &&
    requested.every((item) => driveSession.scopes.includes(item))
  )
    return Promise.resolve(driveSession.token);
  if (pendingAuth) {
    if (pendingAuth.clientId === clientId) {
      if (requested.every((item) => pendingAuth.scopes.includes(item)))
        return pendingAuth.promise;
      return Promise.reject(
        new Error(
          "Finish the current Google connection, then connect again for the additional permission.",
        ),
      );
    }
    disconnectDriveSession();
  }
  if (
    (driveSession && driveSession.clientId !== clientId) ||
    (accountHint && accountHint.clientId !== clientId)
  )
    disconnectDriveSession();
  const revision = sessionRevision;
  const scopes = [
    ...new Set([
      ...requested,
      ...(driveSession?.clientId === clientId ? driveSession.scopes : []),
    ]),
  ];
  const loginHint =
    accountHint?.clientId === clientId
      ? accountHint.account?.emailAddress
      : driveSession?.account?.emailAddress;
  let resolveRequest, rejectRequest;
  const promise = new Promise((resolve, reject) => {
    resolveRequest = resolve;
    rejectRequest = reject;
  });
  const request = { clientId, scopes, promise, reject: rejectRequest };
  pendingAuth = request;
  const finish = (error, token) => {
    if (pendingAuth === request) pendingAuth = null;
    if (error) rejectRequest(error);
    else resolveRequest(token);
  };
  prepareDriveAuth()
    .then(() => {
      if (revision !== sessionRevision || pendingAuth !== request) return;
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: scopes.join(" "),
        include_granted_scopes: true,
        ...(loginHint ? { login_hint: loginHint } : {}),
        callback: async (response) => {
          if (revision !== sessionRevision || pendingAuth !== request) return;
          if (!response?.access_token) {
            finish(
              new Error(
                response?.error_description || "Google access was not granted.",
              ),
            );
            return;
          }
          const granted = splitScopes(response.scope);
          // Every coalesced caller relies on the full pending scope set, including
          // previously granted permissions requested again during an upgrade.
          if (!request.scopes.every((item) => granted.includes(item))) {
            finish(
              new Error(
                "Google did not grant the required permissions. Connect again and allow the requested access.",
              ),
            );
            return;
          }
          const expiresIn = Number(response.expires_in);
          if (
            !Number.isFinite(expiresIn) ||
            expiresIn <= 10 ||
            expiresIn > 86400
          ) {
            finish(
              new Error(
                "Google returned an invalid token lifetime. Connect again.",
              ),
            );
            return;
          }
          const issuedAt = Date.now();
          let account = null;
          if (
            granted.includes(DRIVE_READONLY_SCOPE) ||
            granted.includes("https://www.googleapis.com/auth/drive")
          ) {
            try {
              account = await loadDriveAccount(response.access_token, {
                signal: AbortSignal.timeout(10000),
              });
            } catch (error) {
              if (/expired/.test(error.message)) {
                finish(error);
                return;
              }
            }
          }
          if (revision !== sessionRevision || pendingAuth !== request) return;
          // Account chooser can change accounts: use only this response's identity and actual scopes.
          driveSession = {
            token: response.access_token,
            clientId,
            scopes: granted,
            scope: granted.join(" "),
            issuedAt,
            expiresAt: issuedAt + expiresIn * 1000,
            account,
          };
          if (!sessionValid(driveSession)) {
            driveSession = null;
            finish(
              new Error("Google authorization expired. Reconnect to continue."),
            );
            return;
          }
          accountHint = account ? { clientId, account } : null;
          stored(
            ACCOUNT_KEY,
            accountHint ? { version: 1, ...accountHint } : null,
          );
          stored(
            GRANT_KEY,
            sessionValid(driveSession) ? { version: 1, ...driveSession } : null,
          );
          stored(HISTORY_KEY, {clientId,connected:true});
          armExpiration();
          publishSession();
          finish(null, response.access_token);
        },
        error_callback: (response) =>
          finish(
            new Error(
              response.type === "popup_closed"
                ? "Google sign-in was cancelled."
                : "Allow the Google sign-in popup and try again.",
            ),
          ),
      });
      client.requestAccessToken({ prompt: "" });
    })
    .catch((error) => finish(error));
  return promise;
}
