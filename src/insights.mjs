import { watchStatus } from "./annotations.mjs";
export function libraryInsights(library) {
  const seconds = (v) => (Number.isFinite(v.progress) ? Math.max(0, Math.min(v.progress, Number.isFinite(v.duration) && v.duration > 0 ? v.duration : v.progress)) : 0);
  const continuing = library.videos
    .filter((v) => watchStatus({ ...v, progress: seconds(v) }) === "watching")
    .sort((a, b) => (b.progressUpdatedAt || 0) - (a.progressUpdatedAt || 0) || seconds(b) - seconds(a))
    .slice(0, 4);
  return { videos: library.videos.length, folders: library.folders.length, started: library.videos.filter((v) => seconds(v) > 0).length, progressSeconds: library.videos.reduce((sum, v) => sum + seconds(v), 0), continuing };
}
