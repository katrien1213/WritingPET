# 任务：WritingStudio（WritingPET）V2 重构：合并结构功能 + 隐藏部分功能

## 背景
本项目是单页 HTML 写作工具，结构见仓库中的 V1 说明文档（如果没有，请先通读 index.html、js/ 和 style.css）。
新版本的研究定位是：**支持新手写作者在起草阶段的非线性写作，让结构和正文共同演化，并配合逐渐撤除的支架。**
本次只做三件事：① 保存 V1 版本，方便回退；② 隐藏部分功能（不删除）；③ 合并重复的结构功能。新功能（偏差检测、支架撤除规则、停车场、段落变体等）不在本次范围内。

## 第 0 步：保存 V1，必须最先做
1. 如果还不是 git 仓库，先 `git init`，再把当前所有文件提交为 "V1 baseline"。
2. 如果已经是 git 仓库：确认工作区干净；有未提交的改动就先提交为 "V1 final"。
3. 给这个提交打标签 `v1`，然后新建并切换到分支 `v2-redesign`。之后所有改动都只在这个分支上进行。
4. 每完成下面的一个步骤就单独 commit 一次，commit message 写清楚是哪一步，方便我逐步回退。
5. 不要 force push，不要改写 v1 之前的历史。

## 第 1 步：功能开关（feature flags）
新建 `js/features.js`，在 storage.js 之前加载，定义全局对象：

    const FEATURES = {
      cowork: false,          // Home → Cowork space
      milestones: false,      // Home → Milestones
      deadlineSplit: false,   // Deadline 旁的 ▦ 按天拆分
      taskPlanning: false,    // AI tutoring → Task planning
      tutoringChat: false,    // 右下角 ✦ AI Tutoring 聊天
      focusTimer: false,      // 计时器 + Set countdown 弹窗
      legacyPanels: false     // true 时恢复 V1 的旧面板入口（Article outline / Managing panel / Literature research / Guided writing），用于对照和回退
    };

要求：
- 关闭的功能：不渲染入口按钮，不初始化，也不绑定快捷键（比如 Esc 不能再打开或关闭聊天）。**代码文件和 localStorage 数据一律保留。**
- 把开关改成 true，就能完整恢复该功能的 V1 行为。
- 如果某个已停靠的面板被隐藏了，`writingpet_docked_panels` 里对应的记录要被跳过，但不要删掉。
- **浮动 / 停靠 / 最大化 窗口系统（floating-panels.js）保持不变**，新面板也接入这套系统。

## 第 2 步：统一的段落数据模型
新建 `js/paragraphs.js`，定义全局 `paragraphStore`，按项目把数据存到新的 key `writingpet_paragraphs_<projectId>`：

    {
      thesis: string,
      paragraphs: [{
        id, intent, points: [string], text, weight,
        status: "empty" | "idea" | "rough" | "drafted" | "revised",
        statusManual: boolean,
        evidence: [{ source, refId, label, color }],
        scaffoldLevel: 3 | 2 | 1 | 0
      }]
    }

迁移规则（必须是非破坏性的：只读旧 key，绝不修改或删除旧 key）：
- 第一次打开项目、且新 key 不存在时，按下面的方式合并生成：
  - `writingpet_structure_<id>` 的 { focus, weight } → intent、weight
  - `writingpet_outline_map_<id>` 的树 → thesis，以及每个主要观点下的子观点（points）
  - 项目的 content / sections（p1…pN）→ 每段的 text；deadline 模式（d1…dN）或纯文本模式下，按空行把正文切分到各段
- 三者的段落数量对不上时，以 paragraphCount 为准，多出来的内容并入最后一段，不能丢失任何文字。
- status 默认根据字数和该段应得的字数（target × weight）自动推断；用户手动改过（statusManual = true）就不再自动覆盖。
- scaffoldLevel 默认为 3，本次只提供手动切换，不做自动撤除。
- 编辑器的项目字数和自动保存要继续正常工作；项目的 content 字段要同步写回（各段拼接），保证 Archive 和字数统计不受影响。
- demo 项目也要正确迁移。

## 第 3 步：合并 → 结构面板（Structure）
合并以下功能：Article outline + Paragraph plan + Managing panel + Paragraphs ▦ split。
- 新增工具面板 `structure`，接入 floatingPanels，并可以在侧栏停靠。
- 面板顶部显示 thesis，可以编辑。
- 面板内有两种视图可切换：
  - **列表视图**（默认）：每段一张卡片，显示编号、intent（可编辑）、weight 滑块（沿用原来的“总和 100% 自动重新分配”逻辑）、status 色块（点击可手动修改）、字数，以及证据数量。可以拖动抓手排序；也可以把卡片拖进编辑器插入 intent，沿用原有行为。
  - **树视图**：复用 article-outline.js 的树交互，但数据读写改为 paragraphStore（thesis → 段落 intent → points）。
