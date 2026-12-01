const countdownModule = (() => {
  if (!FEATURES.focusTimer) return { reset() {}, start() {} };
  const STORAGE_KEY = 'writingpet_countdown';
  const display = document.getElementById('countdownDisplay');
  const fill = document.getElementById('countdownFill');
  const bar = document.getElementById('countdownBar');
  const setButton = document.getElementById('setCountdownBtn');
  const toggleButton = document.getElementById('toggleCountdownBtn');
  const resetButton = document.getElementById('resetCountdownBtn');
  const modal = document.getElementById('countdownModal');
  const closeButton = document.getElementById('closeCountdownModalBtn');
  const form = document.getElementById('countdownForm');
  const minutesInput = document.getElementById('countdownMinutesInput');

  let state = { duration: 25 * 60, remaining: 25 * 60, endAt: null };
  let intervalId = null;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Number.isFinite(saved.duration) && Number.isFinite(saved.remaining)) {
      state = saved;
      if (state.endAt) state.remaining = Math.max(0, Math.ceil((state.endAt - Date.now()) / 1000));
      if (state.remaining === 0) state.endAt = null;
    }
  } catch (error) {
    localStorage.removeItem(STORAGE_KEY);
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function render() {
    const remaining = Math.max(0, state.remaining);
    const percent = state.duration ? Math.round((remaining / state.duration) * 100) : 0;
    display.textContent = formatTime(remaining);
    fill.style.width = `${percent}%`;
    bar.setAttribute('aria-valuenow', String(percent));
    toggleButton.textContent = state.endAt ? 'Pause' : 'Start';
  }

  function pause() {
    if (state.endAt) state.remaining = Math.max(0, Math.ceil((state.endAt - Date.now()) / 1000));
    state.endAt = null;
    window.clearInterval(intervalId);
    intervalId = null;
    persist();
    render();
  }

  function tick() {
    state.remaining = Math.max(0, Math.ceil((state.endAt - Date.now()) / 1000));
    if (state.remaining === 0) {
      state.endAt = null;
      window.clearInterval(intervalId);
      intervalId = null;
    }
    persist();
    render();
  }

  function start() {
    if (state.endAt) {
      pause();
      return;
    }
    if (state.remaining === 0) state.remaining = state.duration;
    state.endAt = Date.now() + state.remaining * 1000;
    intervalId = window.setInterval(tick, 250);
    persist();
    render();
  }

  function reset() {
    window.clearInterval(intervalId);
    intervalId = null;
    state.remaining = state.duration;
    state.endAt = null;
    persist();
    render();
  }

  function openSettings() {
    minutesInput.value = String(Math.max(1, Math.ceil(state.duration / 60)));
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    minutesInput.focus();
  }

  function closeSettings() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }

  setButton.addEventListener('click', openSettings);
  closeButton.addEventListener('click', closeSettings);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeSettings();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const minutes = Number(minutesInput.value);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) return;
    window.clearInterval(intervalId);
    intervalId = null;
    state = { duration: minutes * 60, remaining: minutes * 60, endAt: null };
    persist();
    render();
    closeSettings();
  });
  toggleButton.addEventListener('click', start);
  resetButton.addEventListener('click', reset);

  if (state.endAt && state.remaining > 0) intervalId = window.setInterval(tick, 250);
  persist();
  render();

  return { reset, start };
})();
