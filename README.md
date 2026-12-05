# WritingStudio (WritingPET)

**Try it:** https://katrien1213.github.io/WritingPET/

WritingStudio is a writing tool for novice writers, for the drafting stage. It supports non-linear writing: you can work on any paragraph in any order, the structure and the text develop together, and the guidance (scaffolding) fades as you become more confident.

It runs entirely in your browser. There is no account, no server and nothing to install. Your writing is saved in your own browser (localStorage) and is never sent anywhere.

## What you can do

- **Plan a project.** Set a title, a word target and a deadline. The essay is split into paragraphs, each with an intent ("what this paragraph does") and its own word target.
- **Write paragraph by paragraph.** Click a segment of the progress bar to show just that paragraph; **Overview** stacks every paragraph on one scrolling page.
- **Collect material.** The *Sources & Ideas* panel holds notes and a knowledge map. Select text or double-click a node to make a sticker, then drag it into a paragraph as evidence.
- **See the structure.** The *Structure* panel lists the paragraphs with their weights, status and evidence, as a list or as a tree.
- **Get coaching.** The *Coach* panel gives hints that match each paragraph's scaffold level (L3 → L0). Support is gradually withdrawn as the writer progresses.
- **Lead** (AI tutoring → Lead): *AI brief* drafts an outline (thesis, questions, what each paragraph covers); *AI todo* drafts four steps (literature, core argument, first draft, revision) paced to the deadline. Both are templates for now.
- **Canvas mode** (File → Canvas mode): every paragraph becomes a glass card on a canvas you can pan and zoom.
  - A dashed line shows the reading order.
  - Drop material into a card to adopt it as evidence, or onto empty space to keep it as a candidate.
  - Double-click empty space to write a note in a sticker colour.
  - Draw typed links between cards (Progression, Contrast, Cause, Example, Echo), including links from a single piece of evidence.
  - Double-click a card to write in it; several cards can be open at once.
- **Export as PDF** (File → Export as PDF…): a compact copy of the text. You can add an appendix of stickers, the knowledge map, tables, notes and the structure tree, fitted to 1–2 pages.
- **Your writing profile**: click the round avatar next to *WritingStudio* to see this week's writing time per day, words written, the progress of every project, and a weekly word goal.
- **Light and dark themes**: use the moon button in the top bar.

## Taking part in a user test

1. Open https://katrien1213.github.io/WritingPET/ in a recent **Chrome, Edge, Safari or Firefox** on a laptop or desktop. A screen at least 1280 px wide works best.
2. A demo project opens on first visit. Explore it, or start your own with **Start new project** in the left menu.
3. Your work is saved automatically in this browser.
   - It stays there if you close the tab.
   - It is lost if you clear your browser data, use a private/incognito window, or switch to another browser or computer.
4. Please follow the tasks your researcher gives you, and think aloud while you work.

> Everything stays on your computer. Nothing you type is uploaded.

## Running it locally

No build step and no dependencies: plain HTML, CSS and JavaScript.

```bash
git clone https://github.com/katrien1213/WritingPET.git
cd WritingPET
open index.html          # macOS; or double-click index.html
```

You can also serve the folder with any static server, for example `python3 -m http.server`, and visit http://localhost:8000.

## Project layout

| Path | What it is |
| --- | --- |
| `index.html` | The single page: layout, menus, modals, script order |
| `style.css` | All styles. The frosted-glass look comes from the `--glass-*` and `--blur` tokens; dark mode is `:root[data-theme="dark"]` |
| `js/storage.js`, `js/paragraphs.js` | Saving projects and paragraphs to localStorage |
| `js/writing-sections.js`, `js/writing-space.js` | The editor, Overview and stickers inside the text |
| `js/structure-panel.js`, `js/sources-panel.js`, `js/coach.js` | The three side panels |
| `js/canvas.js` | Canvas mode |
| `js/export-pdf.js` | PDF export |
| `js/features.js` | Feature flags: switch hidden V1 features back on |
| `docs/V2-explanation.md` | Detailed design notes for V2: data model, localStorage keys, decisions |
| `V1explanation.md` | Notes on the V1 version (git tag `v1`) |

## For researchers

- The canvas records interaction events (adopting evidence, creating links, moving cards, editing) in the visitor's browser, under `writingpet_canvas_log_<projectId>`. These logs stay on the participant's computer.
- Hidden V1 features (milestones, timer, chat and others) can be switched back on in `js/features.js`.
- The V1 version is kept at git tag `v1`.
