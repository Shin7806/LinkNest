// Moving a library in and out: merge restores, browser bookmarks, CSV and plain link lists.
import { brand } from "./brand.mjs";
import { addLinks, parseSource, uid, validateLibrary } from "./model.mjs";
import { normalizeMoments, normalizeTags } from "./annotations.mjs";

const codePoint = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const decode = (text) =>
  text
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n) => codePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => codePoint(parseInt(n, 16)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
    .trim();
const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Netscape bookmark file, as exported by browsers and most bookmark managers. */
function parseHTML(text) {
  const items = [], path = [];
  let pending = null, last = null;
  const token = /<h3[^>]*>([\s\S]*?)<\/h3>|<dl[^>]*>|<\/dl>|<a\s([^>]*)>([\s\S]*?)<\/a>|<dd>([^<]*)/gi;
  for (const match of text.matchAll(token)) {
    const tag = match[0].slice(0, 4).toLowerCase();
    if (tag.startsWith("<h3")) pending = decode(match[1]);
    else if (tag.startsWith("<dl")) { path.push(pending); pending = null; }
    else if (tag === "</dl") path.pop();
    else if (tag.startsWith("<dd")) { if (last) last.note = decode(match[4]); }
    else {
      const attr = (name) => decode(match[2].match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1] || "");
      last = { url: attr("href"), title: decode(match[3]), folders: path.filter(Boolean), tags: attr("tags").split(","), note: "", favorite: false };
      items.push(last);
    }
  }
  return items;
}
export function parseCSVRows(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
function parseCSV(text) {
  const [header = [], ...rows] = parseCSVRows(text.replace(/^﻿/, ""));
  const names = header.map((h) => h.trim().toLowerCase());
  const column = (...options) => names.findIndex((n) => options.includes(n));
  const at = {
    url: column("url", "link", "href", "video url"),
    title: column("title", "name"),
    folder: column("folder", "collection", "category"),
    tags: column("tags", "labels"),
    note: column("note", "notes", "description", "excerpt"),
    favorite: column("favorite", "favourite", "starred"),
  };
  if (at.url < 0) throw new Error("This CSV needs a column named URL or Link.");
  const cell = (row, index) => (index < 0 ? "" : (row[index] || "").trim());
  return rows.map((row) => ({
    url: cell(row, at.url),
    title: cell(row, at.title),
    folders: cell(row, at.folder).split("/").map((p) => p.trim()).filter(Boolean),
    tags: cell(row, at.tags).split(/[,;]/),
    note: cell(row, at.note),
    favorite: /^(true|yes|1)$/i.test(cell(row, at.favorite)),
  }));
}
const parseText = (text) =>
  [...text.matchAll(/https?:\/\/[^\s<>"']+/gi)].map((m) => ({ url: m[0].replace(/[),.;]+$/, ""), title: "", folders: [], tags: [], note: "", favorite: false }));

/** @param {string} text @param {string} [name] @returns {{url:string,title:string,folders:string[],tags:string[],note:string,favorite:boolean}[]} */
export function parseBookmarks(text, name = "") {
  const items = /<!doctype netscape-bookmark|<dt>\s*<a\s/i.test(text.slice(0, 200000)) ? parseHTML(text) : /\.csv$/i.test(name) ? parseCSV(text) : parseText(text);
  if (!items.length) throw new Error("No links were found in this file.");
  return items;
}
export const isVideoLink = (item) => {
  try { return !["website", "drive-folder"].includes(parseSource(item.url).kind); } catch { return false; }
};

/**
 * Add parsed links, recreating their folders inside `parentId`. Videos already saved stay where they are.
 * @param {any} state @param {any[]} items @param {string|null} parentId
 */
export function importBookmarks(state, items, parentId = null) {
  let next = { ...state, folders: [...state.folders] };
  const folderFor = (path) => {
    let parent = parentId;
    for (const raw of path) {
      const name = raw.slice(0, 120);
      let folder = next.folders.find((f) => f.parentId === parent && f.name.toLocaleLowerCase() === name.toLocaleLowerCase());
      if (!folder) {
        if (next.folders.length >= 1000) return parent;
        folder = { id: uid(), name, parentId: parent, createdAt: Date.now(), icon: "folder", iconType: "line" };
        next = { ...next, folders: [...next.folders, folder] };
      }
      parent = folder.id;
    }
    return parent;
  };
  const groups = new Map();
  for (const item of items) {
    const key = JSON.stringify(item.folders);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const known = new Set(next.videos.map((v) => parseSource(v.url).identity));
  let added = 0, duplicates = 0, invalid = 0;
  for (const group of groups.values()) {
    const fresh = group.filter((item) => {
      try {
        const { identity } = parseSource(item.url);
        if (known.has(identity)) { duplicates++; return false; }
        known.add(identity);
        return true;
      } catch { invalid++; return false; }
    });
    if (!fresh.length) continue;
    const before = new Set(next.videos.map((v) => v.id));
    const folderId = folderFor(group[0].folders);
    const result = addLinks(next, fresh.map((i) => i.url), folderId);
    added += result.added;
    invalid += result.invalid.length;
    const details = new Map(fresh.map((i) => [parseSource(i.url).identity, i]));
    next = {
      ...result.state,
      videos: result.state.videos.map((v) => {
        const item = !before.has(v.id) && details.get(parseSource(v.url).identity);
        if (!item) return v;
        const title = item.title.trim().slice(0, 160);
        return { ...v, title: title || v.title, customTitle: !!title, favorite: v.favorite || item.favorite, tags: normalizeTags([...(v.tags || []), ...item.tags]), note: v.note || item.note || undefined };
      }),
    };
  }
  return { state: next, added, duplicates, invalid };
}

/**
 * Combine a backup with this library. Nothing here is removed or overwritten: matching videos gain missing
 * notes, tags and moments; profile and settings stay as they are on this device.
 */
export function mergeLibraries(local, incoming) {
  const folders = [...local.folders], map = new Map(), remaining = [...incoming.folders];
  while (remaining.length) {
    const index = remaining.findIndex((f) => !f.parentId || map.has(f.parentId));
    if (index < 0) break;
    const [folder] = remaining.splice(index, 1);
    const parentId = folder.parentId ? map.get(folder.parentId) : null;
    const match = folders.find((f) => f.id === folder.id) || folders.find((f) => f.parentId === parentId && f.name.toLocaleLowerCase() === folder.name.toLocaleLowerCase());
    if (match) { map.set(folder.id, match.id); continue; }
    folders.push({ ...folder, parentId });
    map.set(folder.id, folder.id);
  }
  const videos = [...local.videos];
  const index = new Map(videos.map((v, i) => [parseSource(v.url).identity, i]));
  const ids = new Set([...videos, ...folders, ...(local.trash || []), ...(local.views || [])].map((item) => item.id));
  const essence = (v) => JSON.stringify([v.favorite, v.note || "", v.tags || [], v.moments || [], !!v.watched, v.startAt || 0, v.progress]);
  let added = 0, updated = 0;
  for (const video of incoming.videos) {
    const identity = parseSource(video.url).identity, at = index.get(identity);
    if (at === undefined) {
      const id = ids.has(video.id) ? uid() : video.id;
      ids.add(id);
      index.set(identity, videos.length);
      videos.push({ ...video, id, folderId: map.get(video.folderId) || null });
      added++;
      continue;
    }
    const current = videos[at];
    const newer = (video.progressUpdatedAt || 0) > (current.progressUpdatedAt || 0);
    const merged = {
      ...current,
      favorite: current.favorite || video.favorite,
      note: current.note || video.note,
      tags: normalizeTags([...(current.tags || []), ...(video.tags || [])]),
      moments: normalizeMoments([...(current.moments || []), ...(video.moments || [])]),
      watched: current.watched || video.watched,
      startAt: current.startAt || video.startAt,
      ...(newer ? { progress: video.progress, duration: video.duration || current.duration, progressUpdatedAt: video.progressUpdatedAt } : {}),
    };
    if (essence(merged) !== essence(current)) { videos[at] = merged; updated++; }
  }
  return { state: validateLibrary({ ...local, folders, videos }), added, updated, unchanged: incoming.videos.length - added - updated, folders: folders.length - local.folders.length };
}

const clock = (time) => `${Math.floor(time / 60)}:${String(time % 60).padStart(2, "0")}`;
/** A standard bookmark file that browsers and other managers can import. @param {any} library @param {string[]} [ids] */
export function exportBookmarks(library, ids) {
  const chosen = ids && new Set(ids);
  const videos = library.videos.filter((v) => !chosen || chosen.has(v.id));
  const link = (v, pad) => {
    const note = [v.note, ...(v.moments || []).map((m) => `${clock(m.time)} ${m.text}`.trim())].filter(Boolean).join(" · ");
    const tags = v.tags?.length ? ` TAGS="${escape(v.tags.join(","))}"` : "";
    return `${pad}<DT><A HREF="${escape(v.url)}" ADD_DATE="${Math.floor((v.createdAt || 0) / 1000)}"${tags}>${escape(v.title)}</A>` + (note ? `\n${pad}<DD>${escape(note)}` : "");
  };
  const level = (parentId, depth) => {
    const pad = "    ".repeat(depth);
    return [
      ...library.folders.filter((f) => f.parentId === parentId).flatMap((f) => {
        const inside = level(f.id, depth + 1);
        return inside.length || !chosen ? [`${pad}<DT><H3>${escape(f.name)}</H3>`, `${pad}<DL><p>`, ...inside, `${pad}</DL><p>`] : [];
      }),
      ...videos.filter((v) => (v.folderId || null) === parentId).map((v) => link(v, pad)),
    ];
  };
  return ["<!DOCTYPE NETSCAPE-Bookmark-file-1>", '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', `<TITLE>${brand.name}</TITLE>`, `<H1>${brand.name}</H1>`, "<DL><p>", ...level(null, 1), "</DL><p>", ""].join("\n");
}

/** How protected the library is, judged only by completed exports and Drive backups. */
export function backupHealth(library, now = Date.now()) {
  const last = Math.max(library.settings.lastExportAt || 0, library.settings.lastBackupAt || 0);
  const added = library.videos.filter((v) => v.createdAt > last).length;
  const days = last ? Math.floor((now - last) / 86400000) : null;
  const level = !library.videos.length ? "empty"
    : !last ? (library.videos.length >= 5 ? "none" : "new")
    : added >= 20 || (added > 0 && Number(days) >= 14) ? "stale" : "good";
  return { level, last, added, days };
}
