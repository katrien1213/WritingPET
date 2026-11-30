const startWritingBtn = document.getElementById('startWritingBtn');
const setupModal = document.getElementById('setupModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const setupForm = document.getElementById('setupForm');
const writingArea = document.getElementById('writingArea');
const toggleArchiveBtn = document.getElementById('toggleArchiveBtn');
const archiveList = document.getElementById('archiveList');
const progressBar = document.getElementById('progressBar');
const progressFill = document.getElementById('progressFill');
const progressPercent = document.getElementById('progressPercent');
const modalWorkbenchHost = document.getElementById('modalWorkbenchHost');
let writingFocusStarted = null;
function recordWritingTime() {
  if (!writingFocusStarted) return;
  const minutes = (Date.now() - writingFocusStarted) / 60000;
  writingFocusStarted = null;
  if (minutes < 0.1) return;
  const key = `writingpet_month_hours_${new Date().getFullYear()}_${new Date().getMonth()}`;
  localStorage.setItem(key, String(Number(localStorage.getItem(key) || 0) + minutes / 60));
  localStorage.setItem('writingpet_month_hours', localStorage.getItem(key));
}
document.getElementById('writingSurface').addEventListener('focusin', (event) => {
  if (event.target.matches('textarea')) writingFocusStarted = Date.now();
});
document.getElementById('writingSurface').addEventListener('focusout', recordWritingTime);
window.addEventListener('beforeunload', recordWritingTime);

const topicInput = document.getElementById('topicInput');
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

function updatePlanDisplay(plan = getCurrentPlan()) {
  const words = countWords(writingSections.getContent());
  planFields.topic.textContent = plan?.topic || '—';
  planFields.deadline.textContent = formatDate(plan?.deadline);
  planFields.target.textContent = `${(plan?.targetWords || 0).toLocaleString()} words`;
  planFields.paragraphs.textContent = (plan?.paragraphCount || 0).toLocaleString();
  planFields.progress.textContent = `${words.toLocaleString()} / ${(plan?.targetWords || 0).toLocaleString()} words`;
  const percentage = plan?.targetWords ? Math.min(100, Math.round((words / plan.targetWords) * 100)) : 0;
  progressFill.style.width = `${percentage}%`;
  progressPercent.textContent = `${percentage}%`;
  progressBar.setAttribute('aria-valuenow', String(percentage));
  floatingPanels.syncToPlan();
}

function insertIntoWriting(text) {
  if (!text) return;
  const active = document.activeElement;
  const space = [...document.querySelectorAll('#writingSurface .writing-space')].find((candidate) => candidate.getClientRects().length);
  const editor = active.matches('.writing-space textarea') ? active : space?.lastElementChild;
  if (!editor) return;
  editor.value += `${editor.value ? '\n\n' : ''}${text}`;
  editor.dispatchEvent(new Event('input', { bubbles: true }));
}

function saveCurrentDraft() {
  if (!currentPlanId) return;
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

writingSections.init({
  getCurrentPlan,
  onChange: () => {
    saveCurrentDraft();
    updatePlanDisplay();
  },
});
writingSections.loadPlan(null);

function loadPlan(plan) {
  currentPlanId = plan.id;
  storage.setActivePlanId(plan.id);
  writingSections.loadPlan(plan);
  updatePlanDisplay(plan);
  renderArchive();
}

function openModal() {
  clearGuideDock();
  setupModal.classList.remove('hidden');
  setupModal.setAttribute('aria-hidden', 'false');
  topicInput.focus();
}

function closeModal() {
  clearGuideDock();
  setupModal.classList.add('hidden');
  setupModal.setAttribute('aria-hidden', 'true');
}

function clearGuideDock() {
  modalWorkbenchHost.replaceChildren();
  setupModal.classList.remove('guide-expanded');
}

startWritingBtn.addEventListener('click', openModal);
document.getElementById('openGuideBtn')?.addEventListener('click', openModal);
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
['home', 'inspiration', 'aiTutoring'].forEach((section) => {
  document.getElementById(`${section}Btn`)?.addEventListener('click', (event) => {
    const submenu = document.getElementById(`${section}Subnav`);
    const expand = submenu.hidden;
    submenu.hidden = !expand;
    event.currentTarget.setAttribute('aria-expanded', String(expand));
  });
});
document.getElementById('generateGuideBtn')?.addEventListener('click', () => {
  const thought = document.getElementById('guideThought').value.trim();
  const source = document.getElementById('guideSource').value.trim();
  const sticker = document.getElementById('guideSticker');
  sticker.textContent = thought ? `Follow this thread: ${thought}${source ? ` Connect it to ${source.slice(0, 100)}.` : ' Find one concrete example to make it specific.'}` : 'Write one sentence about the question you want this piece to answer.';
  sticker.hidden = false;
  if (!modalWorkbenchHost.childElementCount) modalWorkbenchHost.append(workbench.guideDock());
  setupModal.classList.add('guide-expanded');
  workbench.addThought(thought || 'A question to answer');
});
document.getElementById('writingSurface')?.addEventListener('dragover', (event) => event.preventDefault());
document.getElementById('writingSurface')?.addEventListener('drop', (event) => { event.preventDefault(); if (!stickers.dropNativeText(event)) insertIntoWriting(event.dataTransfer.getData('text/plain')); });
closeModalBtn.addEventListener('click', closeModal);
setupModal.addEventListener('click', (event) => {
  if (event.target === setupModal) closeModal();
});

setupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const plan = {
    id: Date.now(),
    topic: topicInput.value.trim(),
    deadline: deadlineInput.value,
    targetWords: Number(wordTargetInput.value),
    paragraphCount: Number(paragraphInput.value),
    content: '',
    savedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (!plan.topic || !plan.deadline || !plan.targetWords || !plan.paragraphCount) return;

  storage.savePlans([plan, ...storage.getPlans()]);
  knowledgeGraph.createFor(plan);
  loadPlan(plan);
  closeModal();
  writingArea.focus();
});

toggleArchiveBtn.addEventListener('click', () => {
  archiveList.classList.toggle('hidden');
  toggleArchiveBtn.textContent = archiveList.classList.contains('hidden') ? 'View' : 'Hide';
});

function clearCurrentPlan() {
  currentPlanId = null;
  storage.setActivePlanId(null);
  writingSections.loadPlan(null);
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
    writingSections.refreshPlan();
    updatePlanDisplay();
    renderArchive();
  },
});

const savedPlans = storage.getPlans();
const lastActivePlan = savedPlans.find((plan) => String(plan.id) === String(storage.getActivePlanId()));
if (lastActivePlan) loadPlan(lastActivePlan);
else updatePlanDisplay(null);
renderArchive();
