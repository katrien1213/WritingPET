# WritingStudio — V2 Explanation

V2 reorganises WritingStudio around one idea: **structure and text grow together, paragraph by paragraph, with support that can be dialled down.** It does three things:

1. Keeps V1 recoverable (git tag `v1`, feature flags, untouched V1 data).
2. Hides features that are outside the research focus (they are switched off, not deleted).
3. Merges the overlapping structure tools into three panels: **Structure**, **Sources & Ideas** and **Coach**.

Fonts, the frosted-glass look and every colour token in `style.css` are unchanged. New styles are appended at the end of `style.css` and only use the existing tokens.

For the V1 layout and behaviour, see [`V1explanation.md`](../V1explanation.md).

---

## 1. What changed at a glance

| V1 | V2 |
|---|---|
| Home → Cowork space / Milestones / Managing panel | Home → **Structure** |
| Inspiration board → Literature research / Knowledge map | Inspiration board → **Sources & Ideas** |
| AI tutoring → Article outline / Task planning / Guided writing | AI tutoring → **Coach** |
| One big editor; ▦ splits it by days or by paragraphs | The editor is **always split by paragraph**; ▦ switches between *all paragraphs* and *one paragraph* |
| Progress bar + % + word count; Managing panel segment bar | One **status bar**, one segment per paragraph, plus the word count |
| Setup modal: topic, deadline, target, paragraphs (all required) + AI writing guide + workbench | **Start a new piece**: topic, first idea (optional), paragraphs; deadline and target under *More settings* (optional) |
| Focus timer, AI Tutoring chat, Milestones, Task planning | Hidden behind feature flags (Cowork space is switched back on) |

---

## 2. Feature flags (`js/features.js`)

```js
const FEATURES = {
  cowork: true,           // Home → Cowork space (re-enabled after V2)
  milestones: false,      // Home → Milestones
  deadlineSplit: false,   // ▦ next to Deadline: split the editor by days
  taskPlanning: false,    // AI tutoring → Task planning
  tutoringChat: false,    // bottom-right ✦ AI Tutoring chat
  focusTimer: false,      // focus timer + Set countdown modal
  legacyPanels: false,    // Article outline, Managing panel, Literature research, Knowledge map, Guided writing
};
```

How a flag works:
- `features.js` loads before every other app script and **removes** any element marked `data-feature="<flag>"` whose flag is `false`. Entry buttons, the timer widget, the countdown modal and the chat are marked this way.
- `countdown.js` and `ai-tutoring.js` return immediately when their flag is off, so they bind no listeners. For example, Esc does nothing for the chat.
- `tool-pages.js` registers a panel only if its flag is on. A panel that isn't registered can't be opened.
- **Docked panels:** `floating-panels.js` skips dock records for panels that aren't registered, and now **keeps** those records when it saves. Turning a flag back on brings the panel back to where it was docked.
- **Turning a flag on** restores the V1 behaviour of that feature.
- **Writing time is still recorded** while Milestones is hidden, so the monthly total is complete if the panel is switched back on.

> **Note on `legacyPanels`:** the V1 panels read their own V1 keys, not the V2 paragraph record. With the flag on they are useful for comparison, but edits in them (e.g. the V1 outline) don't flow into Structure, and vice versa.

---

## 3. The paragraph model (`js/paragraphs.js`)

Everything paragraph-related lives in one record per project:

```
writingpet_paragraphs_<projectId> = {
  thesis: string,
  paragraphs: [{
    id, intent, points: [string], text, weight,
    status: "empty" | "idea" | "rough" | "drafted" | "revised",
    statusManual: boolean,
    evidence: [{ source, refId, label, color }],
    scaffoldLevel: 3 | 2 | 1 | 0,
    history: [{ kind, prompt, text, at? }]   // Coach history (added field)
  }]
}
```

