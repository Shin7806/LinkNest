// Runs before the app: a fixed morning, no text caret, and video that moves only when a frame is drawn.
(() => {
  const start = new Date(2026, 2, 4, 9, 41).getTime(), origin = performance.now(), Real = Date;
  window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(start + performance.now() - origin); } static now() { return Math.floor(start + performance.now() - origin); } };
  const media = HTMLMediaElement.prototype;
  Object.defineProperty(media, "paused", { get() { return !this.__on; } });
  media.play = function () { if (!this.__on) { this.__on = true; queueMicrotask(() => { this.dispatchEvent(new Event("play")); this.dispatchEvent(new Event("playing")); }); } return Promise.resolve(); };
  media.pause = function () { if (this.__on) { this.__on = false; this.dispatchEvent(new Event("pause")); } };
  addEventListener("DOMContentLoaded", () => { if (window.top === window) return; const s = document.createElement("style"); s.textContent = ".banner{display:none!important}*{caret-color:transparent!important}html{scrollbar-gutter:auto!important}"; document.head.append(s); });
})();
