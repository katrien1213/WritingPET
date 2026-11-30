(() => {
  const appShell = document.querySelector('.app-shell');
  const toggleButton = document.getElementById('toggleEditorViewBtn');

  function setFocusMode(enabled) {
    appShell.classList.toggle('focus-mode', enabled);
    const label = enabled ? 'Show sidebar' : 'Expand writing area';
    toggleButton.setAttribute('aria-label', label);
    toggleButton.setAttribute('title', label);
  }

  toggleButton.addEventListener('click', () => {
    setFocusMode(!appShell.classList.contains('focus-mode'));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && appShell.classList.contains('focus-mode')) {
      setFocusMode(false);
    }
  });
})();
