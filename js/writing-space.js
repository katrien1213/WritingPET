// One writing space: textareas alternating with stickers, so typing keeps
// native undo and input methods. A space always starts and ends with a
// textarea. Its saved form is a single string with stickers embedded as tokens
// (see STICKER_TOKEN), which lets splitting and merging carry them along.
const writingSpace = (() => {
  const COLORS = [
    { name: 'yellow', label: 'Yellow' },
    { name: 'orange', label: 'Orange' },
    { name: 'pink', label: 'Pink' },
    { name: 'purple', label: 'Purple' },
    { name: 'blue', label: 'Blue' },
    { name: 'green', label: 'Green' },
  ];
  const TOKEN_PARTS = new RegExp(`(${STICKER_TOKEN.source})`);
  const isColor = (color) => COLORS.some(({ name }) => name === color);

  const resizeObserver = new ResizeObserver((entries) => {
    entries.forEach(({ target }) => {
      if (target.isConnected) refresh(target);
      else resizeObserver.unobserve(target);
    });
  });

  function parseToken(token) {
    try {
      const data = JSON.parse(token.slice(1, -1));
      return typeof data.text === 'string' ? data : null;
    } catch (error) {
      return null;
    }
  }

  function createSticker(data) {
    const clean = {
      text: data.text.replace(/[]/g, ''),
      color: isColor(data.color) ? data.color : COLORS[0].name,
      source: String(data.source || ''),
      // Optional, added in V2: the knowledge-map node the sticker came from.
      ...(data.refId && { refId: String(data.refId) }),
      // Optional: the canvas card this sticker was adopted from, so canvas links follow it.
      ...(data.cid && { cid: String(data.cid) }),
    };
    const sticker = document.createElement('div');
    sticker.className = 'sticker';
    sticker.tabIndex = 0;
    sticker.dataset.color = clean.color;
    sticker.dataset.sticker = JSON.stringify(clean);
    sticker.setAttribute('role', 'group');
    sticker.setAttribute('aria-label', `Sticker: ${clean.text}`);
    const text = document.createElement('span');
    text.className = 'sticker-text';
    text.textContent = clean.text;
    const source = document.createElement('span');
    source.className = 'sticker-source';
    source.textContent = clean.source;
    const remove = document.createElement('button');
    remove.className = 'sticker-remove';
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remove sticker');
    sticker.append(text, source, remove);
    return sticker;
  }

  function createBlock(first, text) {
    const block = document.createElement('textarea');
    block.rows = 1;
    block.value = text;
    block.setAttribute('aria-label', first.getAttribute('aria-label') || 'Writing');
    if (first.dataset.sectionIndex !== undefined) block.dataset.sectionIndex = first.dataset.sectionIndex;
    return block;
  }

  // In the editor overview every space grows to fit its text, so the page
  // scrolls as one document.
  const inOverview = (space) => Boolean(space.closest('.is-overview'));

  // With stickers present the space scrolls as one page, so every textarea
  // grows to fit its text. Without them a single textarea scrolls by itself.
  function refresh(space) {
    const hasStickers = Boolean(space.querySelector('.sticker'));
    space.classList.toggle('has-stickers', hasStickers);
    const grow = hasStickers || inOverview(space);
    const scrollTop = space.scrollTop;
    const page = space.closest('.writing-sections'); // resetting heights below must not make it jump
    const pageTop = page?.scrollTop;
    space.querySelectorAll('textarea').forEach((block) => {
      block.style.height = '';
      block.rows = grow ? 1 : 2;
      if (grow) {
        block.style.height = 'auto';
        block.style.height = `${block.scrollHeight}px`;
      }
    });
    space.scrollTop = scrollTop;
    if (page) page.scrollTop = pageTop;
  }

  const emitChange = (space) => space.dispatchEvent(new Event('input', { bubbles: true }));

  function fill(space, value) {
    const first = space.querySelector('textarea');
    [...space.children].forEach((child) => { if (child !== first) child.remove(); });
    const parts = (value || '').split(TOKEN_PARTS);
    first.value = parts[0];
    let lastBlock = first;
    for (let index = 1; index < parts.length; index += 2) {
      const data = parseToken(parts[index]);
      if (data) {
        lastBlock = createBlock(first, parts[index + 1]);
        space.append(createSticker(data), lastBlock);
      } else {
        lastBlock.value += parts[index + 1];
      }
    }
    refresh(space);
  }

  function read(space) {
    return [...space.children].map((child) => {
      if (child.matches('textarea')) return child.value;
      return `${child.dataset.sticker}`;
    }).join('');
  }

  function focusAt(block, offset) {
    block.focus();
    block.setSelectionRange(offset, offset);
  }

  function onKeydown(event, space) {
    const element = event.target;
    if (element.matches('.sticker')) {
      const previous = element.previousElementSibling;
      const next = element.nextElementSibling;
      if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        const caret = previous.value.length;
        removeSticker(element);
        focusAt(previous, caret);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        focusAt(previous, previous.value.length);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        focusAt(next, 0);
      }
      return;
    }
    if (!element.matches('textarea') || element.selectionStart !== element.selectionEnd) return;
    const caret = element.selectionStart;
    const before = element.previousElementSibling;
    const after = element.nextElementSibling;
    if (caret === 0 && before && (event.key === 'ArrowUp' || event.key === 'Backspace')) {
      event.preventDefault();
      before.focus(); // Backspace stops here first, so a sticker is never deleted by accident
    } else if (caret === element.value.length && after && (event.key === 'ArrowDown' || event.key === 'Delete')) {
      event.preventDefault();
      after.focus();
    }
  }

  // Pass the existing #writingArea for the plain editor; sections get a new one.
  function adopt(space) {
    space.addEventListener('input', (event) => {
      if ((space.classList.contains('has-stickers') || inOverview(space)) && event.target.matches('textarea')) refresh(space);
    });
    space.addEventListener('keydown', (event) => onKeydown(event, space));
    resizeObserver.observe(space);
    return space;
  }

  function create({ value, label, sectionIndex }) {
    const space = document.createElement('div');
    space.className = 'writing-space';
    const first = document.createElement('textarea');
    first.setAttribute('aria-label', label);
    first.dataset.sectionIndex = String(sectionIndex);
    space.append(first);
    adopt(space);
    fill(space, value);
    return space;
  }

  function insertSticker(block, offset, data) {
    const space = block.closest('.writing-space');
    const first = space.querySelector('textarea');
    const after = block.value.slice(offset).replace(/^\s+/, '');
    block.value = block.value.slice(0, offset).replace(/\s+$/, '');
    const sticker = createSticker(data);
    sticker.classList.add('is-new');
    block.after(sticker, createBlock(first, after));
    refresh(space);
    emitChange(space);
    return sticker;
  }

  function removeSticker(sticker) {
    const space = sticker.closest('.writing-space');
    const before = sticker.previousElementSibling;
    const after = sticker.nextElementSibling;
    before.value = [before.value, after.value].filter(Boolean).join('\n');
    after.remove();
    sticker.remove();
    refresh(space);
    emitChange(space);
  }

  function recolor(sticker, color) {
    const data = { ...JSON.parse(sticker.dataset.sticker), color };
    sticker.dataset.sticker = JSON.stringify(data);
    sticker.dataset.color = color;
    emitChange(sticker.closest('.writing-space'));
  }

  const dataOf = (sticker) => JSON.parse(sticker.dataset.sticker);

  return { COLORS, adopt, create, fill, read, refresh, insertSticker, removeSticker, recolor, dataOf };
})();
