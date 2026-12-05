// English / 简体中文 interface switch. Loaded in <head> (like theme.js) so the
// saved language is known before the first paint.
//
// The app's modules render their UI text in English. Rather than threading a
// t() call through every module, this file translates at the DOM level: it
// walks text nodes and the placeholder / title / aria-label attributes, and a
// MutationObserver catches everything rendered later. The English original of
// each node is remembered, so switching back restores it exactly.
//
// Only exact UI strings (and a few number patterns) are translated, so the
// writer's own text — topic, thesis, intents, paragraphs, notes — is left as is.
// Editable regions, SVG graph labels and the tour's Chinese lines are skipped.
(() => {
  const STORAGE_KEY = 'writingpet_lang';
  const root = document.documentElement;
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const SKIP = 'script, style, textarea, input, svg, [contenteditable]:not([contenteditable="false"]), [data-i18n-skip], [lang="zh"]';

  let lang = localStorage.getItem(STORAGE_KEY) === 'zh' ? 'zh' : 'en';
  root.lang = lang === 'zh' ? 'zh-CN' : 'en';

  const DICT = {
    // Toolbar, progress, plan
    'Expand writing area': '展开写作区',
    'Show sidebar': '显示侧栏',
    'Switch to day mode': '切换到浅色模式',
    'Switch to dark mode': '切换到深色模式',
    'Click to edit': '点击编辑',
    'Progress': '进度',
    'Paragraph progress: one segment per paragraph': '段落进度：每格代表一段',
    'Set': '设置',
    'Start': '开始',
    'Pause': '暂停',
    'Reset': '重置',
    'Focus timer': '专注计时',
    'Countdown remaining': '剩余时间',
    'Deadline': '截止日期',
    'Target': '目标',
    'Paragraphs': '段落',
    'Overview': '总览',
    'Split writing by days until deadline': '按距截止日期的天数拆分写作',
    'Show every paragraph on one scrolling page': '在一页中滚动显示全部段落',
    'Back to the paragraph grid': '返回段落网格',
    'Restore all sections': '恢复全部分区',
    'Writing area': '写作区',
    'Begin with the first line...': '从第一句开始写……',
    'Resize sidebar': '调整侧栏宽度',
    'Drag to resize sidebar': '拖动调整侧栏宽度',
    'Writing': '写作',
    'Edit': '编辑',

    // Sidebar
    'Your writing profile': '我的写作主页',
    'Main navigation': '主导航',
    'Show navigation': '显示导航',
    'Hide navigation': '隐藏导航',
    'Home': '主页',
    'Structure': '结构',
    'Cowork space': '协作空间',
    'Milestones': '里程碑',
    'Managing panel': '管理面板',
    'Inspiration board': '灵感板',
    'Sources & Ideas': '素材板',
    'Literature research': '文献研究',
    'Knowledge map': '知识图谱',
    'AI tutoring': 'AI 辅导',
    'Coach': '段落教练',
    'Lead': '写作引导',
    'Article outline': '文章大纲',
    'Task planning': '任务规划',
    'Guided writing': '引导写作',
    'File': '文件',
    'Writing mode': '写作模式',
    'Canvas mode': '画布模式',
    'Export as PDF…': '导出为 PDF…',
    'Export as PDF': '导出为 PDF',
    'Show tour · 新手引导': '新手引导 · Show tour',
    'Start new project': '新建项目',
    'Docked panels': '停靠的面板',
    'Archive': '项目存档',
    'View': '查看',
    'Hide': '隐藏',
    'Show': '显示',
    'No saved writing': '还没有保存的写作',
    'Saved': '已保存',
    'Duplicate': '复制',
    'Rename': '重命名',
    'Delete': '删除',
    'Rename writing': '重命名写作',
    'Untitled writing': '未命名写作',

    // AI Tutoring chat
    'AI Tutoring': 'AI 辅导',
    'WRITING COMPANION': '写作伙伴',
    'Share a question or a paragraph you’re working through.': '分享一个问题，或你正在写的一段。',
    'Message AI Tutoring': '给 AI 辅导发消息',
    'Ask about your writing...': '问问关于写作的问题……',
    'Send message': '发送',
    'Tutoring responses are a local prototype.': '辅导回复为本地原型。',
    'You': '你',
    'Tutor': '导师',
    'What is the main point you want this passage to make? Try stating it in one sentence, then choose one detail or source that supports it.': '这一段想表达的核心观点是什么？试着用一句话说出来，再选一个能支持它的细节或来源。',

    // Setup / countdown / export modals
    'Start a new piece': '开始新的写作',
    'Close': '关闭',
    'Writing topic': '写作主题',
    'A quiet city morning': '一个安静的城市清晨',
    'First idea': '最初的想法',
    'optional': '可选',
    'A question, a snag, or a source you keep returning to': '一个问题、一个卡点，或一个你反复想到的来源',
    'More settings': '更多设置',
    'Target words': '目标字数',
    'Create writing space': '创建写作空间',
    'Set countdown': '设置倒计时',
    'Minutes': '分钟',
    'Set time': '设置时间',
    'Main document': '正文',
    'Text from the writing panel': '写作区中的正文',
    'Appendix': '附录',
    '· compressed to 1–2 pages': '· 压缩到 1–2 页',
    'Select all': '全选',
    'Clear all': '全不选',
    'Stickers': '贴纸',
    'Numbered in the text, listed with their source': '在正文中编号，并列出来源',
    'Graph': '图谱',
    'Knowledge map figure': '知识图谱图',
    'Table': '表格',
    'Knowledge map entries': '知识图谱条目',
    'Notes': '笔记',
    'Sources & Ideas notes and images': '素材板的笔记和图片',
    'Tree': '树',
    'Thesis, paragraph intents and points': '论点、段落意图和要点',
    'Your browser’s print dialog opens: choose': '将打开浏览器的打印对话框：选择',
    'Save as PDF': '存储为 PDF',
    'Cancel': '取消',
    'Export PDF': '导出 PDF',
    'No project open: the plain writing area is exported.': '没有打开项目：将导出普通写作区。',
    'No stickers in the text.': '正文中没有贴纸。',
    'The map is empty.': '图谱为空。',
    'No entries.': '没有条目。',
    'Entry': '条目',
    'Type': '类型',
    'Links': '连接',
    'No notes.': '没有笔记。',
    'Thesis': '论点',
    'Outline tree': '大纲树',

    // Floating panels
    'No project open': '没有打开的项目',
    'Restore size': '恢复大小',
    'Expand to full screen': '全屏展开',
    'Dock to sidebar': '停靠到侧栏',
    'Close panel': '关闭面板',
    'Float panel': '浮动面板',
    'Project': '项目',
    'Resize panel height': '调整面板高度',
    'Drag to resize': '拖动调整大小',

    // Structure panel
    'Empty': '空',
    'Idea': '想法',
    'Rough': '草稿',
    'Drafted': '成稿',
    'Revised': '已修改',
    'Opening': '开头',
    'Closing': '结尾',
    'Point': '论点段',
    'Paragraph': '段落',
    'Delete paragraph': '删除段落',
    'Thesis: what is this piece arguing?': '论点：这篇文章要论证什么？',
    'Structure views': '结构视图',
    'List': '列表',
    'Start a project to see its structure.': '新建一个项目来查看结构。',
    'Reset weights': '重置权重',
    'Back to a shorter opening and closing': '恢复较短的开头和结尾',
    'Back to a shorter introduction and conclusion': '恢复较短的引言和结论',
    '＋ Paragraph': '＋ 段落',
    'Paragraph plan': '段落计划',
    'Click to edit · Enter adds a sibling · Tab adds a child': '点击编辑 · Enter 添加同级 · Tab 添加子级',
    'THESIS': '论点',
    'OUTLINE': '大纲',
    'QUESTIONS': '问题',

    // Article outline
    'What is this piece arguing?': '这篇文章要论证什么？',
    'Opening: why does this question matter?': '开头：这个问题为什么重要？',
    'Closing: what should the reader now think?': '结尾：读者现在应该怎么想？',
    'Point: what claim, backed by which source?': '论点段：什么主张，由哪个来源支持？',
    'Zoom out': '缩小',
    'Zoom in': '放大',
    'Delete this branch and everything under it?': '删除这个分支及其下的所有内容？',
    'Outline point': '大纲要点',
    'Add a point below': '在下方添加要点',

    // Sources & Ideas / knowledge map / notes
    'Source notes': '素材笔记',
    'Collect facts, sources, quotes and ideas. Paste images or import files...': '收集事实、来源、引文和想法。可粘贴图片或导入文件……',
    'Background research notes': '背景研究笔记',
    'Collect facts, sources, and context...': '收集事实、来源和背景……',
    'Research notes': '研究笔记',
    'Notes and references': '笔记与参考',
    'References and notes': '参考与笔记',
    'Inspiration notes': '灵感笔记',
    'Type or paste a thought, passage, or visual reference...': '输入或粘贴一个想法、一段文字或视觉参考……',
    'Image references': '图片参考',
    'Storage is full. Remove an image to save changes.': '存储空间已满。删除一张图片后才能保存更改。',
    'Browser storage is full, so this could not be saved.': '浏览器存储空间已满，无法保存。',
    'Import': '导入',
    'Question': '问题',
    'Theory': '理论',
    'Study': '研究',
    'Feature': '特征',
    'Concept': '概念',
    'Measure': '测量',
    'Thought': '想法',
    'Your research question': '你的研究问题',
    'Knowledge map views': '知识图谱视图',
    'Search…': '搜索…',
    'Search the knowledge map': '搜索知识图谱',
    'Fit graph to view': '适应视图',
    'Fit to view': '适应视图',
    'Fit': '适应',
    'Filter by type': '按类型筛选',
    'Insert into writing': '插入到正文',
    'Local graph': '局部图谱',
    'Off': '关',
    '1 hop': '1 层',
    '2 hops': '2 层',
    '3 hops': '3 层',
    'Close details': '关闭详情',
    'Drag into your writing': '拖入正文',
    'Add a note…': '添加备注…',
    'Connections': '连接',
    'Cited in': '引用于',
    'Open this project to go to the paragraph': '打开该项目以跳转到段落',
    'Add a thought to this map': '向图谱添加一个想法',
    'Show in graph': '在图谱中显示',
    'Detail': '详情',
    'Display': '显示',
    'Label density': '标签密度',
    'Link distance': '连线距离',
    'Repel': '排斥力',
    'Re-run layout': '重新布局',
    'Name': '名称',
    'Add': '添加',
    '＋ Thought': '＋ 想法',
    'Map of thoughts': '想法图谱',
    'Drag a thought into writing': '把想法拖入正文',
    'Make a sticker': '生成贴纸',
    'Sticker colour': '贴纸颜色',
    'Insert': '插入',
    'Remove sticker': '移除贴纸',
    'Yellow': '黄色',
    'Orange': '橙色',
    'Pink': '粉色',
    'Purple': '紫色',
    'Blue': '蓝色',
    'Green': '绿色',

    // Coach
    'Full support': '完整支持',
    'Questions only': '仅提问',
    'Gaps only': '仅提示缺口',
    'No hints': '无提示',
    'Why does this question matter to your reader?': '这个问题为什么对读者重要？',
    'What will the reader know by the end of the piece?': '读完后读者会知道什么？',
    'Which situation or example makes the problem concrete?': '哪个情境或例子能让问题更具体？',
    'What is the one claim this paragraph makes?': '这一段提出的唯一主张是什么？',
    'Which source or example backs it up?': '哪个来源或例子能支持它？',
    'How does it move the thesis forward?': '它如何推进论点？',
    'What is the strongest objection, and how would you answer it?': '最有力的反对意见是什么？你会如何回应？',
    'What should the reader now think or do?': '读者现在应该怎么想或怎么做？',
    'How do your points add up to the thesis?': '你的各个论点如何汇聚成总论点？',
    'What question is still open?': '还有什么问题悬而未决？',
    'Many people assume that …, but …': '很多人认为……，但是……',
    'This piece asks whether …': '本文探讨的是……',
    'One reason is that …': '原因之一是……',
    'For example, …': '例如，……',
    'This matters because …': '这很重要，因为……',
    'Taken together, these points show that …': '综合来看，这些观点说明……',
    'What remains open is …': '尚待解决的是……',
    'No intent yet: say in one line what this paragraph should do.': '还没有意图：用一句话说明这一段要做什么。',
    'No evidence yet: drag a source or a map node in as a sticker.': '还没有论据：把一个来源或图谱节点拖进来作为贴纸。',
    'No text yet.': '还没有正文。',
    '(No text yet.)': '（还没有正文。）',
    'You have an intent. Draft freely under it; tidy the wording later.': '你已经有了意图。围绕它自由起草，措辞以后再改。',
    'Write the intent first: one line on what this paragraph must do. Then write the text.': '先写意图：用一句话说明这一段必须做什么，再写正文。',
    'Follow this thread:': '顺着这条思路：',
    'Then write one sentence about what this paragraph should do.': '然后写一句话，说明这一段要做什么。',
    'Find one source or example that makes it concrete.': '找一个来源或例子让它更具体。',
    'Guiding questions': '引导问题',
    'Sentence starters · click to add': '句子开头 · 点击添加',
    'Nothing missing. Keep writing.': '没有缺漏，继续写吧。',
    'Ask': '提问',
    'No intent yet': '还没有意图',
    'Support': '支持',
    'Support level for this paragraph': '这一段的支持级别',
    'More hints': '更多提示',
    'Already showing every hint': '已显示全部提示',
    'Start a project to get coaching.': '新建一个项目来获得辅导。',

    // Lead
    'AI brief': 'AI 大纲',
    'AI todo': 'AI 待办',
    'Generate': '生成',
    'Regenerate': '重新生成',
    'Drafting your outline…': '正在起草大纲…',
    'Planning your tasks…': '正在规划任务…',
    'Prototype: drafted from templates, not a live AI.': '原型：基于模板生成，并非实时 AI。',
    'Citations come from the demo knowledge map and were written from memory: check them before use.': '引用来自示例知识图谱，凭记忆写成：使用前请核对。',
    'What would a sceptical reader need to see to be convinced?': '持怀疑态度的读者需要看到什么才会被说服？',
    'Set up the question.': '提出问题。',
    'Bring the argument together.': '总结论证。',
    'Make one claim and support it.': '提出一个主张并加以支持。',
    'Why this question matters to the reader': '这个问题为什么对读者重要',
    'What the reader will know by the end': '读完后读者会知道什么',
    'The one claim this paragraph makes': '这一段提出的唯一主张',
    'The source or example that backs it up': '支持它的来源或例子',
    'How it moves the thesis forward': '它如何推进论点',
    'How the points add up to the thesis': '各论点如何汇聚成总论点',
    'What question is still open': '还有什么问题悬而未决',
    'Built from your topic and paragraph intents. Add sources in Sources & Ideas to make it more specific.': '根据你的主题和段落意图生成。在素材板中添加来源可以让它更具体。',
    '12 key sources': '12 篇关键文献',
    '5–8 key sources': '5–8 篇关键文献',
    'Settle the core argument': '确定核心观点',
    'Complete the first draft': '完成初稿',
    'Revise & polish': '修改完善',
    'Remove task': '删除任务',
    '+ Add a task': '+ 添加任务',
    'Add a task': '添加任务',
    'Open or start a project to get a brief and a todo list.': '打开或新建一个项目来获取大纲和待办清单。',
    'Drafts an outline: thesis, questions and what each paragraph covers.': '起草大纲：论点、研究问题以及每段要写的内容。',
    'Drafts four steps — literature, core argument, first draft, revision — paced to your deadline.': '起草四个步骤——文献、核心观点、初稿、修改——按截止日期安排进度。',
    'Regenerating replaces your checklist, including ticked tasks. Continue?': '重新生成会替换你的清单，包括已勾选的任务。继续吗？',

    // Cowork space
    'No group yet': '还没有小组',
    'Create': '创建',
    'Create team': '创建小组',
    'Write alongside friends and keep each other moving.': '和朋友一起写作，互相督促前进。',
    '＋ New team': '＋ 新建小组',
    'Invite': '邀请',
    '· Invited': '· 已邀请',
    'Remove': '移除',
    'Team progress': '小组进度',
    'Share': '分享',
    'Share progress': '分享进度',
    'Group': '小组',
    'Project this panel belongs to': '该面板所属的项目',
    'Ask the coach': '问问教练',
    'Where are you stuck in this paragraph?': '这一段卡在哪里了？',
    'challenges': '质疑',

    // Canvas
    'Canvas note': '画布便签',
    'Progression': '递进',
    'Contrast': '对比',
    'Cause': '因果',
    'Example': '举例',
    'Echo': '呼应',
    'Related': '相关',
    'Paragraph canvas': '段落画布',
    'Canvas view': '画布视图',
    'Fit all cards on screen': '让所有卡片适应屏幕',
    'Link': '连线',
    'Link type': '连线类型',
    'Transition note: how does one lead to the other?': '过渡说明：前者如何引出后者？',
    'Transition note': '过渡说明',
    'Drag to another card to link them': '拖到另一张卡片上以连线',
    'Evidence': '论据',
    'Drag to a card outside to link this evidence': '拖到外部卡片上以连接这条论据',
    'Takes up an earlier paragraph: link one in': '承接前面的段落：连入一段',
    'Leads on to a later paragraph: link one out': '引出后面的段落：连出一段',
    'a link to another card': '与其他卡片的连线',
    'Write this paragraph…': '写这一段…',
    'Drag to move, or into a paragraph to adopt it': '拖动移动，或拖入段落以采用',
    'Note colour': '便签颜色',
    'Delete note': '删除便签',
    'Type a note…': '输入便签…',
    'Note text': '便签内容',
    'Remove candidate': '移除候选',
    'The canvas follows your paragraphs. Leave the day split to use it.': '画布跟随你的段落。退出按天拆分后才能使用。',
    'Open or start a project to use the canvas.': '打开或新建一个项目来使用画布。',
    'Empty note': '空便签',
    'Dragged text': '拖入的文字',
    'Drag out to make it a candidate again': '拖出以重新变为候选',
    'Drag into a paragraph to adopt it': '拖入段落以采用',

    // Profile panel
    'Mon': '周一', 'Tue': '周二', 'Wed': '周三', 'Thu': '周四', 'Fri': '周五', 'Sat': '周六', 'Sun': '周日',
    'Today': '今天',
    'Time is counted while you type in the editor or on the canvas.': '在编辑器或画布中打字时计时。',
    'Done': '完成',
    'No deadline': '无截止日期',
    'Due today': '今天截止',
    'Writing tasks': '写作任务',
    'No projects yet. Start one with “Start new project”.': '还没有项目。点击“新建项目”开始。',
    'Open this project': '打开该项目',
    'Weekly word goal': '每周字数目标',
    'Weekly goal progress': '每周目标进度',
    'Weekly goal': '每周目标',
    'Words this week': '本周字数',
    'Writing time': '写作时间',
    'Your name': '你的名字',
    'My writing': '我的写作',

    // Tool pages / tutoring pages / workbench (legacy)
    'THIS MONTH': '本月',
    'Time spent writing with the editor focused.': '编辑器处于焦点时的写作时间。',
    'New task': '新任务',
    'Add a task...': '添加任务……',
    'No tasks yet.': '还没有任务。',
    'Tasks': '任务',
    'Collect sources': '收集文献',
    'Outline': '大纲',
    'Draft': '草稿',
    'Revise the argument': '修改论证',
    'Final read': '最终通读',
    'Suggest from my plan': '根据计划建议',
    'What is the one thing you want the reader to take away?': '你最希望读者记住的一点是什么？',
    'Who is reading this, and what do they already believe?': '谁在读这篇文章？他们已经相信什么？',
    'Which source or example best supports your point?': '哪个来源或例子最能支持你的观点？',
    'Now write the next sentence you are sure of.': '现在写下你确定的下一句话。',
    'Next guiding sentence': '下一个引导句',
    'Your writing': '你的写作',
    'Continue in your own words...': '用你自己的话继续写……',
    'A question worth following': '一个值得追问的问题',
    'A detail from a source': '来源中的一个细节',
    'An unexpected connection': '一个意外的联系',
    'Knowledge mind map': '知识思维导图',
    'Add a thought to your inspiration map': '向灵感图谱添加一个想法',
    'Set a goal to sketch your paragraphs.': '设定目标来勾勒你的段落。',
    'No paragraphs yet': '还没有段落',
    'WORKBENCH · 01': '工作台 · 01',
    'Structure & inspiration': '结构与灵感',
    'PROJECT OVERVIEW': '项目概览',
    'No active project': '没有活动项目',

    // Tour buttons (already bilingual; shown Chinese-first in zh mode)
    'Next · 下一步': '下一步 · Next',
    'Back · 上一步': '上一步 · Back',
    'Skip · 跳过': '跳过 · Skip',
    'Start · 开始': '开始 · Start',
    'Done · 完成': '完成 · Done',

    // Desktop pet (js/pet.js)
    'Pet': '桌宠',
    'Show desktop pet': '显示桌宠',
    'Your writing pet': '你的写作宠物',
    'Decoration': '装饰',
    'Gift': '礼物',
    'Form': '形象',
    'Evolve': '进化',
    'Action': '动作',
    'Rabbit': '兔子',
    'Cat': '小猫',
    'Baby': '幼年',
    'Young': '少年',
    'Adult': '成年',
    'Crown': '皇冠',
    'Headphones': '耳机',
    'Scarf': '围巾',
    'Polka bow': '波点领结',
    'Sleep cap': '睡帽',
    'Writer': '作家装',
    'Chef': '厨师装',
    'Gardener': '园丁装',
    'Carrot': '胡萝卜',
    'Clover': '四叶草',
    'Heart': '爱心',
    'Book': '故事书',
    'Idle': '待机',
    'Sway': '摇摆',
    'Blink': '眨眼',
    'Celebrate': '庆祝',
    'Hold': '抱抱',
    'Sleep': '睡觉',
    'Knit hat': '毛球针织帽',
    'Bell collar': '领结铃铛',
    'Lucky collar': '元宝项圈',
    'Fish sunglasses': '鱼形墨镜',
    'Christmas outfit': '圣诞套装',
    'Fish toy': '小鱼玩偶',
    'Yarn ball': '毛线球',
    'Leaf': '绿叶',
    'Paw box': '爪印纸箱',
    'Laser pointer': '激光笔',
    'Chick toy': '小鸡玩偶',
    'Tail-curl sit': '盘尾坐',
    'Stretch': '伸懒腰',
    'Paw lick': '舔爪',
    'Crouch': '伏身',
    'Pounce': '扑跃',
    'Belly up': '仰躺',
    'Keep writing to unlock': '继续写作解锁',
    'Locked': '未开放',
    'Everything is unlocked': '已全部解锁',
    'Pet reset': '桌宠已重置',
    'Release to put on your desktop': '松手放到桌面',
    'Double-click to go back to writing': '双击回到写作',
    'Drag it out a little faster to put it on your desktop': '拖出窗口时快一点松手，才能放到桌面',
  };

  const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  const MONTH = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';
  const NUM = '([\\d,.]+)';
  const date = (month, day, year) => `${year ? `${year}年` : ''}${MONTHS[month]}月${day}日`;
  const word = (s) => translate(s) ?? s;

  // Whole-string patterns for text built from numbers and names.
  const PATTERNS = [
    [new RegExp(`^${NUM} words$`), (_, n) => `${n} 字`],
    [new RegExp(`^${NUM} / ${NUM} words$`), (_, a, b) => `${a} / ${b} 字`],
    [new RegExp(`^${NUM} w$`), (_, n) => `${n} 字`],
    [new RegExp(`^~${NUM} w$`), (_, n) => `约 ${n} 字`],
    [new RegExp(`^${NUM}w$`), (_, n) => `${n}字`],
    [/^words$/, () => '字'],
    [new RegExp(`^target ${NUM}$`), (_, n) => `目标 ${n}`],
    [new RegExp(`^${MONTH} (\\d{1,2}), (\\d{4})$`), (_, m, d, y) => date(m, d, y)],
    [new RegExp(`^${MONTH} (\\d{1,2})$`), (_, m, d) => date(m, d)],
    [new RegExp(`^Due ${MONTH} (\\d{1,2})$`), (_, m, d) => `${date(m, d)}截止`],
    [new RegExp(`^Overdue$`), () => '已逾期'],
    [/^(\d+) days?$/, (_, n) => `${n} 天`],
    [/^(\d+) min$/, (_, n) => `${n} 分钟`],
    [/^(\d+) h$/, (_, n) => `${n} 小时`],
    [/^(\d+) h (\d+) min$/, (_, h, m) => `${h} 小时 ${m} 分钟`],
    [/^(\d+) paragraphs$/, (_, n) => `${n} 段`],
    [/^(\d+) drafted$/, (_, n) => `${n} 段成稿`],
    [/^(\d+) nodes$/, (_, n) => `${n} 个节点`],
    [/^(\d+) links$/, (_, n) => `${n} 条连线`],
    [/^(\d+) entries$/, (_, n) => `${n} 个条目`],
    [/^(\d+) most-linked labelled$/, (_, n) => `标注了连接最多的 ${n} 个`],
    [/^dashed = challenges$/, () => '虚线 = 质疑'],
    [/^(\d+) of (\d+) match$/, (_, a, b) => `${b} 个中有 ${a} 个匹配`],
    [/^(\d+) evidence$/, (_, n) => `${n} 条论据`],
    [/^(\d+) candidates?$/, (_, n) => `${n} 个候选`],
    [/^(\d+) done$/, (_, n) => `${n} 已完成`],
    [/^(\d+) \/ (\d+) done$/, (_, a, b) => `已完成 ${a} / ${b}`],
    [/^(\d+) of (\d+) done$/, (_, a, b) => `已完成 ${a} / ${b}`],
    [/^(\d+) of (\d+) tasks done$/, (_, a, b) => `已完成 ${a} / ${b} 个任务`],
    [/^(\d+) of 7 days active$/, (_, n) => `7 天中有 ${n} 天在写`],
    [new RegExp(`^([+−])${NUM} today$`), (_, s, n) => `今天 ${s}${n}`],
    [new RegExp(`^${NUM} to go$`), (_, n) => `还差 ${n}`],
    [/^goal reached$/, () => '已达成目标'],
    [/^(\d+(?:\.\d+)?) \/ 20 hours$/, (_, n) => `${n} / 20 小时`],
    [/^(\d+(?:\.\d+)?) hours of writing$/, (_, n) => `${n} 小时写作`],
    [/^This week$/, () => '本周'],
    [/^\+ (\d+) more$/, (_, n) => `+ 另外 ${n} 个`],
    [/^\+ (\d+) more entries$/, (_, n) => `+ 另外 ${n} 个条目`],
    [/^\+ (\d+) images? not shown$/, (_, n) => `+ ${n} 张图片未显示`],
    [/^(\d+)% of your target$/, (_, n) => `目标的 ${n}%`],
    [/^You’ll share: (.+)$/, (_, rest) => `你将分享：${word(rest)}`],
    [/^Text from the writing panel$/, () => '写作区中的正文'],
    [/^Generate (AI brief|AI todo)$/, (_, what) => `生成 ${DICT[what]}`],
    [/^(\d+) sources?$/, (_, n) => `${n} 个来源`],
    [/^Does every sentence serve “(.*)”\?$/, (_, intent) => `每一句都在服务“${intent}”吗？`],
    [/^Paragraph (\d+) (intent|focus)$/, (_, n) => `第 ${n} 段的意图`],
    [/^Paragraph (\d+) weight percentage$/, (_, n) => `第 ${n} 段的权重百分比`],
    [/^Delete paragraph (\d+)$/, (_, n) => `删除第 ${n} 段`],
    [/^(Show|Hide) (\w+)$/, (_, act, type) => (DICT[type] ? `${act === 'Show' ? '显示' : '隐藏'}${DICT[type]}` : null)],
    [new RegExp(`^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), ${MONTH} (\\d{1,2}): (.+)$`), (_, day, m, d, time) => `${DICT[day]}，${date(m, d)}：${word(time)}`],
    [/^Show L(\d) for this visit$/, (_, n) => `本次显示 L${n}`],
    [/^showing L(\d)$/, (_, n) => `显示 L${n}`],
    [/^Paragraph (\d+)$/, (_, n) => `第 ${n} 段`],
    [/^Intent of paragraph (\d+)$/, (_, n) => `第 ${n} 段的意图`],
    [/^Go to paragraph (\d+)$/, (_, n) => `跳转到第 ${n} 段`],
    [/^(Opening|Closing|Point): what (?:does|will) this paragraph do\?$/, (_, r) => `${DICT[r]}：这一段要做什么？`],
    [/^Missing (.+)$/, (_, list) => `缺少${list.split(' and ').map(word).join('和')}`],
    [/^Status: (\w+) \((set by you|from the word count)\)\. Click to change\.$/, (_, s, by) => `状态：${word(s)}（${by === 'set by you' ? '由你设定' : '根据字数推断'}）。点击修改。`],
    [/^Expand (.+) to the whole writing area$/, (_, name) => `将 ${name} 展开到整个写作区`],
    [/^Open project: (.+)$/, (_, name) => `已打开项目：${name}`],
    [/^Actions for (.+)$/, (_, name) => `${name} 的操作`],
    [/^Note on (.+)$/, (_, name) => `关于 ${name} 的备注`],
    [/^Sticker: (.+)$/, (_, text) => `贴纸：${text}`],
    [/^(.+) · writing profile$/, (_, name) => `${name} · 写作主页`],
    [/^Final read before (.+)$/, (_, d) => `${word(d)}前最终通读`],
    [/^Paste this outline into P(\d+)$/, (_, n) => `把这段大纲粘贴到 P${n}`],
    [/^Pasted into P(\d+)$/, (_, n) => `已粘贴到 P${n}`],
    [/^by (.+)$/, (_, d) => `截止 ${word(d)}`],
    [/^Writing goal complete$/, () => '写作目标完成'],
    [/^Knowledge map, (\d+) nodes and (\d+) links\. The Table tab lists the same information\.$/, (_, n, l) => `知识图谱，${n} 个节点、${l} 条连线。表格标签页列出了相同的信息。`],
    [/^Delete P(\d+)\? Its text will move into (.+)\.$/, (_, n, into) => `删除 P${n}？其正文将并入 ${into}。`],
    [/^Delete P(\d+) and its intent and points\?$/, (_, n) => `删除 P${n} 及其意图和要点？`],
    [/^Delete “(.*)”\? This cannot be undone\.$/, (_, name) => `删除“${word(name)}”？此操作无法撤销。`],
    [/^Delete “(.*)”\?$/, (_, name) => `删除“${name}”？`],
    [/^Unlocked (\d+) new items!$/, (_, n) => `解锁了 ${n} 个新物品！`],
    [/^Unlocked (.*)!$/, (_, name) => `解锁了 ${word(name)}！`],
    [/^\(about (\d+) words each\)$/, (_, n) => `（每段约 ${n} 字）`],
    [/^(Opening|Closing|Point|Idea|Empty|Rough|Drafted|Revised|empty|idea|rough|drafted|revised)$/i, (_, s) => DICT[s[0].toUpperCase() + s.slice(1).toLowerCase()]],
  ];

  // Returns the Chinese for an English string, or null if it is not UI text.
  function translate(text) {
    if (Object.prototype.hasOwnProperty.call(DICT, text)) return DICT[text];
    for (const [pattern, build] of PATTERNS) {
      const match = text.match(pattern);
      if (match) return build(...match);
    }
    // Composite labels: "a · b · c" and multi-line titles.
    for (const separator of ['\n', ' · ', ' – ']) {
      if (!text.includes(separator)) continue;
      const parts = text.split(separator);
      const translated = parts.map((part) => translatePadded(part) ?? part);
      if (translated.some((part, index) => part !== parts[index])) return translated.join(separator);
    }
    return null;
  }

  // Keeps the surrounding whitespace of a text node.
  function translatePadded(text) {
    const match = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!match[2] || !/[A-Za-z]/.test(match[2])) return null;
    const zh = translate(match[2]);
    return zh == null ? null : match[1] + zh + match[3];
  }

  // English originals: text node → { en, shown }; element → { attr: { en, shown } }.
  const textRecords = new WeakMap();
  const attrRecords = new WeakMap();

  const skipped = (element) => !element || Boolean(element.closest(SKIP));

  function renderText(node) {
    const current = node.nodeValue;
    let record = textRecords.get(node);
    if (!record || record.shown !== current) record = { en: current };
    const zh = lang === 'zh' ? translatePadded(record.en) : null;
    record.shown = zh ?? record.en;
    textRecords.set(node, record);
    if (record.shown !== current) node.nodeValue = record.shown;
  }

  function renderAttr(element, attr) {
    if (!element.hasAttribute(attr)) return;
    const current = element.getAttribute(attr);
    const records = attrRecords.get(element) || {};
    let record = records[attr];
    if (!record || record.shown !== current) record = { en: current };
    const zh = lang === 'zh' ? translatePadded(record.en) : null;
    record.shown = zh ?? record.en;
    records[attr] = record;
    attrRecords.set(element, records);
    if (record.shown !== current) element.setAttribute(attr, record.shown);
  }

  function renderElementAttrs(element) {
    // Inputs and textareas keep their own text, but their placeholder is UI.
    if (element.closest('[lang="zh"], svg')) return;
    ATTRS.forEach((attr) => renderAttr(element, attr));
  }

  function renderTree(rootNode) {
    if (rootNode.nodeType === Node.TEXT_NODE) {
      if (!skipped(rootNode.parentElement)) renderText(rootNode);
      return;
    }
    if (rootNode.nodeType !== Node.ELEMENT_NODE) return;
    renderElementAttrs(rootNode);
    rootNode.querySelectorAll('[placeholder], [title], [aria-label]').forEach(renderElementAttrs);
    if (skipped(rootNode)) return;
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (skipped(node.parentElement) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) renderText(node);
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList') mutation.addedNodes.forEach(renderTree);
      else if (mutation.type === 'characterData') renderTree(mutation.target);
      else if (mutation.type === 'attributes') renderElementAttrs(mutation.target);
    }
  });

  // Native dialogs get their message translated too.
  ['alert', 'confirm', 'prompt'].forEach((name) => {
    const native = window[name].bind(window);
    window[name] = (message, ...rest) => native(lang === 'zh' && typeof message === 'string' ? translate(message) ?? message : message, ...rest);
  });

  function syncButton(button) {
    const zh = lang === 'zh';
    button.textContent = zh ? 'EN' : '中';
    const label = zh ? 'Switch to English' : '切换到简体中文';
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  }

  function setLanguage(next) {
    lang = next;
    root.lang = lang === 'zh' ? 'zh-CN' : 'en';
    localStorage.setItem(STORAGE_KEY, lang);
    renderTree(document.body);
  }

  window.i18n = { get lang() { return lang; }, translate, setLanguage };

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('langToggleBtn');
    syncButton(button);
    button.addEventListener('click', () => {
      setLanguage(lang === 'zh' ? 'en' : 'zh');
      syncButton(button);
    });
    renderTree(document.body);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  });
})();
