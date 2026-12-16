# Automatic fields, step 3: Feats List — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A box lists the character's feats: added from a search or found in the player's own texts,
opened to read, with a level and a note, and removable.

**Architecture:** The prepared rules index gets a line per feat (name, book, category, prerequisite);
the texts go to one prepared file that the backend reads for one feat at a time. The list is the
hidden field `_feats`, saved over the text it was based on, like `_choices`. Searching, checking
prerequisites and finding names in texts are pure functions; the box and the search window use them.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 (`BE_dnd/`, CommonJS), `node --test`. No
new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-automatic-fields-design.md` (delivery step 3; "Dataset",
"Stored data", "3. Feats list", "Where the boxes appear").

## Global Constraints

- Only the player's click or typing in this box stores anything, and only in `_feats`.
- "Those texts are only read": Features & Traits, Additional Features & Traits and Feats never change.
- "An unmet one gives a warning, never a block."
- "Remove asks first."
- Unticking a book never removes a feat from the list; it only leaves the search.
- "Views the player already rearranged don't change." The box is offered there in layout mode.
- Without rules data: "Data pravidel nejsou nahraná"; everything else works as today.
- No text from the books in git; test data is invented.
- `equipment`, `_inventory`, `_dm` are never written. `BE_dnd/data/database.db` is never committed.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" is respected.
- Work in WSL `~/DnD`, branch `feats-list` from `last`; tests with `npm test`, lint with
  `npx eslint src/sheet` in `FE/`.

## Decisions made here

- **Nothing new is downloaded.** `feats.json` is already in the `raw` folder on both machines.
  `node BE_dnd/rules/fetch.js --local` prepares everything again from there.
- **The ability increase is written out.** 185 of 317 feats have it only as data, so their text would
  miss a rule. It becomes the first part of the text.
- **The box is called "Feats List"**, because "Feats" is the text box that stays.
- **Edition:** feats with a category are 2024, the others 2014. Both show in the search, 2024 first.
- **Only three prerequisites are judged:** level, ability score and another feat. The others (species,
  spellcasting, armor, campaign, ...) are shown as text without a verdict, so a warning is never wrong
  because of how a player wrote something.
- **Names in texts count only with a capital first letter.** Otherwise "healer" or "skilled" in a
  sentence is offered. "Fey Touched" and "Fey-Touched" are the same name. "Ability Score Improvement"
  is never offered.
- **Found names are offered in the window, and in the box only while the list is empty.** So a wrong
  one never has to be dismissed.
- Limited uses of feats (Lucky) come with step 4's Resources box.

## Review Focus

1. The server has the new code but the data wasn't prepared again (index without `feats`): the window
   and an opened feat say the data isn't there; Povolání, Knihy and Features by Level still work.
   Tests in Tasks 2 and 3.
2. Two devices add a feat at the same time, or one edits a note while the other removes another feat:
   both changes stay. Test in Task 4.
3. `_feats` holds damaged text or broken entries: readable entries show, nothing crashes, and the
   stored text stays until the player changes the list. Test in Task 4.
4. A feat in the list isn't in the data (renamed, homebrew, removed book): its line, note and Remove
   still work. Checked in Task 6.
5. Empty or unreadable ability scores and levels ("", "18 (+4)"): no warning from what can't be read.
   Test in Task 3.

---

### Task 1: Prepare the feats

**Files:**
- Create: `BE_dnd/rules/feats.js`
- Modify: `BE_dnd/rules/prepare.js`, `BE_dnd/rules/fetch.js`
- Test: `BE_dnd/test/rulesFeats.test.js`, `BE_dnd/test/rulesPrepare.test.js`

**Interfaces (produces):**
- `prepareFeats(feats): { list: FeatLine[], texts: { "<name>|<source>": entries } }`, both without
  changing the input; `list` sorted by name, then source.
- `FeatLine = { name, source, edition: "2024" | "2014", category: string | null, repeatable?: true, needs?: Need[] }`
- `Need = { text, level?: number, className?: string, abilities?: [{ dex: 13, ... }], feats?: string[] }`.
  `needs` are alternatives: one met is enough. Within a Need everything must hold, except that one of
  `abilities` and one of `feats` is enough. `className`: the level is in that class.
- The index gets `feats: FeatLine[]`; `fetchRules` writes `<dir>/feats.json` (`texts`) before the index.
- `fetchRules({ dir, get })` stays; `--local` on the command line passes a `get` that reads `<dir>/raw`.

Rules of the data:
- Categories: `G` General, `O` Origin, `EB` Epic Boon, `D` Dragonmark, `DG` Dark Gift, `FS` and every
  `FS:…` Fighting Style.
- `text` is English, parts joined with ", ": "Level 4+", "Level 1+ Sorcerer", "Dexterity 13",
  "Strength 13 or Dexterity 13", "Elf (drow)", "Spellcasting or Pact Magic", "Martial weapons",
  "Medium armor", "Dragonlance campaign". A feat reference shows its third part, else the first, with
  capital letters. `otherSummary` shows its `entry`, `other` its text; `exclusiveFeatCategory` shows
  "No other Dragonmark feat". An unknown kind of prerequisite shows "Special", never an error.
- Ability increase, unless `hidden`, as the first entry
  `{ type: "entries", name: "Ability Score Increase", entries: [text] }`:
  `{ cha: 1 }` → "Increase your Charisma score by 1, to a maximum of 20."; `choose.from` with two or
  more → "Increase your Strength or Dexterity score by 1, …"; all six → "Increase one ability score of
  your choice by 1, …"; `amount` and `max` replace 1 and 20; `choose.entry` is used as it is.

- [ ] **Step 1: Write the failing tests** on invented data:
  - `a feat's line has its edition, category and needs, not its text`
  - `alternatives stay separate`: `[{ level: 4, ability: [{ str: 13 }] }, { level: 4, ability: [{ dex: 13 }] }]`
    → two needs, texts "Level 4+, Strength 13" and "Level 4+, Dexterity 13"
  - `each kind of prerequisite has words`: one line for every example above
  - `an ability increase is written into the text`: one line for every rule above, and none for `hidden`
  - in `rulesPrepare.test.js`: the index has `feats`; `fetchRules` writes `feats.json`; a second run with
    a `get` reading `raw` gives the same index.
