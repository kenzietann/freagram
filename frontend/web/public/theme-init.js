// Applies the saved theme before first paint so the page never flashes the
// wrong colours. Loaded as a blocking external script (the Content Security
// Policy forbids inline scripts). ThemeService keeps the attribute in sync.
(() => {
  try {
    const saved = localStorage.getItem('freagram.theme');
    const theme =
      saved === 'light' || saved === 'dark'
        ? saved
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    document.documentElement.setAttribute('data-theme', theme);
  } catch {
    // Storage can be unavailable (private mode); the CSS media query still applies.
  }
})();
