# New character sheet, part 4: arranging boxes, pages and views — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player can move and resize the sheet's boxes, split the sheet into pages, keep several
named views, and go back to any earlier version, and no saved view is ever silently lost.

**Architecture:** Views, history, arranging and page editing are pure functions with node tests
(`views.js`, `arrange.js`, `editPages.js`). Every change to `_layout` is an *update function* that
one saver applies to the newest stored value: the server refuses a write based on an old value (409)
and the saver applies the update again on top of what is stored. Layout mode edits a draft on the
real CSS grid and saves it once, on "Hotovo".

**Tech Stack:** React 19 + Vite 7 (`FE/`), Express 5 + better-sqlite3 (`BE_dnd/`), `node --test` on
Node 20 (WSL). No new dependency: `react-grid-layout` needs fixed row heights, while our rows grow
with their text, so dragging is done with pointer events on our own grid.

**Spec:** `docs/superpowers/specs/2026-12-14-sheet-looks-and-layouts-design.md` (rollout step 4;
sections "Layouts and editing", "Views", "Layout mode").

## Global Constraints

- "Switching never overwrites"; the default action for another look is a **new view**, changing the
  open view is a separate, named choice.
- "Every save of a changed view … first pushes the previous version onto that view's `history`",
  newest first, "last 30 versions per view"; "restoring is itself a change".
- "Deleting a view asks for confirmation"; "the last view can't be deleted".
- `pages` absent = the base default, so later improvements to a default still reach that view.
- Each section appears on at most one page. Pages of an unknown type are kept untouched.
- A grid has 12 columns. Below 760 px the sheet is one column and layout mode is not offered.
- Layout mode is separate from the value edit lock ("Zakázat editaci").
- No field value is written by anything in this plan; `equipment`, `_inventory` and `_dm` are not touched.
- The old picture sheet stays the default; a character without `_layout` opens in PHB 2014.
- Words in the UI (Czech, like the tools menu): view = "vzhled", look = "styl", page = "stránka",
  section = "část".
- `BE_dnd/data/database.db` is never committed. Run tests in WSL `~/DnD` with `npm test`.
  Build a clean `git archive` copy before merging.

## Review Focus

1. Two devices change views at the same time: both changes are there afterwards. Tests in Tasks 1 and 3.
2. The server is down or refuses when the player presses "Hotovo": layout mode stays open with the
   arrangement, and a message says it wasn't saved. Tests in Task 3, checked in Task 7.
3. `_layout` is damaged (a typo, a view without an id): the sheet opens, and the next save keeps the
   damaged text inside `_layout` instead of replacing it. Test in Task 2.
4. A page holding filled boxes is deleted, or a box is hidden: the values still show under "Other
   fields", and the box can be put back from the list. Tests in Task 5, checked in Task 7.
5. A saved section has a missing or silly position (`x: 40`, no `w`): it is drawn inside the grid and
   over nothing. Test in Task 5.

---

## File structure

```
BE_dnd/routes/fields.js, app.js      _layout: compare before writing; 2 MB bodies
FE/src/sheet/views.js                keeps damaged parts; all view and history changes
FE/src/sheet/saveViews.js            new: apply an update to the newest _layout and store it
FE/src/sheet/useViews.js             new: hook around it (one save at a time, error message)
FE/src/sheet/ViewsPanel.jsx          new: dialog with views, styles and history
FE/src/sheet/arrange.js              new: move/resize/settle boxes on one grid
FE/src/sheet/editPages.js            new: page operations, hidden boxes, what to store
FE/src/sheet/LayoutBar.jsx           new: page tools, hidden boxes, done/cancel
FE/src/sheet/LayoutBox.jsx           new: drag strip and resize corner around one box
FE/src/sheet/ViewsPanel.module.css, Layout.module.css   new
FE/src/sheet/Sheet.jsx, PageBar.jsx  wire it together
```

---

### Task 1: The server never replaces a newer `_layout`

**Files:**
- Modify: `BE_dnd/routes/fields.js`, `BE_dnd/app.js`
- Test: `BE_dnd/test/fields.test.js`

