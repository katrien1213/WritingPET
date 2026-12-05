// Chinese user-test project: 人工智能时代，我们应该如何重新设计写作体验？
// Seeded once (like demoProject), with the parts an AI would normally generate
// written out by hand: the Structure (thesis, paragraph intents and points),
// the Sources & Ideas map, table and notes, the Lead brief and todo, and the
// Coach prompts and replies. The draft itself starts empty for the participant.
// Citations were written from memory: check them before reusing them.
const zhDemoProject = (() => {
  const SEEDED_KEY = 'writingpet_zh_demo_seeded';
  const ID = 1765000000000;
  const TOPIC = '人工智能时代，我们应该如何重新设计写作体验？';

  // Structure: thesis → paragraph intents → points. Weights give 200/300/300/200 字.
  const THESIS = '在人工智能时代，写作工具不应只是更快地替人“写出来”，而应被重新设计为支持思考的环境：让写作者可以从任何地方开始，用提问而不是代写来推进，并随着能力增长逐步撤去支持，使作者始终拥有自己的观点和文字。';
  const PARAGRAPHS = [
    {
      intent: '开头：AI 让“写出来”变容易了，却没有让“想清楚”变容易',
      weight: 20,
      points: ['场景：输入一句提示，几秒钟得到一篇通顺的文章', '效率提升是真实的，但思考的过程被跳过了', '提出问题：写作工具应该为什么而设计？'],
    },
    {
      intent: '写作就是思考：AI 应该是脚手架，而不是代笔',
      weight: 30,
      points: ['写作的认知过程：计划、转译、修改反复交织', '新手“知识陈述”，熟练者“知识转化”——转化正发生在写的过程中', '直接生成全文会造成认知卸载、所有权模糊和表达同质化', '脚手架：临时的、可撤除的支持'],
    },
    {
      intent: '重新设计写作体验的三个原则：任意处开始、以问代写、渐隐的支持',
      weight: 30,
      points: ['任意处开始：降低空白页焦虑，结构与文字一起生长', '以问代写：AI 提出问题、指出缺口，由作者自己写', '渐隐的支持：从 L3 到 L0，随熟练度减少提示', '让素材可追溯：证据以贴纸形式进入段落'],
    },
    {
      intent: '结尾：好的写作工具，衡量标准是作者是否成长',
      weight: 20,
      points: ['回到论点：从“替我写”转向“陪我想”', '评价指标：所有权感、对自己文章的记忆、独立写作能力', '留下的问题：AI 参与多少才需要披露？'],
    },
  ];

  // Sources & Ideas: [id, type, label, detail]
  const NODES = [
    ['root', 'question', TOPIC, '本文的核心问题：在 AI 能直接生成文字的时代，写作工具应该支持什么。'],
    ['q1', 'question', '问题一：AI 会削弱还是增强写作中的思考？', '区分“替人思考”的 AI 与“促人思考”的 AI。'],
    ['q2', 'question', '问题二：写作者如何保持对文字的所有权？', '当 AI 参与越来越多，作者还觉得这是“我的”文章吗？'],
    ['q3', 'question', '问题三：什么样的支持可以随能力成长而撤除？', '支持应当是临时的，而不是永久的依赖。'],

    ['cptw', 'theory', '写作认知过程模型', '计划、转译、修改并非依次进行，而是在写作中反复交织。'],
    ['kt', 'theory', '知识陈述与知识转化', '新手把已知内容按顺序写下；熟练写作者在写作中重组、改造自己的知识。'],
    ['wtl', 'theory', '以写促思', '写作本身就是产生和厘清想法的过程，而不只是记录已有的想法。'],
    ['scaf', 'theory', '教学脚手架', '在学习者能力不足时提供临时支持，随着掌握程度提高而逐步撤除。'],
    ['clt', 'theory', '认知负荷理论', '工作记忆容量有限，同时处理想法、语言和结构会挤占思考。'],
    ['sdt', 'theory', '自我决定理论', '自主感、胜任感和归属感支持内在动机。'],

    ['flower81', 'study', 'Flower & Hayes 1981', 'College Composition and Communication。提出写作的认知过程理论。'],
    ['bereiter87', 'study', 'Bereiter & Scardamalia 1987', '《The Psychology of Written Composition》。区分知识陈述与知识转化两种写作模式。'],
    ['wood76', 'study', 'Wood, Bruner & Ross 1976', 'Journal of Child Psychology and Psychiatry。研究辅导在问题解决中的作用，提出“脚手架”一词。'],
    ['sweller88', 'study', 'Sweller 1988', 'Cognitive Science。问题解决过程中的认知负荷。'],
    ['risko16', 'study', 'Risko & Gilbert 2016', 'Trends in Cognitive Sciences。认知卸载综述：把记忆和思考交给外部工具的得与失。'],
    ['deci00', 'study', 'Ryan & Deci 2000', 'American Psychologist。自我决定理论与内在动机。'],
    ['noy23', 'study', 'Noy & Zhang 2023', 'Science。生成式 AI 缩短了专业写作任务的用时，并提高了评分。'],
    ['kasneci23', 'study', 'Kasneci 等 2023', 'Learning and Individual Differences。大语言模型在教育中的机会与风险。'],
    ['lee22', 'study', 'Lee, Liang & Yang 2022', 'CHI 2022。CoAuthor：记录人与语言模型共同写作过程的数据集。'],
    ['jakesch23', 'study', 'Jakesch 等 2023', 'CHI 2023。带有倾向的语言模型在共同写作中会改变用户自己的观点。'],
    ['padmakumar24', 'study', 'Padmakumar & He 2024', 'ICLR 2024。使用语言模型写作是否降低了内容的多样性。'],
    ['dhillon24', 'study', 'Dhillon 等 2024', 'CHI 2024。不同程度的 AI 脚手架对共同写作的质量、效率和所有权感的影响。'],
    ['draxler24', 'study', 'Draxler 等 2024', 'ACM TOCHI。“AI 代笔效应”：用户不认为自己是作者，却也不愿把 AI 署为作者。'],
    ['kosmyna25', 'study', 'Kosmyna 等 2025', '预印本（MIT Media Lab）。用 ChatGPT 写作时大脑参与度更低，对自己文章的记忆更弱。'],
    ['ahrens17', 'study', 'Ahrens 2017', '《How to Take Smart Notes》。写作从相互链接的笔记中逐渐生长出来。'],

    ['ownership', 'concept', '作者所有权', '作者感到观点和文字属于自己。'],
    ['offload', 'concept', '认知卸载', '把心智工作交给外部工具：省力，但可能削弱理解与记忆。'],
    ['homog', 'concept', '表达同质化', 'AI 建议让不同人的文字越来越相似。'],
    ['overreliance', 'concept', '过度依赖 AI', '直接接受生成结果，而不发展自己的能力。'],
    ['blank', 'concept', '空白页焦虑', '在写下第一句之前的压力与拖延。'],
    ['nonlinear', 'concept', '非线性写作', '从任何部分开始写，之后再组装。'],
    ['revision', 'concept', '递归修改', '在写作过程中不断回到前文修改。'],
    ['voice', 'concept', '个人声音', '文字中可辨认的作者风格和立场。'],
    ['metacog', 'concept', '元认知监控', '意识到自己在做什么、方法是否有效。'],
    ['efficiency', 'concept', '效率提升', '更短时间完成任务，产出更通顺。'],

    ['fstart', 'feature', '任意段落开始', '可以先写最有把握的那一段。'],
    ['fsoc', 'feature', '以问代写', 'AI 提出引导问题、指出缺口，而不是直接生成段落。'],
    ['ffade', 'feature', '渐隐的支持（L3→L0）', '每段的提示程度可调，逐步减少。'],
    ['fgraph', 'feature', '素材图谱', '把资料、概念和想法放在一张可视化地图上。'],
    ['fstruct', 'feature', '结构与文字同步生长', '论点、段落意图和正文在同一处修改。'],
    ['fsticker', 'feature', '素材贴纸', '证据以贴纸形式拖入段落，来源可追溯。'],

    ['mown', 'measure', '所有权感量表', '写作者对“这是我的文章”的自评。'],
    ['mrecall', 'measure', '对自己文章的回忆', '写完后能否复述或引用自己写过的句子。'],
    ['mrely', 'measure', 'AI 文本采纳比例', '最终稿中直接来自 AI 的文字所占比例。'],
    ['mquality', 'measure', '文章质量评分', '双盲评分的论证质量与表达。'],
    ['mfirst', 'measure', '写下第一句的时间', '从打开文档到写出第一句的秒数。'],

    ['t1', 'thought', '如果 AI 写得比我好，我还需要学写作吗？', '写作的价值也许不在成品，而在过程中的思考。'],
    ['t2', 'thought', '工具应该让人更快，还是让人想得更深？', '效率和深度未必冲突，但设计时必须二选一的地方要选深度。'],
    ['t3', 'thought', '“写提示词”会不会成为新的写作能力？', '提示需要清楚地知道自己想要什么，这本身也是思考。'],
    ['t4', 'thought', '署名与披露：AI 参与多少需要说明？', '可以作为结尾留下的开放问题。'],
  ];

  const LINKS = [
    'root q1', 'root q2', 'root q3', 'root cptw', 'root scaf', 'root fsoc', 'root ownership',
    'q1 wtl', 'q1 offload', 'q1 kosmyna25', 'q1 noy23', 'q1 efficiency',
    'q2 ownership', 'q2 draxler24', 'q2 voice', 'q2 homog', 'q2 mown measures',
    'q3 scaf', 'q3 ffade', 'q3 metacog', 'q3 dhillon24',
    'cptw flower81 supports', 'cptw revision', 'cptw nonlinear', 'cptw wtl', 'cptw clt',
    'kt bereiter87 supports', 'kt wtl', 'kt revision', 'kt fsoc',
    'wtl ahrens17', 'wtl offload challenges',
    'scaf wood76 supports', 'scaf ffade', 'scaf fsoc', 'scaf overreliance challenges',
    'clt sweller88 supports', 'clt offload', 'clt fstruct', 'clt blank',
    'sdt deci00 supports', 'sdt ownership', 'sdt fstart',
    'offload risko16 supports', 'offload kosmyna25 supports', 'offload overreliance', 'offload mrecall measures',
    'efficiency noy23 supports', 'efficiency kasneci23', 'efficiency overreliance',
    'homog padmakumar24 supports', 'homog jakesch23 supports', 'homog voice challenges',
    'ownership draxler24 supports', 'ownership dhillon24 supports', 'ownership voice', 'ownership mown measures',
    'overreliance kasneci23 supports', 'overreliance mrely measures', 'overreliance lee22',
    'jakesch23 voice', 'jakesch23 fsoc', 'dhillon24 ffade', 'dhillon24 mquality', 'lee22 fsoc',
    'blank fstart', 'blank mfirst measures', 'nonlinear fstart', 'nonlinear fstruct', 'nonlinear ahrens17',
    'revision fstruct', 'metacog fsoc', 'metacog ffade',
    'fgraph ahrens17', 'fgraph fsticker', 'fsticker ownership', 'fstruct fgraph',
    'mquality noy23', 'mrecall kosmyna25',
    't1 wtl', 't1 q1', 't2 efficiency', 't2 q1', 't3 metacog', 't4 draxler24', 't4 ownership',
  ];

  const NOTES = `## 文献摘录
- Flower & Hayes 1981：写作不是“先想好再写”，计划、转译和修改在写的过程中不断交替。
- Bereiter & Scardamalia 1987：新手的“知识陈述”只是把想到的按顺序写下；“知识转化”在写作中改变了作者自己的理解。
- Noy & Zhang 2023：使用 ChatGPT 的参与者完成写作任务更快，评分也更高——效率提升是真实的。
- Kosmyna 等 2025：用 ChatGPT 写文章的参与者，事后更难准确引用自己文章里的句子。
- Draxler 等 2024：“AI 代笔效应”——用户不觉得自己是作者，却也不愿署名 AI。
- Jakesch 等 2023：有倾向的写作建议会悄悄改变作者自己的观点。
- Dhillon 等 2024：AI 支持并非越多越好，适度的脚手架更有利于所有权感。
- Wood, Bruner & Ross 1976：脚手架是临时的，最终要撤掉。

---

## 我的想法
- 问题不在于“用不用 AI”，而在于 AI 在写作的哪个环节出现、以什么形式出现。
- “以问代写”：AI 只问问题、指出缺口，句子由我自己写。
- 支持要能“渐隐”：刚开始提示多一点，熟练后少一点，直到不需要。
- 结尾可以留一个开放问题：AI 参与多少才需要披露？

## 待查
- Kosmyna 2025 是预印本，引用时注明。
- 找一个中文语境下的例子（比如学生用 AI 写课程论文）。`;

  // Lead → AI brief
  const BRIEF = {
    thesis: THESIS,
    questions: [
      '问题一：AI 会削弱还是增强写作中的思考？',
      '问题二：当 AI 参与写作，作者如何保持对文字的所有权？',
      '问题三：什么样的支持可以随着写作者的成长而逐步撤除？',
    ],
    sections: [
      {
        heading: PARAGRAPHS[0].intent,
        purpose: '用一个具体场景提出问题：生成很快，但思考被跳过了。',
        points: ['场景：输入一句提示，几秒钟得到一篇通顺的文章', '承认效率提升是真实的', '提出问题：写作工具应该为什么而设计？'],
        sources: ['Noy & Zhang 2023', 'Kosmyna 等 2025'],
      },
      {
        heading: PARAGRAPHS[1].intent,
        purpose: '用写作研究说明：写的过程就是思考的过程，不能整体外包。',
        points: ['写作的认知过程：计划、转译、修改反复交织', '“知识转化”发生在写的过程中', '代写的代价：认知卸载、所有权模糊、表达同质化', '因此 AI 应当像脚手架一样提供临时支持'],
        sources: ['Flower & Hayes 1981', 'Bereiter & Scardamalia 1987', 'Risko & Gilbert 2016', 'Draxler 等 2024', 'Jakesch 等 2023'],
      },
      {
        heading: PARAGRAPHS[2].intent,
        purpose: '提出具体的设计主张，每条原则配一个例子。',
        points: ['任意处开始：先写最有把握的段落，降低空白页焦虑', '以问代写：AI 提问、指出缺口，句子由作者写', '渐隐的支持：L3 → L0，随熟练度减少提示', '回应反对意见：这样会不会更慢？'],
        sources: ['Wood, Bruner & Ross 1976', 'Dhillon 等 2024', 'Lee, Liang & Yang 2022'],
      },
      {
        heading: PARAGRAPHS[3].intent,
        purpose: '收束论点，并给出衡量“好的写作工具”的新标准。',
        points: ['从“替我写”转向“陪我想”', '新的指标：所有权感、对自己文章的记忆、独立写作能力', '开放问题：AI 参与多少才需要披露？'],
        sources: ['Ryan & Deci 2000', 'Kasneci 等 2023'],
      },
    ],
    note: '大纲根据你的题目、段落意图和素材图谱生成。引用来自素材板，写入正文前请核对原文。',
  };

  const TODO = ['阅读并整理文献（8 篇核心资料）', '确定核心论点', '完成初稿', '修改与润色'];

  // Coach: per paragraph, so the questions follow this essay rather than a role.
  const COACH = [
    {
      tip: '先用一个读者熟悉的场景开头，再在最后一句提出问题。',
      questions: ['你想用哪个具体场景让读者“看到”这个问题？', '你承认 AI 带来了什么好处？这样读者才会继续听你说。', '读完这一段，读者应该带着哪个问题往下读？'],
      starters: ['只需要输入一句提示，几秒钟后，一篇通顺的文章就出现在屏幕上。', '人工智能让“写出来”变得前所未有地容易，但……'],
    },
    {
      tip: '这一段要讲清楚“为什么不能把写作整个交给 AI”，用研究来支撑。',
      questions: ['你如何用一句话说明“写作就是思考”？', '哪一项研究最能说明代写的代价？（可以从素材图谱拖一个贴纸进来）', '“脚手架”和“代笔”的区别在哪里？', '有人会说“结果好就行”，你怎么回应？'],
      starters: ['写作研究早已指出，写作并不是把想好的内容誊写下来，而是……', '如果 AI 直接替我们写完，被省掉的恰恰是……'],
    },
    {
      tip: '每条原则配一个具体的界面或场景例子，不要只停留在口号。',
      questions: ['三条原则中，哪一条最重要？为什么放在这个顺序？', '“以问代写”在实际写作中是什么样子？举一个例子。', '支持应该在什么时候撤掉？由谁决定？', '这样设计会不会让写作变慢？慢是否值得？'],
      starters: ['第一，写作工具应当允许作者从任何地方开始……', '与其让 AI 生成段落，不如让它提出问题，例如……'],
    },
    {
      tip: '回到论点，但不要简单重复；给读者一个新的判断标准。',
      questions: ['读完全文，读者应该怎样重新看待“好的写作工具”？', '你会用什么来衡量一个写作工具是否成功？', '还有哪个问题是本文没有回答、值得继续思考的？'],
      starters: ['因此，衡量一个写作工具的标准，不应只是它写得有多快，而是……', '仍然悬而未决的是……'],
    },
  ];

  const isDemo = (planId) => String(planId) === String(ID);

  function graph() {
    return {
      nodes: NODES.map(([id, type, label, detail]) => ({ id, type, label, detail })),
      links: LINKS.map((entry) => {
        const [s, t, rel = 'informs'] = entry.split(' ');
        return { s, t, rel };
      }),
    };
  }

  // Coach prompts for one paragraph of this project (same shape as coach.getPrompts).
  function coachPrompts(paragraph, index, level) {
    const entry = COACH[Math.min(index, COACH.length - 1)];
    const intent = paragraph.intent.trim();
    const questions = [...entry.questions];
    if (intent) questions.push(`这一段的每一句话都在为“${intent}”服务吗？`);
    return {
      tips: level >= 3 ? [intent ? entry.tip : '先写下这一段的意图：用一句话说明它要做什么，再开始写正文。'] : [],
      questions,
      starters: level >= 3 ? [...entry.starters] : [],
    };
  }

  // Coach → Ask: a reply that questions rather than writes.
  function coachReply(paragraph, thought) {
    const intent = paragraph.intent.trim();
    const parts = [`顺着这个想法往下想：“${thought}”——它具体指的是什么？试着用一句你自己的话把它说完整。`];
    parts.push(intent ? `然后问自己：这和这一段的意图“${intent}”有什么关系？` : '然后用一句话写下这一段要做什么。');
    if (!paragraph.evidence.length) parts.push('再从素材图谱里找一项研究或一个例子，把它拖进来作为证据。');
    return parts.join('');
  }

  function seed() {
    if (localStorage.getItem(SEEDED_KEY)) return;
    localStorage.setItem(SEEDED_KEY, '1');
    const now = new Date().toISOString();
    storage.savePlans([{
      id: ID,
      topic: TOPIC,
      deadline: '2026-12-20',
      targetWords: 1000,
      paragraphCount: PARAGRAPHS.length,
      content: '',
      savedAt: now,
      updatedAt: now,
    }, ...storage.getPlans().filter((plan) => String(plan.id) !== String(ID))]);
    storage.setActivePlanId(ID);
    localStorage.setItem(`writingpet_paragraphs_${ID}`, JSON.stringify({
      thesis: THESIS,
      paragraphs: PARAGRAPHS.map(({ intent, weight, points }, index) => ({ id: `zh${index + 1}`, intent, weight, points: [...points], text: '' })),
    }));
    localStorage.setItem(`writingpet_map_${ID}`, JSON.stringify(graph()));
    localStorage.setItem(`writingpet_sources_notes_${ID}`, JSON.stringify({ notes: NOTES, images: [] }));
  }

  seed();

  return {
    isDemo,
    brief: () => BRIEF,
    todo: () => [...TODO],
    coachPrompts,
    coachReply,
  };
})();
