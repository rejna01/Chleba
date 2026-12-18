# Character creation step by step — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player creates a filled-in level 1 character from their list, by the 2014 or 2024 rules.

**Architecture:** The rules preparation gets species, backgrounds and what classes give at level 1. One pure module
turns the player's choices into sheet fields with the sheet's own calculations. A page edits the choices, and the existing
endpoint for new characters stores all fields at once.

**Tech Stack:** React 19, react-router, Express 5, better-sqlite3, `node --test`. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-18-character-creation-design.md`

## Global Constraints

- Never write `equipment`, `_inventory`, `_dm`, `cp`, `sp`, `ep`, `gp`, `pp`.
- Rules data and `BE_dnd/data/database.db` are never committed; tests use invented classes, species and names.
- Titles English, buttons and messages Czech. Default layouts don't change. `~/dnd2` and `BE/` stay untouched.
- The download of `races.json` and `backgrounds.json` (here, later on the server) needs the user's yes.
- Commit only named paths; messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A choice changed after others depend on it (class, rules switch, background): no skill, bonus or feat of the old one is stored. (Task 4)
2. The answer to "Vytvořit" is lost, or it is pressed twice: one character, and the page says what happened. (Tasks 3, 5)
3. Data with a shape nobody expected (bonus, skill or speed): left to the player by name, never guessed and never a broken page. (Task 1)
4. Older characters with their own choice of books lose nothing when new books join the list. (Task 2)
5. Everything skipped but the name: the character is the same as today's empty one, with no zeros or "NaN". (Task 4)

---

### Task 1: Species, backgrounds and level 1 of classes in the rules data

**Files:** Create `BE_dnd/rules/origins.js`; Modify `BE_dnd/rules/features.js`, `BE_dnd/rules/fetch.js`, `BE_dnd/rules/prepare.js`, `BE_dnd/rules/check.mjs`; Test `BE_dnd/test/rulesOrigins.test.js`, `BE_dnd/test/rulesFeatures.test.js`

**Interfaces (produces):**
- `prepareOrigins({ races, backgrounds }) -> { species: [Origin], backgrounds: [Origin], texts: { "species|Name|SRC": entries, "background|Name|SRC": entries } }`
- `Origin = { name, source, edition, bonus: [Bonus], skills: Skills, feats: Feats, speed: "30" | null, size: [text], languages: [text], tools: [text], traits: [text], unknown: [key] }`
- `Bonus` (the list holds alternatives) `= { fixed: { dex: 2 }, choose: [{ from: ["str", …], amounts: [2, 1] }] }`
- `Skills = { fixed: ["stealth"], choose: [{ from: [ids], count }] }` with the sheet's ids (`sleightOfHand`); `Feats = { fixed: [{ name, source }], choose: [{ category, count }] }`
- each class detail gets `start: { saves: ["str", "dex"], skills: Skills, armor: ["light", "medium", "heavy", "shield"], weapons: [text], tools: [text], equipment: entries | null }`
- `prepareIndex({ …, species, backgrounds })`: books also count `species` and `backgrounds`

- [ ] **Failing tests** with invented data:
  - fixed `{ dex: 2, wis: 1 }`; `{ choose: { from, count: 2 } }` gives amounts `[1, 1]`; `choose.weighted` with weights `[2, 1]` and `[1, 1, 1]` gives two alternatives;
  - a subrace becomes "Elf (High)" with the race's and its own bonuses, traits and languages together; an unnamed subrace is "Human"; a race whose subraces are all named isn't offered alone;
  - `_copy` takes what it doesn't say from the original, a copy of itself doesn't hang; `_versions` without `abstract` parts become "Elf (Wood)" with their own speed, an unreadable one is left out and the base stays;
  - speed `30`, `{ walk: 30, fly: true }` is `"30, fly 30"`; skills `{ any: 2 }` lists all 18; feats `"alert|xphb"`, `{ any: 1 }` and `{ anyFromCategory }`; "magic initiate; cleric|xphb" is named "Magic Initiate (Cleric)" with the source;
  - an unknown key in a bonus, skill or speed is in `unknown`, the value is empty and the rest of the origin is there;
  - NPC races and entries with `_copy` to nothing are left out; a book with only species is counted;
  - class `start` for `choose`, `any` and a class copied from another; equipment from `default` (2014) and `entries` (2024).
- [ ] Run `node --test BE_dnd/test/rulesOrigins.test.js BE_dnd/test/rulesFeatures.test.js`; expected FAIL.
- [ ] Implement. `fetch.js` loads both files through `ifThere`, so `--local` without them still prepares the rest; writes `origins.json` and `originTexts.json` by `replaceFile`.
- [ ] Run again; expected PASS.
- [ ] **Download (the user's yes is in "Build it")**: `node BE_dnd/rules/fetch.js --missing`; expected: prints `downloading races.json` and `downloading backgrounds.json` and nothing else.
- [ ] `check.mjs` lists every `unknown`, and origins of PHB and XPHB without a speed or skills. Read all of it; each line is fixed or written into the ledger with the reason.
- [ ] Commit (code and tests only; `git status` shows no data file).

### Task 2: API of the new data, older choices of books

**Files:** Modify `BE_dnd/routes/rules.js`, `FE/src/sheet/rules/books.js`; Test `BE_dnd/test/rules.test.js`, `FE/src/sheet/rules/books.test.js`

**Interfaces (produces):** `GET /api/rules/origins -> { species, backgrounds }`; `GET /api/rules/origin?kind=species|background&name=&source= -> { name, source, entries }`.

- [ ] Failing tests: 404 "Data pravidel nejsou nahraná" without the files, 404 for an unknown name, kind, `__proto__` and repeated parameters, never 500;
  `bookContents` says "2 druhy, 1 background"; with an index that has new species-only books, `tickedBooks` of a stored choice (with and without `"*"`) has exactly the books it had before;
  a book with creatures and species only still counts as `creaturesOnly`.
- [ ] Run, expected FAIL; implement (`creaturesOnly` doesn't change); expected PASS; commit.

### Task 3: Creating with fields

**Files:** Modify `BE_dnd/players/store.js`, `BE_dnd/routes/players.js`, `FE/src/players/api.js`; Test `BE_dnd/test/players.test.js`, `BE_dnd/test/playersApi.test.js`

**Interfaces:** `create({ id, name, key, fields = {} }) -> { id } | { problem, bad?: true }`; `POST …/characters` `{ id, characterName, fields }`, 400 when `bad`.

- [ ] Failing tests: the fields and the name are stored together; `characterName` and `playerName` in `fields` don't win over the form; `equipment`, `_inventory`, `_dm`, `gp`, an unknown name, a number instead of text, an array, more than 200 fields and a text over 20 000 characters give 400 and not one row, no line in the list either;
  a taken address gives 409 and the other character's rows are equal; two requests at once make one; the event has the stored fields; without `fields` everything is as before.
- [ ] Run, expected FAIL; implement with `isAllowedField`; all BE tests PASS; commit.

### Task 4: From choices to fields

**Files:** Create `FE/src/players/create/draft.js`, `FE/src/players/create/scores.js`, `FE/src/players/create/fields.js`; Test a `.test.js` beside each (the folder is already in `npm test`)

**Interfaces (produces):**
- `scores.js`: `STANDARD = [15, 14, 13, 12, 10, 8]`, `pointsLeft(scores) -> number` (27 minus the costs), `scoresProblem(method, scores) -> "" | text`
- `draft.js`: `EMPTY = { edition: "2024", name: "", id: null, cls: null, species: null, background: null, method: "standard", scores: {}, bonus: { at: 0, picks: [] }, skills: [], feats: [], profText: null, books: null }`; `change(draft, part, data) -> draft` (drops what no longer applies); `bonusSource(draft, data) -> { alternatives, free }`; `skillChoices(draft, data) -> { fixed, groups: [{ from, count, picked }] }`; `readDraft(text) -> draft | null`
- `fields.js`: `createFields({ draft, index, detail, species, background }) -> { fields, skipped: [text], todo: [text] }`

`data = { index, detail, species, background }`, the last three null until picked or for own ones (`{ name, own: true }`).

- [ ] Failing tests:
  - point buy: all 8 leaves 27, `15, 15, 15, 8, 8, 8` leaves 0, 16 and 7 are problems; the standard array with a value twice is a problem;
  - 2024: the background's +2/+1 counts and a 2014 race's bonus doesn't; 2014 the other way round; own background gives a free choice; 19 + 2 is 20; the same ability can't take both parts;
  - changing the class drops the old class's skills and keeps the rest; changing the edition drops bonuses; changing the background drops its feat and its bonus;
  - a skill from both species and background gives one free choice, and it can't be one already had;
  - a full character: invented class with hit die 10, Con 14, saves str and dex → every field of the spec's table has the expected text; `calculate(fields)` afterwards returns `{}`;
  - HP with Tough and a Dwarf; die 6 with Con 1 is 1; a 2014 half caster stores no slots or spell numbers; a warlock stores its one slot;
  - `raiseHitDice("1d10", 1, 10, true)` is `"2d10"` and `currentClasses(fields)` reads the class back, so Level Up can continue;
  - only a name: `fields` is `{}`; only a class: no HP, no modifiers; only some scores filled in: numbers just for those; no value ever contains `NaN`, `undefined` or `null`; none of the forbidden names appears;
  - `readDraft` of damaged text, an older shape or someone else's keys is `null`.
- [ ] Run `node --test FE/src/players/`; expected FAIL.
- [ ] Implement with `derived`, `pickSaves`, `slotTotals`, `hpExtras`, `addFeat`, `booksValue`, `proficiencyAt`; export `numbers` from `levelUp.js` for initiative, passive Perception and spells instead of writing them again.
- [ ] Expected PASS; commit.

### Task 5: The page

**Files:** Create `FE/src/players/create/CreatePage.jsx`, `FE/src/players/create/OriginChoice.jsx`, `FE/src/players/create/Abilities.jsx`, `FE/src/players/create/Skills.jsx`, `FE/src/players/create/Summary.jsx`, `FE/src/players/create/useOrigins.js`, `FE/src/players/create/Create.module.css`; Modify `FE/src/App.jsx`, `FE/src/players/PlayerPage.jsx`, `FE/src/players/Forms.jsx`

**Interfaces:** consumes Task 4, `useRules`, `useClassDetails`, `ClassChoice`, `FeatChoice`, `Entries`; route `/player/:name/nova`; `NewForm` gets its name and address boxes as `NameBoxes({ name, id, onName, onId })`, used by both.

- [ ] "+ Nová postava" shows "Prázdný deník" and "Krok za krokem"; the empty one works as before. "Vytvořit novou postavu na téhle adrese" passes the address to either.
- [ ] The page as in the spec. The draft is kept in `localStorage` as `newCharacter:<player key>`; "Zrušit" asks only when something is filled in.
- [ ] "Vytvořit" is blocked while one request runs. 409 keeps all choices and moves focus to the address. No answer: the page loads the list; if the address is there it says "Postava už je vytvořená" with a link, otherwise "Server neodpověděl. Zkus to znovu."
- [ ] "Zkopírovat" uses `navigator.clipboard`; when it is missing or refused, the text gets selected and the page says to copy it by hand.
- [ ] Without data, with an older preparation (a class without `start`) and for a player who doesn't exist: a sentence and a way on, no blank page.
- [ ] Lint, build and all tests pass; commit.

### Task 6: Whole check

- [ ] In a browser on a copy of the database: a 2024 Ranger and a 2014 one; a caster, a warlock, a class without spells; own species and background; everything skipped; then each opens in both deníks with the same numbers, "Dopočítat" offers nothing, Level Up to 2 works and the DM Screen's list has it.
- [ ] Change class, background and rules after everything is filled in; reload in the middle; press Vytvořit twice; stop the server before the answer; take the address from another tab.
- [ ] Phone width 375 px without sideways scrolling, keyboard only, focus after opening and closing each choice.
- [ ] `equipment` and coins of the new characters are empty; other characters in the copy are unchanged.
- [ ] One independent review with the Review Focus above, fixes with a failing test first, everything green.
- [ ] Before deploying, ask for: merge into `last`, push to GitHub, deploy, and the download of the two files on the server (`--missing`), after a backup of the database.
