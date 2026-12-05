// The editor. With a project open it shows one writing space per paragraph
// (from paragraphStore, matched by paragraph id, so reordering carries the text
// along). Without one it shows the single plain space. The V1 split by days
// (FEATURES.deadlineSplit) is kept as its own index-based view.
// The editor is never tiled into a grid of blocks. It shows either
//   - Overview: every paragraph stacked full width on one scrolling page, each
//     growing to fit its text (the Overview button), or
//   - one paragraph filling the writing panel (a click on a progress-bar segment).
const writingSections = (() => {
  const LOCATE_MS = 900;
  const OVERVIEW_KEY = 'writingpet_overview';
  const surface = document.getElementById('writingSurface');
  const plainSpace = writingSpace.adopt(document.getElementById('plainSpace'));
  const sectionList = document.getElementById('writingSections');
  const overviewButton = document.getElementById('overviewBtn');
  const deadlineButton = document.querySelector('[data-split-mode="deadline"]');
  let planId = null;
  let view = 'plain'; // 'plain' | 'paragraphs' | 'deadline'
  let overview = localStorage.getItem(OVERVIEW_KEY) !== '0'; // all paragraphs, unless one was picked
  let focusId = null; // the paragraph shown on its own when not in the overview
  let currentId = null; // the paragraph holding the cursor
  let dayValues = [];
  let renderedIds = '';
  let getCurrentPlan = () => null;
  let onChange = () => {};

  const paragraphs = () => paragraphStore.get(planId)?.paragraphs || [];
  const canvasFor = (key) => sectionList.querySelector(`.writing-canvas[data-key="${CSS.escape(key)}"]`);

  function getContent() {
    if (view === 'paragraphs') return paragraphStore.contentOf(paragraphStore.get(planId));
    if (view === 'deadline') return dayValues.filter((value) => value.trim()).join('\n\n');
    return writingSpace.read(plainSpace);
  }

  function getState() {
    if (view === 'deadline') return { mode: 'deadline', sections: [...dayValues] };
    return { mode: view === 'paragraphs' ? 'paragraphs' : null, sections: [] };
  }

  function items() {
    if (view === 'paragraphs') {
      const list = paragraphs();
      return list.map((paragraph, index) => ({ key: paragraph.id, index, value: paragraph.text, paragraph, count: list.length }));
    }
    return dayValues.map((value, index) => ({ key: `d${index}`, index, value }));
  }

  function fillLabel(label, item) {
    if (view !== 'paragraphs') {
      label.textContent = `d${item.index + 1}`;
      return;
    }
    const intent = item.paragraph.intent.trim();
    const text = document.createElement('span');
    text.className = `canvas-intent${intent ? '' : ' is-placeholder'}`;
    text.textContent = intent || paragraphStore.roleOf(item.index, item.count);
    label.replaceChildren(`P${item.index + 1} · `, text);
    label.title = label.textContent;
  }

  function createCanvas(item) {
    const canvas = document.createElement('section');
    canvas.className = 'writing-canvas';
    canvas.dataset.key = item.key;
    const head = document.createElement('div');
    head.className = 'writing-canvas-head';
    const label = document.createElement('span');
    label.className = 'writing-canvas-label';
    fillLabel(label, item);
    const name = view === 'paragraphs' ? `P${item.index + 1}` : `d${item.index + 1}`;
    head.append(label);
    const space = writingSpace.create({ value: item.value, label: name, sectionIndex: item.index });
    space.addEventListener('input', () => {
      const value = writingSpace.read(space);
      if (view === 'paragraphs') {
        paragraphStore.update(planId, (data) => {
          const paragraph = data.paragraphs.find(({ id }) => id === item.key);
          if (paragraph) paragraph.text = value;
        }, 'editor');
      } else {
        dayValues[item.index] = value;
        onChange();
      }
    });
    canvas.append(head, space);
    return canvas;
  }

  function render() {
    const segmented = view !== 'plain';
    surface.classList.toggle('has-sections', segmented);
    sectionList.hidden = !segmented;
    const all = segmented ? items() : [];
    if (view === 'paragraphs' && !all.some(({ key }) => key === focusId)) focusId = all[0]?.key ?? null;
    const single = view === 'paragraphs' && !overview;
    sectionList.classList.toggle('is-overview', segmented && !single);
    if (overviewButton) {
      overviewButton.disabled = view !== 'paragraphs';
      overviewButton.setAttribute('aria-pressed', String(view === 'paragraphs' && overview));
      overviewButton.title = 'Show every paragraph on one scrolling page';
    }
    deadlineButton?.setAttribute('aria-pressed', String(view === 'deadline'));
    renderedIds = '';
    if (!segmented) return;

    if (view === 'paragraphs') renderedIds = all.map(({ key }) => key).join('|');
    const shown = single ? all.filter(({ key }) => key === focusId) : all;

    const activeEditor = sectionList.contains(document.activeElement) && document.activeElement.matches('textarea') ? document.activeElement : null;
    const activeKey = activeEditor?.closest('.writing-canvas')?.dataset.key;
    const activeBlock = activeEditor ? [...activeEditor.closest('.writing-space').querySelectorAll('textarea')].indexOf(activeEditor) : -1;
    const selectionStart = activeEditor?.selectionStart;
    const selectionEnd = activeEditor?.selectionEnd;
    const scrollTop = sectionList.scrollTop;

    sectionList.replaceChildren(...shown.map((item) => {
      const row = document.createElement('div');
      row.className = 'writing-section-row';
      row.appendChild(createCanvas(item));
      return row;
    }));
    sectionList.querySelectorAll('.writing-space').forEach(writingSpace.refresh);

    sectionList.scrollTop = scrollTop;
    if (activeKey !== undefined) {
      const restored = canvasFor(activeKey)?.querySelectorAll('textarea')[activeBlock];
      restored?.focus({ preventScroll: true });
      if (restored && selectionStart !== undefined) restored.setSelectionRange(selectionStart, selectionEnd);
    }
  }

  // Changes made elsewhere (Structure panel, Coach, plan details): redraw when
  // the paragraphs or their text changed, otherwise only refresh the titles.
  function syncFromStore() {
    if (view !== 'paragraphs') return;
    const all = items();
    const ids = all.map(({ key }) => key).join('|');
    const stale = ids !== renderedIds || all.some((item) => {
      const canvas = canvasFor(item.key);
      return canvas && writingSpace.read(canvas.querySelector('.writing-space')) !== item.value;
    });
    if (stale) {
      render();
      return;
    }
    all.forEach((item) => {
      const label = canvasFor(item.key)?.querySelector('.writing-canvas-label');
      if (label) fillLabel(label, item);
    });
  }

  function daysUntil(deadline) {
    if (!deadline) return 1;
    const [year, month, day] = deadline.split('-').map(Number);
    const due = Date.UTC(year, month - 1, day);
    if (!Number.isFinite(due)) return 1;
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(1, Math.ceil((due - today) / 86400000));
  }

  function fitDays(count) {
    if (dayValues.length > count) {
      const kept = dayValues.slice(0, count);
      kept[count - 1] = [kept[count - 1], ...dayValues.slice(count)].filter((value) => value.trim()).join('\n\n');
      dayValues = kept;
    } else {
      dayValues = [...dayValues, ...Array.from({ length: count - dayValues.length }, () => '')];
    }
  }

  function loadPlan(plan) {
    planId = plan ? String(plan.id) : null;
    currentId = null;
    dayValues = [];
    writingSpace.fill(plainSpace, '');
    let changed = false;
    if (!plan) {
      view = 'plain';
    } else if (FEATURES.deadlineSplit && plan.sectionsMode === 'deadline') {
      view = 'deadline';
      dayValues = Array.isArray(plan.sections) && plan.sections.length ? [...plan.sections] : [plan.content || ''];
      const count = daysUntil(plan.deadline);
      changed = dayValues.length !== count;
      fitDays(count);
    } else {
      view = 'paragraphs';
    }
    render();
    if (changed) onChange();
  }

  function enterDeadline() {
    const plan = getCurrentPlan();
    if (!plan) return;
    const content = getContent();
    view = 'deadline';
    dayValues = Array.from({ length: daysUntil(plan.deadline) }, () => '');
    dayValues[0] = content;
    render();
    onChange();
  }

  // Leaving the day split shares the draft out over the paragraphs again.
  function exitDeadline() {
    const content = getContent();
    view = 'paragraphs';
    dayValues = [];
    paragraphStore.setContent(planId, content, 'deadline-exit');
    render();
  }

  function toggleDeadline() {
    if (view === 'deadline') exitDeadline();
    else if (view === 'paragraphs') enterDeadline();
  }

  // Scrolls to a paragraph and puts the cursor at the end of its text.
  function focusParagraph(id) {
    if (paragraphCanvas.isActive()) {
      paragraphCanvas.focusCard(id); // the canvas stands in for the editor
      return;
    }
    if (view !== 'paragraphs' || !paragraphs().some((paragraph) => paragraph.id === id)) return;
    if (!overview && focusId !== id) {
      focusId = id;
      render();
    }
    const canvas = canvasFor(id);
    if (!canvas) return;
    canvas.scrollIntoView({ block: 'start', inline: 'nearest' });
    const blocks = canvas.querySelectorAll('.writing-space > textarea');
    const last = blocks[blocks.length - 1];
    last?.focus({ preventScroll: true });
    last?.setSelectionRange(last.value.length, last.value.length);
    canvas.classList.add('is-located');
    setTimeout(() => canvas.classList.remove('is-located'), LOCATE_MS);
  }

  // From the progress bar: the writing panel shows just this paragraph.
  function showParagraph(id) {
    if (paragraphCanvas.isActive()) {
      paragraphCanvas.focusCard(id);
      return;
    }
    if (view !== 'paragraphs' || !paragraphs().some((paragraph) => paragraph.id === id)) return;
    setOverview(false);
    focusId = id;
    render();
    focusParagraph(id);
  }

  function setOverview(on) {
    overview = on;
    localStorage.setItem(OVERVIEW_KEY, on ? '1' : '0');
  }

  // Overview: every paragraph stacked on one page, keeping the current one in view.
  function showOverview() {
    if (view !== 'paragraphs') return;
    const keep = overview ? null : focusId;
    setOverview(true);
    render();
    const canvas = keep && canvasFor(keep);
    if (canvas) canvas.scrollIntoView({ block: 'start' });
  }

  function setCurrent(id) {
    if (id === currentId) return;
    currentId = id;
    document.dispatchEvent(new CustomEvent('paragraph:focus', { detail: { planId, id } }));
  }

  function currentParagraphId() {
    const list = paragraphs();
    return list.some(({ id }) => id === currentId) ? currentId : list[0]?.id ?? null;
  }

  function refreshPlan() {
    const plan = getCurrentPlan();
    if (view !== 'deadline' || !plan) return;
    const count = daysUntil(plan.deadline);
    if (dayValues.length === count) return;
    fitDays(count);
    render();
    onChange();
  }

  plainSpace.addEventListener('input', () => onChange());
  surface.addEventListener('focusin', (event) => {
    if (view !== 'paragraphs' || !event.target.matches('textarea')) return;
    const key = event.target.closest('.writing-canvas')?.dataset.key;
    if (key) setCurrent(key);
  });
  document.addEventListener('paragraphs:change', ({ detail }) => {
    if (detail.planId === planId && detail.origin !== 'editor') syncFromStore();
  });

  // A narrower page wraps text onto more lines: refit each space's height.
  let resizeFrame = 0;
  let lastWidth = 0;
  new ResizeObserver(() => {
    if (view === 'plain' || resizeFrame || sectionList.clientWidth === lastWidth) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      lastWidth = sectionList.clientWidth;
      sectionList.querySelectorAll('.writing-space').forEach(writingSpace.refresh);
    });
  }).observe(sectionList);

  overviewButton?.addEventListener('click', showOverview);
  deadlineButton?.addEventListener('click', toggleDeadline);

  return {
    init(options) {
      getCurrentPlan = options.getCurrentPlan;
      onChange = options.onChange;
    },
    loadPlan,
    getContent,
    getState,
    refreshPlan,
    focusParagraph,
    showParagraph,
    setCurrent,
    currentParagraphId,
    isDeadlineView: () => view === 'deadline',
  };
})();
