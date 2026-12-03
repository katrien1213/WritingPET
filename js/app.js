const startWritingBtn = document.getElementById('startWritingBtn');
const setupModal = document.getElementById('setupModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const setupForm = document.getElementById('setupForm');
const toggleArchiveBtn = document.getElementById('toggleArchiveBtn');
const archiveList = document.getElementById('archiveList');
const paragraphProgress = document.getElementById('paragraphProgress');
const progressPercent = document.getElementById('progressPercent');
let writingFocusStarted = null;
// Writing time is still recorded while Milestones is hidden, so the month's
// total is complete when the panel is switched back on.
function recordWritingTime() {
  if (!writingFocusStarted) return;
  const minutes = (Date.now() - writingFocusStarted) / 60000;
  writingFocusStarted = null;
  if (minutes < 0.1) return;
  writingStats.addMinutes(minutes);
  const key = `writingpet_month_hours_${new Date().getFullYear()}_${new Date().getMonth()}`;
  localStorage.setItem(key, String(Number(localStorage.getItem(key) || 0) + minutes / 60));
  localStorage.setItem('writingpet_month_hours', localStorage.getItem(key));
}
// Editors in writing mode and on the canvas both count as writing time.
const WRITING_EDITOR = '#writingSurface textarea, .canvas-surface textarea';
document.addEventListener('focusin', (event) => {
  if (event.target.matches(WRITING_EDITOR)) writingFocusStarted = Date.now();
});
document.addEventListener('focusout', (event) => {
  if (event.target.matches(WRITING_EDITOR)) recordWritingTime();
});
window.addEventListener('beforeunload', recordWritingTime);
// Long sessions are saved every minute, so the profile chart stays current
// and a crash loses at most a minute.
setInterval(() => {
  if (!writingFocusStarted || document.hidden) return;
  recordWritingTime();
  if (document.activeElement?.matches(WRITING_EDITOR)) writingFocusStarted = Date.now();
}, 60000);

const topicInput = document.getElementById('topicInput');
const ideaInput = document.getElementById('ideaInput');
const deadlineInput = document.getElementById('deadlineInput');
const wordTargetInput = document.getElementById('wordTargetInput');
const paragraphInput = document.getElementById('paragraphInput');

const planFields = {
  topic: document.getElementById('topicValue'),
  deadline: document.getElementById('deadlineValue'),
  target: document.getElementById('targetValue'),
  paragraphs: document.getElementById('paragraphValue'),
  progress: document.getElementById('progressValue'),
};

let currentPlanId = null;
let expandedPlanId = null;

function formatDate(dateString) {
  if (!dateString) return '—';
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function getCurrentPlan() {
  return storage.getPlans().find((plan) => String(plan.id) === String(currentPlanId));
}

// One segment per paragraph: width from its weight, colour from its status.
function drawParagraphProgress(plan) {
  const data = plan ? paragraphStore.get(plan.id) : null;
  if (!data) {
    const empty = document.createElement('span');
    empty.className = 'status-seg';
    empty.dataset.status = 'empty';
    paragraphProgress.replaceChildren(empty);
    return;
  }
  const count = data.paragraphs.length;
  paragraphProgress.replaceChildren(...data.paragraphs.map((paragraph, index) => {
    const segment = document.createElement('button');
    segment.type = 'button';
    segment.className = 'status-seg';
    segment.dataset.status = paragraph.status;
    segment.dataset.id = paragraph.id;
    segment.style.flexGrow = String(paragraph.weight);
    const intent = paragraph.intent.trim() || paragraphStore.roleOf(index, count);
    const words = countWords(paragraph.text);
    segment.title = `P${index + 1} · ${intent} · ${words.toLocaleString()} / ${paragraphStore.expectedWords(paragraph, plan).toLocaleString()} words · ${paragraph.status}`;
    segment.setAttribute('aria-label', segment.title);
    return segment;
  }));
}

function updatePlanDisplay(plan = getCurrentPlan()) {
  const words = countWords(writingSections.getContent());
  const target = plan?.targetWords || 0;
  planFields.topic.textContent = plan?.topic || '—';
  planFields.deadline.textContent = formatDate(plan?.deadline);
  planFields.target.textContent = `${target.toLocaleString()} words`;
  planFields.paragraphs.textContent = (plan?.paragraphCount || 0).toLocaleString();
  planFields.progress.textContent = target ? `${words.toLocaleString()} / ${target.toLocaleString()} words` : `${words.toLocaleString()} words`;
  progressPercent.textContent = target ? `${Math.min(100, Math.round((words / target) * 100))}%` : '';
  drawParagraphProgress(plan);
  floatingPanels.syncToPlan();
}

// Appends to the writing space the text was dropped on, else the one with the
// cursor, else the first one on screen.
function insertIntoWriting(text, targetSpace = null) {
  if (!text) return;
  const active = document.activeElement;
  const space = targetSpace || [...document.querySelectorAll('#writingSurface .writing-space')].find((candidate) => candidate.getClientRects().length);
  const editor = !targetSpace && active.matches('.writing-space textarea') ? active : space?.lastElementChild;
  if (!editor) return;
  editor.value += `${editor.value ? '\n\n' : ''}${text}`;
  editor.dispatchEvent(new Event('input', { bubbles: true }));
}

// Paragraph edits are saved through paragraphStore (see the listener below);
// this covers the V1 day split, which keeps its own sections.
function saveCurrentDraft() {
  if (!currentPlanId || !writingSections.isDeadlineView()) return;
  const plans = storage.getPlans();
  const plan = plans.find((item) => String(item.id) === String(currentPlanId));
  if (!plan) return;
  plan.content = writingSections.getContent();
  const sectionState = writingSections.getState();
  plan.sectionsMode = sectionState.mode;
  plan.sections = sectionState.sections;
  plan.updatedAt = new Date().toISOString();
  storage.savePlans(plans);
  renderArchive();
}

function renderArchive() {
  archiveModule.renderArchive(archiveList, storage.getPlans(), currentPlanId, expandedPlanId);
}

// Any change to a project's paragraphs is written back into the project, so
// the Archive, word counts and a rollback to V1 see the same draft.
document.addEventListener('paragraphs:change', ({ detail }) => {
  const plans = storage.getPlans();
  const plan = plans.find((item) => String(item.id) === detail.planId);
  if (!plan) return;
  const isCurrent = detail.planId === String(currentPlanId);
  paragraphStore.applyToPlan(plan, { deadline: isCurrent && writingSections.isDeadlineView() });
  plan.updatedAt = new Date().toISOString();
  storage.savePlans(plans);
  writingStats.recordWords(plan.id, countWords(plan.content));
  renderArchive();
  if (isCurrent) updatePlanDisplay(plan);
});

writingSections.init({
  getCurrentPlan,
  onChange: () => {
    saveCurrentDraft();
    updatePlanDisplay();
  },
});
writingSections.loadPlan(null);

// Builds the paragraphs on first open (from the V1 data) and writes the
// result back. Not counted as an edit, so the saved date stays the same.
function syncPlanFromParagraphs(planId) {
  const plans = storage.getPlans();
  const plan = plans.find((item) => String(item.id) === String(planId));
  if (!plan || !paragraphStore.get(plan.id)) return;
  const fields = () => JSON.stringify([plan.content, plan.sections, plan.sectionsMode, plan.paragraphCount]);
  const before = fields();
  paragraphStore.applyToPlan(plan, { deadline: FEATURES.deadlineSplit && plan.sectionsMode === 'deadline' });
  if (fields() !== before) storage.savePlans(plans);
}

function loadPlan(plan) {
  currentPlanId = plan.id;
  storage.setActivePlanId(plan.id);
  syncPlanFromParagraphs(plan.id);
  const current = getCurrentPlan() || plan;
  writingStats.track(current); // its existing text is not counted as written today
  writingSections.loadPlan(current);
  paragraphCanvas.loadPlan(current);
  updatePlanDisplay(current);
  renderArchive();
}

function openModal() {
  setupModal.classList.remove('hidden');
  setupModal.setAttribute('aria-hidden', 'false');
  topicInput.focus();
}

function closeModal() {
  setupModal.classList.add('hidden');
  setupModal.setAttribute('aria-hidden', 'true');
}

startWritingBtn.addEventListener('click', openModal);
document.getElementById('homeBtn')?.addEventListener('click', () => {
  document.querySelector('.app-shell').classList.remove('focus-mode');
});
(() => {
  const NAV_KEY = 'writingpet_nav_collapsed';
  const button = document.getElementById('navCollapseBtn');
  const navigation = document.getElementById('mainNavigation');
  function setCollapsed(collapsed) {
    navigation.hidden = collapsed;
    button.setAttribute('aria-expanded', String(!collapsed));
    const label = collapsed ? 'Show navigation' : 'Hide navigation';
    button.setAttribute('aria-label', label);
    button.title = label;
    localStorage.setItem(NAV_KEY, collapsed ? '1' : '');
  }
  setCollapsed(Boolean(localStorage.getItem(NAV_KEY)));
  button.addEventListener('click', () => setCollapsed(!navigation.hidden));
})();
['home', 'inspiration', 'aiTutoring', 'file'].forEach((section) => {
  document.getElementById(`${section}Btn`)?.addEventListener('click', (event) => {
    const submenu = document.getElementById(`${section}Subnav`);
    const expand = submenu.hidden;
    submenu.hidden = !expand;
    event.currentTarget.setAttribute('aria-expanded', String(expand));
  });
});
document.getElementById('writingSurface')?.addEventListener('dragover', (event) => event.preventDefault());
document.getElementById('writingSurface')?.addEventListener('drop', (event) => {
  event.preventDefault();
  if (!stickers.dropNativeText(event)) insertIntoWriting(event.dataTransfer.getData('text/plain'), event.target.closest('.writing-canvas')?.querySelector('.writing-space'));
});
paragraphProgress.addEventListener('click', (event) => {
  const segment = event.target.closest('.status-seg[data-id]');
  if (segment) writingSections.showParagraph(segment.dataset.id);
});
closeModalBtn.addEventListener('click', closeModal);
setupModal.addEventListener('click', (event) => {
  if (event.target === setupModal) closeModal();
});

// Topic and paragraph count are required; deadline and target are optional.
setupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const plan = {
    id: Date.now(),
    topic: topicInput.value.trim(),
    deadline: deadlineInput.value || '',
    targetWords: Number(wordTargetInput.value) || 0,
    paragraphCount: Math.min(paragraphStore.MAX_PARAGRAPHS, Math.floor(Number(paragraphInput.value)) || 0),
    content: '',
    savedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (!plan.topic || plan.paragraphCount < 1) return;

  const idea = ideaInput.value.trim();
  if (idea) workbench.addThought(idea); // becomes a Thought node in the new map
  storage.savePlans([plan, ...storage.getPlans()]);
  knowledgeGraph.createFor(plan);
  loadPlan(plan);
  ideaInput.value = '';
  closeModal();
  const first = paragraphStore.get(plan.id)?.paragraphs[0];
  if (first) writingSections.focusParagraph(first.id);
});

toggleArchiveBtn.addEventListener('click', () => {
  archiveList.classList.toggle('hidden');
  toggleArchiveBtn.textContent = archiveList.classList.contains('hidden') ? 'View' : 'Hide';
});

function clearCurrentPlan() {
  currentPlanId = null;
  storage.setActivePlanId(null);
  writingSections.loadPlan(null);
  paragraphCanvas.loadPlan(null);
  updatePlanDisplay(null);
  renderArchive();
}

archiveActions.init({
  listEl: archiveList,
  storage,
  loadPlan,
  getCurrentPlanId: () => currentPlanId,
  renderArchive,
  clearCurrentPlan,
  refreshPlan: () => updatePlanDisplay(),
  expandPlan: (planId) => {
    expandedPlanId = planId;
    renderArchive();
  },
});

planDetails.init({
  rootEl: document.querySelector('.editor-panel'),
  storage,
  getCurrentPlan,
  onSave: () => {
    const plan = getCurrentPlan();
    const data = plan ? paragraphStore.get(plan.id) : null;
    // A new paragraph count adds or folds paragraphs; any other field (target,
    // deadline) can change the expected lengths, so statuses are worked out again.
    if (data && Number(plan.paragraphCount) !== data.paragraphs.length) paragraphStore.resize(plan.id, plan.paragraphCount, 'details');
    else if (data) paragraphStore.update(plan.id, null, 'details');
    writingSections.refreshPlan();
    updatePlanDisplay();
    renderArchive();
  },
});

const savedPlans = storage.getPlans();
const lastActivePlan = savedPlans.find((plan) => String(plan.id) === String(storage.getActivePlanId()));
if (lastActivePlan) loadPlan(lastActivePlan);
else {
  paragraphCanvas.loadPlan(null);
  updatePlanDisplay(null);
}
renderArchive();
