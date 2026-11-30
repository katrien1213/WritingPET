// Teams live in this browser only until accounts exist, so invites and shared
// notes are local. On the demo project, invited friends get sample word counts
// to show what a working team looks like.
const cowriterPage = (() => {
  const TEAMS_KEY = 'writingpet_teams';
  const SAMPLE_WORDS = [1180, 640, 2050, 875, 1460];
  const ui = { creating: false, sharing: false, note: '' };
  let groupSelect = null;
  let mounted = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function readState() {
    try {
      const saved = JSON.parse(localStorage.getItem(TEAMS_KEY));
      if (Array.isArray(saved?.teams)) return saved;
    } catch (error) {
      localStorage.removeItem(TEAMS_KEY);
    }
    return { activeId: null, teams: [] };
  }

  const writeState = (state) => localStorage.setItem(TEAMS_KEY, JSON.stringify(state));
  const activeTeam = (state) => state.teams.find((team) => team.id === state.activeId) || state.teams[0] || null;
  const planFor = (planId) => storage.getPlans().find((plan) => String(plan.id) === String(planId));
  const words = (count) => `${count.toLocaleString()} words`;
  const percent = (part, whole) => (whole ? Math.min(100, Math.round((part / whole) * 100)) : 0);

  const draftWords = (plan) => countWords(plan?.content);

  const memberWords = (member, plan) => (member.you ? draftWords(plan) : member.words);

  function updateTeam(change) {
    const state = readState();
    const team = activeTeam(state);
    if (!team) return;
    change(team);
    writeState(state);
  }

  function refreshGroupSelect(state, team) {
    if (!groupSelect) return;
    groupSelect.disabled = !state.teams.length;
    const options = state.teams.length ? state.teams.map(({ id, name }) => [id, name]) : [['', 'No group yet']];
    groupSelect.replaceChildren(...options.map(([value, label]) => {
      const option = element('option', '', label);
      option.value = value;
      return option;
    }));
    groupSelect.value = team?.id || '';
  }

  function createTeam(name) {
    const state = readState();
    const team = {
      id: `team-${Date.now()}`,
      name,
      members: [{ id: 'you', name: 'You', you: true }],
      notes: [],
    };
    state.teams.push(team);
    state.activeId = team.id;
    writeState(state);
    ui.creating = false;
    draw('.team-invite input');
  }

  function inviteFriend(name) {
    const sampled = demoProject.isDemo(mounted.planId);
    updateTeam((team) => {
      const friends = team.members.length - 1;
      team.members.push({
        id: `member-${Date.now()}`,
        name,
        words: sampled ? SAMPLE_WORDS[friends % SAMPLE_WORDS.length] : 0,
        invited: !sampled,
      });
    });
    draw('.team-invite input');
  }

  function shareProgress(note) {
    const plan = planFor(mounted.planId);
    const count = draftWords(plan);
    updateTeam((team) => team.notes.unshift({
      words: count,
      percent: percent(count, plan?.targetWords),
      text: note,
      at: new Date().toISOString(),
    }));
    ui.sharing = false;
    ui.note = '';
    draw();
  }

  function createForm() {
    const form = element('form', 'team-inline team-create');
    form.innerHTML = '<input aria-label="Team name" maxlength="40" placeholder="Name your team" /><button class="primary-btn" type="submit">Create</button><button class="text-button" type="button">Cancel</button>';
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = form.querySelector('input').value.trim();
      if (name) createTeam(name);
    });
    form.querySelector('.text-button').addEventListener('click', () => {
      ui.creating = false;
      draw();
    });
    return form;
  }

  function emptyState() {
    const box = element('div', 'team-empty');
    const button = element('button', 'primary-btn', 'Create team');
    button.type = 'button';
    button.addEventListener('click', () => {
      ui.creating = true;
      draw('.team-create input');
    });
    box.append(element('p', 'chat-placeholder', 'Write alongside friends and keep each other moving.'), button);
    return box;
  }

  function teamHead(team) {
    const head = element('div', 'team-head');
    const memberCount = team.members.length;
    head.append(element('h3', '', team.name), element('span', 'team-count', `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`));
    const create = element('button', 'text-button', '＋ New team');
    create.type = 'button';
    create.addEventListener('click', () => {
      ui.creating = true;
      draw('.team-create input');
    });
    const remove = element('button', 'text-button', 'Delete');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      if (!window.confirm(`Delete “${team.name}”?`)) return;
      const state = readState();
      state.teams = state.teams.filter(({ id }) => id !== team.id);
      state.activeId = state.teams[0]?.id || null;
      writeState(state);
      draw();
    });
    const actions = element('div', 'team-head-actions');
    actions.append(create, remove);
    head.append(actions);
    return head;
  }

  function inviteForm() {
    const form = element('form', 'team-inline team-invite');
    form.innerHTML = '<input aria-label="Friend to invite" maxlength="40" placeholder="Invite a friend by name or email" /><button class="secondary-btn" type="submit">Invite</button>';
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = form.querySelector('input').value.trim();
      if (name) inviteFriend(name);
    });
    return form;
  }

  function memberRow(member) {
    const row = element('li', 'team-member');
    row.dataset.memberId = member.id;
    const name = element('span', 'team-member-name', member.name);
    if (member.invited) name.append(element('span', 'team-member-tag', ' · Invited'));
    const meter = element('div', 'milestone-meter');
    meter.append(element('i'));
    row.append(name, meter, element('span', 'team-member-words'));
    if (!member.you) {
      const remove = element('button', 'team-member-remove', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Remove ${member.name}`);
      remove.addEventListener('click', () => {
        updateTeam((team) => { team.members = team.members.filter(({ id }) => id !== member.id); });
        draw();
      });
      row.append(remove);
    }
    return row;
  }

  function progressSection(team) {
    const section = element('section', 'team-progress');
    section.setAttribute('aria-label', 'Team progress');
    const head = element('div', 'team-progress-head');
    head.append(element('span', '', 'Team progress'), element('span', 'team-total-text'));
    const meter = element('div', 'milestone-meter team-total-bar');
    meter.append(element('i'));
    const list = element('ul', 'team-members');
    list.append(...team.members.map(memberRow));
    section.append(head, meter, list);
    return section;
  }

  function noteRow(note) {
    const row = element('li', 'team-note');
    const meta = element('div', 'team-note-meta');
    const time = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(note.at));
    meta.append(element('strong', '', 'You'), element('span', '', ` · ${words(note.words)} · ${note.percent}% · ${time}`));
    row.append(meta, element('p', '', note.text));
    return row;
  }

  function shareComposer() {
    const form = element('form', 'team-share-form');
    form.innerHTML = '<p class="team-share-snapshot"></p><textarea rows="2" aria-label="Note to your group" placeholder="Leave a note for your groupmates..."></textarea><div class="team-share-actions"><button class="text-button" type="button">Cancel</button><button class="primary-btn" type="submit">Share</button></div>';
    const note = form.querySelector('textarea');
    note.value = ui.note;
    note.addEventListener('input', () => { ui.note = note.value; });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      shareProgress(note.value.trim());
    });
    form.querySelector('.text-button').addEventListener('click', () => {
      ui.sharing = false;
      draw();
    });
    return form;
  }

  function shareSection(team) {
    const section = element('section', 'team-share');
    if (ui.sharing) {
      section.append(shareComposer());
    } else {
      const button = element('button', 'secondary-btn team-share-btn', 'Share progress');
      button.type = 'button';
      button.addEventListener('click', () => {
        ui.sharing = true;
        draw('.team-share-form textarea');
      });
      section.append(button);
    }
    if (team.notes.length) {
      const feed = element('ul', 'team-notes');
      feed.append(...team.notes.map(noteRow));
      section.append(feed);
    }
    return section;
  }

  // Word counts change on every keystroke in the editor, so they are updated
  // in place. Redrawing would discard a half-typed invite or note.
  function fillProgress(page) {
    const team = activeTeam(readState());
    if (!team) return;
    const plan = planFor(mounted.planId);
    const target = plan?.targetWords || 0;
    const total = team.members.reduce((sum, member) => sum + memberWords(member, plan), 0);
    const teamTarget = target * team.members.length;
    page.querySelector('.team-total-text').textContent = `${total.toLocaleString()} / ${words(teamTarget)} · ${percent(total, teamTarget)}%`;
    page.querySelector('.team-total-bar i').style.width = `${percent(total, teamTarget)}%`;
    team.members.forEach((member) => {
      const row = page.querySelector(`[data-member-id="${member.id}"]`);
      const count = memberWords(member, plan);
      row.querySelector('.team-member-words').textContent = words(count);
      row.querySelector('i').style.width = `${percent(count, target)}%`;
    });
    const snapshot = page.querySelector('.team-share-snapshot');
    if (snapshot) snapshot.textContent = `You’ll share: ${words(draftWords(plan))} · ${percent(draftWords(plan), target)}% of your target`;
  }

  function draw(focusSelector) {
    const state = readState();
    const team = activeTeam(state);
    refreshGroupSelect(state, team);
    const page = element('div', 'tool-page team-page');
    page.dataset.planId = String(mounted.planId);
    if (ui.creating) page.append(createForm());
    if (team) page.append(teamHead(team), inviteForm(), progressSection(team), shareSection(team));
    else if (!ui.creating) page.append(emptyState());
    mounted.container.replaceChildren(page);
    fillProgress(page);
    if (focusSelector) page.querySelector(focusSelector)?.focus();
  }

  return {
    title: 'Cowork space',
    projectScoped: true,
    live: true,

    renderHeader(slot) {
      groupSelect = element('select');
      groupSelect.setAttribute('aria-label', 'Group');
      groupSelect.addEventListener('change', () => {
        const state = readState();
        state.activeId = groupSelect.value;
        writeState(state);
        ui.sharing = false;
        ui.creating = false;
        draw();
      });
      slot.append(groupSelect);
    },

    render(container, planId) {
      mounted = { container, planId };
      const page = container.querySelector('.team-page');
      if (page?.dataset.planId === String(planId)) fillProgress(page);
      else draw();
    },
  };
})();
