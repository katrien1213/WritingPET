// Coach: support for the paragraph holding the cursor, faded by its
// scaffoldLevel (3 = most help, 0 = none). Merges V1 Guided writing, the setup
// window's AI writing guide and the tutoring chat. Prompts are templates for
// now; coach.getPrompts is the one place to swap in a language model later.
const coach = (() => {
  const LOG_PREFIX = 'writingpet_coach_log_';
  const LEVEL_NAMES = { 3: 'Full support', 2: 'Questions only', 1: 'Gaps only', 0: 'No hints' };
  const QUESTIONS = {
    Opening: [
      'Why does this question matter to your reader?',
      'What will the reader know by the end of the piece?',
      'Which situation or example makes the problem concrete?',
    ],
    Point: [
      'What is the one claim this paragraph makes?',
      'Which source or example backs it up?',
      'How does it move the thesis forward?',
      'What is the strongest objection, and how would you answer it?',
    ],
    Closing: [
      'What should the reader now think or do?',
      'How do your points add up to the thesis?',
      'What question is still open?',
    ],
  };
  const STARTERS = {
    Opening: ['Many people assume that …, but …', 'This piece asks whether …'],
    Point: ['One reason is that …', 'For example, …', 'This matters because …'],
    Closing: ['Taken together, these points show that …', 'What remains open is …'],
  };
  const boosts = new Map(); // paragraph id → extra levels for this visit only
  let mounted = null; // { container, signature }
  let lastParagraphId = null;
  let openHistory = false;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function missingFor(paragraph, role) {
    const missing = [];
    if (!paragraph.intent.trim()) missing.push('No intent yet: say in one line what this paragraph should do.');
    if (role === 'Point' && !paragraph.evidence.length) missing.push('No evidence yet: drag a source or a map node in as a sticker.');
    if (!countWords(paragraph.text)) missing.push('No text yet.');
    return missing;
  }

  // Everything the panel shows for one paragraph at one level.
  // context: { index, count, planId }.
  function getPrompts(paragraph, level, context = {}) {
    const { index = 0, count = 1, planId = null } = context;
    const role = paragraphStore.roleOf(index, count);
    const prompts = { level, role, tips: [], questions: [], starters: [], missing: [] };
    if (level <= 0) return prompts;
    if (level === 1) {
      prompts.missing = missingFor(paragraph, role);
      return prompts;
    }
    if (zhDemoProject.isDemo(planId)) {
      // The Chinese user-test project has prompts written for each of its paragraphs.
      return { ...prompts, ...zhDemoProject.coachPrompts(paragraph, index, level) };
    }
    prompts.questions = [...QUESTIONS[role]];
    if (paragraph.intent.trim()) prompts.questions.push(`Does every sentence serve “${paragraph.intent.trim()}”?`);
    if (level >= 3) {
      prompts.tips.push(paragraph.intent.trim()
        ? 'You have an intent. Draft freely under it; tidy the wording later.'
        : 'Write the intent first: one line on what this paragraph must do. Then write the text.');
      const demo = demoProject.isDemo(planId) ? demoProject.guidedSentences : null;
      prompts.starters = demo ? [demo[Math.min(index, demo.length - 1)]] : [...STARTERS[role]];
    }
    return prompts;
  }

  // The V1 guide's template, aimed at one paragraph.
  function respond(paragraph, thought, planId) {
    if (zhDemoProject.isDemo(planId)) return zhDemoProject.coachReply(paragraph, thought);
    const intent = paragraph.intent.trim();
    const parts = [`Follow this thread: ${thought}`];
    parts.push(intent ? `Tie it back to what this paragraph should do: “${intent}”.` : 'Then write one sentence about what this paragraph should do.');
    if (!paragraph.evidence.length) parts.push('Find one source or example that makes it concrete.');
    return parts.join(' ');
  }

  function logHint(planId, entry) {
    const key = `${LOG_PREFIX}${planId}`;
    let log = [];
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved)) log = saved;
    } catch (error) {
      // starts a fresh log
    }
    log.push({ ...entry, at: new Date().toISOString() });
    try {
      localStorage.setItem(key, JSON.stringify(log));
    } catch (error) {
      console.warn('Coach log could not be saved:', error);
    }
  }

  function list(className, items) {
    const node = element('ul', className);
    node.append(...items.map((item) => element('li', '', item)));
    return node;
  }

  function promptsSection(prompts, paragraph) {
    const section = element('div', 'coach-prompts');
    prompts.tips.forEach((tip) => section.append(element('p', 'guide-sticker', tip)));
    if (prompts.questions.length) {
      if (prompts.level === 2) {
        const details = element('details', 'coach-fold');
        details.open = true;
        details.append(element('summary', '', 'Guiding questions'), list('coach-list', prompts.questions));
        section.append(details);
      } else {
        section.append(element('span', 'coach-label', 'Guiding questions'), list('coach-list', prompts.questions));
      }
    }
    if (prompts.starters.length) {
      section.append(element('span', 'coach-label', 'Sentence starters · click to add'));
      prompts.starters.forEach((starter) => {
        const button = element('button', 'coach-starter', starter);
        button.type = 'button';
        button.draggable = true;
        button.addEventListener('dragstart', (event) => event.dataTransfer.setData('text/plain', starter));
        button.addEventListener('click', () => {
          writingSections.focusParagraph(paragraph.id);
          insertIntoWriting(starter);
        });
        section.append(button);
      });
    }
    if (prompts.level === 1) {
      if (prompts.missing.length) section.append(list('coach-list', prompts.missing));
      else section.append(element('p', 'chat-placeholder', 'Nothing missing. Keep writing.'));
    }
    return section;
  }

  function askForm(planId, paragraph) {
    const form = element('form', 'coach-ask');
    form.innerHTML = '<textarea rows="2" aria-label="Ask the coach" placeholder="Where are you stuck in this paragraph?"></textarea><button class="secondary-btn" type="submit">Ask</button>';
    const input = form.querySelector('textarea');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const thought = input.value.trim();
      if (!thought) return;
      openHistory = true; // so the answer is visible after the redraw
      paragraphStore.update(planId, (data) => {
        const target = data.paragraphs.find(({ id }) => id === paragraph.id);
        target?.history.push({ kind: 'ask', prompt: thought, text: respond(target, thought, planId), at: new Date().toISOString() });
      }, 'coach');
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    return form;
  }

  function historySection(paragraph) {
    const details = element('details', 'coach-fold coach-history');
    details.append(element('summary', '', `History (${paragraph.history.length})`));
    const items = element('ul', 'coach-history-list');
    [...paragraph.history].reverse().forEach((entry) => {
      const item = element('li');
      if (entry.prompt) item.append(element('span', 'coach-history-prompt', entry.prompt));
      item.append(element('p', '', entry.text));
      items.append(item);
    });
    details.append(items);
    return details;
  }

  function draw(container, planId, data, index, base, level) {
    const paragraph = data.paragraphs[index];
    const count = data.paragraphs.length;
    const role = paragraphStore.roleOf(index, count);
    const page = element('div', 'tool-page coach-page');

    const head = element('div', 'coach-head');
    head.append(element('span', 'eyebrow', `P${index + 1} · ${role.toUpperCase()}`));
    const title = element('h3', paragraph.intent.trim() ? '' : 'coach-no-intent', paragraph.intent.trim() || 'No intent yet');
    head.append(title);

    const levels = element('div', 'coach-levels');
    levels.append(element('span', 'coach-label', 'Support'));
    const tabs = element('div', 'kg-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Support level for this paragraph');
    [3, 2, 1, 0].forEach((value) => {
      const button = element('button', '', `L${value}`);
      button.type = 'button';
      button.title = LEVEL_NAMES[value];
      button.setAttribute('aria-pressed', String(value === base));
      button.setAttribute('aria-selected', String(value === base));
      button.addEventListener('click', () => {
        boosts.delete(paragraph.id);
        paragraphStore.update(planId, (next) => {
          const target = next.paragraphs.find(({ id }) => id === paragraph.id);
          if (target) target.scaffoldLevel = value;
        }, 'coach');
      });
      tabs.append(button);
    });
    const more = element('button', 'kg-tool', 'More hints');
    more.type = 'button';
    more.disabled = level >= 3;
    more.title = level >= 3 ? 'Already showing every hint' : `Show L${level + 1} for this visit`;
    more.addEventListener('click', () => {
      boosts.set(paragraph.id, (boosts.get(paragraph.id) || 0) + 1);
      logHint(planId, { paragraphId: paragraph.id, paragraph: index + 1, base, from: level, to: Math.min(3, level + 1) });
      render(container);
    });
    levels.append(tabs, more);
    if (level !== base) levels.append(element('span', 'coach-label', `showing L${level}`));
    page.append(head, levels);

    if (level > 0) {
      page.append(promptsSection(getPrompts(paragraph, level, { index, count, planId }), paragraph), askForm(planId, paragraph));
    }
    if (paragraph.history.length) page.append(historySection(paragraph));
    container.replaceChildren(page);
  }

  function render(container) {
    const planId = storage.getActivePlanId();
    const data = planId ? paragraphStore.get(planId) : null;
    if (!data) {
      mounted = null;
      const page = element('div', 'tool-page');
      page.append(element('p', 'empty-hint', 'Start a project to get coaching.'));
      container.replaceChildren(page);
      return;
    }
    const id = writingSections.currentParagraphId();
    const index = Math.max(0, data.paragraphs.findIndex((paragraph) => paragraph.id === id));
    const paragraph = data.paragraphs[index];
    // A boost lasts until the cursor moves to another paragraph.
    if (lastParagraphId && lastParagraphId !== paragraph.id) boosts.delete(lastParagraphId);
    lastParagraphId = paragraph.id;
    const base = paragraph.scaffoldLevel;
    const level = Math.min(3, base + (boosts.get(paragraph.id) || 0));
    const missing = missingFor(paragraph, paragraphStore.roleOf(index, data.paragraphs.length)).length;
    const signature = [planId, paragraph.id, index, data.paragraphs.length, base, level, paragraph.intent, paragraph.evidence.length, missing, paragraph.history.length].join('|');
    // Redrawing on every keystroke in the editor would close the open folds.
    if (mounted?.container === container && mounted.signature === signature && container.querySelector('.coach-page')) return;
    const historyOpen = openHistory || Boolean(container.querySelector('.coach-history[open]'));
    openHistory = false;
    mounted = { container, signature };
    draw(container, planId, data, index, base, level);
    if (historyOpen) container.querySelector('.coach-history')?.setAttribute('open', '');
  }

  document.addEventListener('paragraph:focus', () => {
    if (mounted?.container.isConnected) render(mounted.container);
  });

  return {
    getPrompts,
    page: { title: 'Coach', live: true, render },
  };
})();
