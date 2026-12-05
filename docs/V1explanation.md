# WritingStudio — V1 Explanation

This document describes how version 1 of WritingStudio (repo: WritingPET) is built: the screen layout, every page and panel, what each button does and where it leads, and how the pieces share data.

> **Note on "pages".** WritingStudio is a **single HTML page** (`index.html`). There is no routing and no second HTML file. What feels like a "page" is one of these:
>
> 1. **The main workspace** (editor on the right, sidebar on the left), which is always there.
> 2. **Tool panels**: eight panels that open as floating windows over the workspace, or sit docked inside the sidebar.
> 3. **Modals**: two dialogs (*Set your writing goal* and *Set countdown*).
> 4. **The AI Tutoring chat**: a pop-up chat in the bottom-right corner.
>
> When this document says a button "leads to" a page, it means it opens one of these.

---

## 1. Site map at a glance

```
index.html (single page)
│
├── LEFT SIDEBAR ───────────────────────────────────────────────
│   ├── "WritingStudio" title + ‹ chevron (hide/show navigation)
│   ├── Home ▸
│   │     ├── Cowork space ............ opens panel: Cowork space
│   │     ├── Milestones .............. opens panel: Milestones
│   │     └── Managing panel .......... opens panel: Managing panel
│   ├── Inspiration board ▸
│   │     ├── Literature research ..... opens panel: Literature research
│   │     └── Knowledge map ........... opens panel: Knowledge map
│   ├── AI tutoring ▸
│   │     ├── Article outline ......... opens panel: Article outline
│   │     ├── Task planning ........... opens panel: Task planning
│   │     └── Guided writing .......... opens panel: Guided writing
│   ├── ＋ Start new project ........... opens modal: Set your writing goal
│   ├── [Docked panels area] .......... panels dragged into the sidebar
│   └── Archive  [View/Hide] .......... list of saved projects
│
├── SIDEBAR RESIZER (drag the thin bar to resize the sidebar)
│
├── RIGHT: EDITOR PANEL ────────────────────────────────────────
│   ├── Toolbar: [⤢ Expand] [☾/☀ Theme] Project topic (click to edit)
│   ├── Session card:
│   │     ├── Progress bar + %
│   │     ├── Focus timer [Set] [Start/Pause] [Reset] ... Set opens modal: Set countdown
│   │     ├── "x / y words"
│   │     └── Deadline (split ▦) · Target · Paragraphs (split ▦)
│   └── Writing surface (one big editor, or split into sections)
│
├── FLOATING PANEL LAYER (where undocked tool panels float)
├── [✦ AI Tutoring] launcher (bottom-right) → AI Tutoring chat
├── MODAL: Set your writing goal (+ AI writing guide + workbench)
└── MODAL: Set countdown
```

---

## 2. Files and what they do

All scripts are plain `<script>` tags (no bundler, no modules). Each file defines one global object or runs one self-contained block. Load order matters because later files use globals from earlier ones.

