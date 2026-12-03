const floatingPanels = (() => {
  const MIN_WIDTH = 180;
  const MIN_HEIGHT = 120;
  const DRAG_THRESHOLD = 4;
  const CASCADE_STEP = 26;
  const DOCK_KEY = 'writingpet_docked_panels';
  const MIN_DOCK_HEIGHT = 80;
  const MAX_DOCK_HEIGHT = 1200;
  const DOCK_HEIGHT_STEP = 16;
  const PROJECT_KEY = 'writingpet_panel_projects';
  const EDGES = ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw'];
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;

  const layer = document.getElementById('floatingPanelLayer');
  const dockList = document.getElementById('dockedPanels');
  const sidebar = document.querySelector('.sidebar');
  const panels = new Map();
  let pages = {};
  let topZ = 1;

  function readProjectChoices() {
    try {
      return JSON.parse(localStorage.getItem(PROJECT_KEY)) || {};
    } catch (error) {
      localStorage.removeItem(PROJECT_KEY);
      return {};
    }
  }

  // A chosen project that has since been deleted falls back to the open one.
  function projectFor(panel) {
    const chosen = storage.getPlans().some((plan) => String(plan.id) === panel.chosenProject);
    return panel.page.projectScoped && chosen ? panel.chosenProject : storage.getActivePlanId();
  }

  function renderPanel(panel) {
    panel.renderedProject = projectFor(panel);
    panel.page.render(panel.body, panel.renderedProject);
  }

  function refreshProjectPicker({ el, chosenProject }) {
    const picker = el.querySelector('.float-panel-project select');
    if (!picker) return;
    const plans = storage.getPlans();
    const open = plans.find((plan) => String(plan.id) === storage.getActivePlanId());
    const options = [
      ['', open ? `Open project: ${open.topic || 'Untitled writing'}` : 'No project open'],
      ...plans.map((plan) => [String(plan.id), plan.topic || 'Untitled writing']),
    ];
    picker.replaceChildren(...options.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
    picker.value = options.some(([value]) => value === chosenProject) ? chosenProject : '';
  }

  function clampRect({ x, y, w, h }) {
    const width = Math.min(w, window.innerWidth);
    const height = Math.min(h, window.innerHeight);
    return {
      x: Math.max(0, Math.min(window.innerWidth - width, x)),
      y: Math.max(0, Math.min(window.innerHeight - height, y)),
      w: width,
      h: height,
    };
  }

  // A page may ask for a larger first size with `size: { w, h }`.
  function defaultRect(page) {
    const floating = [...panels.values()].filter((panel) => !panel.docked).length;
    const offset = floating * CASCADE_STEP;
    return clampRect({
      x: sidebar.getBoundingClientRect().right + 24 + offset,
      y: 62 + offset,
      w: Math.max(MIN_WIDTH, page?.size?.w || Math.round(window.innerWidth / 4)),
      h: Math.max(MIN_HEIGHT, page?.size?.h || Math.round(window.innerHeight / 3)),
    });
  }

  function overSidebar({ clientX, clientY }) {
    const box = sidebar.getBoundingClientRect();
    return box.width > 0 && clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
  }

  function place(panel) {
    const { style } = panel.el;
    if (panel.docked) {
      ['left', 'top', 'width', 'height', 'z-index'].forEach((property) => style.removeProperty(property));
      if (panel.dockHeight) panel.body.style.height = `${panel.dockHeight}px`;
      return;
    }
    panel.body.style.removeProperty('height');
    const rect = panel.maximized ? { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight } : panel.rect;
    style.left = `${rect.x}px`;
    style.top = `${rect.y}px`;
    style.width = `${rect.w}px`;
    style.height = `${rect.h}px`;
  }

  function render(panel) {
    const { el, docked, collapsed, maximized } = panel;
    el.classList.toggle('is-docked', docked);
    el.classList.toggle('is-collapsed', docked && collapsed);
    el.classList.toggle('is-maximized', !docked && maximized);
    const toggle = el.querySelector('[data-action="toggle"]');
    toggle.textContent = collapsed ? 'Show' : 'Hide';
    toggle.setAttribute('aria-expanded', String(!collapsed));
    const maximize = el.querySelector('[data-action="maximize"]');
    const maximizeLabel = maximized ? 'Restore size' : 'Expand to full screen';
    maximize.innerHTML = icon(maximized ? 'shrink' : 'expand');
    maximize.title = maximizeLabel;
    maximize.setAttribute('aria-label', maximizeLabel);
    place(panel);
  }

  function raise(panel) {
    if (panel.docked) return;
    topZ += 1;
    panel.el.style.zIndex = String(topZ);
  }

  // Records for panels switched off by a feature flag are kept as they are,
  // so turning the flag back on brings the panel back where it was docked.
  function saveDocked() {
    const docked = [...dockList.children].map((el) => {
      const panel = panels.get(el.dataset.panel);
      return { name: panel.name, collapsed: panel.collapsed, height: panel.dockHeight };
    });
    const hidden = loadDocked().filter((entry) => entry && !pages[entry.name]);
    localStorage.setItem(DOCK_KEY, JSON.stringify([...docked, ...hidden]));
  }

  function loadDocked() {
    try {
      const saved = JSON.parse(localStorage.getItem(DOCK_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      localStorage.removeItem(DOCK_KEY);
      return [];
    }
  }

  function dock(panel) {
    panel.docked = true;
    panel.collapsed = false;
    panel.maximized = false;
    dockList.append(panel.el);
    render(panel);
    saveDocked();
  }

  function undock(panel) {
    panel.rect = defaultRect(panel.page);
    panel.docked = false;
    panel.collapsed = false;
    layer.append(panel.el);
    render(panel);
    raise(panel);
    saveDocked();
  }

  function closePanel(panel) {
    panel.el.remove();
    panels.delete(panel.name);
    markButtons(panel.name, false);
  }

  function markButtons(name, open) {
    document.querySelectorAll(`[data-tool-page="${name}"]`).forEach((button) => button.setAttribute('aria-expanded', String(open)));
  }

  // Listens on window, not with pointer capture: moving a panel between the
  // layer and the dock re-parents its element, which would release a capture.
  function trackPointer(onMove, onEnd) {
    function finish(event) {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('panel-dragging');
      onEnd?.(event);
    }
    document.body.classList.add('panel-dragging');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  function setDockHighlight(panel, active) {
    sidebar.classList.toggle('dock-target', active);
    panel.el.classList.toggle('over-dock', active);
  }

  function startMove(panel, down) {
    const startX = down.clientX;
    const startY = down.clientY;
    let grabX = startX - panel.rect.x;
    let grabY = startY - panel.rect.y;
    let moved = false;

    trackPointer((event) => {
      if (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) < DRAG_THRESHOLD) return;
      moved = true;
      if (panel.docked) {
        if (overSidebar(event)) return;
        undock(panel);
        grabX = panel.rect.w / 2;
        grabY = 16;
      }
      if (panel.maximized) {
        panel.maximized = false;
        render(panel);
        grabX = panel.rect.w / 2;
        grabY = 16;
      }
      setDockHighlight(panel, overSidebar(event));
      panel.rect = clampRect({ ...panel.rect, x: event.clientX - grabX, y: event.clientY - grabY });
      place(panel);
    }, (event) => {
      setDockHighlight(panel, false);
      if (moved && event.type === 'pointerup' && !panel.docked && overSidebar(event)) dock(panel);
    });
  }

  function startResize(panel, down, edge) {
    if (panel.maximized) {
      panel.rect = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
      panel.maximized = false;
      render(panel);
    }
    const start = { left: panel.rect.x, top: panel.rect.y, right: panel.rect.x + panel.rect.w, bottom: panel.rect.y + panel.rect.h };

    trackPointer((event) => {
      const dx = event.clientX - down.clientX;
      const dy = event.clientY - down.clientY;
      let { left, top, right, bottom } = start;
      if (edge.includes('e')) right = Math.min(window.innerWidth, Math.max(left + MIN_WIDTH, right + dx));
      if (edge.includes('w')) left = Math.max(0, Math.min(right - MIN_WIDTH, left + dx));
      if (edge.includes('s')) bottom = Math.min(window.innerHeight, Math.max(top + MIN_HEIGHT, bottom + dy));
      if (edge.includes('n')) top = Math.max(0, Math.min(bottom - MIN_HEIGHT, top + dy));
      panel.rect = { x: left, y: top, w: right - left, h: bottom - top };
      place(panel);
    });
  }

  function setDockHeight(panel, height) {
    panel.dockHeight = Math.min(MAX_DOCK_HEIGHT, Math.max(MIN_DOCK_HEIGHT, Math.round(height)));
    place(panel);
  }

  function startDockResize(panel, down) {
    const startHeight = panel.body.getBoundingClientRect().height;
    trackPointer((event) => setDockHeight(panel, startHeight + event.clientY - down.clientY), saveDocked);
  }

  function handleAction(panel, action) {
    if (action === 'close') closePanel(panel);
    if (action === 'dock') dock(panel);
    if (action === 'float') undock(panel);
    if (action === 'maximize') {
      panel.maximized = !panel.maximized;
      render(panel);
    }
    if (action === 'toggle') {
      panel.collapsed = !panel.collapsed;
      render(panel);
      saveDocked();
    }
  }

  function createPanel(name, { docked = false, collapsed = false, dockHeight = null } = {}) {
    const page = pages[name];
    const el = document.createElement('section');
    el.className = 'float-panel';
    el.dataset.panel = name;
    el.tabIndex = -1;
    el.setAttribute('aria-label', page.title);
    el.innerHTML = `
      <header class="float-panel-head">
        <h2 class="float-panel-title"></h2>
        ${page.renderHeader ? '<div class="float-panel-head-extra"></div>' : ''}
        <div class="float-panel-actions">
          <button type="button" data-action="dock" aria-label="Dock to sidebar" title="Dock to sidebar">${icon('dock')}</button>
          <button type="button" data-action="maximize"></button>
          <button type="button" data-action="close" aria-label="Close panel" title="Close">${icon('close')}</button>
          <button type="button" data-action="float" aria-label="Float panel" title="Float panel">${icon('float')}</button>
          <button type="button" class="text-button" data-action="toggle"></button>
        </div>
      </header>
      ${page.projectScoped ? '<label class="float-panel-project"><span>Project</span><select aria-label="Project this panel belongs to"></select></label>' : ''}
      <div class="float-panel-body"></div>
      <div class="dock-resize" role="separator" aria-orientation="horizontal" aria-label="Resize panel height" title="Drag to resize" tabindex="0"></div>
      ${EDGES.map((edge) => `<span class="float-panel-handle" data-edge="${edge}"></span>`).join('')}
    `;
    el.querySelector('.float-panel-title').textContent = page.title;
    const body = el.querySelector('.float-panel-body');
    const chosenProject = String(readProjectChoices()[name] || '');
    const panel = { name, page, el, body, docked, collapsed, dockHeight, maximized: false, rect: defaultRect(page), chosenProject };

    el.addEventListener('pointerdown', (event) => {
      raise(panel);
      if (event.button !== 0 || event.target.closest('button, select')) return;
      if (event.target.closest('.dock-resize')) {
        event.preventDefault();
        startDockResize(panel, event);
        return;
      }
      const handle = event.target.closest('[data-edge]');
      if (handle) startResize(panel, event, handle.dataset.edge);
      else if (event.target.closest('.float-panel-head')) startMove(panel, event);
    });
    el.querySelector('.dock-resize').addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      setDockHeight(panel, panel.body.getBoundingClientRect().height + (event.key === 'ArrowDown' ? DOCK_HEIGHT_STEP : -DOCK_HEIGHT_STEP));
      saveDocked();
    });
    el.querySelector('.float-panel-actions').addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (button) handleAction(panel, button.dataset.action);
    });

    el.querySelector('.float-panel-project select')?.addEventListener('change', (event) => {
      panel.chosenProject = event.target.value;
      localStorage.setItem(PROJECT_KEY, JSON.stringify({ ...readProjectChoices(), [name]: panel.chosenProject }));
      renderPanel(panel);
    });

    panels.set(name, panel);
    (docked ? dockList : layer).append(el);
    refreshProjectPicker(panel);
    if (page.renderHeader) page.renderHeader(el.querySelector('.float-panel-head-extra'));
    renderPanel(panel);
    render(panel);
    markButtons(name, true);
    return panel;
  }

  function open(name) {
    if (!pages[name]) return;
    const existing = panels.get(name);
    if (!existing) {
      const panel = createPanel(name);
      raise(panel);
      panel.el.focus({ preventScroll: true });
      return;
    }
    if (existing.docked) {
      existing.collapsed = false;
      render(existing);
      saveDocked();
      existing.el.scrollIntoView({ block: 'nearest' });
    } else {
      raise(existing);
    }
  }

  // Panels stay open across plan switches, so anything keyed to a plan has to
  // re-render or it would keep saving into the previous one.
  function syncToPlan() {
    panels.forEach((panel) => {
      refreshProjectPicker(panel);
      if (panel.page.live || projectFor(panel) !== panel.renderedProject) renderPanel(panel);
    });
  }

  function init(allPages) {
    pages = allPages;
    loadDocked()
      .filter(({ name }) => pages[name] && !panels.has(name))
      .forEach(({ name, collapsed, height }) => createPanel(name, { docked: true, collapsed: Boolean(collapsed), dockHeight: height || null }));
  }

  window.addEventListener('resize', () => {
    panels.forEach((panel) => {
      if (panel.docked) return;
      panel.rect = clampRect(panel.rect);
      place(panel);
    });
  });

  return { init, open, syncToPlan };
})();
