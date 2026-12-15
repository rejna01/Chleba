# New character sheet, part 3: Diary look, Cards layout, choosing a view — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The third look (the friend's cream-and-gold diary, with dark mode) and the one-page Cards
layout holding every field, and a way for a player to choose between the three default views.

**Architecture:** Builds on parts 1 and 2 (`FE/src/sheet/`). Four new section keys reuse existing
section types; Cards is one more JSON layout; Diary is one more CSS file. Choosing a view is a pure
function in `views.js` whose result is saved to `_layout` through the sheet's normal `onSave`.

**Tech Stack:** React 19 + Vite 7 (`FE/`), `node --test` on Node 20 (WSL `nvm use 20`).

**Spec:** `docs/superpowers/specs/2026-12-14-sheet-looks-and-layouts-design.md` (rollout step 3).
The view choice is a small part of step 4, brought forward: without it nobody can open the Diary.

## Global Constraints

- No existing field name changes meaning; check value formats stay (`"0.0"`/`"1.0"`/`"2.0"`);
  names starting with `_` are never shown as fields; `equipment` is written only by the player.
- The old picture sheet stays the default at `/:char`; a character without `_layout` still opens in PHB 2014.
- "Switching never overwrites": choosing a default view never changes or removes another view.
- "Cards = 1 long page", and "the Cards layout places everything".
- Palette, light: `--bg #f6f1e6`, `--card #fffaf0`, `--ink #2a2418`, `--gold #b8860b`,
  `--line #d9ccaa`, `--mut #7a6e55`, `--red #9b2c2c`; dark:
  `#14120e / #1e1b15 / #ece3cc / #e0b44a / #3a3426 / #a09580 / #e07a7a`. Dark follows the device's
  system setting and is not saved.
