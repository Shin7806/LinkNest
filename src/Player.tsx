import { brand } from "./brand.mjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowUpRight, ChevronDown, ChevronUp, ExternalLink, Heart, ListVideo, LoaderCircle, Maximize, Maximize2, NotebookPen, Pause, PictureInPicture2, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { linkAt, watchStatus } from "./annotations.mjs";
import { formatTime, parseSource } from "./model.mjs";
import { DEFAULT_SHORTCUTS, matchesShortcut } from "./shortcuts.mjs";
import { ProviderEmbed } from "./ProviderEmbed";
import { Select } from "./Select";
import { VideoNotes } from "./VideoNotes";
import { Cover, sourceLabel } from "./ui";
import type { Tell, Video } from "./types";

const SAVE_EVERY = 15000;
let youtubeReady: Promise<void> | undefined;
function loadYouTube() {
  const api = () => (window as any).YT?.Player;
  if (api()) return Promise.resolve();
  return (youtubeReady ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script"), previous = (window as any).onYouTubeIframeAPIReady;
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      youtubeReady = undefined;
      reject(new Error("YouTube could not load. Check your connection or content blocker, then try again or open the original."));
    };
    const timer = setTimeout(fail, 15000);
    (window as any).onYouTubeIframeAPIReady = () => { clearTimeout(timer); previous?.(); resolve(); };
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = fail;
    document.head.append(script);
  }));
}
/** Where playback should begin: saved progress, then the time in the pasted link. */
export const startPoint = (video: Video) => (watchStatus(video) === "watching" && video.progress > 3 ? Math.floor(video.progress) : video.startAt || 0);

export type Controls = { time: () => number; seek: (time: number) => void; toggle: () => void; mute: () => void };
export function YouTubePlayer({ video, start = startPoint(video), onProgress, onError, onEnded, onControls }: {
  video: Video; start?: number; onProgress: (time: number, duration: number) => void; onError: (message: string) => void; onEnded?: () => void; onControls?: (controls: Controls | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onProgress, onError, onEnded, onControls });
  callbacks.current = { onProgress, onError, onEnded, onControls };
  useEffect(() => {
    let cancelled = false, player: any, timer: ReturnType<typeof setInterval>;
    const report = () => {
      try {
        const duration = player.getDuration();
        if (duration > 0) callbacks.current.onProgress(player.getPlayerState?.() === 0 ? duration : player.getCurrentTime(), duration);
      } catch { /* The player was removed while being read. */ }
    };
    loadYouTube().then(() => {
      if (cancelled || !ref.current) return;
      const target = document.createElement("div");
      ref.current.append(target);
      player = new (window as any).YT.Player(target, {
        videoId: parseSource(video.url).id,
        width: "100%",
        height: "100%",
        host: "https://www.youtube-nocookie.com",
        playerVars: { origin: window.location.origin, playsinline: 1, rel: 0, iv_load_policy: 3, autoplay: 1, start: Math.floor(start) },
        events: {
          onReady: () => {
            timer = setInterval(report, 1000);
            callbacks.current.onControls?.({
              time: () => player.getCurrentTime() || 0,
              seek: (time) => { player.seekTo(time, true); player.playVideo(); },
              toggle: () => (player.getPlayerState() === 1 ? player.pauseVideo() : player.playVideo()),
              mute: () => (player.isMuted() ? player.unMute() : player.mute()),
            });
          },
          onStateChange: (event: { data: number }) => {
            if (event.data !== 0) return;
            report();
            callbacks.current.onEnded?.();
          },
          onError: () => callbacks.current.onError("YouTube can’t play this video here. It may be private, removed, or not allowed on other sites."),
        },
      });
    }).catch((e) => { if (!cancelled) callbacks.current.onError(e.message); });
    return () => {
      cancelled = true;
      clearInterval(timer);
      callbacks.current.onControls?.(null);
      if (player) { report(); try { player.destroy(); } catch { /* Already gone. */ } }
      ref.current?.replaceChildren();
    };
  }, [video.id, video.url]);
  return <div className="youtube-mount" ref={ref} />;
}

