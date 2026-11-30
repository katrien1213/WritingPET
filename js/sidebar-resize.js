(() => {
  const shell = document.querySelector('.app-shell');
  const handle = document.getElementById('sidebarResizer');
  const MIN_WIDTH = 170;
  const MAX_WIDTH = 420;
  const STORAGE_KEY = 'writingpet_sidebar_width';

  function limit(width) {
    const availableMax = Math.min(MAX_WIDTH, window.innerWidth - 360);
    return Math.round(Math.max(MIN_WIDTH, Math.min(availableMax, width)));
  }

  function setWidth(width) {
    const value = limit(width);
    shell.style.setProperty('--sidebar-width', `${value}px`);
    handle.setAttribute('aria-valuenow', String(value));
    localStorage.setItem(STORAGE_KEY, String(value));
  }

  const savedWidth = Number(localStorage.getItem(STORAGE_KEY));
  if (Number.isFinite(savedWidth) && savedWidth > 0) setWidth(savedWidth);

  handle.addEventListener('pointerdown', (event) => {
    if (window.matchMedia('(max-width: 640px)').matches) return;
    event.preventDefault();
    handle.classList.add('dragging');
    document.body.style.userSelect = 'none';
    handle.setPointerCapture(event.pointerId);
  });

  handle.addEventListener('pointermove', (event) => {
    if (handle.hasPointerCapture(event.pointerId)) setWidth(event.clientX);
  });

  function stopResize() {
    handle.classList.remove('dragging');
    document.body.style.userSelect = '';
  }

  handle.addEventListener('pointerup', stopResize);
  handle.addEventListener('pointercancel', stopResize);
  handle.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const currentWidth = parseInt(getComputedStyle(shell).getPropertyValue('--sidebar-width'), 10) || 220;
    setWidth(currentWidth + (event.key === 'ArrowRight' ? 10 : -10));
  });
  window.addEventListener('resize', () => {
    const currentWidth = parseInt(getComputedStyle(shell).getPropertyValue('--sidebar-width'), 10) || 220;
    setWidth(currentWidth);
  });
})();
