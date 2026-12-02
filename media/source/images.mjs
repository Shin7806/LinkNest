// node images.mjs [names]   2400 x 1500 pictures of the real app
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { Take, media, openStudio, repo } from "./studio.mjs";

const out = join(media, "images"), only = process.argv.slice(2), want = (n) => !only.length || only.includes(n);
mkdirSync(out, { recursive: true });
const studio = await openStudio();
const save = async (name, png) => { writeFileSync(join(out, name + ".webp"), await sharp(png).webp({ quality: 90 }).toBuffer()); console.log(name); };
const watch = async (t) => { await t.press_('[aria-label="Play Sintel trailer"]'); await t.run(1); await new Promise((r) => setTimeout(r, 2500)); await t.run(0.4); };
const search = async (t, q) => { await t.key("Control", "k"); await t.rect("[cmdk-input]"); await t.run(0.4); await t.page.keyboard.type(q); await t.run(0.4); };
const focus = (t, s) => t.inside((w, d, x) => d.querySelector(x).focus(), s);
const settings = async (t, section) => { await t.press_('[aria-label="Settings"]'); await t.press_(".settings-nav button", section); await t.run(0.3); };

const wide = { w: 1440, h: 900 }, short = { w: 1440, h: 790 };
const shots = {
  "library-dark": { framed: true }, "library-light": { framed: true, theme: "light" },
  "library-close": async (t) => t.at(844, 400, 1.208),
  "folder-and-tags": async (t) => t.at(0, 0, 2.1),
  "video-cards": async (t) => { await t.press_('[aria-label="All videos"]'); await t.images(); return t.at(650, 418, 1.75); },
  "player": { framed: true, act: watch },
  "player-notes": async (t) => { await watch(t); await t.press_("button", "Mark this moment"); await t.page.keyboard.type("Dragon fills the frame"); await t.run(0.3); return t.on(".notes-panel section", 2.05, { dx: -110, dy: 95 }); },
  "player-timeline": async (t) => { await watch(t); const r = await t.rect(".playback-controls"); return t.at(248 + 400, r.y - 190, 1.8); },
  "player-queue": async (t) => { await watch(t); await t.press_(".segmented button", "Up next"); const r = await t.rect(".player-panel"); return t.at(1440, r.y + 215, 1.65); },
  "search": async (t) => { await search(t, "light"); return t.on(".palette", 1.7, { dy: 20 }); },
  "search-moment": async (t) => { await search(t, "dusk"); const r = await t.rect(".palette"); return t.at(720, r.y + 130, 2); },
  "save": async (t) => { await t.press_(".add-button"); await t.paste("https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=95"); await focus(t, "#video-tags"); await t.page.keyboard.type("animation,"); await focus(t, "#video-note"); await t.page.keyboard.type("Look at how the fur moves in the wind."); await t.run(0.6); return t.on(".modal", 1.36); },
  "filters": async (t) => { await t.press_('[aria-label="All videos"]'); await t.press_(".control", "Filter"); await t.press_(".filter-popup .chip", "#animation"); await t.images(); await t.run(0.4); return t.on(".filter-popup", 2, { dy: 30 }); },
  "backup": async (t) => { await settings(t, "Backup"); return t.on(".settings-content", 1.87, { dy: -150 }); },
  "quick-save": async (t) => { await settings(t, "Quick save"); return t.on(".settings-content", 1.87, { dy: -70 }); },
};
for (const [name, shot] of Object.entries(shots)) if (want(name)) {
  const t = await Take.open(studio, { width: 1600, height: 1000, scale: 1.5, theme: shot.theme, fps: 12, size: name.startsWith("player") ? short : wide });
  await t.run(0.1);
  const act = typeof shot === "function" ? shot : shot.act, cam = act && (await act(t));
  if (shot.framed) { t.bleed = false; t.cam = { x: 720, y: t.size.h / 2, z: 1 }; } else t.cam = cam;
  await t.run(0.6); await save(name, await t.page.screenshot()); await t.page.close();
}
if (want("phone")) {
  const cells = [];
  for (const [i, step] of [null, watch, async (t) => { await t.press_(".mobile-menu"); await t.run(0.6); }].entries()) {
    const t = await Take.open(studio, { width: 560, height: 1000, scale: 1.5, size: { w: 390, h: 844 }, fps: 12 });
    t.bleed = false; t.cam = { x: 195, y: 422, z: 1.05 }; await t.page.evaluate(() => { document.querySelector("#window").style.borderRadius = "44px"; });
    await t.run(0.2); await step?.(t); await t.inside((w, d) => d.activeElement?.blur()); await t.run(0.6);
    cells.push({ input: await sharp(await t.page.screenshot()).extract({ left: 60, top: 0, width: 720, height: 1500 }).toBuffer(), left: 120 + i * 720, top: 0 }); await t.page.close();
  }
  await save("phone", await sharp({ create: { width: 2400, height: 1500, channels: 3, background: "#1b1815" } }).composite(cells).png().toBuffer());
}
if (want("tour")) {
  // The first picture on the landing page.
  const t = await Take.open(studio, { width: 1440, height: 810, scale: 1.25, fps: 12 });
  await t.run(0.5); mkdirSync(join(repo, "public", "tour"), { recursive: true }); writeFileSync(join(repo, "public", "tour", "library.webp"), await sharp(await t.page.screenshot()).webp({ quality: 84 }).toBuffer()); console.log("tour"); await t.page.close();
}
if (want("social")) {
  // 1280 x 640, for link previews and the GitHub social image.
  const t = await Take.open(studio, { width: 1280, height: 640, scale: 2, fps: 12 });
  t.bleed = false; t.cam = { x: 530, y: 415, z: 0.8 }; await t.run(0.4);
  await t.page.evaluate(() => { document.querySelector("#world").style.marginLeft = "330px"; const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;z-index:5;background:linear-gradient(90deg,#1b1815 57%,rgb(27 24 21/0) 63%);color:#f7ecdb;padding:0 64px;display:flex;flex-direction:column;justify-content:center;gap:30px"; d.innerHTML = '<div style="display:flex;align-items:center;gap:20px;font-size:50px;letter-spacing:-.04em"><img src="/linknest-icon-1024.png" width="84" height="84" alt=""><span>Link<b>Nest</b></span></div><p style="width:470px;font-size:45px;line-height:1.1;font-weight:600;letter-spacing:-.035em;text-wrap:balance">A private library for your video links</p>'; document.body.append(d); });
  await new Promise((r) => setTimeout(r, 500));
  const png = await sharp(await t.page.screenshot()).resize(1280).png({ palette: true, quality: 92 }).toBuffer();
  writeFileSync(join(out, "social.png"), png); writeFileSync(join(repo, "public", "social.png"), png); console.log("social"); await t.page.close();
}
await studio.close();
