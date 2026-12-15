// Apply saved settings before the first paint. Direct language routes remain authoritative.
try {
  const root = document.documentElement;
  const theme = localStorage.getItem("portfolio-theme");
  if (theme === "light" || theme === "dark") root.dataset.theme = theme;
  if (root.dataset.rootAlias === "true" && localStorage.getItem("portfolio-language") === "en") {
    location.replace("/en/" + location.search + location.hash);
  }
} catch {
  // The page remains usable when the browser disables local storage.
}