| Load order | File | Global it defines | Responsibility |
|---|---|---|---|
| `<head>` | `js/theme.js` | (IIFE) | Applies the saved light/dark theme before first paint; wires the theme button. |
| 1 | `js/storage.js` | `storage`, `countWords`, `STICKER_TOKEN` | Reads/writes projects ("plans") in `localStorage`; counts words while ignoring stickers. |
| 2 | `js/demo-project.js` | `demoProject` | Seeds a sample research project once, with a full knowledge graph, outline and guided sentences. |
| 3 | `js/plan.js` | `planModule` | Older plan-state helper. **Loaded but no longer used** by anything. |
| 4 | `js/archive.js` | `archiveModule` | Draws the Archive list in the sidebar. |
| 5 | `js/archive-actions.js` | `archiveActions` | Click/double-click handling in the Archive (open, duplicate, rename, delete). |
| 6 | `js/plan-details.js` | `planDetails` | Click-to-edit for topic, deadline, target and paragraphs in the editor header. |
| 7 | `js/text-measure.js` | `textMeasure` | Measures where text lines sit inside a textarea (used for sticker drop positions). |
| 8 | `js/writing-space.js` | `writingSpace` | One writing area made of textareas with stickers between them. |
| 9 | `js/writing-sections.js` | `writingSections` | Splits the editor into sections by deadline days or by paragraphs, and merges them back. |
| 10 | `js/countdown.js` | `countdownModule` | The focus timer and its *Set countdown* modal. |
| 11 | `js/editor-view.js` | (IIFE) | Expand button / focus mode (hides the sidebar). |
| 12 | `js/background-research.js` | `backgroundResearchPage` | **Literature research** panel. |
| 13 | `js/inspiration-board.js` | `inspirationBoardPage` | **Knowledge map** panel (wraps the graph and adds the Notes tab). |
| 14 | `js/cowriter.js` | `cowriterPage` | **Cowork space** panel (teams). |
| 15 | `js/tutoring-pages.js` | `taskPlanningPage`, `guidedWritingPage` | **Task planning** and **Guided writing** panels. |
| 16 | `js/article-outline.js` | `articleOutlinePage` | **Article outline** panel (editable tree). |
| 17 | `js/segment-bar.js` | `segmentBar` | Progress bar made of separate pieces (used by Tasks and Managing panel). |
| 18 | `js/workbench.js` | `workbench` | Paragraph plan + "Map of thoughts"; the **Managing panel**; the workbench shown inside the setup modal. |
| 19 | `js/force-layout.js` | `forceLayout` | Physics layout for the knowledge graph. |
| 20 | `js/knowledge-graph.js` | `knowledgeGraph` | Interactive graph: Graph / Table views, search, filters, inspector. |
| 21 | `js/floating-panels.js` | `floatingPanels` | Opens, moves, resizes, docks, maximizes and closes tool panels. |
| 22 | `js/stickers.js` | `stickers` | Turns selected source text into coloured stickers you can drop into the writing. |
| 23 | `js/tool-pages.js` | (IIFE) | Registers the 8 panels and connects every `data-tool-page` button to them. Also defines the **Milestones** panel inline. |
| 24 | `js/sidebar-resize.js` | (IIFE) | Drag/keyboard resizing of the sidebar. |
| 25 | `js/ai-tutoring.js` | (IIFE) | The bottom-right AI Tutoring chat. |
| 26 | `js/app.js` | (globals) | Main controller: loads/saves the active project, the setup modal, navigation menus, archive, drag-and-drop into writing. |
| — | `style.css` | — | All styling, including light/dark tokens, focus mode, docked vs floating panels, and responsive rules. |
| — | `script.js` | — | **Legacy, not loaded** by `index.html`. An early version of the setup modal logic. Safe to delete. |

---

## 3. The main workspace

### 3.1 Layout

`.app-shell` is a three-column CSS grid:

| Column | Element | Width |
|---|---|---|
| 1 | `.sidebar` | `--sidebar-width` (default 220px, user-resizable 170–420px) |
| 2 | `#sidebarResizer` | 5px drag handle |
| 3 | `.editor-panel` | rest of the screen |

Responsive behaviour:
- **≤ 760px**: the setup modal's columns stack vertically.
- **≤ 560px**: the sidebar and resizer are hidden; only the editor shows.
- **Focus mode** (see 3.3): same as above, but turned on manually.

### 3.2 Sidebar

#### Title row
| Control | What it does | Leads to |
|---|---|---|
| **‹ chevron** (`#navCollapseBtn`) | Hides/shows the whole navigation list (Home, Inspiration board, AI tutoring, Start new project). Remembered in `writingpet_nav_collapsed`. | Stays on the same screen |

#### Main navigation
The three group buttons are **accordions**: clicking one only opens or closes its sub-menu. They don't open a page by themselves.

| Button | Click behaviour | Sub-buttons → where they lead |
|---|---|---|
| **Home** (`#homeBtn`) | Opens/closes the Home sub-menu. Also turns off focus mode. | **Cowork space** → Cowork space panel · **Milestones** → Milestones panel · **Managing panel** → Managing panel |
| **Inspiration board** (`#inspirationBtn`) | Opens/closes its sub-menu. | **Literature research** → Literature research panel · **Knowledge map** → Knowledge map panel |
| **AI tutoring** (`#aiTutoringBtn`) | Opens/closes its sub-menu. | **Article outline** → Article outline panel · **Task planning** → Task planning panel · **Guided writing** → Guided writing panel |
| **＋ Start new project** (`#startWritingBtn`) | Opens the setup modal. | **Set your writing goal** modal (section 5.1) |

Every sub-button carries a `data-tool-page="<name>"` attribute. `tool-pages.js` attaches `floatingPanels.open(name)` to all of them. While a panel is open, its sub-button gets `aria-expanded="true"`.