The global `paragraphStore` reads and writes this record:
- **Reading:** `get(planId)` builds the record on first use, from the V1 data or for a new project, and caches it.
- **Changing:** every edit goes through `update(planId, change, origin)`. It works out the derived fields again, saves the record, and fires a `paragraphs:change` event.
- **Helpers:** `addParagraph`, `removeParagraph`, `move`, `resize`, `restructure` (from the tree view), `setContent`, `copyProject` and `removeProject`.

**Derived fields** are recalculated on every change:
- `evidence` is rebuilt from the sticker tokens in `text`. Inserting, deleting, undoing or merging text can never leave evidence out of step with the stickers.
- `status` is inferred unless `statusManual` is true:
  - no text: **empty**, or **idea** if there is an intent or points
  - text shorter than the paragraph's expected length: **rough**
  - at least the expected length: **drafted**
  - **revised** is only ever set by hand
- The expected length is target × weight ÷ 100. Without a target it is 150 words per paragraph.
- `weight` always totals 100 (whole numbers, at least 1 each), using V1's `apportion` / `rebalanced` / `defaultWeights`. These are now exported as `workbench.weights`.

**Writing back to the project.** On every change, `app.js` copies the paragraphs into the project:
- `content` = the paragraph texts joined with blank lines
- `sections` = the paragraph texts
- `sectionsMode` = `'paragraphs'`
- `paragraphCount` = the number of paragraphs

So the Archive, word counts and a rollback to V1 all see the same draft.

**Edits made outside V2.** If a project's `content` no longer matches its paragraphs (it was edited in V1 after a rollback, or in the day split), the text is shared out over the existing paragraphs again on next open. The paragraph plan is kept.

### 3.1 Migration from V1 (first open of a project)

V1 keys are only read; nothing is changed or removed.

| V2 field | Comes from |
|---|---|
| number of paragraphs | `paragraphCount` (3 if missing, max 20) |
| `text` | paragraphs mode: `sections[i]`. Plain or day-split mode: `content` split on blank lines |
| `intent`, `weight` | `writingpet_structure_<id>` rows `{ focus, weight }`. Weights are used only if there's one per paragraph and they total 100; otherwise V1's default weights apply |
| `thesis` | root of `writingpet_outline_map_<id>`. Demo project: the demo outline. Template text from V1 is ignored |
| `points` | everything under the *i*-th outline branch, flattened |
| `intent` (fallback) | the *i*-th outline branch's text, if the plan row was empty and it isn't V1 template text |
| `history` | `writingpet_guided_<id>` answers: answer *i* goes to paragraph *i*, extras to the last paragraph |
| `scaffoldLevel` | 3 |

**Too much content:** when there are more text blocks, plan rows or outline branches than paragraphs, the extras go into the **last paragraph** (text joined, extra rows and branches added as points). No text is lost.

Sticker tokens hold JSON with escaped newlines, so splitting on blank lines never cuts a sticker in half.

---

## 4. The editor (`js/writing-sections.js`)

- **With a project open**, the editor always shows one section per paragraph. Each section's title is **`P{n} · intent`**, or *Opening / Point / Closing* in grey italics while the intent is empty.
- Sections are matched to paragraphs **by id**, so reordering moves the text with it.
- **⤢** on a section shows it alone. **▦** next to *Paragraphs* toggles between all paragraphs and the paragraph with the cursor.
- **Typing** updates that paragraph through `paragraphStore.update(..., 'editor')`.
- **Changes from elsewhere** (Structure, Coach, the Paragraphs field) only redraw the editor if the paragraphs or their text changed; otherwise just the section titles refresh.
- `focusParagraph(id)` scrolls to a paragraph, puts the cursor at its end and briefly outlines it. It's used by the Structure cards, the status bar and "Cited in" links.
- Moving the cursor into a paragraph fires `paragraph:focus`, which the Coach and the Structure card highlight follow.
- **Without a project**, the single plain editor is used, as in V1.
- **Day split** (`deadlineSplit` on): works as in V1. Leaving it shares the text out over the paragraphs by blank lines, instead of going back to one big editor.

---

## 5. The three panels

All three use the existing floating / docking / maximise window system unchanged.