**Interfaces:**
- Produces: `PUT /api/fields` with `nameOfField: "_layout"` takes `expected` (the stored text the
  change was based on; missing means `""`). Stored value equal to `expected` or to `value` → 200.
  Otherwise → 409 `{ error: "Vzhledy se mezitím změnily", current: "<stored text>" }`, nothing written.
  A `_layout` write is not broadcast. JSON bodies up to 2 MB.

- [ ] **Step 1: Write the failing tests.** Extend `put(nameOfField, value, extra = {})` to spread
  `extra` into the body; each test starts by deleting t1's `_layout` row.

```js
test("_layout: a write based on an old value is refused and shows the stored one", async () => {
  assert.equal((await put("_layout", "A")).status, 200);
  assert.equal((await put("_layout", "B", { expected: "A" })).status, 200);
  const late = await put("_layout", "C", { expected: "A" });
  assert.equal(late.status, 409);
  assert.equal((await late.json()).current, "B");
  assert.equal((await put("_layout", "C")).status, 409);                    // an old open tab
  assert.equal((await put("_layout", "B", { expected: "A" })).status, 200); // a repeated request
});

test("other fields are saved without a comparison", async () => {
  await put("feats", "Alert");
  assert.equal((await put("feats", "Lucky")).status, 200);
});

test("_layout may be large", async () => {
  assert.equal((await put("_layout", "x".repeat(600_000))).status, 200);
});

test("_layout is not broadcast", async (t) => {
  const sent = [];
  t.mock.method(hub, "broadcast", (e) => sent.push(e)); // hub from ../live/hub
  await put("_layout", "A");
  await put("feats", "Alert");
  assert.deepEqual(sent.map((e) => Object.keys(e.fields)), [["feats"]]);
});
```

- [ ] **Step 2: Run** `npm test`. Expected: the first, third and fourth new tests fail (200 instead of 409, 500
  instead of 200, two broadcasts).
- [ ] **Step 3: Implement** in the PUT handler (better-sqlite3 is synchronous, so read + write in one
  handler can't interleave) and `express.json({ limit: "2mb" })` in `app.js`.
- [ ] **Step 4: Run** `npm test`. Expected: all pass, the older `_layout` tests unchanged.
- [ ] **Step 5: Commit** `Saved views: refuse a write based on an old value`.

---

### Task 2: Changing views, with history

**Files:**
- Modify: `FE/src/sheet/views.js`
- Test: `FE/src/sheet/views.test.js`

**Interfaces:**
- Consumes: `DEFAULT_LAYOUTS`, existing `openDefault(state, base)`.
- Produces (all pure; input never mutated; an unknown `id` or a change that changes nothing returns the **same** state object):
  - `readViews(raw)` → `{ ...unknown top-level keys, active, views, unreadable?: [] }`
  - `displayView(state)` → `{ id, name, look, base, pages, known }`; `known` is false when the stored
    look or base isn't one of ours (it is then drawn as PHB 2024 and can't be arranged)
  - `LOOK_NAMES = { phb2014: "PHB 2014", phb2024: "PHB 2024", diary: "Deník" }`, `HISTORY_MAX = 30`
  - `pickView(state, id)`, `renameView(state, id, name)`, `deleteView(state, id)`
  - `duplicateView(state, id, changes = {})`: `changes` is `{ name?, look? }`
  - `changeView(state, id, { look?, base?, pages? }, now)`: a key that is present with value
    `undefined` (`{ pages: undefined }`) removes it; `now` is an ISO string
  - `restoreVersion(state, id, version, now)`: `version` is an entry of `history`
  - `saveArranged(state, view, pages, now)`: `view` is the stored view the player started from

- [ ] **Step 1: Write the failing tests.**