type Props = {
  video: Video;
  queue: Video[];
  minimized: boolean;
  shortcuts?: Record<string, string>;
  seekTo: { time: number; key: number } | null;
  autoplay: boolean;
  tags: string[];
  onMinimize: () => void;
  onExpand: () => void;
  onClose: () => void;
  onSelect: (id: string) => void;
  onProgress: (id: string, time: number, duration: number) => void;
  onFavorite: () => void;
  onUpdate: (id: string, change: (v: Video) => Partial<Video>) => void;
  onWatched: (watched: boolean) => void;
  onAutoplay: (value: boolean) => void;
  onQueueMove: (id: string, offset: number) => void;
  onQueueRemove: (id: string) => void;
  onQueueClear: () => void;
  tell: Tell;
};
export default function Player({ video, queue, minimized, shortcuts = DEFAULT_SHORTCUTS, seekTo, autoplay, tags, onMinimize, onExpand, onClose, onSelect, onProgress, onFavorite, onUpdate, onWatched, onAutoplay, onQueueMove, onQueueRemove, onQueueClear, tell }: Props) {
  const source = parseSource(video.url), native = source.kind === "direct" || source.kind === "hls";
  const media = useRef<HTMLVideoElement>(null), stage = useRef<HTMLDivElement>(null);
  const [controls, setControls] = useState<Controls | null>(null);
  const [playing, setPlaying] = useState(false), [time, setTime] = useState(0), [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.75), [muted, setMuted] = useState(false), [rate, setRate] = useState(1);
  const [error, setError] = useState(""), [loading, setLoading] = useState(true), [attempt, setAttempt] = useState(0);
  const [frameStart, setFrameStart] = useState<{ time: number; key: number } | null>(null);
  const [panel, setPanel] = useState<"notes" | "queue" | null>("notes");
  const index = queue.findIndex((v) => v.id === video.id), next = queue[index + 1], previous = queue[index - 1];
  const start = useRef(0), begun = useRef(""), key = video.id + video.url + attempt;
  // Read once per video: progress saved while playing must not move the start point.
  if (begun.current !== key) { begun.current = key; start.current = seekTo ? seekTo.time : startPoint(video); }

  const lastSave = useRef(0), reported = useRef<[number, number] | null>(null), save = useRef(onProgress);
  save.current = onProgress;
  const progress = useCallback((current: number, length: number, force = false) => {
    if (!Number.isFinite(length) || length <= 0) return;
    reported.current = [current, length];
    if (!force && current < length && Date.now() - lastSave.current < SAVE_EVERY) return;
    lastSave.current = Date.now();
    save.current(video.id, current, length);
  }, [video.id]);
  // Saving is infrequent while playing, so the position is also written when playback could be interrupted.
  useEffect(() => {
    lastSave.current = Date.now();
    reported.current = null;
    const flush = () => { if (document.visibilityState === "hidden" && reported.current) progress(...reported.current, true); };
    document.addEventListener("visibilitychange", flush);
    return () => { document.removeEventListener("visibilitychange", flush); if (reported.current) save.current(video.id, ...reported.current); };
  }, [video.id, progress]);

  useEffect(() => {
    setError(""); setLoading(native); setTime(0); setDuration(0); setFrameStart(null);
    if (!native) return;
    const el = media.current!;
    let stopped = false, hls: any;
    el.volume = volume;
    el.playbackRate = rate;
    const begin = () => void el.play().catch(() => setLoading(false));
    const failed = "This stream can’t play here. Its server may block other sites, or the link may have expired.";
    if (source.kind === "hls" && !el.canPlayType("application/vnd.apple.mpegurl"))
      import("hls.js").then(({ default: Hls }) => {
        if (stopped) return;
        if (!Hls.isSupported()) return setError("This browser can’t play this kind of stream.");
        hls = new Hls({ maxBufferLength: 30 });
        hls.loadSource(source.url);
        hls.attachMedia(el);
        hls.on(Hls.Events.MANIFEST_PARSED, begin);
        hls.on(Hls.Events.ERROR, (_: any, data: any) => { if (data.fatal) { setLoading(false); setError(failed); } });
      }).catch(() => { if (!stopped) { setLoading(false); setError("The stream player could not load. Check your connection and try again."); } });
    else { el.src = source.url; begin(); }
    setControls({
      time: () => el.currentTime,
      seek: (value) => { el.currentTime = Math.max(0, Math.min(Number.isFinite(el.duration) ? el.duration : value, value)); begin(); },
      toggle: () => (el.paused ? begin() : el.pause()),
      mute: () => setMuted((m) => !m),
    });
    return () => { stopped = true; setControls(null); hls?.destroy(); el.pause(); el.removeAttribute("src"); el.load(); };
  }, [key]);
  const handledSeek = useRef(seekTo?.key);
  useEffect(() => { if (seekTo && controls && handledSeek.current !== seekTo.key) { handledSeek.current = seekTo.key; controls.seek(seekTo.time); } }, [seekTo?.key, controls]);

  const full = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void stage.current?.requestFullscreen().catch(() => tell("Fullscreen is unavailable in this browser."));
  };
  const ended = () => { if (autoplay && next) onSelect(next.id); };
  useEffect(() => {
    if (!controls || minimized) return;
    const handle = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.defaultPrevented || target.closest?.('input,textarea,select,button,a[href],[contenteditable="true"],[role="dialog"],[role="menu"],[role="listbox"],[role="grid"]')) return;
      const run = matchesShortcut(e, shortcuts.playPause) ? controls.toggle
        : matchesShortcut(e, shortcuts.seekForward) ? () => controls.seek(controls.time() + 5)
          : matchesShortcut(e, shortcuts.seekBack) ? () => controls.seek(Math.max(0, controls.time() - 5))
            : matchesShortcut(e, shortcuts.fullscreen) ? full
              : matchesShortcut(e, shortcuts.mute) ? controls.mute : null;
      if (run) { e.preventDefault(); run(); }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [controls, minimized, shortcuts]);
  const jump = (at: number) => { if (controls) controls.seek(at); else if (source.kind === "vimeo") setFrameStart({ time: at, key: Date.now() }); else window.open(linkAt(video.url, at), "_blank", "noopener,noreferrer"); };
  const length = Number.isFinite(duration) ? duration : 0;

  return <section className="player" data-mini={minimized || undefined} aria-label="Video player">
    <header className="player-heading">
      <button className="icon-button" onClick={minimized ? onExpand : onMinimize} aria-label={minimized ? "Expand player" : "Back to library"}>{minimized ? <Maximize2 size={16} /> : <ArrowLeft size={19} />}</button>
      <div><h1>{video.title}</h1>{!minimized && <p>{[sourceLabel(source.kind), video.creator?.trim()].filter(Boolean).join(" · ")}</p>}</div>
      {!minimized && <>
        <button className="icon-button heart" onClick={onFavorite} aria-pressed={video.favorite} aria-label={video.favorite ? "Remove from favorites" : "Add to favorites"}><Heart size={18} fill={video.favorite ? "currentColor" : "none"} /></button>
        <a href={linkAt(video.url, time)} target="_blank" rel="noreferrer" className="icon-button" aria-label="Open original video" title="Open original"><ArrowUpRight size={19} /></a>
        <div className="segmented" role="group" aria-label="Side panel">
          <button aria-pressed={panel === "notes"} onClick={() => setPanel(panel === "notes" ? null : "notes")}><NotebookPen size={16} /><span>Notes</span></button>
          <button aria-pressed={panel === "queue"} onClick={() => setPanel(panel === "queue" ? null : "queue")}><ListVideo size={16} /><span>Up next</span></button>
        </div>
      </>}
      <button className="icon-button" onClick={onClose} aria-label="Close player"><X size={18} /></button>
    </header>
    <div className="player-body" data-panel={panel || undefined}>
      <div className="player-main" ref={stage}>
        <div className="player-stage">
          {native && <video ref={media} playsInline preload="metadata" muted={muted} onClick={() => controls?.toggle()}
            onLoadedMetadata={(e) => { const el = e.currentTarget; setDuration(el.duration); setLoading(false); if (start.current > 0 && start.current < el.duration) el.currentTime = start.current; }}
            onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); progress(e.currentTarget.currentTime, e.currentTarget.duration); }}
            onPlay={() => setPlaying(true)} onPause={(e) => { setPlaying(false); progress(e.currentTarget.currentTime, e.currentTarget.duration, true); }}
            onWaiting={() => setLoading(true)} onCanPlay={() => setLoading(false)} onPlaying={() => setLoading(false)}
            onError={() => { setLoading(false); setError("This link can’t play in the browser. The format may be unsupported, the source may block playback, or the link may have expired."); }}
            onEnded={() => { setPlaying(false); if (length) progress(length, length, true); ended(); }} />}
          {source.kind === "youtube" && !error && <YouTubePlayer key={key} video={video} start={start.current} onProgress={(t, d) => { setTime(t); progress(t, d); }} onError={setError} onEnded={ended} onControls={setControls} />}
          {source.kind === "drive" && <iframe key={key} src={source.embedUrl || ""} title={video.title} allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}
          {["instagram", "tiktok", "vimeo", "dailymotion", "x", "facebook"].includes(source.kind) && <ProviderEmbed key={key + (frameStart?.key || "")} source={source} title={video.title} start={frameStart?.time ?? start.current} />}
          {source.kind === "website" && <div className="player-message"><ExternalLink size={26} /><h2>This one opens on its own site</h2><p>{brand.name} can’t play this page directly, but your notes and moments stay with it.</p><a className="primary" href={video.url} target="_blank" rel="noreferrer">Open original <ArrowUpRight size={16} /></a></div>}
          {loading && native && !error && <div className="player-loading" role="status"><LoaderCircle size={26} className="spin" /><span className="sr-only">Opening your video…</span></div>}
          {error && <div className="player-message" role="alert"><AlertCircle size={26} /><h2>This video didn’t play</h2><p>{error}</p><div className="button-row"><button className="secondary" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Try again</button><a className="primary" href={video.url} target="_blank" rel="noreferrer">Open original <ArrowUpRight size={16} /></a></div></div>}
        </div>
        {native && <div className="playback-controls">
          <button className="icon-button" disabled={!previous} onClick={() => previous && onSelect(previous.id)} aria-label="Previous video"><SkipBack size={17} /></button>
          <button className="icon-button play-toggle" onClick={() => controls?.toggle()} aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
          <button className="icon-button" disabled={!next} onClick={() => next && onSelect(next.id)} aria-label="Next video"><SkipForward size={17} /></button>
          <span className="time">{formatTime(time)}</span>
          <div className="seek-track">
            <input className="range" type="range" min={0} max={length} step="0.1" value={Math.min(time, length)} disabled={!length} onChange={(e) => controls?.seek(+e.target.value)} aria-label="Seek video" aria-valuetext={`${formatTime(time)} of ${formatTime(length)}`} style={{ "--value": `${length ? (time / length) * 100 : 0}%` } as React.CSSProperties} />
            {length > 0 && video.moments?.filter((m) => m.time < length).map((m) => <i key={m.time} style={{ left: `${(m.time / length) * 100}%` }} />)}
          </div>
          <span className="time">{formatTime(length)}</span>
          <button className="icon-button mute" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute" : "Mute"} aria-pressed={muted}>{muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
          <input className="range volume" type="range" min={0} max={1} step=".05" value={muted ? 0 : volume} aria-label="Volume" aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)} percent`} style={{ "--value": `${(muted ? 0 : volume) * 100}%` } as React.CSSProperties} onChange={(e) => { const v = +e.target.value; setVolume(v); setMuted(false); if (media.current) media.current.volume = v; }} />
          <Select label="Playback speed" value={String(rate)} options={[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => ({ value: String(v), label: v + "×" }))} onChange={(v) => { setRate(+v); if (media.current) media.current.playbackRate = +v; }} />
          <button className="icon-button pip" aria-label="Picture in picture" onClick={async () => {
            try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await media.current?.requestPictureInPicture(); }
            catch { tell("Picture in picture isn’t available for this video."); }
          }}><PictureInPicture2 size={18} /></button>
          <button className="icon-button" onClick={full} aria-label="Fullscreen"><Maximize size={18} /></button>
        </div>}
        {!minimized && source.kind === "drive" && <p className="player-note">Google’s player handles this video. If it asks for access, sign in to the right Google account or open it in Drive.</p>}
      </div>
      {!minimized && panel && <aside className="player-panel" aria-label={panel === "notes" ? "Notes" : "Up next"}>
        {panel === "notes" ? <VideoNotes key={video.id} video={video} position={controls ? controls.time : null} onSeek={jump} onUpdate={(change) => onUpdate(video.id, change)} onWatched={onWatched} tags={tags} />
          : <div className="queue">
            <header><label className="check-row"><input type="checkbox" role="switch" className="switch" checked={autoplay} onChange={(e) => onAutoplay(e.target.checked)} />Play next automatically</label>{queue.length > 1 && <button className="text-button" onClick={onQueueClear}>Clear</button>}</header>
            <ol>{queue.map((v, i) => <li key={v.id} data-current={v.id === video.id || undefined}>
              <button className="queue-open" aria-current={v.id === video.id ? "true" : undefined} onClick={() => onSelect(v.id)}><Cover video={v} /><span><strong>{v.title}</strong><small>{v.id === video.id ? "Now playing" : v.duration ? formatTime(v.duration) : sourceLabel(parseSource(v.url).kind)}</small></span></button>
              <span className="queue-actions">
                <button className="icon-button" disabled={i === 0} aria-label={`Move ${v.title} up`} onClick={() => onQueueMove(v.id, -1)}><ChevronUp size={15} /></button>
                <button className="icon-button" disabled={i === queue.length - 1} aria-label={`Move ${v.title} down`} onClick={() => onQueueMove(v.id, 1)}><ChevronDown size={15} /></button>
                {v.id !== video.id && <button className="icon-button" aria-label={`Remove ${v.title} from queue`} onClick={() => onQueueRemove(v.id)}><X size={14} /></button>}
              </span>
            </li>)}</ol>
            {!["direct", "hls", "youtube"].includes(source.kind) && <p className="field-hint">{sourceLabel(source.kind)} doesn’t report when a video ends, so choose the next one yourself.</p>}
          </div>}
      </aside>}
    </div>
  </section>;
}
