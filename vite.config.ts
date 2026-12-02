import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { brand } from "./src/brand.mjs";

// Only these origins may run script in the page. Everything else a video needs is media or a frame.
const policy = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com https://accounts.google.com https://platform.twitter.com https://cdn.syndication.twimg.com",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com https://platform.twitter.com",
  "img-src 'self' data: blob: https: http:",
  "media-src 'self' blob: https: http:",
  "connect-src 'self' https: http:",
  "frame-src https:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
const contentSecurityPolicy: Plugin = {
  name: "linknest-csp",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" }],
};
const site = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/` : "");
const manifest = JSON.stringify({
  name: brand.name,
  short_name: brand.name,
  description: brand.description,
  id: "./library",
  start_url: "./library",
  scope: "./",
  display: "standalone",
  background_color: "#100f0e",
  theme_color: "#100f0e",
  icons: [
    { src: "./icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "./icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "./icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
  share_target: { action: "./library", method: "GET", params: { title: "share_title", text: "share_text", url: "share_url" } },
}, null, 2);
const naming: Plugin = {
  name: "brand",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => ({
      html: html.replaceAll("%BRAND_DESCRIPTION%", brand.description).replaceAll("%BRAND%", brand.name),
      // Link previews need a full address, so they are added only when the build knows where it will live.
      tags: site ? [
        { tag: "meta", attrs: { property: "og:url", content: site }, injectTo: "head" as const },
        { tag: "meta", attrs: { property: "og:image", content: site + "social.png" }, injectTo: "head" as const },
        { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" }, injectTo: "head" as const },
      ] : [],
    }),
  },
  configureServer: (server) => void server.middlewares.use((req, res, next) => (req.url?.endsWith("/manifest.webmanifest") ? res.setHeader("content-type", "application/manifest+json").end(manifest) : next())),
  generateBundle() { this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source: manifest }); },
};
// Set BASE_PATH=/repository-name/ when the site is served from a subpath.
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  plugins: [react(), naming, contentSecurityPolicy],
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 650 },
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
