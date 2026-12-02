// Finishes a build: a real file for each address, and the offline worker's list of files.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";

for (const route of ["library", "library/settings", "settings"]) {
  await mkdir("dist/" + route, { recursive: true });
  await copyFile("dist/index.html", `dist/${route}/index.html`);
  await copyFile("dist/index.html", `dist/${route}.html`);
}
await copyFile("dist/index.html", "dist/404.html");

// The stream player is large and useless without a connection, so it is left out.
const assets = (await readdir("dist/assets")).filter((name) => /\.(js|css|woff2)$/.test(name) && !/^hls-|latin-ext/.test(name)).map((name) => "assets/" + name);
const files = [...assets, "theme.js", "logo.webp", "favicon.png", "manifest.webmanifest"];
const hash = createHash("sha256");
for (const file of ["index.html", ...files]) hash.update(await readFile("dist/" + file));
const worker = await readFile("dist/sw.js", "utf8"), ready = worker.replace('CACHE = "linknest-dev", FILES = []', `CACHE = "linknest-${hash.digest("hex").slice(0, 12)}", FILES = ${JSON.stringify(files)}`);
if (ready === worker) throw new Error("public/sw.js no longer has the line this script fills in.");
await writeFile("dist/sw.js", ready);
