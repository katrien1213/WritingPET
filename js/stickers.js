// Turns selected research into stickers: selecting or double-clicking source
// content opens a small colour picker, and its preview drags into the writing.
const stickers = (() => {
  const COLOR_KEY = 'writingpet_sticker_color';
  const TEXT_SOURCES = [
    ['.sources-notes', 'Sources & Ideas'],
    ['[data-panel="research"] textarea.tool-notes', 'Literature research'],
    ['.board-notes', 'Knowledge map'],
    ['[data-panel="guided"] textarea.tool-notes', 'Guided writing'],
  ];
  const DOM_SOURCES = [
    ['.om-text', 'Article outline'],
    ['.kg-table-pane, .kg-inspector-title, .kg-inspector-detail', 'Knowledge map'],
  ];
  const DRAG_THRESHOLD = 4;
  const KEYBOARD_SETTLE_MS = 180;
  const EDGE_SCROLL_ZONE = 28;
  const EDGE_SCROLL_STEP = 14;

  const surface = document.getElementById('writingSurface');
  const pop = document.createElement('div');
  pop.className = 'sticker-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Make a sticker');
  pop.innerHTML = `
    <div class="sticker-chip" title="Drag into your writing"><span class="sticker-chip-grip" aria-hidden="true">⠿</span><span class="sticker-chip-text"></span></div>
    <div class="sticker-pop-row">
      <div class="sticker-swatches" role="radiogroup" aria-label="Sticker colour"></div>
      <button class="sticker-action" type="button"></button>
    </div>
  `;
  document.body.append(pop);
  const chip = pop.querySelector('.sticker-chip');
  const chipText = pop.querySelector('.sticker-chip-text');
  const swatches = pop.querySelector('.sticker-swatches');
  const action = pop.querySelector('.sticker-action');

  let color = localStorage.getItem(COLOR_KEY) || writingSpace.COLORS[0].name;
  let current = null; // { text, source, anchored, sticker }
  let returnFocus = null;
  let dragging = false;
  let nativeDrag = null;
  let lastEditor = null;
  let keyTimer = 0;
  let lineCache = new WeakMap();

  swatches.append(...writingSpace.COLORS.map(({ name, label }) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'sticker-swatch';
    swatch.dataset.color = name;
    swatch.title = label;
    swatch.setAttribute('role', 'radio');
    swatch.setAttribute('aria-label', label);
    return swatch;
  }));

  const sourceFrom = (sources, element) => sources.find(([selector]) => element.closest(selector))?.[1];

  function showColor() {
    chip.dataset.color = color;
    swatches.querySelectorAll('.sticker-swatch').forEach((swatch) => {
      const chosen = swatch.dataset.color === color;
      swatch.setAttribute('aria-checked', String(chosen));
      swatch.tabIndex = chosen ? 0 : -1;
    });
  }

  function chooseColor(name) {
    color = name;
    localStorage.setItem(COLOR_KEY, name);
    showColor();
    if (current?.sticker) writingSpace.recolor(current.sticker, name);
  }

  function placePop(x, y) {
    pop.hidden = false;
    const { width, height } = pop.getBoundingClientRect();
    const below = y + 8;
    const top = below + height > window.innerHeight - 8 ? y - height - 26 : below;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, x - 18))}px`;
    pop.style.top = `${Math.max(8, top)}px`;
  }

  function open(offer) {
    current = offer;
    returnFocus = document.activeElement;
    if (offer.sticker) color = writingSpace.dataOf(offer.sticker).color;
    chipText.textContent = offer.text;
    action.textContent = offer.sticker ? 'Delete' : 'Insert';
    showColor();
    placePop(offer.x, offer.y);
  }

  function close() {
    pop.hidden = true;
    current = null;
  }

  // Whole items such as graph nodes have no text selection to track.
  // refId links the sticker to the graph node it came from.
  function offer({ text, source, refId, x, y }) {
    open({ text, source, refId, x, y, anchored: true });
  }

  function readTextareaSelection(textarea) {
    const source = sourceFrom(TEXT_SOURCES, textarea);
    if (!source || textarea.selectionStart === textarea.selectionEnd) return null;
    const text = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd).trim();
    if (!text) return null;
    return { text, source, ...textMeasure.pointAt(textarea, textarea.selectionEnd) };
  }

  function readDomSelection() {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const source = element && sourceFrom(DOM_SOURCES, element);
    const text = selection.toString().trim();
    if (!source || !text) return null;
    const rect = range.getBoundingClientRect();
    return { text, source, x: rect.left, y: rect.bottom };
  }

  function readSelection() {
    const active = document.activeElement;
    return active?.matches?.('textarea') ? readTextareaSelection(active) : readDomSelection();
  }

  function syncToSelection() {
    if (dragging || pop.contains(document.activeElement)) return;
    const found = readSelection();
    if (found) {
      if (pop.hidden || current?.text !== found.text) open({ ...found, anchored: false });
    } else if (current && !current.anchored) {
      close();
    }
  }

  function selectContents(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  // Finding where a sticker would land

  function linesOf(block) {
    if (!lineCache.has(block)) lineCache.set(block, textMeasure.lineBoundaries(block));
    return lineCache.get(block);
  }

  function spaceAt(x, y) {
    const element = document.elementFromPoint(x, y);
    const space = element?.closest('.writing-canvas')?.querySelector('.writing-space') || element?.closest('.writing-space');
    return space?.getClientRects().length ? space : null;
  }

  function dropTarget(x, y) {
    const space = spaceAt(x, y);
    if (!space) return null;
    const area = space.getBoundingClientRect();
    let best = null;
    space.querySelectorAll('textarea').forEach((block) => {
      const box = block.getBoundingClientRect();
      linesOf(block).forEach(({ offset, y: lineY }) => {
        const screenY = box.top + lineY - block.scrollTop;
        const distance = Math.abs(screenY - y);
        if (screenY >= area.top - 1 && screenY <= area.bottom + 1 && (!best || distance < best.distance)) {
          best = { space, block, offset, y: screenY, distance };
        }
      });
    });
    return best;
  }

  const dropLine = document.createElement('div');
  dropLine.className = 'sticker-drop-line';
  dropLine.hidden = true;
  document.body.append(dropLine);

  function showTarget(target) {
    document.querySelectorAll('.is-drop-target').forEach((element) => element.classList.remove('is-drop-target'));
    dropLine.hidden = !target;
    if (!target) return;
    (target.space.closest('.writing-canvas') || target.space).classList.add('is-drop-target');
    const box = target.block.getBoundingClientRect();
    const { paddingLeft, paddingRight } = getComputedStyle(target.block);
    const left = box.left + parseFloat(paddingLeft);
    dropLine.style.left = `${left}px`;
    dropLine.style.top = `${target.y - 1}px`;
    dropLine.style.width = `${box.right - parseFloat(paddingRight) - left}px`;
  }

  function scrollNearEdge(target, y) {
    if (!target) return;
    const { top, bottom } = target.space.getBoundingClientRect();
    const scroller = target.space.classList.contains('has-stickers') ? target.space : target.block;
    if (y < top + EDGE_SCROLL_ZONE) scroller.scrollTop -= EDGE_SCROLL_STEP;
    else if (y > bottom - EDGE_SCROLL_ZONE) scroller.scrollTop += EDGE_SCROLL_STEP;
  }

  function placeSticker(target, data, moving) {
    const sticker = writingSpace.insertSticker(target.block, target.offset, data);
    if (moving) writingSpace.removeSticker(moving);
    sticker.scrollIntoView({ block: 'nearest' });
  }

  function createGhost(data) {
    const ghost = document.createElement('div');
    ghost.className = 'sticker-ghost';
    ghost.dataset.color = data.color;
    ghost.textContent = data.text;
    document.body.append(ghost);
    return ghost;
  }

  // In canvas mode the canvas takes drops instead of the (hidden) editor.
  const canvasZone = () => (paragraphCanvas.isActive() ? paragraphCanvas.dropZone : null);

  // Follows the pointer from chip or sticker; a press without movement is a click.
  function trackDrag(down, getData, { moving = null, onClick = null } = {}) {
    let ghost = null;
    let target = null;
    let zonePoint = null; // set while over the canvas

    function begin() {
      dragging = true;
      close();
      ghost = createGhost(getData());
      document.body.classList.add('sticker-dragging');
      if (moving) moving.classList.add('is-moving');
    }

    function onMove(event) {
      if (!ghost) {
        if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < DRAG_THRESHOLD) return;
        begin();
      }
      ghost.style.transform = `translate(${event.clientX + 12}px, ${event.clientY + 10}px)`;
      const zone = canvasZone();
      if (zone?.accepts(event.clientX, event.clientY)) {
        zonePoint = { x: event.clientX, y: event.clientY };
        target = null;
        showTarget(null);
        zone.hover(event.clientX, event.clientY);
        return;
      }
      if (zonePoint) zone?.hover(null);
      zonePoint = null;
      target = dropTarget(event.clientX, event.clientY);
      showTarget(target);
      scrollNearEdge(target, event.clientY);
    }

    function finish(commit) {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      if (!ghost) {
        if (commit) onClick?.();
        return;
      }
      ghost.remove();
      showTarget(null);
      document.body.classList.remove('sticker-dragging');
      moving?.classList.remove('is-moving');
      dragging = false;
      const zone = canvasZone();
      zone?.hover(null);
      if (commit && zonePoint && zone) {
        zone.drop(zonePoint.x, zonePoint.y, getData());
        if (moving) writingSpace.removeSticker(moving);
      } else if (commit && target) {
        placeSticker(target, getData(), moving);
      }
      lineCache = new WeakMap();
    }

    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    function onKey(event) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      finish(false);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
  }

  // The cursor position stays readable on a textarea after it loses focus.
  function insertionPoint() {
    let block = lastEditor?.isConnected && lastEditor.getClientRects().length ? lastEditor : null;
    if (!block) {
      const space = [...surface.querySelectorAll('.writing-space')].find((candidate) => candidate.getClientRects().length);
      block = space?.lastElementChild;
      return block ? { block, offset: block.value.length } : null;
    }
    const offset = block.selectionEnd;
    const wordEnd = block.value.slice(offset).search(/\s/);
    const insideWord = offset > 0 && /\S/.test(block.value[offset - 1] || '') && /\S/.test(block.value[offset] || '');
    if (!insideWord) return { block, offset };
    return { block, offset: wordEnd === -1 ? block.value.length : offset + wordEnd };
  }

  function currentData() {
    return { text: current.text, color, source: current.source, ...(current.refId && { refId: current.refId }) };
  }

  function runAction() {
    if (current.sticker) {
      writingSpace.removeSticker(current.sticker);
    } else if (canvasZone()) {
      canvasZone().insert(currentData());
    } else {
      const point = insertionPoint();
      if (point) placeSticker(point, currentData());
    }
    close();
    returnFocus?.focus?.();
  }

  function moveSwatchFocus(step) {
    const names = writingSpace.COLORS.map(({ name }) => name);
    const next = names[(names.indexOf(color) + step + names.length) % names.length];
    chooseColor(next);
    swatches.querySelector(`[data-color="${next}"]`).focus();
  }

  // Popup

  pop.addEventListener('mousedown', (event) => event.preventDefault()); // keeps the highlight visible
  swatches.addEventListener('click', (event) => {
    const swatch = event.target.closest('.sticker-swatch');
    if (swatch) chooseColor(swatch.dataset.color);
  });
  swatches.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      moveSwatchFocus(1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveSwatchFocus(-1);
    }
  });
  action.addEventListener('click', runAction);
  chip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !current) return;
    event.preventDefault();
    const data = currentData();
    const moving = current.sticker;
    trackDrag(event, () => ({ ...data, color }), { moving });
  });

  // Stickers already in the writing

  surface.addEventListener('click', (event) => {
    const remove = event.target.closest('.sticker-remove');
    if (remove) writingSpace.removeSticker(remove.closest('.sticker'));
  });
  surface.addEventListener('pointerdown', (event) => {
    const sticker = event.target.closest('.sticker');
    if (!sticker || event.button !== 0 || event.target.closest('button')) return;
    event.preventDefault();
    sticker.focus();
    trackDrag(event, () => writingSpace.dataOf(sticker), { moving: sticker, onClick: () => editSticker(sticker, event) });
  });
  surface.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.matches('.sticker')) {
      event.preventDefault();
      const { left, bottom } = event.target.getBoundingClientRect();
      editSticker(event.target, { clientX: left + 18, clientY: bottom });
    }
  });
  surface.addEventListener('focusin', (event) => {
    if (event.target.matches('.writing-space textarea')) lastEditor = event.target;
  });

  function editSticker(sticker, { clientX, clientY }) {
    const { text, source, refId } = writingSpace.dataOf(sticker);
    open({ text, source, refId, x: clientX, y: clientY, anchored: true, sticker });
  }

  // Noticing selections anywhere in the source panels

  document.addEventListener('mouseup', (event) => {
    if (!pop.contains(event.target)) setTimeout(syncToSelection, 0);
  });
  document.addEventListener('keyup', (event) => {
    if (pop.contains(event.target)) return;
    clearTimeout(keyTimer);
    keyTimer = setTimeout(syncToSelection, KEYBOARD_SETTLE_MS);
  });
  document.addEventListener('dblclick', (event) => {
    const node = event.target.closest?.('.om-text') || event.target.closest?.('.kg-table tbody tr')?.querySelector('.kg-table-name');
    if (node?.textContent.trim()) selectContents(node);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!pop.hidden && !pop.contains(event.target)) close();
  }, true);
  document.addEventListener('input', () => {
    if (current && !current.sticker) close();
  });
  document.addEventListener('keydown', (event) => {
    if (pop.hidden || dragging) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      returnFocus?.focus?.();
    } else if (event.key === 'Tab' && !event.shiftKey && !pop.contains(document.activeElement)) {
      event.preventDefault();
      event.stopPropagation();
      swatches.querySelector('[aria-checked="true"]').focus();
    }
  }, true);

  // Dragging the highlighted text itself, without using the popup

  document.addEventListener('dragstart', (event) => {
    const element = event.target.nodeType === Node.ELEMENT_NODE ? event.target : event.target.parentElement;
    if (!element || !(sourceFrom(TEXT_SOURCES, element) || sourceFrom(DOM_SOURCES, element)) || element.draggable) return;
    const found = readSelection();
    if (!found) return;
    nativeDrag = { text: found.text, source: found.source };
    event.dataTransfer.effectAllowed = 'copy';
    close();
  });
  surface.addEventListener('dragover', (event) => {
    if (nativeDrag) showTarget(dropTarget(event.clientX, event.clientY));
  });
  document.addEventListener('dragend', () => {
    nativeDrag = null;
    showTarget(null);
    lineCache = new WeakMap();
  });

  function dropNativeText(event) {
    if (!nativeDrag) return false;
    const target = dropTarget(event.clientX, event.clientY);
    if (target) placeSticker(target, { ...nativeDrag, color });
    nativeDrag = null;
    showTarget(null);
    lineCache = new WeakMap();
    return true;
  }

  // For the canvas: the text being dragged natively from a source panel, if any.
  function takeNativeDrag() {
    if (!nativeDrag) return null;
    const data = { ...nativeDrag, color };
    nativeDrag = null;
    return data;
  }

  return { offer, dropNativeText, takeNativeDrag, color: () => color };
})();