- 编辑器默认使用段落分区模式，每个分区对应一个 paragraph。分区卡片的标题显示 `P{n} · intent`，原来的 ⤢ 展开单段功能保留。
- 联动：
  - 点击结构面板的卡片 → 编辑器滚动到并聚焦该段
  - 在结构面板里排序 → 编辑器分区顺序同步变化
  - 增加或删除段落 → 两边同步；删除有正文的段落前要确认，正文并入上一段
- Paragraphs ▦ 按钮改为“全部段落 / 单段专注”切换，不再需要合并回一个大编辑器。（deadlineSplit 关闭时，Deadline 旁的 ▦ 隐藏。）
- 结构面板取代旧的 Article outline、Managing panel 入口（legacyPanels = true 时旧入口重新出现）。

## 第 4 步：合并 → 素材板（Sources & Ideas）
合并以下功能：Literature research + Knowledge map（含 Notes tab）。
- 在 knowledge map 面板的基础上改造为 `sources` 面板，三个标签页：Graph / Table / Notes。
- Notes 标签合并“研究笔记”和“board notes”：存到新 key `writingpet_sources_notes_<id>`；初始值 = 研究笔记 + 分隔线 + board notes。旧 key 不动。
- 导入功能统一支持 .txt / .md / 图片；粘贴图片仍然可用；存储空间不足的提示保留。
- 原来的项目选择器（Project 下拉，固定到某个项目）保留在这个面板上。

## 第 5 步：合并 → 段落教练（Coach）
合并以下功能：Guided writing + 开场弹窗里的 AI writing guide（+ 被隐藏的聊天）。
- 新增 `coach` 面板，内容跟随编辑器当前光标所在的段落。
- 按该段的 scaffoldLevel 显示：
  - L3：引导问题 + 句子开头 + “先写 intent 再写正文”的提示
  - L2：只显示引导问题，可折叠
  - L1：只显示这段缺什么（例如没有 intent、没有证据）
  - L0：不显示任何提示
- 面板里有“要更多提示”按钮，可以临时提高一级，并且要记录次数（存进 `writingpet_coach_log_<id>`，供以后分析）。
- 提示内容暂时继续用模板，不调用真实 AI。但请把生成逻辑封装成 `coach.getPrompts(paragraph, level)`，之后好替换成 LLM。
- 原 Guided writing 中已经写下的回答迁移到对应段落的提示历史里显示，旧 key 不动。

## 第 6 步：合并 → 结构进度条 + 轻量开场 + 证据链接
- **进度条**：会话卡片里的进度条 + 字数 + segment bar 合并为一条“每段一格”的进度条，颜色表示 status，悬停显示 intent 和字数，点击跳到该段。总字数用小字保留。
- **开场弹窗**：只需要填 主题（必填）、初始想法（可选，仍会变成 Thought 节点）、段落数（必填）；deadline 和 target 放进“更多设置”折叠区，变成可选。创建时生成初始段落卡片（Opening / Point… / Closing），intent 留空等用户填写。旧弹窗里的 workbench 去掉。
- **证据链接**：贴纸插入某段时，往该段的 evidence[] 追加 { source, refId, label, color }（来自图谱节点时 refId 用节点 id）。删除贴纸时同步移除。在知识图谱 inspector 里增加“被引用于：P2、P4”，点击跳到该段。贴纸在文本里的 token 格式保持兼容。

## 第 7 步：侧栏导航
- Home：结构（Structure）
- Inspiration board：素材板（Sources & Ideas）
- AI tutoring：段落教练（Coach）
- 被隐藏的入口不显示；legacyPanels = true 时旧入口恢复。
- 已经停靠的旧面板 id（outline / managing / research / guided 等）在 legacyPanels = false 时自动跳过，不报错。

## 约束
- 保持现有技术栈：纯 `<script>` 全局对象，不引入打包工具或框架，不新增外部依赖。在 index.html 中按依赖顺序插入新文件。
- 不删除任何现有 JS 文件、localStorage key 或数据。被取代的旧模块保留，只是不再挂载入口。
- 深色和浅色主题、侧栏缩放、自动保存、Archive（打开、复制、重命名、删除）、贴纸拖放必须继续正常工作。复制项目时要连同新 key 一起复制，删除项目时新 key 也一并清理。
- 不确定 V1 某个行为时，以保留原行为为准，并在最后的总结里列出来。

## 工作方式
1. **先只读代码，不要修改。** 给我一份实施计划：涉及的文件、新增的文件、数据迁移细节、可能有风险的地方（尤其是 writing-sections.js 和贴纸 token 的兼容性）。等我确认后再开始。
2. 按第 0 到第 7 步依次实施，每步一个 commit。
3. 每一步完成后，给出手动测试清单，并自己跑一遍能跑的检查（比如在浏览器控制台确认没有报错）。重点测：demo 项目、新建项目、V1 留下的旧项目、切换项目、刷新页面后的状态恢复。
4. 最后新写一份 `docs/V2-explanation.md`，说明新结构、功能开关、新旧 localStorage key 的对照表，以及如何回退。