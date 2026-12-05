// Lead (AI tutoring → Lead): an "AI brief" that drafts an outline and an
// "AI todo" that drafts a checklist from literature to final polish. Both are
// templates for now: lead.generate(kind, plan) is the one place to swap in a
// language model. The demo project gets content written for its topic; other
// projects get a version built from their own topic and paragraph intents.
// Saved per project in writingpet_lead_<id>; no other key is touched.
const lead = (() => {
  const KEY_PREFIX = 'writingpet_lead_';
  const THINK_MS = 650; // a short pause, so a template reads like a generated draft

  // Demo content: "Can user reduce procrastination behaviour from a non-linear
  // writing system with AI guiding". Citations come from the demo map and were
  // written from memory: the todo list asks the writer to verify them.
  const DEMO_BRIEF = {
    thesis: 'A non-linear writing system with AI guidance can reduce procrastination on writing tasks, because it lowers the cost of starting and makes the next step clear — as long as the guidance fades before writers come to depend on it.',
    questions: [
      'RQ1 Does being able to start anywhere lower task aversion?',
      'RQ2 Does AI guidance raise self-efficacy, or create dependence?',
      'RQ3 Do the gains last once the guidance is withdrawn?',
    ],
    sections: [
      {
        heading: 'Why starting is the hard part of writing',
        purpose: 'Open with the problem: delay builds up before the first sentence.',
        points: ['Hook: a blank page three days before the deadline', 'Delay peaks before the first sentence, not in the middle of the task', 'Blank-page anxiety and fear of evaluation'],
        sources: ['Solomon & Rothblum 1984', 'Tice & Baumeister 1997', 'Boice 1990'],
      },
      {
        heading: 'Procrastination as task aversion and mood repair',
        purpose: 'Explain why writers delay, using motivation theory.',
        points: ['Temporal motivation: expectancy and value against delay and impulsiveness', 'Avoiding the task repairs mood in the short term', 'Low self-efficacy for self-regulation predicts delay'],
        sources: ['Steel 2007', 'Steel & König 2006', 'Sirois & Pychyl 2013', 'Klassen et al. 2008'],
      },
      {
        heading: 'Non-linear composition: entering anywhere',
        purpose: 'Argue that starting anywhere lowers the cost of entry.',
        points: ['Writing is already recursive: planning, translating and reviewing interleave', 'Starting with the easiest paragraph turns an aversive task into a small one', 'Counter-argument: fragments may never add up to an argument'],
        sources: ['Flower & Hayes 1981', 'Bereiter & Scardamalia 1987', 'Kellogg 1988', 'Ahrens 2017'],
      },
      {
        heading: 'AI guidance as a scaffold, not a replacement',
        purpose: 'Show how AI can reduce ambiguity without taking over the writing.',
        points: ['Next-step nudges work like if-then plans and reduce task ambiguity', 'Socratic prompts keep authorship with the writer', 'Risk: over-reliance and cognitive offloading'],
        sources: ['Wood, Bruner & Ross 1976', 'Gollwitzer 1999', 'Noy & Zhang 2023', 'Kasneci et al. 2023'],
      },
      {
        heading: 'Study design: linear vs non-linear conditions',
        purpose: 'Describe how the claim would be tested.',
        points: ['Pilot with about 30 students across one assignment cycle', 'Non-linear + AI against a linear editor with the same AI', 'Measures: time to first sentence, task switching, Pure Procrastination Scale, NASA-TLX, essay quality'],
        sources: ['van Eerde & Klingsieck 2018', 'Steel 2010', 'Hart & Staveland 1988'],
      },
      {
        heading: 'Fading support and lasting self-regulation',
        purpose: 'Close: the goal is writers who no longer need the tool.',
        points: ['Withdraw AI support as sessions accumulate', 'Four-week follow-up on an unsupported task', 'Implications for the design of writing tools'],
        sources: ['Zimmerman 2002', 'Bandura 1977', 'van Eerde & Klingsieck 2018'],
      },
    ],
  };

  const GENERIC_POINTS = {
    Opening: ['Why this question matters to the reader', 'What the reader will know by the end'],
    Point: ['The one claim this paragraph makes', 'The source or example that backs it up', 'How it moves the thesis forward'],
    Closing: ['How the points add up to the thesis', 'What question is still open'],
  };

  // Four steps, each with its share of the time left until the deadline.
  const TASK_SHARE = [0.25, 0.15, 0.4, 0.2];

  // State

  const keyFor = (planId) => `${KEY_PREFIX}${planId}`;
  let mounted = null; // { container, planId }
  let busy = null; // kind being generated

  function readState(planId) {
    try {
      const saved = JSON.parse(localStorage.getItem(keyFor(planId)));
      if (saved && typeof saved === 'object') {
        if (saved.todo && !Array.isArray(saved.todo.items)) saved.todo = null; // older, more detailed checklist
        return { view: 'brief', ...saved };
      }
    } catch (error) {
      // fall through to a fresh state
    }
    return { view: 'brief', brief: null, todo: null };
  }

  function writeState(planId, state) {
    try {
      localStorage.setItem(keyFor(planId), JSON.stringify(state));
    } catch (error) {
      window.alert('Browser storage is full, so this could not be saved.');
    }
  }

  const planFor = (planId) => storage.getPlans().find((plan) => String(plan.id) === String(planId));
  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const shortDate = (date) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
  const uid = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  // Paragraphs of the project with their role and expected length.
  function paragraphsOf(plan) {
    const data = paragraphStore.get(plan.id);
    if (!data) return [];
    const count = data.paragraphs.length;
    return data.paragraphs.map((paragraph, index) => ({
      intent: paragraph.intent.trim(),
      role: paragraphStore.roleOf(index, count),
      words: paragraphStore.expectedWords(paragraph, plan),
    }));
  }

  // Generation: the single place to swap in a language model.

  function briefFor(plan) {
    const paragraphs = paragraphsOf(plan);
    if (zhDemoProject.isDemo(plan.id)) {
      const brief = zhDemoProject.brief();
      return { title: plan.topic, ...brief, sections: brief.sections.map((section, index) => ({ ...section, words: paragraphs[index]?.words || 0 })) };
    }
    if (demoProject.isDemo(plan.id)) {
      return {
        title: plan.topic,
        thesis: DEMO_BRIEF.thesis,
        questions: DEMO_BRIEF.questions,
        sections: DEMO_BRIEF.sections.map((section, index) => ({ ...section, words: paragraphs[index]?.words || 0 })),
        note: 'Citations come from the demo knowledge map and were written from memory: check them before use.',
      };
    }
    const data = paragraphStore.get(plan.id);
    const topic = plan.topic || 'your topic';
    return {
      title: plan.topic || 'Untitled writing',
      thesis: data?.thesis?.trim() || `State in one sentence what you want to show about “${topic}”.`,
      questions: [`What is the main question behind “${topic}”?`, 'What would a sceptical reader need to see to be convinced?'],
      sections: paragraphs.map((paragraph) => ({
        heading: paragraph.intent || `${paragraph.role}: (intent to decide)`,
        purpose: paragraph.role === 'Opening' ? 'Set up the question.' : paragraph.role === 'Closing' ? 'Bring the argument together.' : 'Make one claim and support it.',
        points: GENERIC_POINTS[paragraph.role] || GENERIC_POINTS.Point,
        sources: [],
        words: paragraph.words,
      })),
      note: 'Built from your topic and paragraph intents. Add sources in Sources & Ideas to make it more specific.',
    };
  }

  function todoFor(plan) {
    const sources = demoProject.isDemo(plan.id) ? '12 key sources' : '5–8 key sources';
    const tasks = zhDemoProject.isDemo(plan.id) ? zhDemoProject.todo() : [`Collect & read literature (${sources})`, 'Settle the core argument', 'Complete the first draft', 'Revise & polish'];
    const dues = dueDates(plan);
    return tasks.map((text, index) => ({ id: uid(), text, due: dues[index] || '', done: false }));
  }

  // Splits the days left until the deadline across the four tasks.
  function dueDates(plan) {
    if (!plan.deadline) return [];
    const end = new Date(`${plan.deadline}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((end - today) / 86400000);
    if (Number.isNaN(days) || days < TASK_SHARE.length) return [];
    let used = 0;
    return TASK_SHARE.map((share, index) => {
      used += share;
      const date = new Date(today);
      date.setDate(today.getDate() + (index === TASK_SHARE.length - 1 ? days : Math.round(days * used)));
      return date.toISOString().slice(0, 10);
    });
  }

  function generate(kind, plan) {
    const result = kind === 'brief' ? briefFor(plan) : todoFor(plan);
    return new Promise((resolve) => setTimeout(() => resolve({ ...(kind === 'brief' ? result : { items: result }), generatedAt: new Date().toISOString() }), THINK_MS));
  }

  // Rendering

  // The outline of one paragraph as plain text for the editor. Single line
  // breaks only: a blank line would read as a paragraph break.
  function outlineText(section) {
    return [
      section.heading,
      section.purpose,
      ...section.points.map((point) => `· ${point}`),
      section.sources.length ? `（${section.sources.join('; ')}）` : '',
    ].filter((line) => line && line.trim()).join('\n');
  }

  // Appends paragraph `index`'s outline to that paragraph in the editor and shows it.
  function pasteOutline(plan, index, button) {
    const section = readState(plan.id).brief?.sections[index];
    const paragraph = paragraphStore.get(plan.id)?.paragraphs[index];
    if (!section || !paragraph) return;
    const text = outlineText(section);
    paragraphStore.update(plan.id, (data) => {
      const target = data.paragraphs.find(({ id }) => id === paragraph.id);
      if (target) target.text = target.text.trim() ? `${target.text.replace(/\s+$/, '')}\n${text}` : text;
    }, 'lead');
    if (String(storage.getActivePlanId()) === String(plan.id)) writingSections.focusParagraph(paragraph.id);
    button.classList.add('is-done');
    button.title = `Pasted into P${index + 1}`;
    button.setAttribute('aria-label', button.title);
  }

  function briefMarkup(brief, paragraphCount) {
    const sections = brief.sections.map((section, index) => `
      <li class="lead-section">
        <div class="lead-section-head"><span class="lead-pill">P${index + 1}</span><strong>${escapeHtml(section.heading)}</strong>${section.words ? `<span class="lead-words">~${section.words.toLocaleString()} w</span>` : ''}<button type="button" class="lead-paste" data-paste="${index}" ${index < paragraphCount ? '' : 'disabled'} title="Paste this outline into P${index + 1}" aria-label="Paste this outline into P${index + 1}"><svg class="icon" aria-hidden="true"><use href="#icon-arrow"></use></svg></button></div>
        <p class="lead-purpose">${escapeHtml(section.purpose)}</p>
        <ul class="lead-points">${section.points.map((point) => `<li>${escapeHtml(point)}</li>`).join('')}</ul>
        ${section.sources.length ? `<div class="lead-sources">${section.sources.map((source) => `<span>${escapeHtml(source)}</span>`).join('')}</div>` : ''}
      </li>`).join('');
    return `
      <div class="lead-result">
        <div class="lead-block"><span class="eyebrow">THESIS</span><p class="lead-thesis">${escapeHtml(brief.thesis)}</p></div>
        <div class="lead-block"><span class="eyebrow">QUESTIONS</span><ul class="lead-points">${brief.questions.map((question) => `<li>${escapeHtml(question)}</li>`).join('')}</ul></div>
        <div class="lead-block"><span class="eyebrow">OUTLINE</span><ol class="lead-sections">${sections}</ol></div>
        <p class="lead-note">${escapeHtml(brief.note)}</p>
      </div>`;
  }

  function todoMarkup(todo) {
    const done = todo.items.filter((item) => item.done).length;
    const rows = todo.items.map((item) => `
      <li class="${item.done ? 'is-done' : ''}">
        <label><input type="checkbox" data-item="${item.id}" ${item.done ? 'checked' : ''} /><span>${escapeHtml(item.text)}</span></label>
        ${item.due ? `<span class="lead-due">by ${shortDate(new Date(`${item.due}T00:00:00`))}</span>` : ''}
        <button type="button" class="lead-item-remove" data-remove="${item.id}" aria-label="Remove task">×</button>
      </li>`).join('');
    return `
      <div class="lead-result">
        <div class="lead-todo-total"><span>${done} of ${todo.items.length} done</span><div class="milestone-meter"><i style="width:${todo.items.length ? (done / todo.items.length) * 100 : 0}%"></i></div></div>
        <section class="lead-todo-block">
          <ul class="lead-todo-items">${rows}</ul>
          <form class="lead-add"><input maxlength="140" placeholder="+ Add a task" aria-label="Add a task" /></form>
        </section>
      </div>`;
  }

  function draw() {
    if (!mounted) return;
    const plan = planFor(mounted.planId);
    const page = document.createElement('div');
    page.className = 'tool-page lead-page';
    if (!plan) {
      page.innerHTML = '<p class="chat-placeholder">Open or start a project to get a brief and a todo list.</p>';
      mounted.container.replaceChildren(page);
      return;
    }
    const state = readState(plan.id);
    const view = state.view === 'todo' ? 'todo' : 'brief';
    const current = state[view];
    const labels = { brief: 'AI brief', todo: 'AI todo' };
    const hints = { brief: 'Drafts an outline: thesis, questions and what each paragraph covers.', todo: 'Drafts four steps — literature, core argument, first draft, revision — paced to your deadline.' };
    let body;
    if (busy === view) body = `<div class="lead-busy" role="status"><span class="lead-spinner" aria-hidden="true"></span>${view === 'brief' ? 'Drafting your outline…' : 'Planning your tasks…'}</div>`;
    else if (current) body = view === 'brief' ? briefMarkup(current, paragraphStore.get(plan.id)?.paragraphs.length || 0) : todoMarkup(current);
    else body = `<div class="lead-empty"><p>${hints[view]}</p><button type="button" class="primary-btn" data-generate="${view}">Generate ${labels[view]}</button></div>`;

    page.innerHTML = `
      <div class="lead-actions" role="tablist" aria-label="Lead">
        ${['brief', 'todo'].map((kind) => `<button type="button" role="tab" class="lead-tab" data-view="${kind}" aria-selected="${kind === view}"><svg class="icon" aria-hidden="true"><use href="#icon-${kind === 'brief' ? 'spark' : 'file'}"></use></svg>${labels[kind]}</button>`).join('')}
      </div>
      ${current && busy !== view ? `<div class="lead-meta"><span>${escapeHtml(plan.topic || 'Untitled writing')}</span><button type="button" class="text-button" data-generate="${view}">Regenerate</button></div>` : ''}
      ${body}
      ${zhDemoProject.isDemo(plan.id) ? '' : '<p class="lead-note">Prototype: drafted from templates, not a live AI.</p>'}`;
    // Ticking a task redraws the page: keep the reader where they were.
    const previous = mounted.container.querySelector('.lead-page');
    const keepScroll = previous && previous.dataset.leadView === view && previous.dataset.leadPlan === String(plan.id) ? previous.scrollTop : 0;
    page.dataset.leadView = view;
    page.dataset.leadPlan = String(plan.id);
    mounted.container.replaceChildren(page);
    page.scrollTop = keepScroll;
    bind(page, plan);
  }

  async function run(kind, plan) {
    const state = readState(plan.id);
    const ticked = kind === 'todo' && state.todo?.items.some((item) => item.done);
    if (ticked && !window.confirm('Regenerating replaces your checklist, including ticked tasks. Continue?')) return;
    busy = kind;
    draw();
    const result = await generate(kind, plan);
    busy = null;
    const latest = readState(plan.id);
    latest[kind] = result;
    writeState(plan.id, latest);
    if (mounted && String(mounted.planId) === String(plan.id)) draw();
  }

  function updateTodo(planId, change) {
    const state = readState(planId);
    if (!state.todo) return;
    change(state.todo);
    writeState(planId, state);
    draw();
  }

  function bind(page, plan) {
    page.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-view]');
      if (tab) {
        const state = readState(plan.id);
        state.view = tab.dataset.view;
        writeState(plan.id, state);
        // A tab with nothing yet generates straight away: one click to a result.
        if (!state[state.view] && !busy) run(state.view, plan);
        else draw();
        return;
      }
      const paste = event.target.closest('[data-paste]');
      if (paste) {
        pasteOutline(plan, Number(paste.dataset.paste), paste);
        return;
      }
      const generateButton = event.target.closest('[data-generate]');
      if (generateButton && !busy) {
        run(generateButton.dataset.generate, plan);
        return;
      }
      const remove = event.target.closest('[data-remove]');
      if (remove) {
        updateTodo(plan.id, (todo) => {
          todo.items = todo.items.filter((item) => item.id !== remove.dataset.remove);
        });
      }
    });
    page.addEventListener('change', (event) => {
      const id = event.target.dataset.item;
      if (!id) return;
      updateTodo(plan.id, (todo) => todo.items.forEach((item) => {
        if (item.id === id) item.done = event.target.checked;
      }));
    });
    page.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = event.target.querySelector('input');
      const text = input.value.trim();
      if (!text) return;
      updateTodo(plan.id, (todo) => todo.items.push({ id: uid(), text, due: '', done: false }));
      mounted.container.querySelector('.lead-add input')?.focus();
    });
  }

  return {
    generate,
    page: {
      title: 'Lead',
      projectScoped: true,
      size: { w: 420, h: 620 },
      render(container, planId) {
        mounted = { container, planId };
        draw();
      },
    },
  };
})();
