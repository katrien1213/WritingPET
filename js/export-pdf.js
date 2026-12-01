// File → Export as PDF. Builds a print-only document in a hidden iframe and
// opens the browser's print dialog (Save as PDF), so nothing new is loaded.
//
// The main document is the writing itself, set tight: serif body, indented
// paragraphs without gaps, narrow margins. The chosen extras (stickers, graph,
// table, notes, tree) follow as an appendix that is shrunk step by step (type
// size, figure height, then trimming long material) until it fits two pages.
const pdfExport = (() => {
  const OPTIONS_KEY = 'writingpet_export_options';
  const OPTIONS = ['stickers', 'graph', 'table', 'notes', 'tree'];
  const MM = 96 / 25.4; // CSS px per millimetre
  const PAGE = { width: 210, height: 297, top: 15, bottom: 16, side: 17 };
  const CONTENT_WIDTH = PAGE.width - PAGE.side * 2;
  const CONTENT_HEIGHT = PAGE.height - PAGE.top - PAGE.bottom;
  const APPENDIX_PAGES = 2;
  const FIT_SAFETY = 0.93; // column breaks waste a little space once paginated
  // Each step is tighter than the one before; the first that fits is used.
  const LEVELS = [
    { font: 8, graph: 82, labels: 24, notes: 2600, detail: 170, rows: 60, images: 6, points: 8, sticker: 240, clip: 90 },
    { font: 7.5, graph: 72, labels: 21, notes: 1900, detail: 120, rows: 46, images: 4, points: 6, sticker: 180, clip: 80 },
    { font: 7, graph: 64, labels: 18, notes: 1400, detail: 80, rows: 36, images: 3, points: 5, sticker: 140, clip: 70 },
    { font: 6.6, graph: 56, labels: 16, notes: 950, detail: 0, rows: 28, images: 2, points: 4, sticker: 110, clip: 60 },
    { font: 6.3, graph: 48, labels: 14, notes: 600, detail: 0, rows: 22, images: 0, points: 3, sticker: 90, clip: 50 },
    { font: 6, graph: 40, labels: 12, notes: 320, detail: 0, rows: 15, images: 0, points: 2, sticker: 70, clip: 40 },
  ];
  // Print colours: the light theme's tokens, so the PDF matches the app.
  const TYPE_COLORS = { question: '#222', theory: '#2a78d6', study: '#eb6834', feature: '#1baf7a', concept: '#8f8f8f', measure: '#555', thought: '#555' };
  const HOLLOW = new Set(['measure', 'thought']);
  const STICKER_COLORS = { yellow: '#e3b341', orange: '#e8894a', pink: '#e26d9b', purple: '#9a7bf0', blue: '#4b9be8', green: '#43b581' };
  const TOKEN_PARTS = new RegExp(`(${STICKER_TOKEN.source})`);

  const modal = document.getElementById('exportModal');
  const form = document.getElementById('exportForm');
  const projectLine = document.getElementById('exportProject');
  const wordLine = document.getElementById('exportWordCount');
  const selectAll = document.getElementById('exportSelectAll');
  const boxes = OPTIONS.map((name) => form.elements[name]);
  let returnFocus = null;

  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const clip = (value, length) => {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    if (!length || text.length <= length) return text;
    const cut = text.slice(0, length);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), length * 0.7)).replace(/[\s,;:.]+$/, '')}…`;
  };
  const currentPlan = () => storage.getPlans().find((plan) => String(plan.id) === String(storage.getActivePlanId()));

  function readOptions() {
    try {
      const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY));
      return saved && typeof saved === 'object' ? saved : {};
    } catch (error) {
      return {};
    }
  }

  // What the writing panel holds, paragraph by paragraph.
  function collect() {
    const plan = currentPlan();
    const data = plan ? paragraphStore.get(plan.id) : null;
    let paragraphs;
    if (data && !writingSections.isDeadlineView()) {
      const count = data.paragraphs.length;
      paragraphs = data.paragraphs.map((paragraph, index) => ({
        number: index + 1,
        intent: paragraph.intent.trim(),
        role: paragraphStore.roleOf(index, count),
        points: paragraph.points.filter((point) => point.trim()),
        text: paragraph.text,
      }));
    } else {
      paragraphs = [{ number: 1, intent: '', role: '', points: [], text: writingSections.getContent() }];
    }
    return { plan, thesis: data?.thesis?.trim() || '', paragraphs };
  }

  // Dialog

  function updateSelectAll() {
    const usable = boxes.filter((box) => !box.disabled);
    const all = usable.length && usable.every((box) => box.checked);
    selectAll.textContent = all ? 'Clear all' : 'Select all';
    selectAll.disabled = !usable.length;
  }

  function open() {
    const { plan, paragraphs } = collect();
    const words = paragraphs.reduce((sum, { text }) => sum + countWords(text), 0);
    projectLine.textContent = plan ? plan.topic || 'Untitled writing' : 'No project open: the plain writing area is exported.';
    wordLine.textContent = `Text from the writing panel · ${words.toLocaleString()} words`;
    const saved = readOptions();
    boxes.forEach((box) => {
      box.disabled = !plan;
      box.checked = Boolean(plan && saved[box.name]);
      box.closest('.export-option').classList.toggle('is-disabled', !plan);
    });
    updateSelectAll();
    returnFocus = document.activeElement;
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    form.querySelector('button[type="submit"]').focus();
  }

  function close() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    returnFocus?.focus?.();
  }

  // Main document

  // Stickers either become numbered references or are left out ("text only").
  function textToHTML(text, paragraphNumber, stickerList) {
    let html = '';
    (text || '').split(TOKEN_PARTS).forEach((part, index) => {
      if (index % 2 === 0) {
        html += escapeHTML(part);
        return;
      }
      if (!stickerList) {
        html += ' ';
        return;
      }
      try {
        const sticker = JSON.parse(part.slice(1, -1));
        if (typeof sticker.text !== 'string') return;
        stickerList.push({ ...sticker, paragraph: paragraphNumber });
        html = `${html.replace(/[ \t]+$/, '')}<sup class="ref">${stickerList.length}</sup> `;
      } catch (error) {
        html += ' ';
      }
    });
    return html
      .split(/\n[ \t]*\n\s*/)
      .map((block) => block.replace(/[ \t]{2,}/g, ' ').trim())
      .filter(Boolean)
      .map((block) => `<p>${block.replace(/\n/g, '<br>')}</p>`)
      .join('');
  }

  function mainHTML({ plan, paragraphs }, stickerList) {
    const words = paragraphs.reduce((sum, { text }) => sum + countWords(text), 0);
    const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
    const meta = [date, `${words.toLocaleString()} words`, plan?.targetWords ? `target ${Number(plan.targetWords).toLocaleString()}` : ''].filter(Boolean).join(' · ');
    const body = paragraphs.map(({ text, number }) => textToHTML(text, number, stickerList)).join('');
    return `
      <header class="doc-head"><h1>${escapeHTML(plan?.topic || 'Untitled writing')}</h1><p class="meta">${escapeHTML(meta)}</p></header>
      <main class="doc-body">${body || '<p class="faint">(No text yet.)</p>'}</main>`;
  }

  // Appendix sections

  function stickersSection(stickerList, level) {
    if (!stickerList.length) return section('Stickers', '<p class="faint">No stickers in the text.</p>');
    const items = stickerList.map((sticker, index) => {
      const color = STICKER_COLORS[sticker.color] || STICKER_COLORS.yellow;
      const source = [sticker.source, `P${sticker.paragraph}`].filter(Boolean).join(' · ');
      return `<li style="--sticker:${color}"><b>${index + 1}</b><span>${escapeHTML(clip(sticker.text, level.sticker))} <i>${escapeHTML(source)}</i></span></li>`;
    });
    return section('Stickers', `<ol class="sticker-list">${items.join('')}</ol>`);
  }

  function graphSection(graph, level) {
    if (!graph.nodes.length) return section('Knowledge map', '<p class="faint">The map is empty.</p>', 'span');
    const xs = graph.nodes.map(({ x }) => x);
    const ys = graph.nodes.map(({ y }) => y);
    const pad = 34;
    const left = Math.min(...xs) - pad;
    const top = Math.min(...ys) - pad / 2;
    const width = Math.max(80, Math.max(...xs) - Math.min(...xs) + pad * 2);
    const height = Math.max(50, Math.max(...ys) - Math.min(...ys) + pad * 1.5);
    const unit = Math.max(width / CONTENT_WIDTH, height / level.graph); // user units per mm
    const radius = 1.15 * unit;
    const fontSize = Math.max(4.6, level.font - 1.6) * 0.3528 * unit;
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    const lines = graph.links.map(({ s, t, rel }) => {
      const a = byId.get(s);
      const b = byId.get(t);
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"${rel === 'challenges' ? ` stroke-dasharray="${unit * 0.8} ${unit * 0.8}"` : ''}/>`;
    });
    const marks = graph.nodes.map((node) => {
      const color = TYPE_COLORS[node.type] || '#555';
      const fill = HOLLOW.has(node.type) ? '#fff' : color;
      return `<path d="${graph.shapes[node.type]}" transform="translate(${node.x} ${node.y}) scale(${radius})" fill="${fill}" stroke="${HOLLOW.has(node.type) ? color : '#fff'}" stroke-width="${0.22 * unit}" vector-effect="non-scaling-stroke"/>`;
    });
    // A crowded map keeps labels on its most-linked entries only, so they stay legible.
    const labelled = new Set([...graph.nodes].sort((a, b) => b.links - a.links).slice(0, level.labels).map(({ id }) => id));
    const labels = graph.nodes.filter(({ id }) => labelled.has(id)).map((node) => `<text x="${node.x}" y="${node.y + radius + fontSize * 1.05}">${escapeHTML(clip(node.label, 28))}</text>`);
    const present = [...new Set(graph.nodes.map(({ type }) => type))];
    const legend = present.map((type) => {
      const node = graph.nodes.find((entry) => entry.type === type);
      return `<span><i style="background:${HOLLOW.has(type) ? '#fff' : TYPE_COLORS[type]};border-color:${TYPE_COLORS[type]}"></i>${escapeHTML(node.typeLabel)}</span>`;
    });
    const svg = `<svg viewBox="${left} ${top} ${width} ${height}" style="height:${level.graph}mm" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      <g stroke="#bdbdbd" stroke-width="${0.18 * unit}">${lines.join('')}</g>
      <g>${marks.join('')}</g>
      <g font-size="${fontSize}" fill="#444" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" paint-order="stroke" stroke="#fff" stroke-width="${fontSize * 0.25}" stroke-linejoin="round">${labels.join('')}</g>
    </svg>`;
    const note = `${graph.nodes.length} entries · ${graph.links.length} links${labelled.size < graph.nodes.length ? ` · ${labelled.size} most-linked labelled` : ''}${graph.links.some(({ rel }) => rel === 'challenges') ? ' · dashed = challenges' : ''}`;
    return section('Knowledge map', `<figure class="graph">${svg}<figcaption>${legend.join('')}<em>${note}</em></figcaption></figure>`, 'span');
  }

  function tableSection(graph, level) {
    if (!graph.nodes.length) return section('Table', '<p class="faint">No entries.</p>');
    const rows = [...graph.nodes].sort((a, b) => b.links - a.links || a.label.localeCompare(b.label));
    const shown = rows.slice(0, level.rows).map((node) => {
      const detail = level.detail && node.detail ? `<small>${escapeHTML(clip(node.detail, level.detail))}</small>` : '';
      return `<tr><td>${escapeHTML(clip(node.label, level.clip))}${detail}</td><td>${escapeHTML(node.typeLabel)}</td><td class="num">${node.links}</td></tr>`;
    });
    const more = rows.length > shown.length ? `<tr><td colspan="3" class="faint">+ ${rows.length - shown.length} more entries</td></tr>` : '';
    return section('Table', `<table><thead><tr><th>Entry</th><th>Type</th><th class="num">Links</th></tr></thead><tbody>${shown.join('')}${more}</tbody></table>`);
  }

  function notesSection(notes, level) {
    const text = notes.notes.trim();
    const images = notes.images.slice(0, level.images);
    if (!text && !notes.images.length) return section('Notes', '<p class="faint">No notes.</p>');
    let body = '';
    if (text) {
      const trimmed = text.length > level.notes ? `${text.slice(0, level.notes).replace(/\s+\S*$/, '')}…` : text;
      body += `<div class="notes">${escapeHTML(trimmed.replace(/\n{3,}/g, '\n\n')).replace(/^(#{1,6})\s*(.+)$/gm, '<b>$2</b>')}</div>`;
    }
    if (images.length) body += `<div class="thumbs">${images.map((image) => `<figure><img src="${escapeHTML(image.data)}" alt=""><figcaption>${escapeHTML(clip(image.name, 24))}</figcaption></figure>`).join('')}</div>`;
    const left = notes.images.length - images.length;
    if (left > 0) body += `<p class="faint">+ ${left} image${left === 1 ? '' : 's'} not shown</p>`;
    return section('Notes', body);
  }

  function treeSection({ thesis, paragraphs }, level) {
    const items = paragraphs.map(({ number, intent, role, points }) => {
      const shown = points.slice(0, level.points).map((point) => `<li>${escapeHTML(clip(point, level.clip))}</li>`).join('');
      const more = points.length > level.points ? `<li class="faint">+ ${points.length - level.points} more</li>` : '';
      const head = intent ? escapeHTML(clip(intent, level.clip * 1.4)) : `<span class="faint">${escapeHTML(role)}</span>`;
      return `<li><b>P${number}</b> ${head}${shown || more ? `<ul>${shown}${more}</ul>` : ''}</li>`;
    });
    const top = thesis ? `<p class="thesis"><b>Thesis</b> ${escapeHTML(clip(thesis, level.clip * 2))}</p>` : '';
    return section('Outline tree', `${top}<ol class="tree">${items.join('')}</ol>`);
  }

  function section(title, body, span = '') {
    return `<section class="ap-section${span ? ' span' : ''}"><h3>${escapeHTML(title)}</h3>${body}</section>`;
  }

  function appendixHTML(chosen, sources, level) {
    const parts = [];
    if (chosen.stickers) parts.push(stickersSection(sources.stickers, level));
    if (chosen.graph) parts.push(graphSection(sources.graph, level));
    if (chosen.table) parts.push(tableSection(sources.graph, level));
    if (chosen.notes) parts.push(notesSection(sources.notes, level));
    if (chosen.tree) parts.push(treeSection(sources.collected, level));
    return `<header class="ap-head"><h2>Appendix</h2><span>${escapeHTML(sources.collected.plan?.topic || '')}</span></header><div class="ap-cols">${parts.join('')}</div>`;
  }

  // Print document

  function styles() {
    return `
      @page { size: A4; margin: ${PAGE.top}mm ${PAGE.side}mm ${PAGE.bottom}mm; @bottom-right { content: counter(page) " / " counter(pages); font: 7pt Helvetica, Arial, sans-serif; color: #999; } }
      * { box-sizing: border-box; }
      html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; color: #1f1f1f; font: 10.5pt/1.42 Georgia, "Times New Roman", serif; }
      .faint { color: #999; }
      .doc-head { margin: 0 0 4mm; padding-bottom: 2.2mm; border-bottom: .4pt solid #c9c4e4; }
      .doc-head h1 { margin: 0; font: 600 15pt/1.2 Helvetica, Arial, sans-serif; letter-spacing: -.01em; }
      .doc-head .meta { margin: 1mm 0 0; color: #777; font: 7.5pt/1.3 Helvetica, Arial, sans-serif; }
      .doc-body p { margin: 0; text-align: justify; text-indent: 1.3em; hyphens: auto; orphans: 2; widows: 2; }
      .doc-body p:first-child { text-indent: 0; }
      sup.ref { margin-left: .1em; color: #4f3dbb; font: 600 6.5pt/0 Helvetica, Arial, sans-serif; }
      .appendix { break-before: page; font-family: Helvetica, Arial, sans-serif; line-height: 1.32; color: #222; }
      .ap-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 2.4mm; padding-bottom: 1.4mm; border-bottom: .4pt solid #c9c4e4; }
      .ap-head h2 { margin: 0; font-size: 1.55em; font-weight: 600; }
      .ap-head span { color: #888; font-size: .95em; }
      .ap-cols { column-count: 2; column-gap: 6mm; column-rule: .3pt solid #e6e3f1; }
      .ap-section { margin: 0 0 2.6mm; }
      .ap-section.span { column-span: all; break-inside: avoid; }
      .ap-section h3 { margin: 0 0 1mm; color: #4f3dbb; font-size: 1em; font-weight: 600; letter-spacing: .02em; text-transform: uppercase; break-after: avoid; }
      .ap-section p { margin: 0 0 .8mm; }
      .sticker-list { margin: 0; padding: 0; list-style: none; }
      .sticker-list li { display: flex; gap: 1.4mm; margin-bottom: .7mm; padding-left: 1.2mm; border-left: .9mm solid var(--sticker); break-inside: avoid; }
      .sticker-list b { flex: none; color: #4f3dbb; }
      .sticker-list i { color: #888; font-style: normal; }
      .graph { margin: 0; }
      .graph svg { display: block; width: 100%; }
      .graph figcaption { display: flex; flex-wrap: wrap; gap: 1mm 3mm; margin-top: .6mm; color: #666; font-size: .9em; }
      .graph figcaption span { display: inline-flex; align-items: center; gap: .8mm; }
      .graph figcaption i { width: 1.8mm; height: 1.8mm; border: .3mm solid; border-radius: 50%; }
      .graph figcaption em { margin-left: auto; font-style: normal; color: #999; }
      table { width: 100%; border-collapse: collapse; font-size: inherit; line-height: inherit; }
      th { padding: .4mm .8mm; border-bottom: .4pt solid #bbb; color: #777; font-weight: 500; text-align: left; }
      td { padding: .35mm .8mm; border-bottom: .3pt solid #eee; vertical-align: top; }
      tr { break-inside: avoid; }
      td small { display: block; color: #888; font-size: .88em; line-height: 1.25; }
      .num { text-align: right; font-variant-numeric: tabular-nums; }
      .notes { white-space: pre-line; overflow-wrap: anywhere; }
      .thumbs { display: flex; flex-wrap: wrap; gap: 1.5mm; margin-top: 1mm; }
      .thumbs figure { margin: 0; break-inside: avoid; }
      .thumbs img { display: block; height: 16mm; max-width: 38mm; object-fit: cover; border-radius: .6mm; }
      .thumbs figcaption { max-width: 38mm; color: #888; font-size: .82em; }
      .thesis { margin-bottom: 1mm; }
      .tree { margin: 0; padding: 0; list-style: none; }
      .tree > li { margin-bottom: .7mm; break-inside: avoid; }
      .tree b { color: #4f3dbb; }
      .tree ul { margin: .2mm 0 0 3mm; padding-left: 2mm; border-left: .3pt solid #ccc; list-style: none; color: #444; }
    `;
  }

  function buildFrame() {
    const frame = document.createElement('iframe');
    frame.className = 'export-frame';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    // The frame is as wide as the printed text block, so measured heights match print.
    frame.style.cssText = `position:fixed;left:0;bottom:0;width:${Math.round(CONTENT_WIDTH * MM)}px;height:10px;border:0;opacity:0;pointer-events:none;`;
    document.body.append(frame);
    return frame;
  }

  async function settleImages(doc) {
    await Promise.all([...doc.images].map((image) => (image.complete ? null : new Promise((resolve) => {
      image.onload = resolve;
      image.onerror = resolve;
    }))));
  }

  // Tries each level from roomiest to tightest; keeps the first that fits.
  async function fitAppendix(doc, appendix, chosen, sources) {
    const budget = APPENDIX_PAGES * CONTENT_HEIGHT * MM * FIT_SAFETY;
    for (let index = 0; index < LEVELS.length; index += 1) {
      const level = LEVELS[index];
      appendix.style.fontSize = `${level.font}pt`;
      appendix.innerHTML = appendixHTML(chosen, sources, level);
      await settleImages(doc);
      if (appendix.getBoundingClientRect().height <= budget) return level;
    }
    return LEVELS[LEVELS.length - 1];
  }

  // Builds the print document in a hidden frame and returns it with its title.
  async function prepare(chosen) {
    const collected = collect();
    const stickerList = chosen.stickers ? [] : null;
    const title = collected.plan?.topic || 'Untitled writing';
    const frame = buildFrame();
    const doc = frame.contentDocument;
    doc.open();
    doc.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHTML(title)}</title><style>${styles()}</style></head><body>${mainHTML(collected, stickerList)}<section class="appendix" hidden></section></body></html>`);
    doc.close();

    const wantsAppendix = collected.plan && OPTIONS.some((name) => chosen[name]);
    const appendix = doc.querySelector('.appendix');
    if (wantsAppendix) {
      const planId = collected.plan.id;
      const sources = {
        collected,
        stickers: stickerList || [],
        graph: chosen.graph || chosen.table ? knowledgeGraph.snapshot(planId) : { nodes: [], links: [], shapes: {} },
        notes: chosen.notes ? sourcesPanel.readNotes(planId) : { notes: '', images: [] },
      };
      appendix.hidden = false;
      await fitAppendix(doc, appendix, chosen, sources);
    } else {
      appendix.remove();
    }
    return { frame, title };
  }

  async function exportPDF(chosen) {
    const { frame, title } = await prepare(chosen);
    // Browsers name the saved PDF after the page title.
    const appTitle = document.title;
    document.title = title;
    const cleanUp = () => {
      document.title = appTitle;
      frame.remove();
    };
    frame.contentWindow.addEventListener('afterprint', () => setTimeout(cleanUp, 0), { once: true });
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => { if (frame.isConnected && document.hasFocus()) cleanUp(); }, 60000);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const chosen = Object.fromEntries(boxes.map((box) => [box.name, box.checked && !box.disabled]));
    if (!boxes[0].disabled) localStorage.setItem(OPTIONS_KEY, JSON.stringify(chosen));
    close();
    await exportPDF(chosen);
  });
  form.addEventListener('change', updateSelectAll);
  selectAll.addEventListener('click', () => {
    const usable = boxes.filter((box) => !box.disabled);
    const check = !usable.every((box) => box.checked);
    usable.forEach((box) => { box.checked = check; });
    updateSelectAll();
  });
  document.getElementById('exportBtn')?.addEventListener('click', open);
  document.getElementById('closeExportModalBtn').addEventListener('click', close);
  document.getElementById('cancelExportBtn').addEventListener('click', close);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });
  modal.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  return { open, exportPDF, prepare };
})();