- [ ] **Step 2:** `npm test` → the new tests fail.
- [ ] **Step 3: Implement.** **Step 4:** `npm test` → all pass.
- [ ] **Step 5: Commit** "Rules: prepare the feats".

### Task 2: Feat request and the list's field

**Files:**
- Modify: `BE_dnd/routes/rules.js`, `BE_dnd/routes/fields.js` (`_feats` in `COMPARED`),
  `BE_dnd/sheet/catalogue.js` (`_feats` in `SHEET_DATA`)
- Test: `BE_dnd/test/rules.test.js`, `fields.test.js`, `catalogue.test.js`

**Interfaces (produces):**
- `GET /api/rules/feat?name=&source=` → `{ name, source, entries }`, `Cache-Control: no-cache`.
- 404 `{ error: "Data pravidel nejsou nahraná" }` without `feats.json`;
  404 `{ error: "Feat není v datech" }` when only this feat is missing.

- [ ] **Step 1: Write the failing tests:** a feat; the same name from another book; unknown feat; a
  repeated `name` parameter, `name=__proto__` and no parameters → "není v datech"; **no `feats.json`**;
  `_feats` is allowed; a late save of `_feats` with an old `expected` gets 409 with `current`.
- [ ] **Step 2:** they fail. **Step 3: Implement.** **Step 4:** all pass.
- [ ] **Step 5: Commit** "Rules API: one feat".

### Task 3: Search, prerequisites, names in texts

**Files:**
- Create: `FE/src/sheet/rules/feats.js`
- Test: `FE/src/sheet/rules/feats.test.js`

**Interfaces:**
- Consumes: `index.feats` (Task 1); `tickedBooks(values, index)`, `currentClasses(values)`,
  `matches(name, search)`, `withClassSplit(values)`.
- Produces:
  - `featOptions(index, ticked, search, category): { feats: FeatLine[], hidden: number }`, 2024 first,
    then by name; `category` null = all; `hidden` = matches in unticked books, as in `classOptions`.
  - `unmet(feat, values, list): string | null`: the first Need's `text` when every alternative has
    something that is certainly not met; null when there are no needs or anything can't be judged.
  - `foundFeats(index, values, list): FeatLine[]`: named in `featuresAndTraits`,
    `additionalFeaturesAndTraits` or `feats`, not in the list yet; one line per name: ticked book
    first, then 2024, then the newest book.

- [ ] **Step 1: Write the failing tests:**
  - options: search, category, unticked counted in `hidden`, 2024 before 2014
  - `unmet`: level 3 for "Level 4+" → text; level 4 → null; Ranger 4 / Wizard 1 for "Level 4+
    Wizard" → text; Strength 12, Dexterity 14 with the two alternatives → null; both 12 → text; feat
    needed, in the list → null, missing → text; **score "" or "x", no level → null**; "18 (+4)" → 18
  - `foundFeats`: "Lucky - 3x za den" → Lucky; "lucky" → nothing; "Healer's Kit" → nothing;
    "Fey Touched" → one line; "Crossbow Expert" doesn't also give a shorter name inside it; one already
    in the list is left out; "Ability Score Improvement" → nothing; **index without `feats`** → `[]`.
- [ ] **Step 2:** they fail. **Step 3: Implement.** **Step 4:** all pass.
- [ ] **Step 5: Commit** "Feats: search, prerequisites, names in the player's texts".

### Task 4: The list and saving it

**Files:**
- Create: `FE/src/sheet/rules/featList.js`, `FE/src/sheet/rules/useFeats.js`
- Modify: `FE/src/sheet/Sheet.jsx` (`savedHere` also counts `_feats`)
- Test: `FE/src/sheet/rules/featList.test.js`

**Interfaces (produces):**
- `Feat = { id, name, source?, level?, note? }`; no `source` = the player's own.
- `readFeats(raw): Feat[]`: entries without a text `id` and `name` are skipped, wrong `level` or
  `note` dropped; damaged text → `[]`.
