import "@fontsource-variable/figtree/wght.css";
import { useEffect, useRef, useState } from "react";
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
/** GitHub's mark, drawn in the text color. */
const GitHubIcon = () => <svg viewBox="0 0 16 16" width={17} height={17} fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg>;

/** Takes a link straight into the save dialog. It travels after the #, so it is not sent to a server. */
function TryLink() {
  const [link, setLink] = useState("");
  const open = (event: React.FormEvent) => {
    event.preventDefault();
    const text = link.trim(), url = /^https?:\/\//i.test(text) ? text : "https://" + text;
    window.location.href = appPath("library") + (text ? "#" + new URLSearchParams({ add: url }) : "");
  };
  return <form className="try-link" onSubmit={open}>
    <label className="sr-only" htmlFor="try-link">Video link</label>
    <input id="try-link" inputMode="url" autoComplete="off" spellCheck={false} placeholder="Paste a video link" value={link} onChange={(e) => setLink(e.target.value)} />
    <button className="primary">{link.trim() ? "Save it" : "Open LinkNest"}</button>
  </form>;
}

const features = [
  { clip: "mark", title: "Mark the second, not just the video", text: "Press “Mark this moment” while it plays and give it a name. It sits on the timeline, and one click takes you back.", alt: "Marking a moment in a video and naming it" },
  { clip: "search", title: "Search finds the moment too", text: "Type “dusk” and the Sintel trailer opens at 0:24, where you wrote that. Titles, notes and tags are searched with it.", alt: "Searching for a word and opening the video at the matching moment" },
  { clip: "save", title: "Paste a link, skip the typing", text: "YouTube, Vimeo and TikTok links bring their own title and cover. On other pages, a bookmark button saves what you’re watching.", alt: "Pasting a link, adding a tag and saving it" },
];
const facts = [
  ["Your list stays with you", "Links and notes are saved in your browser, not on our server. We don’t have one."],
  ["Leave whenever you like", "Download everything as a backup, or as bookmarks any browser can read."],
  ["Free, with the code open", "MIT licensed. Use it here, change it, or host your own copy."],
];
export function Landing() {
  const library = appPath("library");
  return <div className="landing">
    <header><a className="brand" href={appPath()} aria-label={brand.name}><Mark small /><Wordmark /></a><nav><a className="text-button" href={brand.repository}><GitHubIcon />GitHub</a><a className="secondary" href={library}>Open library</a></nav></header>
    <main>
      <section className="landing-hero">
        <h1>{brand.tagline.split(/(?<=\.) /).map((line) => <span key={line}>{line} </span>)}</h1>
        <p>{brand.description}</p>
        <div className="landing-actions"><a className="primary" href={library}>Open LinkNest</a><span>Free. No sign-up, nothing to install.</span></div>
      </section>
      <img className="clip" src={appPath("tour/library.webp")} alt="A library with videos to resume, folders and tags" width={1600} height={900} />
      <dl className="landing-sources"><div><dt>Plays inside LinkNest</dt><dd>YouTube, Vimeo, Instagram, TikTok, X, Google Drive, video files and streams</dd></div><div><dt>Saved as a bookmark</dt><dd>Dailymotion, Facebook and any other page</dd></div></dl>
      {features.map((f) => <section className="landing-feature" key={f.clip}><div><h2>{f.title}</h2><p>{f.text}</p></div><Clip name={f.clip} label={f.alt} /></section>)}
      <section className="landing-facts" aria-label="Privacy and license">{facts.map(([title, text]) => <div key={title}><h2>{title}</h2><p>{text}</p></div>)}</section>
      <section className="landing-cta" aria-labelledby="cta-title"><Mark /><div><h2 id="cta-title">Got a video you keep going back to?</h2><p>Save it here and mark the part you need.</p></div><TryLink /></section>
    </main>
    <footer><span>© {new Date().getFullYear()} {brand.name}</span><nav aria-label="Project"><a href={brand.repository + "/blob/main/LICENSE"}>MIT license</a><a href={brand.repository + "/blob/main/NOTICE.md"}>Credits</a><a href={brand.repository + "/issues"}>Report a problem</a></nav></footer>
  </div>;
}
