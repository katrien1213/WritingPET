// One record per project holding its thesis and paragraphs, so the editor,
// the Structure panel, the Coach and the progress bar all edit the same thing.
//
//   writingpet_paragraphs_<projectId> = {
//     thesis,
//     paragraphs: [{ id, intent, points, text, weight, status, statusManual,
//                    evidence, scaffoldLevel, history }]
//   }
//
// The first time a project is opened the record is built from the V1 keys
// (paragraph plan, outline map, guided answers, the draft itself). Those keys
// are only ever read here, never changed or removed.
const paragraphStore = (() => {
  const KEY_PREFIX = 'writingpet_paragraphs_';
  // Every per-project key added in V2: copied on duplicate, removed on delete.
  const PROJECT_KEYS = [KEY_PREFIX, 'writingpet_sources_notes_', 'writingpet_coach_log_', 'writingpet_canvas_', 'writingpet_canvas_log_'];
  const MAX_PARAGRAPHS = 20; // the V1 setup form's limit
  const DEFAULT_COUNT = 3;
  const DEFAULT_WORDS = 150; // expected length of a paragraph when there is no target
  const STATUSES = ['empty', 'idea', 'rough', 'drafted', 'revised'];
  const LEVELS = [0, 1, 2, 3];
  // Text the V1 outline put in new boxes; it says nothing about the writer's plan.
  const OUTLINE_PLACEHOLDERS = new Set([
    'What is this piece arguing?',
    'Opening: why does this question matter?',
    'Closing: what should the reader now think?',
    'Point: what claim, backed by which source?',
  ]);
  const TOKENS = new RegExp(STICKER_TOKEN.source, 'g');

  const cache = new Map();
  let lastOrigin = '';
  let counter = 0;

  const key = (planId) => `${KEY_PREFIX}${planId}`;
  const weights = () => workbench.weights;
  const findPlan = (planId) => storage.getPlans().find((plan) => String(plan.id) === String(planId));
  const newId = () => `p${Date.now().toString(36)}${(counter += 1).toString(36)}`;
  const isText = (value) => typeof value === 'string';
  const hasWords = (value) => isText(value) && value.trim() !== '';

  function readJSON(storageKey) {
    try {
      return JSON.parse(localStorage.getItem(storageKey));
    } catch (error) {
      return null;
    }
  }

  function write(planId, data) {
    try {
      localStorage.setItem(key(planId), JSON.stringify(data));
    } catch (error) {
      console.warn('Paragraphs could not be saved:', error);
    }
  }

  function blank(weight = 0) {
    return { id: newId(), intent: '', points: [], text: '', weight, status: 'empty', statusManual: false, evidence: [], scaffoldLevel: 3, history: [] };
  }

  function roleOf(index, count) {
    if (index === 0) return 'Opening';
    if (index === count - 1) return 'Closing';
    return 'Point';
  }

  // Whole numbers, at least 1 each, summing to 100, in proportion to the old values.
  function balance(list) {
    const { apportion, MIN_WEIGHT } = weights();
    const spare = 100 - list.length * MIN_WEIGHT;
    const shares = apportion(list.map(({ weight }) => Math.max(0, (Number(weight) || 0) - MIN_WEIGHT)), spare);
    list.forEach((paragraph, index) => { paragraph.weight = MIN_WEIGHT + shares[index]; });
  }

  function weightsAreValid(list) {
    return list.every(({ weight }) => Number.isInteger(weight) && weight >= 1)
      && list.reduce((sum, { weight }) => sum + weight, 0) === 100;
  }

  // Splitting the draft

  // Sticker tokens are JSON with escaped newlines, so a blank line never falls
  // inside one and splitting on blank lines cannot cut a sticker in half.
  function splitText(text) {
    return (text || '').split(/\n[ \t]*\n\s*/).map((part) => part.replace(/\s+$/, '')).filter(hasWords);
  }

  const joinTexts = (texts) => texts.filter(hasWords).join('\n\n');

  // Exactly `count` entries; anything beyond goes into the last one.
  function fitTexts(texts, count) {
    if (texts.length > count) return [...texts.slice(0, count - 1), joinTexts(texts.slice(count - 1))];
    return [...texts, ...Array.from({ length: count - texts.length }, () => '')];
  }

  function textsFromPlan(plan, count) {
    const sections = plan.sectionsMode === 'paragraphs' && Array.isArray(plan.sections) ? plan.sections.map((part) => (isText(part) ? part : '')) : [];
    const source = sections.some(hasWords) ? sections : splitText(plan.content);
    return fitTexts(source, count);
  }

  function countFor(plan) {
    const count = Math.floor(Number(plan?.paragraphCount));
    return Number.isFinite(count) && count >= 1 ? Math.min(MAX_PARAGRAPHS, count) : DEFAULT_COUNT;
  }

  // Building the record from V1 data

  function outlineFor(plan) {
    const saved = readJSON(`writingpet_outline_map_${plan.id}`);
    if (isText(saved?.text) && Array.isArray(saved.children)) return saved;
    if (demoProject.isDemo(plan.id)) return demoProject.outline();
    const notes = localStorage.getItem(`writingpet_outline_${plan.id}`);
    if (!hasWords(notes)) return null;
    // The plain outline that came before the map: one point per line.
    return { text: '', children: notes.split('\n').filter(hasWords).map((line) => ({ text: line.trim(), children: [] })) };
  }

  const usable = (text) => hasWords(text) && !OUTLINE_PLACEHOLDERS.has(text.trim());
  const descendants = (node) => (node.children || []).flatMap((child) => [child.text, ...descendants(child)]).filter(usable);

  function guidedHistory(plan, count) {
    const saved = readJSON(`writingpet_guided_${plan.id}`);
    const answers = Array.isArray(saved?.answers) ? saved.answers : [];
    const prompts = demoProject.isDemo(plan.id) ? demoProject.guidedSentences : (typeof guidedWritingPage !== 'undefined' ? guidedWritingPage.prompts : []);
    const byParagraph = Array.from({ length: count }, () => []);
    answers.forEach((answer, index) => {
      if (hasWords(answer)) byParagraph[Math.min(index, count - 1)].push({ kind: 'guided', prompt: prompts[index] || '', text: answer });
    });
    return byParagraph;
  }

  function migrate(plan) {
    const count = countFor(plan);
    const texts = textsFromPlan(plan, count);
    const savedRows = readJSON(`writingpet_structure_${plan.id}`);
    const rows = Array.isArray(savedRows) ? savedRows : [];
    const rowWeights = rows.length === count && rows.every((row) => typeof row?.weight === 'number') && rows.reduce((sum, row) => sum + row.weight, 0) === 100
      ? rows.map((row) => row.weight)
      : weights().defaultWeights(count);
    const outline = outlineFor(plan);
    const branches = outline?.children || [];
    const history = guidedHistory(plan, count);

    const paragraphs = texts.map((text, index) => {
      const paragraph = { ...blank(rowWeights[index]), text, history: history[index] };
      const focus = rows[index]?.focus;
      paragraph.intent = isText(focus) ? focus : '';
      const branch = branches[index];
      if (branch) {
        paragraph.points = descendants(branch);
        if (!hasWords(paragraph.intent) && usable(branch.text)) paragraph.intent = branch.text.trim();
      }
      return paragraph;
    });

    // Plans and outlines longer than the paragraph count end up in the last paragraph.
    const last = paragraphs[paragraphs.length - 1];
    rows.slice(count).forEach((row) => { if (hasWords(row?.focus)) last.points.push(row.focus); });
    branches.slice(count).forEach((branch) => { last.points.push(...[branch.text, ...descendants(branch)].filter(usable)); });

    const data = { thesis: usable(outline?.text) ? outline.text : '', paragraphs };
    balanceIfNeeded(data);
    return derive(data, plan);
  }

  // Keeping records consistent

  function normalize(data) {
    data.thesis = isText(data.thesis) ? data.thesis : '';
    data.paragraphs = data.paragraphs.filter((entry) => entry && typeof entry === 'object').map((entry) => ({
      ...blank(),
      ...entry,
      id: isText(entry.id) && entry.id ? entry.id : newId(),
      intent: isText(entry.intent) ? entry.intent : '',
      points: Array.isArray(entry.points) ? entry.points.filter(isText) : [],
      text: isText(entry.text) ? entry.text : '',
      weight: Number(entry.weight) || 0,
      status: STATUSES.includes(entry.status) ? entry.status : 'empty',
      statusManual: Boolean(entry.statusManual),
      scaffoldLevel: LEVELS.includes(entry.scaffoldLevel) ? entry.scaffoldLevel : 3,
      history: Array.isArray(entry.history) ? entry.history : [],
    }));
    if (!data.paragraphs.length) data.paragraphs.push(blank(100));
    balanceIfNeeded(data);
    return data;
  }

  function balanceIfNeeded(data) {
    if (!weightsAreValid(data.paragraphs)) balance(data.paragraphs);
  }

  function evidenceIn(text) {
    return (text.match(TOKENS) || []).flatMap((token) => {
      try {
        const sticker = JSON.parse(token.slice(1, -1));
        if (!isText(sticker.text)) return [];
        return [{ source: String(sticker.source || ''), refId: sticker.refId ? String(sticker.refId) : '', label: sticker.text, color: String(sticker.color || '') }];
      } catch (error) {
        return [];
      }
    });
  }

  function expectedWords(paragraph, plan) {
    return plan?.targetWords ? Math.max(1, Math.round((plan.targetWords * paragraph.weight) / 100)) : DEFAULT_WORDS;
  }

  function inferStatus(paragraph, plan) {
    const words = countWords(paragraph.text);
    if (!words) return hasWords(paragraph.intent) || paragraph.points.some(hasWords) ? 'idea' : 'empty';
    return words >= expectedWords(paragraph, plan) ? 'drafted' : 'rough';
  }

  // Evidence always mirrors the stickers in the text, so inserting, deleting,
  // undoing or merging can never leave the two out of step.
  function derive(data, plan) {
    data.paragraphs.forEach((paragraph) => {
      paragraph.evidence = evidenceIn(paragraph.text);
      if (!paragraph.statusManual) paragraph.status = inferStatus(paragraph, plan);
    });
    return data;
  }

  function contentOf(data) {
    return joinTexts(data.paragraphs.map(({ text }) => text));
  }

  function mergeText(target, from) {
    target.text = joinTexts([target.text, from.text]);
    target.history = [...target.history, ...from.history];
  }

  // Reading and writing

  function get(planId) {
    if (planId === null || planId === undefined || planId === '') return null;
    const id = String(planId);
    if (cache.has(id)) return cache.get(id);
    const plan = findPlan(id);
    if (!plan) return null;
    const saved = readJSON(key(id));
    let data;
    if (saved && Array.isArray(saved.paragraphs) && saved.paragraphs.length) {
      data = normalize(saved);
      // The draft was edited outside the paragraphs, e.g. back in V1 or in the
      // day split: its text is shared out again, keeping the paragraph plan.
      if (contentOf(data) !== (plan.content || '')) {
        textsFromPlan(plan, data.paragraphs.length).forEach((text, index) => { data.paragraphs[index].text = text; });
      }
      derive(data, plan);
    } else {
      data = migrate(plan);
    }
    write(id, data);
    cache.set(id, data);
    return data;
  }

  function update(planId, change, origin = '') {
    const data = get(planId);
    if (!data) return null;
    const plan = findPlan(planId);
    const result = change ? change(data, plan) : undefined;
    balanceIfNeeded(data);
    derive(data, plan);
    write(planId, data);
    lastOrigin = origin;
    document.dispatchEvent(new CustomEvent('paragraphs:change', { detail: { planId: String(planId), origin } }));
    return result;
  }

  // Writes the paragraphs back into the V1 project fields, so the Archive,
  // word counts and a rollback to V1 all see the same draft.
  function applyToPlan(plan, { deadline = false } = {}) {
    const data = get(plan.id);
    if (!data) return;
    plan.paragraphCount = data.paragraphs.length;
    if (deadline) return; // the V1 day split owns content and sections meanwhile
    plan.content = contentOf(data);
    plan.sections = data.paragraphs.map(({ text }) => text);
    plan.sectionsMode = 'paragraphs';
  }

  // Changes to the list

  function addParagraph(planId, index, origin) {
    return update(planId, (data) => {
      if (data.paragraphs.length >= MAX_PARAGRAPHS) return null;
      const paragraph = blank(100 / data.paragraphs.length);
      const at = index === undefined || index === null ? data.paragraphs.length : Math.max(0, Math.min(data.paragraphs.length, index));
      data.paragraphs.splice(at, 0, paragraph);
      balance(data.paragraphs);
      return paragraph.id;
    }, origin);
  }

  // Text moves into the paragraph before (or after, for the first one).
  function removeParagraph(planId, id, origin) {
    return update(planId, (data) => {
      const index = data.paragraphs.findIndex((paragraph) => paragraph.id === id);
      if (index === -1 || data.paragraphs.length <= 1) return false;
      const [removed] = data.paragraphs.splice(index, 1);
      mergeText(data.paragraphs[Math.max(0, index - 1)], removed);
      balance(data.paragraphs);
      return true;
    }, origin);
  }

  function move(planId, id, beforeId, origin) {
    return update(planId, (data) => {
      const from = data.paragraphs.findIndex((paragraph) => paragraph.id === id);
      if (from === -1 || id === beforeId) return;
      const [moving] = data.paragraphs.splice(from, 1);
      const to = data.paragraphs.findIndex((paragraph) => paragraph.id === beforeId);
      data.paragraphs.splice(to === -1 ? data.paragraphs.length : to, 0, moving);
    }, origin);
  }

  // From the Paragraphs field: like V1, removed paragraphs fold into the last
  // one kept, here with their intent and points as well as their text.
  function resize(planId, count, origin) {
    return update(planId, (data) => {
      const target = Math.min(MAX_PARAGRAPHS, Math.max(1, Math.floor(Number(count)) || 1));
      const list = data.paragraphs;
      if (target > list.length) {
        const share = 100 / list.length;
        while (list.length < target) list.push(blank(share));
      } else if (target < list.length) {
        const removed = list.splice(target);
        const last = list[list.length - 1];
        removed.forEach((paragraph) => {
          mergeText(last, paragraph);
          last.points.push(...[paragraph.intent, ...paragraph.points].filter(hasWords));
        });
      }
      balance(list);
    }, origin);
  }

  // From the Structure tree: root = thesis, children = paragraphs (intent),
  // grandchildren = points. Branches without an id are new paragraphs.
  function restructure(planId, root, origin) {
    return update(planId, (data) => {
      data.thesis = root.text;
      const old = data.paragraphs;
      const byId = new Map(old.map((paragraph) => [paragraph.id, paragraph]));
      const kept = new Set(root.children.map(({ id }) => id).filter((id) => byId.has(id)));
      const share = 100 / Math.max(1, old.length);
      const next = root.children.map((branch) => {
        let paragraph = kept.has(branch.id) ? byId.get(branch.id) : null;
        if (!paragraph) {
          paragraph = blank(share);
          branch.id = paragraph.id;
        }
        paragraph.intent = branch.text;
        paragraph.points = branch.children.map(({ text }) => text);
        return paragraph;
      });
      if (!next.length) {
        next.push(blank(100));
        root.children.push({ id: next[0].id, text: '', children: [] });
      }
      // Text of a removed paragraph moves into the nearest earlier one kept.
      old.forEach((paragraph, index) => {
        if (kept.has(paragraph.id)) return;
        const earlier = old.slice(0, index).reverse().find(({ id }) => kept.has(id));
        mergeText(earlier || next[0], paragraph);
      });
      data.paragraphs = next;
      balance(data.paragraphs);
    }, origin);
  }

  // Shares the given draft out over the existing paragraphs (after the day split).
  function setContent(planId, content, origin) {
    return update(planId, (data) => {
      fitTexts(splitText(content), data.paragraphs.length).forEach((text, index) => { data.paragraphs[index].text = text; });
    }, origin);
  }

  function copyProject(fromId, toId) {
    PROJECT_KEYS.forEach((prefix) => {
      const value = localStorage.getItem(`${prefix}${fromId}`);
      if (value !== null) localStorage.setItem(`${prefix}${toId}`, value);
    });
  }

  function removeProject(planId) {
    PROJECT_KEYS.forEach((prefix) => localStorage.removeItem(`${prefix}${planId}`));
    cache.delete(String(planId));
  }

  return {
    STATUSES,
    MAX_PARAGRAPHS,
    get,
    update,
    applyToPlan,
    contentOf,
    roleOf,
    expectedWords,
    addParagraph,
    removeParagraph,
    move,
    resize,
    restructure,
    setContent,
    copyProject,
    removeProject,
    lastOrigin: () => lastOrigin,
  };
})();
