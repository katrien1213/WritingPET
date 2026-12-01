// Interactive knowledge graph for one project: force layout, pan and zoom,
// hover and local neighbourhoods, filters, an inspector and a table view.
const knowledgeGraph = (() => {
  const SETTINGS_KEY = 'writingpet_graph_settings';
  const DEFAULT_SETTINGS = { repel: 150, distance: 42, labels: 60 };
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SHAPES = {
    circle: 'M1 0A1 1 0 1 1-1 0A1 1 0 1 1 1 0Z',
    square: 'M-.86-.86H.86V.86H-.86Z',
    diamond: 'M0-1.28L1.28 0L0 1.28L-1.28 0Z',
    triangle: 'M0-1.25L1.15.8H-1.15Z',
    hexagon: 'M1.16 0L.58 1L-.58 1L-1.16 0L-.58-1L.58-1Z',
  };
  // Colour alone cannot separate this many intermingled groups, so every
  // type also has its own shape or outline.
  const TYPES = {
    question: { label: 'Question', shape: 'hexagon' },
    theory: { label: 'Theory', shape: 'circle' },
    study: { label: 'Study', shape: 'square' },
    feature: { label: 'Feature', shape: 'diamond' },
    concept: { label: 'Concept', shape: 'circle' },
    measure: { label: 'Measure', shape: 'triangle' },
    thought: { label: 'Thought', shape: 'circle' },
  };
  const MIN_ZOOM = 0.15;
  const MAX_ZOOM = 5;
  const DRAG_THRESHOLD = 3;
  const DOUBLE_CLICK_MS = 280;
  const COOLING = 0.975;
  const MIN_ALPHA = 0.012;
  const LABEL_CHARS = 38;
  const COMPACT_LABEL_CHARS = 22;
  const COMPACT_LABEL_ZOOM = 0.7;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const storageKey = (planId) => `writingpet_map_${planId || 'general'}`;
  const findPlan = (planId) => storage.getPlans().find((plan) => String(plan.id) === String(planId));

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgElement(tag, className) {
    const node = document.createElementNS(SVG_NS, tag);
    if (className) node.setAttribute('class', className);
    return node;
  }

  function typeSwatch(type) {
    const svg = svgElement('svg', `kg-swatch kg-t-${type}`);
    svg.setAttribute('viewBox', '-1.6 -1.6 3.2 3.2');
    svg.setAttribute('aria-hidden', 'true');
    const path = svgElement('path', 'kg-mark');
    path.setAttribute('d', SHAPES[TYPES[type].shape]);
    svg.append(path);
    return svg;
  }

  function starterGraph(planId) {
    const thoughts = workbench.guideThoughts();
    return {
      nodes: [
        { id: 'root', type: 'question', label: findPlan(planId)?.topic || 'Your research question', followsTopic: true },
        ...thoughts.map((label, index) => ({ id: `thought-${index}`, type: 'thought', label })),
      ],
      links: thoughts.map((label, index) => ({ s: 'root', t: `thought-${index}`, rel: 'informs' })),
    };
  }

  function readGraph(planId) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(planId)));
      if (Array.isArray(saved?.nodes) && Array.isArray(saved?.links)) return saved;
    } catch (error) {
      localStorage.removeItem(storageKey(planId));
    }
    return demoProject.isDemo(planId) ? demoProject.graph() : starterGraph(planId);
  }

  function writeGraph(planId, graph) {
    try {
      localStorage.setItem(storageKey(planId), JSON.stringify(graph));
    } catch (error) {
      console.warn('Knowledge map could not be saved:', error);
    }
  }

  // A new project starts from whatever was captured in the setup guide.
  function createFor(plan) {
    writeGraph(plan.id, starterGraph(plan.id));
    workbench.clearGuideThoughts();
  }

  function readSettings() {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) };
    } catch (error) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function create(planId, notesPane) {
    const settings = readSettings();
    const graph = readGraph(planId);
    const plan = findPlan(planId);
    const nodes = graph.nodes.map((node) => ({
      ...node,
      label: node.followsTopic && plan?.topic ? plan.topic : node.label,
      vx: 0,
      vy: 0,
      links: [],
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const links = graph.links.flatMap(({ s, t, rel }) => {
      const source = nodeById.get(s);
      const target = nodeById.get(t);
      return source && target ? [{ source, target, rel: rel || 'informs' }] : [];
    });
    links.forEach((link) => {
      link.source.links.push(link);
      link.target.links.push(link);
    });

    const root = element('div', 'kg');
    root.innerHTML = `
      <div class="kg-toolbar">
        <div class="kg-tabs" role="tablist" aria-label="Knowledge map views">
          <button type="button" role="tab" data-view="graph">Graph</button>
          <button type="button" role="tab" data-view="table">Table</button>
          <button type="button" role="tab" data-view="notes">Notes</button>
        </div>
        <input class="kg-search" type="search" placeholder="Search…" aria-label="Search the knowledge map" />
        <button class="kg-tool" type="button" data-command="display" aria-expanded="false">Display</button>
        <button class="kg-tool" type="button" data-command="add">＋ Thought</button>
      </div>
      <div class="kg-pane kg-graph-pane">
        <div class="kg-stage">
          <svg class="kg-svg" role="img"><g class="kg-links"></g><g class="kg-nodes"></g><g class="kg-labels"></g></svg>
          <span class="kg-meta" aria-live="polite"></span>
          <div class="kg-zoom">
            <button type="button" data-command="zoom-in" aria-label="Zoom in" title="Zoom in">+</button>
            <button type="button" data-command="zoom-out" aria-label="Zoom out" title="Zoom out">−</button>
            <button type="button" data-command="fit" aria-label="Fit graph to view" title="Fit to view">⤢</button>
          </div>
          <div class="kg-tooltip" hidden></div>
          <div class="kg-display" hidden>
            <label>Repel<input type="range" min="40" max="320" data-setting="repel" /></label>
            <label>Link distance<input type="range" min="18" max="90" data-setting="distance" /></label>
            <label>Label density<input type="range" min="0" max="100" data-setting="labels" /></label>
            <button class="kg-tool" type="button" data-command="relayout">Re-run layout</button>
          </div>
          <aside class="kg-inspector" hidden></aside>
        </div>
        <div class="kg-legend" role="group" aria-label="Filter by type"></div>
      </div>
      <div class="kg-pane kg-table-pane" hidden>
        <table class="kg-table">
          <thead><tr>
            <th><button type="button" data-sort="label">Name</button></th>
            <th><button type="button" data-sort="type">Type</button></th>
            <th><button type="button" data-sort="links">Links</button></th>
            <th>Detail</th>
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>
    `;
    const query = (selector) => root.querySelector(selector);
    const notesHolder = element('div', 'kg-pane kg-notes-pane');
    notesHolder.hidden = true;
    notesHolder.append(notesPane);
    root.append(notesHolder);

    const stage = query('.kg-stage');
    const svg = query('.kg-svg');
    const linkLayer = query('.kg-links');
    const nodeLayer = query('.kg-nodes');
    const labelLayer = query('.kg-labels');
    const tooltip = query('.kg-tooltip');
    const inspector = query('.kg-inspector');
    const displayPanel = query('.kg-display');
    const search = query('.kg-search');
    const meta = query('.kg-meta');
    const legend = query('.kg-legend');
    const tableBody = query('.kg-table tbody');

    const view = { x: 0, y: 0, k: 1 };
    const hiddenTypes = new Set();
    const nodeByElement = new Map();
    const sort = { key: 'links', direction: -1 };
    let size = { width: 0, height: 0 };
    let shownNodes = nodes;
    let shownLinks = links;
    let hovered = null;
    let selected = null;
    let localDepth = 0;
    let term = '';
    let alpha = 0;
    let frame = 0;
    let flight = 0;
    let gesture = null;
    let viewChangedByUser = false;
    let lastClick = { node: null, time: 0 };
    let pendingSelect = 0;

    const otherEnd = (link, node) => (link.source === node ? link.target : link.source);
    const truncated = (label, chars = LABEL_CHARS) => (label.length > chars ? `${label.slice(0, chars - 1)}…` : label);
    const matches = (node) => `${node.label} ${node.detail || ''}`.toLowerCase().includes(term);

    function save() {
      writeGraph(planId, {
        nodes: nodes.map(({ vx, vy, links: unused, fx, fy, ...rest }) => ({ ...rest, x: Math.round(rest.x), y: Math.round(rest.y) })),
        links: links.map(({ source, target, rel }) => ({ s: source.id, t: target.id, rel })),
      });
    }

    function buildLink(link) {
      link.element = svgElement('line', `kg-link kg-rel-${link.rel}`);
      linkLayer.append(link.element);
    }

    function buildNode(node) {
      const group = svgElement('g', `kg-node kg-t-${node.type}`);
      const hit = svgElement('circle', 'kg-hit');
      hit.setAttribute('r', '11');
      const mark = svgElement('path', 'kg-mark');
      mark.setAttribute('d', SHAPES[TYPES[node.type].shape]);
      group.append(hit, mark);
      nodeLayer.append(group);
      const label = svgElement('text', 'kg-label');
      label.setAttribute('text-anchor', 'middle');
      label.textContent = truncated(node.label);
      labelLayer.append(label);
      node.group = group;
      node.mark = mark;
      node.text = label;
      nodeByElement.set(group, node);
    }

    function draw() {
      const scale = Math.min(1.5, Math.max(0.72, Math.sqrt(view.k)));
      shownLinks.forEach(({ element: line, source, target }) => {
        line.setAttribute('x1', source.x * view.k + view.x);
        line.setAttribute('y1', source.y * view.k + view.y);
        line.setAttribute('x2', target.x * view.k + view.x);
        line.setAttribute('y2', target.y * view.k + view.y);
      });
      shownNodes.forEach((node) => {
        node.sx = node.x * view.k + view.x;
        node.sy = node.y * view.k + view.y;
        node.radius = (3.4 + Math.sqrt(node.links.length) * 1.15) * scale;
        node.group.setAttribute('transform', `translate(${node.sx} ${node.sy})`);
        node.mark.setAttribute('transform', `scale(${node.radius})`);
      });
      placeLabels();
    }

    // Greedy: the most important labels claim space first, and anything that
    // would collide with one already placed stays hidden until zoomed in.
    function placeLabels() {
      const focus = hovered || selected;
      const required = ((100 - settings.labels) / 100) * (12 / view.k);
      const priority = (node) => {
        if (node === focus) return 1e6;
        if (focus && node.links.some((link) => otherEnd(link, node) === focus)) return 1e5 + node.links.length;
        if (term && matches(node)) return 1e4 + node.links.length;
        return node.links.length;
      };
      const placed = [];
      // The biggest hubs stay named however far out the view is zoomed.
      const hubLabels = Math.round(shownNodes.length * 0.11 * (settings.labels / DEFAULT_SETTINGS.labels));
      const coversNode = (box, owner) => shownNodes.some((other) => other !== owner && other.sx > box.left && other.sx < box.right && other.sy > box.top - other.radius && other.sy < box.bottom + other.radius);
      [...shownNodes].sort((a, b) => priority(b) - priority(a)).forEach((node, rank) => {
        const eager = priority(node) >= 1e4;
        const chars = view.k < COMPACT_LABEL_ZOOM && !eager ? COMPACT_LABEL_CHARS : LABEL_CHARS;
        const width = Math.min(chars, node.label.length) * 4.9;
        const box = { left: node.sx - width / 2, right: node.sx + width / 2, top: node.sy + node.radius + 2, bottom: node.sy + node.radius + 14 };
        const offscreen = box.right < 0 || box.left > size.width || box.top > size.height || box.bottom < 0;
        const collides = placed.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top);
        const essential = eager || rank < hubLabels;
        const optional = node.links.length >= required && !coversNode(box, node);
        const visible = !offscreen && (node === focus || (!collides && (essential || optional)));
        node.text.style.display = visible ? '' : 'none';
        if (!visible) return;
        placed.push(box);
        const text = truncated(node.label, chars);
        if (node.text.textContent !== text) node.text.textContent = text;
        node.text.setAttribute('x', node.sx);
        node.text.setAttribute('y', node.sy + node.radius + 11);
      });
    }

    function applyEmphasis() {
      const focus = hovered || selected;
      const near = focus ? new Set([focus, ...focus.links.map((link) => otherEnd(link, focus))]) : null;
      root.classList.toggle('is-dimmed', Boolean(near || term));
      nodes.forEach((node) => {
        const lit = near ? near.has(node) : Boolean(term) && matches(node);
        node.group.classList.toggle('is-lit', lit);
        node.text.classList.toggle('is-lit', lit);
        node.group.classList.toggle('is-focus', node === focus);
      });
      links.forEach((link) => link.element.classList.toggle('is-lit', Boolean(focus) && (link.source === focus || link.target === focus)));
      draw();
    }

    function withinDepth(start, depth) {
      const seen = new Set([start]);
      let frontier = [start];
      for (let step = 0; step < depth; step += 1) {
        frontier = frontier.flatMap((node) => node.links.map((link) => otherEnd(link, node)).filter((next) => !seen.has(next) && seen.add(next)));
      }
      return seen;
    }

    function updateMeta() {
      const total = term ? `${shownNodes.filter(matches).length} of ${shownNodes.length} match` : `${shownNodes.length} nodes · ${shownLinks.length} links`;
      meta.textContent = localDepth && selected ? `Local · ${total}` : total;
      svg.setAttribute('aria-label', `Knowledge map, ${shownNodes.length} nodes and ${shownLinks.length} links. The Table tab lists the same information.`);
    }

    function refreshVisible() {
      const local = localDepth && selected ? withinDepth(selected, localDepth) : null;
      shownNodes = nodes.filter((node) => !hiddenTypes.has(node.type) && (!local || local.has(node)));
      const shown = new Set(shownNodes);
      shownLinks = links.filter((link) => shown.has(link.source) && shown.has(link.target));
      nodes.forEach((node) => {
        const display = shown.has(node) ? '' : 'none';
        node.group.style.display = display;
        if (display) node.text.style.display = display;
      });
      links.forEach((link) => { link.element.style.display = shown.has(link.source) && shown.has(link.target) ? '' : 'none'; });
      updateMeta();
      applyEmphasis();
    }

    function setZoom(k, anchorX, anchorY) {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));
      view.x = anchorX - ((anchorX - view.x) / view.k) * next;
      view.y = anchorY - ((anchorY - view.y) / view.k) * next;
      view.k = next;
      draw();
    }

    function fitTarget() {
      if (!shownNodes.length || !size.width) return { ...view };
      const xs = shownNodes.map((node) => node.x);
      const ys = shownNodes.map((node) => node.y);
      const left = Math.min(...xs);
      const right = Math.max(...xs);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      const k = Math.min(MAX_ZOOM, Math.min(2.2, (size.width - 50) / Math.max(1, right - left), (size.height - 46) / Math.max(1, bottom - top)));
      return { k, x: size.width / 2 - ((left + right) / 2) * k, y: size.height / 2 - ((top + bottom) / 2) * k };
    }

    function flyTo(target) {
      cancelAnimationFrame(flight);
      if (reducedMotion.matches) {
        Object.assign(view, target);
        draw();
        return;
      }
      const from = { ...view };
      const start = performance.now();
      const step = (now) => {
        if (!root.isConnected) return;
        const progress = Math.min(1, (now - start) / 260);
        const eased = 1 - (1 - progress) ** 3;
        ['x', 'y', 'k'].forEach((axis) => { view[axis] = from[axis] + (target[axis] - from[axis]) * eased; });
        draw();
        if (progress < 1) flight = requestAnimationFrame(step);
      };
      flight = requestAnimationFrame(step);
    }

    function flyToNode(node) {
      viewChangedByUser = true;
      const k = Math.max(view.k, 1.3);
      const openWidth = size.width >= 480 ? size.width - 228 : size.width;
      const openHeight = size.width >= 480 ? size.height : size.height * 0.42;
      flyTo({ k, x: openWidth / 2 - node.x * k, y: openHeight / 2 - node.y * k });
    }

    function runFrame() {
      frame = 0;
      if (!root.isConnected) return;
      forceLayout.tick(shownNodes, shownLinks, alpha, settings);
      alpha *= COOLING;
      draw();
      if (alpha > MIN_ALPHA || gesture?.moved) {
        if (gesture?.moved) alpha = Math.max(alpha, 0.18);
        frame = requestAnimationFrame(runFrame);
        return;
      }
      alpha = 0;
      save();
      if (!viewChangedByUser) Object.assign(view, fitTarget());
      draw();
    }

    function reheat(amount) {
      alpha = Math.max(alpha, amount);
      if (!frame) frame = requestAnimationFrame(runFrame);
    }

    function pointerPosition(event) {
      const box = svg.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    }

    function showTooltip(node, position) {
      tooltip.replaceChildren(element('strong', '', node.label), element('span', '', `${TYPES[node.type].label} · ${node.links.length} links`));
      tooltip.hidden = false;
      const x = Math.min(size.width - tooltip.offsetWidth - 6, position.x + 12);
      const y = position.y + tooltip.offsetHeight + 20 > size.height ? position.y - tooltip.offsetHeight - 10 : position.y + 14;
      tooltip.style.transform = `translate(${Math.max(6, x)}px, ${Math.max(6, y)}px)`;
    }

    function setHover(node, position) {
      if (node) showTooltip(node, position);
      else tooltip.hidden = true;
      if (node === hovered) return;
      hovered = node;
      svg.classList.toggle('is-over-node', Boolean(node));
      applyEmphasis();
    }

    function removeNode(node) {
      node.links.forEach((link) => {
        link.element.remove();
        const other = otherEnd(link, node);
        other.links = other.links.filter((entry) => entry !== link);
        links.splice(links.indexOf(link), 1);
      });
      node.group.remove();
      node.text.remove();
      nodes.splice(nodes.indexOf(node), 1);
      nodeById.delete(node.id);
      hovered = null;
      select(null);
      save();
      renderTable();
    }

    function inspectorActions(node) {
      const actions = element('div', 'kg-inspector-actions');
      const insert = element('button', 'kg-tool', 'Insert into writing');
      insert.type = 'button';
      insert.addEventListener('click', () => insertIntoWriting(node.label));
      actions.append(insert);
      if (node.type === 'thought') {
        const remove = element('button', 'kg-tool', 'Delete');
        remove.type = 'button';
        remove.addEventListener('click', () => {
          if (window.confirm(`Delete “${node.label}”?`)) removeNode(node);
        });
        actions.append(remove);
      }
      return actions;
    }

    function localSelect() {
      const label = element('label', 'kg-inspector-field', 'Local graph');
      const select_ = element('select');
      [['0', 'Off'], ['1', '1 hop'], ['2', '2 hops'], ['3', '3 hops']].forEach(([value, text]) => {
        const option = element('option', '', text);
        option.value = value;
        select_.append(option);
      });
      select_.value = String(localDepth);
      select_.addEventListener('change', () => {
        localDepth = Number(select_.value);
        refreshVisible();
        viewChangedByUser = false;
        flyTo(fitTarget());
        reheat(0.3);
      });
      label.append(select_);
      return label;
    }

    function connectionList(node) {
      const list = element('ul', 'kg-connections');
      [...node.links]
        .sort((a, b) => otherEnd(b, node).links.length - otherEnd(a, node).links.length)
        .forEach((link) => {
          const other = otherEnd(link, node);
          const row = element('li');
          const button = element('button', 'kg-connection');
          button.type = 'button';
          button.title = other.label;
          button.append(typeSwatch(other.type), element('span', 'kg-connection-name', other.label), element('span', 'kg-connection-rel', link.rel));
          button.addEventListener('click', () => {
            select(other);
            flyToNode(other);
          });
          row.append(button);
          list.append(row);
        });
      return list;
    }

    function renderInspector(node) {
      inspector.hidden = !node;
      if (!node) {
        inspector.replaceChildren();
        return;
      }
      const head = element('div', 'kg-inspector-head');
      const kind = element('span', 'kg-inspector-kind');
      kind.append(typeSwatch(node.type), document.createTextNode(`${TYPES[node.type].label} · ${node.links.length} links`));
      const close = element('button', 'kg-inspector-close', '×');
      close.type = 'button';
      close.setAttribute('aria-label', 'Close details');
      close.addEventListener('click', () => select(null));
      head.append(kind, close);

      const title = element('h4', 'kg-inspector-title', node.label);
      title.draggable = true;
      title.title = 'Drag into your writing';
      title.addEventListener('dragstart', (event) => event.dataTransfer.setData('text/plain', node.label));

      const note = element('textarea', 'kg-inspector-note');
      note.rows = 2;
      note.placeholder = 'Add a note…';
      note.setAttribute('aria-label', `Note on ${node.label}`);
      note.value = node.note || '';
      note.addEventListener('input', () => {
        node.note = note.value;
        save();
      });

      const heading = element('div', 'kg-inspector-subhead', 'Connections');
      inspector.replaceChildren(head, title);
      if (node.detail) inspector.append(element('p', 'kg-inspector-detail', node.detail));
      inspector.append(note, localSelect(), inspectorActions(node));
      const cited = citedIn(node);
      if (cited) inspector.append(cited);
      inspector.append(heading, connectionList(node));
      inspector.scrollTop = 0;
    }

    // Paragraphs holding a sticker of this node. Stickers made from a selection
    // carry no node id, so those are matched by their text.
    function citedIn(node) {
      const data = planId ? paragraphStore.get(planId) : null;
      const cited = (data?.paragraphs || []).flatMap((paragraph, index) => (
        paragraph.evidence.some((item) => item.refId === node.id || (!item.refId && item.label === node.label)) ? [{ index, id: paragraph.id }] : []
      ));
      if (!cited.length) return null;
      const row = element('div', 'kg-cited');
      row.append(element('span', 'kg-inspector-subhead', 'Cited in'));
      const open = String(planId) === String(storage.getActivePlanId());
      cited.forEach(({ index, id }) => {
        const link = element('button', 'kg-tool', `P${index + 1}`);
        link.type = 'button';
        link.disabled = !open;
        link.title = open ? `Go to paragraph ${index + 1}` : 'Open this project to go to the paragraph';
        link.addEventListener('click', () => writingSections.focusParagraph(id));
        row.append(link);
      });
      return row;
    }

    function select(node) {
      selected = node;
      if (!node) localDepth = 0;
      renderInspector(node);
      refreshVisible();
    }

    function addThought() {
      const label = window.prompt('Add a thought to this map')?.trim();
      if (!label) return;
      const parent = selected || nodes[0];
      const node = {
        id: `user-${Date.now()}`,
        type: 'thought',
        label,
        x: (parent?.x || 0) + 24,
        y: (parent?.y || 0) + 24,
        vx: 0,
        vy: 0,
        links: [],
      };
      nodes.push(node);
      nodeById.set(node.id, node);
      buildNode(node);
      if (parent) {
        const link = { source: parent, target: node, rel: 'informs' };
        links.push(link);
        parent.links.push(link);
        node.links.push(link);
        buildLink(link);
        nodeLayer.before(linkLayer);
      }
      hiddenTypes.delete('thought');
      renderLegend();
      select(node);
      save(); // the layout may still be moving when the page closes
      reheat(0.5);
      renderTable();
    }

    function renderLegend() {
      const counts = (type) => nodes.filter((node) => node.type === type).length;
      legend.replaceChildren(...Object.keys(TYPES).map((type) => {
        const button = element('button', 'kg-legend-item');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(!hiddenTypes.has(type)));
        button.title = hiddenTypes.has(type) ? `Show ${TYPES[type].label}` : `Hide ${TYPES[type].label}`;
        button.append(typeSwatch(type), element('span', '', TYPES[type].label), element('span', 'kg-legend-count', counts(type)));
        button.addEventListener('click', () => {
          if (hiddenTypes.has(type)) hiddenTypes.delete(type);
          else hiddenTypes.add(type);
          if (selected && hiddenTypes.has(selected.type)) select(null);
          renderLegend();
          refreshVisible();
          reheat(0.25);
        });
        return button;
      }), element('span', 'kg-legend-dash', 'challenges'));
    }

    function renderTable() {
      const value = {
        label: (node) => node.label.toLowerCase(),
        type: (node) => TYPES[node.type].label,
        links: (node) => node.links.length,
      }[sort.key];
      const rows = nodes.filter((node) => !term || matches(node)).sort((a, b) => {
        const [first, second] = [value(a), value(b)];
        return (first > second ? 1 : first < second ? -1 : 0) * sort.direction;
      });
      tableBody.replaceChildren(...rows.map((node) => {
        const row = element('tr');
        const nameCell = element('td');
        const name = element('span', 'kg-table-name', node.label);
        name.tabIndex = 0;
        name.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          const { left, bottom } = name.getBoundingClientRect();
          stickers.offer({ text: node.label, source: 'Knowledge map', refId: node.id, x: left, y: bottom });
        });
        const locate = element('button', 'kg-table-locate', '↗');
        locate.type = 'button';
        locate.title = 'Show in graph';
        locate.setAttribute('aria-label', `Show ${node.label} in graph`);
        locate.addEventListener('click', () => {
          showView('graph');
          hiddenTypes.delete(node.type);
          renderLegend();
          select(node);
          flyToNode(node);
        });
        nameCell.append(name, locate);
        const typeCell = element('td', 'kg-table-type');
        typeCell.append(typeSwatch(node.type), document.createTextNode(TYPES[node.type].label));
        row.append(nameCell, typeCell, element('td', 'kg-table-links', node.links.length), element('td', 'kg-table-detail', node.detail || ''));
        return row;
      }));
      root.querySelectorAll('[data-sort]').forEach((button) => {
        const active = button.dataset.sort === sort.key;
        button.closest('th').setAttribute('aria-sort', active ? (sort.direction > 0 ? 'ascending' : 'descending') : 'none');
      });
    }

    function showView(name) {
      root.querySelectorAll('[data-view]').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.view === name)));
      query('.kg-graph-pane').hidden = name !== 'graph';
      query('.kg-table-pane').hidden = name !== 'table';
      notesHolder.hidden = name !== 'notes';
      const graphTools = name !== 'notes';
      search.hidden = !graphTools;
      root.querySelectorAll('.kg-toolbar .kg-tool').forEach((button) => { button.hidden = name !== 'graph'; });
      if (name === 'table') renderTable();
      displayPanel.hidden = true;
    }

    const commands = {
      display() {
        displayPanel.hidden = !displayPanel.hidden;
        query('[data-command="display"]').setAttribute('aria-expanded', String(!displayPanel.hidden));
      },
      add: addThought,
      'zoom-in': () => { viewChangedByUser = true; setZoom(view.k * 1.3, size.width / 2, size.height / 2); },
      'zoom-out': () => { viewChangedByUser = true; setZoom(view.k / 1.3, size.width / 2, size.height / 2); },
      fit() { viewChangedByUser = false; flyTo(fitTarget()); },
      relayout() {
        forceLayout.scatter(shownNodes);
        forceLayout.settle(shownNodes, shownLinks, settings);
        viewChangedByUser = false;
        flyTo(fitTarget());
        save();
      },
    };

    root.addEventListener('click', (event) => {
      const command = event.target.closest('[data-command]')?.dataset.command;
      if (command) commands[command]();
      const tab = event.target.closest('[data-view]');
      if (tab) showView(tab.dataset.view);
      const sortButton = event.target.closest('[data-sort]');
      if (sortButton) {
        const key = sortButton.dataset.sort;
        sort.direction = sort.key === key ? -sort.direction : key === 'links' ? -1 : 1;
        sort.key = key;
        renderTable();
      }
    });

    search.addEventListener('input', () => {
      term = search.value.trim().toLowerCase();
      updateMeta();
      applyEmphasis();
      renderTable();
    });
    search.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !term) return;
      const first = shownNodes.find(matches);
      if (!first) return;
      showView('graph');
      select(first);
      flyToNode(first);
    });

    root.querySelectorAll('[data-setting]').forEach((input) => {
      input.value = settings[input.dataset.setting];
      input.addEventListener('input', () => {
        settings[input.dataset.setting] = Number(input.value);
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        if (input.dataset.setting === 'labels') draw();
        else reheat(0.5);
      });
    });

    svg.addEventListener('wheel', (event) => {
      event.preventDefault();
      cancelAnimationFrame(flight);
      viewChangedByUser = true;
      const { x, y } = pointerPosition(event);
      setZoom(view.k * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0016)), x, y);
    }, { passive: false });

    svg.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      cancelAnimationFrame(flight);
      svg.setPointerCapture(event.pointerId);
      displayPanel.hidden = true;
      gesture = {
        node: nodeByElement.get(event.target.closest('.kg-node')) || null,
        startX: event.clientX,
        startY: event.clientY,
        viewX: view.x,
        viewY: view.y,
        moved: false,
      };
      tooltip.hidden = true;
    });

    svg.addEventListener('pointermove', (event) => {
      const position = pointerPosition(event);
      if (!gesture) {
        setHover(nodeByElement.get(event.target.closest?.('.kg-node')) || null, position);
        return;
      }
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (!gesture.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      gesture.moved = true;
      svg.classList.add('is-dragging');
      if (gesture.node) {
        gesture.node.fx = (position.x - view.x) / view.k;
        gesture.node.fy = (position.y - view.y) / view.k;
        reheat(0.22);
      } else {
        viewChangedByUser = true;
        view.x = gesture.viewX + dx;
        view.y = gesture.viewY + dy;
        draw();
      }
    });

    function endGesture(event) {
      if (!gesture) return;
      const { node, moved } = gesture;
      gesture = null;
      svg.classList.remove('is-dragging');
      if (moved && node) {
        delete node.fx;
        delete node.fy;
        viewChangedByUser = true;
        save();
        return;
      }
      if (moved || event.type !== 'pointerup') return;
      const now = performance.now();
      const isDouble = node && lastClick.node === node && now - lastClick.time < DOUBLE_CLICK_MS;
      lastClick = { node, time: now };
      clearTimeout(pendingSelect);
      if (isDouble) {
        stickers.offer({ text: node.label, source: 'Knowledge map', refId: node.id, x: event.clientX, y: event.clientY });
      } else if (node) {
        // Waits out a possible second click: the details panel could open over the node.
        pendingSelect = setTimeout(() => select(node !== selected ? node : null), DOUBLE_CLICK_MS);
      } else {
        select(null);
      }
    }
    svg.addEventListener('pointerup', endGesture);
    svg.addEventListener('pointercancel', endGesture);
    svg.addEventListener('pointerleave', () => {
      if (!gesture) setHover(null);
    });

    links.forEach(buildLink);
    nodes.forEach(buildNode);
    if (nodes.some((node) => node.x == null)) {
      forceLayout.scatter(nodes);
      forceLayout.settle(nodes, links, settings);
      nodes.forEach((node) => { node.vx = 0; node.vy = 0; });
      save();
    }
    renderLegend();
    showView('graph');

    const observer = new ResizeObserver(([entry]) => {
      if (!root.isConnected) {
        observer.disconnect();
        return;
      }
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      size = { width, height };
      if (!viewChangedByUser) Object.assign(view, fitTarget());
      draw();
    });
    observer.observe(stage);
    refreshVisible();

    // Keeps "Cited in" current while stickers come and go in the draft.
    function onParagraphsChange({ detail }) {
      if (!root.isConnected) {
        document.removeEventListener('paragraphs:change', onParagraphsChange);
        return;
      }
      if (detail.planId !== String(planId) || !selected) return;
      const current = inspector.querySelector('.kg-cited');
      const next = citedIn(selected);
      if (current && next) current.replaceWith(next);
      else if (current) current.remove();
      else if (next) inspector.querySelector('.kg-inspector-actions')?.after(next);
    }
    document.addEventListener('paragraphs:change', onParagraphsChange);
    return root;
  }

  // A laid-out, read-only copy of a project's map for the PDF export. Nodes
  // that were never placed in the panel get the panel's own settled layout.
  function snapshot(planId) {
    const graph = readGraph(planId);
    const plan = findPlan(planId);
    const nodes = graph.nodes.filter((node) => TYPES[node.type]).map((node) => ({
      ...node,
      label: node.followsTopic && plan?.topic ? plan.topic : node.label,
      vx: 0,
      vy: 0,
    }));
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const links = graph.links.flatMap(({ s, t, rel }) => (byId.has(s) && byId.has(t) ? [{ source: byId.get(s), target: byId.get(t), rel: rel || 'informs' }] : []));
    if (nodes.some((node) => node.x == null || node.y == null)) {
      forceLayout.scatter(nodes);
      forceLayout.settle(nodes, links, readSettings());
    }
    const degree = new Map();
    links.forEach(({ source, target }) => {
      degree.set(source.id, (degree.get(source.id) || 0) + 1);
      degree.set(target.id, (degree.get(target.id) || 0) + 1);
    });
    return {
      nodes: nodes.map(({ id, type, label, detail, x, y }) => ({ id, type, typeLabel: TYPES[type].label, label, detail: detail || '', x, y, links: degree.get(id) || 0 })),
      links: links.map(({ source, target, rel }) => ({ s: source.id, t: target.id, rel })),
      shapes: Object.fromEntries(Object.entries(TYPES).map(([type, { shape }]) => [type, SHAPES[shape]])),
    };
  }

  return { create, createFor, snapshot };
})();
