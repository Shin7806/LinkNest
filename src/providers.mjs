// Official provider URLs only. No page scraping, stream extraction, or HTML execution.
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
]);
const LABELS = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
  vimeo: "Vimeo",
  dailymotion: "Dailymotion",
  x: "X",
  facebook: "Facebook",
};

function source(
  kind,
  id,
  url,
  embedUrl,
  titleHint = `${LABELS[kind]} video`,
  thumbnail = null,
) {
  return {
    kind,
    id,
    url,
    identity: `${kind}:${id}`,
    embedUrl,
    titleHint,
    thumbnail,
  };
}

/** Recognize individual public content URLs; never trust caller-provided embed URLs. */
export function classifyProvider(input) {
  let u;
  try {
    if (
      !(input instanceof URL) &&
      (typeof input !== "string" || input.length > 8192)
    )
      return null;
    u = new URL(input);
  } catch {
    return null;
  }
  if (
    !["https:", "http:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port
  )
    return null;
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  let m;
  if (YOUTUBE_HOSTS.has(host)) {
    const id =
      host === "youtu.be"
        ? path.match(/^\/([-\w]{11})\/?$/)?.[1]
        : path === "/watch"
          ? u.searchParams.get("v")
          : path.match(/^\/(?:shorts|embed|live)\/([-\w]{11})\/?$/)?.[1];
    return id && /^[-\w]{11}$/.test(id)
      ? source(
          "youtube",
          id,
          `https://www.youtube.com/watch?v=${id}`,
          `https://www.youtube-nocookie.com/embed/${id}`,
          "YouTube video",
          `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        )
      : null;
  }
  if (
    ["instagram.com", "www.instagram.com", "m.instagram.com"].includes(host) &&
    (m = path.match(/^\/(p|reel|reels|tv)\/([-\w]{5,64})(?:\/embed(?:\/captioned)?)?\/?$/))
  ) {
    const type = m[1] === "reels" ? "reel" : m[1];
    const url = `https://www.instagram.com/${type}/${m[2]}/`;
    return source(
      "instagram",
      m[2],
      url,
      `${url}embed/`,
      type === "reel" ? "Instagram reel" : "Instagram post",
    );
  }
  if (
    ["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(host) &&
    (m = path.match(/^\/@([a-zA-Z\d._]{1,30})\/(video|photo)\/(\d{10,25})\/?$/))
  ) {
    return source(
      "tiktok",
      m[3],
      `https://www.tiktok.com/@${m[1]}/${m[2]}/${m[3]}`,
      `https://www.tiktok.com/player/v1/${m[3]}?description=0&music_info=0&rel=0&controls=1`,
    );
  }
  if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(host)) {
    m =
      host === "player.vimeo.com"
        ? path.match(/^\/video\/(\d{1,15})\/?$/)
        : path.match(/^\/(\d{1,15})(?:\/([a-zA-Z\d]{6,64}))?\/?$/);
    if (m) {
      const hash = m[2] || u.searchParams.get("h");
      if (hash && !/^[a-zA-Z\d]{6,64}$/.test(hash)) return null;
      const url = `https://vimeo.com/${m[1]}${hash ? `/${hash}` : ""}`;
      return source(
        "vimeo",
        m[1],
        url,
        `https://player.vimeo.com/video/${m[1]}${hash ? `?h=${hash}&` : "?"}dnt=1&title=0&byline=0&portrait=0&badge=0&playsinline=1`,
      );
    }
  }
  if (["dailymotion.com", "www.dailymotion.com", "dai.ly"].includes(host)) {
    m =
      host === "dai.ly"
        ? path.match(/^\/([a-zA-Z\d]{5,20})\/?$/)
        : path.match(/^\/(?:embed\/)?video\/([a-zA-Z\d]{5,20})(?:_[^/]*)?\/?$/);
    // Since February 2026, Dailymotion embeds require a publisher Player ID.
    if (m)
      return source(
        "dailymotion",
        m[1],
        `https://www.dailymotion.com/video/${m[1]}`,
        null,
      );
  }
  if (
    [
      "x.com",
      "www.x.com",
      "twitter.com",
      "www.twitter.com",
      "mobile.twitter.com",
      "m.twitter.com",
    ].includes(host) &&
    (m = path.match(/^\/(?:([a-zA-Z\d_]{1,15})\/status|i\/web\/status)\/(\d{5,25})(?:\/(?:video|photo)\/[1-4])?\/?$/))
  ) {
    return source(
      "x",
      m[2],
      m[1] ? `https://x.com/${m[1]}/status/${m[2]}` : `https://x.com/i/web/status/${m[2]}`,
      null,
      "X post",
    );
  }
  if (
    ["facebook.com", "www.facebook.com", "m.facebook.com"].includes(host) &&
    (m = path.match(
      /^\/(?:reel\/(\d{5,25})|([a-zA-Z\d.]+)\/videos\/(\d{5,25}))\/?$/,
    ))
  ) {
    const id = m[1] || m[3];
    return source(
      "facebook",
      id,
      m[1]
        ? `https://www.facebook.com/reel/${id}`
        : `https://www.facebook.com/${m[2]}/videos/${id}`,
      null,
    );
  }
  return null;
}

/** Prefer the provider's video widget when its current script offers it.
 * Fall back to a media-enabled single post; never invent an iframe endpoint.
 */
export async function renderXEmbed(widgets, id, target, { theme = "dark" } = {}) {
  if (!/^\d{5,25}$/.test(id) || !target) throw new Error("This X post link is invalid.");
  const options = { theme: theme === "light" ? "light" : "dark", dnt: true, align: "center" };
  if (typeof widgets?.createVideo === "function") {
    try {
      const element = await widgets.createVideo(id, target, options);
      if (element) return { element, mode: "video" };
    } catch { /* Some posts have no embeddable video; let X render the original post. */ }
    target.replaceChildren();
  }
  if (typeof widgets?.createTweet !== "function") throw new Error("X’s embedded player is unavailable. Open the original post to watch.");
  const element = await widgets.createTweet(id, target, { ...options, conversation: "none", cards: "visible" });
  if (!element) throw new Error("This X post could not be embedded. It may be private, removed, or restricted.");
  return { element, mode: "post" };
}

/** Interpret only documented TikTok player errors; autoplay denial is recoverable. */
export function tiktokPlayerError(data) {
  if (!data || data["x-tiktok-player"] !== true || data.type !== "onPlayerError") return null;
  const code = Number(data.value?.errorCode);
  if (code === 3002) return { fatal: false, message: "Automatic playback was blocked. Press play in TikTok’s player." };
  if (code === 1001) return { fatal: true, message: "This TikTok post is unavailable or cannot be embedded." };
  if (code === 2001 || code === 3001) return { fatal: true, message: "TikTok could not play this video. Try again or open the original." };
  return null;
}

/** A narrow remote-image allowlist for persisted provider thumbnails. */
export function safeProviderThumbnail(value) {
  if (typeof value !== "string" || value.length > 4096) return null;
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port)
    return null;
  const host = u.hostname.toLowerCase();
  const allowed =
    host === "i.ytimg.com" ||
    host === "img.youtube.com" ||
    host === "i.vimeocdn.com" ||
    ["tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com"].some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
  if (!allowed) return null;
  u.hash = "";
  return u.href;
}

const text = (value, length) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .trim()
        .slice(0, length) || null
    : null;

function authorUrl(value, provider) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const u = new URL(value);
    const hosts = {
      youtube: ["youtube.com", "www.youtube.com"],
      vimeo: ["vimeo.com", "www.vimeo.com"],
      tiktok: ["tiktok.com", "www.tiktok.com"],
    };
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      !hosts[provider]?.includes(u.hostname)
    )
      return null;
    u.search = "";
    u.hash = "";
    return u.href;
  } catch {
    return null;
  }
}

