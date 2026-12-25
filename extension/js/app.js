// Panel shell: follows the After Effects theme and switches between the tools.
(() => {
  const { host, boxView, parallaxView } = globalThis.Setsuna;
  const screens = document.querySelectorAll("main");

  function applyTheme() {
    const rgb = host.background();
    if (!rgb) return;
    const [r, g, b] = rgb;
    document.documentElement.style.setProperty("--bg", `rgb(${r}, ${g}, ${b})`);
    document.documentElement.dataset.theme = 0.299 * r + 0.587 * g + 0.114 * b > 128 ? "light" : "dark";
  }

  // Tools keep running and keep what was entered while another screen shows.
  function open(id) {
    if (id === "parallax") parallaxView.open();
    for (const screen of screens) screen.hidden = screen.id !== id;
  }

  applyTheme();
  host.onThemeChange(applyTheme);
  boxView.start();
  parallaxView.start();
  for (const button of document.querySelectorAll("[data-open]")) {
    button.addEventListener("click", () => open(button.dataset.open));
  }
})();
