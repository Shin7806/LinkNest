import { brand } from "./brand.mjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { appPath, currentRoute } from "./paths";

const sections = new Set(["profile", "appearance", "history", "shortcuts", "capture", "storage", "sync"]);
const isSettings = () => /^(?:library\/)?settings$/.test(currentRoute());
function currentTab() {
  if (!isSettings()) return null;
  const tab = new URLSearchParams(window.location.search).get("tab") || "profile";
  return sections.has(tab) ? tab : "profile";
}
const here = () => window.location.pathname + window.location.search + window.location.hash;

export function useSettingsRoute() {
  const [tab, setTab] = useState<string | null>(currentTab);
  const returnURL = useRef(isSettings() ? appPath("library") : here());
  useEffect(() => {
    const pop = () => setTab(currentTab());
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (!tab) return;
    const title = document.title;
    document.title = "Settings · " + brand.name;
    requestAnimationFrame(() => document.getElementById("settings-page-title")?.focus());
    return () => { document.title = title; };
  }, [Boolean(tab)]);
  const open = useCallback((section = "profile") => {
    const next = sections.has(section) ? section : "profile", url = appPath("library/settings") + "?tab=" + next;
    if (isSettings()) window.history.replaceState(null, "", url);
    else {
      returnURL.current = here();
      window.history.pushState(null, "", url);
    }
    setTab(next);
  }, []);
  const close = useCallback(() => {
    if (isSettings()) window.history.replaceState(null, "", returnURL.current);
    setTab(null);
  }, []);
  return { settingsTab: tab, openSettings: open, closeSettings: close };
}
