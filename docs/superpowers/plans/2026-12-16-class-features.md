# Automatic fields, step 2: Class Features — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A box lists every class and subclass feature up to the character's level, opens its text on
a click, and keeps a short note of what the player picked.

**Architecture:** The download script also prepares one JSON file per class with its features fully
resolved (copies, nested references, options). The backend sends one class and one subclass. The
sheet filters by level and ticked books with pure functions, draws the 5etools text with a small
renderer, and shows it in a new section type that is in the default layouts.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 (`BE_dnd/`, CommonJS), `node --test`. No
new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-automatic-fields-design.md` (delivery step 2; "Dataset",
"Stored data", "2. Class Features", "Where the boxes appear").

## Global Constraints

- Nothing is stored by showing features. Only typing a note stores something, only in `_choices`.
- "The existing Class Features text box and its contents stay."
- "Levels above the character's are hidden, with 'Ukázat další levely' to look ahead."
- Features another book adds to a class show only if that book is ticked, and name that book.
- "Views the player already rearranged don't change." The box is offered there in layout mode.
- Without rules data: "Data pravidel nejsou nahraná"; everything else works as today.
- No text from the books in git; test data is invented.
- `equipment`, `_inventory`, `_dm` are never written. `BE_dnd/data/database.db` is never committed.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" is respected.
- Work in WSL `~/DnD`, branch `class-features` from `last`; tests with `npm test`, lint with
  `npx eslint src/sheet` in `FE/`.

## Decisions made here

- **One more file is downloaded**, `data/optionalfeatures.json` (155 kB, same commit): fighting
  styles, invocations, maneuvers and metamagic are only named in the class files.
- **Every opened feature has a note field**, not only recognised choices: many choices are only in the
  wording (Expertise, Ability Score Improvement). Features whose data holds a list of options or a
  feat reference also show "vyber" in the closed line until something is written.
- **The box is called "Features by Level"**, because "Class Features" is the text box that stays.
- **"Other fields" stays on the last page with ordinary boxes**, not on the new "Automatic" page.
- The class table and hit die come with steps 4 and 5, which use them.

## Review Focus

1. The server has the new code but the download wasn't run again (index without class files): the box
   says the data isn't there, and the windows from step 1 still work. Test in Task 2.
2. A text uses a tag or block the renderer doesn't know: the words show, never raw `{@…}`, never a
   crash. Test in Task 4, whole dataset in Task 6.
3. The level goes down or the subclass changes: notes of hidden features stay stored and come back.
   Test in Task 3.
4. `_choices` holds damaged text: features show without notes. Test in Task 3.
5. One class of a multiclass character isn't in the data: the others still show. Checked in Task 6.

---

### Task 1: Prepare the features of every class

**Files:**
- Create: `BE_dnd/rules/features.js`
- Modify: `BE_dnd/rules/fetch.js`
- Test: `BE_dnd/test/rulesFeatures.test.js`, `BE_dnd/test/rulesPrepare.test.js`

**Interfaces (produces):**
- `prepareClasses({ classFiles, optionalFeatures }): Map<string, ClassDetail>`, keyed by
  `classFile(name, source)`.
- `classFile(name, source): string`: lower case, every run of other characters than `a-z0-9` → `-`,
  e.g. `ranger-xphb.json`.
- `ClassDetail = { name, source, edition, subclassLevel, features: Feature[], subclasses: [{ name, short, source, features: Feature[] }] }`
- `Feature = { name, level, source, extra?: true, optional?: true, choose?: true, entries }`
- `fetchRules` also downloads `optionalfeatures.json` and writes `<dir>/class/<classFile>`, all before
  `index.json` is replaced.

Rules of the data:
- Reference parts: `name|class|classSource|level|source` and
  `name|class|classSource|short|subSource|level|source`; an empty classSource is `PHB`, an empty last
  source is the classSource (subSource). Matching ignores case.
- `extra`: the feature's source differs from the source of its class (subclass) **in the reference**,
  so Death Knight's borrowed Paladin features aren't extra. `optional`: `isClassFeatureVariant`.
- Features with `gainSubclassFeature` are only placeholders and are left out.
- A subclass without `subclassFeatures` takes them from its `_copy`; a feature with `_copy` takes
  `entries`, with `_mod.entries` `{ mode: "replaceArr", replace: { index }, items }` applied.
- `refSubclassFeature` directly in a feature's `entries` becomes its own line (the level is in the
  reference); anywhere deeper it is put in place as `{ type: "entries", name, entries }`, like every
  `refClassFeature` and `refOptionalfeature`. A `refOptionalfeature` with a level prerequisite also
  gets `minLevel`. `refFeat` becomes the text `{@feat …}`.
- A reference that doesn't resolve leaves its name; one that contains itself stops there.
- The first entry `{@i 3rd-level Drakewarden feature}` is dropped. An intro left without entries is dropped.
- `choose`: an `options` block or a `refFeat` is in the entries.

- [ ] **Step 1: Write the failing tests** on invented data:
  - `features come in level order without the subclass placeholders`
  - `an intro's features become their own lines`: intro "Drakewarden" (level 3) with refs to
    "Gift" and "Companion" → names `["Drakewarden", "Gift", "Companion"]`, all level 3
  - `a copied subclass and a copied feature have the original's text`
  - `replaceArr changes one entry of a copy`
  - `a feature from another book is extra, a borrowed one isn't`
  - `options carry their texts and the lowest level`: `choose === true`, option
    `{ type: "entries", name: "Archery", entries: [...] }`, one with `minLevel: 5`
  - `an unknown or circular reference leaves a name, not an error`
  - in `rulesPrepare.test.js`: `fetchRules` writes `class/ranger-xphb.json`; a failed
    `optionalfeatures.json` leaves the old index.
