// Applied before first paint so a light library never flashes dark.
try { document.documentElement.dataset.theme = localStorage.getItem("linknest-theme") === "light" ? "light" : "dark"; } catch (e) {}
