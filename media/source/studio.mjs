// Films the real app one frame at a time, with real clicks and typing. Time only moves when a frame is drawn.
import { spawn } from "node:child_process";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

export const here = fileURLToPath(new URL(".", import.meta.url)), repo = join(here, "..", ".."), media = join(repo, "media");
export const SIZE = { w: 1440, h: 810 };
const PORT = Number(process.env.PORT) || 4192;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const chrome = process.env.CHROME_PATH || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "/usr/bin/google-chrome";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (x) => Math.min(1, Math.max(0, x)), soft = (x) => ((x = clamp(x)), x * x * x * (x * (x * 6 - 15) + 10));
/** Quick to leave, long to settle. */
const move = (x) => soft(Math.pow(clamp(x), 0.82));

export async function openStudio() {
  const roots = [join(repo, "dist"), here, join(repo, "node_modules/@fontsource-variable/instrument-sans/files"), join(media, "logo")];
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^[\\/]+/, "");
    const file = !path.includes("..") && path !== "sw.js" && roots.flatMap((r) => [join(r, path), join(r, path, "index.html")]).find((f) => existsSync(f) && statSync(f).isFile());
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", protocolTimeout: 600000, args: ["--ignore-gpu-blocklist", "--force_high_performance_gpu", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"] });
  return { browser, close: async () => { await browser.close(); server.close(); } };
}