- Pure changes of the stored text, `(raw) => raw`: `addFeat(feat)`, `editFeat(id, { level, note })`,
  `removeFeat(id)`. Adding an `id` that is there changes nothing (a repeated request); editing a removed
  feat changes nothing; unreadable entries of a readable list are kept.
- `useFeats(char, raw, onStored): { feats, add, edit, remove, error, clearError }`: `add(feat)` makes
  the `id`. Changes show at once, are saved one after another with `saveCompared` on `_feats`, and one
  that failed stays shown and goes out with the next.

- [ ] **Step 1: Write the failing tests:** every rule above, and with the comparing server from
  `saveCompared.test.js`: **two devices each add a feat → both are stored; one edits a note while
  another removes a different feat → both changes are stored.**
- [ ] **Step 2:** they fail. **Step 3: Implement.** **Step 4:** all pass, lint clean.
- [ ] **Step 5: Commit** "Feats: the character's list".

### Task 5: The box and the search window

**Files:**
- Create: `FE/src/sheet/sections/feats.jsx`, `FE/src/sheet/rules/FeatPanel.jsx`, `FE/src/sheet/rules/useFeatText.js`
- Modify: `sections/{registry,types,index}.js`, `sections/features.jsx` (export `Note`),
  `layouts/{cards,phb2014,phb2024}.json`, `Sheet.jsx`, `looks/base.css`
- Test: `FE/src/sheet/layouts.test.js`

**Interfaces:**
- Consumes: everything above; `Entries`, `RulesState`, `Panel`, `Note` (saves on leaving the field
  and when it disappears).
- Produces: section `featsAuto` = `{ type: "feats", title: "Feats List", fields: [], props: {} }`;
  section props `feats`, `onFeat: { edit, remove }`, `onAddFeat` (opens the window; undefined in layout
  mode); `useFeatText(feat, open)`: loaded when first opened, kept, same answers as `useClassDetails`.

Layouts, next to Features by Level: in Deník (page Features) it becomes 8 wide and the new box is at
`8,0`, 4 × 14, nothing else moves; in PHB 2014 and 2024 (page Automatic) 8 wide and `8,0`, 4 × 20.

- [ ] **Step 1: Write the failing test:** each default layout places `featsAuto` once, without
  overlaps. **Step 2:** it fails.
- [ ] **Step 3: Implement the box.**
  - A line: name, "lvl 4" if set, the start of the note; opened: book and category, prerequisite, the
    text, fields "Level" and "Poznámka", "Odebrat" → "Opravdu odebrat <name>?" with "Ano" / "Ne".
  - An own feat: "Vlastní", its text is the note. Not in the data: "<name> není v datech pravidel."
  - "+ Feat" at the bottom. Empty list: "Zatím žádné featy." and, if any, "Našel jsem v textu: Lucky,
    Sharpshooter" with the button "Vybrat".
  - Read-only without editing. In layout mode nothing in it opens or saves, and the box gets enough
    rows ("load" event, as in Features by Level).
- [ ] **Step 4: Implement the window** "Přidat feat":
  - on top "Našel jsem v textu", each found name with its book and "Přidat";
  - search, category buttons, results with book, edition and category; opening one shows its text,
    prerequisite, and "⚠ Nesplňuješ: Level 4+" when `unmet`; "Přidat" adds it and the window stays open;
  - one already in the list says "už máš"; it can be added again only if `repeatable`;
  - "Další N v nevybraných knihách" and "Knihy: N vybráno", as in Povolání;
  - "+ Vlastní feat": name (required) and text. Works without rules data too.
- [ ] **Step 5:** `npm test`, lint and `npx vite build` pass.
- [ ] **Step 6: Commit** "New sheet: feats list".

### Task 6: The whole dataset and the browser

**Files:**
- Modify: `BE_dnd/rules/check.mjs`

- [ ] **Step 1:** `node BE_dnd/rules/fetch.js --local`, then extend the check: every feat has text and a
  known category; no shown text or prerequisite contains `{@` or "undefined"; every block type is
  known; no prerequisite is "Special" except the listed `otherSummary` kind; each feat with a visible
  ability increase has that part. Expected: `317 feats: OK` beside the classes line.
- [ ] **Step 2:** Names found in the players' real texts (test copy): Zeevian gets Lucky, Sharpshooter,
  Crossbow Expert and Tavern Brawler; read the whole list for false ones.
- [ ] **Step 3: Browser,** on a copy of the test data: add from the texts, from the search, an own one;
  note typed and pasted with the real keyboard; remove; reload; two devices; unmet prerequisite; a feat
  not in the data; unticked book. All three looks; 1280, 820 and 375 px; an arranged view; layout mode;
  no data, old data, a failed request; "Zakázat editaci".
- [ ] **Step 4:** Only `_feats` changed in the data. Clean build from `git archive`.
- [ ] **Step 5: Commit** "Rules: check the feats". Then the final review.

**Deploy (after the user's yes):** as before, then on the server
`docker exec dnd-journal-1 node BE_dnd/rules/fetch.js --local`.
