import { addLinks, emptyLibrary } from "./model.mjs";
import type { Library, Video } from "./types";

// Openly licensed films published by Blender. Kept in memory only.
const trailer = "https://download.blender.org/durian/trailer/sintel_trailer-720p.mp4";
const films: [link: string, details: Partial<Video>][] = [
  [trailer, { title: "Sintel trailer", creator: "Blender Foundation", duration: 52, progress: 32, tags: ["color", "animation"], note: "Reference for warm light. The first half is cold on purpose.", moments: [{ time: 6, text: "Snow and low contrast" }, { time: 24, text: "Dusk over the rooftops" }, { time: 41, text: "Desert, almost one color" }], favorite: true, providerThumbnail: "https://i.ytimg.com/vi/eRsGyueVLvQ/hqdefault.jpg" }],
  ["WhWc3b3KhnY", { title: "Spring", creator: "Blender Studio", duration: 464, progress: 171, tags: ["animation", "story"], moments: [{ time: 62, text: "Fog and depth" }] }],
  ["_cMxraX_5RE", { title: "Sprite Fright", creator: "Blender Studio", duration: 630, tags: ["animation", "character"] }],
  ["R6MlUcmOul8", { title: "Tears of Steel", creator: "Blender", duration: 734, progress: 734, tags: ["vfx"], note: "Live action with CG." }],
  ["UXqq0ZvbOnk", { title: "Charge", creator: "Blender Studio", duration: 263, tags: ["lighting", "character"] }],
  ["Y-rmzh0PI3c", { title: "Cosmos Laundromat", creator: "Blender", duration: 731, tags: ["story"] }],
  ["TLkA0RELQ1g", { title: "Elephants Dream", creator: "Blender", duration: 654, tags: ["story", "animation"] }],
];
export function demoLibrary(): Library {
  const base = { ...emptyLibrary(), profile: { name: "Alex", avatar: null }, settings: { ...emptyLibrary().settings, showDailyFact: false }, folders: [
    { id: "demo-light", name: "Lighting references", parentId: null, icon: "lightbulb", iconType: "line", createdAt: 2 },
    { id: "demo-story", name: "Storytelling", parentId: null, icon: "clapperboard", iconType: "line", createdAt: 1 },
  ] };
  const { state } = addLinks(base, films.map(([link]) => (link.includes("/") ? link : "https://www.youtube.com/watch?v=" + link)));
  const now = Date.now();
  return { ...state, videos: state.videos.map((v: Video, i: number) => ({ ...v, providerThumbnail: v.url.includes("youtube") ? `https://i.ytimg.com/vi/${v.url.slice(-11)}/maxresdefault.jpg` : null, ...films[i][1], customTitle: true, createdAt: now - i * 86400000, progressUpdatedAt: films[i][1].progress ? now - i * 3600000 : 0, folderId: i % 3 === 0 ? "demo-light" : i % 3 === 1 ? "demo-story" : null })) } as Library;
}
