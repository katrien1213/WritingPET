// Editable top-down outline. The first level spreads across and deeper levels
// hang below their parent, which keeps a full article readable in a small panel.
const articleOutlinePage = (() => {
  const MIN_ZOOM = 0.4;
  const MAX_ZOOM = 1.4;
  const ZOOM_STEP = 0.1;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const activePlan = () => storage.getPlans().find((plan) => String(plan.id) === storage.getActivePlanId());

  function fromPlan(plan) {
    const count = plan?.paragraphCount || 3;
    return {
      text: plan?.topic || 'What is this piece arguing?',
      children: Array.from({ length: count }, (unused, index) => {
        if (index === 0) return { text: 'Opening: why does this question matter?', children: [] };
        if (index === count - 1) return { text: 'Closing: what should the reader now think?', children: [] };
        return { text: 'Point: what claim, backed by which source?', children: [] };
      }),
    };
  }

  // Text written in the earlier plain outline becomes the first map of a project.
  function fromNotes(notes, plan) {
    const lines = notes.split('\n').map((line) => line.trim()).filter(Boolean);
    return { text: plan?.topic || lines[0], children: lines.map((text) => ({ text, children: [] })) };
  }

  function initialTree(plan) {
    if (demoProject.isDemo(plan?.id)) return demoProject.outline();
    const notes = localStorage.getItem(tutoringKey('outline'));
    return notes?.trim() ? fromNotes(notes, plan) : fromPlan(plan);
  }

  // Draws an editable tree. options: root (the tree, edited in place), save(root),
  // and optionally maxDepth, canAdd(parent, depth), confirmRemove(node, parent,
  // depth) and placeholder(depth, index, siblingCount). Used by the V1 outline
  // and by the tree view of the V2 Structure panel.
  function mountTree(container, options) {
    const { root, maxDepth = Infinity } = options;
    let zoom = 1;

    const page = element('div', 'om');
    page.innerHTML = `
      <div class="om-toolbar">
        <span class="om-hint">Click to edit · Enter adds a sibling · Tab adds a child</span>
        <div class="om-zoom">
          <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
          <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
          <button type="button" data-zoom="fit">Fit</button>
        </div>
      </div>
      <div class="om-canvas"><div class="om-tree"></div></div>
    `;
    const canvas = page.querySelector('.om-canvas');
    const tree = page.querySelector('.om-tree');

    const save = () => options.save(root);

    function setZoom(value) {
      zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
      tree.style.zoom = String(zoom);
    }

    function fit() {
      setZoom(1);
      setZoom(Math.min(1, (canvas.clientWidth - 24) / tree.offsetWidth, (canvas.clientHeight - 24) / tree.offsetHeight));
    }

    function addChild(parent, depth, index = parent.children.length) {
      if (options.canAdd && !options.canAdd(parent, depth)) return;
      const node = { text: '', children: [] };
      parent.children.splice(index, 0, node);
      save();
      draw(node);
    }

    function removeNode(node, parent, depth) {
      if (options.confirmRemove) {
        if (!options.confirmRemove(node, parent, depth)) return;
      } else if (node.children.length && !window.confirm('Delete this branch and everything under it?')) {
        return;
      }
      parent.children.splice(parent.children.indexOf(node), 1);
      save();
      draw(parent);
    }

    function addSibling(node, parent, depth) {
      if (parent) addChild(parent, depth - 1, parent.children.indexOf(node) + 1);
      else addChild(node, depth);
    }

    function onKeydown(event, node, parent, depth) {
      if (event.key === 'Tab' && !event.shiftKey) {
        event.preventDefault();
        // At the deepest level allowed, Tab adds a sibling instead of a child.
        if (depth < maxDepth) addChild(node, depth);
        else addSibling(node, parent, depth);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        addSibling(node, parent, depth);
      } else if (event.key === 'Backspace' && parent && !event.currentTarget.textContent) {
        event.preventDefault();
        removeNode(node, parent, depth);
      } else if (event.key === 'Escape') {
        event.currentTarget.blur();
      }
    }

    function actionButton(label, glyph, handler) {
      const button = element('button', '', glyph);
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.addEventListener('click', handler);
      return button;
    }

    function buildNode(node, parent, depth, textByNode) {
      const box = element('div', `om-node om-depth-${Math.min(depth, 2)}`);
      const text = element('div', 'om-text', node.text);
      const siblings = parent ? parent.children : [node];
      const placeholder = options.placeholder?.(depth, siblings.indexOf(node), siblings.length);
      if (placeholder) text.dataset.placeholder = placeholder;
      text.setAttribute('contenteditable', 'plaintext-only');
      text.setAttribute('role', 'textbox');
      text.setAttribute('aria-label', 'Outline point');
      text.spellcheck = false;
      text.addEventListener('input', () => {
        node.text = text.textContent;
        save();
      });
      text.addEventListener('keydown', (event) => onKeydown(event, node, parent, depth));
      textByNode.set(node, text);
      const actions = element('div', 'om-actions');
      if (depth < maxDepth) actions.append(actionButton('Add a point below', '+', () => addChild(node, depth)));
      if (parent) actions.append(actionButton('Delete', '×', () => removeNode(node, parent, depth)));
      box.append(text, actions);
      return box;
    }

    function buildBranch(node, parent, depth, textByNode) {
      const item = element('li');
      item.append(buildNode(node, parent, depth, textByNode));
      if (node.children.length) {
        const list = element('ul', 'om-stack');
        list.append(...node.children.map((child) => buildBranch(child, node, depth + 1, textByNode)));
        item.append(list);
      }
      return item;
    }

    function placeCaretAtEnd(text) {
      text.focus();
      const selection = window.getSelection();
      selection.selectAllChildren(text);
      selection.collapseToEnd();
      text.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    function draw(focusNode) {
      const textByNode = new Map();
      const parts = [buildNode(root, null, 0, textByNode)];
      if (root.children.length) {
        const row = element('ul', 'om-row');
        row.append(...root.children.map((child) => buildBranch(child, root, 1, textByNode)));
        parts.push(row);
      }
      tree.replaceChildren(...parts);
      if (focusNode) placeCaretAtEnd(textByNode.get(focusNode));
    }

    page.querySelector('.om-zoom').addEventListener('click', (event) => {
      const action = event.target.closest('[data-zoom]')?.dataset.zoom;
      if (action === 'in') setZoom(zoom + ZOOM_STEP);
      if (action === 'out') setZoom(zoom - ZOOM_STEP);
      if (action === 'fit') fit();
    });

    // Dragging the empty background pans across wide outlines.
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('.om-node')) return;
      const start = { x: event.clientX, y: event.clientY, left: canvas.scrollLeft, top: canvas.scrollTop };
      canvas.setPointerCapture(event.pointerId);
      const move = (moveEvent) => {
        canvas.scrollLeft = start.left - (moveEvent.clientX - start.x);
        canvas.scrollTop = start.top - (moveEvent.clientY - start.y);
      };
      const end = () => {
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', end);
        canvas.removeEventListener('pointercancel', end);
      };
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', end);
      canvas.addEventListener('pointercancel', end);
    });

    draw();
    container.replaceChildren(page);
    // Waits a frame: a new panel only gets its size after this render.
    requestAnimationFrame(() => { canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2; });
  }

  function render(container) {
    const key = tutoringKey('outline_map');
    const root = readTutoringState(key, null) || initialTree(activePlan());
    mountTree(container, { root, save: (tree) => localStorage.setItem(key, JSON.stringify(tree)) });
  }

  return { title: 'Article outline', render, mountTree };
})();
