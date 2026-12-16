# Automatic fields, step 6: Companions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Companions" box with the statblock and own HP of any creature from the rules data, where
Zeevian's drake grows with him.

**Architecture:** `fetch.js` also downloads the creatures and prepares each one as ready text plus the
few values that depend on the character. The sheet loads the list only when the search opens, and one
statblock per companion. Pure functions put the character's numbers in; `_companions` keeps only what
the player decided (name, HP, choices), so levels and proficiency always apply by themselves.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 + better-sqlite3 (`BE_dnd/`, CommonJS),
`node --test`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-automatic-fields-design.md` (delivery step 6; "Dataset",
"Stored data", "Books", "6. Companions", "Where the boxes appear").

## Global Constraints

- "An unknown wording is shown as written, with a field to type the number. Never a wrong guess."
- "Creatures the character's class or subclass brings come first, then the usual familiars."
- "Unticking never removes anything." A companion already added stays and works.
- "A sheet that doesn't open because the dataset is missing or a name isn't found" is a failure. Data
  prepared before this step has no creatures; everything else must work with it.
- No text from the books in git: not in tests, not in `growth.json`. Test creatures are invented.
- **Each download needs the user's go-ahead**, on this computer and again on the server.
- `equipment`, `_inventory`, `_dm` are never written. `BE_dnd/data/database.db` is never committed.
- Not in this step: companions on the DM Screen, Wild Shape, counting a creature's "3/Day" uses.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" is respected.
- Work in WSL `~/DnD`, branch `companions` from `last`; tests with `npm test`, lint with
  `npx eslint src/sheet` in `FE/`.

## Decisions made here

- **The creature list is its own request**, `GET /api/rules/creatures`, not a part of the index. 4692
  creatures would make every sheet load several times more than today.
- **HP is stored only once it differs from full.** A drake at full HP goes from 55 to 60 at the next
  level by itself; a damaged one keeps its current number.
- **The player can type their own AC and max HP** for any companion (`typed`). It serves unknown
  wordings and rolled HP. The calculated number stays visible beside it.
- **The drake's later abilities are opened from the Ranger's own features** (Bond of Fang and Scale,
  Drake's Breath, Perfected Bond) in a part called "From your class". `growth.json` holds only numbers
  and names.
- **Growth goes by the class level**, not the character level (Ranger 10 / Druid 2 has a level 10 drake).
- **Old book choices:** characters who already chose books never saw Monster Manual in the list. Until
  they change the list again, creature-only books follow the default. A `"*"` in `_books` marks a choice
  made with the creature books shown.
- **Creature variants** (`_versions`, "Air only" and similar) aren't separate entries. The text stays as
  written; HP with several forms is typed.
- **A creature whose copy can't be put together is left out** and listed by the check, not shown half done.

## Known from the data (measured for the design at the same commit)

- 115 creature files, 12 MB; `bestiary/index.json` lists them, `bestiary/template.json` holds templates.
- 1146 creatures are `_copy`; 916 have `_mod`, 187 `_templates`. Modes on creatures: `replaceTxt`,
  `replaceArr`, `appendArr`, `prependArr`, `insertArr`, `removeArr`, `appendIfNotExistsArr`, `remove`,
  `setProp`, `addSkills`, `addSpells`, `replaceSpells`, `removeSpells`. Templates may use others.
- 132 creatures have `summonedByClass` ("Ranger|PHB"), `summonedBySpell` ("Summon Beast|XPHB") or
  `familiar`.
- The drake: AC "14 + PB (natural armor)"; HP "5 + five times your ranger level (…)"; saves "+1 + PB",
  "+2 + PB"; "{@hit 3} plus PB to hit"; "{@damage 1d6} plus PB"; its immunity is `{ special }`.

## Review Focus

1. Two devices hit the same companion at once, or one adds a companion while the other changes HP: both
   changes stay. Tests in Task 3.
2. The character's numbers are missing or unreadable (no class picked, empty proficiency, homebrew
   class): the wording is shown as written, never `NaN` or a number for level 1. Test in Task 2.
3. A companion whose creature is gone from the data, or the data is missing: its name, HP and typed
   values stay usable. Test in Task 3, checked in the browser in Task 5.
4. Phone on slow data: the sheet opens without loading the creature list, and 4692 results don't freeze
   the search. Test in Task 2, checked in the browser in Task 5.
5. A character with an old book choice still finds Wolf and Owl. Test in Task 2.

---

### Task 1: Creatures in the rules data

**Files:**
- Create: `BE_dnd/rules/creatures.js` (what the sheet gets), `BE_dnd/rules/creatureCopies.js` (copies and templates)
- Modify: `BE_dnd/rules/fetch.js`, `BE_dnd/rules/prepare.js`, `BE_dnd/rules/check.mjs`, `BE_dnd/routes/rules.js`
- Test: `BE_dnd/test/rulesCreatures.test.js`, `BE_dnd/test/rulesPrepare.test.js`, `BE_dnd/test/rules.test.js`

**Interfaces:**
- Produces:
  - `resolveCopies(creatures, templates) -> { creatures, failed: [{ name, source, why }] }`;
  - `prepareCreatures(creatures, templates) -> { list, bySource: Map<source, { name: statblock }>, failed }`;
  - a `list` line: `{ name, source, type, cr, by, spell, familiar }`; `by` is the class name without its book, `spell`
    the spell name; `cr` is text ("1/4") or null; missing ones are left out;
  - a statblock: `{ name, source, size: ["S"], type, alignment, cr, ac, hp, speed: { walk: 40 }, scores: { str: 16, … },
    saves, skills, lines: [{ name, text }], passive, sections: [{ title, entries }], by, spell }`.
    `ac` is `{ text }` or `{ special }`, `hp` is `{ average, formula }` or `{ special }`; `saves` and `skills` map a name to
    the text from the data; a condition of one speed is in `speedNotes: { fly: "(hover)" }`. `lines` are Senses, Languages, Damage Resistances, Damage
    Immunities, Damage Vulnerabilities, Condition Immunities, in this order, an unresolved one as
    `{ name, special }`. Section titles: Traits, Spellcasting, Actions, Bonus Actions, Reactions,
    Legendary Actions, Mythic Actions;
  - index books get `creatures: 12`; books with creatures only are in the index too;
  - `GET /api/rules/creatures` → `{ creatures: list }`; `GET /api/rules/creature?name=&source=` → one statblock.
    Without data 404 "Data pravidel nejsou nahraná"; a name that isn't there 404 "Příšera není v datech".

- [ ] **Step 1: Write the failing tests for copies**, with invented creatures
  - a copy takes everything it doesn't say itself; a copy of a copy works; a circle ends in `failed`;
  - each of the 13 modes above, alone; `replaceTxt` with `props`, with `"*"` and case-insensitive; a list
    and a single value both work as `items` and `names`;
  - a template adds its values and its `_mod`; the creature's own values win;
  - `familiar` isn't taken from the original unless `_preserve` says so;
  - an unknown mode, a missing original or a leftover `<$name$>` puts the creature in `failed`;
  - the original creature isn't changed by its copies.
- [ ] **Step 2: Write the failing tests for statblocks:** AC as a number, as `{ ac, from, condition }` and
  as `{ special }`; type with tags and a swarm; speed with hover and with a condition; nested immunities
  with a note; CR as text and as `{ cr, lair }`; no CR; spellcasting with at will, daily and slot spells becomes
  entries; pictures, tokens, page numbers and lore are not in the result.
- [ ] **Step 3: Write the failing tests for the index, fetch and API:** a creature-only book is listed with its
  count; `--local` without saved creature files prepares the rest, keeps creature files prepared earlier, and says "no creatures";
  a `source` or `name` with `../` gives 404; all answers have `Cache-Control: no-cache`.
- [ ] **Step 4: Run `npm test`.** Expected: the new tests fail.
- [ ] **Step 5: Implement.** One file per book in `RULES_DIR/creature/`, named like class files, plus
  `creatures.json`. Creature files are downloaded six at a time like the others.
- [ ] **Step 6: Run `npm test`.** Expected: all pass.
- [ ] **Step 7: Stop and ask the user** before the download: 117 files, about 12 MB, from
  `raw.githubusercontent.com/5etools-mirror-3/5etools-src` at the fixed commit, into `BE_dnd/data/rules`
  (not in git). Continue only after a yes.
- [ ] **Step 8: Extend and run the check** (`node BE_dnd/rules/fetch.js && node BE_dnd/rules/check.mjs`). For every
  creature: all six scores, HP, AC, speed, text without `{@`, `<$`, `undefined` or `[object`; no two with
  the same name and book. It prints the number of creatures, every one in `failed`, the size of
  `creatures.json`, and the largest book file. Expected: no problems; `failed` is empty or
  listed for the user with its reasons; classes, subclasses and feats as before (40, 367, 317).
- [ ] **Step 9: Commit** "Rules data: creatures" (code and tests only).

### Task 2: Numbers from the character

**Files:**
- Create: `BE_dnd/rules/growth.json`, `FE/src/sheet/rules/formulas.js`, `FE/src/sheet/rules/statblock.js`,
  `FE/src/sheet/rules/creatures.js`
- Modify: `BE_dnd/routes/rules.js` (adds `growth` to a creature's answer), `FE/src/sheet/rules/text.js`, `FE/src/sheet/rules/books.js`, `BE_dnd/rules/check.mjs`
- Test: `FE/src/sheet/rules/{formulas,statblock,creatures,text,books}.test.js`, `BE_dnd/test/rules.test.js`

**Interfaces:**
- Consumes: statblocks and list lines of Task 1; `characterLevel(values, className)`; `numberIn`.
- Produces:
  - `characterNumbers(values, { by, level }) -> { pb, classLevel, spellLevel, spellAttack, spellDc }`, each a number
    or null. `pb` is the stored proficiency bonus, else from the character's level;
  - `formula(text, numbers) -> number | null`: the whole wording understood, or null; a note in brackets at the end is ignored;
  - `fillText(text, numbers) -> string`: replaces only the parts it understands;
  - `statblockFor(creature, { values, companion, details }) -> { size, type, ac, hp, speed, scores, saves, skills, lines,
    sections, fromClass, choice, spellLevel }`. `ac` and `hp` are `{ value: number | null, text }`, where `text` is
    the wording when `value` is null; `choice` is `{ label, options, picked }` or null; `spellLevel` is
    `{ from, picked }` or null; `fromClass` is `[{ name, entries }]`;
  - `creatureOptions({ list, ticked, search, type, cr, details }) -> { own, familiars, others, more, hidden }`.
    `others` has at most 50 lines, `more` says how many are left, `hidden` how many are in unticked books;
  - `tickedBooks` and `booksValue` with the `"*"` mark.

- [ ] **Step 1: Write the failing tests for formulas** (Ranger 10, PB 4, spell attack 8, DC 16, spell level 3)

```js
for (const [text, expected] of [
  ["14 + PB (natural armor)", 18], ["5 + five times your ranger level (a note)", 55], ["+1 + PB", 5],
  ["11 + the level of the spell (natural armor)", 14], ["30 + 10 for each spell level above 2nd", 40],
  ["20 (Air only) or 30 (Land and Water only) + 5 for each spell level above 2nd", null],
  ["5 + five times your druid level", null], ["as big as a house", null], ["", null],
]) assert.equal(formula(text, numbers), expected, text);

for (const [text, expected] of [
  ["{@hit 3} plus PB to hit", "{@hit 7} to hit"],
  ["{@damage 1d6} plus PB piercing damage", "{@damage 1d6 + 4} piercing damage"],
  ["{@damage 1d8 + 3 + summonSpellLevel} damage", "{@damage 1d8 + 6} damage"],
  ["your spell attack modifier to hit", "+8 to hit"],
  ["DC equals your spell save DC", "DC 16"],
  ["PB times per day", "PB times per day"],
]) assert.equal(fillText(text, numbers), expected, text);
```

  With `pb: null` every wording with PB stays as written; no result ever has `NaN`.
- [ ] **Step 2: Write the failing tests for text marks:** `{@atk mw}`, `{@atkr m}`, `{@h}`, `{@recharge 5}`,
  `{@actSave dex}`, `{@actSaveFail}`, `{@actSaveSuccess}`, `{@actTrigger}`, `{@actResponse}`,
  `{@hitYourSpellAttack …}` and `{@dcYourSpellSave …}` show as words ("Melee Weapon Attack:", "Hit:",
  "(Recharge 5–6)", "Dexterity Saving Throw:", …).
- [ ] **Step 3: Write `growth.json` and the failing tests for the drake.** The file:

```json
{
  "Drake Companion|FTD": {
    "class": "Ranger",
    "choice": { "label": "Draconic Essence", "options": ["Acid", "Cold", "Fire", "Lightning", "Poison"], "for": "Damage Immunities" },
    "levels": {
      "7": { "size": ["M"], "fly": "walk", "extraDamage": { "Bite": "1d6" }, "feature": "Bond of Fang and Scale" },
      "11": { "feature": "Drake's Breath" },
      "15": { "size": ["L"], "extraDamage": { "Bite": "2d6" }, "feature": "Perfected Bond" }
    }
  }
}
```

  Test on an invented creature with the same wordings; the numbers are the friend's (`drakeBlock`):

  | Ranger | PB | AC | HP | Size | Speed | Bite | Dex / Wis save |
  |---|---|---|---|---|---|---|---|
  | 3 | 2 | 16 | 20 | Small | 40 | +5, 1d6 + 2 | +3 / +4 |
  | 7 | 3 | 17 | 40 | Medium | 40, fly 40 | +6, 1d6 + 3 plus 1d6 | +4 / +5 |
  | 10 | 4 | 18 | 55 | Medium | 40, fly 40 | +7, 1d6 + 4 plus 1d6 | +5 / +6 |
  | 15 | 5 | 19 | 80 | Large | 40, fly 40 | +8, 1d6 + 5 plus 2d6 | +6 / +7 |

  "Fire" picked: immunity "Fire" and the extra bite damage "fire". Nothing picked: the wording stays.
  `fromClass` at 10 has one feature, at 15 three, with the text from the class data; a feature that isn't there is left out.
- [ ] **Step 4: Write the failing tests for the rest of `statblockFor`:** a creature with a fixed AC and HP is
  unchanged; `typed: { ac: 19, hp: 45 }` wins and the calculated value is still in the answer; a summoned creature with a
  spell-level wording has `spellLevel.from` from the data's "above 2nd" (1 when none is named) and uses `from` until one is picked; two classes use
  the level of the right one.
- [ ] **Step 5: Write the failing tests for the search:** Drakewarden 10 gets Drake Companion in `own`, first,
  even with its book unticked; the same for a level 3 feature before level 3: not in `own`; "owl" finds Owl and Owlbear;
  "summon beast" finds the creature of that spell; type and highest CR filter; a search with nothing in ticked books
  has `hidden`; 4692 made-up lines are filtered in under 50 ms.
- [ ] **Step 6: Write the failing tests for books:** an old choice `["PHB"]` also has the default
  creature-only books; `["*", "PHB"]` has only PHB; "Výchozí" stays `""`.
- [ ] **Step 7: Run `npm test`.** Expected: the new tests fail.
- [ ] **Step 8: Print every wording in the data:** the check lists each different `special`, save, skill and
  sentence with PB, "your … level", "spell level", "spell attack" or "spell save" of the creatures with
  `by` or `spell`. Add a pattern only for wordings seen there, each with a test row.
- [ ] **Step 9: Implement.** `own` are list lines with `by` equal to a picked class that a feature up to its
  level names with `{@creature …}`.
- [ ] **Step 10: Run `npm test` and the check.** The check runs `statblockFor` on every creature for a
  level 1, 10 and 20 character. Expected: all pass, no `NaN` or `undefined`; it prints which of the
  class and spell companions still need a typed number, for the user to see.
- [ ] **Step 11: Commit** "Companions: numbers from the character".

### Task 3: What a character keeps

**Files:**
- Create: `FE/src/sheet/rules/companionList.js`, `FE/src/sheet/rules/useCompanions.js`
- Modify: `BE_dnd/sheet/catalogue.js`, `BE_dnd/routes/fields.js` (`COMPARED`)
- Test: `FE/src/sheet/rules/companionList.test.js`, `BE_dnd/test/fields.test.js`, `BE_dnd/test/catalogue.test.js`, `BE_dnd/test/toDoc.test.js`

**Interfaces:**
- Consumes: `useChanges`, `newId`.
- Produces: `_companions` = `[{ id, name, source, label, hp, tempHp, choice, spellLevel, typed: { ac, hp }, own }]`;
  only `id` and `name` are always there. `own` is `{ ac, hp, speed, scores, text }`, all text.
  - `readCompanions(raw) -> list`;
  - changes as functions of the stored text: `addCompanion(c)`, `editCompanion(id, part)`, `removeCompanion(id)`,
    `damage(id, n, max)`, `heal(id, n, max)`, `setHp(id, n, max)`, `setTempHp(id, n)`;
  - `useCompanions(char, raw, onStored) -> { companions, save, error, clearError }`.

- [ ] **Step 1: Write the failing tests**
  - damage 5 at full 55 stores 50; with 3 temp HP it stores 53 and no temp HP; never under 0;
  - healing never goes over the max; at full the stored `hp` is gone; with an unknown max (null) the
    number isn't limited and full HP isn't assumed;
  - damage on two devices: run again on the other one's stored text, both are counted;
  - an added companion and changed HP from two devices both stay; editing a removed one changes nothing;
  - a full companion shows 60 of 60 when the max goes from 55 to 60; one at 50 stays at 50; stored 60 with max 55 shows 55;
  - unreadable text counts as empty and stays stored until a change; unknown parts of an entry stay;
  - `_companions` is allowed, 409 without the right `expected`, and changes nothing in the DM's document.
- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test`.** Expected: all pass.
- [ ] **Step 5: Commit** "Companions: saving".

### Task 4: The box and the search

**Files:**
- Create: `FE/src/sheet/sections/companions.jsx`, `FE/src/sheet/rules/Statblock.jsx`, `FE/src/sheet/rules/CompanionPanel.jsx`,
  `FE/src/sheet/rules/useCreatures.js` (the list and single statblocks, kept once loaded)
- Modify: `sections/{registry,types,index}.js`, `layouts/{cards,phb2014,phb2024}.json`, `Sheet.jsx`,
  `rules/BooksPanel.jsx`, `rules/books.js` (`bookContents`), `rules/Rules.module.css`, `looks/base.css`
- Test: `FE/src/sheet/layouts.test.js`, `FE/src/sheet/rules/books.test.js`

**Interfaces:**
- Consumes: everything above; `useClassDetails`.
- Produces: the section `companionsAuto` (type `companions`, title "Companions"), with the props
  `p.companions`, `p.onCompanion` and, outside layout mode, `p.onAddCompanion`.

- [ ] **Step 1: Write the failing tests:** every look has `companionsAuto` once: Deník on Combat at
  `0 20 12 14` with `spells` moved to y 34; both PHB looks on Automatic at `0 28 12 16`;
  `bookContents` says "12 příšer" ("1 příšera", "2 příšery").
- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail.
- [ ] **Step 3: Build the box:**

```
Companions
[Charmandik] [Owl] [+ Společník]
Charmandik · Drake Companion                       [✎]
Medium dragon · PB +4        Draconic Essence [Fire v]
AC 18     HP [−] [50] / 55 [+]  o [1]     Temp [0]
Speed 40 ft., fly 40 ft.
STR 16 (+3)  DEX 12 (+1)  CON 15 (+2)  INT 8 (−1)  WIS 14 (+2)  CHA 8 (−1)
Saves DEX +5, WIS +6 · Damage Immunities Fire · Senses …
> Traits   > Actions   > Reactions   > From your class
```

  − and + use the amount in the small field; typing over 50 sets the HP. Actions are open, the rest
  closed. ✎ opens name, own AC, own max HP and "Odebrat" (asks first). An unknown AC or HP shows the
  wording and the field to type it right there. One companion shows no tabs. With "Zakázat editaci" only
  reading, tabs and folding work.
- [ ] **Step 4: Build the search window** "Přidat společníka": search, type, highest CR, groups "Z tvého povolání",
  "Familiáři", "Všechny příšery"; each line opens its statblock before adding; "Dalších 120, upřesni
  hledání", "Další 8 v nevybraných knihách" with "Knihy". "+ Vlastní" asks for name, AC, HP, speed, six scores
  and text. The same creature can be added more times. The creature list loads only here.
- [ ] **Step 5: Books window:** creature-only books are under a folded "Jen příšery", with their own
  "Vše" and "Nic"; a search opens it. The text also mentions příšery.
- [ ] **Step 6: Failures:** data missing, loading failed (with "Zkusit znovu") or the creature gone from
  the data: the companion keeps its name, HP and typed values, and the box says which of these happened. A character without
  companions loads nothing.
- [ ] **Step 7: Run `npm test`, lint and `npx vite build --outDir /tmp/fe-build`.** Expected: clean.
- [ ] **Step 8: Commit** "New sheet: companions".

### Task 5: Check everything

- [ ] **Step 1: The drake beside the friend's** at Ranger 3, 7, 10, 11 and 15: every number the same, or the
  difference explained to the user.
- [ ] **Step 2: In the browser, on a copy of the test database:**
  - the sheet opens without asking for `/api/rules/creatures`; a creature gone from the data;
  - Zeevian: the drake is offered first; add, name, pick Fire, damage, heal, temp HP, level up 10 → 11 (HP 60), undo;
  - a Beast Master, an Artificer with Steel Defender, a summoning spell at level 3 and 5, Owl as a
    familiar, a legendary creature, a spellcaster, an own companion, homebrew class, no class;
  - HP from two devices at once; a failed save; no rules data; rules data from before this step;
  - an old book choice finds Wolf; a book unticked after adding: the companion stays;
  - the DM Screen and the old sheet look as before; an arranged view is unchanged and offers the new box;
  - the whole database before and after: only `_companions` differs;
  - three looks; 1280, 820 and 375 px; keyboard; "Zakázat editaci"; layout mode.
- [ ] **Step 3: Clean build** from `git archive`; neither `database.db` nor anything from `data/rules` is in a commit.
- [ ] **Step 4: One independent review** of the whole branch with the Review Focus; fix what matters, tests first.
- [ ] **Step 5: Ask the user** before merging, pushing and deploying, and name the download on the server.

## Deploy (after the user's yes)

Merge into `last`, push, unpack on the server and rebuild `journal`, as in step 5. Then
`docker exec dnd-journal-1 node BE_dnd/rules/fetch.js` **without** `--local`: it downloads all files at the
same commit, about 15 MB, so the yes must include it. Check the free disk space first. A failed
download leaves the rules data as it was. Compare all stored values before and after.
