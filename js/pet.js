// Desktop pet. A small companion that floats above the editor and grows with
// the writing: every 10% of progress a project reaches unlocks one more look.
// Unlocking only makes a choice available — the pet changes only when the
// writer picks it.
//
// Mounted only when FEATURES.pet is true. Saved under `writingpet_pet`:
//   { version: 2, enabled, position: { x, y } | null,
//     selected: { form, stage, decoration, gift, action },
//     unlockStep: 0–41, countedMilestones: { [projectId]: [10, 20, …, 100] },
//     fresh: [item ids unlocked but not looked at yet] }
// No other localStorage key is read or written, and progress is only read
// (from the `paragraphs:change` event app.js already dispatches).
//
// Interaction
//   click pet               show / hide the five bubbles
//                           (Decoration, Gift, Form, Evolve, Action)
//   click a bubble          open its tray of choices (one tray at a time)
//   hold ~200 ms            then drag the pet; it stays inside the window
//   click elsewhere / Esc   close everything
//   drag out of the window  release outside the browser window and the pet
//                           moves into a small always-on-top desktop window
//                           (Document Picture-in-Picture, Chrome / Edge 116+);
//                           double-click it there to go back to the writing
//
// Demo shortcuts (for presenting the unlock path without writing):
//   Shift + click pet          unlock the next item
//   Shift + Alt + click pet    reset to the starting state (Rabbit, stage 1,
//                              nothing worn). Progress already reached in
//                              projects is not counted again.
(() => {
  if (typeof FEATURES === 'undefined' || !FEATURES.pet) return;

  const STORAGE_KEY = 'writingpet_pet';
  const VERSION = 2;
  const ASSETS = 'assets/pet/';
  // Every picture shares one 330 × 311 canvas with the feet on the same point.
  const SIZE = { w: 117, h: 110 };
  const BODY_CENTER = { x: 0.5, y: 0.56 }; // centre of the body (stage 2) in the box
  const HOLD_MS = 200;
  const MOVE_TOLERANCE = 6;
  const EDGE = 6;                          // keep popups this far from the window edge
  const MILESTONES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  // Form 1 = Rabbit (start), form 2 = Cat (unlocked by writing).
  // Decorations, gifts and actions are drawn on the stage-2 body, so while
  // one is shown the pet appears at stage 2; taking it off returns to the
  // chosen stage.
  const FORMS = {
    1: {
      key: 'rabbit',
      name: 'Rabbit',
      stage: ['Baby', 'Young', 'Adult'],
      decoration: ['Crown', 'Headphones', 'Scarf', 'Polka bow', 'Sleep cap', 'Writer', 'Chef', 'Gardener'],
      gift: ['Carrot', 'Clover', 'Heart', 'Book'],
      action: ['Idle', 'Sway', 'Blink', 'Celebrate', 'Hold', 'Sleep'],
    },
    2: {
      key: 'cat',
      name: 'Cat',
      stage: ['Baby', 'Young', 'Adult'],
      decoration: ['Knit hat', 'Bell collar', 'Headphones', 'Lucky collar', 'Fish sunglasses', 'Christmas outfit'],
      gift: ['Fish toy', 'Yarn ball', 'Leaf', 'Paw box', 'Laser pointer', 'Chick toy'],
      action: ['Tail-curl sit', 'Stretch', 'Paw lick', 'Crouch', 'Pounce', 'Belly up'],
    },
  };
  const FILE = { stage: 'stage', decoration: 'deco', gift: 'gift', action: 'action' };
  const LOOKS = ['decoration', 'gift', 'action'];

  // Hit box of each picture (fractions of the canvas), from the asset build.
  const HIT = {
    rabbit_stage_1: [0.264, 0.228, 0.733, 0.868], rabbit_stage_2: [0.209, 0.106, 0.794, 0.945], rabbit_stage_3: [0.212, 0.032, 0.758, 0.929],
    rabbit_deco_1: [0.206, 0.106, 0.797, 0.949], rabbit_deco_2: [0.161, 0.103, 0.849, 0.949], rabbit_deco_3: [0.203, 0.109, 0.797, 0.958],
    rabbit_deco_4: [0.206, 0.109, 0.797, 0.974], rabbit_deco_5: [0.127, 0.074, 0.873, 0.949], rabbit_deco_6: [0.209, 0.109, 0.794, 0.952],
    rabbit_deco_7: [0.206, 0.109, 0.797, 0.965], rabbit_deco_8: [0.167, 0.109, 0.842, 0.952],
    rabbit_gift_1: [0.206, 0.109, 0.797, 0.949], rabbit_gift_2: [0.079, 0.029, 0.991, 0.961], rabbit_gift_3: [0.206, 0.109, 0.8, 0.949], rabbit_gift_4: [0.209, 0.023, 0.8, 0.99],
    rabbit_action_1: [0.218, 0.087, 0.782, 0.945], rabbit_action_2: [0.221, 0.093, 0.776, 0.945], rabbit_action_3: [0.215, 0.093, 0.785, 0.949],
    rabbit_action_4: [0.215, 0.08, 0.782, 0.949], rabbit_action_5: [0.185, 0.064, 0.812, 0.945], rabbit_action_6: [0.191, 0.28, 0.806, 0.945],
    cat_stage_1: [0.233, 0.261, 0.773, 0.949], cat_stage_2: [0.197, 0.109, 0.806, 0.949], cat_stage_3: [0.161, 0.01, 0.836, 0.949],
    cat_deco_1: [0.252, 0.074, 0.752, 0.945], cat_deco_2: [0.242, 0.142, 0.755, 0.945], cat_deco_3: [0.227, 0.17, 0.776, 0.949],
    cat_deco_4: [0.246, 0.148, 0.755, 0.945], cat_deco_5: [0.239, 0.145, 0.761, 0.945], cat_deco_6: [0.255, 0.093, 0.749, 0.945],
    cat_gift_1: [0.2, 0.219, 0.797, 0.945], cat_gift_2: [0.212, 0.129, 0.791, 0.945], cat_gift_3: [0.106, 0.325, 0.894, 0.945],
    cat_gift_4: [0.158, 0.293, 0.842, 0.945], cat_gift_5: [0.264, 0.026, 0.733, 0.945], cat_gift_6: [0.206, 0.142, 0.791, 0.945],
    cat_action_1: [0.242, 0.158, 0.761, 0.945], cat_action_2: [0.191, 0.109, 0.812, 0.945], cat_action_3: [0.218, 0.145, 0.779, 0.945],
    cat_action_4: [0.152, 0.315, 0.852, 0.945], cat_action_5: [0.088, 0.379, 0.906, 0.945], cat_action_6: [0.1, 0.309, 0.9, 0.945],
  };

  // ---- Unlock order -------------------------------------------------------
  // Item ids: "<form>.form" or "<form>.<category>.<n>". Always open: the rabbit
  // and its first stage. The rabbit's first ten unlocks come first, then the
  // cat appears and gets its first ten, then the rest of each.
  const RABBIT_ORDER = ['decoration.1', 'gift.1', 'stage.2', 'action.1', 'decoration.2', 'gift.2', 'action.2', 'decoration.3', 'stage.3', 'gift.3',
    'action.3', 'decoration.4', 'action.4', 'decoration.5', 'gift.4', 'action.5', 'decoration.6', 'action.6', 'decoration.7', 'decoration.8'].map((id) => `1.${id}`);
  const CAT_ORDER = ['form', 'decoration.1', 'gift.1', 'stage.2', 'action.1', 'decoration.2', 'gift.2', 'action.2', 'decoration.3', 'stage.3',
    'gift.3', 'action.3', 'decoration.4', 'gift.4', 'action.4', 'decoration.5', 'gift.5', 'action.5', 'decoration.6', 'gift.6', 'action.6'].map((id) => `2.${id}`);
  const UNLOCK_ORDER = [...RABBIT_ORDER.slice(0, 10), ...CAT_ORDER.slice(0, 10), ...RABBIT_ORDER.slice(10), ...CAT_ORDER.slice(10)];
  const ALWAYS_OPEN = new Set(['1.form', '1.stage.1', '2.stage.1']);

  const picture = (form, category, n) => `${FORMS[form].key}_${FILE[category]}_${n}`;
  const src = (name, thumb = false) => `${ASSETS}${name}${thumb ? '_thumb' : ''}.png`;

  // ---- State -------------------------------------------------------------
  const blankSelection = () => ({ form: 1, stage: 1, decoration: 0, gift: 0, action: 0 });
  const defaults = () => ({
    version: VERSION,
    enabled: false,
    position: null,
    selected: blankSelection(),
    unlockStep: 0,
    countedMilestones: {},
    fresh: [],
  });

  // Same rounding as the % next to the progress bar.
  function percentOf(plan) {
    const target = Number(plan.targetWords) || 0;
    return target ? Math.round((countWords(plan.content) / target) * 100) : 0;
  }

  // Milestones every project has already reached. Used as the starting point
  // the first time the pet runs (and after a demo reset), so existing progress
  // does not unlock anything by itself.
  function reachedMilestones() {
    const reached = {};
    storage.getPlans().forEach((plan) => {
      const list = MILESTONES.filter((milestone) => percentOf(plan) >= milestone);
      if (list.length) reached[String(plan.id)] = list;
    });
    return reached;
  }

  function load() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
      saved = null;
    }
    if (!saved || typeof saved !== 'object') return null;
    const state = defaults();
    state.enabled = Boolean(saved.enabled);
    state.position = saved.position && Number.isFinite(saved.position.x) && Number.isFinite(saved.position.y) ? saved.position : null;
    // A save from the first pet version: keep the switch and position, start
    // the unlock path again from today's progress.
    if (saved.version !== VERSION) {
      state.countedMilestones = reachedMilestones();
      return state;
    }
    state.selected = { ...state.selected, ...saved.selected };
    state.unlockStep = Math.max(0, Math.min(UNLOCK_ORDER.length, Number(saved.unlockStep) || 0));
    state.countedMilestones = saved.countedMilestones && typeof saved.countedMilestones === 'object' ? saved.countedMilestones : {};
    state.fresh = Array.isArray(saved.fresh) ? saved.fresh.filter((id) => UNLOCK_ORDER.includes(id)) : [];
    return state;
  }

  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  let state = load();
  if (!state) {
    state = defaults();
    state.countedMilestones = reachedMilestones();
  }

  function isOpen(id) {
    if (ALWAYS_OPEN.has(id) && (id.startsWith('1.') || isOpen('2.form'))) return true;
    const index = UNLOCK_ORDER.indexOf(id);
    return index !== -1 && index < state.unlockStep;
  }
  const itemOpen = (form, category, n) => (category === 'form' ? isOpen(`${n}.form`) : isOpen(`${form}.${category}.${n}`));

  // Drops any choice that is not (or no longer) unlocked.
  function validateSelection() {
    const sel = state.selected;
    if (!FORMS[sel.form] || !isOpen(`${sel.form}.form`)) sel.form = 1;
    const valid = (category, n) => Number.isInteger(n) && n >= 1 && n <= FORMS[sel.form][category].length && itemOpen(sel.form, category, n);
    if (!valid('stage', sel.stage)) sel.stage = 1;
    LOOKS.forEach((category) => {
      if (sel[category] !== 0 && !valid(category, sel[category])) sel[category] = 0;
    });
    // Only one of decoration / gift / action is shown at a time.
    const worn = LOOKS.filter((category) => sel[category]);
    worn.slice(1).forEach((category) => { sel[category] = 0; });
  }
  validateSelection();
  save();

  function labelOf(id) {
    const [form, category, n] = id.split('.');
    const forms = FORMS[form];
    if (category === 'form') return forms.name;
    return `${forms.name} · ${forms[category][Number(n) - 1]}`;
  }

  function thumbOf(id) {
    const [form, category, n] = id.split('.');
    return category === 'form' ? src(picture(form, 'stage', 2), true) : src(picture(form, category, n), true);
  }

  // ---- DOM ---------------------------------------------------------------
  const MENUS = [
    { name: 'decoration', label: 'Decoration' },
    { name: 'gift', label: 'Gift' },
    { name: 'form', label: 'Form' },
    { name: 'stage', label: 'Evolve' },
    { name: 'action', label: 'Action' },
  ];

  const pet = document.createElement('div');
  pet.className = 'pet';
  pet.hidden = true;
  pet.style.width = `${SIZE.w}px`;
  pet.style.height = `${SIZE.h}px`;
  pet.innerHTML = `
    <div class="pet-toast" aria-live="polite"><span class="pet-toast-gift"><img alt=""></span><span class="pet-toast-text"></span></div>
    ${MENUS.map(({ name, label }) => `<button class="pet-bubble" type="button" data-menu="${name}" aria-expanded="false"><i class="pet-dot"></i><i class="pet-dot"></i><span>${label}</span><b class="pet-new" aria-hidden="true"></b></button>`).join('')}
    ${MENUS.map(({ name, label }) => `<div class="pet-tray" data-menu="${name}" role="group" aria-label="${label}"><div class="pet-tray-head"><span class="pet-tray-title">${label}</span><span class="pet-tray-count"></span></div><div class="pet-tray-grid"></div></div>`).join('')}
    <button class="pet-body" type="button" aria-label="Your writing pet" aria-expanded="false"><span class="pet-shadow" aria-hidden="true"></span><span class="pet-sprite"><img class="pet-img" alt="" draggable="false"></span><span class="pet-hit"></span><b class="pet-new" aria-hidden="true"></b></button>
    <span class="pet-leave-hint" aria-hidden="true">Release to put on your desktop</span>`;
  const anchor = document.getElementById('floatingPanelLayer');
  if (anchor) anchor.after(pet); else document.body.append(pet);

  const body = pet.querySelector('.pet-body');
  // The button never moves (so fast clicks always land); the sprite inside it
  // plays the hop / pop animations. Only .pet-hit, sized to the visible
  // picture, takes the mouse, so the transparent canvas around it doesn't
  // block the editor.
  const sprite = pet.querySelector('.pet-sprite');
  const img = pet.querySelector('.pet-img');
  const hit = pet.querySelector('.pet-hit');
  const toast = pet.querySelector('.pet-toast');
  const bubbles = Object.fromEntries([...pet.querySelectorAll('.pet-bubble')].map((el) => [el.dataset.menu, el]));
  const trays = Object.fromEntries([...pet.querySelectorAll('.pet-tray')].map((el) => [el.dataset.menu, el]));
  const toggle = document.getElementById('petToggle');

  // Preload the current form's pictures so switching never flashes.
  const preloaded = new Set();
  function preload(form) {
    if (preloaded.has(form)) return;
    preloaded.add(form);
    ['stage', ...LOOKS].forEach((category) => FORMS[form][category].forEach((_, i) => {
      new Image().src = src(picture(form, category, i + 1));
    }));
  }

  // ---- Rendering ---------------------------------------------------------
  function currentPicture() {
    const sel = state.selected;
    const look = LOOKS.find((category) => sel[category]);
    return look ? picture(sel.form, look, sel[look]) : picture(sel.form, 'stage', sel.stage);
  }

  function renderPet(animate = false) {
    const name = currentPicture();
    const box = HIT[name] || [0.2, 0.1, 0.8, 0.95];
    hit.style.left = `${box[0] * 100}%`;
    hit.style.top = `${box[1] * 100}%`;
    hit.style.width = `${(box[2] - box[0]) * 100}%`;
    hit.style.height = `${(box[3] - box[1]) * 100}%`;
    const next = src(name);
    renderDesktop();
    if (img.getAttribute('src') === next) return;
    img.src = next;
    if (animate) replay(sprite, 'is-changing');
  }

  function replay(element, className) {
    element.classList.remove(className);
    void element.offsetWidth; // restart the CSS animation
    element.classList.add(className);
  }

  const LOCK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/></svg>';

  function option({ thumb, label, selected, locked, comingSoon, fresh, onPick }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pet-option';
    button.classList.toggle('is-selected', selected);
    button.classList.toggle('is-locked', locked);
    button.classList.toggle('is-fresh', fresh);
    button.setAttribute('aria-pressed', String(selected));
    button.setAttribute('aria-label', comingSoon ? 'Locked' : locked ? 'Keep writing to unlock' : label);
    if (locked) button.setAttribute('aria-disabled', 'true');
    if (comingSoon) {
      button.innerHTML = LOCK_ICON;
    } else {
      const picture = document.createElement('img');
      picture.src = thumb;
      picture.alt = '';
      picture.draggable = false;
      button.append(picture);
      if (locked) button.insertAdjacentHTML('beforeend', `<span class="pet-option-lock">${LOCK_ICON}</span>`);
    }
    button.addEventListener('click', () => {
      if (locked) {
        replay(button, 'is-shaking');
        return;
      }
      onPick();
    });
    return button;
  }

  const isFresh = (id) => state.fresh.includes(id);

  function trayItems(menu) {
    const sel = state.selected;
    const form = sel.form;
    if (menu === 'form') {
      return [
        ...[1, 2].map((value) => ({
          id: `${value}.form`,
          thumb: src(picture(value, 'stage', 2), true),
          label: FORMS[value].name,
          selected: form === value,
          locked: !isOpen(`${value}.form`),
          onPick: () => select({ form: value }),
        })),
        { comingSoon: true, locked: true, selected: false },
      ];
    }
    const category = menu;
    return FORMS[form][category].map((label, index) => {
      const n = index + 1;
      const id = `${form}.${category}.${n}`;
      const looks = LOOKS.includes(category);
      return {
        id,
        thumb: src(picture(form, category, n), true),
        label,
        selected: looks ? sel[category] === n : !LOOKS.some((look) => sel[look]) && sel.stage === n,
        locked: !itemOpen(form, category, n),
        // Clicking what is shown takes it off again.
        onPick: () => select(looks ? { [category]: sel[category] === n ? 0 : n } : { stage: n }),
      };
    });
  }

  function renderTray(menu) {
    const tray = trays[menu];
    const items = trayItems(menu);
    const real = items.filter((item) => !item.comingSoon);
    tray.querySelector('.pet-tray-count').textContent = `${real.filter((item) => !item.locked).length}/${real.length}`;
    const grid = tray.querySelector('.pet-tray-grid');
    // 6 → 3 × 2, 8 → 4 × 2; up to five sit in one row.
    grid.style.setProperty('--cols', String(items.length <= 5 ? items.length : Math.ceil(items.length / 2)));
    grid.replaceChildren(...items.map((item) => option({ ...item, fresh: item.id ? isFresh(item.id) : false })));
  }

  // A dot on each bubble with something new in it, and on the pet itself.
  function renderBadges() {
    const form = state.selected.form;
    const freshIn = (menu) => state.fresh.some((id) => (menu === 'form' ? id.endsWith('.form') : id.startsWith(`${form}.${menu}.`)));
    MENUS.forEach(({ name }) => bubbles[name].classList.toggle('has-new', freshIn(name)));
    body.classList.toggle('has-new', state.fresh.length > 0);
    desktop?.document.querySelector('.pet-desktop-stage')?.classList.toggle('has-new', state.fresh.length > 0);
  }

  function select(change) {
    const sel = state.selected;
    if ('form' in change && change.form !== sel.form) {
      sel.form = change.form;
      LOOKS.forEach((category) => { sel[category] = 0; });
      preload(sel.form);
    }
    if ('stage' in change) {
      sel.stage = change.stage;
      LOOKS.forEach((category) => { sel[category] = 0; });
    }
    LOOKS.forEach((category) => {
      if (!(category in change)) return;
      LOOKS.forEach((other) => { sel[other] = 0; });
      sel[category] = change[category];
    });
    validateSelection();
    save();
    renderPet(true);
    if (openMenu) {
      renderTray(openMenu);
      layoutTray(openMenu);
    }
    renderBadges();
  }

  // ---- Position ----------------------------------------------------------
  let position = { x: 0, y: 0 };

  // Default spot: just right of the sidebar, bottom level with the Archive.
  function defaultPosition() {
    const sidebar = document.querySelector('.sidebar');
    const archive = document.querySelector('.archive-box');
    const sideRect = sidebar?.getClientRects().length ? sidebar.getBoundingClientRect() : null;
    const archiveRect = archive?.getClientRects().length ? archive.getBoundingClientRect() : null;
    // Far enough right that the Form bubble on its left clears the sidebar.
    const x = sideRect ? sideRect.right + 92 : 16;
    const bottom = archiveRect ? archiveRect.bottom : window.innerHeight - 8;
    // The feet sit 5% above the canvas bottom.
    return { x, y: bottom - SIZE.h * 0.95 };
  }

  const clamp = ({ x, y }) => ({
    x: Math.round(Math.min(Math.max(0, x), Math.max(0, window.innerWidth - SIZE.w))),
    y: Math.round(Math.min(Math.max(0, y), Math.max(0, window.innerHeight - SIZE.h))),
  });

  function place(next) {
    position = clamp(next);
    pet.style.transform = `translate(${position.x}px, ${position.y}px)`;
  }

  const placeFromState = () => place(state.position || defaultPosition());

  // ---- Bubbles and trays: placement with edge flipping -------------------
  let menuOpen = false;
  let openMenu = null;

  // Preferred angle of each bubble (degrees, 0 = right, 90 = up):
  // Decoration on top, Gift upper-left, Form left, Evolve right, Action
  // upper-right. Placed in this order of priority.
  const PREFERRED = { decoration: 90, form: 180, stage: 0, gift: 148, action: 32 };
  const PRIORITY = ['decoration', 'form', 'stage', 'gift', 'action'];
  // Two rings of candidate spots; the outer one is used near edges, where a
  // single ring has no room for five bubbles.
  const RINGS = [{ x: 104, y: 86, cost: 0 }, { x: 168, y: 134, cost: 70 }];
  const center = () => ({ x: SIZE.w * BODY_CENTER.x, y: SIZE.h * BODY_CENTER.y });
  const bubbleAngle = {};

  // How far (px) a box, given relative to the pet, sticks out of the window.
  function overflow(left, top, width, height) {
    const x = position.x + left;
    const y = position.y + top;
    return Math.max(0, EDGE - x) + Math.max(0, EDGE - y)
      + Math.max(0, x + width - (window.innerWidth - EDGE)) + Math.max(0, y + height - (window.innerHeight - EDGE));
  }

  // Each bubble, in order of priority, takes the free spot closest to its
  // preferred angle: inside the window, clear of the pet and of the bubbles
  // already placed. Near an edge they swing round to the free side.
  function layoutBubbles() {
    const c = center();
    const box = HIT[currentPicture()] || [0.2, 0.1, 0.8, 0.95];
    const petRect = { left: box[0] * SIZE.w + 6, top: box[1] * SIZE.h + 6, w: (box[2] - box[0]) * SIZE.w - 12, h: (box[3] - box[1]) * SIZE.h - 12 };
    const overlap = (a, b) => a.left < b.left + b.w + 4 && b.left < a.left + a.w + 4 && a.top < b.top + b.h + 4 && b.top < a.top + a.h + 4;
    const placed = [];
    const picks = {};
    PRIORITY.forEach((name) => {
      const w = bubbles[name].offsetWidth;
      const h = bubbles[name].offsetHeight;
      let best = null;
      RINGS.forEach((ring) => {
        for (let angle = 0; angle < 360; angle += 15) {
          const rad = (angle * Math.PI) / 180;
          const x = c.x + ring.x * Math.cos(rad);
          const y = c.y - ring.y * Math.sin(rad);
          const rect = { angle, x, y, left: x - w / 2, top: y - h / 2, w, h };
          const turn = Math.abs(((angle - PREFERRED[name] + 540) % 360) - 180);
          const hits = placed.filter((other) => overlap(rect, other)).length + Number(overlap(rect, petRect));
          const score = overflow(rect.left, rect.top, w, h) * 1e4 + hits * 1e6 + turn + ring.cost;
          if (!best || score < best.score) best = { score, rect };
        }
      });
      placed.push(best.rect);
      picks[name] = best.rect;
    });
    PRIORITY.forEach((name) => {
      const el = bubbles[name];
      const p = picks[name];
      bubbleAngle[name] = p.angle;
      el.style.setProperty('--x', `${p.x}px`);
      el.style.setProperty('--y', `${p.y}px`);
      // Thought dots run from the bubble's edge back towards the pet, close
      // to the bubble so they never sit on the pet itself.
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const length = Math.hypot(dx, dy) || 1;
      const edge = Math.min(p.w / 2 / Math.max(Math.abs(dx) / length, 0.01), p.h / 2 / Math.max(Math.abs(dy) / length, 0.01));
      el.style.setProperty('--tx', `${dx}px`);
      el.style.setProperty('--ty', `${dy}px`);
      el.style.setProperty('--f1', String(Math.min(0.6, (edge + 7) / length)));
      el.style.setProperty('--f2', String(Math.min(0.75, (edge + 17) / length)));
    });
  }

  function bubbleRect(name) {
    const el = bubbles[name];
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const x = parseFloat(el.style.getPropertyValue('--x')) - w / 2;
    const y = parseFloat(el.style.getPropertyValue('--y')) - h / 2;
    return { x1: x, y1: y, x2: x + w, y2: y + h };
  }

  function layoutTray(name) {
    const tray = trays[name];
    const gap = 8;
    const b = bubbleRect(name);
    const bw = b.x2 - b.x1;
    const bh = b.y2 - b.y1;
    const tw = tray.offsetWidth;
    const th = tray.offsetHeight;
    const spots = {
      left: { x: b.x1 - gap - tw, y: b.y1 + bh / 2 - th / 2, origin: 'right center' },
      right: { x: b.x2 + gap, y: b.y1 + bh / 2 - th / 2, origin: 'left center' },
      up: { x: b.x1 + bw / 2 - tw / 2, y: b.y1 - gap - th, origin: 'center bottom' },
      down: { x: b.x1 + bw / 2 - tw / 2, y: b.y2 + gap, origin: 'center top' },
    };
    const rad = (bubbleAngle[name] * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const primary = cos < -0.5 ? 'left' : cos > 0.5 ? 'right' : sin > 0 ? 'up' : 'down';
    const opposite = { left: 'right', right: 'left', up: 'down', down: 'up' }[primary];
    // A tray should cover neither the pet nor the bubbles (its own least of all).
    const box = HIT[currentPicture()] || [0.2, 0.1, 0.8, 0.95];
    const obstacles = [{ x1: box[0] * SIZE.w + 6, y1: box[1] * SIZE.h + 6, x2: box[2] * SIZE.w - 6, y2: box[3] * SIZE.h - 6, weight: 2 }];
    MENUS.forEach((menu) => obstacles.push({ ...bubbleRect(menu.name), weight: menu.name === name ? 3 : 1 }));
    const covered = (s) => obstacles.reduce((sum, o) => {
      const w = Math.min(s.x + tw, o.x2) - Math.max(s.x, o.x1);
      const h = Math.min(s.y + th, o.y2) - Math.max(s.y, o.y1);
      return sum + (w > 0 && h > 0 ? w * h * o.weight : 0);
    }, 0);
    // Slides a spot back inside the window (used near corners).
    const inside = (s) => ({
      ...s,
      x: Math.min(Math.max(s.x, EDGE - position.x), window.innerWidth - EDGE - position.x - tw),
      y: Math.min(Math.max(s.y, EDGE - position.y), window.innerHeight - EDGE - position.y - th),
    });
    // Beside the bubble first (its own side, then the others); if all of
    // those are crowded, above or below the whole group of bubbles.
    const rects = MENUS.map((menu) => bubbleRect(menu.name));
    const groupTop = Math.min(box[1] * SIZE.h, ...rects.map((r) => r.y1));
    const groupBottom = Math.max(box[3] * SIZE.h, ...rects.map((r) => r.y2));
    const centreX = b.x1 + bw / 2 - tw / 2;
    const candidates = [
      ...[primary, opposite, 'up', 'down', 'left', 'right'].map((k) => spots[k]),
      { x: centreX, y: groupTop - gap - th, origin: 'center bottom' },
      { x: centreX, y: groupBottom + gap, origin: 'center top' },
    ];
    let spot = null;
    let bestScore = Infinity;
    candidates.forEach((raw, rank) => {
      const s = inside(raw);
      const moved = Math.abs(s.x - raw.x) + Math.abs(s.y - raw.y);
      const score = covered(s) * 10 + moved * 4 + rank * 30;
      if (score < bestScore) {
        bestScore = score;
        spot = s;
      }
    });
    tray.style.left = `${spot.x}px`;
    tray.style.top = `${spot.y}px`;
    tray.style.transformOrigin = spot.origin;
  }

  function openBubbles() {
    menuOpen = true;
    pet.classList.add('is-open');
    body.setAttribute('aria-expanded', 'true');
    layoutBubbles();
  }

  function closeAll() {
    if (!menuOpen && !openMenu) return;
    menuOpen = false;
    setMenu(null);
    pet.classList.remove('is-open');
    body.setAttribute('aria-expanded', 'false');
  }

  function setMenu(name) {
    openMenu = name;
    Object.entries(trays).forEach(([key, tray]) => tray.classList.toggle('is-open', key === name));
    Object.entries(bubbles).forEach(([key, bubble]) => {
      bubble.classList.toggle('is-active', key === name);
      bubble.setAttribute('aria-expanded', String(key === name));
    });
    if (!name) return;
    renderTray(name);
    layoutTray(name);
    // Opening a tray counts as having seen what is new in it: the dots stay
    // on the items until the next change, the bubble's dot goes now.
    const form = state.selected.form;
    const before = state.fresh.length;
    state.fresh = state.fresh.filter((id) => (name === 'form' ? !id.endsWith('.form') : !id.startsWith(`${form}.${name}.`)));
    if (state.fresh.length !== before) {
      save();
      renderBadges();
    }
  }

  MENUS.forEach(({ name }) => {
    bubbles[name].addEventListener('click', () => setMenu(openMenu === name ? null : name));
  });

  // ---- Unlocking ---------------------------------------------------------
  let toastTimer = null;

  // A newer note replaces the one on screen, so a burst of unlocks never
  // leaves a queue of notes playing for minutes.
  function showToast(text, thumb) {
    clearTimeout(toastTimer);
    toast.querySelector('.pet-toast-text').textContent = text;
    const gift = toast.querySelector('.pet-toast-gift');
    gift.hidden = !thumb;
    if (thumb) gift.querySelector('img').src = thumb;
    // Above the pet unless it sits at the top of the window.
    toast.classList.toggle('is-below', position.y < 110);
    replay(toast, 'is-visible');
    if (thumb) replay(sprite, 'is-celebrating');
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }

  // Unlocks `count` items; returns how many were left to unlock.
  function unlock(count = 1) {
    const ids = UNLOCK_ORDER.slice(state.unlockStep, state.unlockStep + count);
    if (!ids.length) return 0;
    state.unlockStep += ids.length;
    state.fresh.push(...ids);
    save();
    if (openMenu) renderTray(openMenu);
    renderBadges();
    const desktopSprite = desktop?.document.querySelector('.pet-sprite');
    if (desktopSprite) replay(desktopSprite, 'is-celebrating');
    if (!pet.hidden) {
      const last = ids[ids.length - 1];
      showToast(ids.length === 1 ? `Unlocked ${labelOf(last)}!` : `Unlocked ${ids.length} new items!`, thumbOf(last));
    }
    return ids.length;
  }

  // Each project counts once at every 10%. Falling back below a milestone
  // (deleting text) neither locks anything nor lets it count again.
  function checkMilestones() {
    let gained = 0;
    storage.getPlans().forEach((plan) => {
      const id = String(plan.id);
      const percent = percentOf(plan);
      const counted = state.countedMilestones[id] || [];
      MILESTONES.forEach((milestone) => {
        if (percent >= milestone && !counted.includes(milestone)) {
          counted.push(milestone);
          gained += 1;
        }
      });
      if (counted.length) state.countedMilestones[id] = counted;
    });
    if (!gained) return;
    save();
    unlock(gained);
  }

  // app.js saves the project in its own listener (registered earlier), so the
  // plan read here already has the new text.
  document.addEventListener('paragraphs:change', checkMilestones);

  function demoReset() {
    state.unlockStep = 0;
    state.selected = blankSelection();
    state.countedMilestones = reachedMilestones();
    state.fresh = [];
    save();
    renderPet(true);
    if (openMenu) renderTray(openMenu);
    renderBadges();
    showToast('Pet reset', null);
  }

  // ---- Pointer: hold to drag, click to open ------------------------------
  let press = null;
  let suppressClick = false;

  body.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    // Keeps focus (and the caret) in the editor while the pet is used.
    event.preventDefault();
    suppressClick = false;
    press = { id: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - position.x, offsetY: event.clientY - position.y, dragging: false, moved: false };
    press.timer = setTimeout(() => {
      if (!press || press.moved) return;
      press.dragging = true;
      body.setPointerCapture(press.id);
      closeAll();
      pet.classList.add('is-dragging');
    }, HOLD_MS);
  });

  body.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    if (press.dragging) {
      place({ x: event.clientX - press.offsetX, y: event.clientY - press.offsetY });
      pet.classList.toggle('is-leaving', canPopOut && outsideWindow(event));
      return;
    }
    // Moving before the hold completes is not a click and not a drag.
    if (Math.hypot(event.clientX - press.startX, event.clientY - press.startY) > MOVE_TOLERANCE) press.moved = true;
  });

  function endPress(event) {
    if (!press || event.pointerId !== press.id) return;
    clearTimeout(press.timer);
    const leaving = press.dragging && event.type === 'pointerup' && canPopOut && outsideWindow(event);
    if (press.dragging) {
      pet.classList.remove('is-dragging', 'is-leaving');
      state.position = { ...position };
      save();
    }
    suppressClick = press.dragging || press.moved || event.type === 'pointercancel';
    press = null;
    if (leaving) popOut();
  }
  body.addEventListener('pointerup', endPress);
  body.addEventListener('pointercancel', endPress);

  body.addEventListener('click', (event) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (event.shiftKey && event.altKey) {
      demoReset();
      return;
    }
    if (event.shiftKey) {
      if (!unlock(1)) showToast('Everything is unlocked', null);
      return;
    }
    if (menuOpen) closeAll(); else openBubbles();
  });

  // Click anywhere else (capture, so panels that stop propagation still count).
  document.addEventListener('pointerdown', (event) => {
    if (menuOpen && !pet.contains(event.target)) closeAll();
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuOpen) closeAll();
  });

  // ---- Show / hide -------------------------------------------------------
  function applyEnabled() {
    pet.hidden = !state.enabled;
    if (toggle) toggle.setAttribute('aria-checked', String(state.enabled));
    if (!state.enabled) {
      closeAll();
      return;
    }
    placeFromState();
    replay(sprite, 'is-entering');
  }

  toggle?.addEventListener('click', () => {
    state.enabled = !state.enabled;
    save();
    if (!state.enabled && desktop) desktop.close();
    applyEnabled();
  });

  // ---- On the desktop: Document Picture-in-Picture -----------------------
  // A web page cannot draw outside the browser window, so a pet dragged out
  // of it moves into a Picture-in-Picture window: a small always-on-top
  // window the writer can put anywhere on the screen (drag it by its top
  // bar). Double-clicking the pet there brings the writing page back and the
  // pet with it; closing that window does the same.
  // Browsers without the API keep the pet inside the page.
  let desktop = null;

  function outsideWindow(event) {
    return event.clientX < 0 || event.clientY < 0 || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight;
  }

  const tr = (text) => (window.i18n?.lang === 'zh' ? window.i18n.translate(text) ?? text : text);

  // The page's stylesheets, copied so the desktop window looks the same.
  function copyStyles(target) {
    [...document.styleSheets].forEach((sheet) => {
      try {
        const style = target.document.createElement('style');
        style.textContent = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
        target.document.head.append(style);
      } catch {
        if (!sheet.href) return;
        const link = target.document.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        target.document.head.append(link);
      }
    });
  }

  function renderDesktop() {
    if (!desktop) return;
    const doc = desktop.document;
    doc.documentElement.dataset.theme = document.documentElement.dataset.theme;
    const image = doc.querySelector('.pet-img');
    const next = new URL(src(currentPicture()), location.href).href;
    if (image && image.src !== next) image.src = next;
  }

  async function popOut() {
    if (desktop) return;
    closeAll();
    let win;
    try {
      // Needs the user activation of the drag that just ended.
      win = await window.documentPictureInPicture.requestWindow({ width: 220, height: 240 });
    } catch {
      showToast('Drag it out a little faster to put it on your desktop', null);
      return;
    }
    desktop = win;
    copyStyles(win);
    const doc = win.document;
    doc.title = tr('Your writing pet');
    doc.documentElement.lang = document.documentElement.lang;
    doc.documentElement.classList.add('pet-desktop-root');
    doc.body.className = 'pet-desktop';
    doc.body.innerHTML = `
      <div class="pet-desktop-stage" title="${tr('Double-click to go back to writing')}">
        <span class="pet-shadow" aria-hidden="true"></span>
        <span class="pet-sprite is-entering"><img class="pet-img" alt="" draggable="false"></span>
        <b class="pet-new" aria-hidden="true"></b>
      </div>
      <p class="pet-desktop-hint">${tr('Double-click to go back to writing')}</p>`;
    const stage = doc.querySelector('.pet-desktop-stage');
    const desktopSprite = doc.querySelector('.pet-sprite');
    stage.addEventListener('click', () => replay(desktopSprite, 'is-changing'));
    stage.addEventListener('dblclick', backToWriting);
    renderDesktop();
    renderBadges();
    pet.hidden = true;
    // Closed by double-click, by its own close button, or by the page going
    // away: the pet comes back into the page.
    win.addEventListener('pagehide', () => {
      desktop = null;
      applyEnabled();
    }, { once: true });
  }

  function backToWriting() {
    // Allowed here because the double-click is a user gesture in the
    // Picture-in-Picture window; it brings the writing tab to the front.
    window.focus();
    desktop?.close();
  }

  const canPopOut = 'documentPictureInPicture' in window;
  new MutationObserver(renderDesktop).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  window.addEventListener('resize', () => {
    if (pet.hidden) return;
    placeFromState();
    if (menuOpen) layoutBubbles();
    if (openMenu) layoutTray(openMenu);
  });
  // Until the pet is moved by hand it follows the sidebar's width.
  const sidebar = document.querySelector('.sidebar');
  if (sidebar && 'ResizeObserver' in window) {
    new ResizeObserver(() => {
      if (!pet.hidden && !state.position) placeFromState();
    }).observe(sidebar);
  }

  preload(state.selected.form);
  renderPet();
  renderBadges();
  applyEnabled();
})();
