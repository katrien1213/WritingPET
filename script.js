const startWritingBtn = document.getElementById('startWritingBtn');
const setupModal = document.getElementById('setupModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const setupForm = document.getElementById('setupForm');
const writingArea = document.getElementById('writingArea');

const deadlineValue = document.getElementById('deadlineValue');
const targetValue = document.getElementById('targetValue');
const paragraphValue = document.getElementById('paragraphValue');
const progressValue = document.getElementById('progressValue');

const deadlineInput = document.getElementById('deadlineInput');
const wordTargetInput = document.getElementById('wordTargetInput');
const paragraphInput = document.getElementById('paragraphInput');

const state = {
  deadline: '',
  targetWords: 0,
  paragraphCount: 0,
};

function formatDate(dateString) {
  if (!dateString) return '—';

  const options = { month: 'short', day: 'numeric', year: 'numeric' };
  const date = new Date(dateString + 'T00:00:00');

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString('en-US', options);
}

function updateSidebar() {
  deadlineValue.textContent = formatDate(state.deadline);
  targetValue.textContent = `${state.targetWords.toLocaleString()} words`;
  paragraphValue.textContent = state.paragraphCount.toLocaleString();

  const currentWords = countWords(writingArea.value);
  progressValue.textContent = `${currentWords.toLocaleString()} / ${state.targetWords.toLocaleString()}`;
}

function countWords(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;

  return trimmed.split(/\s+/).length;
}

function openModal() {
  setupModal.classList.remove('hidden');
  setupModal.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  setupModal.classList.add('hidden');
  setupModal.setAttribute('aria-hidden', 'true');
}

startWritingBtn.addEventListener('click', openModal);
closeModalBtn.addEventListener('click', closeModal);

setupModal.addEventListener('click', (event) => {
  if (event.target === setupModal) {
    closeModal();
  }
});

setupForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const deadline = deadlineInput.value;
  const targetWords = Number(wordTargetInput.value);
  const paragraphCount = Number(paragraphInput.value);

  if (!deadline || !targetWords || !paragraphCount) {
    return;
  }

  state.deadline = deadline;
  state.targetWords = targetWords;
  state.paragraphCount = paragraphCount;

  updateSidebar();
  closeModal();
});

writingArea.addEventListener('input', () => {
  updateSidebar();
});

updateSidebar();
