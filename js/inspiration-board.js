const inspirationBoardPage = {
  title: 'Knowledge map',

  projectScoped: true,

  render(container, planId) {
    const key = `writingpet_board_${planId || 'general'}`;
    let board = { notes: '', images: [] };
    try {
      board = { ...board, ...JSON.parse(localStorage.getItem(key) || '{}') };
    } catch (error) {
      localStorage.removeItem(key);
    }

    const page = document.createElement('div');
    page.className = 'tool-page board-page';
    page.innerHTML = `
      <div class="tool-section-heading">
        <h3>References and notes</h3>
        <label class="file-import-btn">
          <span aria-hidden="true">↑</span> Import files
          <input class="board-file-input" type="file" accept="image/*,.txt,.md,.markdown,text/plain,text/markdown" multiple />
        </label>
      </div>
      <textarea class="tool-notes board-notes" aria-label="Inspiration notes" placeholder="Type or paste a thought, passage, or visual reference..."></textarea>
      <div class="board-status" aria-live="polite"></div>
      <div class="inspiration-grid" aria-label="Image references"></div>
    `;

    const notes = page.querySelector('.board-notes');
    const fileInput = page.querySelector('.board-file-input');
    const gallery = page.querySelector('.inspiration-grid');
    const status = page.querySelector('.board-status');
    notes.value = board.notes;

    function save() {
      board.notes = notes.value;
      try {
        localStorage.setItem(key, JSON.stringify(board));
        status.textContent = '';
      } catch (error) {
        status.textContent = 'Storage is full. Remove an image to save changes.';
      }
    }

    function renderImages() {
      gallery.replaceChildren();
      board.images.forEach((image, index) => {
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
          board.images.push({ name: file.name, data });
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
      board.images.splice(Number(remove.dataset.imageIndex), 1);
      renderImages();
      save();
    });

    renderImages();
    container.replaceChildren(knowledgeGraph.create(planId, page));
  },
};
