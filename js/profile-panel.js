// Profile panel, opened from the round avatar next to the app name: this
// week's writing time, words written, every project's progress and a weekly
// word goal. Reads writingStats and the saved projects; stores only the name
// and the goal (writingpet_profile).
const profilePanel = (() => {
  const PROFILE_KEY = 'writingpet_profile';
  const DEFAULT_GOAL = 2000;
  const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const avatarButton = document.getElementById('profileBtn');
  let mounted = null;

  function readProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY));
      return { name: '', weeklyGoal: DEFAULT_GOAL, ...(saved && typeof saved === 'object' ? saved : {}) };
    } catch (error) {
      return { name: '', weeklyGoal: DEFAULT_GOAL };
    }
  }

  function saveProfile(change) {
    const profile = { ...readProfile(), ...change };
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch (error) {
      // Storage full: keep the panel usable for this session.
    }
    syncAvatar();
  }

  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const percent = (part, whole) => (whole > 0 ? Math.max(0, Math.min(100, Math.round((part / whole) * 100))) : 0);
  const initialOf = (name) => (name.trim()[0] || '').toUpperCase();

  function avatarMarkup(name) {
    const initial = initialOf(name);
    return initial ? `<span>${escapeHtml(initial)}</span>` : '<svg class="icon" aria-hidden="true"><use href="#icon-user"></use></svg>';
  }

  function syncAvatar() {
    if (!avatarButton) return;
    const { name } = readProfile();
    avatarButton.innerHTML = avatarMarkup(name);
    const label = name.trim() ? `${name.trim()} · writing profile` : 'Your writing profile';
    avatarButton.title = label;
    avatarButton.setAttribute('aria-label', label);
  }

  function formatMinutes(minutes) {
    const rounded = Math.round(minutes);
    if (rounded < 60) return `${rounded} min`;
    const hours = Math.floor(rounded / 60);
    const rest = rounded % 60;
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }

  // Rounds the chart's top up to a readable step, at least 30 minutes.
  function niceMax(value) {
    const steps = [30, 60, 90, 120, 180, 240, 360, 480, 600, 720];
    return steps.find((step) => step >= value) || Math.ceil(value / 120) * 120;
  }

  const shortDate = (date) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);

  function timeChart(week, todayKey) {
    const total = week.reduce((sum, day) => sum + day.minutes, 0);
    const max = niceMax(Math.max(...week.map((day) => day.minutes)));
    const bars = week.map((day, index) => {
      const height = day.minutes ? Math.max(3, (day.minutes / max) * 100) : 0;
      const label = `${DAY_NAMES[index]}, ${shortDate(day.date)}: ${formatMinutes(day.minutes)}`;
      const isToday = day.key === todayKey;
      return `<div class="stats-col${isToday ? ' is-today' : ''}">
        <button type="button" class="stats-bar-hit" data-tip="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"><i style="height:${height}%"></i></button>
        <span class="stats-day">${isToday ? 'Today' : DAY_NAMES[index]}</span>
      </div>`;
    }).join('');
    return `<section class="stats-card" aria-labelledby="statsTimeHeading">
      <div class="stats-card-head"><h3 id="statsTimeHeading">Writing time</h3><span class="stats-card-value">${formatMinutes(total)}</span></div>
      <div class="stats-chart">
        <div class="stats-axis" aria-hidden="true"><span>${formatMinutes(max)}</span><span>0</span></div>
        <div class="stats-plot">${bars}<div class="stats-tip" role="status" hidden></div></div>
      </div>
      ${total ? '' : '<p class="stats-empty">Time is counted while you type in the editor or on the canvas.</p>'}
    </section>`;
  }

  function wordsTile(week, todayKey) {
    const total = Math.max(0, week.reduce((sum, day) => sum + day.words, 0));
    const today = week.find((day) => day.key === todayKey)?.words || 0;
    const activeDays = week.filter((day) => day.words > 0 || day.minutes >= 1).length;
    return `<section class="stats-card" aria-labelledby="statsWordsHeading">
      <div class="stats-card-head"><h3 id="statsWordsHeading">Words this week</h3></div>
      <p class="stats-hero">${total.toLocaleString()}<span>words</span></p>
      <p class="stats-sub">${today >= 0 ? '+' : '−'}${Math.abs(today).toLocaleString()} today · ${activeDays} of 7 days active</p>
    </section>`;
  }

  function dueText(plan, progress) {
    if (plan.targetWords && progress >= 100) return { text: 'Done', state: 'done' };
    if (!plan.deadline) return { text: 'No deadline', state: '' };
    const due = new Date(`${plan.deadline}T00:00:00`);
    if (Number.isNaN(due.getTime())) return { text: 'No deadline', state: '' };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((due - today) / 86400000);
    if (days < 0) return { text: `Overdue · ${shortDate(due)}`, state: 'late' };
    if (days === 0) return { text: 'Due today', state: 'soon' };
    return { text: `Due ${shortDate(due)} · ${days} ${days === 1 ? 'day' : 'days'}`, state: days <= 3 ? 'soon' : '' };
  }

  function taskList() {
    const plans = storage.getPlans();
    const activeId = storage.getActivePlanId();
    if (!plans.length) {
      return `<section class="stats-card"><div class="stats-card-head"><h3>Writing tasks</h3></div><p class="stats-empty">No projects yet. Start one with “Start new project”.</p></section>`;
    }
    const rows = plans.map((plan) => {
      const words = countWords(plan.content);
      const target = Number(plan.targetWords) || 0;
      const progress = percent(words, target);
      const due = dueText(plan, progress);
      const amount = target ? `${words.toLocaleString()} / ${target.toLocaleString()} · ${progress}%` : `${words.toLocaleString()} words`;
      const current = String(plan.id) === String(activeId);
      return `<li><button type="button" class="stats-task${current ? ' is-current' : ''}" data-plan-id="${escapeHtml(plan.id)}" ${current ? 'aria-current="true"' : ''} title="Open this project">
        <span class="stats-task-title">${escapeHtml(plan.topic || 'Untitled writing')}</span>
        <span class="stats-task-due" data-state="${due.state}">${due.text}</span>
        <span class="milestone-meter${target ? '' : ' is-untargeted'}"><i style="width:${target ? progress : 0}%"></i></span>
        <span class="stats-task-amount">${amount}</span>
      </button></li>`;
    }).join('');
    const done = plans.filter((plan) => plan.targetWords && countWords(plan.content) >= plan.targetWords).length;
    return `<section class="stats-card" aria-labelledby="statsTasksHeading">
      <div class="stats-card-head"><h3 id="statsTasksHeading">Writing tasks</h3><span class="stats-card-value">${done} / ${plans.length} done</span></div>
      <ul class="stats-tasks">${rows}</ul>
    </section>`;
  }

  function goalCard(week, goal) {
    const total = Math.max(0, week.reduce((sum, day) => sum + day.words, 0));
    const progress = percent(total, goal);
    const left = Math.max(0, goal - total);
    return `<section class="stats-card" aria-labelledby="statsGoalHeading">
      <div class="stats-card-head"><h3 id="statsGoalHeading">Weekly goal</h3>
        <label class="stats-goal-input"><input type="number" min="50" max="100000" step="50" value="${goal}" aria-label="Weekly word goal" /><span>words</span></label>
      </div>
      <div class="milestone-meter stats-goal-bar" role="progressbar" aria-label="Weekly goal progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div>
      <p class="stats-sub">${total.toLocaleString()} / ${goal.toLocaleString()} words · ${progress}%${left ? ` · ${left.toLocaleString()} to go` : ' · goal reached'}</p>
    </section>`;
  }

  function draw() {
    if (!mounted) return;
    const profile = readProfile();
    const week = writingStats.week();
    const todayKey = writingStats.todayKey();
    const page = document.createElement('div');
    page.className = 'tool-page stats-page';
    page.innerHTML = `
      <header class="stats-profile">
        <span class="profile-avatar is-large" aria-hidden="true">${avatarMarkup(profile.name)}</span>
        <div><input class="stats-name" maxlength="40" value="${escapeHtml(profile.name)}" placeholder="Your name" aria-label="Your name" />
        <span class="stats-week">This week · ${shortDate(week[0].date)} – ${shortDate(week[6].date)}</span></div>
      </header>
      ${timeChart(week, todayKey)}
      ${wordsTile(week, todayKey)}
      ${taskList()}
      ${goalCard(week, profile.weeklyGoal)}`;
    mounted.container.replaceChildren(page);
    bind(page);
  }

  function bind(page) {
    const name = page.querySelector('.stats-name');
    name.addEventListener('input', () => {
      saveProfile({ name: name.value });
      page.querySelector('.stats-profile .profile-avatar').innerHTML = avatarMarkup(name.value);
    });

    page.querySelector('.stats-goal-input input').addEventListener('change', (event) => {
      const goal = Math.round(Number(event.target.value));
      if (goal >= 50) saveProfile({ weeklyGoal: Math.min(goal, 100000) });
      draw();
    });

    page.querySelector('.stats-tasks')?.addEventListener('click', (event) => {
      const button = event.target.closest('.stats-task');
      const plan = storage.getPlans().find((entry) => String(entry.id) === button?.dataset.planId);
      if (plan) loadPlan(plan); // loadPlan lives in app.js
    });

    const tip = page.querySelector('.stats-tip');
    const plot = page.querySelector('.stats-plot');
    const show = (bar) => {
      tip.textContent = bar.dataset.tip;
      tip.hidden = false;
      const plotBox = plot.getBoundingClientRect();
      const barBox = bar.getBoundingClientRect();
      const left = barBox.left - plotBox.left + barBox.width / 2;
      tip.style.left = `${Math.min(Math.max(left, tip.offsetWidth / 2), plotBox.width - tip.offsetWidth / 2)}px`;
    };
    plot.querySelectorAll('.stats-bar-hit').forEach((bar) => {
      bar.addEventListener('mouseenter', () => show(bar));
      bar.addEventListener('focus', () => show(bar));
      bar.addEventListener('mouseleave', () => { tip.hidden = true; });
      bar.addEventListener('blur', () => { tip.hidden = true; });
    });
  }

  syncAvatar();
  avatarButton?.addEventListener('click', () => floatingPanels.open('profile'));

  return {
    page: {
      title: 'My writing',
      live: true,
      size: { w: 400, h: 640 },
      render(container) {
        // Redrawn on each edit; skip while the reader is typing in this panel.
        if (mounted?.container === container && container.contains(document.activeElement) && document.activeElement.matches('input')) return;
        mounted = { container };
        draw();
      },
    },
  };
})();
