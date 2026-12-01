// Canvas mode (File → Canvas mode). The editor area becomes a pannable,
// zoomable canvas with one glass card per paragraph. Material dragged in from
// the source panels is either adopted into a paragraph (a sticker token at the
// end of its text, so evidence[] keeps a single source) or kept on the canvas
// as a small candidate card. Users draw typed links between cards.
//
//   writingpet_canvas_<projectId> = {
//     cards: { [paragraphId]: { x, y } },          // only moved by the user
//     candidates: [{ id, text, source, refId, color, x, y, kind? }],   // kind 'note': typed on the canvas
//     links: [{ id, from, to, type, note }],        // type 'related' unless both ends are paragraphs
//     view: { x, y, k }
//   }
//   writingpet_canvas_log_<projectId> = [{ event, at, ... }]   // for research
//
// A link end is a paragraph id, a candidate id, or the cid of an adopted
// sticker (evidence). Adopting a candidate gives its token cid = candidate id,
// and un-adopting gives the candidate id = cid, so links follow the material
// in and out of paragraphs. Double-clicking empty canvas adds a note card.
//
// Dragging a paragraph card changes only its place on the canvas, never the
// paragraph order; the reading path always follows the real order.
const paragraphCanvas = (() => {
  const MODE_KEY = 'writingpet_editor_mode';
  const KEY_PREFIX = 'writingpet_canvas_';
  const LOG_PREFIX = 'writingpet_canvas_log_';
  const CARD_WIDTH = 236;
  const CARD_GAP = 84;
  const MINI_WIDTH = 74; // a third of a paragraph card
  const MINI_HEIGHT = 58;
  const MINI_GAP = 7;
  const SNAP_GAP = 26;
  const NOTE_WIDTH = 150;
  const NOTE_SOURCE = 'Canvas note';
  const MIN_ZOOM = 0.2;
  const MAX_ZOOM = 2.6;
  const FAR_ZOOM = 0.5; // below: titles only
  const START_ZOOM = 0.75; // first visit: never start zoomed out
  const NEAR_ZOOM = 1.6; // above: cards open into editors
  const FIT_MAX_ZOOM = 1.15;
  const DRAG_THRESHOLD = 4;
  const EDIT_LOG_MS = 2000;
  const GRID = 22;
  const LINK_TYPES = {
    progression: { label: 'Progression', icon: '→' },
    contrast: { label: 'Contrast', icon: '⇄' },
    cause: { label: 'Cause', icon: '∴' },
    example: { label: 'Example', icon: 'e.g.' },
    echo: { label: 'Echo', icon: '↺' },
  };
  const DEFAULT_TYPE = 'progression';
  const COLORS = ['yellow', 'orange', 'pink', 'purple', 'blue', 'green'];
  const TOKENS = new RegExp(STICKER_TOKEN.source, 'g');
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Markup

  const writingSurface = document.getElementById('writingSurface');
  const surface = document.createElement('section');
  surface.className = 'canvas-surface';
  surface.hidden = true;
  surface.setAttribute('aria-label', 'Paragraph canvas');
  surface.innerHTML = `
    <div class="pc-viewport">
      <div class="pc-world">
        <svg class="pc-links" aria-hidden="true">
          <defs>${Object.keys(LINK_TYPES).map((type) => `<marker id="pc-arrow-${type}" class="pc-arrow pc-type-${type}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z"/></marker>`).join('')}</defs>
          <g class="pc-path-layer"></g>
          <g class="pc-link-layer"></g>
          <path class="pc-draft" d="" />
        </svg>
        <div class="pc-cards"></div>
        <svg class="pc-links pc-links-top" aria-hidden="true"><g class="pc-top-layer"></g></svg>
      </div>
      <p class="pc-empty" hidden></p>
    </div>
    <div class="pc-controls" role="toolbar" aria-label="Canvas view">
      <button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button>
      <span class="pc-zoom-value" aria-live="polite">100%</span>
      <button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>
      <button type="button" data-zoom="fit" title="Fit all cards on screen">Fit</button>
    </div>
    <div class="pc-link-pop" role="dialog" aria-label="Link" hidden>
      <div class="pc-pop-head"><span class="pc-pop-ends"></span><button type="button" class="text-button" data-pop="delete">Delete</button></div>
      <div class="pc-pop-types" role="radiogroup" aria-label="Link type">${Object.entries(LINK_TYPES).map(([type, { label, icon }]) => `<button type="button" role="radio" class="pc-type-${type}" data-type="${type}"><i aria-hidden="true">${icon}</i>${label}</button>`).join('')}</div>
      <input class="pc-pop-note" type="text" maxlength="160" placeholder="Transition note: how does one lead to the other?" aria-label="Transition note" />
    </div>
  `;
  writingSurface.after(surface);

  const viewport = surface.querySelector('.pc-viewport');
  const world = surface.querySelector('.pc-world');
  const pathLayer = surface.querySelector('.pc-path-layer');
  const linkLayer = surface.querySelector('.pc-link-layer');
  const topLayer = surface.querySelector('.pc-top-layer'); // links from evidence tags, drawn over the cards
  const draft = surface.querySelector('.pc-draft');
  const cardsLayer = surface.querySelector('.pc-cards');
  const emptyNote = surface.querySelector('.pc-empty');
  const zoomValue = surface.querySelector('.pc-zoom-value');
  const pop = surface.querySelector('.pc-link-pop');
  const popNote = pop.querySelector('.pc-pop-note');
  const modeButtons = document.querySelectorAll('[data-editor-mode]');

  // State

  let mode = localStorage.getItem(MODE_KEY) === 'canvas' ? 'canvas' : 'writing';
  let modeApplied = false;
  let planId = null;
  let state = null;
  let viewFresh = true; // no saved view yet: fit on first show
  const view = { x: 40, y: 40, k: 1 };
  let zoomBand = 'normal';
  let selectedLink = null;
  const expanded = new Set(); // paragraph cards opened by double-click
  let renderedIds = '';
  let flight = 0;
  let counter = 0;
  const cardEls = new Map();
  const tagEls = new Map(); // evidence cid → tag element
  let holdLinks = 0; // > 0 while material moves between places: keep its links
  const editTimers = new Map();
  const noteTimers = new Map();

  const isActive = () => mode === 'canvas';
  const data = () => (planId ? paragraphStore.get(planId) : null);
  const plan = () => storage.getPlans().find((item) => String(item.id) === planId);
  const paragraphs = () => data()?.paragraphs || [];
  const isParagraph = (id) => paragraphs().some((paragraph) => paragraph.id === id);
  const isNote = (candidate) => candidate?.kind === 'note';
  const candidateOf = (id) => state?.candidates.find((candidate) => candidate.id === id);
  const positionOf = (id) => state?.cards[id] || candidateOf(id);
  const newId = (prefix) => `${prefix}${Date.now().toString(36)}${(counter += 1).toString(36)}`;
  const usable = () => Boolean(planId && data() && !writingSections.isDeadlineView());

  // Storage

  function readState(id) {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(`${KEY_PREFIX}${id}`));
    } catch (error) {
      saved = null;
    }
    const valid = saved && typeof saved === 'object';
    return {
      cards: valid && saved.cards && typeof saved.cards === 'object' ? saved.cards : {},
      // An empty note is dropped when left; one saved empty (page closed while typing) goes too.
      candidates: valid && Array.isArray(saved.candidates) ? saved.candidates.filter((entry) => entry && typeof entry.text === 'string' && (entry.kind !== 'note' || entry.text.trim())) : [],
      links: valid && Array.isArray(saved.links) ? saved.links.filter((entry) => entry && entry.from && entry.to) : [],
      view: valid && saved.view && Number.isFinite(saved.view.k) ? saved.view : null,
    };
  }

  function save() {
    if (!planId || !state) return;
    state.view = { x: Math.round(view.x), y: Math.round(view.y), k: Math.round(view.k * 1000) / 1000 };
    try {
      localStorage.setItem(`${KEY_PREFIX}${planId}`, JSON.stringify(state));
    } catch (error) {
      console.warn('Canvas could not be saved:', error);
    }
  }

  function log(event, detail = {}) {
    if (!planId) return;
    const key = `${LOG_PREFIX}${planId}`;
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem(key)) || [];
    } catch (error) {
      list = [];
    }
    if (!Array.isArray(list)) list = [];
    list.push({ event, at: new Date().toISOString(), ...detail });
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch (error) {
      console.warn('Canvas log could not be saved:', error);
    }
  }

  // Sticker tokens in a paragraph's text (the adopted evidence)

  function tokensOf(text) {
    return [...(text || '').matchAll(TOKENS)].flatMap((match) => {
      try {
        const sticker = JSON.parse(match[0].slice(1, -1));
        if (typeof sticker.text !== 'string') return [];
        return [{ start: match.index, end: match.index + match[0].length, sticker }];
      } catch (error) {
        return [];
      }
    });
  }

  function tokenFor({ text, color, source, refId, cid }) {
    const clean = {
      text: String(text).replace(/[]/g, ''),
      color: COLORS.includes(color) ? color : COLORS[0],
      source: String(source || ''),
      ...(refId && { refId: String(refId) }),
      ...(cid && { cid: String(cid) }),
    };
    return `${JSON.stringify(clean)}`;
  }

  // Same spacing rules as inserting and removing a sticker in the editor.
  const appendToken = (text, sticker) => `${(text || '').replace(/\s+$/, '')}${tokenFor(sticker)}`;

  function removeTokenAt(text, index) {
    const token = tokensOf(text)[index];
    if (!token) return { text, sticker: null };
    const before = text.slice(0, token.start).replace(/\s+$/, '');
    const after = text.slice(token.end).replace(/^\s+/, '');
    return { text: [before, after].filter(Boolean).join('\n'), sticker: token.sticker };
  }

  // The paragraph holding the adopted sticker with this cid.
  function evidenceOf(cid) {
    for (const paragraph of paragraphs()) {
      const index = tokensOf(paragraph.text).findIndex(({ sticker }) => sticker.cid === cid);
      if (index !== -1) return { paragraphId: paragraph.id, index };
    }
    return null;
  }

  const kindOf = (id) => (isParagraph(id) ? 'paragraph' : candidateOf(id) ? (isNote(candidateOf(id)) ? 'note' : 'candidate') : 'evidence');
  const exists = (id) => isParagraph(id) || Boolean(candidateOf(id)) || Boolean(evidenceOf(id));

  // Stickers added in writing mode have no cid yet; give one when first linked.
  function ensureCid(paragraphId, index) {
    const paragraph = paragraphs().find(({ id }) => id === paragraphId);
    const token = paragraph && tokensOf(paragraph.text)[index];
    if (!token) return null;
    if (token.sticker.cid) return token.sticker.cid;
    const cid = newId('e');
    setText(paragraphId, (text) => `${text.slice(0, token.start)}${tokenFor({ ...token.sticker, cid })}${text.slice(token.end)}`, 'canvas');
    return cid;
  }

  // Runs a move of material (out of one place, into another) without its links
  // being cleaned up in between.
  function holding(work) {
    holdLinks += 1;
    try {
      return work();
    } finally {
      holdLinks -= 1;
    }
  }

  function setText(id, change, origin) {
    paragraphStore.update(planId, (record) => {
      const paragraph = record.paragraphs.find((entry) => entry.id === id);
      if (paragraph) paragraph.text = change(paragraph.text);
    }, origin);
  }

  // Layout: the first visit lays the paragraphs out left to right in one row;
  // paragraphs added later join the end of the row.

  function ensurePositions() {
    const list = paragraphs();
    const ids = new Set(list.map(({ id }) => id));
    let changed = false;
    Object.keys(state.cards).forEach((id) => {
      if (!ids.has(id)) {
        delete state.cards[id];
        changed = true;
      }
    });
    // Links to material that is gone, or from evidence to its own paragraph.
    const ownLink = (link) => evidenceOf(link.from)?.paragraphId === link.to || evidenceOf(link.to)?.paragraphId === link.from;
    const kept = holdLinks ? state.links : state.links.filter((link) => exists(link.from) && exists(link.to) && !ownLink(link));
    if (kept.length !== state.links.length) {
      state.links = kept;
      changed = true;
    }
    list.forEach((paragraph) => {
      if (state.cards[paragraph.id]) return;
      const placed = Object.values(state.cards);
      const right = placed.length ? Math.max(...placed.map(({ x }) => x)) + CARD_WIDTH + CARD_GAP : 0;
      state.cards[paragraph.id] = { x: right, y: placed.length ? placed[placed.length - 1].y : 0 };
      changed = true;
    });
    return changed;
  }

  // Cards

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function addPorts(card) {
    ['n', 'e', 's', 'w'].forEach((side) => {
      const port = el('span', 'pc-port');
      port.dataset.side = side;
      port.title = 'Drag to another card to link them';
      card.append(port);
    });
  }

  function buildParagraphCard(paragraph) {
    const card = el('article', 'pc-card pc-paragraph');
    card.dataset.id = paragraph.id;
    card.innerHTML = `
      <span class="pc-tenon pc-tenon-in"></span>
      <span class="pc-tenon pc-tenon-out"></span>
      <header class="pc-card-head"><b class="pc-num"></b><span class="pc-status"></span><span class="pc-words"></span><span class="pc-warn" hidden>⚠</span></header>
      <input class="pc-intent" type="text" maxlength="160" />
      <p class="pc-title"></p>
      <p class="pc-badge"></p>
      <div class="pc-editor-host"></div>
      <div class="pc-slot"></div>
    `;
    addPorts(card);
    const intent = card.querySelector('.pc-intent');
    intent.addEventListener('input', () => {
      paragraphStore.update(planId, (record) => {
        const entry = record.paragraphs.find(({ id }) => id === paragraph.id);
        if (entry) entry.intent = intent.value;
      }, 'canvas');
    });
    intent.addEventListener('focus', () => writingSections.setCurrent(paragraph.id));
    return card;
  }

  function nearestParagraphId(point) {
    let best = null;
    paragraphs().forEach(({ id }) => {
      const rect = rectOf(id);
      if (!rect) return;
      const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.w));
      const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.h));
      const distance = Math.hypot(dx, dy);
      if (!best || distance < best.distance) best = { id, distance };
    });
    return best?.id || null;
  }

  function candidatesNear(id) {
    return state.candidates.filter((candidate) => nearestParagraphId({ x: candidate.x + MINI_WIDTH / 2, y: candidate.y + MINI_HEIGHT / 2 }) === id).length;
  }

  function fillParagraphCard(card, paragraph, index, count) {
    const level = paragraph.scaffoldLevel;
    card.dataset.scaffold = String(level);
    card.querySelector('.pc-num').textContent = `P${index + 1}`;
    const status = card.querySelector('.pc-status');
    status.dataset.status = paragraph.status;
    status.textContent = paragraph.status;
    const current = plan();
    card.querySelector('.pc-words').textContent = `${countWords(paragraph.text).toLocaleString()} / ${paragraphStore.expectedWords(paragraph, current).toLocaleString()} words`;
    const intent = card.querySelector('.pc-intent');
    if (document.activeElement !== intent) intent.value = paragraph.intent;
    intent.placeholder = `${paragraphStore.roleOf(index, count)}: what does this paragraph do?`;
    intent.setAttribute('aria-label', `Intent of paragraph ${index + 1}`);
    const title = card.querySelector('.pc-title'); // the zoomed-out view
    title.textContent = paragraph.intent.trim() || paragraphStore.roleOf(index, count);
    title.classList.toggle('is-placeholder', !paragraph.intent.trim());

    const tokens = tokensOf(paragraph.text);
    const slot = card.querySelector('.pc-slot');
    slot.replaceChildren(el('span', 'pc-slot-label', 'Evidence'), ...tokens.map(({ sticker }, tokenIndex) => {
      const tag = el('span', 'pc-tag');
      tag.append(el('span', 'pc-tag-text', sticker.text));
      tag.dataset.color = COLORS.includes(sticker.color) ? sticker.color : COLORS[0];
      tag.dataset.index = String(tokenIndex);
      tag.title = `${sticker.text}${sticker.source ? ` · ${sticker.source}` : ''}\nDrag out to make it a candidate again`;
      const port = el('span', 'pc-port pc-tag-port');
      port.title = 'Drag to a card outside to link this evidence';
      tag.append(port);
      if (sticker.cid) {
        tag.dataset.id = sticker.cid;
        tagEls.set(sticker.cid, tag);
      }
      return tag;
    }));
    slot.classList.toggle('is-empty', !tokens.length);

    const order = new Map(paragraphs().map(({ id }, position) => [id, position]));
    const own = new Set([paragraph.id, ...tokens.map(({ sticker }) => sticker.cid).filter(Boolean)]);
    const mine = state.links.filter((link) => own.has(link.from) || own.has(link.to));
    const others = state.links.filter((link) => link.from === paragraph.id || link.to === paragraph.id).map((link) => (link.from === paragraph.id ? link.to : link.from)).filter((id) => order.has(id));
    const tenonIn = card.querySelector('.pc-tenon-in');
    const tenonOut = card.querySelector('.pc-tenon-out');
    tenonIn.classList.toggle('is-joined', others.some((id) => order.get(id) < index));
    tenonOut.classList.toggle('is-joined', others.some((id) => order.get(id) > index));
    tenonIn.title = 'Takes up an earlier paragraph: link one in';
    tenonOut.title = 'Leads on to a later paragraph: link one out';

    const missing = [!tokens.length && 'evidence', !mine.length && 'a link to another card'].filter(Boolean);
    const warn = card.querySelector('.pc-warn');
    warn.hidden = !(level === 1 && missing.length);
    warn.title = `Missing ${missing.join(' and ')}`;

    const near = candidatesNear(paragraph.id);
    card.querySelector('.pc-badge').textContent = `${tokens.length} evidence · ${near} candidate${near === 1 ? '' : 's'}`;
    card.classList.toggle('is-current', paragraph.id === writingSections.currentParagraphId());
    syncEditor(card, paragraph, index);
  }

  // One log entry per burst of typing, written when it pauses or the card closes.
  function flushEdit(id) {
    if (!editTimers.has(id)) return;
    clearTimeout(editTimers.get(id));
    editTimers.delete(id);
    const entry = paragraphs().find((paragraph) => paragraph.id === id);
    log('card-edit', { paragraphId: id, words: countWords(entry?.text) });
  }

  const flushEdits = () => {
    [...editTimers.keys()].forEach(flushEdit);
    [...noteTimers.keys()].forEach(flushNote);
  };

  // A card opens into an editor when zoomed in or double-clicked. The editor
  // is the regular writing space, so stickers in the text work as usual.
  function syncEditor(card, paragraph, index) {
    const open = expanded.has(paragraph.id) || zoomBand === 'near';
    card.classList.toggle('is-expanded', open);
    const host = card.querySelector('.pc-editor-host');
    const space = host.firstElementChild;
    if (!open) {
      if (space) {
        flushEdit(paragraph.id);
        host.replaceChildren();
      }
      return;
    }
    if (!space) {
      const created = writingSpace.create({ value: paragraph.text, label: `P${index + 1} text`, sectionIndex: index });
      created.querySelector('textarea').placeholder = 'Write this paragraph…';
      created.addEventListener('input', () => {
        const text = writingSpace.read(created);
        setText(paragraph.id, () => text, 'canvas');
        clearTimeout(editTimers.get(paragraph.id));
        editTimers.set(paragraph.id, setTimeout(() => flushEdit(paragraph.id), EDIT_LOG_MS));
      });
      created.addEventListener('focusin', () => writingSections.setCurrent(paragraph.id));
      host.append(created);
      requestAnimationFrame(() => created.isConnected && writingSpace.refresh(created));
    } else if (!space.contains(document.activeElement) && writingSpace.read(space) !== paragraph.text) {
      writingSpace.fill(space, paragraph.text);
    }
  }

  // A note typed on the canvas: sticker colours, free text, links and adoption
  // like any other candidate.
  function buildNote(note) {
    const card = el('article', 'pc-card pc-candidate pc-note');
    card.dataset.id = note.id;
    card.dataset.color = COLORS.includes(note.color) ? note.color : COLORS[0];
    const head = el('div', 'pc-note-head');
    head.title = 'Drag to move, or into a paragraph to adopt it';
    const palette = el('div', 'pc-note-palette');
    palette.setAttribute('role', 'radiogroup');
    palette.setAttribute('aria-label', 'Note colour');
    COLORS.forEach((color) => {
      const swatch = el('button', 'pc-note-color');
      swatch.type = 'button';
      swatch.dataset.color = color;
      swatch.setAttribute('role', 'radio');
      swatch.setAttribute('aria-label', color);
      swatch.setAttribute('aria-checked', String(color === card.dataset.color));
      palette.append(swatch);
    });
    const remove = el('button', 'pc-candidate-remove', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Delete note');
    head.append(palette, remove);
    const field = el('textarea', 'pc-note-text');
    field.rows = 2;
    field.maxLength = 600;
    field.placeholder = 'Type a note…';
    field.setAttribute('aria-label', 'Note text');
    field.value = note.text;
    card.append(head, field);
    addPorts(card);
    requestAnimationFrame(() => fitNote(field));
    return card;
  }

  function fitNote(field) {
    field.style.height = 'auto';
    field.style.height = `${Math.min(180, field.scrollHeight)}px`;
  }

  function flushNote(id) {
    if (!noteTimers.has(id)) return;
    clearTimeout(noteTimers.get(id));
    noteTimers.delete(id);
    const note = candidateOf(id);
    if (note) log('note-edit', { candidateId: id, text: note.text, words: countWords(note.text) });
  }

  function buildCandidate(candidate) {
    if (isNote(candidate)) return buildNote(candidate);
    const card = el('article', 'pc-card pc-candidate');
    card.dataset.id = candidate.id;
    card.dataset.color = COLORS.includes(candidate.color) ? candidate.color : COLORS[0];
    card.title = `${candidate.text}${candidate.source ? `\n${candidate.source}` : ''}\nDrag into a paragraph to adopt it`;
    const remove = el('button', 'pc-candidate-remove', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove candidate');
    card.append(el('span', 'pc-candidate-text', candidate.text), el('span', 'pc-candidate-source', candidate.source), remove);
    addPorts(card);
    return card;
  }

  function place(id) {
    const card = cardEls.get(id);
    const position = positionOf(id);
    if (card && position) card.style.transform = `translate(${position.x}px, ${position.y}px)`;
  }

  function render() {
    cardsLayer.replaceChildren();
    cardEls.clear();
    tagEls.clear();
    renderedIds = '';
    const ready = usable();
    emptyNote.hidden = ready;
    if (!ready) {
      emptyNote.textContent = planId ? 'The canvas follows your paragraphs. Leave the day split to use it.' : 'Open or start a project to use the canvas.';
      pathLayer.replaceChildren();
      linkLayer.replaceChildren();
      topLayer.replaceChildren();
      closePop();
      return;
    }
    const list = paragraphs();
    renderedIds = list.map(({ id }) => id).join('|');
    list.forEach((paragraph) => {
      const card = buildParagraphCard(paragraph);
      cardEls.set(paragraph.id, card);
      cardsLayer.append(card);
    });
    state.candidates.forEach((candidate) => {
      const card = buildCandidate(candidate);
      card.hidden = zoomBand === 'far';
      cardEls.set(candidate.id, card);
      cardsLayer.append(card);
    });
    cardEls.forEach((card, id) => place(id));
    tagEls.clear();
    list.forEach((paragraph, index) => fillParagraphCard(cardEls.get(paragraph.id), paragraph, index, list.length));
    drawLinks();
  }

  function refreshCards() {
    const list = paragraphs();
    tagEls.clear();
    list.forEach((paragraph, index) => {
      const card = cardEls.get(paragraph.id);
      if (card) fillParagraphCard(card, paragraph, index, list.length);
    });
    drawLinks();
  }

  // Links

  // Any element on the canvas, in world coordinates.
  function rectOfElement(node) {
    const box = node.getBoundingClientRect();
    const host = viewport.getBoundingClientRect();
    return { x: (box.left - host.left - view.x) / view.k, y: (box.top - host.top - view.y) / view.k, w: box.width / view.k, h: box.height / view.k };
  }

  function rectOf(id) {
    const card = cardEls.get(id);
    const position = positionOf(id);
    if (card) {
      if (!position || !card.offsetWidth) return null;
      return { x: position.x, y: position.y, w: card.offsetWidth, h: card.offsetHeight };
    }
    // Evidence: its tag, or the paragraph card when tags are hidden (zoomed out).
    const tag = tagEls.get(id);
    if (tag?.offsetWidth) return rectOfElement(tag);
    const owner = tag?.closest('.pc-paragraph')?.dataset.id || evidenceOf(id)?.paragraphId;
    return owner ? rectOf(owner) : null;
  }

  const hiddenEnd = (id) => Boolean(cardEls.get(id)?.hidden);

  const centre = (rect) => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });

  // Where the line from the card's centre towards a point leaves the card.
  function edgePoint(rect, toward) {
    const { x: cx, y: cy } = centre(rect);
    const dx = toward.x - cx;
    const dy = toward.y - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const scale = Math.min(Math.abs(rect.w / 2 / dx), Math.abs(rect.h / 2 / dy));
    return { x: cx + dx * scale, y: cy + dy * scale };
  }

  function svg(tag, className, attributes = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    if (className) node.setAttribute('class', className);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
    return node;
  }

  function drawLinks() {
    pathLayer.replaceChildren();
    linkLayer.replaceChildren();
    topLayer.replaceChildren();
    if (!usable()) return;
    // Reading path: straight, faint and dashed, in the paragraphs' real order.
    const list = paragraphs();
    for (let index = 0; index < list.length - 1; index += 1) {
      const from = rectOf(list[index].id);
      const to = rectOf(list[index + 1].id);
      if (!from || !to) continue;
      const a = edgePoint(from, centre(to));
      const b = edgePoint(to, centre(from));
      pathLayer.append(svg('line', 'pc-reading', { x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
    }
    // User links: curved, coloured by type, with an icon at the middle.
    state.links.forEach((link) => {
      const from = rectOf(link.from);
      const to = rectOf(link.to);
      if (!from || !to || hiddenEnd(link.from) || hiddenEnd(link.to)) return;
      if (from.x === to.x && from.y === to.y && from.w === to.w) return; // both ends inside one zoomed-out card
      const a = anchorOf(link.from, from, centre(to));
      const b = anchorOf(link.to, to, centre(from));
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const bend = link.type === 'related' ? 0 : Math.min(120, length * 0.2);
      const control = { x: (a.x + b.x) / 2 + ((b.y - a.y) / length) * bend, y: (a.y + b.y) / 2 - ((b.x - a.x) / length) * bend };
      const d = `M${a.x} ${a.y}Q${control.x} ${control.y} ${b.x} ${b.y}`;
      const middle = { x: 0.25 * a.x + 0.5 * control.x + 0.25 * b.x, y: 0.25 * a.y + 0.5 * control.y + 0.25 * b.y };
      const group = svg('g', `pc-link pc-type-${link.type}${selectedLink === link.id ? ' is-selected' : ''}`);
      group.dataset.link = link.id;
      const title = svg('title');
      title.textContent = `${endName(link.from)} → ${endName(link.to)} · ${typeLabel(link.type)}${link.note ? `: ${link.note}` : ''}`;
      group.append(title, svg('path', 'pc-link-hit', { d }), svg('path', 'pc-link-line', { d, ...(LINK_TYPES[link.type] && { 'marker-end': `url(#pc-arrow-${link.type})` }) }));
      if (LINK_TYPES[link.type]) {
        const icon = svg('g', 'pc-link-icon', { transform: `translate(${middle.x} ${middle.y})` });
        const text = svg('text', '', { 'text-anchor': 'middle', dy: '0.35em' });
        text.textContent = LINK_TYPES[link.type].icon;
        icon.append(svg('circle', '', { r: 9 }), text);
        if (link.note) {
          const note = svg('text', 'pc-link-note', { 'text-anchor': 'middle', y: 21 });
          note.textContent = link.note.length > 34 ? `${link.note.slice(0, 33)}…` : link.note;
          icon.append(note);
        }
        group.append(icon);
      }
      if (shownTag(link.from) || shownTag(link.to)) {
        // Drawn over the cards so it visibly starts at its tag, but only clickable
        // below them: the tag and the card's fields stay usable under the line.
        group.classList.add('is-overlay');
        delete group.dataset.link;
        group.querySelector('.pc-link-hit').remove();
        topLayer.append(group);
        const hit = svg('g', 'pc-link');
        hit.dataset.link = link.id;
        hit.append(svg('path', 'pc-link-hit', { d }));
        linkLayer.append(hit);
      } else {
        linkLayer.append(group);
      }
    });
    tagEls.forEach((tag, cid) => tag.classList.toggle('is-linked', state.links.some((link) => link.from === cid || link.to === cid)));
    positionPop();
  }

  // An evidence tag on screen (not when zoomed out, where its paragraph stands in).
  const shownTag = (id) => Boolean(tagEls.get(id)?.offsetWidth);

  // A line to evidence ends at the circle on the tail of its tag.
  function anchorOf(id, rect, toward) {
    if (shownTag(id)) return { x: rect.x + rect.w, y: rect.y + rect.h / 2 };
    return edgePoint(rect, toward);
  }

  const typeLabel = (type) => LINK_TYPES[type]?.label || 'Related';

  function endName(id) {
    const index = paragraphs().findIndex((paragraph) => paragraph.id === id);
    if (index !== -1) return `P${index + 1}`;
    const short = (text) => `“${text.length > 24 ? `${text.slice(0, 23)}…` : text}”`;
    const candidate = candidateOf(id);
    if (candidate) return isNote(candidate) && !candidate.text.trim() ? 'Empty note' : short(candidate.text);
    const evidence = evidenceOf(id);
    if (!evidence) return '?';
    const paragraph = paragraphs().find(({ id: pid }) => pid === evidence.paragraphId);
    const sticker = tokensOf(paragraph.text)[evidence.index].sticker;
    return `${short(sticker.text)} in ${endName(evidence.paragraphId)}`;
  }

  function createLink(from, to) {
    const fromParagraph = isParagraph(from);
    const toParagraph = isParagraph(to);
    if (!from || !to || from === to) return;
    // Evidence already belongs to its own paragraph.
    if (evidenceOf(from)?.paragraphId === to || evidenceOf(to)?.paragraphId === from) return;
    const existing = state.links.find((link) => (link.from === from && link.to === to) || (link.from === to && link.to === from));
    if (existing) {
      selectLink(existing.id);
      return;
    }
    const link = { id: newId('l'), from, to, type: fromParagraph && toParagraph ? DEFAULT_TYPE : 'related', note: '' };
    state.links.push(link);
    save();
    log('link-create', { linkId: link.id, from, to, fromKind: kindOf(from), toKind: kindOf(to), type: link.type });
    refreshCards();
    selectLink(link.id);
  }

  function deleteLink(id) {
    const link = state.links.find((entry) => entry.id === id);
    if (!link) return;
    state.links = state.links.filter((entry) => entry.id !== id);
    save();
    log('link-delete', { linkId: id, from: link.from, to: link.to, type: link.type, note: link.note });
    closePop();
    refreshCards();
  }

  // Link popover

  function selectLink(id) {
    selectedLink = id;
    const link = state.links.find((entry) => entry.id === id);
    if (!link) {
      closePop();
      return;
    }
    pop.hidden = false;
    pop.querySelector('.pc-pop-ends').textContent = `${endName(link.from)} → ${endName(link.to)}${link.type === 'related' ? ' · Related' : ''}`;
    pop.querySelector('.pc-pop-types').hidden = link.type === 'related';
    pop.querySelectorAll('[data-type]').forEach((button) => button.setAttribute('aria-checked', String(button.dataset.type === link.type)));
    popNote.value = link.note || '';
    popNote.dataset.before = popNote.value;
    drawLinks();
  }

  function closePop() {
    if (selectedLink && !pop.hidden) commitNote();
    pop.hidden = true;
    const had = selectedLink;
    selectedLink = null;
    if (had) drawLinks();
  }

  function positionPop() {
    if (pop.hidden || !selectedLink) return;
    const icon = world.querySelector(`[data-link="${CSS.escape(selectedLink)}"] .pc-link-hit`);
    if (!icon) return;
    const box = icon.getBoundingClientRect();
    const host = surface.getBoundingClientRect();
    const width = pop.offsetWidth;
    const left = Math.max(8, Math.min(host.width - width - 8, box.left + box.width / 2 - host.left - width / 2));
    const below = box.top + box.height / 2 - host.top + 16;
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.max(8, Math.min(host.height - pop.offsetHeight - 8, below))}px`;
  }

  function commitNote() {
    const link = state?.links.find((entry) => entry.id === selectedLink);
    if (!link || popNote.dataset.before === popNote.value) return;
    log('link-change', { linkId: link.id, field: 'note', from: popNote.dataset.before, to: popNote.value });
    popNote.dataset.before = popNote.value;
  }

  pop.querySelector('.pc-pop-types').addEventListener('click', (event) => {
    const button = event.target.closest('[data-type]');
    const link = state?.links.find((entry) => entry.id === selectedLink);
    if (!button || !link || link.type === button.dataset.type) return;
    log('link-change', { linkId: link.id, field: 'type', from: link.type, to: button.dataset.type });
    link.type = button.dataset.type;
    save();
    selectLink(link.id);
  });
  popNote.addEventListener('input', () => {
    const link = state?.links.find((entry) => entry.id === selectedLink);
    if (!link) return;
    link.note = popNote.value;
    save();
    drawLinks();
  });
  popNote.addEventListener('change', commitNote);
  popNote.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePop();
    }
  });
  pop.querySelector('[data-pop="delete"]').addEventListener('click', () => deleteLink(selectedLink));

  // View: pan and zoom (same arithmetic as the knowledge map, no forces)

  function applyView() {
    world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
    let grid = GRID * view.k;
    while (grid < 12) grid *= 2; // zoomed out, the dots thin out instead of crowding
    viewport.style.backgroundPosition = `${view.x}px ${view.y}px`;
    viewport.style.backgroundSize = `${grid}px ${grid}px`;
    surface.style.setProperty('--pc-zoom', String(Math.max(view.k, 0.3))); // keeps far titles legible
    zoomValue.textContent = `${Math.round(view.k * 100)}%`;
    const band = view.k < FAR_ZOOM ? 'far' : view.k > NEAR_ZOOM ? 'near' : 'normal';
    if (band !== zoomBand) {
      zoomBand = band;
      surface.classList.toggle('is-far', band === 'far');
      surface.classList.toggle('is-near', band === 'near');
      cardEls.forEach((card, id) => { if (candidateOf(id)) card.hidden = band === 'far'; });
      if (usable()) refreshCards();
    }
    positionPop();
  }

  function setZoom(k, anchorX, anchorY) {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));
    view.x = anchorX - ((anchorX - view.x) / view.k) * next;
    view.y = anchorY - ((anchorY - view.y) / view.k) * next;
    view.k = next;
    applyView();
  }

  function fitTarget() {
    const rects = [...cardEls.keys()].map(rectOf).filter(Boolean);
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!rects.length || !width) return { ...view };
    const left = Math.min(...rects.map(({ x }) => x));
    const top = Math.min(...rects.map(({ y }) => y));
    const right = Math.max(...rects.map(({ x, w }) => x + w));
    const bottom = Math.max(...rects.map(({ y, h }) => y + h));
    const k = Math.max(MIN_ZOOM, Math.min(FIT_MAX_ZOOM, (width - 80) / Math.max(1, right - left), (height - 80) / Math.max(1, bottom - top)));
    return { k, x: width / 2 - ((left + right) / 2) * k, y: height / 2 - ((top + bottom) / 2) * k };
  }

  function flyTo(target, done) {
    cancelAnimationFrame(flight);
    if (reducedMotion.matches) {
      Object.assign(view, target);
      applyView();
      save();
      done?.();
      return;
    }
    const from = { ...view };
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / 260);
      const eased = 1 - (1 - progress) ** 3;
      ['x', 'y', 'k'].forEach((axis) => { view[axis] = from[axis] + (target[axis] - from[axis]) * eased; });
      applyView();
      if (progress < 1) {
        flight = requestAnimationFrame(step);
      } else {
        save();
        done?.();
      }
    };
    flight = requestAnimationFrame(step);
  }

  const fit = () => flyTo(fitTarget());

  function toWorld(clientX, clientY) {
    const box = viewport.getBoundingClientRect();
    return { x: (clientX - box.left - view.x) / view.k, y: (clientY - box.top - view.y) / view.k };
  }

  function focusCard(id) {
    const rect = rectOf(id);
    if (!rect) return;
    writingSections.setCurrent(id);
    const k = Math.min(NEAR_ZOOM, Math.max(view.k, 0.8));
    const { x, y } = centre(rect);
    flyTo({ k, x: viewport.clientWidth / 2 - x * k, y: viewport.clientHeight / 2 - y * k });
    const card = cardEls.get(id);
    card.classList.add('is-located');
    setTimeout(() => card.classList.remove('is-located'), 900);
  }

  // Material: adopting, un-adopting, candidates

  function cardUnder(clientX, clientY, selector = '.pc-paragraph') {
    const found = document.elementFromPoint(clientX, clientY)?.closest(selector);
    return found && cardsLayer.contains(found) ? found : null;
  }

  function insideCanvas(clientX, clientY) {
    const found = document.elementFromPoint(clientX, clientY);
    return Boolean(found && viewport.contains(found));
  }

  function highlight(card) {
    cardsLayer.querySelectorAll('.is-drop-target').forEach((node) => { if (node !== card) node.classList.remove('is-drop-target'); });
    card?.classList.add('is-drop-target');
  }

  // Candidates settle in a grid under the nearest paragraph card.
  function snapPosition(point) {
    const id = nearestParagraphId(point);
    const rect = id && rectOf(id);
    if (!rect) return { x: point.x - MINI_WIDTH / 2, y: point.y - MINI_HEIGHT / 2 };
    const columns = Math.max(1, Math.floor((rect.w + MINI_GAP) / (MINI_WIDTH + MINI_GAP)));
    const taken = (x, y) => state.candidates.some((candidate) => Math.abs(candidate.x - x) < MINI_WIDTH / 2 && Math.abs(candidate.y - y) < MINI_HEIGHT / 2);
    for (let slot = 0; slot < 60; slot += 1) {
      const x = rect.x + (slot % columns) * (MINI_WIDTH + MINI_GAP);
      const y = rect.y + rect.h + SNAP_GAP + Math.floor(slot / columns) * (MINI_HEIGHT + MINI_GAP);
      if (!taken(x, y)) return { x, y };
    }
    return { x: point.x, y: point.y };
  }

  // An un-adopted sticker keeps its cid as the candidate id (so its links stay),
  // and a note that comes back out of a paragraph is a note again.
  function addCandidate(sticker, point) {
    const note = sticker.source === NOTE_SOURCE;
    const reuse = sticker.cid && !candidateOf(sticker.cid) && !isParagraph(sticker.cid);
    const candidate = {
      id: reuse ? String(sticker.cid) : newId('c'),
      text: String(sticker.text || '').replace(/[]/g, '').trim(),
      source: String(sticker.source || ''),
      color: COLORS.includes(sticker.color) ? sticker.color : COLORS[0],
      ...(sticker.refId && { refId: String(sticker.refId) }),
      ...(note && { kind: 'note' }),
      ...(note ? { x: Math.round(point.x - NOTE_WIDTH / 2), y: Math.round(point.y - 20) } : snapPosition(point)),
    };
    if (!candidate.text) return null;
    state.candidates.push(candidate);
    save();
    log('candidate-add', { candidateId: candidate.id, text: candidate.text, source: candidate.source, refId: candidate.refId || '' });
    render();
    return candidate;
  }

  function addNote(point) {
    const note = {
      id: newId('n'),
      kind: 'note',
      text: '',
      source: NOTE_SOURCE,
      color: stickers.color(),
      x: Math.round(point.x - NOTE_WIDTH / 2),
      y: Math.round(point.y - 20),
    };
    if (!COLORS.includes(note.color)) note.color = COLORS[0];
    state.candidates.push(note);
    save();
    log('note-add', { candidateId: note.id, color: note.color });
    render();
    const field = cardEls.get(note.id)?.querySelector('.pc-note-text');
    field?.focus({ preventScroll: true });
    return note;
  }

  function removeCandidate(id, detail = {}) {
    const candidate = candidateOf(id);
    if (!candidate) return;
    state.candidates = state.candidates.filter((entry) => entry.id !== id);
    state.links = state.links.filter((link) => link.from !== id && link.to !== id);
    if (selectedLink && !state.links.some((link) => link.id === selectedLink)) closePop();
    save();
    log('candidate-delete', { candidateId: id, kind: candidate.kind || 'material', ...detail });
    render();
  }

  function adopt(sticker, paragraphId, from) {
    const cid = sticker.cid || newId('e');
    setText(paragraphId, (text) => appendToken(text, { ...sticker, cid }), 'canvas-adopt');
    log('adopt', { paragraphId, from, cid, text: sticker.text, source: sticker.source || '', refId: sticker.refId || '' });
  }

  function adoptCandidate(candidate, paragraphId) {
    if (!candidate.text.trim()) return false; // an empty note has nothing to adopt
    flushNote(candidate.id);
    holding(() => {
      state.candidates = state.candidates.filter((entry) => entry.id !== candidate.id);
      adopt({ ...candidate, cid: candidate.id }, paragraphId, isNote(candidate) ? 'note' : 'candidate');
    });
    ensurePositions();
    save();
    render();
    return true;
  }

  function unadopt(paragraphId, index) {
    let removed = null;
    setText(paragraphId, (text) => {
      const result = removeTokenAt(text, index);
      removed = result.sticker;
      return result.text;
    }, 'canvas-unadopt');
    if (removed) log('unadopt', { paragraphId, text: removed.text, source: removed.source || '', refId: removed.refId || '' });
    return removed;
  }

  // Used by stickers.js while a sticker chip is dragged, and by its Insert button.
  const dropZone = {
    accepts: (x, y) => usable() && insideCanvas(x, y),
    hover(x, y) {
      highlight(x === null || x === undefined ? null : cardUnder(x, y));
    },
    drop(x, y, sticker) {
      highlight(null);
      const card = cardUnder(x, y);
      if (card) adopt(sticker, card.dataset.id, 'drop');
      else addCandidate(sticker, toWorld(x, y));
    },
    insert(sticker) {
      const id = writingSections.currentParagraphId();
      const rect = id && rectOf(id);
      addCandidate(sticker, rect ? centre(rect) : toWorld(viewport.getBoundingClientRect().left + viewport.clientWidth / 2, viewport.getBoundingClientRect().top + viewport.clientHeight / 2));
    },
  };

  // Pointer gestures

  function track(onMove, onEnd) {
    function finish(event) {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      surface.classList.remove('is-gesturing');
      onEnd(event);
    }
    surface.classList.add('is-gesturing');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  function startPan(down) {
    cancelAnimationFrame(flight);
    const start = { x: view.x, y: view.y };
    let moved = false;
    track((event) => {
      const dx = event.clientX - down.clientX;
      const dy = event.clientY - down.clientY;
      if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      moved = true;
      view.x = start.x + dx;
      view.y = start.y + dy;
      applyView();
    }, () => {
      if (moved) save();
      else closePop();
    });
  }

  function startCardDrag(down, card) {
    const id = card.dataset.id;
    const position = positionOf(id);
    const start = { x: position.x, y: position.y };
    const candidate = candidateOf(id);
    let moved = false;
    let target = null;
    track((event) => {
      const dx = (event.clientX - down.clientX) / view.k;
      const dy = (event.clientY - down.clientY) / view.k;
      if (!moved && Math.hypot(dx * view.k, dy * view.k) < DRAG_THRESHOLD) return;
      if (!moved) {
        moved = true;
        card.classList.add('is-dragging');
        closePop();
      }
      position.x = Math.round(start.x + dx);
      position.y = Math.round(start.y + dy);
      place(id);
      drawLinks();
      if (candidate) {
        target = cardUnder(event.clientX, event.clientY);
        highlight(target);
      }
    }, (event) => {
      card.classList.remove('is-dragging');
      highlight(null);
      if (!moved) {
        if (!candidate) writingSections.setCurrent(id);
        return;
      }
      if (candidate && target && event.type === 'pointerup' && adoptCandidate(candidate, target.dataset.id)) return;
      save();
      if (!candidate) {
        log('card-move', { paragraphId: id, from: start, to: { x: position.x, y: position.y } });
        refreshCards();
      }
    });
  }

  function startTagDrag(down, tag) {
    const card = tag.closest('.pc-paragraph');
    const paragraphId = card.dataset.id;
    const index = Number(tag.dataset.index);
    let ghost = null;
    let target = null;
    track((event) => {
      if (!ghost) {
        if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < DRAG_THRESHOLD) return;
        ghost = el('div', 'sticker-ghost', tag.textContent);
        ghost.dataset.color = tag.dataset.color;
        document.body.append(ghost);
        tag.classList.add('is-moving');
      }
      ghost.style.transform = `translate(${event.clientX + 12}px, ${event.clientY + 10}px)`;
      target = cardUnder(event.clientX, event.clientY);
      highlight(target && target !== card ? target : null);
    }, (event) => {
      highlight(null);
      tag.classList.remove('is-moving');
      if (!ghost) return;
      ghost.remove();
      if (event.type !== 'pointerup' || target === card || !insideCanvas(event.clientX, event.clientY)) return;
      holding(() => {
        const sticker = unadopt(paragraphId, index);
        if (!sticker) return;
        if (target) adopt(sticker, target.dataset.id, 'paragraph');
        else addCandidate(sticker, toWorld(event.clientX, event.clientY));
      });
      if (ensurePositions()) save();
      refreshCards();
    });
  }

  // A link end on screen: a card, or an evidence tag inside a paragraph card.
  function describeEnd(node) {
    if (!node.matches('.pc-tag')) return { node, id: node.dataset.id };
    return { node, id: node.dataset.id || null, paragraphId: node.closest('.pc-paragraph').dataset.id, index: Number(node.dataset.index) };
  }

  const resolveEnd = (end) => end.id || ensureCid(end.paragraphId, end.index);
  const sameEnd = (a, b) => a.node === b.node || (a.id && a.id === b.id);

  function startConnect(down, port) {
    const from = describeEnd(port.closest('.pc-tag, .pc-card'));
    let target = null;
    surface.classList.add('is-connecting');
    track((event) => {
      const point = toWorld(event.clientX, event.clientY);
      const rect = from.node.isConnected ? rectOfElement(from.node) : null;
      if (!rect) return;
      const start = from.node.matches('.pc-tag') ? { x: rect.x + rect.w, y: rect.y + rect.h / 2 } : edgePoint(rect, point);
      draft.setAttribute('d', `M${start.x} ${start.y}L${point.x} ${point.y}`);
      const node = cardUnder(event.clientX, event.clientY, '.pc-tag, .pc-card');
      target = node ? describeEnd(node) : null;
      if (target && sameEnd(target, from)) target = null;
      highlight(target?.node || null);
    }, (event) => {
      surface.classList.remove('is-connecting');
      draft.setAttribute('d', '');
      highlight(null);
      if (event.type !== 'pointerup' || !target) return;
      const fromId = resolveEnd(from);
      const toId = resolveEnd(target);
      createLink(fromId, toId);
    });
  }


  viewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !usable()) return;
    const { target } = event;
    const port = target.closest('.pc-port');
    if (port) {
      event.preventDefault();
      startConnect(event, port);
      return;
    }
    const tag = target.closest('.pc-tag');
    if (tag) {
      event.preventDefault();
      startTagDrag(event, tag);
      return;
    }
    const link = target.closest('.pc-link');
    if (link) {
      event.preventDefault();
      selectLink(link.dataset.link);
      return;
    }
    if (target.closest('input, textarea, button, .pc-editor-host')) return;
    const card = target.closest('.pc-card');
    // preventDefault below keeps focus where it was: leave a field on the canvas by hand.
    const focused = document.activeElement;
    if (focused && cardsLayer.contains(focused) && !card?.contains(focused)) focused.blur();
    event.preventDefault();
    if (card) startCardDrag(event, card);
    else startPan(event);
  });

  viewport.addEventListener('wheel', (event) => {
    if (!usable()) return;
    const host = event.target.closest('.pc-editor-host .writing-space');
    if (host && host.scrollHeight > host.clientHeight && !event.ctrlKey) return; // let the text scroll
    event.preventDefault();
    cancelAnimationFrame(flight);
    const box = viewport.getBoundingClientRect();
    setZoom(view.k * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - box.left, event.clientY - box.top);
    clearTimeout(viewport.saveTimer);
    viewport.saveTimer = setTimeout(save, 300);
  }, { passive: false });

  viewport.addEventListener('dblclick', (event) => {
    if (!usable()) return;
    if (!event.target.closest('.pc-card, .pc-link')) {
      addNote(toWorld(event.clientX, event.clientY));
      return;
    }
    const card = event.target.closest('.pc-paragraph');
    if (!card || event.target.closest('input, .pc-editor-host, .pc-tag, .pc-port')) return;
    // Each card opens and closes on its own; several can be open at once.
    const id = card.dataset.id;
    const opening = !expanded.has(id);
    if (opening) expanded.add(id);
    else {
      flushEdit(id);
      expanded.delete(id);
    }
    refreshCards();
    if (opening) {
      const blocks = card.querySelectorAll('.pc-editor-host textarea');
      const last = blocks[blocks.length - 1];
      last?.focus({ preventScroll: true });
      last?.setSelectionRange(last.value.length, last.value.length);
    }
  });

  cardsLayer.addEventListener('click', (event) => {
    const remove = event.target.closest('.pc-candidate-remove');
    if (remove) {
      removeCandidate(remove.closest('.pc-candidate').dataset.id);
      return;
    }
    const swatch = event.target.closest('.pc-note-color');
    if (swatch) {
      const card = swatch.closest('.pc-note');
      const note = candidateOf(card.dataset.id);
      if (!note || note.color === swatch.dataset.color) return;
      log('note-color', { candidateId: note.id, from: note.color, to: swatch.dataset.color });
      note.color = swatch.dataset.color;
      card.dataset.color = note.color;
      card.querySelectorAll('.pc-note-color').forEach((button) => button.setAttribute('aria-checked', String(button === swatch)));
      save();
      return;
    }
    const stickerRemove = event.target.closest('.sticker-remove');
    if (stickerRemove) writingSpace.removeSticker(stickerRemove.closest('.sticker'));
  });

  // Notes: typing, keeping the colour buttons from stealing focus, and
  // removing a note that is left empty.
  cardsLayer.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.pc-note-color')) event.preventDefault();
  });
  cardsLayer.addEventListener('input', (event) => {
    const field = event.target.closest('.pc-note-text');
    const note = field && candidateOf(field.closest('.pc-note').dataset.id);
    if (!note) return;
    note.text = field.value.replace(/[]/g, '');
    fitNote(field);
    save();
    drawLinks();
    clearTimeout(noteTimers.get(note.id));
    noteTimers.set(note.id, setTimeout(() => flushNote(note.id), EDIT_LOG_MS));
  });
  cardsLayer.addEventListener('focusout', (event) => {
    const card = event.target.closest('.pc-note');
    if (!card) return;
    setTimeout(() => {
      if (!card.isConnected || card.contains(document.activeElement)) return;
      const note = candidateOf(card.dataset.id);
      flushNote(card.dataset.id);
      if (note && !note.text.trim()) removeCandidate(note.id, { empty: true });
    });
  });

  // Text dragged natively from a source panel (selected notes, titles, starters).
  viewport.addEventListener('dragover', (event) => {
    if (!usable()) return;
    event.preventDefault();
    highlight(cardUnder(event.clientX, event.clientY));
  });
  viewport.addEventListener('dragleave', (event) => {
    if (!viewport.contains(event.relatedTarget)) highlight(null);
  });
  viewport.addEventListener('drop', (event) => {
    if (!usable()) return;
    event.preventDefault();
    const native = stickers.takeNativeDrag();
    const text = native?.text || event.dataTransfer.getData('text/plain');
    if (!text?.trim()) return;
    dropZone.drop(event.clientX, event.clientY, native || { text: text.trim(), source: 'Dragged text', color: stickers.color() });
  });

  surface.querySelector('.pc-controls').addEventListener('click', (event) => {
    const button = event.target.closest('[data-zoom]');
    if (!button || !usable()) return;
    const box = { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
    if (button.dataset.zoom === 'fit') fit();
    else {
      setZoom(view.k * (button.dataset.zoom === 'in' ? 1.25 : 0.8), box.x, box.y);
      save();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (!isActive() || surface.hidden) return;
    const editing = event.target.closest?.('input, textarea, [contenteditable="true"]');
    if ((event.key === 'Delete' || event.key === 'Backspace') && selectedLink && !editing) {
      event.preventDefault();
      deleteLink(selectedLink);
      return;
    }
    if (event.key !== 'Escape') return;
    if (selectedLink) {
      closePop();
      return;
    }
    if (event.target.closest?.('.pc-note')) {
      event.target.blur();
      return;
    }
    const card = event.target.closest?.('.pc-paragraph');
    if (!card) return;
    // Esc closes the open card: a double-clicked one, or zooms back out.
    if (expanded.has(card.dataset.id)) {
      expanded.delete(card.dataset.id);
      refreshCards();
      card.focus?.();
    } else if (zoomBand === 'near') {
      const rect = rectOf(card.dataset.id);
      const { x, y } = centre(rect);
      flyTo({ k: 1, x: viewport.clientWidth / 2 - x, y: viewport.clientHeight / 2 - y });
    }
    document.activeElement?.blur?.();
  });

  // Keeping in step

  document.addEventListener('paragraphs:change', ({ detail }) => {
    if (detail.planId !== planId || !isActive() || !usable()) return;
    if (ensurePositions()) save();
    const ids = paragraphs().map(({ id }) => id).join('|');
    if (ids !== renderedIds) render();
    else refreshCards();
  });

  document.addEventListener('paragraph:focus', () => {
    if (!isActive()) return;
    const current = writingSections.currentParagraphId();
    cardEls.forEach((card, id) => card.classList.toggle('is-current', id === current));
  });

  new ResizeObserver(() => {
    if (isActive()) positionPop();
  }).observe(viewport);

  // Modes

  function activate() {
    closePop();
    if (usable()) {
      if (ensurePositions()) save();
    }
    zoomBand = '';
    applyView();
    render();
    if (usable() && viewFresh) {
      viewFresh = false;
      const fitted = fitTarget();
      // Too many cards to fit at a readable size: start at P1 instead.
      const first = fitted.k >= START_ZOOM ? fitted : { k: START_ZOOM, x: 40, y: fitted.y + (viewport.clientHeight / 2 - fitted.y) * (1 - START_ZOOM / fitted.k) };
      Object.assign(view, first);
      applyView();
      save();
    }
  }

  window.addEventListener('beforeunload', flushEdits);

  function setMode(next, { record = true } = {}) {
    flushEdits();
    const changed = next !== mode;
    mode = next === 'canvas' ? 'canvas' : 'writing';
    localStorage.setItem(MODE_KEY, mode);
    const canvas = isActive();
    writingSurface.hidden = canvas;
    surface.hidden = !canvas;
    modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.editorMode === mode)));
    if (canvas) activate();
    else {
      closePop();
      expanded.clear();
      cardsLayer.replaceChildren(); // the editor takes over; drop the card editors
      cardEls.clear();
      renderedIds = '';
    }
    if (record && changed) log('mode', { to: mode });
  }

  modeButtons.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.editorMode)));

  function loadPlan(nextPlan) {
    flushEdits();
    planId = nextPlan ? String(nextPlan.id) : null;
    state = planId ? readState(planId) : null;
    viewFresh = !state?.view;
    Object.assign(view, state?.view || { x: 40, y: 40, k: 1 });
    expanded.clear();
    selectedLink = null;
    pop.hidden = true;
    if (!modeApplied) {
      modeApplied = true;
      setMode(mode, { record: false });
    } else if (isActive()) {
      activate();
    }
  }

  return { isActive, loadPlan, focusCard, dropZone, setMode, fit };
})();
