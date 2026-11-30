const backgroundResearchPage = {
  title: 'Literature research',

  projectScoped: true,

  render(container, planId) {
    const key = `writingpet_research_${planId || 'general'}`;
    const page = document.createElement('div');
    page.className = 'tool-page research-page';
    page.innerHTML = `
      <div class="tool-section-heading">
        <h3>Research notes</h3>
        <label class="file-import-btn">
          <span aria-hidden="true">↑</span> Import text
          <input class="research-file-input" type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" />
        </label>
      </div>
      <textarea class="tool-notes" aria-label="Background research notes" placeholder="Collect facts, sources, and context..."></textarea>
    `;

    const notes = page.querySelector('.tool-notes');
    const fileInput = page.querySelector('.research-file-input');
    notes.value = localStorage.getItem(key) || '';
    notes.addEventListener('input', () => localStorage.setItem(key, notes.value));
    fileInput.addEventListener('change', async () => {
      const files = [...fileInput.files];
      const imported = await Promise.all(files.map((file) => file.text()));
      const addition = imported.map((text, index) => `## ${files[index].name}\n${text}`).join('\n\n');
      notes.value = [notes.value, addition].filter(Boolean).join('\n\n');
      localStorage.setItem(key, notes.value);
      fileInput.value = '';
      notes.focus();
    });

    container.replaceChildren(page);
  },
};
