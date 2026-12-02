import { brand } from "./brand.mjs";
import { LIMITS, normalizeMoments, normalizeTag, normalizeTags, startTimeOf } from "./annotations.mjs";
import {normalizeHex} from './accent-color.mjs';
import {normalizeLayout} from './layout.mjs';
import { validateShortcutMap } from "./shortcuts.mjs";
import { classifyProvider, safeProviderThumbnail } from "./providers.mjs";
import { ACCENTS, FOLDER_ICONS, FOLDER_EMOJIS } from "./customization.mjs";
export const PRESETS = [
  "ember",
  "forest",
  "coast",
  "midnight",
  "slate",
  "lilac",
];
export function uid() {
  return crypto.randomUUID();
}
export function emptyLibrary() {
  return {
    version: 1,
    folders: [],
    videos: [],
    profile: { name: "Your space", avatar: null },
    settings: { theme: "dark", clientId: "", reducedMotion: false, driveAutoSave: false, driveSyncCheckpoint: null },
    updatedAt: Date.now(),
  };
}
const parsed = new Map();
/** Links are re-read on every save and search, so recent results are kept. Treat the result as read-only. */
export function parseSource(input) {
  const known = parsed.get(input);
  if (known) return known;
  const result = readSource(input);
  if (parsed.size >= 25000) parsed.clear();
  parsed.set(input, result);
  return result;
}
function readSource(input) {
  if (typeof input !== "string" || !input.trim() || input.length > 8192)
    throw new Error("Enter a valid video link.");
  let raw = input.trim();
  if (!/^[a-z][a-z\d+.-]*:/i.test(raw)) raw = "https://" + raw;
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("This link is not a valid URL.");
  }
  if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
    throw new Error("Use an HTTP or HTTPS link without embedded credentials.");
  u.hash = "";
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (
    [
      "youtube.com",
      "m.youtube.com",
      "youtube-nocookie.com",
      "youtu.be",
    ].includes(host)
  ) {
    const id =
      host === "youtu.be"
        ? u.pathname.split("/")[1]
        : u.searchParams.get("v") ||
          u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
    if (!id || !/^[-\w]{11}$/.test(id))
      throw new Error("Use a link to an individual YouTube video.");
    return {
      kind: "youtube",
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      identity: `youtube:${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      titleHint: "YouTube video",
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  }
  const provider = classifyProvider(u);
  if (provider) return provider;
  if (host === "drive.google.com") {
    const folder = u.pathname.match(/\/folders\/([-\w]+)/)?.[1];
    const id =
      folder ||
      u.pathname.match(/\/file\/d\/([-\w]+)/)?.[1] ||
      u.searchParams.get("id");
    if (!id || !/^[-\w]{8,200}$/.test(id))
      throw new Error("Use a Google Drive file or folder link.");
    const key = u.searchParams.get("resourcekey");
    const suffix = key ? "?resourcekey=" + encodeURIComponent(key) : "";
    return {
      kind: folder ? "drive-folder" : "drive",
      id,
      url: folder
        ? `https://drive.google.com/drive/folders/${id}${suffix}`
        : `https://drive.google.com/file/d/${id}/view${suffix}`,
      identity: `drive:${id}`,
      embedUrl: `https://drive.google.com/file/d/${id}/preview${suffix}`,
      titleHint: folder ? "Drive folder" : "Drive video",
      thumbnail: null,
    };
  }
  const kind = /\.m3u8$/i.test(u.pathname)
    ? "hls"
    : /\.(mp4|webm|ogv|ogg|mov|m4v)$/i.test(u.pathname)
      ? "direct"
      : "website";
  let titleHint;
  try {
    titleHint = decodeURIComponent(
      u.pathname.split("/").filter(Boolean).at(-1) || host,
    )
      .replace(/\.[a-z\d]{2,5}$/i, "")
      .replace(/[_-]+/g, " ");
  } catch {
    titleHint = host;
  }
  return {
    kind,
    url: u.href,
    identity: u.href,
    embedUrl: null,
    titleHint: titleHint.slice(0, 160),
    thumbnail: null,
  };
}
export function presetFor(value) {
  return PRESETS[
    Array.from(value).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) %
      PRESETS.length
  ];
}
/** @param {any} state @param {string[]} inputs @param {string|null} folderId */
export function addLinks(state, inputs, folderId = null) {
  if (folderId && !state.folders.some((f) => f.id === folderId))
    throw new Error("Destination folder no longer exists.");
  const known = new Set(state.videos.map((v) => parseSource(v.url).identity));
  const videos = [...state.videos];
  let trash = state.trash || [];
  let added = 0,
    restored = 0,
    moments = 0,
    duplicates = 0;
  const invalid = [];
  for (const raw of inputs) {
    if (!raw.trim()) continue;
    try {
      const s = parseSource(raw);
      if (s.kind === "drive-folder")
        throw new Error("Use Import Drive folder for folder links.");
      const startAt = startTimeOf(raw);
      if (known.has(s.identity)) {
        // A saved video pasted at a new time is a moment worth keeping, not a second copy.
        const index = startAt ? videos.findIndex((v) => parseSource(v.url).identity === s.identity) : -1;
        const current = videos[index];
        if (current && current.startAt !== startAt && !(current.moments || []).some((m) => m.time === startAt)) {
          videos[index] = { ...current, moments: normalizeMoments([...(current.moments || []), { time: startAt, text: "" }]) };
          moments++;
        } else duplicates++;
        continue;
      }
      if (videos.length >= 10000)
        throw new Error("Library limit: 10,000 saved links.");
      known.add(s.identity);
      const trashed = trash.find((v) => parseSource(v.url).identity === s.identity);
      if (trashed) {
        // Saving something from the trash again brings its notes and cover back with it.
        const { deletedAt, ...video } = trashed;
        trash = trash.filter((v) => v !== trashed);
        videos.push({ ...video, folderId, createdAt: Date.now(), ...(startAt ? { startAt } : {}) });
        added++;
        restored++;
        continue;
      }
      videos.push({
        id: uid(),
        url: s.url,
        title: s.titleHint,
        folderId,
        createdAt: Date.now(),
        favorite: false,
        cover: presetFor(s.identity),
        coverData: null,
        progress: 0,
        duration: 0,
        customTitle: false,
        driveId: s.kind === "drive" ? s.id : null,
        ...(startAt ? { startAt } : {}),
      });
      added++;
    } catch (e) {
      invalid.push({ url: raw, error: e.message });
    }
  }
  return {
    state: { ...state, videos, ...(state.trash ? { trash } : {}), updatedAt: Date.now() },
    added,
    restored,
    moments,
    duplicates,
    invalid,
  };
}
export function descendants(state, id) {
  const ids = new Set([id]);
  let change = true;
  while (change) {
    change = false;
    for (const f of state.folders)
      if (ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id);
        change = true;
      }
  }
  return ids;
}
export function moveFolder(state, id, parentId) {
  if (!state.folders.some((f) => f.id === id))
    throw new Error("Folder not found.");
  if (
    parentId &&
    (!state.folders.some((f) => f.id === parentId) ||
      descendants(state, id).has(parentId))
  )
    throw new Error("A folder cannot be moved into itself or its subfolders.");
  return {
    ...state,
    folders: state.folders.map((f) => (f.id === id ? { ...f, parentId } : f)),
  };
}
export function removeFolder(state, id) {
  const ids = descendants(state, id);
  const parent = state.folders.find((f) => f.id === id)?.parentId || null;
  return {
    ...state,
    folders: state.folders.filter((f) => !ids.has(f.id)),
    videos: state.videos.map((v) =>
      ids.has(v.folderId) ? { ...v, folderId: parent } : v,
    ),
  };
}
const safeText = (v, max, fallback = "") =>
  typeof v === "string" ? v.slice(0, max) : fallback;