- [ ] **Step 2:** `npm test` → the new tests fail (module missing).
- [ ] **Step 3: Implement** `features.js`; extend `fetch.js`. Two classes with the same file name
  throw, before anything is replaced.
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5: Commit** "Rules: prepare the features of every class".

### Task 2: Class request and the notes field

**Files:**
- Modify: `BE_dnd/routes/rules.js`, `BE_dnd/sheet/catalogue.js` (`_choices` in `SHEET_DATA`)
- Test: `BE_dnd/test/rules.test.js`, `BE_dnd/test/catalogue.test.js`

**Interfaces (produces):**
- `GET /api/rules/class?name=&source=&sub=&subSource=` →
  `{ name, source, edition, subclassLevel, features, subclass: { name, source, features } | null }`,
  `Cache-Control: no-cache`. An unknown subclass is `subclass: null`.
- 404 `{ error: "Data pravidel nejsou nahraná" }` when `<dir>/class` doesn't exist;
  404 `{ error: "Povolání není v datech" }` when only this class is missing.

- [ ] **Step 1: Write the failing tests:** one class with its one subclass, without the other
  subclasses; no `sub`; unknown sub; unknown class; **index without a class folder**; a repeated
  `name` parameter and `name=../../x` → the "není v datech" 404; `_choices` is an allowed field.
- [ ] **Step 2:** `npm test` → they fail.
- [ ] **Step 3: Implement.** The file comes only from `classFile()`, and the stored `name` and `source`
  must equal the asked ones.
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5: Commit** "Rules API: one class with its features".

### Task 3: Which features show, and the notes

**Files:**
- Create: `FE/src/sheet/rules/features.js`
- Test: `FE/src/sheet/rules/features.test.js`

**Interfaces:**
- Consumes: `ClassDetail` answer (Task 2); a pick `{ name, source, sub, subSource, level }` from
  `currentClasses(values)`; `tickedBooks(values, index): Set`.
- Produces:
  - `featureLevels(detail, pick, ticked): [{ level, ahead: boolean, items: Item[] }]`, ascending;
    `ahead` = above the pick's level. `ticked === null` (index not loaded) shows extras too.
  - `Item = { id, name, book: string | null, optional, choose, entries }`, `book` only for extras;
    class features before subclass ones. `id = "<class>:<level>:<feature>"`, the key in `_choices`.
  - `needsSubclass(detail, pick): boolean`: no subclass found and the level is at least `subclassLevel`.
  - `readChoices(values): object`
  - `choiceSave(values, id, text): string`: the new `_choices` text; an empty note removes its key.

- [ ] **Step 1: Write the failing tests:** Ranger 7 has levels 1–7 not `ahead` and the rest `ahead`;
  an extra from an unticked book is missing, from a ticked one has its `book`; with `ticked` null it
  shows; `needsSubclass` at levels 2 and 3, and with a subclass; a note survives level 7 → 3 → 7 and a
  subclass change; `readChoices` for `"{oops"`, `"[]"`, `"5"`, `undefined` → `{}`, and non-text notes
  are ignored; `choiceSave` keeps the other notes and removes an emptied one.
- [ ] **Step 2:** `npm test` → they fail. **Step 3: Implement.** **Step 4:** all pass.
- [ ] **Step 5: Commit** "Features of a class by level, with the player's notes".

### Task 4: Text of the rules

**Files:**
- Create: `FE/src/sheet/rules/text.js`, `FE/src/sheet/rules/Entries.jsx`
- Test: `FE/src/sheet/rules/text.test.js`

**Interfaces (produces):**
- `parseText(text): [{ text, style?: "b" | "i" }]`
- `blockOf(entry): { kind: "text" | "group" | "list" | "table" | "quote", name?, minLevel?, parts?, items?, head?, rows? }`:
  every 5etools block as one of five kinds; `Entries.jsx` draws only these. An unknown type with
  `entries` or `entry` is a "group"; without them a "text" with its name, or nothing.
- `<Entries entries={…} />`

What a tag shows (parts split by `|`): `dc` → "DC 15"; `hit` → "+5"; `i`/`b`/`note` → their inner
text, styled, tags inside them read too; the given display text when there is one, at part 2 by
default, 1 for `dice` and `damage`, 3 for `deity`, 4 for `subclass` and `quickref`, 5 for
`classFeature`, 7 for `subclassFeature`; otherwise part 0, also for `filter` and unknown tags.
`abilityDc` → "<name> save DC = 8 + proficiency bonus + <Wisdom> modifier"; `abilityAttackMod` →
"<name> attack modifier = proficiency bonus + <Wisdom> modifier".

