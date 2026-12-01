// Sources & Ideas: the knowledge map (Graph / Table) with one Notes tab that
// merges the V1 Literature research notes and the Knowledge map board notes.
// Notes are saved under a new key; the V1 keys are only read, to seed it.
const sourcesPanel = (() => {
  const SEPARATOR = '\n\n---\n\n';

  function readJSON(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch (error) {
      return null;
    }
  }

  // Until the merged notes are first edited they keep following the V1 keys.
  function readRecord(planId) {
    const saved = readJSON(`writingpet_sources_notes_${planId}`);
    if (saved && typeof saved.notes === 'string') return { notes: saved.notes, images: Array.isArray(saved.images) ? saved.images : [] };
    const research = localStorage.getItem(`writingpet_research_${planId}`) || '';
    const board = readJSON(`writingpet_board_${planId}`) || {};
    const boardNotes = typeof board.notes === 'string' ? board.notes : '';
    const notes = research.trim() && boardNotes.trim() ? `${research}${SEPARATOR}${boardNotes}` : research || boardNotes;
    return { notes, images: Array.isArray(board.images) ? [...board.images] : [] };
  }

  function render(container, planId) {
    const scope = planId || 'general';
    const key = `writingpet_sources_notes_${scope}`;
    const record = readRecord(scope);

    const page = document.createElement('div');
    page.className = 'tool-page board-page';
    page.innerHTML = `
      <div class="tool-section-heading">
        <h3>Notes and references</h3>
        <label class="file-import-btn">
          <span aria-hidden="true">↑</span> Import files
          <input class="board-file-input" type="file" accept="image/*,.txt,.md,.markdown,text/plain,text/markdown" multiple />
        </label>
      </div>
      <textarea class="tool-notes board-notes sources-notes" aria-label="Source notes" placeholder="Collect facts, sources, quotes and ideas. Paste images or import files..."></textarea>
      <div class="board-status" aria-live="polite"></div>
      <div class="inspiration-grid" aria-label="Image references"></div>
    `;

    const notes = page.querySelector('.sources-notes');
    const fileInput = page.querySelector('.board-file-input');
    const gallery = page.querySelector('.inspiration-grid');
    const status = page.querySelector('.board-status');
    notes.value = record.notes;

    function save() {
      record.notes = notes.value;
      try {
        localStorage.setItem(key, JSON.stringify(record));
        status.textContent = '';
      } catch (error) {
        status.textContent = 'Storage is full. Remove an image to save changes.';
      }
    }

    function renderImages() {
      gallery.replaceChildren();
      record.images.forEach((image, index) => {
        const figure = document.createElement('figure');
        figure.className = 'inspiration-item';
        const preview = document.createElement('img');
        preview.src = image.data;
        preview.alt = image.name;
        const caption = document.createElement('figcaption');
        caption.textContent = image.name;
        const remove = document.createElement('button');
        remove.className = 'remove-reference';
        remove.type = 'button';
        remove.dataset.imageIndex = String(index);
        remove.setAttribute('aria-label', `Remove ${image.name}`);
        remove.textContent = '×';
        figure.append(preview, caption, remove);
        gallery.appendChild(figure);
      });
    }

    async function importFiles(files) {
      for (const file of files) {
        if (file.type.startsWith('image/')) {
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
          record.images.push({ name: file.name, data });
        } else {
          const text = await file.text();
          notes.value = [notes.value, `## ${file.name}\n${text}`].filter(Boolean).join('\n\n');
        }
      }
      renderImages();
      save();
    }

    notes.addEventListener('input', save);
    fileInput.addEventListener('change', async () => {
      await importFiles([...fileInput.files]);
      fileInput.value = '';
      notes.focus();
    });
    notes.addEventListener('paste', async (event) => {
      const pastedImages = [...event.clipboardData.items]
        .filter((item) => item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter(Boolean);
      if (pastedImages.length) await importFiles(pastedImages);
    });
    gallery.addEventListener('click', (event) => {
      const remove = event.target.closest('[data-image-index]');
      if (!remove) return;
      record.images.splice(Number(remove.dataset.imageIndex), 1);
      renderImages();
      save();
    });

    renderImages();
    container.replaceChildren(knowledgeGraph.create(planId, page));
  }

  // Read-only copy for the PDF export.
  const readNotes = (planId) => readRecord(planId || 'general');

  return { title: 'Sources & Ideas', projectScoped: true, render, readNotes };
})();
