import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/instrument-sans/wght.css";
import "./styles/index.css";
import { ErrorBoundary } from "./ErrorBoundary";
import { BASE, currentRoute } from "./paths";

const App = lazy(() => import("./App"));
const Landing = lazy(() => import("./Landing").then((m) => ({ default: m.Landing })));
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Suspense fallback={null}>{currentRoute() === "" ? <Landing /> : <App />}</Suspense>
    </ErrorBoundary>
  </React.StrictMode>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () => void navigator.serviceWorker.register(BASE + "sw.js").catch(() => {}));
