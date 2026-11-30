// Loaded in <head> so the saved theme applies before the first paint.
(() => {
  const STORAGE_KEY = 'writingpet_theme';
  const root = document.documentElement;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  root.dataset.theme = localStorage.getItem(STORAGE_KEY) || (prefersDark ? 'dark' : 'light');

  function syncButton(button) {
    const dark = root.dataset.theme === 'dark';
    const label = dark ? 'Switch to day mode' : 'Switch to dark mode';
    button.querySelector('use').setAttribute('href', dark ? '#icon-sun' : '#icon-moon');
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('themeToggleBtn');
    syncButton(button);
    button.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem(STORAGE_KEY, root.dataset.theme);
      syncButton(button);
    });
  });
})();
