// Keeps the app itself available offline from the first visit. Your library is in IndexedDB and is never
// cached here; video, thumbnail and provider requests always go to the network.
// The build fills in the release name and the list of files.
const CACHE = "linknest-dev", FILES = [];
const SCOPE = new URL(self.registration.scope), SHELL = new URL("library", SCOPE).href;
// Every address serves the same page. Browsers refuse a saved redirect as a page, so keep only what it led to.
const saveShell = async (cache) => {
  const page = await fetch(SHELL);
  if (!page.ok) throw new Error("The page could not be saved for offline use.");
  await cache.put(SHELL, new Response(await page.blob(), { headers: page.headers }));
};

self.addEventListener("install", (event) => event.waitUntil(
  caches.open(CACHE).then((cache) => Promise.all([saveShell(cache), cache.addAll(FILES.map((file) => new URL(file, SCOPE).href))])).then(() => self.skipWaiting()),
));
self.addEventListener("activate", (event) => event.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("linknest-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
));
self.addEventListener("fetch", (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname) || request.headers.has("range")) return;
  // Pages come from the network first, so a new release is picked up straight away.
  if (request.mode === "navigate") return event.respondWith(fetch(request).catch(() => caches.match(SHELL).then((page) => page || Response.error())));
  // Everything else in the list belongs to this release and does not change.
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(request, { ignoreVary: true })).then((saved) => saved || fetch(request)));
});
