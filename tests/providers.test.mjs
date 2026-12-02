import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyProvider,
  fetchVideoMetadata,
  safeProviderThumbnail,
  renderXEmbed,
  tiktokPlayerError,
} from "../src/providers.mjs";

test("provider aliases canonicalize IDs and discard tracking", () => {
  for (const [input, kind, id, canonical] of [
    [
      "https://www.instagram.com/reels/ABC_def123/?igsh=secret",
      "instagram",
      "ABC_def123",
      "https://www.instagram.com/reel/ABC_def123/",
    ],
    [
      "https://www.tiktok.com/@scout2015/video/6718335390845095173?is_from_webapp=1",
      "tiktok",
      "6718335390845095173",
      "https://www.tiktok.com/@scout2015/video/6718335390845095173",
    ],
    [
      "https://player.vimeo.com/video/76979871?utm_source=test",
      "vimeo",
      "76979871",
      "https://vimeo.com/76979871",
    ],
    [
      "https://dai.ly/x84sh87?track=1",
      "dailymotion",
      "x84sh87",
      "https://www.dailymotion.com/video/x84sh87",
    ],
    [
      "https://twitter.com/user/status/123456789?ref=test",
      "x",
      "123456789",
      "https://x.com/user/status/123456789",
    ],
    [
      "https://m.facebook.com/reel/123456789?ref=share",
      "facebook",
      "123456789",
      "https://www.facebook.com/reel/123456789",
    ],
  ]) {
    const s = classifyProvider(input);
    assert.equal(s.kind, kind);
    assert.equal(s.id, id);
    assert.equal(s.url, canonical);
    assert.equal(s.identity, `${kind}:${id}`);
  }
  assert.equal(
    classifyProvider(new URL("https://youtu.be/M7lc1UVf-VE?t=10")).identity,
    "youtube:M7lc1UVf-VE",
  );
});

test("only supported official iframe endpoints are generated", () => {
  assert.equal(
    classifyProvider("https://instagram.com/p/ABC_def123").embedUrl,
    "https://www.instagram.com/p/ABC_def123/embed/",
  );
  assert.match(
    classifyProvider("https://tiktok.com/@scout/video/6718335390845095173")
      .embedUrl,
    /^https:\/\/www.tiktok.com\/player\/v1\/6718335390845095173\?/,
  );
  assert.equal(
    classifyProvider("https://vimeo.com/12345678/abc123def0?utm_source=test")
      .embedUrl,
    "https://player.vimeo.com/video/12345678?h=abc123def0&dnt=1&title=0&byline=0&portrait=0&badge=0&playsinline=1",
  );
  for (const url of [
    "https://dai.ly/x84sh87",
    "https://x.com/user/status/123456789",
    "https://facebook.com/reel/123456789",
  ])
    assert.equal(classifyProvider(url).embedUrl, null);
});

test("shared X video links and captioned Instagram embed URLs preserve content identity", () => {
  const plain = classifyProvider("https://x.com/creator/status/123456789");
  for (const input of ["https://x.com/creator/status/123456789/video/1?s=20", "https://m.twitter.com/creator/status/123456789/photo/2?tracking=1", "https://x.com/i/web/status/123456789"]) assert.equal(classifyProvider(input).identity, plain.identity);
  assert.equal(classifyProvider("https://instagram.com/reel/ABC_def123/embed/captioned/?utm_source=test").url, "https://www.instagram.com/reel/ABC_def123/");
  assert.equal(classifyProvider("https://x.com/user/status/123456789/video/1/unsafe"), null);
});

test("video-focused embed options retain playback controls and private Vimeo access hashes", () => {
  const tiktok = new URL(classifyProvider("https://www.tiktok.com/@creator/video/6718335390845095173").embedUrl);
  assert.equal(tiktok.searchParams.get("description"), "0");
  assert.equal(tiktok.searchParams.get("music_info"), "0");
  assert.equal(tiktok.searchParams.get("controls"), "1");
  assert.equal(tiktok.searchParams.get("rel"), "0");
  const vimeo = new URL(classifyProvider("https://vimeo.com/12345678/abc123def0").embedUrl);
  assert.equal(vimeo.searchParams.get("h"), "abc123def0");
  assert.equal(vimeo.searchParams.get("title"), "0");
  assert.equal(vimeo.searchParams.get("byline"), "0");
  assert.equal(vimeo.searchParams.has("background"), false);
  assert.notEqual(vimeo.searchParams.get("controls"), "0");
});

test("X prefers the official video factory and never requests a hidden-media post", async () => {
  const calls = [], target = { replaceChildren() { calls.push("clear"); } };
  const video = {};
  const result = await renderXEmbed({ createVideo: async (id, mount, options) => { assert.equal(id, "123456789"); assert.equal(mount, target); assert.equal(options.dnt, true); return video; }, createTweet: () => assert.fail("video succeeded; post fallback must not run") }, "123456789", target);
  assert.equal(result.element, video); assert.equal(result.mode, "video");
  const post = {};
  const fallback = await renderXEmbed({ createVideo: async () => { throw new Error("no embedded video"); }, createTweet: async (id, mount, options) => { assert.equal(options.conversation, "none"); assert.equal(options.cards, "visible"); assert.equal(options.theme, "light"); return post; } }, "123456789", target, { theme: "light" });
  assert.equal(fallback.element, post); assert.equal(fallback.mode, "post"); assert.deepEqual(calls, ["clear"]);
  await assert.rejects(renderXEmbed({ createTweet: async () => undefined }, "123456789", target), /could not be embedded/);
  await assert.rejects(renderXEmbed({ createVideo: () => assert.fail("invalid ID") }, "not-an-id", target), /invalid/);
});