What clicking a sub-button does:
- **Panel not open yet** → a new floating panel appears to the right of the sidebar. Each further panel is offset 26px down and right so they cascade.
- **Panel already floating** → it comes to the front.
- **Panel docked in the sidebar** → it expands (if it was hidden) and scrolls into view.

#### Docked panels area (`#dockedPanels`)
Empty by default. Any tool panel dragged onto the sidebar, or docked with its dock button, appears here stacked vertically. Which panels are docked, whether each is collapsed, and its height are saved in `writingpet_docked_panels`, and come back docked on the next visit.

#### Archive
| Control | What it does |
|---|---|
| **View / Hide** (`#toggleArchiveBtn`) | Shows or hides the saved-project list. The label switches between *View* and *Hide*. |
| **Single-click a project** | Loads that project into the editor. It becomes the active project. |
| **Double-click a project** | Shows its action row: **Duplicate · Rename · Delete**. |
| **Duplicate** | Copies the project as "*Topic* (Copy)" and opens the copy. |
| **Rename** | Opens a browser prompt. The new name is saved (max 80 characters). |
| **Delete** | Asks for confirmation, then deletes. If it was the open project, the next project opens, or the editor clears if none are left. |

Each row shows the topic, last-saved date, and word count (stickers not counted). The open project is marked with `aria-current="true"`.

### 3.3 Editor panel

#### Toolbar
| Control | What it does |
|---|---|
| **⤢ Expand** (`#toggleEditorViewBtn`) | Turns on **focus mode**: the sidebar and resizer disappear and the editor fills the window. Click again or press **Esc** to bring the sidebar back. |
| **☾ / ☀ Theme** (`#themeToggleBtn`) | Switches dark/light mode. Saved in `writingpet_theme`. On a first visit it follows the system setting. |
| **Topic** (`#topicValue`) | Click to rename the current project inline. **Enter** saves, **Esc** cancels. |

#### Session card
| Element | Behaviour |
|---|---|
| **Progress bar + %** | Words written ÷ target words, capped at 100%. Updates on every keystroke. |
| **Focus timer → Set** | Opens the **Set countdown** modal (section 5.2). |
| **Focus timer → Start / Pause** | Starts or pauses the countdown. The label switches. The timer keeps running across page reloads because it stores an end time. |
| **Focus timer → Reset** | Puts the timer back to its full length. |
| **"x / y words"** | Live word count against the target. |
| **Deadline** value | Click to edit (date picker). |
| **Target** value | Click to edit (number > 0). |
| **Paragraphs** value | Click to edit (whole number 1–20). |
| **▦ split icon next to Deadline** | Splits the editor into one section per day left until the deadline (`d1`, `d2`, …). Click again to merge back into one editor. |
| **▦ split icon next to Paragraphs** | Splits the editor into one section per planned paragraph (`p1`, `p2`, …). Click again to merge back. |

Inline edits are handled by `plan-details.js`. They only work while a project is open, and invalid values are ignored. Changing the deadline or paragraph count while the editor is split changes the number of sections. If sections are removed, their text is merged into the last remaining section, so nothing is lost.

#### Writing surface
- **Plain mode** (default): one big editor (`#plainSpace`).
- **Split mode**: a grid of section cards (`#writingSections`). The layout picks a row/column arrangement that keeps the cards close to a 1.35:1 shape. Each card has a label (`p1`, `d3`, …) and its own **⤢ expand** button, which shows that one section across the whole writing area. Click it again to show all sections.
- Sections that hold stickers get more space than their neighbours.
- **Auto-save**: every change saves the active project to `localStorage` and refreshes the Archive and progress display. There is no Save button.
- **Writing time**: time spent with the cursor in the editor is added to a per-month total, which the **Milestones** panel shows.
- **Drop target**: text dragged from a panel (a graph node title, a paragraph-plan row, a mind-map thought, selected source text) can be dropped here. It becomes a sticker or is appended as text.

---

## 4. Tool panels

### 4.1 How every panel behaves (`floating-panels.js`)

All eight panels share the same frame. Which header buttons you see depends on whether the panel is floating or docked:

