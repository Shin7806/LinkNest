/** Every in-app URL goes through here, so the site also works under a repository subpath. */
export const BASE: string = import.meta.env?.BASE_URL || "/";
export const appPath = (path = "") => BASE + path.replace(/^\//, "");
/** The current route without the deployment prefix or surrounding slashes. */
export function currentRoute(pathname = window.location.pathname) {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  return rest.replace(/\.html$/, "").replace(/^\/+|\/+$/g, "");
}

export type Capture = { links: string; title: string };
/**
 * A link handed over by the quick-save button, or by the system share sheet.
 * The button uses the URL fragment, which browsers never send to a server.
 */
export function takeCapture(): Capture | null {
  const { hash, search, pathname } = window.location;
  const fragment = new URLSearchParams(hash.startsWith("#add=") ? hash.slice(1) : "");
  const query = new URLSearchParams(search);
  const shared = [query.get("share_url"), query.get("share_text")].filter(Boolean).join(" ");
  const raw = fragment.get("add") || shared;
  if (!raw) return null;
  let links = [...new Set(raw.match(/https?:\/\/[^\s<>"']+/gi) || [])].slice(0, 50).join("\n").slice(0, 20000);
  const time = Math.floor(Number(fragment.get("t")) || 0);
  if (time > 5 && /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(links)) {
    try {
      const url = new URL(links);
      url.searchParams.set("t", String(time));
      links = url.href;
    } catch { /* Keep the plain link. */ }
  }
  window.history.replaceState(null, "", pathname);
  return links ? { links, title: (query.get("share_title") || "").slice(0, 160) } : null;
}
export const quickSaveScript = () =>
  `javascript:(()=>{const v=document.querySelector('video');window.open('${window.location.origin}${appPath("library")}#'+new URLSearchParams({add:location.href,t:v&&v.currentTime?Math.floor(v.currentTime):0}),'linknest','width=620,height=760')})()`;
