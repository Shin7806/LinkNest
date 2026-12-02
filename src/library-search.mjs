import { parseSource } from "./model.mjs";
import { hasTag, watchStatus } from "./annotations.mjs";

export const SOURCE_LABELS = {
  youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", vimeo: "Vimeo", dailymotion: "Dailymotion", x: "X",
  facebook: "Facebook", drive: "Google Drive", direct: "Direct link", hls: "Stream", website: "Web link",
};
const kindOf = (video) => { try { return parseSource(video.url).kind; } catch { return "website"; } };
const words = (query) => query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
const matches = (terms, values) => {
  const text = values.filter(Boolean).join("\n").toLocaleLowerCase();
  return terms.every((term) => (term.length > 1 && term[0] === "#" ? text.includes(term) || text.includes(term.slice(1)) : text.includes(term)));
};
/** The one definition of "this video matches", used by the palette, the library and saved views. */
export function videoMatches(video, query) {
  const terms = words(query);
  return !terms.length || matches(terms, [video.title, video.creator, video.url, video.note, SOURCE_LABELS[kindOf(video)], ...(video.tags || []).map((t) => "#" + t), ...(video.moments || []).map((m) => m.text)]);
}
export function folderMatches(folder, query) {
  const terms = words(query);
  return !terms.length || matches(terms, [folder.name, folder.description]);
}
/** The first moment whose text explains the match, so search can jump straight to it. */
export function matchingMoment(video, query) {
  const terms = words(query);
  return terms.length ? (video.moments || []).find((m) => m.text && matches(terms, [m.text])) || null : null;
}
/** Local metadata only. Empty queries show three recent items per category. */
export function searchLibrary(library, query = "") {
  const blank = !words(query).length;
  const recent = (items) => (blank ? [...items].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3) : items);
  return { folders: recent(library.folders.filter((f) => folderMatches(f, query))), videos: recent(library.videos.filter((v) => videoMatches(v, query))) };
}

export const EMPTY_FILTER = Object.freeze({ source: "all", status: "all", tag: "", query: "" });
export const isFiltering = (f) => f.source !== "all" || f.status !== "all" || !!f.tag || !!f.query.trim();
export function filterVideos(videos, filter) {
  return videos.filter((v) => {
    if (filter.tag && !hasTag(v, filter.tag)) return false;
    if (filter.status !== "all" && watchStatus(v) !== filter.status) return false;
    if (filter.source !== "all") {
      const kind = kindOf(v);
      if (kind !== filter.source && !(filter.source === "direct" && kind === "hls")) return false;
    }
    return videoMatches(v, filter.query);
  });
}
export function sortVideos(videos, sort) {
  const ratio = (v) => v.progress / Math.max(1, v.duration);
  const by = {
    title: (a, b) => a.title.localeCompare(b.title),
    oldest: (a, b) => a.createdAt - b.createdAt,
    progress: (a, b) => ratio(b) - ratio(a),
    played: (a, b) => (b.progressUpdatedAt || 0) - (a.progressUpdatedAt || 0),
  }[sort] || ((a, b) => b.createdAt - a.createdAt);
  return [...videos].sort(by);
}