| Button | Visible when | What it does |
|---|---|---|
| **Dock** (▯ icon) | Floating | Moves the panel into the sidebar's docked area. |
| **Maximize / Restore** (⤢ / ⤡) | Floating | Fills the whole window, or goes back to the previous size. |
| **Close** (×) | Floating | Removes the panel. Its sub-button in the nav goes back to `aria-expanded="false"`. |
| **Float** (↗ icon) | Docked | Pulls the panel out of the sidebar into a floating window. |
| **Hide / Show** | Docked | Collapses or expands the docked panel's body. |

Direct manipulation:
- **Drag the header** to move a floating panel. Drop it **over the sidebar** to dock it (the sidebar highlights while you hover). Dragging a docked panel's header **out of the sidebar** turns it back into a floating panel.
- **Drag any edge or corner** of a floating panel to resize it (minimum 180 × 120px).
- **Drag the bar under a docked panel** (or use ↑/↓ keys on it) to change its height (80–1200px).
- Clicking a panel brings it to the front.

> A **docked** panel has no Close button. To close it, click **Float** first, then **×**.

**Project picker.** Three panels are tied to a project: **Literature research**, **Knowledge map** and **Cowork space**. They show a **Project** dropdown under the header:
- *Open project: …* (default) follows whichever project is open in the editor.
- Picking a specific project pins the panel to that project even after you switch projects in the editor. The choice is saved in `writingpet_panel_projects`. If the pinned project is deleted, the panel goes back to following the open project.

**Keeping panels in sync.** When the open project changes, or its word count or details change, open panels redraw:
- *Live* panels (Cowork space, Milestones, Managing panel) redraw on every change.
- Other panels redraw only when their project changes.

### 4.2 Home → Cowork space (`cowriter.js`)
A local team view. Teams are stored only in this browser (`writingpet_teams`); there are no real accounts or invites.

