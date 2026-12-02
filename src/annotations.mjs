// Personal context on a saved video: notes, timestamped moments, tags and watch state.
export const LIMITS = { note: 5000, moment: 500, moments: 200, tag: 32, tags: 20, views: 30, trash: 500 };
export const TRASH_DAYS = 30;

/** One tidy tag: no leading #, collapsed whitespace, bounded length. */
export function normalizeTag(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f,]/g, " ").replace(/^[\s#]+/, "").replace(/\s+/g, " ").trim().slice(0, LIMITS.tag).trim();
}
/** Case-insensitive uniqueness; the first spelling wins. @param {unknown} values @returns {string[]} */
export function normalizeTags(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set(), tags = [];
  for (const value of values) {
    const tag = normalizeTag(value), key = tag.toLocaleLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length === LIMITS.tags) break;
  }
  return tags;
}
export const hasTag = (video, tag) => (video.tags || []).some((t) => t.toLocaleLowerCase() === tag.toLocaleLowerCase());

/** Every tag in use with its count, alphabetical. */
export function tagCounts(videos) {
  const map = new Map();
  for (const video of videos)
    for (const tag of video.tags || []) {
      const key = tag.toLocaleLowerCase(), entry = map.get(key);
      if (entry) entry.count++;
      else map.set(key, { tag, count: 1 });
    }
  return [...map.values()].sort((a, b) => a.tag.localeCompare(b.tag));
}
export function renameTag(state, from, to) {
  const next = normalizeTag(to), key = from.toLocaleLowerCase();
  return {
    ...state,
    videos: state.videos.map((v) =>
      hasTag(v, from) ? { ...v, tags: normalizeTags(v.tags.flatMap((t) => (t.toLocaleLowerCase() === key ? (next ? [next] : []) : [t]))) } : v),
  };
}
export function addTags(state, ids, tags) {
  const chosen = new Set(ids);
  return { ...state, videos: state.videos.map((v) => (chosen.has(v.id) ? { ...v, tags: normalizeTags([...(v.tags || []), ...tags]) } : v)) };
}

/** Moments are ordered by time, one per whole second. @param {unknown} values */
export function normalizeMoments(values) {
  if (!Array.isArray(values)) return [];
  const bySecond = new Map();
  for (const value of values) {
    const time = value?.time;
    if (typeof time !== "number" || !Number.isFinite(time) || time < 0 || time > 1e7) continue;
    const second = Math.floor(time);
    const text = typeof value.text === "string" ? value.text.slice(0, LIMITS.moment) : "";
    const existing = bySecond.get(second);
    if (!existing || (!existing.text && text)) bySecond.set(second, { time: second, text });
  }
  return [...bySecond.values()].sort((a, b) => a.time - b.time).slice(0, LIMITS.moments);
}

/** @returns {"unwatched"|"watching"|"watched"} */
export function watchStatus(video) {
  if (video.watched === true) return "watched";
  if (!(video.progress > 0)) return "unwatched";
  return video.duration > 0 && video.progress >= video.duration * 0.95 ? "watched" : "watching";
}
export const setWatched = (video, watched) => (watched ? { ...video, watched: true } : { ...video, watched: undefined, progress: 0, progressUpdatedAt: 0 });

/** Parse 90, 90s, 1m30s or 1:02:03. Returns whole seconds, or 0. */
export function parseTimestamp(value) {
  if (typeof value !== "string") return 0;
  const text = value.trim().toLowerCase();
  let seconds = 0;
  if (/^\d+(?:\.\d+)?s?$/.test(text)) seconds = parseFloat(text);
  else if (/^\d{1,3}(?::\d{1,2}){1,2}$/.test(text)) seconds = text.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  else {
    const match = text.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    if (match && match[0]) seconds = Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
  }
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 1e7 ? Math.floor(seconds) : 0;
}
/** The moment a pasted link points at. It never affects the video's identity. */
export function startTimeOf(input) {
  let url;
  try { url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input.trim()) ? input.trim() : "https://" + input.trim()); } catch { return 0; }
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (!["youtube.com", "youtu.be", "youtube-nocookie.com", "vimeo.com", "player.vimeo.com"].includes(host)) return 0;
  const hash = new URLSearchParams(url.hash.slice(1));
  return parseTimestamp(url.searchParams.get("t") || url.searchParams.get("start") || hash.get("t") || "");
}
/** Original link at a time, where the provider supports it. */
export function linkAt(url, time) {
  const second = Math.floor(time || 0);
  if (second <= 0) return url;
  try {
    const u = new URL(url);
    if (u.hostname === "www.youtube.com") u.searchParams.set("t", second + "s");
    else if (u.hostname === "vimeo.com") u.hash = `t=${second}s`;
    return u.href;
  } catch { return url; }
}

/** Move videos to the trash instead of losing their notes and covers. */
export function trashVideos(state, ids, now = Date.now()) {
  const chosen = new Set(ids);
  const removed = state.videos.filter((v) => chosen.has(v.id)).map((v) => ({ ...v, deletedAt: now }));
  if (!removed.length) return state;
  return { ...state, videos: state.videos.filter((v) => !chosen.has(v.id)), trash: [...removed, ...(state.trash || [])].slice(0, LIMITS.trash) };
}
export function restoreVideos(state, ids) {
  const chosen = new Set(ids), folders = new Set(state.folders.map((f) => f.id));
  const back = (state.trash || []).filter((v) => chosen.has(v.id)).map(({ deletedAt, ...v }) => ({ ...v, folderId: folders.has(v.folderId) ? v.folderId : null }));
  return { ...state, videos: [...state.videos, ...back], trash: (state.trash || []).filter((v) => !chosen.has(v.id)) };
}
export const expiredTrash = (trash, now = Date.now()) => (trash || []).filter((v) => now - v.deletedAt > TRASH_DAYS * 86400000);
export function purgeTrash(state, ids) {
  const chosen = new Set(ids);
  return { ...state, trash: (state.trash || []).filter((v) => !chosen.has(v.id)) };
}