const safeNumber = (v, max = 1e12) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0;
export function safeImage(v) {
  if (v == null) return null;
  if (
    typeof v !== "string" ||
    v.length > 3 * 1024 * 1024 ||
    !/^data:image\/(jpeg|png|webp);base64,[A-Za-z\d+/=]+$/.test(v)
  )
    throw new Error("A saved image is invalid or too large.");
  return v;
}
const optional = (key, value) => (value.length ? { [key]: value } : {});
export function validateLibrary(input) {
  if (
    !input ||
    input.version !== 1 ||
    !Array.isArray(input.videos) ||
    !Array.isArray(input.folders) ||
    input.videos.length > 10000 ||
    input.folders.length > 1000
  )
    throw new Error(`This is not a supported ${brand.name} backup.`);
  if (new TextEncoder().encode(JSON.stringify(input)).length > 28 * 1024 * 1024)
    throw new Error(
      "Library size limit is 28 MB. Remove some custom images or keep a smaller library.",
    );
  const ids = new Set();
  const id = (v) => {
    if (typeof v !== "string" || !v.length || v.length > 128 || ids.has(v))
      throw new Error("Backup contains invalid or duplicate IDs.");
    ids.add(v);
    return v;
  };
  const folders = input.folders.map((f) => ({
    id: id(f.id),
    name: safeText(f.name, 120, "Untitled folder"),
    description: safeText(f.description, 2000),
    playlistId: typeof f.playlistId === "string" && /^[A-Za-z0-9_-]{10,160}$/.test(f.playlistId) ? f.playlistId : undefined,
    pinned: f.parentId == null && f.pinned === true,
    parentId: f.parentId == null ? null : safeText(f.parentId, 128),
    createdAt: safeNumber(f.createdAt, 9e15),
    driveAccount: safeText(f.driveAccount, 200),
    driveId: f.driveId ? safeText(f.driveId, 200) : null,
    iconType: ["line", "emoji", "image"].includes(f.iconType)
      ? f.iconType
      : "line",
    icon: (f.iconType === "emoji" ? FOLDER_EMOJIS : FOLDER_ICONS).includes(
      f.icon,
    )
      ? f.icon
      : "folder",
    iconData: safeImage(f.iconData),
  }));
  const folderIds = new Set(folders.map((f) => f.id));
  const parents = new Map(folders.map((f) => [f.id, f.parentId]));
  for (const folder of folders) {
    const seen = new Set([folder.id]);
    let parent = folder.parentId;
    while (parent) {
      if (!folderIds.has(parent) || seen.has(parent))
        throw new Error("Backup has a missing folder or a folder cycle.");
      seen.add(parent);
      parent = parents.get(parent);
    }
  }
  const cleanVideo = (v, trashed = false) => {
    const source = parseSource(v.url);
    if (
      source.kind === "drive-folder" ||
      (!trashed && v.folderId && !folderIds.has(v.folderId))
    )
      throw new Error("Backup has an invalid video or missing folder.");
    return {
      id: id(v.id),
      url: source.url,
      title: safeText(v.title, 160, source.titleHint),
      creator: safeText(v.creator, 120),
      providerThumbnail: safeProviderThumbnail(v.providerThumbnail),
      folderId: folderIds.has(v.folderId) ? v.folderId : null,
      createdAt: safeNumber(v.createdAt, 9e15),
      favorite: v.favorite === true,
      cover: PRESETS.includes(v.cover) ? v.cover : presetFor(source.identity),
      coverData: safeImage(v.coverData),
      useProviderThumbnail: v.useProviderThumbnail !== false,
      progress: safeNumber(v.progress),
      progressUpdatedAt: Number.isFinite(v.progressUpdatedAt) && v.progressUpdatedAt > 0 && v.progressUpdatedAt <= Date.now() ? Math.floor(v.progressUpdatedAt) : 0,
      duration: safeNumber(v.duration),
      customTitle: v.customTitle === true,
      driveId: source.kind === "drive" ? source.id : null,
      // Optional fields stay absent when unused, so older backups keep their content hash.
      ...(safeNumber(v.startAt, 1e7) ? { startAt: Math.floor(safeNumber(v.startAt, 1e7)) } : {}),
      ...(v.watched === true ? { watched: true } : {}),
      ...optional("note", safeText(v.note, LIMITS.note)),
      ...optional("tags", normalizeTags(v.tags)),
      ...optional("moments", normalizeMoments(v.moments)),
    };
  };
  const videos = input.videos.map((v) => cleanVideo(v));
  const trash = (Array.isArray(input.trash) ? input.trash.slice(0, LIMITS.trash) : []).map((v) => ({ ...cleanVideo(v, true), deletedAt: safeNumber(v.deletedAt, 9e15) || Date.now() }));
  const views = (Array.isArray(input.views) ? input.views.slice(0, LIMITS.views) : [])
    .map((v) => ({
      id: id(v?.id),
      name: safeText(v.name, 60).trim() || "Saved view",
      source: safeText(v.source, 20, "all") || "all",
      status: ["unwatched", "watching", "watched"].includes(v.status) ? v.status : "all",
      tag: normalizeTag(v.tag),
      query: safeText(v.query, 200),
    }));
  const theme = ["dark", "light", "system"].includes(input.settings?.theme)
    ? input.settings.theme
    : "dark";
  return {
    version: 1,
    folders,
    videos,
    ...optional("trash", trash),
    ...optional("views", views),
    profile: {
      name: safeText(input.profile?.name, 50, "Your space"),
      avatar: safeImage(input.profile?.avatar),
    },
    settings: {
      theme,
      showWatchingSpace: input.settings?.showWatchingSpace !== false,
      closedFolderIds: Array.isArray(input.settings?.closedFolderIds) ? [...new Set(input.settings.closedFolderIds.filter(id=>folderIds.has(id)))] : null,
      accent: (ACCENTS.includes(input.settings?.accent) || input.settings?.accent === "custom")
        ? input.settings.accent
        : "amber",
      density: /** @type {"compact"|undefined} */ (input.settings?.density === "compact" ? "compact" : undefined),
      textSize: /** @type {"large"|undefined} */ (input.settings?.textSize === "large" ? "large" : undefined),
      showDailyFact: input.settings?.showDailyFact === false ? false : undefined,
      customAccent: normalizeHex(input.settings?.customAccent) || undefined,
      sidebarCollapsed: input.settings?.sidebarCollapsed === true,
      clientId: safeText(input.settings?.clientId, 250),
      lastBackupAt: safeNumber(input.settings?.lastBackupAt, 9e15),
      lastExportAt: safeNumber(input.settings?.lastExportAt, 9e15) || undefined,
      autoplay: input.settings?.autoplay === false ? false : undefined,
      driveAutoSave: input.settings?.driveAutoSave === true,
      driveSyncCheckpoint:
        typeof input.settings?.driveSyncCheckpoint?.account === "string" &&
        input.settings.driveSyncCheckpoint.account.length > 0 &&
        input.settings.driveSyncCheckpoint.account.length <= 600 &&
        /^[a-f0-9]{64}$/.test(input.settings?.driveSyncCheckpoint?.hash || "")
          ? { account: input.settings.driveSyncCheckpoint.account, hash: input.settings.driveSyncCheckpoint.hash }
          : null,
      reducedMotion: input.settings?.reducedMotion === true,
      shortcuts: validateShortcutMap(input.settings?.shortcuts),
      viewLayouts:{videos:normalizeLayout(input.settings?.viewLayouts?.videos),folders:normalizeLayout(input.settings?.viewLayouts?.folders)},
    },
    updatedAt: Date.now(),
  };
}
/** @param {any} state @param {any} batch @param {string|null} destination */
export function mergeDriveImport(state, batch, destination = null) {
  let next = {
    ...state,
    folders: state.folders.map((f) => ({ ...f })),
    videos: state.videos.map((v) => ({ ...v })),
  };
  const map = new Map(
    next.folders.filter((f) => f.driveId).map((f) => [f.driveId, f.id]),
  );
  for (const f of batch.folders)
    if (!map.has(f.id)) {
      const id = uid();
      map.set(f.id, id);
      next.folders.push({
        id,
        name: f.name.slice(0, 120),
        parentId: null,
        driveId: f.id,
        createdAt: Date.now(),
        driveAccount: safeText(batch.account, 200),
      });
    }
  for (const f of batch.folders) {
    const existing = next.folders.find((x) => x.id === map.get(f.id));
    if (batch.account) existing.driveAccount = safeText(batch.account, 200);
    if (!state.folders.some((x) => x.id === existing.id))
      existing.parentId =
        f.id === batch.rootId
          ? destination
          : map.get(f.parentId) || destination;
  }
  const known = new Set(next.videos.map((v) => parseSource(v.url).identity));
  for (const file of batch.videos) {
    const source = `https://drive.google.com/file/d/${file.id}/view${file.resourceKey ? "?resourcekey=" + encodeURIComponent(file.resourceKey) : ""}`;
    const existing = next.videos.find(
      (v) => parseSource(v.url).identity === `drive:` + file.id,
    );
    if (existing) {
      existing.url = parseSource(source).url;
      if (!existing.customTitle) existing.title = file.name.slice(0, 160);
      continue;
    }
    const result = addLinks(
      next,
      [source],
      map.get(file.parentId) || destination,
    );
    if (result.added !== 1)
      throw new Error(
        result.invalid[0]?.error || "Could not import this Drive video.",
      );
    next = result.state;
    const added = next.videos.at(-1);
    added.title = file.name.slice(0, 160);
    added.driveId = file.id;
    known.add(`drive:${file.id}`);
  }
  return validateLibrary(next);
}
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.floor(seconds);
  return (
    (s >= 3600 ? Math.floor(s / 3600) + ":" : "") +
    String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, "0") +
    ":" +
    String(s % 60).padStart(2, "0")
  );
}