/** Best-effort public oEmbed metadata. CORS, privacy, or removal failures return null.
 * The caller owns timeouts with an AbortSignal. Abort errors are propagated.
 * @param {string|URL} url
 * @param {{signal?: AbortSignal, fetchImpl?: typeof fetch}} options
 */
export async function fetchVideoMetadata(
  url,
  { signal, fetchImpl = globalThis.fetch } = {},
) {
  const s = classifyProvider(url);
  const endpoints = {
    youtube: "https://www.youtube.com/oembed",
    vimeo: "https://vimeo.com/api/oembed.json",
    tiktok: "https://www.tiktok.com/oembed",
  };
  if (!s || !endpoints[s.kind] || typeof fetchImpl !== "function") return null;
  const endpoint = new URL(endpoints[s.kind]);
  endpoint.searchParams.set("url", s.url);
  endpoint.searchParams.set("format", "json");
  try {
    signal?.throwIfAborted();
    const response = await fetchImpl(endpoint.href, {
      signal,
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { Accept: "application/json" },
    });
    if (
      !response.ok ||
      Number(response.headers?.get("content-length")) > 1024 * 1024
    )
      return null;
    const body = await response.json();
    signal?.throwIfAborted();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const creator = text(body.author_name, 160);
    return {
      provider: s.kind,
      url: s.url,
      title: text(body.title, 160),
      creator,
      authorName: creator,
      authorUrl: authorUrl(body.author_url, s.kind),
      thumbnail: safeProviderThumbnail(body.thumbnail_url) || s.thumbnail,
    };
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") throw error;
    return null;
  }
}