| State / control | What happens |
|---|---|
| **No team yet** → **Create team** | Shows an inline name form → **Create** (saves the team, with you as the first member) or **Cancel**. |
| **Group dropdown** (in the panel header) | Switches between your teams. |
| **＋ New team** | Opens the create form again. |
| **Delete** | Deletes the current team after confirmation. |
| **Invite a friend… → Invite** | Adds a member by name or email. On the demo project, invited friends get sample word counts. On other projects they show as "· Invited" with 0 words. |
| **× next to a member** | Removes that member. You can't remove yourself. |
| **Team progress** | A total bar (everyone's words ÷ target × number of members) plus a bar per member. Your own count updates live from the editor. |
| **Share progress** | Opens a note box with a snapshot ("You'll share: N words · X% of your target") → **Share** posts it to the team feed, **Cancel** closes the box. |

### 4.3 Home → Milestones (inline in `tool-pages.js`)
Read-only. Shows **hours of writing this month**: time the cursor spent in the editor, read from `writingpet_month_hours_<year>_<month>`. The bar's goal is 20 hours per month.

### 4.4 Home → Managing panel (`workbench.managingPage`)
A project overview:
- **Heading**: the current topic.
- **Goal line**: "Writing goal complete · *k* of *n* paragraphs · *x*%".
- **Segment bar**: one piece per planned paragraph. A piece fills in when its share of the target word count is written. In paragraph-split mode each section is checked on its own. Otherwise paragraphs are filled in order from the running total.
- **Paragraph plan** (the same component as in the setup modal):
  - one row per paragraph, with a text box ("What will paragraph N contain?") and a **weight slider**. Weights always total 100%; moving one slider rebalances the others.
  - **drag a row by its grip (⠿)** onto another row to reorder. Rows renumber automatically.
  - **drag a row into the editor** to insert its focus text.
  - **Reset** returns to the default weights: opening and closing paragraphs count half as much as body paragraphs.
  - saved per project in `writingpet_structure_<projectId>`.

### 4.5 Inspiration board → Literature research (`background-research.js`)
- **Research notes** text area, saved per project (`writingpet_research_<projectId>`).
- **↑ Import text**: pick one or more `.txt` / `.md` files. Each is appended under a `## filename` heading.
- **Selecting text here** brings up the sticker pop-up (section 6).
- For the demo project this is pre-filled with the study citations.

### 4.6 Inspiration board → Knowledge map (`inspiration-board.js` + `knowledge-graph.js`)
A toolbar with three tabs:

**Graph tab** (default)
| Control | What it does |
|---|---|
| **Search…** | Dims nodes that don't match. **Enter** jumps to and selects the first match. |
| **Display** | Opens sliders: **Repel**, **Link distance**, **Label density**, plus **Re-run layout**. Settings are saved in `writingpet_graph_settings`. |
| **＋ Thought** | Prompts for text, adds a *Thought* node linked to the selected node (or to the root), and selects it. |
| **+ / − / ⤢** | Zoom in, zoom out, fit the graph to the view. Mouse wheel zooms; dragging the background pans. |
| **Drag a node** | Moves it. The layout reacts, and the position is saved. |
| **Click a node** | Opens the **inspector** (click it again to close). |
| **Double-click a node** | Opens the sticker pop-up for that node. |
| **Legend** (bottom) | One toggle per type: Question (hexagon), Theory, Study (square), Feature (diamond), Concept, Measure (triangle), Thought. Click to hide or show that type. A dashed line means a "challenges" link. |

**Inspector** (opens on the selected node)
- Type and link count, **×** to close.
- **Title**: drag it into the editor to insert the label.
- Detail text and an **Add a note…** box (saved with the node).
- **Local graph**: Off / 1 / 2 / 3 hops. Shows only nodes within that many links of the selected node.
- **Insert into writing**: appends the label to the editor.
- **Delete**: only for *Thought* nodes, after confirmation.
- **Connections** list: click one to select and fly to that node.

**Table tab**
- Columns: **Name · Type · Links · Detail**. Click a header to sort; click again to reverse.
- **↗** next to a name → switches to the Graph tab, then selects and flies to that node.
- Focus a name and press **Enter**, or select its text → sticker pop-up.

**Notes tab**: *References and notes*
- A notes text area, plus **↑ Import files** (images, `.txt`, `.md`). Pasting an image into the notes also imports it.
- Images appear in a grid under the notes; **×** removes one. If browser storage fills up, a warning appears.
- Selecting text in the notes → sticker pop-up.

Where the graph's data comes from:
- New project → a starter graph: a root *Question* node (follows the project topic) plus one *Thought* node for each thought captured in the setup modal's Map of thoughts.
- Demo project → the full ~100-node research graph from `demo-project.js`.
- Saved per project in `writingpet_map_<projectId>`; board notes and images in `writingpet_board_<projectId>`.

### 4.7 AI tutoring → Article outline (`article-outline.js`)
An editable top-down tree. The thesis is at the top, main points spread across, and sub-points hang below.

| Interaction | Result |
|---|---|
| Click a box | Edit its text. |
| **Enter** | Adds a sibling point after it. |
| **Tab** | Adds a child point under it. |
| **Backspace** in an empty box | Deletes it. |
| **Esc** | Stops editing. |
| Hover **+** | Adds a child point. |
| Hover **×** | Deletes the point (asks first if it has children). |
| **− / + / Fit** | Zoom (40%–140%) or fit the tree into the panel. |
| Drag the empty background | Pans. |
| Select text / double-click a box | Sticker pop-up. |

First tree for a project: the demo outline for the demo project. Otherwise it's built from the plan: topic, then "Opening…", "Point…" ×(n−2), "Closing…". Saved in `writingpet_outline_map_<projectId>`.

### 4.8 AI tutoring → Task planning (`tutoring-pages.js`)
- **Suggest from my plan** adds standard tasks that aren't already in the list: Collect sources · Outline *n* paragraphs · Draft *n* paragraphs (≈ words each) · Revise the argument · Final read before *deadline*.
- **Add a task… → Add** adds a custom task.
- **Checkbox** marks a task done; **×** removes it.
- A segment bar shows "*k* of *n* tasks done".
- Saved per project in `writingpet_tasks_<projectId>`.

### 4.9 AI tutoring → Guided writing (`tutoring-pages.js`)
- Shows one guiding prompt at a time, with a counter (e.g. **2/5**) and a text box for your answer.
- **↻ refresh** moves to the next prompt (it loops back to the first). Each prompt keeps its own answer.
- Normal projects get 5 generic questions; the demo project gets 5 sentence starters about the research topic.
- Selecting text in the answer box → sticker pop-up.
- Saved per project in `writingpet_guided_<projectId>`.

---

## 5. Modals

### 5.1 Set your writing goal (`#setupModal`)
**Opened by:** *＋ Start new project* in the sidebar.
**Closed by:** **×**, or clicking the dark backdrop.

It has two columns.

**Left: goal form**
| Field | Rules |
|---|---|
| Writing topic | required, max 80 characters |
| Deadline | required date |
| Target words | required, min 100, step 50 |
| Paragraphs | required, 1–20 |

**Create writing space** →
1. Creates a new project and puts it at the top of the Archive.
2. Builds its starter knowledge graph from the captured thoughts, then clears those thoughts.
3. Loads the new project into the editor (it becomes the active project).
4. Closes the modal and puts the cursor in the editor.

**Right: AI writing guide**
- **Current thought & difficulties** and **Literature source** text boxes.
- **Generate guiding sticker** →
  1. Shows a guidance note built from what you typed, e.g. "Follow this thread: … Connect it to …". This is a template, not a real AI call.
  2. Widens the modal and shows **Workbench · 01, Structure & inspiration** underneath, with two parts:
     - **Paragraph plan**: the same component as the Managing panel. It edits the plan of the *currently active* project, so before any project exists it says "Set a goal to sketch your paragraphs."
     - **Map of thoughts**: a small mind map. Your thought is added as a node; **＋ Thought** adds more; nodes can be dragged into the editor.
  3. When you then click **Create writing space**, these thoughts become the *Thought* nodes of the new project's Knowledge map.

Opening or closing the modal removes the workbench and narrows the modal again.

### 5.2 Set countdown (`#countdownModal`)
**Opened by:** *Set* on the focus timer. **Closed by:** **×** or clicking the backdrop.
**Minutes** field (1–600, default 25) → **Set time** saves the new length, stops the timer and resets it.

---

## 6. Stickers (cross-panel feature)

Stickers are how source material moves from the panels into the writing.

**Where you can make one:** select text in any of these:
- Literature research notes
- Knowledge map **Notes** tab
- Guided writing answer box
- Article outline boxes
- Knowledge map table, inspector title or detail

You can also double-click a graph node or an outline box.

**The pop-up shows:**
- A **chip** with the text. Drag it into the editor: a blue line shows where it will land.
- **6 colour swatches** (yellow, orange, pink, purple, blue, green). Your last choice is remembered.
- **Insert**: places the sticker at the last cursor position in the editor.

**Once a sticker is in the writing:**
- Click it to reopen the pop-up (recolour, or **Delete**).
- Drag it to move it.
- **×**, or **Backspace/Delete** while it's focused, removes it.
- Each sticker shows its source label (e.g. "Knowledge map").
- Stickers are saved inside the text as special tokens, so they survive splitting and merging sections.
- They **don't count toward the word count**, because they are source material, not your own words.

You can also drag highlighted text straight into the editor without using the pop-up.

---

## 7. AI Tutoring chat (`ai-tutoring.js`)
- **✦ AI Tutoring** (bottom-right launcher) → opens the chat panel. The launcher hides while the panel is open.
- **Hide**, or **Esc** → closes the panel.
- Type a message and press **Enter** (Shift+Enter for a new line) or **↑** to send.
- **Prototype only**: every message gets the same fixed Socratic reply. No AI service is called (the panel says "Tutoring responses are a local prototype").

> Don't confuse this with the **AI tutoring** sidebar menu. That menu opens the Outline / Tasks / Guided writing panels. This chat is a separate pop-up.

---

## 8. Navigation flow: "click this → you get that"

| Starting point | Click / action | Result |
|---|---|---|
| Sidebar | **Home** | Shows Cowork space / Milestones / Managing panel buttons |
| Sidebar | **Inspiration board** | Shows Literature research / Knowledge map buttons |
| Sidebar | **AI tutoring** | Shows Article outline / Task planning / Guided writing buttons |
| Sidebar | Any sub-button | Opens or brings forward that **tool panel** |
| Sidebar | **＋ Start new project** | **Set your writing goal** modal |
| Setup modal | **Generate guiding sticker** | Guide note + Workbench (Paragraph plan, Map of thoughts) |
| Setup modal | **Create writing space** | New project loaded in editor; modal closes |
| Setup modal | **×** / backdrop | Modal closes, nothing created |
| Sidebar | **‹ chevron** | Navigation list hides/shows |
| Sidebar | Archive **View** | Project list shows |
| Archive | Click project | That project loads in the editor |
| Archive | Double-click project | Duplicate / Rename / Delete appear |
| Editor toolbar | **⤢** | Focus mode (sidebar hidden); **⤢** or **Esc** returns |
| Editor toolbar | **☾/☀** | Dark/light theme |
| Editor header | Topic / Deadline / Target / Paragraphs | Inline editor for that value |
| Editor header | **▦** by Deadline | Editor split into day sections (`d1…dN`) |
| Editor header | **▦** by Paragraphs | Editor split into paragraph sections (`p1…pN`) |
| Section card | **⤢** | That section fills the writing area |
| Focus timer | **Set** | **Set countdown** modal |
| Any floating panel | **Dock** / drag onto sidebar | Panel moves into the sidebar |
| Any docked panel | **Float** / drag out | Panel floats again |
| Knowledge map | **Table** → **↗** | Back to Graph tab, node selected |
| Knowledge map | **Notes** | References & notes + image grid |
| Graph node | Click | Inspector; **Insert into writing** appends to editor |
| Any source text | Select | Sticker pop-up → **Insert** or drag into editor |
| Bottom-right | **✦ AI Tutoring** | Chat panel; **Hide** closes |

---

## 9. Typical user journey

1. **First visit**: the demo project ("Can user reduce procrastination behaviour…") is created and opened automatically, so every panel has content to explore. It is only created once; deleting it from the Archive is permanent.
2. **Start new project** → write a thought and a source in the AI writing guide → **Generate guiding sticker** → add more thoughts on the Map of thoughts → fill in the goal → **Create writing space**.
3. Open **Knowledge map**: the thoughts from step 2 are now nodes around your question. Add more, import references, and arrange the graph.
4. Open **Article outline** and **Managing panel** to shape the paragraphs and their weights.
5. Click **▦ Paragraphs** to write each paragraph in its own section, in any order.
6. Select passages in research, notes or the outline → drop them into a section as **stickers**.
7. Use the **Focus timer**, watch **Progress**, tick off **Task planning**, check **Milestones**, and share progress in **Cowork space**.
8. Switch projects at any time from the **Archive**. Panels follow the open project unless they are pinned to another one.

---

## 10. Data storage

Everything is saved in the browser's `localStorage`. There is no server: clearing site data deletes all projects, and data doesn't sync between browsers or devices.

| Key | Contents |
|---|---|
| `writingpet_plans` | Array of all projects: `{ id, topic, deadline, targetWords, paragraphCount, content, sectionsMode, sections, savedAt, updatedAt }` |
| `writingpet_active_plan` | ID of the open project |
| `writingpet_demo_seeded` | Set once the demo project has been created |
| `writingpet_structure_<id>` | Paragraph plan rows `{ focus, weight }` |
| `writingpet_map_<id>` | Knowledge graph nodes (with positions and notes) and links |
| `writingpet_board_<id>` | Knowledge map Notes tab text + images (base64) |
| `writingpet_research_<id>` | Literature research notes |
| `writingpet_outline_map_<id>` | Article outline tree |
| `writingpet_tasks_<id>` | Task list |
| `writingpet_guided_<id>` | Guided writing step + answers |
| `writingpet_knowledge_map` | Setup-modal Map of thoughts (cleared when a project is created) |
| `writingpet_teams` | Cowork teams, members, shared notes |
| `writingpet_month_hours_<y>_<m>` | Writing hours for that month |
| `writingpet_countdown` | Timer length, time left, end time |
| `writingpet_docked_panels` | Which panels are docked, collapsed state, height |
| `writingpet_panel_projects` | Panels pinned to a specific project |
| `writingpet_graph_settings` | Graph repel / distance / label density |
| `writingpet_sticker_color` | Last sticker colour |
| `writingpet_sidebar_width` | Sidebar width |
| `writingpet_nav_collapsed` | Whether the navigation list is hidden |
| `writingpet_theme` | `light` or `dark` |

---

## 11. Known V1 limitations and loose ends

- **AI is simulated.** The guiding sticker, the AI Tutoring chat replies, Guided writing prompts and task suggestions are all fixed templates.
- **Cowork space is local only.** Invites go nowhere; teammates' word counts are 0, or samples on the demo project.
- **The setup modal's Paragraph plan** edits the *currently open* project, not the one being created.
- **Docked panels have no Close button.** You have to Float them first.
- **Home** also turns off focus mode, but the sidebar is hidden in focus mode, so in practice only **⤢** or **Esc** leave it.
- **Dead code:** `script.js` (not loaded), `js/plan.js` (`planModule` is never used), and a listener for a non-existent `#openGuideBtn` in `app.js`.
- **Storage limit:** images in the Knowledge map Notes tab are stored as base64 and can fill `localStorage`. A warning appears when that happens.
