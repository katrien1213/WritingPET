// First-visit guided tour. Dims the page, cuts a spotlight around one area at
// a time and explains it in a bilingual (English / 中文) popover. Runs once
// on the first visit; File → Show tour replays it. A step whose target is not
// on the page (a feature flag is off, canvas mode, …) is skipped.
const onboardingTour = (() => {
  const DONE_KEY = 'writingpet_tour_done_v2'; // new key: the expanded tour shows once more to returning visitors
  const PAD = 6; // spotlight padding around the target
  const GAP = 12; // space between spotlight and popover
  const MARGIN = 12; // popover distance from the viewport edge

  // targets: selectors whose visible elements are highlighted together.
  // reveal: a sidebar section whose submenu is opened for the step.
  const STEPS = [
    {
      en: ['Welcome to WritingStudio', 'A drafting space where you write paragraph by paragraph, in any order, while the structure grows with the text. A sample project is already open, with its outline, sources and AI guidance filled in, so you can look around freely. This tour walks through every area in about two minutes.'],
      zh: ['欢迎使用 WritingStudio', '这是一个起草阶段的写作空间：可以逐段写作、不必按顺序，结构会随着正文一起成形。现在已经打开了一个示例项目，大纲、素材和 AI 引导都已准备好，可以随意探索。接下来约两分钟，依次介绍每个区域。'],
    },
    {
      targets: ['#langToggleBtn'],
      placement: 'bottom',
      en: ['English / 中文', 'Switch the whole interface between English and Simplified Chinese at any time. Your own text is never changed.'],
      zh: ['中 / EN 语言切换', '随时在中文和英文界面之间切换。你自己写的内容不会被改动。'],
    },
    {
      targets: ['#profileBtn'],
      placement: 'right',
      en: ['Your profile', 'Click the round avatar to see your week: writing time per day, words written, the progress of every project, and a weekly word goal you can set.'],
      zh: ['个人主页', '点击圆形头像查看本周概况：每天的写作时间、本周累计字数、每个项目的进度，以及可以自己设定的本周字数目标。'],
    },
    {
      targets: ['.editor-toolbar'],
      placement: 'bottom',
      en: ['Top bar', 'Click the topic to rename your piece. The buttons expand the writing area (hiding the sidebar) and switch between light and dark themes.'],
      zh: ['顶部栏', '点击主题可以修改标题。按钮可以展开写作区（隐藏侧栏），以及切换浅色 / 深色主题。'],
    },
    {
      targets: ['.progress-summary'],
      placement: 'bottom',
      en: ['Paragraph progress', 'One segment per paragraph. Its width is the paragraph’s share of the words, its colour is its status: empty → idea → rough → drafted → revised. Hover to see the intent. Click a segment, for example the first, and the writing area shows only that paragraph. Chinese is counted character by character.'],
      zh: ['段落进度条', '每一格代表一段。宽度是该段应占的字数比例，颜色表示状态：空 → 想法 → 草稿 → 成稿 → 已修改。悬停查看段落意图；点击某一格（比如第一格），写作区就只显示这一段。中文按字计数。'],
    },
    {
      targets: ['#progressValue', '.plan-list li'], // .plan-list itself is display: contents
      placement: 'bottom',
      en: ['Plan', 'Deadline, target words and number of paragraphs: click any value to change it.'],
      zh: ['写作计划', '截止日期、目标字数和段落数，点击数值即可修改。'],
    },
    {
      targets: ['#overviewBtn'],
      placement: 'bottom',
      en: ['Overview', 'Shows every paragraph stacked on one scrolling page, so you can read and write the whole piece at once. Click a progress segment to go back to a single paragraph.'],
      zh: ['Overview 总览', '把所有段落纵向排在一页中滚动显示，可以通篇阅读和写作。点击进度条中的某一格，又会回到只看一段。'],
    },
    {
      targets: ['#writingSurface', '.canvas-surface'],
      placement: 'left',
      en: ['Writing area', 'Write here. Each section is one paragraph, titled “P1 · intent”; the intent says what the paragraph should do. Start with whichever paragraph you feel ready for. Drop stickers from Sources & Ideas into a paragraph as evidence. Your text is saved automatically.'],
      zh: ['写作区', '在这里写作。每个分区是一段，标题为“P1 · 意图”，意图说明这一段要做什么。可以从任何一段开始写。把素材板里的贴纸拖进段落，就成为这一段的论据。内容会自动保存。'],
    },
    {
      targets: ['#homeBtn', '[data-tool-page="structure"]'],
      reveal: 'home',
      placement: 'right',
      en: ['Home → Structure', 'The structure of your piece: edit the thesis and each paragraph’s intent, weight and status, drag cards to reorder, and switch between the List and Tree views. Click a card to jump to its paragraph. Panels can float, dock in the sidebar or be maximised.'],
      zh: ['Home → 结构面板', '查看和调整文章结构：编辑论点，以及每段的意图、权重和状态；拖动卡片调整顺序；可在列表和树状视图之间切换。点击卡片跳到对应段落。面板可以浮动、停靠在侧栏或最大化。'],
    },
    {
      targets: ['#homeBtn', '[data-tool-page="cowriter"]'],
      reveal: 'home',
      placement: 'right',
      en: ['Home → Cowork space', 'Write alongside friends. Create a team, invite friends by name or email, see how far each of you is towards the target, and share your progress with a note so you can follow each other’s work.'],
      zh: ['Home → 协作空间', '和朋友一起写作。创建小组，用名字或邮箱邀请好友，查看每个人完成目标的百分比，还可以附上留言分享自己的进度，彼此了解写作情况。'],
    },
    {
      targets: ['#inspirationBtn', '[data-tool-page="sources"]'],
      reveal: 'inspiration',
      placement: 'right',
      en: ['Inspiration board → Sources & Ideas', 'Collect material in three tabs: Graph (a map of questions, theories, studies and ideas), Table and Notes. Import text or images. Select text or double-click a node to make a sticker, then drag it into a paragraph as evidence; “Cited in” shows where a source is used.'],
      zh: ['Inspiration board → 素材板', '用三个标签页收集素材：Graph 图谱（问题、理论、文献和想法之间的关系）、Table 表格和 Notes 笔记，可导入文本或图片。选中文字或双击节点生成贴纸，再拖进段落作为论据；“Cited in”显示该素材用在了哪几段。'],
    },
    {
      targets: ['#aiTutoringBtn', '[data-tool-page="coach"]'],
      reveal: 'aiTutoring',
      placement: 'right',
      en: ['AI tutoring → Coach', 'The coach follows the paragraph your cursor is in. Its hints match the paragraph’s support level, from a tip, guiding questions and sentence starters (L3) down to none (L0). Stuck? Click More hints, or ask a question: the coach answers with questions, not with text to copy.'],
      zh: ['AI tutoring → 段落教练', '教练会跟随光标所在的段落。提示的多少取决于该段的支持级别：L3 有建议、引导问题和句子开头，L0 不再提示。卡住时可以点击“更多提示”，或者直接提问：教练会用问题引导你思考，而不是替你写。'],
    },
    {
      targets: ['#aiTutoringBtn', '[data-tool-page="lead"]'],
      reveal: 'aiTutoring',
      placement: 'right',
      en: ['AI tutoring → Lead', 'Not sure where to begin? AI brief drafts an outline: thesis, questions, and what each paragraph covers with its sources. AI todo drafts four steps (read the literature, settle the core argument, write the first draft, revise) paced to your deadline. Tick them off as you go.'],
      zh: ['AI tutoring → 写作引导', '不知道从哪里开始？AI brief 生成大纲：论点、研究问题，以及每段要写什么、用哪些文献；AI todo 生成四个步骤（阅读文献、确定核心论点、完成初稿、修改润色），并按截止日期安排进度，完成后可以打勾。'],
    },
    {
      targets: ['#fileBtn', '#fileSubnav'],
      reveal: 'file',
      placement: 'right',
      en: ['File', 'Switch between Writing mode and Canvas mode, where paragraphs become cards you can arrange and link. Export as PDF, with an optional appendix. Show tour replays this guide.'],
      zh: ['File 文件', '在写作模式和画布模式之间切换：画布模式下段落变成卡片，可以自由摆放和连线。可以导出 PDF，并选择附录内容。“新手引导”可以重新查看本教程。'],
    },
    {
      targets: ['.pet-toggle-row'],
      placement: 'right',
      en: ['Writing pet', 'Turn on a small pet that keeps you company. Every 10% of a project’s target unlocks something new: outfits, gifts, poses, growth stages and a second pet. Click the pet to dress it up; drag it past the window edge to put it on your desktop (Chrome / Edge).'],
      zh: ['写作宠物', '打开开关，会有一只小宠物陪你写作。每完成项目目标的 10%，就解锁一样新东西：装饰、礼物、动作、成长阶段，还有第二只宠物。点击宠物给它换装；把它拖出浏览器窗口边缘，可以放到桌面上（Chrome / Edge）。'],
    },
    {
      targets: ['#startWritingBtn'],
      placement: 'right',
      en: ['Start new project', 'Begin your own piece. A topic and a number of paragraphs are all you need; the deadline and word target are optional.'],
      zh: ['新建项目', '开始你自己的文章。只需要填主题和段落数，截止日期和目标字数可以不填。'],
    },
    {
      targets: ['.archive-box'],
      placement: 'right',
      en: ['Archive', 'All your projects live here: open, duplicate, rename or delete them. Everything is stored in this browser only and never uploaded.'],
      zh: ['项目存档', '所有项目都保存在这里，可以打开、复制、重命名或删除。数据只保存在当前浏览器中，不会上传。'],
    },
    {
      en: ['You’re all set', 'Happy writing! You can replay this tour any time from File → Show tour.'],
      zh: ['准备就绪', '祝写作顺利！之后可以随时从 File → 新手引导 重新查看本教程。'],
    },
  ];

  let root = null;
  let spotlight = null;
  let popover = null;
  let index = -1;
  let undoReveal = null;
  let navWasHidden = null;
  let returnFocus = null;

  function isVisible(element) {
    return Boolean(element && !element.closest('[hidden]') && element.getClientRects().length);
  }

  function targetsOf(step) {
    return (step.targets || []).flatMap((selector) => [...document.querySelectorAll(selector)]).filter(isVisible);
  }

  // Opens a sidebar submenu for one step and returns how to put it back.
  function reveal(section) {
    const submenu = document.getElementById(`${section}Subnav`);
    const button = document.getElementById(`${section}Btn`);
    if (!submenu || !button || !submenu.hidden) return null;
    submenu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    return () => {
      submenu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    };
  }

  function unionRect(elements) {
    const rects = elements.map((element) => element.getBoundingClientRect());
    const left = Math.min(...rects.map((rect) => rect.left)) - PAD;
    const top = Math.min(...rects.map((rect) => rect.top)) - PAD;
    const right = Math.max(...rects.map((rect) => rect.right)) + PAD;
    const bottom = Math.max(...rects.map((rect) => rect.bottom)) + PAD;
    // Clip to the viewport so a tall area (the writing surface) stays on screen.
    const clipped = {
      left: Math.max(left, 4),
      top: Math.max(top, 4),
      right: Math.min(right, window.innerWidth - 4),
      bottom: Math.min(bottom, window.innerHeight - 4),
    };
    return { ...clipped, width: clipped.right - clipped.left, height: clipped.bottom - clipped.top };
  }

  // Tries the preferred side first, then the others; clamps to the viewport.
  function placePopover(rect, preferred) {
    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spots = {
      right: { left: rect.right + GAP, top: rect.top, fits: rect.right + GAP + width <= vw - MARGIN },
      left: { left: rect.left - GAP - width, top: rect.top, fits: rect.left - GAP - width >= MARGIN },
      bottom: { left: rect.left, top: rect.bottom + GAP, fits: rect.bottom + GAP + height <= vh - MARGIN },
      top: { left: rect.left, top: rect.top - GAP - height, fits: rect.top - GAP - height >= MARGIN },
    };
    const order = [preferred, 'right', 'bottom', 'left', 'top'].filter(Boolean);
    const side = order.find((name) => spots[name].fits);
    let { left, top } = side ? spots[side] : { left: (vw - width) / 2, top: vh - height - MARGIN };
    left = Math.min(Math.max(left, MARGIN), vw - width - MARGIN);
    top = Math.min(Math.max(top, MARGIN), vh - height - MARGIN);
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
    popover.dataset.side = side || 'over';
  }

  function layout() {
    if (index < 0) return;
    const step = STEPS[index];
    const elements = targetsOf(step);
    if (!elements.length) {
      root.classList.add('is-centered');
      spotlight.removeAttribute('style');
      popover.style.left = `${(window.innerWidth - popover.offsetWidth) / 2}px`;
      popover.style.top = `${(window.innerHeight - popover.offsetHeight) / 2}px`;
      return;
    }
    root.classList.remove('is-centered');
    const rect = unionRect(elements);
    Object.assign(spotlight.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    placePopover(rect, step.placement);
  }

  function render(step) {
    const total = STEPS.length;
    const [enTitle, enBody] = step.en;
    const [zhTitle, zhBody] = step.zh;
    popover.innerHTML = `
      <div class="tour-meta"><span class="tour-count">${index + 1} / ${total}</span><button type="button" class="tour-skip" data-tour="skip">Skip · 跳过</button></div>
      <h2 id="tourTitle" class="tour-title">${enTitle}<span lang="zh">${zhTitle}</span></h2>
      <p class="tour-body">${enBody}</p>
      <p class="tour-body" lang="zh">${zhBody}</p>
      <div class="tour-dots" aria-hidden="true">${STEPS.map((_, i) => `<i class="${i === index ? 'is-current' : ''}"></i>`).join('')}</div>
      <div class="tour-actions">
        ${index > 0 ? '<button type="button" class="secondary-btn" data-tour="back">Back · 上一步</button>' : '<span></span>'}
        <button type="button" class="primary-btn" data-tour="next">${index === total - 1 ? 'Done · 完成' : index === 0 ? 'Start · 开始' : 'Next · 下一步'}</button>
      </div>`;
  }

  // Shows the step at `next`, moving in `direction` past any step whose
  // target is not on the page.
  function go(next, direction = 1) {
    undoReveal?.();
    undoReveal = null;
    while (next >= 0 && next < STEPS.length) {
      const step = STEPS[next];
      if (!step.targets) break;
      const undo = step.reveal ? reveal(step.reveal) : null;
      if (targetsOf(step).length) {
        undoReveal = undo;
        break;
      }
      undo?.();
      next += direction;
    }
    if (next < 0) next = 0;
    if (next >= STEPS.length) return end();
    index = next;
    const step = STEPS[index];
    render(step);
    targetsOf(step)[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    layout();
    popover.querySelector('[data-tour="next"]').focus();
  }

  function onKey(event) {
    if (!root) return;
    const actions = { Escape: end, ArrowRight: () => go(index + 1, 1), ArrowLeft: () => go(index - 1, -1) };
    if (!actions[event.key]) return;
    event.preventDefault();
    event.stopPropagation(); // keep Esc from reaching the editor and panels
    actions[event.key]();
  }

  function onClick(event) {
    const action = event.target.closest('[data-tour]')?.dataset.tour;
    if (action === 'next') go(index + 1, 1);
    else if (action === 'back') go(index - 1, -1);
    else if (action === 'skip') end();
  }

  function markDone() {
    try {
      localStorage.setItem(DONE_KEY, '1');
    } catch (error) {
      // Storage blocked: the tour simply shows again next time.
    }
  }

  function start() {
    if (root) return;
    // The sidebar must be on screen: leave focus mode, show the navigation.
    const shell = document.querySelector('.app-shell');
    if (shell.classList.contains('focus-mode')) document.getElementById('toggleEditorViewBtn').click();
    const navigation = document.getElementById('mainNavigation');
    navWasHidden = navigation.hidden;
    navigation.hidden = false;
    returnFocus = document.activeElement;

    root = document.createElement('div');
    root.className = 'tour-layer';
    root.innerHTML = '<div class="tour-spotlight"></div><section class="tour-popover" role="dialog" aria-modal="true" aria-labelledby="tourTitle"></section>';
    spotlight = root.querySelector('.tour-spotlight');
    popover = root.querySelector('.tour-popover');
    root.addEventListener('click', onClick);
    document.body.append(root);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', layout);
    document.addEventListener('scroll', layout, true);
    go(0, 1);
  }

  function end() {
    if (!root) return;
    undoReveal?.();
    undoReveal = null;
    if (navWasHidden) document.getElementById('mainNavigation').hidden = true;
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', layout);
    document.removeEventListener('scroll', layout, true);
    root.remove();
    root = null;
    index = -1;
    markDone();
    returnFocus?.focus?.();
  }

  function hasRun() {
    try {
      return Boolean(localStorage.getItem(DONE_KEY));
    } catch (error) {
      return false;
    }
  }

  document.getElementById('showTourBtn')?.addEventListener('click', start);
  // Let the first layout (and the demo project) settle before measuring.
  if (!hasRun()) window.addEventListener('load', () => setTimeout(start, 300), { once: true });

  return { start, end };
})();