### Structure (`js/structure-panel.js`), replacing Article outline + Paragraph plan + Managing panel + paragraph split
- **Header:** List / Tree tabs, a summary ("6 paragraphs · 2 drafted"), **＋ Paragraph** (max 20), and **Reset weights**.
- **Thesis** field (in the tree view, the root box is the thesis).
- **List view:** one card per paragraph with:
  - number
  - editable intent
  - weight slider (V1 behaviour: always 100%, others rebalance)
  - **status chip**: click to cycle *automatic → empty → idea → rough → drafted → revised → automatic*; dashed border = automatic
  - words / expected words
  - number of sources
  - **×** delete
- **List interactions:**
  - drag the grip to reorder; the editor follows
  - drag a card into the editor to insert its intent, as in V1
  - click a card to jump to that paragraph
  - the card for the paragraph holding the cursor is outlined
- **Tree view:** the V1 outline interaction (`articleOutlinePage.mountTree`), limited to thesis → paragraph intent → points.
  - Enter adds a paragraph or point.
  - Tab on a paragraph adds a point; Tab on a point adds another point.
- **Deleting** a paragraph that has text asks first, then moves the text into the previous paragraph (the next one, for P1). One paragraph always remains.

### Sources & Ideas (`js/sources-panel.js`), replacing Literature research + Knowledge map
- The V1 knowledge map: Graph / Table / Notes, plus the **Project** picker.
- **Notes** merges research notes and board notes into `writingpet_sources_notes_<id>`. Until it is first edited, it shows *research notes + `---` + board notes* read from the V1 keys.
- Import accepts `.txt`, `.md` and images; pasting images still works; the storage-full warning is kept.
- The graph inspector has a new **Cited in: P2 P4** row. Clicking jumps to the paragraph; the links are disabled when the panel is pinned to a project that isn't open.

### Coach (`js/coach.js`), replacing Guided writing + the setup modal's AI writing guide + the chat
- Shows the paragraph holding the cursor: `P3 · POINT` and its intent.
- **Support level** per paragraph, set by hand with L3 / L2 / L1 / L0:
  - **L3:** a tip (write the intent first), guiding questions, and sentence starters. Click a starter to add it to the paragraph, or drag it in.
  - **L2:** guiding questions only, in a fold.
  - **L1:** only what is missing (intent, evidence, text).
  - **L0:** no hints.