export class Take {
  static async open(studio, { width = 1920, height = 1080, scale = 1, theme = "dark", size = SIZE, fps = 60, write = null } = {}) {
    const t = new Take(), page = await studio.browser.newPage();
    Object.assign(t, { page, width, height, size, fps, write, now: 0, tweens: [], cam: { x: size.w / 2, y: size.h / 2, z: width / size.w }, cur: { x: size.w * 0.72, y: size.h * 0.72 }, pointer: 0, press: 0, veil: 0, y: 0, text: "", show: 0, bleed: true });
    await page.setViewport({ width, height, deviceScaleFactor: scale });
    page.on("pageerror", (e) => console.error("page:", e.message));
    await page.evaluateOnNewDocument(readFileSync(join(here, "inject.js"), "utf8"));
    await page.goto(`http://127.0.0.1:${PORT}/stage.html`);
    await page.evaluate((light, w, h) => { document.body.classList.toggle("light", light); return stage.open("/library", w, h); }, theme === "light", size.w, size.h);
    await pause(1200);
    await t.inside(async (w, d) => { [...d.querySelectorAll("button")].find((b) => b.textContent.includes("sample videos")).click(); await new Promise((r) => w.setTimeout(r, 1500)); });
    if (theme === "light") { await t.press_('[aria-label="Settings"]'); await t.press_(".settings-nav button", "Appearance"); await t.press_(".theme-options button", "Light"); await t.press_(".settings-back"); }
    await t.images();
    return t;
  }
  inside(fn, ...args) { return this.page.evaluate(`(async()=>{const w=document.querySelector("#app").contentWindow;return (${fn})(w,w.document,...${JSON.stringify(args)})})()`); }
  images() { return this.inside(async (w, d) => { await Promise.race([Promise.all([...d.images].map((i) => i.decode().catch(() => {}))), new Promise((r) => w.setTimeout(r, 3000))]); await d.fonts.ready; }); }
  /** Click something directly, for stills and setup. */
  press_(selector, text = "") { return this.inside(async (w, d, s, x) => { const e = [...d.querySelectorAll(s)].find((n) => n.getClientRects().length && (!x || n.textContent.includes(x))); if (!e) throw new Error("Missing " + s + " " + x); e.click(); await new Promise((r) => w.setTimeout(r, 400)); }, selector, text); }
  async rect(selector, text) { for (let i = 0; i < 60; i++) { const r = await this.page.evaluate((s, x) => stage.find(s, x), selector, text); if (r) return r; await pause(50); } throw new Error(`Not found: ${selector} ${text || ""}`); }
  tween(seconds, step) { this.tweens.push({ from: this.now, seconds, step }); }
  /** Full-frame shots never show past the edge of the app. */
  keep(c) { if (!this.bleed) return c; const w = this.width / c.z / 2, h = this.height / c.z / 2, hold = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v))); return { ...c, x: hold(c.x, w, this.size.w - w), y: hold(c.y, h, this.size.h - h) }; }
  /** zoom 1 shows the app edge to edge. */
  at(x, y, zoom = 1) { return this.keep({ x, y, z: (this.width / this.size.w) * zoom }); }
  full() { return this.at(this.size.w / 2, this.size.h / 2); }
  framed(y = 350) { return { x: this.size.w / 2, y, z: this.width / (this.size.w + 290) }; }
  async on(selector, zoom, { dx = 0, dy = 0, text } = {}) { const r = await this.rect(selector, text); return this.at(r.x + r.w / 2 + dx, r.y + r.h / 2 + dy, zoom); }
  camera(to, seconds = 1.2) { const a = { ...this.cam }; this.tween(seconds, (p) => { const k = move(p); this.cam = { x: a.x + (to.x - a.x) * k, y: a.y + (to.y - a.y) * k, z: a.z * Math.pow(to.z / a.z, k) }; }); }
  async point(selector, seconds = 0.7, { text, ax = 0.5, ay = 0.5 } = {}) {
    const r = await this.rect(selector, text), a = { ...this.cur }, b = { x: r.x + r.w * ax, y: r.y + r.h * ay }, bend = Math.hypot(b.x - a.x, b.y - a.y) * 0.07;
    if (!this.pointer) this.tween(0.25, (p) => { this.pointer = p; });
    this.tween(seconds, (p) => { const k = move(p); this.cur = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * bend }; });
  }
  hide(seconds = 0.25) { this.tween(seconds, (p) => { this.pointer = 1 - p; }); }
  async scroll(to, seconds = 1.2) { const from = this.y; this.tween(seconds, (p) => { this.y = from + (to - from) * move(p); }); }
  fade(to, seconds = 0.35) { const from = this.veil; this.tween(seconds, (p) => { this.veil = from + (to - from) * p; }); }
  say(text) {
    const old = this.text, out = old ? 0.3 : 0;
    if (old) this.tween(0.3, (p) => { if (this.text === old) this.show = 1 - soft(p); });
    this.tween(out + 0.75, (p) => { const k = (p * (out + 0.75) - out) / 0.75; if (k >= 0) { this.text = text; this.show = 1 - Math.pow(1 - clamp(k), 4); } });
  }
  screen() { return [(this.cur.x - this.cam.x) * this.cam.z + this.width / 2, (this.cur.y - this.cam.y) * this.cam.z + this.height / 2]; }
  async click() { this.tween(0.22, (p) => { this.press = Math.sin(p * Math.PI); }); await this.run(0.08); await this.page.mouse.click(...this.screen()); await pause(90); }
  async type(text, each = 0.05) { for (const [i, c] of [...text].entries()) { await this.page.keyboard.type(c); await this.run(each * (1 + 0.35 * Math.sin(i * 12.9898))); } }
  async paste(text, wait = 1800) { await this.page.keyboard.sendCharacter(text); await pause(wait); await this.images(); }
  async key(...keys) { for (const k of keys.slice(0, -1)) await this.page.keyboard.down(k); await this.page.keyboard.press(keys.at(-1)); for (const k of keys.slice(0, -1)) await this.page.keyboard.up(k); await pause(120); }
  async draw() {
    const [x, y] = this.screen();
    if (this.pointer) { await this.page.mouse.move(x, y); this.parked = false; } else if (!this.parked) { await this.page.mouse.move(2, this.height - 2); this.parked = true; }
    await this.page.evaluate((s) => stage.draw(s), { cam: this.cam, x, y, press: this.press, pointer: this.pointer, veil: this.veil, scroll: this.y, text: this.text, show: this.show, now: this.now, dt: 1 / this.fps });
    await this.write?.(await this.page.screenshot({ type: "jpeg", quality: 96, optimizeForSpeed: true }));
  }
  async run(seconds) {
    const until = Math.round((this.now + seconds) * this.fps);
    for (let f = Math.round(this.now * this.fps); f < until; f++) {
      this.now = (f + 1) / this.fps;
      for (const t of [...this.tweens]) { const p = clamp((this.now - t.from) / t.seconds); t.step(p); if (p >= 1) this.tweens.splice(this.tweens.indexOf(t), 1); }
      await this.draw();
    }
  }
  async settle(seconds = 0.4) { const { write } = this; this.write = null; await this.run(seconds); this.write = write; }
  async card(tagline, seconds, out = 0) {
    for (let i = 1; i <= Math.round(seconds * this.fps); i++) { const t = i / this.fps; this.now += 1 / this.fps; await this.page.evaluate((o) => stage.card(o), { tagline, t, out: out ? soft((t - seconds + out) / out) : 0 }); await this.write?.(await this.page.screenshot({ type: "jpeg", quality: 96, optimizeForSpeed: true })); }
    if (out) await this.page.evaluate(() => stage.card(null));
  }
}
/** ffmpeg fed with one image per frame. */
export function recorder(file, fps) {
  const child = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-", "-vf", "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p", "-color_range", "tv", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-map_metadata", "-1", "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((ok, fail) => child.on("exit", (code) => (code ? fail(new Error("ffmpeg " + code)) : ok())));
  return { write: (b) => new Promise((r) => (child.stdin.write(b) ? r() : child.stdin.once("drain", r))), end: () => { child.stdin.end(); return done; } };
}
