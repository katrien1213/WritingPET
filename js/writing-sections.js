const writingSections = (() => {
  const STICKER_SPACE_STEP = 0.45;
  const STICKER_SPACE_MAX = 1.8;
  const surface = document.getElementById('writingSurface');
  const plainSpace = writingSpace.adopt(document.getElementById('plainSpace'));
  const sectionList = document.getElementById('writingSections');
  const splitButtons = document.querySelectorAll('[data-split-mode]');
  let mode = null;
  let values = [];
  let expandedIndex = null;
  let getCurrentPlan = () => null;
  let onChange = () => {};

  function getContent() {
    if (!mode) return writingSpace.read(plainSpace);
    return values.filter((value) => value.trim()).join('\n\n');
  }

  function getState() {
    return { mode, sections: mode ? [...values] : [] };
  }

  function sectionCount(plan) {
    if (mode === 'deadline') return daysUntil(plan?.deadline);
    if (mode === 'paragraphs') return Math.max(1, Math.floor(Number(plan?.paragraphCount)) || 1);
    return 0;
  }

  function fitValues(count) {
    if (values.length > count) {
      const kept = values.slice(0, count);
      kept[count - 1] = [kept[count - 1], ...values.slice(count)].filter((value) => value.trim()).join('\n\n');
      values = kept;
    } else {
      values = [...values, ...Array.from({ length: count - values.length }, () => '')];
    }
  }

  // A space holding stickers gets a larger share of its row, and that row a
  // larger share of the page, so the neighbouring spaces give way.
  function applyStickerSpacing() {
    sectionList.querySelectorAll('.writing-section-row').forEach((row) => {
      const weights = [...row.children].map((canvas) => 1 + Math.min(STICKER_SPACE_MAX, canvas.querySelectorAll('.sticker').length * STICKER_SPACE_STEP));
      row.style.gridTemplateColumns = weights.map((weight) => `${weight}fr`).join(' ');
      row.style.flexGrow = String(Math.max(...weights));
    });
  }

  function createCanvas(index) {
    const canvas = document.createElement('section');
    canvas.className = 'writing-canvas';
    const name = mode === 'paragraphs' ? `p${index + 1}` : `d${index + 1}`;
    const head = document.createElement('div');
    head.className = 'writing-canvas-head';
    const label = document.createElement('span');
    label.className = 'writing-canvas-label';
    label.textContent = name;
    const expand = document.createElement('button');
    const expanded = expandedIndex === index;
    const actionLabel = expanded ? `Restore all sections` : `Expand ${name} to the whole writing area`;
    expand.type = 'button';
    expand.className = 'writing-canvas-expand';
    expand.title = actionLabel;
    expand.setAttribute('aria-label', actionLabel);
    expand.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#icon-${expanded ? 'shrink' : 'expand'}"></use></svg>`;
    expand.addEventListener('click', () => {
      expandedIndex = expanded ? null : index;
      render();
    });
    head.append(label, expand);
    const space = writingSpace.create({ value: values[index], label: name, sectionIndex: index });
    space.addEventListener('input', () => {
      values[index] = writingSpace.read(space);
      applyStickerSpacing();
      onChange();
    });
    canvas.append(head, space);
    return canvas;
  }

  function render() {
    const segmented = Boolean(mode);
    surface.classList.toggle('has-sections', segmented);
    sectionList.hidden = !segmented;
    splitButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.splitMode === mode)));
    if (!segmented) return;
    if (expandedIndex !== null && expandedIndex >= values.length) expandedIndex = null;

    const shown = expandedIndex === null ? values.map((unused, index) => index) : [expandedIndex];
    const activeEditor = sectionList.contains(document.activeElement) && document.activeElement.matches('textarea') ? document.activeElement : null;
    const activeIndex = activeEditor ? activeEditor.dataset.sectionIndex : null;
    const activeBlock = activeEditor ? [...activeEditor.closest('.writing-space').querySelectorAll('textarea')].indexOf(activeEditor) : -1;
    const selectionStart = activeEditor?.selectionStart;
    const selectionEnd = activeEditor?.selectionEnd;
    const scrollTop = sectionList.scrollTop;
    const width = Math.max(1, sectionList.clientWidth);
    const height = Math.max(1, sectionList.clientHeight);
    let rowCount = 1;
    let bestScore = Infinity;

    for (let candidateRows = 1; candidateRows <= shown.length; candidateRows += 1) {
      const narrowRows = Math.floor(shown.length / candidateRows);
      const wideRowCount = shown.length % candidateRows;
      const narrowAspect = (width * candidateRows) / (height * narrowRows);
      const wideAspect = wideRowCount
        ? (width * candidateRows) / (height * (narrowRows + 1))
        : narrowAspect;
      const narrowScore = Math.log(narrowAspect / 1.35) ** 2;
      const wideScore = Math.log(wideAspect / 1.35) ** 2;
      const score = ((candidateRows - wideRowCount) * narrowScore + wideRowCount * wideScore) / candidateRows;
      if (score < bestScore) {
        bestScore = score;
        rowCount = candidateRows;
      }
    }

    sectionList.replaceChildren();
    let position = 0;
    const baseColumns = Math.floor(shown.length / rowCount);
    const widerRows = shown.length % rowCount;
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
      const columns = baseColumns + (rowIndex < widerRows ? 1 : 0);
      const row = document.createElement('div');
      row.className = 'writing-section-row';
      for (let column = 0; column < columns; column += 1) {
        row.appendChild(createCanvas(shown[position]));
        position += 1;
      }
      sectionList.appendChild(row);
    }
    applyStickerSpacing();

    sectionList.scrollTop = scrollTop;
    if (activeEditor) {
      const restored = sectionList.querySelectorAll(`[data-section-index="${activeIndex}"]`)[activeBlock];
      restored?.focus({ preventScroll: true });
      if (restored && selectionStart !== undefined) restored.setSelectionRange(selectionStart, selectionEnd);
    }
  }

  function loadPlan(plan) {
    mode = plan?.sectionsMode || null;
    values = Array.isArray(plan?.sections) ? [...plan.sections] : [];
    expandedIndex = null;
    writingSpace.fill(plainSpace, plan?.content || '');
    let changed = false;
    if (mode) {
      if (!values.length) values = [writingSpace.read(plainSpace)];
      const targetCount = sectionCount(plan);
      changed = values.length !== targetCount;
      fitValues(targetCount);
    }
    render();
    if (changed) onChange();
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

  function split(nextMode) {
    const plan = getCurrentPlan();
    if (!plan) return;
    expandedIndex = null;
    if (mode === nextMode) {
      writingSpace.fill(plainSpace, getContent());
      mode = null;
      values = [];
    } else {
      const existingContent = getContent();
      const count = nextMode === 'deadline' ? daysUntil(plan.deadline) : Math.max(1, Math.floor(Number(plan.paragraphCount)) || 1);
      mode = nextMode;
      values = Array.from({ length: count }, () => '');
      values[0] = existingContent;
    }
    render();
    onChange();
  }

  function refreshPlan() {
    const plan = getCurrentPlan();
    if (!mode || !plan) return;
    const targetCount = sectionCount(plan);
    if (values.length === targetCount) return;
    fitValues(targetCount);
    render();
    onChange();
  }

  plainSpace.addEventListener('input', () => onChange());

  let resizeFrame = 0;
  const resizeObserver = new ResizeObserver(() => {
    if (!mode || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      render();
    });
  });
  resizeObserver.observe(sectionList);

  splitButtons.forEach((button) => {
    button.addEventListener('click', () => split(button.dataset.splitMode));
  });

  return {
    init(options) {
      getCurrentPlan = options.getCurrentPlan;
      onChange = options.onChange;
    },
    loadPlan,
    getContent,
    getState,
    refreshPlan,
  };
})();
