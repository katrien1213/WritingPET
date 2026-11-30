function tutoringKey(name) {
  return `writingpet_${name}_${storage.getActivePlanId() || 'general'}`;
}

function readTutoringState(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch (error) {
    localStorage.removeItem(key);
    return fallback;
  }
}

const taskPlanningPage = {
  title: 'Task planning',

  render(container) {
    const key = tutoringKey('tasks');
    const tasks = readTutoringState(key, []);
    const page = document.createElement('div');
    page.className = 'tool-page';
    page.innerHTML = `
      <div class="tool-section-heading">
        <h3>Tasks</h3>
        <button class="secondary-btn tutoring-suggest" type="button">Suggest from my plan</button>
      </div>
      <div class="task-progress"><span class="task-progress-text"></span><div class="segment-bar"></div></div>
      <ul class="task-list"></ul>
      <form class="task-add">
        <input aria-label="New task" placeholder="Add a task..." />
        <button class="primary-btn" type="submit">Add</button>
      </form>
    `;

    const list = page.querySelector('.task-list');
    const progress = page.querySelector('.task-progress');
    const form = page.querySelector('.task-add');
    const input = form.querySelector('input');

    function commit() {
      localStorage.setItem(key, JSON.stringify(tasks));
      renderTasks();
    }

    function renderProgress() {
      const done = tasks.filter((task) => task.done).length;
      const summary = `${done} of ${tasks.length} tasks done`;
      progress.hidden = !tasks.length;
      progress.querySelector('.task-progress-text').textContent = summary;
      segmentBar.draw(progress.querySelector('.segment-bar'), tasks.map((task) => ({ done: task.done, title: task.text })), summary);
    }

    function renderTasks() {
      renderProgress();
      list.replaceChildren();
      if (!tasks.length) {
        const empty = document.createElement('li');
        empty.className = 'empty-hint';
        empty.textContent = 'No tasks yet.';
        list.append(empty);
        return;
      }
      tasks.forEach((task, index) => {
        const row = document.createElement('li');
        row.className = 'task-row';
        row.classList.toggle('is-done', task.done);
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = task.done;
        box.dataset.taskIndex = String(index);
        const text = document.createElement('span');
        text.textContent = task.text;
        label.append(box, text);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.dataset.removeTask = String(index);
        remove.setAttribute('aria-label', `Remove ${task.text}`);
        remove.textContent = '×';
        row.append(label, remove);
        list.append(row);
      });
    }

    list.addEventListener('change', (event) => {
      const index = event.target.dataset.taskIndex;
      if (index === undefined) return;
      tasks[Number(index)].done = event.target.checked;
      commit();
    });
    list.addEventListener('click', (event) => {
      const remove = event.target.closest('[data-remove-task]');
      if (!remove) return;
      tasks.splice(Number(remove.dataset.removeTask), 1);
      commit();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      tasks.push({ text, done: false });
      input.value = '';
      commit();
    });
    page.querySelector('.tutoring-suggest').addEventListener('click', () => {
      const plan = getCurrentPlan();
      const count = plan?.paragraphCount || 3;
      const perParagraph = plan?.targetWords ? ` (about ${Math.round(plan.targetWords / count)} words each)` : '';
      const suggestions = [
        'Collect sources',
        `Outline ${count} paragraphs`,
        `Draft ${count} paragraphs${perParagraph}`,
        'Revise the argument',
        plan?.deadline ? `Final read before ${formatDate(plan.deadline)}` : 'Final read',
      ];
      suggestions
        .filter((text) => !tasks.some((task) => task.text === text))
        .forEach((text) => tasks.push({ text, done: false }));
      commit();
    });

    renderTasks();
    container.replaceChildren(page);
  },
};

const guidedWritingPage = {
  title: 'Guided writing',
  prompts: [
    'What is the one thing you want the reader to take away?',
    'Who is reading this, and what do they already believe?',
    'Which source or example best supports your point?',
    'What is the strongest objection, and how would you answer it?',
    'Now write the next sentence you are sure of.',
  ],

  render(container) {
    const key = tutoringKey('guided');
    const activeId = storage.getActivePlanId();
    const prompts = demoProject.isDemo(activeId) ? demoProject.guidedSentences : guidedWritingPage.prompts;
    const state = { step: 0, answers: [], ...readTutoringState(key, {}) };
    const page = document.createElement('div');
    page.className = 'tool-page guided-writing';
    page.innerHTML = `
      <div class="guided-head">
        <h3 class="guided-prompt"></h3>
        <span class="guided-count"></span>
        <button class="guided-refresh" type="button" aria-label="Next guiding sentence" title="Next guiding sentence"><svg class="icon" aria-hidden="true"><use href="#icon-refresh"></use></svg></button>
      </div>
      <textarea class="tool-notes" aria-label="Your writing" placeholder="Continue in your own words..."></textarea>
    `;

    const count = page.querySelector('.guided-count');
    const prompt = page.querySelector('.guided-prompt');
    const answer = page.querySelector('.tool-notes');

    function renderStep() {
      count.textContent = `${state.step + 1}/${prompts.length}`;
      prompt.textContent = prompts[state.step];
      answer.value = state.answers[state.step] || '';
    }

    answer.addEventListener('input', () => {
      state.answers[state.step] = answer.value;
      localStorage.setItem(key, JSON.stringify(state));
    });
    page.querySelector('.guided-refresh').addEventListener('click', () => {
      state.step = (state.step + 1) % prompts.length;
      localStorage.setItem(key, JSON.stringify(state));
      renderStep();
    });

    renderStep();
    container.replaceChildren(page);
  },
};