- [ ] **Step 1: Write the failing tests:** one line per rule above, from these real forms:
  `{@variantrule Long Rest|XPHB}` → "Long Rest"; `{@quickref Cover||3||total cover}` → "total cover";
  `{@class fighter|phb|Battle Master|Battle Master|phb|2-0}` → "Battle Master";
  `{@itemProperty L|XPHB|Light}` → "Light"; `{@damage 1d10}`; `{@b {@spell Bless} now}` → "Bless now",
  bold; `{@neverseen Thing|X}` → "Thing"; a lone `{@` and `}` → kept as written. Blocks: nested
  `entries`, `list` with `item`s, `table` with a `{ type: "cell", roll: { min: 1, max: 4 } }` → "1–4",
  `inset`, `statblock` → its name, an unknown type.
- [ ] **Step 2:** `npm test` → they fail. **Step 3: Implement**; a wide table scrolls inside its own
  box. **Step 4:** all pass, lint clean.
- [ ] **Step 5: Commit** "Rules text for the new boxes".

### Task 5: The box

**Files:**
- Create: `FE/src/sheet/rules/useClassDetails.js`, `FE/src/sheet/sections/features.jsx`
- Modify: `FE/src/sheet/sections/{registry,types,index}.js`, `layouts/{cards,phb2014,phb2024}.json`,
  `editPages.js`, `pages.js`, `Sheet.jsx`, `useFittingRows.js`, `looks/base.css`
- Test: `FE/src/sheet/layouts.test.js`, `editPages.test.js`, `pages.test.js`

**Interfaces:**
- Consumes: everything above; `onPickClass` (step 1), `RulesState`, `useRules`.
- Produces: section `classFeaturesAuto` = `{ type: "features", title: "Features by Level", fields: [], props: {} }`;
  `useClassDetails(picks): { details: Map<string, ClassDetail | "missing">, state: "loading" | "ready" | "missing" | "failed", retry }`,
  each class kept once loaded, an answer for a pick that changed meanwhile ignored;
  `lastFieldPage(pages): page | undefined`.

Layouts: Deník, page Features: the new box at `0,0`, 12 × 14, the others 14 rows lower. PHB 2014 and
2024: a last page `{ "id": "automatic", "title": "Automatic" }` with the box at `0,0`, 12 × 20.

- [ ] **Step 1: Write the failing tests:** each default layout places `classFeaturesAuto` once;
  in an arranged view without it, `hiddenSections` lists it with `covered: false` (a box without
  fields is never covered); a stored arrangement draws the same pages as before; `lastFieldPage` skips
  the Automatic page. **Step 2:** they fail.
- [ ] **Step 3: Implement the box.**
  - For each class a heading ("Ranger 10 · Drakewarden", only for several classes), then levels with
    their features; a feature is a `<details>`: name, book of an extra, "volitelné", the note; opened:
    the text and the field "Co sis vybral / poznámka".
  - Choose without a note → "vyber". `needsSubclass` → "Vyber podtřídu" at its level.
  - "Ukázat další levely" / "Skrýt další levely" at the bottom, not stored; later levels are lighter.
  - No pick: "Vyber povolání, ať se tu ukážou schopnosti." and the button "Vybrat povolání"; nothing
    is loaded. Class missing from the data: "<name> není v datech pravidel." and the others still show.
  - The note saves when the player leaves the field, through `onSave("_choices", …)`. Read-only
    without editing. In layout mode nothing in it opens or saves.
  - After its data arrives in layout mode the box gets enough rows (`useFittingRows` measures again).
- [ ] **Step 4:** `npm test`, lint and `npx vite build` pass.
- [ ] **Step 5: Commit** "New sheet: features by level".

### Task 6: The whole dataset and the browser

**Files:**
- Create: `BE_dnd/rules/check.mjs` (run by hand: `node BE_dnd/rules/check.mjs`, not part of `npm test`)

- [ ] **Step 1:** Download the data again (after the user's go-ahead) and write the check: every class
  with every subclass at levels 1–20 gives features; feature ids are unique within a class and
  subclass; no reference is left unresolved; no shown text contains `{@`; every block type is known.
  Expected: `40 classes, 367 subclasses: OK`.
- [ ] **Step 2: Browser,** on a copy of the test data: Zeevian (Ranger 10, Drakewarden: Drake
  Companion at 3, Bond of Fang and Scale at 7, nothing above 10 until asked), Keryth (Circle of the
  Stars), Shade (Assassin), a Paladin / Warlock, one class renamed to something unknown, one character
  without a pick. Notes typed with the real keyboard, reload, another level. All three looks; 1280, 820
  and 375 px; an arranged view; layout mode; no data; a failed request; "Zakázat editaci".
- [ ] **Step 3:** The old sheet and the DM data are the same as before; `equipment` and `classFeatures`
  texts unchanged. Clean build from `git archive`.
- [ ] **Step 4: Commit** "Rules: check of the whole dataset". Then the final review.