```js
const NOW = "2026-12-15T18:00:00.000Z";
const view = (id, more = {}) => ({ id, name: id, look: "diary", base: "cards", history: [], ...more });
const P = (id) => [{ id, title: id, type: "sheet", columns: 12, sections: [] }];

test("readViews keeps what it can't read, and unknown keys", () => {
  assert.deepEqual(readViews("{bad"), { ...DEFAULT, unreadable: ["{bad"] });
  const s = readViews(JSON.stringify({ v: 2, active: "a", views: [view("a"), { name: "no id" }] }));
  assert.equal(s.v, 2);
  assert.deepEqual(s.views.map((v) => v.id), ["a"]);
  assert.deepEqual(s.unreadable, [{ name: "no id" }]);
  assert.deepEqual(readViews(JSON.stringify(s)), s); // reading again adds nothing
});

test("changeView pushes the previous version, newest first", () => {
  const s1 = changeView({ active: "a", views: [view("a")] }, "a", { pages: P("one") }, NOW);
  const s2 = changeView(s1, "a", { look: "phb2014" }, NOW);
  assert.equal(s2.views[0].look, "phb2014");
  assert.deepEqual(s2.views[0].history, [
    { savedAt: NOW, look: "diary", base: "cards", pages: P("one") },
    { savedAt: NOW, look: "diary", base: "cards" },
  ]);
  const s3 = changeView(s2, "a", { pages: undefined }, NOW); // reset to default
  assert.equal("pages" in s3.views[0], false);
  assert.deepEqual(s3.views[0].history[0].pages, P("one"));
});

test("a change that changes nothing adds no history", () => {
  const s = { active: "a", views: [view("a", { pages: P("one") })] };
  assert.equal(changeView(s, "a", { pages: P("one"), look: "diary" }, NOW), s);
});

test("history keeps the last 30 versions", () => {
  let s = { active: "a", views: [view("a")] };
  for (let i = 0; i < 35; i++) s = changeView(s, "a", { pages: P("p" + i) }, NOW);
  assert.equal(s.views[0].history.length, HISTORY_MAX);
  assert.deepEqual(s.views[0].history[0].pages, P("p33"));
});

test("restoring a version can itself be undone", () => {
  const s1 = changeView({ active: "a", views: [view("a")] }, "a", { pages: P("one") }, NOW);
  const s2 = restoreVersion(s1, "a", s1.views[0].history[0], NOW);
  assert.equal("pages" in s2.views[0], false);
  assert.deepEqual(s2.views[0].history[0].pages, P("one"));
  assert.equal(s2.views[0].history.length, 2);
});

test("duplicating opens a copy with its own empty history", () => {
  const s = { active: "a", views: [view("a", { pages: P("one"), history: [{ savedAt: NOW }] })] };
  const copy = duplicateView(s, "a");
  assert.deepEqual(copy.views[0], s.views[0]);
  assert.deepEqual(copy.views[1], view("a-2", { name: "a (kopie)", pages: P("one") }));
  assert.equal(copy.active, "a-2");
  const styled = duplicateView(s, "a", { look: "phb2014" });
  assert.equal(styled.views[1].name, "a – PHB 2014");
  assert.equal(styled.views[1].look, "phb2014");
});

test("deleting: the last view stays; deleting the open one opens the first", () => {
  const one = { active: "a", views: [view("a")] };
  assert.equal(deleteView(one, "a"), one);
  const s = deleteView({ active: "b", views: [view("a"), view("b")] }, "b");
  assert.deepEqual([s.active, s.views.length], ["a", 1]);
});

test("pickView and renameView", () => {
  const s = { active: "a", views: [view("a"), view("b")] };
  assert.equal(pickView(s, "b").active, "b");
  assert.equal(pickView(s, "zzz"), s);
  assert.equal(renameView(s, "a", "  Na cesty ").views[0].name, "Na cesty");
  assert.equal(renameView(s, "a", "  "), s);
  assert.equal(renameView(s, "a", "x".repeat(80)).views[0].name.length, 60);
});

test("an arranged view deleted on another device comes back as a view", () => {
  const s = saveArranged({ active: "b", views: [view("b")] }, view("a"), P("one"), NOW);
  assert.deepEqual(s.views[1], view("a", { pages: P("one") }));
  assert.equal(s.active, "a");
});

test("displayView says when a view is not one of ours", () => {
  assert.equal(displayView({ active: "a", views: [view("a")] }).known, true);
  assert.equal(displayView({ active: "a", views: [view("a", { look: "neon" })] }).known, false);
});
```

  The existing test "readViews falls back to one PHB 2014 view" loses its `"{bad"` line (covered above
  with the new result); `undefined`, `"null"` and `'{"views":[]}'` still give exactly `DEFAULT`.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, missing exports.
