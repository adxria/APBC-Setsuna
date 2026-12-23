// Panel shell: follows the After Effects theme and starts the tools.
(() => {
  const { host, boxView } = globalThis.Setsuna;

  function applyTheme() {
    const rgb = host.background();
    if (!rgb) return;
    const [r, g, b] = rgb;
    document.documentElement.style.setProperty("--bg", `rgb(${r}, ${g}, ${b})`);
    document.documentElement.dataset.theme = 0.299 * r + 0.587 * g + 0.114 * b > 128 ? "light" : "dark";
  }

  applyTheme();
  host.onThemeChange(applyTheme);
  boxView.start();
})();
