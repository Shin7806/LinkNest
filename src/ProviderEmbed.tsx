import { useEffect, useRef, useState } from "react";
import { AlertCircle, ExternalLink, LoaderCircle, RotateCcw } from "lucide-react";
import { classifyProvider, renderXEmbed, tiktokPlayerError } from "./providers.mjs";

const names: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", vimeo: "Vimeo", dailymotion: "Dailymotion", x: "X", facebook: "Facebook", youtube: "YouTube" };
const scripts = new Map<string, Promise<void>>();
function providerScript(url: string, ready: () => boolean) {
  if (ready()) return Promise.resolve();
  const existing = scripts.get(url);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = window.setTimeout(() => { script.remove(); scripts.delete(url); reject(new Error("The provider took too long to load. Check browser blocking settings or open the original.")); }, 15000);
    script.src = url; script.async = true;
    script.onload = () => { window.clearTimeout(timeout); if (ready()) resolve(); else { scripts.delete(url); script.remove(); reject(new Error("The provider embed is unavailable. Try again or open the original.")); } };
    script.onerror = () => { window.clearTimeout(timeout); scripts.delete(url); script.remove(); reject(new Error("The provider could not load. Check browser blocking settings or open the original.")); };
    document.head.append(script);
  });
  scripts.set(url, promise);
  return promise;
}

/** Official embeds only; provider controls and attribution stay intact. */
export function ProviderEmbed({ source, title, start = 0 }: { source: any; title: string; start?: number }) {
  const provider = classifyProvider(source?.url);
  const slot = useRef<HTMLDivElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<"loading" | "ready" | "slow" | "error">("loading");
  const [message, setMessage] = useState("");
  const [xMode, setXMode] = useState("");
  const url = provider?.url, kind = provider?.kind, id = provider?.id;
  // X offers no embeddable frame address, so it is the only provider whose script runs here.
  const widget = kind === "x";
  const supported = !!provider && (widget || !!provider.embedUrl);
  useEffect(() => {
    setMessage(""); setPhase(supported ? "loading" : "ready"); setXMode("");
    if (!provider || !supported) return;
    let active = true, settled = false;
    const mount = slot.current;
    const delayed = window.setTimeout(() => { if (active && !settled) { setPhase("slow"); setMessage("The preview is taking longer to load. The post may be restricted, or your browser may block this provider."); } }, 18000);
    const ready = () => { settled = true; if (active) { window.clearTimeout(delayed); setPhase("ready"); setMessage(""); } };
    const fail = (error: unknown) => { settled = true; if (active) { window.clearTimeout(delayed); setPhase("error"); setMessage(error instanceof Error ? error.message : "The provider preview could not load."); } };
    const frame = iframe.current;
    if (!widget) frame?.addEventListener("load", ready);
    if (widget && mount) {
      mount.replaceChildren();
        providerScript("https://platform.twitter.com/widgets.js", () => !!(window as any).twttr?.widgets?.createTweet).then(async () => {
          if (!active) return;
          const result = await renderXEmbed((window as any).twttr.widgets, provider.id, mount, { theme: document.documentElement.dataset.theme === "light" ? "light" : "dark" });
          if (active) { setXMode(result.mode); ready(); }
        }).catch(fail);
    }
    return () => { active = false; window.clearTimeout(delayed); frame?.removeEventListener("load", ready); mount?.replaceChildren(); };
  }, [url, kind, id, attempt, supported]);
  useEffect(() => {
    if (kind !== "tiktok") return;
    const receive = (event: MessageEvent) => {
      if (event.origin !== "https://www.tiktok.com" || event.source !== iframe.current?.contentWindow) return;
      const error = tiktokPlayerError(event.data);
      if (error) { setMessage(error.message); if (error.fatal) setPhase("error"); }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [kind, url, attempt]);
  if (!provider) return <div className="embed-fallback"><p>This link has no supported provider preview.</p></div>;
  const name = names[provider.kind] || "the provider";
  const reason = provider.kind === "dailymotion" ? "Dailymotion requires a publisher-configured player. Open the original video to watch." : "This provider’s posts open on their original site. Sign-in and regional restrictions may apply.";
  return <div className={`provider-embed fk-provider provider-${kind}`}>
    <div className={`fk-provider-stage ${widget ? "fk-provider-widget-stage" : ""}`}>
      {widget ? <div ref={slot} className="fk-provider-widget-slot" /> : provider.embedUrl ? <iframe key={`${provider.url}:${attempt}`} ref={iframe} src={provider.embedUrl + (kind === "vimeo" && start > 0 ? `#t=${start}s` : "")} title={`${title || provider.titleHint} — ${name} player`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onLoad={() => setPhase((current) => current === "error" ? current : "ready")} onError={() => { setPhase("error"); setMessage("The provider preview could not load. Try again or open the original."); }} /> : <div className="embed-fallback"><ExternalLink size={24}/><p>{reason}</p></div>}
      {supported && phase === "loading" && <div className="fk-provider-loading" role="status"><LoaderCircle size={21} className="spin"/><span>Opening {name}…</span></div>}
    </div>
    {message && <div className="fk-provider-status" role={phase === "error" ? "alert" : "status"}><AlertCircle size={15}/><span>{message}</span></div>}
    <div className="fk-provider-footer"><a href={provider.url} target="_blank" rel="noopener noreferrer">Open on {name} <ExternalLink size={13}/></a>{supported && <button type="button" className="text-button" onClick={() => setAttempt((value) => value + 1)} aria-label={`Reload ${name} preview`}><RotateCcw size={13}/> Retry</button>}</div>
    {xMode === "post" && <p className="fk-provider-detail">X supplied a post preview. Video-only playback is unavailable for this post.</p>}
    {kind === "instagram" && <p className="fk-provider-detail">Public posts with embeds enabled can play here. Instagram controls the preview and may require sign-in.</p>}
  </div>;
}

export default ProviderEmbed;