- [ ] **Step 3: Implement.** `unreadable` collects the raw text when it isn't a JSON object, a `views`
  value that isn't a list, and entries without a string `id`. Free ids use the rule already in
  `openDefault` (`id`, `id-2`, …). `saveArranged` is `changeView` plus making the view active, or, when
  the id is gone, adding it back with empty history. `BUILT` is derived from `DEFAULT_VIEWS`.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `New sheet: view changes with history`.

---

### Task 3: One safe way to save views

**Files:**
- Create: `FE/src/sheet/saveViews.js`, `FE/src/sheet/useViews.js`
- Modify: `FE/src/sheet/Sheet.jsx`
- Test: `FE/src/sheet/saveViews.test.js`

**Interfaces:**
- Consumes: Task 1's 409 answer; `readViews`.
- Produces:
  - `saveViews({ char, raw, update, fetchFn = fetch })` → `Promise<{ ok: true, raw } | { ok: false }>`;
    `update(state) → state`. Same state object back → no request, `{ ok: true, raw }`.
  - `useViews(char, raw, onStored)` → `{ state, change(update): Promise<boolean>, error, clearError }`;
    `onStored(raw)` puts the stored text into the sheet's `values._layout`.

- [ ] **Step 1: Write the failing tests** with a fake server (a `stored` variable answering like Task 1):

