import { brand } from "./brand.mjs";
import { validateLibrary, emptyLibrary } from "./model.mjs";
const STORE = "library", CURRENT = "current", RECOVERY = "recovery";

const DATABASE = "linknest-library-v1", EARLIER = "framekeep-library-v1";
/** The app was first called Framekeep. Bring a library saved under that name along once, and leave the original in place. */
export async function openLibraryDB(name = DATABASE) {
  const db = await connect(name);
  if (name !== DATABASE || (await read(db, CURRENT)) || !(await indexedDB.databases?.())?.some((item) => item.name === EARLIER)) return db;
  const old = await connect(EARLIER);
  try {
    const saved = await read(old, CURRENT);
    if (saved) await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(saved, CURRENT);
      tx.oncomplete = () => resolve(undefined);
      tx.onerror = tx.onabort = () => reject(saveError(tx));
    });
  } finally {
    old.close();
  }
  return db;
}
function connect(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error || new Error("Browser storage is unavailable."));
    request.onblocked = () => reject(new Error(`Close other ${brand.name} tabs and reload to update local storage.`));
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}
const read = (db, key) =>
  new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
const saveError = (tx, fallback = "Could not save. Browser storage may be full.") => tx.error || new Error(fallback);
const INTERRUPTED = "Save was interrupted. Your previous library is unchanged.";

/** Rejects when saved data cannot be validated. The stored record is never changed by reading. */
export async function readLibrary(db) {
  const saved = await read(db, CURRENT);
  return saved ? validateLibrary(saved) : null;
}
/** The unvalidated record, for exporting data that no longer opens. */
export const readRawLibrary = (db) => read(db, CURRENT);

/** The library as it was before the last replacement. @returns {Promise<{savedAt:number,reason:string,library:any}|null>} */
export async function readRecovery(db) {
  const saved = await read(db, RECOVERY);
  if (!saved?.library) return null;
  try {
    return { savedAt: saved.savedAt || 0, reason: saved.reason || "", library: validateLibrary(saved.library) };
  } catch {
    return null;
  }
}
export async function writeLibrary(db, value) {
  const safe = validateLibrary(value);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(safe, CURRENT);
    tx.oncomplete = () => resolve(safe);
    tx.onerror = () => reject(saveError(tx));
    tx.onabort = () => reject(saveError(tx, INTERRUPTED));
  });
}
/** Set an unreadable record aside and begin again. The damaged copy stays in storage. */
export function setAsideLibrary(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite"), store = tx.objectStore(STORE), request = store.get(CURRENT);
    request.onsuccess = () => {
      if (request.result) store.put(request.result, "damaged-" + Date.now());
      store.put(validateLibrary(emptyLibrary()), CURRENT);
    };
    tx.oncomplete = () => resolve(undefined);
    tx.onerror = tx.onabort = () => reject(saveError(tx, INTERRUPTED));
  });
}
/**
 * Apply a change to the latest saved record in one transaction, so edits from other tabs are kept.
 * With `recovery`, the replaced library is stored in that same transaction.
 * @param {any} db @param {(state:any)=>any} change @param {{recovery?:string}} [options]
 */
export function updateLibrary(db, change, { recovery } = {}) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite"), store = tx.objectStore(STORE), request = store.get(CURRENT);
    let safe, failure;
    request.onsuccess = () => {
      try {
        const previous = request.result ? validateLibrary(request.result) : emptyLibrary();
        safe = validateLibrary(change(previous));
        if (recovery && (previous.videos.length || previous.folders.length))
          store.put({ savedAt: Date.now(), reason: recovery, library: previous }, RECOVERY);
        store.put(safe, CURRENT);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(safe);
    tx.onerror = () => reject(failure || saveError(tx));
    tx.onabort = () => reject(failure || saveError(tx, INTERRUPTED));
  });
}

/**
 * Tell other tabs that the library changed. They re-read storage when next visible; no library data is broadcast.
 * @param {() => void} onChange
 */
export function libraryChannel(onChange, name = "linknest-library") {
  if (typeof BroadcastChannel === "undefined") return { announce() {}, close() {} };
  const channel = new BroadcastChannel(name);
  const page = typeof document === "undefined" ? null : document;
  let stale = false, timer;
  const visible = () => page?.visibilityState !== "hidden";
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { stale = false; onChange(); }, 120);
  };
  const shown = () => { if (stale && visible()) refresh(); };
  channel.onmessage = () => { stale = true; if (visible()) refresh(); };
  page?.addEventListener("visibilitychange", shown);
  return {
    announce: () => channel.postMessage("changed"),
    close: () => { clearTimeout(timer); channel.close(); page?.removeEventListener("visibilitychange", shown); },
  };
}
