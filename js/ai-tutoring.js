(() => {
  if (!FEATURES.tutoringChat) return;
  const launcher = document.getElementById('aiTutorLauncher');
  const panel = document.getElementById('aiTutorPanel');
  const hideButton = document.getElementById('hideAiTutorBtn');
  const form = document.getElementById('aiTutorForm');
  const input = document.getElementById('aiTutorInput');
  const messages = document.getElementById('aiTutorMessages');

  function showPanel(show) {
    panel.hidden = !show;
    launcher.hidden = show;
    launcher.setAttribute('aria-expanded', String(show));
    if (show) input.focus();
  }

  function addMessage(author, text) {
    const message = document.createElement('div');
    message.className = `ai-tutor-message ${author === 'You' ? 'from-user' : 'from-tutor'}`;
    const label = document.createElement('span');
    label.textContent = author;
    const body = document.createElement('p');
    body.textContent = text;
    message.append(label, body);
    messages.append(message);
    messages.scrollTop = messages.scrollHeight;
  }

  launcher.addEventListener('click', () => showPanel(true));
  hideButton.addEventListener('click', () => showPanel(false));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const prompt = input.value.trim();
    if (!prompt) return;
    addMessage('You', prompt);
    addMessage('Tutor', 'What is the main point you want this passage to make? Try stating it in one sentence, then choose one detail or source that supports it.');
    input.value = '';
    input.focus();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) showPanel(false);
  });
})();