```js
test("saves on top of what another device stored", async () => {
  // stored has views a + b (b added elsewhere); raw still has only a
  const r = await saveViews({ char: "Z", raw: RAW_A, update: (s) => openDefault(s, "phb2024"), fetchFn: server.fetch });
  assert.equal(r.ok, true);
  assert.deepEqual(readViews(server.stored).views.map((v) => v.id), ["a", "b", "phb2024"]);
  assert.equal(r.raw, server.stored);
  assert.equal(server.requests, 2);
});
test("no change, no request", …);              // update: (s) => s → ok, requests 0
test("a server error or no connection is reported, not thrown", …); // 500 and a throwing fetch → { ok: false }
test("gives up after 5 refusals", …);           // always 409 → { ok: false }, requests 5
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** both. The hook runs saves one after another (a promise kept in a ref),
  each starting from the newest raw text it knows, and sets `error` to
  "Vzhled se nepodařilo uložit. Zkus to znovu." when one fails.
- [ ] **Step 4: Use it in `Sheet.jsx`.** `chooseView(base)` becomes
  `views.change((s) => openDefault(s, base))`; `onSave` is no longer used for `_layout`. Opening
  another view also empties `marked`. The error shows as a line above the page with a "✕"
  (`role="alert"`).
- [ ] **Step 5: Run** `npm test` and `npx eslint src/sheet` in `FE/`. Expected: all pass, no lint errors.
- [ ] **Step 6: Commit** `New sheet: views are saved on top of the newest stored ones`.

---

### Task 4: The "Vzhledy" panel

**Files:**
- Create: `FE/src/sheet/ViewsPanel.jsx`, `FE/src/sheet/ViewsPanel.module.css`
- Modify: `FE/src/sheet/Sheet.jsx`

**Interfaces:**
- Consumes: `useViews` (`state`, `change`), everything Task 2 exports.
- Produces: `<ViewsPanel state change onClose />`.

- [ ] **Step 1: Build the panel** as a native `<dialog>` opened with `showModal()` (drawn above the
  page, so no look's frame can clip it; Esc closes it), coloured with the `--sheet-*` variables:
  - **Uložené vzhledy:** one row per view: name (click opens it, the open one is marked), "Přejmenovat"
    (input in place, Enter saves), "Duplikovat", "Historie", "Smazat". "Smazat" is disabled for the last view and asks
    in the row: "Opravdu smazat vzhled „{name}“ i s jeho historií?" with "Smazat" / "Zrušit".
  - **Nový vzhled z:** "PHB 2014", "PHB 2024", "Deník" → `openDefault`.
  - **Styl otevřeného vzhledu:** the three `LOOK_NAMES`; picking another one offers "Uložit jako nový
    vzhled" (main button, `duplicateView(…, { look })`) and "Změnit tento vzhled" (`changeView`).
  - **Historie** of a view: versions newest first as "Používáno do {date and time, cs-CZ}" + style name +
    "výchozí rozložení" or "{n} stran" (missing date: "neznámé datum"), each with "Obnovit"
    (`restoreVersion`); empty: "Zatím žádné starší verze."
- [ ] **Step 2: Wire it.** One tool "Vzhledy" (🎨) replaces the three "Vzhled: …" entries.
- [ ] **Step 3: Check** `npm test`, eslint and `npm run build`. Expected: all pass. Then, in the browser on a copied
  database: create a Deník view, rename it, change its style both ways, restore the older version,
  delete it. Expected: the first view is unchanged throughout, and a reload shows the same state.
- [ ] **Step 4: Commit** `New sheet: panel with saved views, styles and history`.

---

### Task 5: Arranging boxes and pages (logic)

**Files:**
- Create: `FE/src/sheet/arrange.js`, `FE/src/sheet/editPages.js`
- Test: `FE/src/sheet/arrange.test.js`, `FE/src/sheet/editPages.test.js`

**Interfaces:**
- Consumes: `SECTIONS`, `SECTION_KEYS`, `DEFAULT_LAYOUTS`, `validatePages`, `readingOrder`.
- Produces (pure; a section is `{ key, x, y, w, h, title? }`; `title` and unknown keys are carried along):
  - `arrange.js`: `COLUMNS = 12`, `MIN_W = 2`, `MIN_H = 2`;
    `placeSection(sections, key, { x?, y?, w?, h? })`; `tidySections(sections)`;
    `trackAt(sizes, gap, px, extra = 24)` → index of the grid row/column at a pixel position
  - `editPages.js`: `cleanPages(pages)`; `defaultSize(key)` → `{ w, h }`;
    `hiddenSections(pages)` → `[{ key, title, covered }]`; `moveToPage(pages, key, pageId)`;
    `hideSection(pages, key)`; `showSection(pages, pageId, key)`; `addPage(pages, title)`;
    `renamePage(pages, id, title)`; `movePage(pages, id, step)`; `deletePage(pages, id)`;
    `mergePages(pages)`; `pagesToStore(base, pages)`

**Rules for `placeSection`** (what the player sees when dropping a box):
1. The box gets its new place, kept inside the grid (`w` 2–12, `h` ≥ 2, `x` 0–12−w, `y` ≥ 0).
2. The other boxes follow in reading order. One that overlaps nothing already placed stays. If the
   moved box went **down** and this one overlaps it, it first tries to go right above the moved box
   (`y = moved.y − h`, if ≥ 0 and overlapping no other box). Otherwise it goes down to the first row where it fits.
3. Rows covered by no box are removed.

Tests given by name with "…" assert what the name and the comment beside it say.

- [ ] **Step 1: Write the failing tests.**

```js
const A = { key: "A", x: 0, y: 0, w: 4, h: 3 }, B = { key: "B", x: 0, y: 3, w: 4, h: 3 }, C = { key: "C", x: 4, y: 0, w: 8, h: 6 };
const at = (list) => Object.fromEntries(list.map((s) => [s.key, [s.x, s.y, s.w, s.h]]));

test("moving a box down swaps it with the one below", () => {
  assert.deepEqual(at(placeSection([A, B, C], "A", { y: 3 })), { A: [0, 3, 4, 3], B: [0, 0, 4, 3], C: [4, 0, 8, 6] });
});
test("moving a box up pushes the other down", () => {
  assert.deepEqual(at(placeSection([A, B, C], "B", { y: 0 })), { A: [0, 3, 4, 3], B: [0, 0, 4, 3], C: [4, 0, 8, 6] });
});
test("a wider box pushes its neighbour down, others stay", () => {
  assert.deepEqual(at(placeSection([A, B, C], "A", { w: 6 })), { A: [0, 0, 6, 3], B: [0, 3, 4, 3], C: [4, 3, 8, 6] });
});
test("a box stays inside the grid and above the smallest size", () => {
  assert.deepEqual(at(placeSection([A], "A", { x: 11, y: -4 })).A, [8, 0, 4, 3]);
  assert.deepEqual(at(placeSection([A], "A", { w: 1, h: 0 })).A, [0, 0, 2, 2]);
});
test("tidySections repairs silly positions and leaves the defaults alone", () => {
  const out = tidySections([{ key: "A", x: 40, y: 0, w: 4, h: 3 }, { key: "B" }, { key: "C", x: "a", y: 9, w: 99, h: 2 }]);
  // inside the grid, no two overlap, no empty row
  for (const l of Object.values(DEFAULT_LAYOUTS))
    for (const p of l.pages) assert.deepEqual(tidySections(p.sections), p.sections);
});
test("moving any box in any default anywhere never overlaps or loses one", …);
  // every section × y in 0, middle, end × x in 0, 6: same keys, no overlap, inside the grid
