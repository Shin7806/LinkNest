import { useEffect, useState } from "react";
import { dailyFact, greeting } from "./daily-facts.mjs";
import type { Library } from "./types";

function today() {
  let storage;
  try { storage = window.localStorage; } catch { /* The fact is then chosen for this page only. */ }
  const now = new Date();
  return { fact: dailyFact(storage, now), greeting: greeting(now.getHours()) };
}
export function Dashboard({ library }: { library: Library }) {
  const [daily, setDaily] = useState(today);
  useEffect(() => {
    const update = () => setDaily(today());
    const timer = setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => { clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);
  return <section className="greeting" aria-label="Welcome">
    <h1>{daily.greeting}, {library.profile.name}</h1>
    {library.settings.showDailyFact !== false && <p>{daily.fact}</p>}
  </section>;
}