test("TikTok player errors distinguish blocked autoplay from unavailable media", () => {
  const event = (code) => ({ "x-tiktok-player": true, type: "onPlayerError", value: { errorCode: code } });
  assert.equal(tiktokPlayerError(event(3002)).fatal, false);
  assert.equal(tiktokPlayerError(event(1001)).fatal, true);
  assert.equal(tiktokPlayerError(event(3001)).fatal, true);
  assert.equal(tiktokPlayerError(event(9999)), null);
  assert.equal(tiktokPlayerError({ type: "onPlayerError", value: { errorCode: 1001 } }), null);
  assert.equal(tiktokPlayerError({ "x-tiktok-player": true, type: "other", value: { errorCode: 1001 } }), null);
});

test("spoofed hosts, credentials, malformed IDs and unsupported pages cannot embed", () => {
  for (const url of [
    "javascript:alert(1)",
    "https://www.instagram.com.evil.test/reel/ABC_def123",
    "https://evil@www.instagram.com/reel/ABC_def123",
    "https://instagram.com:8443/reel/ABC_def123",
    "https://instagram.com/reel/ABC_def123/anything",
    "https://tiktok.com/@user",
    "https://vm.tiktok.com/random/",
    "https://youtu.be/too-short",
    "https://example.org/movie.mp4",
  ]) {
    assert.equal(classifyProvider(url), null, url);
  }
  assert.equal(
    classifyProvider("https://vimeo.com/12345678?h=%3Cscript%3E"),
    null,
  );
});

test("persisted thumbnails accept known HTTPS image origins only", () => {
  for (const url of [
    "https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg",
    "https://i.vimeocdn.com/video/123456.jpg",
    "https://p16-sign.tiktokcdn-us.com/image.jpg?token=abc",
  ])
    assert.equal(safeProviderThumbnail(url), url);
  for (const url of [
    "http://i.ytimg.com/image.jpg",
    "https://i.ytimg.com.evil.test/image.jpg",
    "https://user:secret@i.ytimg.com/image.jpg",
    "https://i.ytimg.com:8443/image.jpg",
    "data:image/png;base64,aaaa",
    "https://127.0.0.1/image.jpg",
    "https://example.com/image.jpg",
  ])
    assert.equal(safeProviderThumbnail(url), null);
});

test("YouTube public oEmbed metadata uses canonical URL, no credentials, and sanitized values", async () => {
  const controller = new AbortController();
  const metadata = await fetchVideoMetadata(
    "https://youtu.be/M7lc1UVf-VE?tracking=1",
    {
      signal: controller.signal,
      fetchImpl: async (url, options) => {
        const endpoint = new URL(url);
        assert.equal(
          endpoint.origin + endpoint.pathname,
          "https://www.youtube.com/oembed",
        );
        assert.equal(
          endpoint.searchParams.get("url"),
          "https://www.youtube.com/watch?v=M7lc1UVf-VE",
        );
        assert.equal(options.mode, "cors");
        assert.equal(options.credentials, "omit");
        assert.equal(options.signal, controller.signal);
        return {
          ok: true,
          json: async () => ({
            title: " Real title\u0000 ",
            author_name: "Creator",
            author_url: "https://www.youtube.com/@creator?tracking=1",
            thumbnail_url: "https://evil.test/pixel",
            html: '<img src=x onerror="bad()">',
          }),
        };
      },
    },
  );
  assert.deepEqual(metadata, {
    provider: "youtube",
    url: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    title: "Real title",
    creator: "Creator",
    authorName: "Creator",
    authorUrl: "https://www.youtube.com/@creator",
    thumbnail: "https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg",
  });
});

test("metadata is best effort with provider allowlist and failure fallbacks", async () => {
  for (const fetchImpl of [
    async () => {
      throw new TypeError("CORS blocked");
    },
    async () => ({ ok: false }),
    async () => ({ ok: true, json: async () => [] }),
  ])
    assert.equal(
      await fetchVideoMetadata("https://youtu.be/M7lc1UVf-VE", { fetchImpl }),
      null,
    );
  let called = false;
  assert.equal(
    await fetchVideoMetadata("https://example.com/video", {
      fetchImpl: async () => {
        called = true;
      },
    }),
    null,
  );
  assert.equal(
    await fetchVideoMetadata("https://instagram.com/p/ABC_def123", {
      fetchImpl: async () => {
        called = true;
      },
    }),
    null,
  );
  assert.equal(called, false);
  const response = await fetchVideoMetadata("https://vimeo.com/76979871", {
    fetchImpl: async (url) => {
      assert.equal(
        new URL(url).origin + new URL(url).pathname,
        "https://vimeo.com/api/oembed.json",
      );
      return {
        ok: true,
        json: async () => ({
          title: "Vimeo title",
          author_url: "javascript:alert(1)",
          thumbnail_url: "https://i.vimeocdn.com/video/123.jpg",
        }),
      };
    },
  });
  assert.equal(response.title, "Vimeo title");
  assert.equal(response.authorUrl, null);
});

test("metadata aborts are propagated for caller-owned timeouts", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    fetchVideoMetadata("https://youtu.be/M7lc1UVf-VE", {
      signal: controller.signal,
      fetchImpl: async () => {
        throw new Error("should not fetch");
      },
    }),
    { name: "AbortError" },
  );
});
