// Structure: the thesis and the paragraphs of the open project, as a list of
// cards or as a tree. Replaces the V1 Article outline, Paragraph plan,
// Managing panel and paragraph split, and edits the same paragraphStore record
// as the editor, so both sides stay in step.
const structurePanel = (() => {
  const VIEW_KEY = 'writingpet_structure_view';
  const STATUS_LABELS = { empty: 'Empty', idea: 'Idea', rough: 'Rough', drafted: 'Drafted', revised: 'Revised' };
  const STATUS_CYCLE = [null, ...paragraphStore.STATUSES]; // null: worked out from the text
  let view = localStorage.getItem(VIEW_KEY) === 'tree' ? 'tree' : 'list';
  let mounted = null; // { container, planId, signature, page }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const findPlan = (planId) => storage.getPlans().find((plan) => String(plan.id) === String(planId));
  const signature = (planId, data) => `${planId}|${view}|${data.paragraphs.map(({ id }) => id).join(',')}`;
  const update = (change) => paragraphStore.update(mounted.planId, change, view === 'tree' ? 'structure-tree' : 'structure');
  const paragraphById = (data, id) => data.paragraphs.find((paragraph) => paragraph.id === id);
  const roleLabel = (index, count) => paragraphStore.roleOf(index, count);

  function confirmRemoval(paragraph, index) {
    if (paragraph.text.trim()) {
      const into = index === 0 ? 'P2' : `P${index}`;
      return window.confirm(`Delete P${index + 1}? Its text will move into ${into}.`);
    }
    if (paragraph.intent.trim() || paragraph.points.some((point) => point.trim())) {
      return window.confirm(`Delete P${index + 1} and its intent and points?`);
    }
    return true;
  }

  // List view

  function createCard(paragraph, index, count) {
    const card = element('div', 'structure-card');
    card.dataset.id = paragraph.id;
    card.draggable = true;
    card.innerHTML = `<span class="task-grip" aria-hidden="true">⠿</span><span class="task-number"></span><input class="task-focus" /><output class="task-weight"></output><input class="task-slider" type="range" min="1" max="${100 - (count - 1)}"${count === 1 ? ' disabled' : ''} /><div class="structure-card-meta"><button class="status-chip" type="button"></button><span class="card-words"></span><span class="card-evidence"></span><button class="card-remove" type="button">×</button></div>`;
    const focus = card.querySelector('.task-focus');
    focus.value = paragraph.intent;
    focus.placeholder = `${roleLabel(index, count)}: what will this paragraph do?`;
    focus.setAttribute('aria-label', `Paragraph ${index + 1} intent`);
    card.querySelector('.task-slider').setAttribute('aria-label', `Paragraph ${index + 1} weight percentage`);
    card.querySelector('.card-remove').setAttribute('aria-label', `Delete paragraph ${index + 1}`);
    card.querySelector('.card-remove').disabled = count === 1;
    return card;
  }

  function fillCard(card, paragraph, index, plan) {
    card.querySelector('.task-number').textContent = String(index + 1).padStart(2, '0');
    const focus = card.querySelector('.task-focus');
    if (document.activeElement !== focus && focus.value !== paragraph.intent) focus.value = paragraph.intent;
    const slider = card.querySelector('.task-slider');
    slider.value = paragraph.weight;
    slider.style.setProperty('--fill', `${((paragraph.weight - slider.min) / Math.max(1, slider.max - slider.min)) * 100}%`);
    card.querySelector('.task-weight').textContent = `${paragraph.weight}%`;
    const chip = card.querySelector('.status-chip');
    chip.dataset.status = paragraph.status;
    chip.classList.toggle('is-auto', !paragraph.statusManual);
    chip.textContent = STATUS_LABELS[paragraph.status];
    chip.title = `Status: ${STATUS_LABELS[paragraph.status]} (${paragraph.statusManual ? 'set by you' : 'from the word count'}). Click to change.`;
    chip.setAttribute('aria-label', chip.title);
    const words = countWords(paragraph.text);
    card.querySelector('.card-words').textContent = `${words.toLocaleString()} / ${paragraphStore.expectedWords(paragraph, plan).toLocaleString()} words`;
    const evidence = paragraph.evidence.length;
    card.querySelector('.card-evidence').textContent = `${evidence} ${evidence === 1 ? 'source' : 'sources'}`;
    card.classList.toggle('is-current', paragraph.id === writingSections.currentParagraphId());
  }

  function bindList(list) {
    let dragBaseline = null;

    list.addEventListener('input', (event) => {
      const card = event.target.closest('.structure-card');
      if (!card) return;
      if (event.target.matches('.task-focus')) {
        update((data) => { paragraphById(data, card.dataset.id).intent = event.target.value; });
      } else if (event.target.matches('.task-slider')) {
        const cards = [...list.querySelectorAll('.structure-card')];
        dragBaseline ??= cards.map((each) => parseInt(each.querySelector('.task-weight').textContent, 10));
        const slider = event.target;
        const value = Math.min(Number(slider.max), Math.max(Number(slider.min), Number(slider.value)));
        const next = workbench.weights.rebalanced(dragBaseline, cards.indexOf(card), value);
        update((data) => { cards.forEach((each, position) => { paragraphById(data, each.dataset.id).weight = next[position]; }); });
      }
    });
    list.addEventListener('change', (event) => {
      if (event.target.matches('.task-slider')) dragBaseline = null;
    });
    list.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.matches('.task-focus')) event.target.blur();
    });

    list.addEventListener('click', (event) => {
      const card = event.target.closest('.structure-card');
      if (!card) return;
      const id = card.dataset.id;
      const data = paragraphStore.get(mounted.planId);
      const index = data.paragraphs.findIndex((paragraph) => paragraph.id === id);
      if (event.target.closest('.status-chip')) {
        update((next) => {
          const paragraph = paragraphById(next, id);
          const position = paragraph.statusManual ? STATUS_CYCLE.indexOf(paragraph.status) : 0;
          const status = STATUS_CYCLE[(position + 1) % STATUS_CYCLE.length];
          paragraph.statusManual = status !== null;
          if (status) paragraph.status = status;
        });
      } else if (event.target.closest('.card-remove')) {
        if (confirmRemoval(data.paragraphs[index], index)) paragraphStore.removeParagraph(mounted.planId, id, 'structure');
      } else if (!event.target.closest('input, button')) {
        writingSections.focusParagraph(id);
      }
    });

    // A draggable card would otherwise take over the slider and text selection.
    list.addEventListener('pointerdown', (event) => {
      const card = event.target.closest('.structure-card');
      if (card) card.draggable = !event.target.matches('input');
    });
    list.addEventListener('dragstart', (event) => {
      const card = event.target.closest('.structure-card');
      if (!card) return;
      card.classList.add('dragging');
      const number = Number(card.querySelector('.task-number').textContent);
      event.dataTransfer.setData('text/plain', card.querySelector('.task-focus').value || `Paragraph ${number}`);
    });
    list.addEventListener('dragend', () => list.querySelector('.dragging')?.classList.remove('dragging'));
    list.addEventListener('dragover', (event) => {
      if (event.target.closest('.structure-card')) event.preventDefault();
    });
    list.addEventListener('drop', (event) => {
      event.preventDefault();
      const moving = list.querySelector('.dragging');
      const target = event.target.closest('.structure-card');
      if (!moving || !target || moving === target) return;
      paragraphStore.move(mounted.planId, moving.dataset.id, target.dataset.id, 'structure');
    });
  }

  function drawList(body, data) {
    const list = element('div', 'structure-cards');
    const count = data.paragraphs.length;
    list.append(...data.paragraphs.map((paragraph, index) => createCard(paragraph, index, count)));
    bindList(list);
    body.replaceChildren(list);
  }

  // Tree view: thesis → paragraph intents → points, saved to the same record.

  function toTree(data) {
    return {
      text: data.thesis,
      children: data.paragraphs.map((paragraph) => ({
        id: paragraph.id,
        text: paragraph.intent,
        children: paragraph.points.map((point) => ({ text: point, children: [] })),
      })),
    };
  }

  function drawTree(body, data) {
    const planId = mounted.planId;
    articleOutlinePage.mountTree(body, {
      root: toTree(data),
      maxDepth: 2,
      save: (root) => paragraphStore.restructure(planId, root, 'structure-tree'),
      canAdd: (parent, depth) => depth !== 0 || parent.children.length < paragraphStore.MAX_PARAGRAPHS,
      confirmRemove: (node, parent, depth) => {
        if (depth !== 1) return true;
        if (parent.children.length <= 1) return false;
        const current = paragraphStore.get(planId);
        const index = current.paragraphs.findIndex((paragraph) => paragraph.id === node.id);
        return index === -1 ? true : confirmRemoval(current.paragraphs[index], index);
      },
      placeholder: (depth, index, count) => {
        if (depth === 0) return 'Thesis: what is this piece arguing?';
        if (depth === 1) return `P${index + 1} · ${roleLabel(index, count)}`;
        return 'Point';
      },
    });
  }

  // Whole panel

  function fill(page, data) {
    const plan = findPlan(mounted.planId);
    const drafted = data.paragraphs.filter(({ status }) => status === 'drafted' || status === 'revised').length;
    page.querySelector('.structure-summary').textContent = `${data.paragraphs.length} paragraphs · ${drafted} drafted`;
    page.querySelector('[data-command="add"]').disabled = data.paragraphs.length >= paragraphStore.MAX_PARAGRAPHS;
    const thesis = page.querySelector('.structure-thesis textarea');
    if (document.activeElement !== thesis && thesis.value !== data.thesis) thesis.value = data.thesis;
    if (view !== 'list') return;
    page.querySelectorAll('.structure-card').forEach((card) => {
      const index = data.paragraphs.findIndex((paragraph) => paragraph.id === card.dataset.id);
      if (index !== -1) fillCard(card, data.paragraphs[index], index, plan);
    });
  }

  function draw(container, planId, data) {
    const page = element('div', 'tool-page structure-page');
    page.innerHTML = `
      <div class="structure-head">
        <div class="kg-tabs" role="tablist" aria-label="Structure views">
          <button type="button" role="tab" data-view="list">List</button>
          <button type="button" role="tab" data-view="tree">Tree</button>
        </div>
        <span class="structure-summary"></span>
        <button class="kg-tool" type="button" data-command="add">＋ Paragraph</button>
        <button class="kg-tool" type="button" data-command="reset" title="Back to a shorter opening and closing">Reset weights</button>
      </div>
      <label class="structure-thesis"><span class="eyebrow">THESIS</span><textarea rows="2" placeholder="What is this piece arguing?"></textarea></label>
      <div class="structure-body"></div>
    `;
    page.querySelectorAll('[data-view]').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.view === view)));
    // In the tree the thesis is the root box, so the field would only repeat it.
    page.querySelector('.structure-thesis').hidden = view === 'tree';
    page.querySelector('[data-command="reset"]').hidden = view === 'tree';

    mounted = { container, planId, signature: signature(planId, data), page };
    const body = page.querySelector('.structure-body');
    container.replaceChildren(page);
    if (view === 'list') drawList(body, data);
    else drawTree(body, data);
    fill(page, data);

    page.querySelector('.structure-thesis textarea').addEventListener('input', (event) => {
      update((next) => { next.thesis = event.target.value; });
    });
    page.querySelector('.structure-head').addEventListener('click', (event) => {
      const tab = event.target.closest('[data-view]');
      if (tab && tab.dataset.view !== view) {
        view = tab.dataset.view;
        localStorage.setItem(VIEW_KEY, view);
        draw(container, planId, paragraphStore.get(planId));
        return;
      }
      const command = event.target.closest('[data-command]')?.dataset.command;
      if (command === 'add') {
        const id = paragraphStore.addParagraph(planId, null, 'structure');
        mounted?.page.querySelector(`.structure-card[data-id="${CSS.escape(id || '')}"] .task-focus`)?.focus();
      } else if (command === 'reset') {
        update((next) => {
          const weights = workbench.weights.defaultWeights(next.paragraphs.length);
          next.paragraphs.forEach((paragraph, index) => { paragraph.weight = weights[index]; });
        });
      }
    });
  }

  function render(container) {
    const planId = storage.getActivePlanId();
    const data = planId ? paragraphStore.get(planId) : null;
    if (!data) {
      mounted = null;
      const page = element('div', 'tool-page');
      page.append(element('p', 'empty-hint', 'Start a project to see its structure.'));
      container.replaceChildren(page);
      return;
    }
    const sig = signature(planId, data);
    if (mounted?.container === container && mounted.planId === planId && container.contains(mounted.page)) {
      // The tree edits its own copy and redraws itself; redrawing it here
      // would take the cursor out of the box being typed in.
      if (mounted.signature === sig || (view === 'tree' && paragraphStore.lastOrigin() === 'structure-tree')) {
        mounted.signature = sig;
        fill(mounted.page, data);
        return;
      }
    }
    draw(container, planId, data);
  }

  document.addEventListener('paragraph:focus', () => {
    if (!mounted || view !== 'list') return;
    const current = writingSections.currentParagraphId();
    mounted.page.querySelectorAll('.structure-card').forEach((card) => card.classList.toggle('is-current', card.dataset.id === current));
  });

  return { title: 'Structure', live: true, render };
})();