test("trackAt", () => {
  const t = [100, 100, 100];
  assert.deepEqual([-5, 0, 105, 106, 400].map((px) => trackAt(t, 6, px)), [0, 0, 0, 1, 5]);
});
```

```js
// editPages.test.js; `keys(pages)` = every placed section key, sorted
const phb = () => cleanPages(DEFAULT_LAYOUTS.phb2014.pages);

test("cleanPages drops unknown and repeated boxes, places the rest, always has a page", …);
  // [] and null → one empty sheet page { id: "main", title: "Stránka 1", type: "sheet", columns: 12, sections: [] }
test("hidden boxes: covered means its fields are already on the sheet", () => {
  const hidden = hiddenSections(hideSection(phb(), "treasure2014"));
  assert.equal(hidden.find((h) => h.key === "treasure2014").covered, false);
  assert.equal(hidden.find((h) => h.key === "attacksCards").covered, true);
});
test("hide and show puts a box at the bottom in its default size", …);   // showSection(…, "details", "treasure2014")
test("every section has a default size", …);                             // all SECTION_KEYS, w ≥ 2, h ≥ 2
test("moving to another page keeps the size and leaves the first page", …); // "equipment": main → details, x/w/h kept, y at the bottom
test("deleting a page hides its boxes; the last sheet page and pages of other types can't be deleted", …); // same array back
test("values of a deleted page's boxes are listed as unplaced", …);      // unplacedFields({ treasure: "gold" }, …) → ["treasure"]
test("merging keeps every box once, page after page, and other page types", …);
test("added pages get a free id; rename trims and caps at 40, empty changes nothing; movePage stops at the ends", …);
test("pagesToStore: an unchanged default is stored as no pages", () => {
  assert.equal(pagesToStore("phb2014", phb()), undefined);
  assert.ok(pagesToStore("phb2014", hideSection(phb(), "coins")));
});
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** `defaultSize` is the size in the first default that places the key (2014,
  2024, cards); every key is placed by one of them. Hidden titles: the section's `title`, or for the untitled ones a
  fixed name (`header*` "Character", `details2014` "Details", `spellcasting2014` "Spellcasting"), followed
  by " (2014)" for keys containing `2014` and " (Deník)" for keys ending in `Cards`. `mergePages` puts everything into
  the first sheet page at that page's place in the order. New page ids: `page-1`, `page-2`, … first free one.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `New sheet: rules for arranging boxes and pages`.

---

### Task 6: Layout mode

**Files:**
- Create: `FE/src/sheet/LayoutBar.jsx`, `FE/src/sheet/LayoutBox.jsx`, `FE/src/sheet/Layout.module.css`
- Modify: `FE/src/sheet/Sheet.jsx`, `FE/src/sheet/PageBar.jsx`

**Interfaces:**
- Consumes: Tasks 2, 3 and 5.
- Produces: `<LayoutBar pages page onPages onOpen onReset onDone onCancel changed saving />`,
  `<LayoutBox section title pages pageId gridRef onPlace onHide onMoveToPage>{section}</LayoutBox>`.

- [ ] **Step 1: Draft in `Sheet.jsx`.** The sheet always draws `cleanPages(displayView(state).pages)`.
  Tool "Upravit rozložení" (🧩), offered from 761 px (`matchMedia`) and only when `known`, starts
  `draft = { view: stored view, pages }`; while it exists the sheet draws the draft, and live DM
  changes to values keep arriving. Section React keys become `` `${s.key}:${s.w}` `` so long texts measure their height
  again in a new width.
