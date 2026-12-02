// The up-next list. Only video IDs are stored, in this browser, outside the library.
const KEY = "linknest-queue-v1";
/** @param {Storage} storage @returns {string[]} */
export function loadQueue(storage) {
  try {
    const value = JSON.parse(storage.getItem(KEY) || "null");
    return Array.isArray(value) ? [...new Set(value.filter((id) => typeof id === "string" && id.length <= 128))].slice(0, 1000) : [];
  } catch {
    return [];
  }
}
export function saveQueue(storage, ids) {
  try {
    if (ids.length) storage.setItem(KEY, JSON.stringify(ids));
    else storage.removeItem(KEY);
  } catch { /* Private browsing: the queue lasts for this page only. */ }
}
export function moveInQueue(ids, id, offset) {
  const from = ids.indexOf(id), to = from + offset;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}
/** Insert directly after the playing video, or at the end. @param {"next"|"end"} position */
export function enqueue(ids, added, activeId, position = "end") {
  const incoming = added.filter((id) => id !== activeId);
  const rest = ids.filter((id) => !incoming.includes(id));
  const at = position === "end" ? rest.length : rest.indexOf(activeId) + 1;
  return [...rest.slice(0, at), ...incoming, ...rest.slice(at)];
}
