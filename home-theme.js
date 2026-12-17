(() => {
  "use strict";

  const storageKey = "homepage-theme";
  const root = document.documentElement;
  const preference = window.matchMedia("(prefers-color-scheme: dark)");
  let savedTheme;
  try {
    savedTheme = localStorage.getItem(storageKey);
  } catch {}
  let manualTheme = savedTheme === "light" || savedTheme === "dark";
  root.dataset.theme = manualTheme ? savedTheme : preference.matches ? "dark" : "light";

  document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;

    function updateToggle() {
      const dark = root.dataset.theme === "dark";
      const label = dark ? "Switch to light theme" : "Switch to dark theme";
      toggle.setAttribute("aria-label", label);
      toggle.setAttribute("title", label);
      toggle.setAttribute("aria-pressed", String(dark));
      toggle.hidden = false;
    }

    toggle.addEventListener("click", () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      manualTheme = true;
      try {
        localStorage.setItem(storageKey, root.dataset.theme);
      } catch {}
      updateToggle();
    });

    preference.addEventListener("change", event => {
      if (!manualTheme) {
        root.dataset.theme = event.matches ? "dark" : "light";
        updateToggle();
      }
    });
    updateToggle();
  });
})();
