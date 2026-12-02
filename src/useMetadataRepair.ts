import { useEffect, useRef } from "react";
import { parseSource } from "./model.mjs";
import { fetchVideoMetadata } from "./providers.mjs";
import type { Library, Video } from "./types";
export function useMetadataRepair(
  library: Library,
  ready: boolean,
  commit: (change: (s: Library) => Library) => Promise<boolean>,
) {
  const cache = useRef(new Map<string, any>()),
    inflight = useRef(new Map<string, AbortSignal>()),
    life = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    life.current = controller;
    return () => {
      controller.abort();
      inflight.current.clear();
    };
  }, []);
  useEffect(() => {
    const signal = life.current?.signal;
    if (!ready || !signal || signal.aborted) return;
    const eligible = (v: Video) =>
      parseSource(v.url).kind === "youtube" &&
      (!v.creator || v.title === "YouTube video");
    const merge = (v: Video, data: any): Video => ({
      ...v,
      title:
        (!v.customTitle || v.title === "YouTube video") && data.title
          ? data.title
          : v.title,
      creator: data.creator || v.creator,
      providerThumbnail: data.thumbnail || v.providerThumbnail,
    });
    const differs = (a: Video, b: Video) =>
      a.title !== b.title ||
      a.creator !== b.creator ||
      a.providerThumbnail !== b.providerThumbnail;
    const apply = (data: Map<string, any>) =>
      void commit((s) => ({
        ...s,
        videos: s.videos.map((v) => {
          const m = data.get(parseSource(v.url).identity);
          return m && eligible(v) ? merge(v, m) : v;
        }),
      }));
    const pending: Video[] = [],
      known = new Map<string, any>();
    for (const v of library.videos) {
      if (!eligible(v)) continue;
      const key = parseSource(v.url).identity;
      if (cache.current.has(key)) {
        const m = cache.current.get(key);
        if (m && differs(v, merge(v, m))) known.set(key, m);
      } else if (!inflight.current.has(key)) {
        inflight.current.set(key, signal);
        pending.push(v);
      }
    }
    if (known.size) apply(known);
    if (!pending.length) return;
    const results = new Map<string, any>();
    let index = 0;
    const worker = async () => {
      while (index < pending.length && !signal.aborted) {
        const v = pending[index++],
          key = parseSource(v.url).identity;
        try {
          const m = await fetchVideoMetadata(parseSource(v.url).url, {
            signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
          });
          if (!signal.aborted) {
            cache.current.set(key, m);
            if (m) results.set(key, m);
          }
        } catch {
          if (!signal.aborted) cache.current.set(key, null);
        } finally {
          if (inflight.current.get(key) === signal)
            inflight.current.delete(key);
        }
      }
    };
    void Promise.all([worker(), worker(), worker()]).then(() => {
      if (!signal.aborted && results.size) apply(results);
    });
  }, [library.videos, ready, commit]);
}