- [ ] **Step 2: `LayoutBox`.** The section's content is `inert`. On top: a strip with the title that drags
  (`setPointerCapture`, `touch-action: none` on the strip and corner only, so a tablet can still
  scroll), "Přesunout na stránku…" (select, when there are more pages) and "Skrýt".
  **Resizing:** a corner handle at the bottom right changes width and height together, in whole grid
  cells: 2 to 12 columns wide, at least 2 rows high. The dashed outline shows the new size while
  dragging; on release `onPlace(key, { w, h })` applies it through `placeSection`, so neighbours in the way move
  down. A box is never drawn shorter than its content: rows still grow with their text.
  Pointer → cell uses `trackAt` on the grid's computed `grid-template-columns`/`-rows`. While dragging,
  the boxes stay put and a dashed outline shows the cell the box will take; `onPlace(key, rect)` is
  called once, on release. Esc or `pointercancel` drops the drag. Near the window's top or bottom edge (60 px) the page scrolls. The strip is focusable: arrows move by
  one cell, Shift+arrows resize.
- [ ] **Step 3: Drop on a tab.** In layout mode `PageBar` shows even with one page and its tabs carry
  `data-page-id`; releasing a drag over one (`document.elementsFromPoint`) calls `moveToPage` and opens that page.
- [ ] **Step 4: `LayoutBar`** (sticky at the top): page title input; "◀" "▶"; "+ Stránka" (title "Nová
  stránka", opens it); "Smazat stránku" (disabled for the last page and for pages of other types; says that its boxes
  go to the hidden ones); "Sloučit do jedné"; "Skryté části ({count of not covered})" — a list where a click adds the box to the open page, those with
  `covered` under "Jiné podoby toho, co už na deníku je"; "Výchozí rozložení"; "Zrušit změny"; "Hotovo".
- [ ] **Step 5: Saving.** "Hotovo" calls `change((s) => saveArranged(s, draft.view, pagesToStore(base,
  draft.pages), new Date().toISOString()))`, unless nothing changed, and leaves layout mode only when it returns true.
  "Zrušit změny" asks first if something changed. With an unsaved draft: a `beforeunload` warning, and
  the "Vzhledy" and "Starý deník" tools are not offered.
- [ ] **Step 6: Run** `npm test`, eslint, `npm run build`. Expected: all pass.
- [ ] **Step 7: Commit** `New sheet: layout mode`.

---

### Task 7: Check in the browser

On a copied database, never the real one.

- [ ] **Step 1:** In each of the three looks at 1280 px: drag a box down, up and sideways, resize one, move one with the keyboard,
  move one to another page by the tab and by the menu, hide one and add it back. Expected: the box
  lands where the outline was, nothing overlaps, no box is lost; after "Hotovo" and a reload it looks the same.
- [ ] **Step 2:** PHB 2014: merge into one page, "Hotovo", then "Historie" → "Obnovit". Expected: the three
  pages are back, and the merged version is in the history. "Výchozí rozložení" + "Hotovo" stores no `pages`.
- [ ] **Step 3:** Delete the "Details" page of a filled character. Expected: its filled fields show under
  "Other fields", and all filled values are still shown.
- [ ] **Step 4:** Two tabs: rename a view in one, then without reloading add a view in the other.
  Expected: both changes are stored.
- [ ] **Step 5:** Stop the backend, press "Hotovo". Expected: message, the arrangement still on screen; start it again, press
  "Hotovo" again. Expected: saved.
- [ ] **Step 6:** All 9 combinations of look and default layout. Expected: no cut off numbers or headings (fix in the look's CSS).
- [ ] **Step 7:** 820 px with touch: the page scrolls, the strip drags. 375 px: no "Upravit rozložení", an arranged view
  shows in reading order. Diary in dark mode: panel and layout bar are readable.
- [ ] **Step 8:** A DM HP change during layout mode. Expected: the toast and value arrive, the draft stays.
- [ ] **Step 9:** Compare every field row before and after Steps 1–7, except `_layout` and the HP from Step 8. Expected: identical.
- [ ] **Step 10:** Full `npm test`, lint, build of a clean `git archive` copy. Commit any fixes.
