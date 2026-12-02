import { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { brand } from "./brand.mjs";
import { appPath } from "./paths";
import { Mark, Wordmark } from "./ui";

/** A silent clip of the real app. It plays only while visible, and stays a still when motion is reduced. */
function Clip({ name, label }: { name: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void video.play().catch(() => {}); else video.pause(); }, { threshold: 0.35 });
    watch.observe(video);
    return () => watch.disconnect();
  }, []);
  return <video ref={ref} className="clip" muted loop playsInline preload="none" poster={appPath(`tour/${name}.webp`)} aria-label={label} width={1440} height={810}><source src={appPath(`tour/${name}.mp4`)} type="video/mp4" /></video>;
}
const features = [
  { clip: "mark", title: "Mark the part that matters", text: "Press one button while you watch and say what happens there. The moment stays on the timeline, next to your note and tags.", alt: "Marking a moment in a video and naming it" },
  { clip: "search", title: "Search what you wrote, not just titles", text: "Type “dusk” and the video opens at the second you marked. One search covers titles, makers, notes, tags and moments.", alt: "Searching for a word and opening the video at the matching moment" },
  { clip: "save", title: "Save it and get back to what you were doing", text: "Paste anywhere, drop a link on a folder, or use the bookmark button from any site. Titles and covers fill themselves in.", alt: "Pasting a link, adding a tag and saving it" },
];
const facts = [
  ["No account", "Open it and start. There is nothing to sign up for."],
  ["No server", "Your library is stored in your browser. Nobody else can see it, including us."],
  ["No lock-in", "Download a backup or a standard bookmark file whenever you like. The code is open source."],
];
export function Landing() {
  const library = appPath("library");
  return <div className="landing">
    <header><a className="brand" href={appPath()} aria-label={brand.name}><Mark small /><Wordmark /></a><nav><a className="text-button" href={brand.repository}>GitHub</a><a className="secondary" href={library}>Open library</a></nav></header>
    <main>
      <section className="landing-hero">
        <h1>{brand.tagline}</h1>
        <div><p>{brand.description}</p><a className="primary" href={library}>Open your library <ArrowRight size={17} /></a></div>
      </section>
      <img className="clip" src={appPath("tour/library.webp")} alt="A library with videos to resume, folders and tags" width={1600} height={900} />
      <p className="landing-sources">Works with links from YouTube, Vimeo, TikTok, Instagram, X, Google Drive, and direct video files and streams.</p>
      {features.map((f) => <section className="landing-feature" key={f.clip}><div><h2>{f.title}</h2><p>{f.text}</p></div><Clip name={f.clip} label={f.alt} /></section>)}
      <section className="landing-facts" aria-label="Privacy">{facts.map(([title, text]) => <div key={title}><h2>{title}</h2><p>{text}</p></div>)}</section>
      <section className="landing-end"><h2>Start with one video.</h2><a className="primary" href={library}>Open your library <ArrowRight size={17} /></a></section>
    </main>
    <footer><span>{brand.name} saves links, not video files. Videos play from their original source.</span><span>Films shown: © Blender Foundation, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY</a></span></footer>
  </div>;
}