- Fonts must be free to self-host: Gelasio (`@fontsource/gelasio`, OFL-1.1, same widths as the
  friend's Georgia, includes Czech letters).
- `.gitignore` ignores `index.js` except under `FE/src/sheet/`; build a clean `git archive` copy before merging.
- Run tests from WSL in `~/DnD`: `npm test`. `BE_dnd/data/database.db` is never committed.

## Review Focus

1. A player picks Diary, then PHB 2014 again: the first view returns as it was, and no duplicate
   views pile up. Test in Task 2.
2. A player whose view has its own arranged `pages` picks that same default: the arranged view stays
   and the plain default opens beside it. Test in Task 2.
3. The sheet is open on `?page=spells` when the player switches to one-page Cards: it opens the only
   page, not an error. Test in Task 2.
4. Dark mode: text, inputs, the picture upload box, the DM flash and spell links stay readable.
   Checked in Task 4.
5. Every filled field is on Cards exactly once, so editing one copy can't leave a stale second one.
   Test in Task 1.

---

## File structure (changes only)

```
FE/src/sheet/sections/registry.js   + headerCards, detailsCards, spellcastingCards, attacksCards
FE/src/sheet/layouts/cards.json     new default layout; layouts/index.js registers it
FE/src/sheet/views.js               DEFAULT_VIEWS, openDefault; cards counts as built
FE/src/sheet/Sheet.jsx              three tool entries that choose a view
FE/src/sheet/looks/diary.css        new look; looks/index.js imports it and the font
FE/package.json                     + @fontsource/gelasio
```

---

### Task 1: The Cards layout

**Files:**
- Modify: `FE/src/sheet/sections/registry.js`, `FE/src/sheet/layouts/index.js`
- Create: `FE/src/sheet/layouts/cards.json`
- Test: `FE/src/sheet/layouts.test.js`

**Interfaces:**
- Produces: `DEFAULT_LAYOUTS.cards`, and these registry keys (no new section types):

| key | type | fields, in order | title / props |
|---|---|---|---|
| `headerCards` | labelled | characterName, race, classAndLevel, subclass, level, background, aligment, playerName, experiencePoints | "" ; banner `characterName`; labels as in `header2014`, plus race "Race / Species" |
| `detailsCards` | labelled | age, height, weight, eyes, skin, hair, characterName2 | "Details"; label characterName2 "Name (page 2)" |
| `spellcastingCards` | labelled | spellcastingClass, spellcastingAbility, spellcastingModifier, spellSaveDC, spellAttackBonus | "Spellcasting"; labels as in `spellcasting` and `spellcasting2014` |
| `attacksCards` | weapons | the fields of `weapons`, then attacsAndSpellcasting | "Attacks & Spellcasting"; `match` as in `weapons`; `{ minRows: 3, after: "attacsAndSpellcasting" }` |

- Layout: id `cards`, one page `{ id: "main", title: "Character", type: "sheet", columns: 12 }`,
  sections `key x,y,w,h`:

```
headerCards 0,0,9,5 · appearance 9,0,3,11 · armorClass 0,5,2,4 · initiative 2,5,2,2 ·
speed 2,7,2,2 · hitPoints 4,5,3,4 · hitDice 7,5,2,2 · deathSaves 7,7,2,2 ·
proficiencyBonus 0,9,2,2 · heroicInspiration 2,9,2,2 (title "Inspiration") ·
passivePerception 4,9,3,2 · size 7,9,2,2 ·
abilityStrength 0,11,2,9 · abilityDexterity 2,11,2,9 · abilityConstitution 4,11,2,9 ·
abilityIntelligence 6,11,2,9 · abilityWisdom 8,11,2,9 · abilityCharisma 10,11,2,9 ·
attacksCards 0,20,8,9 · coins 8,20,4,3 · attunement 8,23,4,6 ·
features2014 0,29,6,8 · classFeatures 6,29,6,8 ·
speciesTraits 0,37,4,6 · feats 4,37,4,6 · additionalFeatures2014 8,37,4,6 ·
training 0,43,4,6 · proficiencies2014 4,43,4,6 · languages 8,43,4,6 ·
spellcastingCards 0,49,4,6 · spellSlots 4,49,8,6 · spells 0,55,12,20 ·
equipment 0,75,6,8 · treasure2014 6,75,6,8 ·
personalityTraits2014 0,83,3,5 · ideals2014 3,83,3,5 · bonds2014 6,83,3,5 · flaws2014 9,83,3,5 ·
detailsCards 0,88,4,10 · backstory2014 4,88,8,10 · allies2014 0,98,12,10
```
  (Checked while planning: all 351 catalogue fields placed, none twice, no overlaps.)

- [ ] **Step 1: Write the failing tests** in `layouts.test.js` (the existing per-layout loop also
  covers Cards once it is registered):

```js
const cards = DEFAULT_LAYOUTS.cards?.pages;

test("Cards is one page", () => assert.equal(cards?.length, 1));

test("Cards places every known field exactly once", () => {
  const ids = cards[0].sections.flatMap((s) => SECTIONS[s.key].fields);
  assert.deepEqual([...ids].sort(), [...FIELDS.keys()].sort());
});

test("Cards also holds list rows past the fixed ones", () => {
  const extra = { weaponName9: "x", weaponNotes9: "x", cantrips9: "x", spellLevel1Spells20: "x", spellLevel1Spells20Range: "x" };
  assert.deepEqual(unplacedFields(extra, cards), []);
});
```

- [ ] **Step 2: Run** `npm test` → Expected: the three new tests FAIL (`DEFAULT_LAYOUTS.cards` undefined).
- [ ] **Step 3: Implement** the four registry keys, `cards.json`, and `cards` in `layouts/index.js`.
- [ ] **Step 4: Run** `npm test` → Expected: all pass.
- [ ] **Step 5: Commit** `"New sheet: Cards layout with every field on one page"`.

### Task 2: Choosing a default view

**Files:**
- Modify: `FE/src/sheet/views.js`, `FE/src/sheet/Sheet.jsx`
- Test: `FE/src/sheet/views.test.js`

**Interfaces:**
- Consumes: `DEFAULT_LAYOUTS.cards` (Task 1); `readViews(raw)` → `{ active, views }`.
- Produces, in `views.js`:
  - `DEFAULT_VIEWS`: `{ phb2014: { name: "PHB 2014", look: "phb2014" }, phb2024: { name: "PHB 2024", look: "phb2024" }, cards: { name: "Diary", look: "diary" } }`, keyed by base.
  - `openDefault(state, base): state` — a new state, never changing its input. If a view already has
    that base, its matching look and no `pages`, it becomes active; otherwise a view
    `{ id, name, look, base, history: [] }` is appended and made active. `id` is the base, or
    `base-2`, `base-3`, … if taken.
  - `displayView`'s `built` default gains look `"diary"` and base `"cards"`; the fallback stays `"phb2024"`.
- `Sheet.jsx`: three entries in `tools`, before "Starý deník": labels `Vzhled: PHB 2014`,
  `Vzhled: PHB 2024`, `Vzhled: Deník` (icon 🎨); each calls
  `onSave("_layout", JSON.stringify(openDefault(readViews(values._layout), base)))`. They work while
  value editing is locked (the spec keeps the two separate).

- [ ] **Step 1: Write the failing tests** in `views.test.js`. Change the "not-yet-built" test's view
  to `look: "neon", base: "grid"` (a conscious change: diary and cards are built now), and add:

```js
test("choosing Diary adds a view and keeps the first one", () => {
  const before = readViews(undefined);
  const s = openDefault(before, "cards");
  assert.equal(s.active, "cards");
  assert.deepEqual(s.views, [...DEFAULT.views, { id: "cards", name: "Diary", look: "diary", base: "cards", history: [] }]);
  assert.deepEqual(before, DEFAULT); // input untouched
  assert.equal(displayView(s).look, "diary");
  assert.deepEqual(displayView(s).pages, DEFAULT_LAYOUTS.cards.pages);
});

test("going back and forth adds no duplicates", () => {
  let s = readViews(undefined);
  for (const b of ["cards", "phb2014", "cards", "phb2014"]) s = openDefault(s, b);
  assert.equal(s.active, "default");
  assert.equal(s.views.length, 2);
});

test("an arranged view is kept; the plain default opens beside it", () => {
  const mine = { id: "cards", name: "Moje", look: "diary", base: "cards", pages: [], history: [] };
  const s = openDefault({ active: "cards", views: [mine] }, "cards");
  assert.deepEqual(s.views[0], mine);
  assert.equal(s.active, "cards-2");
  assert.equal(s.views[1].pages, undefined);
});

test("a page id the new view doesn't have means its first page", () => {
  assert.equal(resolvePage(DEFAULT_LAYOUTS.cards.pages, "spells").id, "main");
});
```
  (import `openDefault` from `./views.js` and `resolvePage` from `./pages.js`)

- [ ] **Step 2: Run** `npm test` → Expected: FAIL, `views.js` has no export `openDefault`.
- [ ] **Step 3: Implement** `DEFAULT_VIEWS`, `openDefault`, the `built` default and the tool entries.
- [ ] **Step 4: Run** `npm test`; `cd FE && npx eslint src/sheet` → Expected: all pass, no lint errors.
- [ ] **Step 5: Commit** `"New sheet: choose between the default views"`.

### Task 3: The Diary look

**Files:**
- Create: `FE/src/sheet/looks/diary.css`
- Modify: `FE/src/sheet/looks/index.js`, `FE/package.json`, `FE/package-lock.json`

**Interfaces:**
- Every rule is under `[data-look="diary"]`. Root: `color-scheme: light dark`; map the palette as
  `--sheet-bg` = bg, `--sheet-paper` = card, `--sheet-ink` = ink, `--sheet-muted` = mut,
  `--sheet-line` = line, `--sheet-accent` = gold; fonts `"Gelasio", Georgia, "Times New Roman", serif`
  for both. Dark values in `@media (prefers-color-scheme: dark)`.
- From the friend's CSS (`dnd-web/public/index.html`):
  - frames: 1px line border, radius 12px, padding 12px; no double lines or bevels;
  - headings: gold, 13px, uppercase, letter-spacing 1.5px, left-aligned, on top;
  - labels: muted, 11px, uppercase, letter-spacing 0.5px;
  - big numbers (`.sheet-big`, `.sheet-ability-mod` input) and the name banner: gold, bold;
    the ability circle becomes a box with a 1px line border and radius 10px;
  - long text (`.sheet-textarea`): 1px line border, radius 8px, padding 8px;
  - checks: 18px square, radius 4px, muted border; state 1 = gold with a white tick; state 2 = blue
    `#2f6fc4` with a white "E" (the friend's mark for expertise);
  - page tabs: pills (radius 20px), the open one gold with white text;
  - the picture upload box takes the card and ink colours, so it isn't a white block in dark mode.
- `looks/index.js`: import Gelasio 400 and 700 and `diary.css`; `LOOKS` gains `"diary"`.
- If the tabs or upload box can't be reached by class (CSS modules hash their names), add a plain
  class next to the hashed one: `sheet-tab` in `PageBar.jsx`; for the upload box use `.sheet-portrait > *`.

- [ ] **Step 1: Write the look**, install the font (`npm i @fontsource/gelasio` in `FE/`).
- [ ] **Step 2: Run** `npm test`; `cd FE && npx eslint src/sheet && npm run build` → Expected: all
  pass, build succeeds.
- [ ] **Step 3: Commit** `"New sheet: Diary look with dark mode"`.

### Task 4: Check it in the browser

- [ ] **Step 1:** Start the backend with `DB_FILE` on a fresh copy of the backup database, and Vite
  on port 5173, as background tasks.
- [ ] **Step 2:** On `/Z33v14n?sheet=new&page=spells`, choose "Vzhled: Deník": one page, no tabs, no
  "Other fields"; every filled stored value is shown once; ticks match; the choice survives a reload.
- [ ] **Step 3:** At 1280 px and 820 px, and at 375 px: nothing cut off, big numbers fill their boxes.
- [ ] **Step 4:** With `colorScheme: dark`: the background is `rgb(20, 18, 14)`; text, inputs, upload
  box, spell links and the flash after a DM `PUT /api/doc` are readable. Repeat in light.
- [ ] **Step 5:** Type a value and tick a skill in Diary, switch to PHB 2014: both show there; PHB 2014
  and PHB 2024 look as before.
- [ ] **Step 6:** Build a clean `git archive HEAD` copy (`npm ci && npm run build` in its `FE/`) →
  Expected: build succeeds. Stop the servers you started.
