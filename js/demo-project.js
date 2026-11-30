// Sample project for demonstrations. Seeded once, so deleting it from the
// archive is permanent. Citations were written from memory: check them before
// reusing any of this in real work.
const demoProject = (() => {
  const SEEDED_KEY = 'writingpet_demo_seeded';
  const ID = 1762000000000;

  const NODES = [
    ['root', 'question', 'Non-linear writing + AI guidance → less procrastination?', 'Can user reduce procrastination behaviour from a non-linear writing system with AI guiding'],
    ['rq1', 'question', 'RQ1 Does starting anywhere lower task aversion?', 'Tests whether removing the fixed entry point changes how aversive the first session feels.'],
    ['rq2', 'question', 'RQ2 Does AI raise self-efficacy or dependence?', 'Separates support that builds competence from support that replaces it.'],
    ['rq3', 'question', 'RQ3 Do gains persist once guidance fades?', 'Looks at behaviour after the AI scaffolds are withdrawn.'],
    ['h1', 'question', 'H1 Non-linear entry shortens time to first sentence', 'Prediction for the non-linear condition against a linear editor.'],
    ['h2', 'question', 'H2 Micro-prompts reduce mid-task switching', 'Prediction for sessions with next-step nudges enabled.'],
    ['h3', 'question', 'H3 Fading support sustains self-regulation', 'Prediction for the four-week follow-up.'],

    ['tmt', 'theory', 'Temporal Motivation Theory', 'Motivation rises with expectancy and value, and falls with impulsiveness and delay.'],
    ['srl', 'theory', 'Self-regulated learning', 'Cyclical forethought, performance and self-reflection.'],
    ['sdt', 'theory', 'Self-determination theory', 'Autonomy, competence and relatedness support intrinsic motivation.'],
    ['cptw', 'theory', 'Cognitive process model of writing', 'Planning, translating and reviewing interleave rather than run in sequence.'],
    ['clt', 'theory', 'Cognitive load theory', 'Working memory limits constrain learning and problem solving.'],
    ['mood', 'theory', 'Short-term mood repair', 'Delay as a way to escape negative feelings about a task.'],
    ['ii', 'theory', 'Implementation intentions', 'If-then plans link a situation to a planned response.'],
    ['se', 'theory', 'Self-efficacy theory', 'Beliefs about capability shape effort and persistence.'],
    ['flow', 'theory', 'Flow', 'Absorption when challenge and skill are balanced.'],
    ['kt', 'theory', 'Knowledge-telling vs transforming', 'Novices report what they know; experts reshape it while writing.'],
    ['scaf', 'theory', 'Instructional scaffolding', 'Temporary support, withdrawn as the learner gains control.'],
    ['goal', 'theory', 'Goal-setting theory', 'Specific, challenging goals tend to raise performance.'],

    ['steel07', 'study', 'Steel 2007', 'Psychological Bulletin. Meta-analysis of procrastination: task aversiveness, low self-efficacy and impulsiveness are key correlates.'],
    ['steel06', 'study', 'Steel & König 2006', 'Academy of Management Review. Integrates motivation theories into temporal motivation theory.'],
    ['solomon84', 'study', 'Solomon & Rothblum 1984', 'Journal of Counseling Psychology. Academic procrastination, its frequency and correlates; introduces the PASS.'],
    ['tice97', 'study', 'Tice & Baumeister 1997', 'Psychological Science. Procrastinators felt less stress early and more late, with weaker performance.'],
    ['ariely02', 'study', 'Ariely & Wertenbroch 2002', 'Psychological Science. Self-imposed deadlines help, but externally spaced deadlines help more.'],
    ['sirois13', 'study', 'Sirois & Pychyl 2013', 'Social and Personality Psychology Compass. Procrastination prioritises short-term mood.'],
    ['klassen08', 'study', 'Klassen et al. 2008', 'Contemporary Educational Psychology. Low self-efficacy for self-regulation predicts procrastination.'],
    ['eerde18', 'study', 'van Eerde & Klingsieck 2018', 'Educational Research Review. Meta-analysis of interventions for procrastination.'],
    ['gollwitzer99', 'study', 'Gollwitzer 1999', 'American Psychologist. Strong effects of simple if-then plans.'],
    ['flower81', 'study', 'Flower & Hayes 1981', 'College Composition and Communication. A cognitive process theory of writing.'],
    ['bereiter87', 'study', 'Bereiter & Scardamalia 1987', 'The Psychology of Written Composition.'],
    ['kellogg88', 'study', 'Kellogg 1988', 'JEP: Learning, Memory, and Cognition. Outlining eased attentional overload during writing.'],
    ['graham07', 'study', 'Graham & Perin 2007', 'Journal of Educational Psychology. Meta-analysis of writing instruction.'],
    ['boice90', 'study', 'Boice 1990', 'Professors as Writers. Brief regular sessions over binge writing.'],
    ['sweller88', 'study', 'Sweller 1988', 'Cognitive Science. Cognitive load during problem solving.'],
    ['deci00', 'study', 'Ryan & Deci 2000', 'American Psychologist. Self-determination theory and well-being.'],
    ['zimmerman02', 'study', 'Zimmerman 2002', 'Theory Into Practice. Becoming a self-regulated learner.'],
    ['bandura77', 'study', 'Bandura 1977', 'Psychological Review. Self-efficacy as a unifying account of behaviour change.'],
    ['wood76', 'study', 'Wood, Bruner & Ross 1976', 'Journal of Child Psychology and Psychiatry. The role of tutoring in problem solving.'],
    ['locke02', 'study', 'Locke & Latham 2002', 'American Psychologist. A practically useful theory of goal setting.'],
    ['noy23', 'study', 'Noy & Zhang 2023', 'Science. Generative AI reduced time and raised quality on professional writing tasks.'],
    ['kasneci23', 'study', 'Kasneci et al. 2023', 'Learning and Individual Differences. Opportunities and risks of large language models in education.'],
    ['bush45', 'study', 'Bush 1945', 'The Atlantic. As We May Think, associative trails through information.'],
    ['ahrens17', 'study', 'Ahrens 2017', 'How to Take Smart Notes. Writing grows from linked notes.'],
    ['csik90', 'study', 'Csikszentmihalyi 1990', 'Flow: The Psychology of Optimal Experience.'],

    ['aversion', 'concept', 'Task aversion', 'The task feels unpleasant, boring or frustrating.'],
    ['discount', 'concept', 'Delay discounting', 'Distant rewards count for less than near ones.'],
    ['fear', 'concept', 'Fear of failure', 'Avoidance driven by anticipated evaluation.'],
    ['perfection', 'concept', 'Perfectionism', 'High standards paired with self-criticism.'],
    ['block', 'concept', 'Writer’s block', 'Inability to begin or continue despite intent.'],
    ['blank', 'concept', 'Blank-page anxiety', 'Stress at the point of first entry.'],
    ['linear', 'concept', 'Linear drafting', 'Writing from the opening through to the end.'],
    ['nonlinear', 'concept', 'Non-linear composition', 'Writing in any order and assembling later.'],
    ['revision', 'concept', 'Recursive revision', 'Returning to earlier text while composing.'],
    ['wm', 'concept', 'Working-memory load', 'Competing demands of ideas, language and structure.'],
    ['planfall', 'concept', 'Planning fallacy', 'Underestimating the time a task will take.'],
    ['impuls', 'concept', 'Impulsiveness', 'Acting on immediate temptation.'],
    ['autonomy', 'concept', 'Autonomy', 'Feeling that the work is self-directed.'],
    ['feedback', 'concept', 'Competence feedback', 'Signals that progress is being made.'],
    ['metacog', 'concept', 'Metacognitive monitoring', 'Noticing what you are doing and whether it works.'],
    ['overreliance', 'concept', 'Over-reliance on AI', 'Accepting output without building one’s own skill.'],
    ['offload', 'concept', 'Cognitive offloading', 'Moving mental work to an external tool.'],
    ['deadline', 'concept', 'Deadline pressure', 'Urgency as the only remaining motivator.'],
    ['habit', 'concept', 'Writing habit', 'A routine that no longer depends on motivation.'],
    ['coherence', 'concept', 'Argument coherence', 'Whether fragments add up to a single line of reasoning.'],
    ['ambiguity', 'concept', 'Task ambiguity', 'Not knowing what the next step is.'],

    ['fstart', 'feature', 'Start-anywhere sections', 'Open any paragraph first.'],
    ['ffrag', 'feature', 'Drag-in fragments', 'Pull thoughts into the draft when ready.'],
    ['fgraph', 'feature', 'Knowledge map', 'Spatial overview of sources and ideas.'],
    ['fplan', 'feature', 'Paragraph plan', 'Reorderable structure with word weights.'],
    ['fmicro', 'feature', 'Micro-task planner', 'Splits the piece into small next actions.'],
    ['fnudge', 'feature', 'AI next-step nudge', 'Suggests one concrete action when the writer stalls.'],
    ['fsoc', 'feature', 'Socratic prompts', 'Questions in place of generated text.'],
    ['ffade', 'feature', 'Fading AI support', 'Guidance reduces as sessions accumulate.'],
    ['ftimer', 'feature', 'Focus timer', 'Short bounded writing sessions.'],
    ['fprog', 'feature', 'Word progress', 'Visible movement toward the target.'],
    ['fmile', 'feature', 'Milestones', 'Monthly record of time spent writing.'],
    ['fcowork', 'feature', 'Cowork space', 'Dialogue about the current passage.'],
    ['foutline', 'feature', 'Article outline', 'Thesis and paragraph points.'],
    ['fguided', 'feature', 'Guided writing', 'Step-by-step prompts through a draft.'],

    ['mfirst', 'measure', 'Time to first sentence', 'Seconds from opening a session to the first sentence.'],
    ['mpps', 'measure', 'Pure Procrastination Scale', 'Self-report trait measure (Steel 2010).'],
    ['mpass', 'measure', 'PASS', 'Procrastination Assessment Scale, Students.'],
    ['mswitch', 'measure', 'Task-switch rate', 'Focus losses per writing hour.'],
    ['mlog', 'measure', 'Start-delay log', 'Days between assignment and first session.'],
    ['mse', 'measure', 'Writing self-efficacy', 'Self-rated confidence on writing subskills.'],
    ['mtlx', 'measure', 'NASA-TLX', 'Perceived workload (Hart & Staveland 1988).'],
    ['mquality', 'measure', 'Essay quality rubric', 'Blind double-marked final essays.'],
    ['mrevise', 'measure', 'Revision depth', 'Share of edits that change meaning.'],
    ['mretain', 'measure', '4-week retention', 'Start delay on an unsupported follow-up task.'],
    ['mreliance', 'measure', 'AI reliance ratio', 'Accepted AI text as a share of the final draft.'],

    ['tstart', 'thought', 'Does AI make starting too easy?', 'If the first step costs nothing, does ownership suffer?'],
    ['tgraphd', 'thought', 'Could the graph become procrastination?', 'Organising notes may feel productive while avoiding the draft.'],
    ['tpilot', 'thought', 'Pilot: n≈30 students, 2 conditions', 'Within one assignment cycle.'],
    ['tcontrol', 'thought', 'Control: linear editor + same AI', 'Isolates the non-linear effect from the AI effect.'],
    ['tethic', 'thought', 'Authorship and disclosure', 'How should AI involvement be reported?'],
    ['tcoher', 'thought', 'Do fragments ever become an argument?', 'The likely cost of writing out of order.'],
  ];

  const LINKS = [
    'root rq1', 'root rq2', 'root rq3', 'rq1 h1', 'rq2 h2', 'rq3 h3', 'root tmt', 'root cptw', 'root scaf', 'root nonlinear', 'root fnudge',
    'tmt steel06 supports', 'tmt steel07 supports', 'tmt discount', 'tmt impuls', 'tmt deadline', 'tmt aversion', 'tmt rq1',
    'steel07 aversion supports', 'steel07 impuls supports', 'steel07 se supports', 'steel07 mpps', 'steel07 eerde18',
    'solomon84 mpass measures', 'solomon84 fear supports', 'solomon84 aversion supports',
    'tice97 deadline supports', 'tice97 mquality', 'tice97 mood',
    'ariely02 deadline supports', 'ariely02 goal', 'ariely02 planfall', 'ariely02 fmile',
    'mood sirois13 supports', 'mood aversion', 'mood fear', 'mood rq1', 'mood blank',
    'klassen08 se supports', 'klassen08 srl', 'klassen08 rq2',
    'eerde18 rq3', 'eerde18 ii', 'eerde18 h3',
    'ii gollwitzer99 supports', 'ii fmicro', 'ii fnudge', 'ii ambiguity', 'ii h2',
    'srl zimmerman02 supports', 'srl metacog', 'srl goal', 'srl rq3', 'srl ffade', 'srl fprog',
    'sdt deci00 supports', 'sdt autonomy', 'sdt feedback', 'sdt rq1', 'sdt fstart',
    'se bandura77 supports', 'se feedback', 'se rq2', 'se mse measures', 'se fear', 'se fprog',
    'cptw flower81 supports', 'cptw revision', 'cptw nonlinear', 'cptw linear challenges', 'cptw wm', 'cptw kt',
    'kt bereiter87 supports', 'kt revision', 'kt coherence', 'kt fsoc',
    'clt sweller88 supports', 'clt wm', 'clt offload', 'clt mtlx measures', 'clt foutline', 'clt rq1',
    'kellogg88 wm supports', 'kellogg88 foutline', 'kellogg88 linear', 'kellogg88 nonlinear challenges',
    'scaf wood76 supports', 'scaf ffade', 'scaf fguided', 'scaf fsoc', 'scaf rq2', 'scaf overreliance challenges',
    'goal locke02 supports', 'goal fplan', 'goal fprog', 'goal fmile', 'goal planfall',
    'flow csik90 supports', 'flow ftimer', 'flow mswitch measures', 'flow h2',
    'boice90 habit supports', 'boice90 ftimer', 'boice90 block', 'boice90 perfection',
    'graham07 fmicro', 'graham07 mquality', 'graham07 foutline', 'graham07 fguided',
    'noy23 fcowork', 'noy23 rq2', 'noy23 mquality', 'noy23 overreliance',
    'kasneci23 overreliance supports', 'kasneci23 tethic', 'kasneci23 offload', 'kasneci23 fcowork',
    'bush45 fgraph', 'bush45 nonlinear', 'ahrens17 fgraph', 'ahrens17 ffrag', 'ahrens17 nonlinear supports',
    'aversion blank', 'aversion h1', 'fear perfection', 'fear block', 'perfection block', 'perfection linear', 'block blank', 'blank fstart', 'blank mfirst measures',
    'linear blank', 'linear coherence', 'nonlinear fstart', 'nonlinear ffrag', 'nonlinear h1', 'nonlinear coherence challenges', 'nonlinear autonomy', 'nonlinear revision',
    'revision mrevise measures', 'wm fplan', 'wm fgraph', 'planfall fmicro', 'planfall mlog measures', 'impuls ftimer', 'impuls mswitch measures', 'discount fmile', 'discount fprog',
    'autonomy fstart', 'autonomy overreliance challenges', 'feedback fprog', 'feedback fcowork', 'metacog fsoc', 'metacog ffade',
    'overreliance mreliance measures', 'overreliance offload', 'overreliance tstart', 'offload fnudge', 'deadline mlog measures', 'habit ftimer', 'habit fmile', 'habit mretain measures', 'habit rq3',
    'ambiguity fnudge', 'ambiguity fmicro', 'ambiguity foutline', 'coherence fplan', 'coherence fgraph', 'coherence mquality measures', 'coherence tcoher',
    'fnudge fsoc', 'fnudge ffade', 'fnudge h2', 'fnudge mswitch', 'fguided ffade', 'fguided foutline', 'fcowork fsoc', 'fstart h1', 'fstart ffrag', 'ffrag fplan', 'fplan foutline', 'fmicro fplan', 'fgraph ffrag', 'fgraph tgraphd challenges',
    'h1 mfirst measures', 'h1 mpps measures', 'h2 mswitch measures', 'h2 mtlx measures', 'h3 mretain measures', 'h3 mpass measures', 'rq2 mreliance measures', 'rq2 mse measures', 'rq1 mlog measures', 'rq3 mretain measures', 'root mquality',
    'tpilot root', 'tpilot mfirst', 'tpilot tcontrol', 'tcontrol h1', 'tcontrol fcowork', 'tethic fcowork', 'tethic mreliance', 'tstart fnudge', 'tstart autonomy', 'tgraphd aversion', 'tcoher ffrag', 'tcoher mquality',
  ];

  const PARAGRAPHS = [
    'Why starting is the hard part of writing',
    'Procrastination as task aversion and mood repair',
    'Non-linear composition: entering anywhere',
    'AI guidance as a scaffold, not a replacement',
    'Study design: linear vs non-linear conditions',
    'Fading support and lasting self-regulation',
  ];

  const GUIDED_SENTENCES = [
    'Procrastination on a writing task often begins before the first sentence, because starting feels costly in this way: …',
    'A non-linear writing system changes that cost, since a writer who can begin anywhere no longer has to …',
    'AI guidance reduces delay only when it points to one concrete next step, for example …',
    'The risk is that a writer leans on the AI to begin, so the system should fade its support once …',
    'If this works, users who write non-linearly with AI guidance should show less procrastination, which I would measure by …',
  ];

  const OUTLINE = [
    ['Why starting is the hard part', 'Delay peaks before the first sentence', 'Blank-page anxiety and fear of evaluation'],
    ['Procrastination as aversion and mood repair', 'Temporal motivation: value, delay, impulsiveness', 'Avoiding the task repairs mood in the short term'],
    ['Non-linear composition', 'Writing is already recursive (Flower & Hayes)', 'Starting anywhere lowers the cost of entry', 'Risk: fragments may lack coherence'],
    ['AI guidance as a scaffold', 'Next-step nudges reduce task ambiguity', 'Socratic prompts keep ownership with the writer', 'Risk: over-reliance on AI'],
    ['Study design', 'Non-linear + AI vs linear + AI', 'Measures: time to first sentence, task switching, procrastination scale'],
    ['Fading support and lasting change', 'Withdraw AI as sessions accumulate', 'Four-week unsupported follow-up', 'Implications for writing tools'],
  ];

  function outline() {
    return {
      text: NODES[0][3],
      children: OUTLINE.map(([text, ...points]) => ({ text, children: points.map((point) => ({ text: point, children: [] })) })),
    };
  }

  function graph() {
    return {
      nodes: NODES.map(([id, type, label, detail]) => ({ id, type, label, detail })),
      links: LINKS.map((entry) => {
        const [s, t, rel = 'informs'] = entry.split(' ');
        return { s, t, rel };
      }),
    };
  }

  function seed() {
    if (localStorage.getItem(SEEDED_KEY)) return;
    localStorage.setItem(SEEDED_KEY, '1');
    const now = new Date().toISOString();
    storage.savePlans([{
      id: ID,
      topic: NODES[0][3],
      deadline: '2026-12-18',
      targetWords: 3000,
      paragraphCount: PARAGRAPHS.length,
      content: '',
      savedAt: now,
      updatedAt: now,
    }, ...storage.getPlans()]);
    storage.setActivePlanId(ID);
    const sources = NODES.filter(([, type]) => type === 'study').map(([, , label, detail]) => `${label}: ${detail}`);
    localStorage.setItem(`writingpet_research_${ID}`, sources.join('\n'));
    localStorage.setItem(`writingpet_structure_${ID}`, JSON.stringify(PARAGRAPHS.map((focus) => ({ focus }))));
  }

  seed();

  return { graph, outline, guidedSentences: GUIDED_SENTENCES, isDemo: (planId) => String(planId) === String(ID) };
})();