- **More hints** raises the level by one for this visit to the paragraph, and logs `{ paragraphId, paragraph, base, from, to, at }` to `writingpet_coach_log_<id>`.
- **Ask** (L1–L3) gives a template reply (the V1 guide's "Follow this thread…") and saves the exchange to the paragraph's **History**. Migrated Guided-writing answers also appear there.
- All prompt text comes from **`coach.getPrompts(paragraph, level, { index, count, planId })`**. Swap that function for a language-model call later.

---

## 6. Other changes

- **Status bar** (session card): one segment per paragraph, width = weight, colour = status. Hover shows `P2 · intent · words / expected · status`; click shows that paragraph on its own in the writing panel (and leaves the overview). Total words stay in small text, and the % appears only when there's a target.
- **Status colours** (existing tokens only):

  | Status | Token |
  |---|---|
  | empty | `--track` |
  | idea | `--accent-soft` |
  | rough | `--viz-2` |
  | drafted | `--viz-1` |
  | revised | `--viz-3` |

- **Start a new piece:** topic and paragraphs are required. The first idea becomes a Thought node in the knowledge map (V1's three starter thoughts are still added, as in V1). Deadline and target are optional. The new project opens with empty-intent paragraphs *Opening / Point… / Closing* and the cursor in P1.
- **Evidence links:** stickers made from a graph node (double-click, or Enter in the table) carry the node's id as `refId`. The token format is unchanged, `{json}`; `refId` is just an extra optional field.
- **Archive:** duplicate copies the V2 keys too; delete removes them.

---

## 7. localStorage keys: old and new

| V1 key | Status in V2 | V2 key |
|---|---|---|
| `writingpet_plans` | still the project list; `content`, `sections`, `sectionsMode`, `paragraphCount` are written from the paragraphs | — |
| `writingpet_structure_<id>` | read once on migration, never written | `writingpet_paragraphs_<id>` (intent, weight) |
| `writingpet_outline_map_<id>` (and older `writingpet_outline_<id>`) | read once on migration | `writingpet_paragraphs_<id>` (thesis, points) |
| `writingpet_guided_<id>` | read once on migration | `writingpet_paragraphs_<id>` (history) |
| `writingpet_research_<id>` | read until the merged notes are first edited | `writingpet_sources_notes_<id>` |
| `writingpet_board_<id>` | read until the merged notes are first edited (images copied then) | `writingpet_sources_notes_<id>` |
| `writingpet_map_<id>` | unchanged, still used by the knowledge map | — |
| `writingpet_tasks_<id>`, `writingpet_teams`, `writingpet_countdown`, `writingpet_month_hours_*` | kept; used again when the flag is on | — |
| `writingpet_docked_panels` | records for hidden panels are kept | — |
| — | new | `writingpet_coach_log_<id>` (More-hints clicks) |
| — | new | `writingpet_structure_view` (`list` / `tree`) |

---

## 8. Files

**New:**
- `js/features.js`
- `js/paragraphs.js`
- `js/structure-panel.js`
- `js/sources-panel.js`
- `js/coach.js`
- `docs/V2-explanation.md`

**Changed:**
- `index.html`: navigation, session card, setup modal, script order
- `js/app.js`
- `js/writing-sections.js`: rewritten around paragraph ids
- `js/tool-pages.js`
- `js/article-outline.js`: tree moved into `mountTree`; V1 panel behaviour unchanged
- `js/knowledge-graph.js`: Cited in, `refId`
- `js/stickers.js` and `js/writing-space.js`: `refId`
- `js/archive-actions.js`
- `js/countdown.js` and `js/ai-tutoring.js`: flag guards
- `js/floating-panels.js`: only `saveDocked`
- `js/workbench.js`: exports only
- `style.css`: appended rules only

**Kept but not loaded or not mounted** while their flag is off: every V1 module, plus `script.js` and `js/plan.js` as before.

Script order: `features → storage → demo-project → paragraphs → … → stickers → structure-panel → sources-panel → coach → tool-pages → sidebar-resize → ai-tutoring → app`.

---

## 9. How to roll back

- **One feature:** set its flag in `js/features.js` to `true`.
- **All V1 panels side by side:** set `legacyPanels: true`.
- **Whole app to V1:** `git checkout v1` (tag on commit "V1 final"). The V2 work lives on branch `v2-redesign`.
  - Data still opens in V1, because V2 keeps writing `content`, `sections`, `sectionsMode: 'paragraphs'` and `paragraphCount`.
  - V1 then shows the paragraph split with the same text. V1 ignores the new keys.
  - If you come back to V2 after editing in V1, the text is shared out over the paragraphs again (section 3).

**Known differences after a rollback:**
- V1 drops `refId` from a sticker when it re-saves the text. The sticker stays; only its link to the graph node is lost.
- A project that was in day-split mode opens in paragraph mode once V2 has saved it with `deadlineSplit` off.

---

## 10. Decisions where V1 behaviour was ambiguous

- **Shrinking the Paragraphs field** folds the removed paragraphs into the last one without asking, as V1 did. Their intents and points are kept as points.
- **Dropping text onto a paragraph** appends it to *that* paragraph. In V1 it went to the focused or first editor.
- **"Insert into writing"** in the graph inspector still inserts plain text, as in V1. It doesn't create a sticker, so it doesn't count as evidence. Use double-click or drag to make a linked sticker.
- **Leaving the day split** shares the text over the paragraphs instead of returning to one editor, because V2 has no single-editor mode for an open project.
- **Images in the merged Notes** are copied into the new key on the first edit. A board with many images could hit the browser's storage limit then; the existing warning appears if it does.

---

## 11. Overview and File → Export (added after V2)

**Paragraphs ▦ removed.** The button next to *Paragraphs* that showed one paragraph at a time is gone. The *Paragraphs* number can still be clicked and edited. The ⤢ on each section still expands one paragraph.

**Overview** (button in the session bar, after *Paragraphs*):
- Stacks every paragraph full width on one page that scrolls up and down. Each paragraph grows to fit its text.
- You can write in it; everything saves as usual. Structure cards and *Cited in* links scroll to the paragraph.
- Clicking a segment of the progress bar leaves the overview and shows only that paragraph. Only the Overview button puts every paragraph on one page.
- The choice is remembered in `writingpet_overview`. It's disabled in the day split.

**File → Export as PDF…** (fourth sidebar section, `js/export-pdf.js`):
- The dialog always includes the **Writing**. Tick any of **Stickers, Graph, Table, Notes, Tree** to add an appendix. The choices are remembered in `writingpet_export_options`.
- The browser's print dialog opens; choose *Save as PDF*. The file is named after the topic. Nothing external is loaded.
- **Main document:** title, date and word count, then the text in 10.5 pt serif, justified, with indented paragraphs and no gaps between them. A4 with 15–17 mm margins and page numbers.
- **Stickers:** without the option they're left out of the text. With it, each becomes a small number in the text and is listed in the appendix with its source and paragraph.
- **Appendix:** starts on a new page and uses two columns. The graph is full width, and only its most-linked entries are labelled. The table is sorted by links. Notes include up to a few image thumbnails; the tree shows thesis → intents → points.
- **Fitting to 1–2 pages:** the appendix is measured and then tightened in steps until it fits. The steps are: smaller type, then a shorter graph, then fewer labels, table rows, note characters and points. Anything cut is marked "+ N more".

---

## 12. Canvas mode (`js/canvas.js`)

**File → Writing mode / Canvas mode.** Canvas replaces the editor area. The sidebar, the session bar and the floating panels stay usable, so you can drag material from the panels onto the canvas. The mode is remembered in `writingpet_editor_mode`. The canvas is unavailable without a project and in the day split.

**Paragraph cards**
- One glass card per paragraph. On the first visit they're laid out left to right in one row.
- Each card shows `P{n}`, the intent (editable), the status colour, and words / expected words.
- Cards move only when you drag them. Dragging changes the card's place on the canvas, **never the paragraph order** (reorder in Structure).
- A faint dashed **reading path** joins P1 → P2 → … in the actual order. It's straight and has no icons, so it never looks like a link you drew.
- **Pan:** drag the background. **Zoom:** scroll wheel. **Fit** shows every card. The first visit starts at 75% from P1 if fitting everything would be smaller.

**Material**
- Sources are the existing drag sources: the sticker chip from graph nodes, table rows, tree nodes or selected Notes text, plus text dragged natively from a panel.
- **Into a paragraph card = adopted.** A sticker token is appended to that paragraph's text, so `evidence[]`, Cited in, the Coach and the PDF export all see it, and the sticker appears in Writing mode.
- **Onto empty canvas = candidate.** A small card about a third of the size, placed in a grid under the nearest paragraph card. You can drag it anywhere. It doesn't count as evidence.
- Candidate → paragraph card adopts it. An evidence tag dragged out of a card becomes a candidate again (its token is removed from the text). A tag dragged into another card moves there.
- The sticker popup's **Insert** button in Canvas mode adds a candidate next to the current paragraph.

**Links**
- Drag from a connection point (it appears on hover) to another card.
- Paragraph ↔ paragraph links have a type: Progression → (default), Contrast ⇄, Cause ∴, Example e.g., Echo ↺. Each type has its own colour.
- Click a link to change its type and write a transition note. Non-adjacent paragraphs can be linked, e.g. P4 echoes P1.
- Candidate ↔ paragraph links are "related": thin grey lines with no type.
- Select a link and press Delete to remove it.

**Scaffold levels** (`scaffoldLevel` of each paragraph, CSS classes only)
- **L3:** "takes up" / "leads on" tenons on the left and right, plus an Evidence slot. Empty tenons and empty slots blink (not with reduced motion).
- **L2:** the same outlines, without blinking.
- **L1:** only a ⚠ when the paragraph has no evidence or no link.
- **L0:** a plain card.

**Zoom levels**
- **Below 50%:** number and intent only, in a type size that stays readable. Evidence turns into a count ("3 evidence · 2 candidates") and candidates are hidden.
- **50–160%:** the full card.
- **Above 160%, or double-click a card:** the card opens into the regular writing space, so stickers work there too. Edits go straight to the paragraph's `text`. Esc closes it.

**Keys:**

| Key | Contents |
|---|---|
| `writingpet_canvas_<id>` | `{ cards: {paragraphId: {x, y}}, candidates: [{id, text, source, refId, color, x, y}], links: [{id, from, to, type, note}], view: {x, y, k} }` |
| `writingpet_canvas_log_<id>` | `[{ event, at, … }]` |

Logged events:
- `mode`
- `adopt` (`from`: drop / candidate / paragraph)
- `unadopt`
- `candidate-add`, `candidate-delete`
- `link-create`, `link-delete`
- `link-change` (`field`: type / note)
- `card-move`
- `card-edit` (one entry per burst of typing)

Both keys are copied when a project is duplicated and removed when it's deleted. No existing key is changed.

### 12.x Canvas additions: more link ends, notes, day-mode frost

- **Any card can link to any card.** Candidate↔candidate and note↔anything links are allowed. They are drawn as straight "Related" links. Only paragraph↔paragraph links have the five types.
- **Evidence tags are link ends.** Each tag inside a paragraph card has a small port on its right. Drag from it to any card outside to link it. Linking a tag to its own paragraph is refused.
  - When an adopted sticker is linked, its token gets a `cid` (canvas id): `{"text","color","source","refId"?,"cid"?}`. `writing-space.js` keeps this field, and no existing field changed.
  - When a candidate is adopted, its id becomes the token's `cid`. When the tag is dragged back out, the candidate gets that id back. So links follow the material in and out of paragraphs, and between paragraphs.
  - Zoomed out, a tag's links start from its paragraph card.
- **Notes.** Double-click empty canvas to make a note card.
  - Pick its colour from the sticker palette, type in it, link it, and drag it by its top strip.
  - Dropped into a paragraph, it is adopted as a sticker with source `Canvas note`. Dragged back out, it becomes an editable note again.
  - A note left empty is removed.
  - Stored as a candidate with `kind: 'note'`.
- **New log events:**
  - `note-add`, `note-edit` (after a pause in typing), `note-color`
  - `candidate-delete` now carries `kind`
  - `link-create` now carries `fromKind` / `toKind` (paragraph / candidate / note / evidence)
- **Day mode.** Canvas cards and floating windows are lighter, see-through frosted glass:
  - canvas cards: white fill .2 with blur 5px
  - floating panels, the sticker popover, the link popover and the canvas controls: fill .42 with blur 12px
  - a soft white sheen and rim
  - dark mode is unchanged
- **Evidence links start at the tag.**
  - Hovering an evidence tag shows a circle on its tail; once the tag is linked, the circle stays visible, filled in the sticker's colour.
  - Its links are drawn from that circle, above the cards, so it is clear which evidence is linked.
  - The visible line above the cards does not take clicks. A copy of the line below the cards takes them, so the tag and the card's fields under the line stay usable.
- **Several open cards.** Double-click opens a paragraph card; double-clicking it again closes it.
  - Any number of cards can be open at once.
  - Open cards keep their width and only grow downward, so neighbours never overlap.
  - Esc closes the card being edited.
- **Day-mode glass, stronger.**
  - cards: fill .1, blur 16px
  - floating windows: fill .3, blur 20px
  - a diagonal sheen, a bright rim and a soft inner glow
  - the text area of an open card is frosted too
