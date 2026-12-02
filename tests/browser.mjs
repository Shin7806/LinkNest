// npm run test:browser
// Uses the built site in real Chrome, served from a subpath by a plain static host like GitHub Pages.
// Nothing outside this machine is contacted.
import assert from "node:assert/strict";
import { createReadStream, existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import puppeteer from "puppeteer-core";

const base = "/LinkNest/", dist = resolve("dist");
assert.ok(readFileSync(join(dist, "index.html"), "utf8").includes(`src="${base}assets/`), `Build with BASE_PATH=${base} first, or use npm run test:browser.`);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".mp4": "video/mp4", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (!path.startsWith(base) || path.includes("..")) return res.writeHead(404).end();
  // Vercel and others send index.html to the folder. The offline copy has to survive that.
  if (path.endsWith("/index.html")) return res.writeHead(308, { location: path.slice(0, -10) }).end();
  const wanted = join(dist, path.slice(base.length)), file = [wanted, wanted + ".html", join(wanted, "index.html")].find((f) => existsSync(f) && statSync(f).isFile());
  res.writeHead(file ? 200 : 404, { "content-type": types[extname(file || ".html")] || "application/octet-stream" });
  createReadStream(file || join(dist, "404.html")).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`, site = origin + base;
const executablePath = process.env.CHROME_PATH || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
const browser = await puppeteer.launch({ executablePath, headless: true, args: process.env.CI ? ["--no-sandbox"] : [] });
const problems = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(path = "library", size = { width: 1280, height: 800 }) {
  const page = await browser.newPage();
  await page.setViewport(size);
  page.on("pageerror", (e) => problems.push("Page error: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/ERR_FAILED|ERR_INTERNET|ERR_NAME|Failed to load resource|blocked by CORS/.test(m.text())) problems.push("Console: " + m.text()); });
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().startsWith(origin) || /^(data|blob):/.test(r.url()) ? r.continue() : r.abort()));
  await page.goto(site + path);
  return page;
}
const text = (page, selector) => page.$$eval(selector, (all) => all.map((e) => e.textContent.trim()));
const until = async (page, what, fn, ...args) => { try { await page.waitForFunction(fn, { timeout: 15000 }, ...args); } catch { throw new Error("Timed out waiting for: " + what); } };
const press = async (page, label, selector = "button, a, [role=menuitem]") => {
  await until(page, label, (l, s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length && !e.disabled && (e.textContent.trim() === l || e.ariaLabel === l)), label, selector);
  await page.evaluate((l, s) => [...document.querySelectorAll(s)].find((e) => e.getClientRects().length && (e.textContent.trim() === l || e.ariaLabel === l)).click(), label, selector);
};
const titles = (page, expected) => until(page, "videos " + expected.join(", "), (want) => JSON.stringify([...document.querySelectorAll(".card-title")].map((e) => e.textContent).sort()) === JSON.stringify(want), [...expected].sort());
const step = async (name, run) => { await run(); console.log("✔", name); };
let failed = false;
try {
  const page = await open(), other = await open();
  await step("every route opens directly, and unknown ones show the not-found page", async () => {
    for (const [path, status] of [["", 200], ["library", 200], ["library/settings", 200], ["settings", 200], ["manifest.webmanifest", 200], ["sw.js", 200], ["nowhere", 404]]) assert.equal((await fetch(site + path)).status, status, path);
    const manifest = await (await fetch(site + "manifest.webmanifest")).json();
    for (const icon of manifest.icons) assert.equal((await fetch(new URL(icon.src, site))).status, 200, icon.src);
  });
  await step("the main page loads its pictures, and a pasted link opens ready to save", async () => {
    const home = await open("");
    await until(home, "pictures", () => document.images.length > 1 && [...document.images].every((i) => i.complete && i.naturalWidth));
    for (const url of await home.$$eval("video", (all) => all.flatMap((v) => [v.poster, v.querySelector("source").src]))) assert.equal((await fetch(url)).status, 200, url);
    assert.equal(await home.$eval(".landing-hero a", (a) => a.href), site + "library");
    await home.type("#try-link", "youtu.be/aqz-KE-bpKQ?t=95"); await press(home, "Save it");
    await until(home, "the pasted link in the save dialog", () => document.querySelector("#video-links")?.value === "https://youtu.be/aqz-KE-bpKQ?t=95" && !location.hash);
    await home.close();
  });
  await step("pasting links on the page saves them, and another tab shows them", async () => {
    await until(page, "an empty library", () => document.querySelector(".welcome"));
    await page.bringToFront();
    await page.evaluate(() => { document.activeElement.blur(); const data = new DataTransfer(); data.setData("text/plain", "https://example.com/first-film.mp4 and https://youtu.be/aqz-KE-bpKQ?t=95"); document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })); });
    await press(page, "Save to library");
    await titles(page, ["first film", "YouTube video"]);
    await other.bringToFront();
    await titles(other, ["first film", "YouTube video"]);
  });
  await step("details survive a reload, and search finds a moment's video by its note", async () => {
    await page.bringToFront();
    await press(page, "Options for first film"); await press(page, "Edit details");
    await page.waitForSelector("#video-note"); await page.type("#video-note", "Lovely lantern scene"); await page.type("#video-tags", "lighting"); await page.keyboard.press("Enter");
    await press(page, "Save changes"); await until(page, "the tag", () => document.querySelector(".card-tags")?.textContent.includes("#lighting"));
    await page.reload(); await titles(page, ["first film", "YouTube video"]);
    await page.keyboard.down("Control"); await page.keyboard.press("k"); await page.keyboard.up("Control");
    await page.waitForSelector("[cmdk-input]"); await page.type("[cmdk-input]", "lantern");
    await until(page, "one result", () => document.querySelectorAll("[cmdk-item] strong").length === 1 && document.querySelector("[cmdk-item] strong").textContent === "first film");
    await page.keyboard.press("Escape");
  });
  await step("a removed video waits in the trash and comes back with its note", async () => {
    await press(page, "Options for first film"); await press(page, "Move to trash"); await titles(page, ["YouTube video"]);
    await page.goto(site + "library?view=trash"); await press(page, "Restore");
    await page.goto(site + "library"); await titles(page, ["first film", "YouTube video"]);
  });
  await step("a backup can be downloaded, then restored after everything is cleared", async () => {
    const folder = mkdtempSync(join(tmpdir(), "linknest-")), cdp = await page.createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: folder });
    await page.goto(site + "library/settings?tab=storage"); await press(page, "Download backup");
    let file; for (let i = 0; i < 60 && !file; i++) { await wait(100); file = readdirSync(folder).find((f) => f.endsWith(".json")); }
    assert.ok(file, "No backup was downloaded");
    const backup = JSON.parse(readFileSync(join(folder, file), "utf8"));
    assert.equal(backup.videos.find((v) => v.title === "first film").note, "Lovely lantern scene");
    assert.equal(backup.videos.find((v) => v.url.includes("youtube")).startAt, 95);
    writeFileSync(join(folder, "empty.json"), JSON.stringify({ ...backup, videos: [], folders: [], trash: [] }));
    const load = async (name, choice) => { await (await page.$('input[type="file"]')).uploadFile(join(folder, name)); await press(page, choice === "Replace library" ? "Replace" : "Merge"); await press(page, choice); };
    await load("empty.json", "Replace library"); await until(page, "the earlier library to be offered", () => document.body.textContent.includes("Go back to this"));
    await load(file, "Merge backup"); await wait(400);
    await page.goto(site + "library"); await titles(page, ["first film", "YouTube video"]);
  });
  await step("back and forward move between views", async () => {
    await press(page, "Favorites"); await until(page, "Favorites", () => document.querySelector("h1").textContent === "Favorites");
    await page.goBack(); await titles(page, ["first film", "YouTube video"]);
  });
  await step("nothing is wider than a phone screen", async () => {
    const phone = await open("library", { width: 360, height: 740, isMobile: true, hasTouch: true });
    for (const path of ["", "library", "library?view=all", "library/settings?tab=appearance", "library/settings?tab=storage"]) { await phone.goto(site + path); await wait(700); const extra = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.ok(extra <= 1, `${path || "main page"} is ${extra}px too wide`); }
    await phone.close();
  });
  await step("the library opens with no connection, after a single visit", async () => {
    const visit = await browser.newPage();
    await visit.goto(site + "library"); await titles(visit, ["first film", "YouTube video"]); await visit.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await visit.close();
    await new Promise((r) => { server.close(r); server.closeAllConnections(); });
    const offline = await browser.newPage();
    await offline.goto(site + "library"); await titles(offline, ["first film", "YouTube video"]);
    await press(offline, "Add link"); await offline.waitForSelector("#video-links");
    await offline.goto(site + "library/settings?tab=storage"); await until(offline, "settings", () => document.body.textContent.includes("Backup & import"));
  });
  assert.deepEqual([...new Set(problems)], [], "The browser reported errors");
  console.log("✔ no errors in the browser");
} catch (error) {
  failed = true;
  console.error("✖", error.message);
  if (problems.length) console.error([...new Set(problems)].join("\n"));
} finally {
  await browser.close();
  server.close(); server.closeAllConnections();
}
process.exit(failed ? 1 : 0);
