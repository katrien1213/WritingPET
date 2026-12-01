// The paragraph plan and the knowledge map. Either can be on screen in more
// than one place (a panel and the setup guide), so everything lives in
// localStorage and each view redraws from there.
const workbench = (() => {
  const MAP_KEY = 'writingpet_knowledge_map';
  const DEFAULT_THOUGHTS = ['A question worth following', 'A detail from a source', 'An unexpected connection'];
  const MAX_PARAGRAPH_ROWS = 20; // the setup form's limit
  const MIN_WEIGHT = 1;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function readList(key, fallback) {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      return Array.isArray(saved) ? saved : fallback;
    } catch (error) {
      localStorage.removeItem(key);
      return fallback;
    }
  }

  // Knowledge map

  function nodePosition(index) {
    return {
      x: index === 0 ? 50 : index % 2 ? 22 : 78,
      y: (index === 0 ? 20 : 72 + Math.floor((index - 1) / 2) * 40) * 1.4,
    };
  }

  // The first two thoughts branch from the root; later ones extend the branch
  // on their side, so a link never has to cross another thought's label.
  const parentIndex = (index) => (index <= 2 ? 0 : index - 2);

  function createNode(thought, { x, y }) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'mind-node';
    node.draggable = true;
    node.dataset.thought = thought;
    node.style.setProperty('--node-x', `${x}%`);
    node.style.setProperty('--node-y', `${y}px`);
    node.textContent = thought;
    return node;
  }

  function createLink(parent, point) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', String(parent.x * 2));
    line.setAttribute('y1', String(parent.y + 36)); // below the parent's two-line label
    line.setAttribute('x2', String(point.x * 2));
    line.setAttribute('y2', String(point.y - 8));
    return line;
  }

  function drawMap(graph) {
    const thoughts = readList(MAP_KEY, DEFAULT_THOUGHTS);
    const points = thoughts.map((thought, index) => nodePosition(index));
    const height = Math.max(140, ...points.map((point) => point.y + 34));
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('mindmap-links');
    svg.setAttribute('viewBox', `0 0 200 ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(...points.slice(1).map((point, offset) => createLink(points[parentIndex(offset + 1)], point)));
    graph.style.height = `${height}px`;
    graph.replaceChildren(svg, ...thoughts.map((thought, index) => createNode(thought, points[index])));
  }

  function addThought(text) {
    localStorage.setItem(MAP_KEY, JSON.stringify([...readList(MAP_KEY, DEFAULT_THOUGHTS), text]));
    document.querySelectorAll('.mindmap-nodes').forEach(drawMap);
  }

  function mapSection() {
    const section = document.createElement('div');
    section.className = 'mindmap-panel';
    section.innerHTML = `
      <div class="dock-subhead"><span>Map of thoughts</span><button class="text-button" type="button">＋ Thought</button></div>
      <div class="mindmap-nodes" role="region" aria-label="Knowledge mind map"></div>
      <div class="drop-hint">Drag a thought into writing</div>
    `;
    const graph = section.querySelector('.mindmap-nodes');
    section.querySelector('button').addEventListener('click', () => {
      const thought = window.prompt('Add a thought to your inspiration map');
      if (thought?.trim()) addThought(thought.trim());
    });
    graph.addEventListener('dragstart', (event) => {
      const node = event.target.closest('.mind-node');
      if (node) event.dataTransfer.setData('text/plain', node.dataset.thought);
    });
    drawMap(graph);
    return section;
  }

  // Paragraph plan

  function activePlan() {
    const id = storage.getActivePlanId();
    return storage.getPlans().find((plan) => String(plan.id) === String(id));
  }

  function rowCount(plan) {
    return Math.min(MAX_PARAGRAPH_ROWS, Math.max(0, Number(plan?.paragraphCount) || 0));
  }

  const structureKey = (plan) => `writingpet_structure_${plan.id}`;

  // Splits total into whole numbers in proportion to shares, always summing to
  // total. Ties go to later items, so an introduction never gets the extra point.
  function apportion(shares, total) {
    const sum = shares.reduce((acc, share) => acc + share, 0);
    const exact = shares.map((share) => (sum ? (share / sum) * total : total / shares.length));
    const whole = exact.map(Math.floor);
    const left = total - whole.reduce((acc, value) => acc + value, 0);
    exact
      .map((value, index) => ({ index, remainder: value - whole[index] }))
      .sort((a, b) => b.remainder - a.remainder || b.index - a.index)
      .slice(0, left)
      .forEach(({ index }) => { whole[index] += 1; });
    return whole;
  }

  // An opening and closing paragraph carry half the weight of a body paragraph.
  function defaultWeights(count) {
    return apportion(Array.from({ length: count }, (unused, index) => (index === 0 || (index === count - 1 && count > 2) ? 1 : 2)), 100);
  }

  // Others shrink or grow in proportion to where they stood when the drag began.
  function rebalanced(baseline, index, value) {
    const others = baseline.filter((unused, position) => position !== index);
    const shares = apportion(others.map((weight) => Math.max(0, weight - MIN_WEIGHT)), 100 - value - others.length * MIN_WEIGHT);
    let next = 0;
    return baseline.map((unused, position) => {
      if (position === index) return value;
      next += 1;
      return MIN_WEIGHT + shares[next - 1];
    });
  }

  // Weights saved before the sliders were text and need not total 100, so
  // only numeric sets that add up are kept.
  function savedWeights(saved, count) {
    const valid = saved.length === count
      && saved.every(({ weight }) => typeof weight === 'number')
      && saved.reduce((sum, { weight }) => sum + weight, 0) === 100;
    return valid ? saved.map(({ weight }) => weight) : defaultWeights(count);
  }

  function readRows(plan, count) {
    const saved = readList(structureKey(plan), []);
    const weights = savedWeights(saved, count);
    return Array.from({ length: count }, (unused, index) => ({ focus: saved[index]?.focus || '', weight: weights[index] }));
  }

  function createRow({ focus, weight }, index, { length: count }) {
    const row = document.createElement('div');
    row.className = 'structure-task';
    row.draggable = true;
    row.innerHTML = `<span class="task-grip">⠿</span><span class="task-number">${String(index + 1).padStart(2, '0')}</span><input class="task-focus" aria-label="Paragraph ${index + 1} focus" placeholder="What will paragraph ${index + 1} contain?" /><output class="task-weight"></output><input class="task-slider" type="range" min="${MIN_WEIGHT}" max="${100 - (count - 1) * MIN_WEIGHT}" aria-label="Paragraph ${index + 1} weight percentage"${count === 1 ? ' disabled' : ''} />`;
    row.querySelector('.task-focus').value = focus;
    setRowWeight(row, weight);
    return row;
  }

  function setRowWeight(row, weight) {
    const slider = row.querySelector('.task-slider');
    slider.value = weight;
    slider.style.setProperty('--fill', `${((weight - slider.min) / Math.max(1, slider.max - slider.min)) * 100}%`);
    row.querySelector('.task-weight').textContent = `${weight}%`;
  }

  function drawStructure(list) {
    const plan = activePlan();
    const count = rowCount(plan);
    list.dataset.drawnFor = `${plan?.id}:${count}`;
    if (!count) {
      list.innerHTML = '<div class="empty-hint">Set a goal to sketch your paragraphs.</div>';
      return;
    }
    list.replaceChildren(...readRows(plan, count).map(createRow));
  }

  const structureLists = () => [...document.querySelectorAll('.structure-tasks')];

  // Runs on every keystroke in the editor, so it only redraws when the plan or
  // its paragraph count changed. Redrawing always would drop focus from a row.
  function syncStructure() {
    const plan = activePlan();
    structureLists()
      .filter((list) => list.dataset.drawnFor !== `${plan?.id}:${rowCount(plan)}`)
      .forEach(drawStructure);
  }

  function saveStructure(list) {
    const plan = activePlan();
    if (!plan) return;
    const rows = [...list.querySelectorAll('.structure-task')].map((row) => ({
      focus: row.querySelector('.task-focus').value,
      weight: Number(row.querySelector('.task-slider').value),
    }));
    localStorage.setItem(structureKey(plan), JSON.stringify(rows));
    structureLists().filter((other) => other !== list).forEach(drawStructure);
    drawGoalSegments();
  }

  function resetWeights(list) {
    const rows = [...list.querySelectorAll('.structure-task')];
    if (!rows.length) return;
    const weights = defaultWeights(rows.length);
    rows.forEach((row, index) => setRowWeight(row, weights[index]));
    saveStructure(list);
  }

  // Whether a paragraph is finished comes from its share of the word target.
  // Split into paragraphs, each is judged alone, so they can finish in any
  // order. Otherwise only the running total is known, so they finish in order.
  function paragraphProgress(plan) {
    const count = rowCount(plan);
    if (!count || !plan.targetWords) return [];
    const total = countWords(plan.content);
    const byParagraph = plan.sectionsMode === 'paragraphs';
    let weightSoFar = 0;
    return readRows(plan, count).map(({ weight }, index) => {
      const goal = Math.round((plan.targetWords * weight) / 100);
      const reachedBefore = Math.round((plan.targetWords * weightSoFar) / 100);
      weightSoFar += weight;
      const written = byParagraph ? countWords(plan.sections?.[index]) : Math.min(goal, Math.max(0, total - reachedBefore));
      return { weight, done: written >= goal, title: `Paragraph ${index + 1} · ${written.toLocaleString()} / ${goal.toLocaleString()} words` };
    });
  }

  function drawGoalSegments() {
    const page = document.querySelector('.managing-page');
    if (!page) return;
    const segments = paragraphProgress(activePlan());
    const done = segments.filter((segment) => segment.done).length;
    const percent = document.getElementById('progressPercent')?.textContent || '0%';
    const summary = segments.length ? `${done} of ${segments.length} paragraphs` : 'No paragraphs yet';
    page.querySelector('.managing-goal').textContent = `Writing goal complete · ${summary} · ${percent}`;
    segmentBar.draw(page.querySelector('.segment-bar'), segments.length ? segments : [{}], summary);
  }

  function onSliderInput(list, slider, baseline) {
    const rows = [...list.querySelectorAll('.structure-task')];
    const index = rows.indexOf(slider.closest('.structure-task'));
    const value = Math.min(Number(slider.max), Math.max(Number(slider.min), Number(slider.value)));
    rebalanced(baseline, index, value).forEach((weight, position) => setRowWeight(rows[position], weight));
  }

  function structureSection() {
    const section = document.createElement('div');
    section.className = 'structure-panel';
    section.innerHTML = `
      <div class="dock-subhead"><span>Paragraph plan</span><button class="text-button" type="button" title="Back to a shorter introduction and conclusion">Reset</button></div>
      <div class="structure-tasks"></div>
    `;
    const list = section.querySelector('.structure-tasks');
    let dragBaseline = null;
    section.querySelector('button').addEventListener('click', () => resetWeights(list));
    list.addEventListener('input', (event) => {
      if (event.target.matches('.task-slider')) {
        dragBaseline ??= [...list.querySelectorAll('.task-weight')].map((output) => parseInt(output.textContent, 10));
        onSliderInput(list, event.target, dragBaseline);
      }
      saveStructure(list);
    });
    list.addEventListener('change', (event) => {
      if (event.target.matches('.task-slider')) dragBaseline = null;
    });
    // A draggable row would otherwise take over the slider and text selection.
    list.addEventListener('pointerdown', (event) => {
      const row = event.target.closest('.structure-task');
      if (row) row.draggable = !event.target.matches('input');
    });
    list.addEventListener('dragstart', (event) => {
      const row = event.target.closest('.structure-task');
      if (!row) return;
      row.classList.add('dragging');
      const number = Number(row.querySelector('.task-number').textContent);
      event.dataTransfer.setData('text/plain', row.querySelector('.task-focus').value || `Paragraph ${number}`);
    });
    list.addEventListener('dragend', () => list.querySelector('.dragging')?.classList.remove('dragging'));
    list.addEventListener('dragover', (event) => {
      if (event.target.closest('.structure-task')) event.preventDefault();
    });
    list.addEventListener('drop', (event) => {
      event.preventDefault();
      const moving = list.querySelector('.dragging');
      const target = event.target.closest('.structure-task');
      if (!moving || !target || moving === target) return;
      list.insertBefore(moving, target);
      saveStructure(list);
      drawStructure(list); // renumbers the rows
    });
    drawStructure(list);
    return section;
  }

  // Shown inside the setup window once a guiding sticker has been generated.
  function guideDock() {
    const dock = document.createElement('section');
    dock.className = 'inspiration-dock';
    dock.innerHTML = '<div class="dock-heading"><div><span class="eyebrow">WORKBENCH · 01</span><h2>Structure & inspiration</h2></div></div><div class="dock-columns"></div>';
    dock.querySelector('.dock-columns').append(structureSection(), mapSection());
    return dock;
  }

  const managingPage = {
    title: 'Managing panel',
    live: true,

    render(container) {
      let page = container.querySelector('.managing-page');
      if (!page) {
        page = document.createElement('div');
        page.className = 'tool-page managing-page';
        page.innerHTML = '<span class="eyebrow">PROJECT OVERVIEW</span><h3></h3><p class="managing-goal"></p><div class="segment-bar"></div>';
        page.append(structureSection());
        container.replaceChildren(page);
      }
      page.querySelector('h3').textContent = document.getElementById('topicValue')?.textContent || 'No active project';
      syncStructure();
      drawGoalSegments();
    },
  };

  return {
    addThought,
    guideDock,
    managingPage,
    // Weight maths shared with the V2 paragraph store.
    weights: { apportion, rebalanced, defaultWeights, MIN_WEIGHT },
    guideThoughts: () => readList(MAP_KEY, DEFAULT_THOUGHTS),
    clearGuideThoughts: () => localStorage.removeItem(MAP_KEY),
  };
})();
