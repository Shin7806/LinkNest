// node motion.mjs [names] [--draft | --encode]   --encode remakes the shared versions from existing masters
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { Take, here, media, openStudio, recorder, repo } from "./studio.mjs";

const link = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
async function save(t) {
  await t.run(0.5); await t.point('[aria-label="Add link"]', 0.8); await t.run(0.85); await t.click(); await t.run(0.2);
  t.camera(await t.on(".modal", 1.35), 1.1); await t.run(0.9); await t.paste(link); await t.run(0.2); t.camera(await t.on(".modal", 1.3), 0.6); await t.run(1.1);
  await t.point("#video-tags", 0.6); await t.run(0.65); await t.click(); await t.type("animation"); await t.key("Enter"); await t.run(0.45);
  await t.point(".modal .primary", 0.65, { text: "Save to library" }); await t.run(0.75); await t.click(); await t.images(); await t.run(0.2);
}
async function play(t) {
  await t.point('[aria-label="Play Sintel trailer"]', 0.8); await t.run(0.9); await t.click(); await new Promise((r) => setTimeout(r, 3000)); await t.run(0.8);
}
async function mark(t) {
  t.camera(await t.on(".notes-panel section", 1.75, { dx: -150, dy: 130 }), 1.25); await t.run(0.4);
  await t.point("button", 0.9, { text: "Mark this moment" }); await t.run(1.15); await t.click(); await t.run(0.3);
  await t.type("Dragon fills the frame"); await t.run(0.25); await t.key("Enter"); await t.run(0.8);
}
async function search(t) {
  t.hide(); await t.key("Control", "k"); await t.rect("[cmdk-input]"); await t.run(0.25);
  const r = await t.rect(".palette"); t.camera(t.at(720, r.y + 190, 1.6), 1.1); await t.run(0.8); await t.type("dusk", 0.11); await t.run(1.2); await t.key("Enter"); await new Promise((k) => setTimeout(k, 2500)); await t.run(0.15);
}
const begin = (t) => { t.cam = t.full(); t.veil = 1; t.fade(0); };
const end = async (t) => { t.fade(1); await t.run(0.4); };
const takes = {
  save: async (t) => { begin(t); await save(t); t.camera(t.full(), 1.3); t.hide(0.4); await t.run(0.7); await t.scroll(260, 1.2); await t.run(2.6); await end(t); },
  mark: async (t) => { begin(t); await play(t); await mark(t); await t.point(".moments li:nth-child(2) .moment-time", 0.7); await t.run(0.85); await t.click(); await t.run(0.3); t.camera(t.full(), 1.4); await t.run(2.4); t.hide(); await t.run(0.9); await end(t); },
  search: async (t) => { begin(t); await t.run(0.6); await search(t); t.camera(t.full(), 1.3); await t.run(3.2); await end(t); },
  logo: { size: [1920, 1080], film: async (t) => { await t.card("", 3); } },
  overview: { size: [1920, 1080], film: async (t) => {
    t.bleed = false; t.cam = t.framed(); t.say("Save any video link."); await t.settle(1.2); await t.card("A private library for your video links", 3.6, 0.5);
    await t.run(0.5); await save(t); t.camera(t.framed(), 1.3); t.hide(0.4); await t.run(1.5);
    t.say("Mark the part that matters."); await t.inside((w, d) => d.querySelectorAll('[aria-label="Dismiss message"]').forEach((b) => b.click())); await t.run(1); await t.scroll(0, 0.1); await play(t); await mark(t); t.camera(t.framed(), 1.4); t.hide(0.4); await t.run(1.3);
    await t.inside((w, d) => d.querySelector('[aria-label="Close player"]').click()); await t.run(0.2); t.say("Find it by what you wrote."); await t.run(1.5); await search(t); t.camera(t.framed(), 1.4); await t.run(0.9); t.say("Back at the exact second."); await t.run(2.4);
    await t.card("Free and open source. No account.", 3.6);
  } },
};
const draft = process.argv.includes("--draft"), encode = process.argv.includes("--encode"), only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const out = join(media, "motion"), tour = join(repo, "public", "tour"), work = join(here, ".work"); for (const d of [out, tour, work]) mkdirSync(d, { recursive: true });
const ff = (...a) => execFileSync("ffmpeg", ["-y", "-v", "error", ...a], { stdio: "inherit" });
function share(name, file) {
  if (name !== "overview") ff("-i", file, "-vf", "fps=20,scale=1080:-1:flags=lanczos", "-c:v", "libwebp_anim", "-loop", "0", "-quality", "68", "-compression_level", "3", join(out, name + ".webp"));
  const still = { save: "4.6", mark: "5.4", search: "2.9", overview: "2.4", logo: "2.4" }[name];
  ff("-ss", still, "-i", file, "-frames:v", "1", "-c:v", "libwebp", "-quality", "88", join(out, name + "-poster.webp"));
  if (Array.isArray(takes[name].size)) return;
  ff("-i", file, "-vf", "fps=30,scale=1440:810:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "veryslow", "-crf", "26", "-movflags", "+faststart", join(tour, name + ".mp4"));
  ff("-ss", still, "-i", file, "-frames:v", "1", "-vf", "scale=1440:810:flags=lanczos", "-c:v", "libwebp", "-quality", "80", join(tour, name + ".webp"));
}
const studio = encode ? null : await openStudio();
for (const [name, take] of Object.entries(takes)) if (!only.length || only.includes(name)) {
  const file = join(draft ? work : out, name + ".mp4");
  if (!encode) {
    const began = Date.now(), fps = draft ? 15 : 60, [width, height] = take.size || [1920, 1080], t = await Take.open(studio, { width, height, fps }), film = recorder(file, fps);
    t.write = film.write; await (take.film || take)(t); await film.end(); await t.page.close();
    console.log(name, t.now.toFixed(1) + "s", ((Date.now() - began) / 1000).toFixed(0) + "s to make", (statSync(file).size / 1e6).toFixed(1) + " MB");
  }
  if (!draft) share(name, file);
}
await studio?.close();
