# Attunement and Wild Shape — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Attunement box counts, checks and offers items; a druid keeps a list of forms, takes one in
one click and plays it from the cheat sheet, and the DM sees it.

**Architecture:** Pure functions over the stored values, the class details and the item and creature data
the sheet already loads. Taking a form is one change of several fields through `useSheetState().change`
(`PUT /api/fields/many`, computed again after a conflict). The server adds the form to the document for
the DM Screen and takes it out of what comes back.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 + better-sqlite3 (`BE_dnd/`, CommonJS),
`node --test`. No new dependency, no download.

**Spec:** `docs/superpowers/specs/2026-12-17-attunement-wild-shape-design.md`

## Global Constraints

- `equipment`, `_inventory`, `_dm` are never written; the last two are never sent to the sheet.
- "The sheet's own numbers don't change." Taking a form writes only `_wildShape`, `_used` and `temporaryHitPoints`.
- Nothing ends or is spent without a click. Limits inform, they never forbid.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" leaves only reading.
- Arranged views don't change; default layouts don't change either.
- No text from the books in git: tests use invented classes, beasts and items. `BE_dnd/data/database.db` is never committed.
- The sheet opens without rules data and without `items.json`; the rows of Attunement and leaving a form still work.
- Work in WSL `~/DnD`, branch `forms` from `last`; `npm test`, and `npx eslint src/sheet` in `FE/`.

## Review Focus

1. "Proměnit se" clicked twice, or its answer lost: one use spent, temporary HP given once.
2. A use was just ticked in Resources and is still being saved when a form is taken: both count.
3. The DM changes conditions or HP while the druid is in a form: the form's chip never lands in `_conditions`, and the form stays.
4. The player multiclasses, changes the level or the class while in a form or with known forms: nothing disappears; lines that no longer fit say so.
5. Item names as players write them (`Wand of fear`, `Boots of Elvenkind x1`, `Rod of the Pact Keeper` without "+1", the same item from two books, Czech text around): no false ⚠, nothing offered twice.
6. A form whose beast isn't in the data any more (book removed, data missing): the name shows and "Vrátit se" works.

## Files

| File | Job |
|---|---|
| `shared/sheetCatalogue.json`, `BE_dnd/sheet/catalogue.js`, `BE_dnd/routes/fields.js` | four new fields; `_wildShape` compared |
| `BE_dnd/adapter/toDoc.js`, `fromDoc.js` | the form for the DM Screen, and out again |
| `BE_dnd/rules/creatures.js`, `check.mjs` | `speeds` in the list of creatures |
| `FE/src/sheet/rules/attunement.js` (new) | maximum, remarks, items to offer |
| `FE/src/sheet/sections/attunement.jsx` (new, from `basic.jsx`) | the box |
| `FE/src/sheet/forms/druid.js` (new) | what the character may turn into |
| `FE/src/sheet/forms/forms.js` (new) | `_wildShape`: known forms, taking and leaving one |
| `FE/src/sheet/forms/formStatblock.js` (new) | the beast with the character's numbers |
| `FE/src/sheet/forms/FormsPanel.jsx`, `FormTab.jsx` (new) | the window; the tab of the cheat sheet |
| `FE/src/sheet/state/hp.js`, `HpPanel.jsx`, `reminders.js`, `ConcentrationAlert.jsx`, `StateBar.jsx` | 2014 HP, the reminder, the line |
| `FE/src/sheet/cheat/turn.js`, `CheatSheet.jsx`, `sections/resources.jsx`, `sections/registry.js`, `Sheet.jsx` | the rest of the wiring |

Tests sit beside each frontend file as `*.test.js`; backend ones in `BE_dnd/test/`.

### Task 1: Server and data

**Interfaces — Produces:**
- the fields `attunement4`, `attunement5`, `attunement6` (shown, labelled like the first three) and `_wildShape` (hidden, sent, accepted, compared)
- `toDoc`: with a form, `sum.ac` = `form.ac` and `sum.spd` = `form.speed` when stored, and `S.cd` ends with
  `{ n: "Wild Shape: Wolf", w: "form" }`, or `"Starry Form: Archer"`; `S.spd` as `sum.spd`
- `fromDoc`: entries with `w: "form"` are dropped from the current, seen and sent list before merging
- `GET /api/rules/creatures`: each line also has `speeds: { walk?, fly?, swim?, climb?, burrow? }` in feet, and `swarm: true` for swarms

- [ ] **Step 1: Write the failing tests**

| Given | Expected |
|---|---|
| form Wolf with `ac` "13", `speed` "40 ft." | `sum.ac` "13", chip `Wild Shape: Wolf`; `armorClass` in the fields untouched |
| no form / `form: null` / unreadable JSON | the document is the same as before this change |
| the DM adds Prone while in a form | `_conditions` = `[{ n: "Prone" }]`, one notice, no form in it |
| the DM sends the list without the chip | no change, no notice |
| the player left the form meanwhile, the DM's older list still has the chip | no change |
| a condition of the player with another `w` | stays as it is |
| `PUT /fields` of `_wildShape` over another text | 409 |
| a creature with `fly: { number: 60, condition: "(hover)" }` | `speeds.fly` 60 |

- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail, all 492 others pass.
- [ ] **Step 3: Implement**, then prepare the data again: `node BE_dnd/rules/fetch.js --local`, `node BE_dnd/rules/check.mjs`.
  `check.mjs` requires `speeds` on every beast that isn't only a name. Expected: nothing downloaded, "OK".
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Commit** "Server: forms for the DM Screen, speeds of creatures, more attunement rows".

### Task 2: Attunement

**Interfaces**
- Consumes: `matchEntities(text, ITEM_MATCHERS)`, whose entity has `entity.reqAttune` (`true` or a text) and `entity.reqAttuneTags`; `turn` of `useAutomatic` (`picks`, `details`).
- Produces:
  - `maxAttuned(picks, details) → number` — 3, or the highest of "attune to up to four / five / six magic items" in features up to the level
  - `ignoresClasses(picks, details) → boolean` — a feature up to the level that says to ignore class requirements
  - `remark(name, { items, classes, ignores, old2014 }) → { text, warn } | null`
  - `offered(values, { items, old2014 }) → [name]` — from the visible texts of the player, without those attuned; each once
  - `attune(name) → (values) => changes` — the first empty row within the maximum, `{}` when none is free or it is there already

- [ ] **Step 1: Write the failing tests** with invented items: Lamp (`true`), Torch (no attunement), Staff (`"by a lamp"`, tag class `lamp`), Orb (`"by a creature that glows"`, no class tag).

| Given | Expected |
|---|---|
| no class data / a feature at 10 with the character at 9 / at 10 | 3 / 3 / 4 |
| Lamp / Torch / an unknown name / empty | `null` / "nepotřebuje attunement", no ⚠ / `null` / `null` |
| Staff with class Lamp / with class Torch / no class picked / a class that ignores it | text only / text with ⚠ / text only / text only |
| Orb | the requirement, never ⚠ |
| `lamp`, `Lamp (od babičky)`, two rows with Lamp | recognised; the second row "na dvě kopie se naladit nejde" |
| the same name in two books, one without attunement | the one of the character's edition counts |
| texts "Attuntment 2/3\nLamp\nStaff", Lamp in a row | offered: `["Staff"]` |
| the name only in `attunement1` or in a field starting with `_` | not offered |
| `attune("Staff")` with rows 1 and 3 filled / all filled / filled meanwhile on another device | row 2 / `{}` / the next free one |

- [ ] **Step 2: Run them.** Expected: FAIL, the file isn't there.
- [ ] **Step 3: Implement** the pure file; run `npm test`. Expected: 0 failures.
- [ ] **Step 4: Build the box.** Count in the title; rows as today with tooltips; rows 4–6 only when allowed or filled; offers in `<details>`,
  without "+ Naladit" when editing is off or in layout mode. "+ Naladit" goes through `change`. `registry.js` gives the section all six fields.
- [ ] **Step 5: Read the result for every character of the test database**: each remark and each offer against the item data, no false ⚠.
- [ ] **Step 6: Run `npm test`, lint and the build.** Expected: clean; layout tests pass without a changed layout.
- [ ] **Step 7: Commit** "Attunement: count, remarks, items to attune".

### Task 3: The rules of forms

**Interfaces — Produces:**
- `druid.js`: `druidOf(picks, details) → null | { level, old2014, uses: { known, cr, fly, swim }, moon: null | { ac, temp }, elementals, stars: [{ name, entries }], switching, castsFrom, resource }`
  — `known` is `null` in 2014; `resource` is the key of Wild Shape in `resourcesOf`; `moon` and `stars` come from the features "Circle Forms" and "Starry Form" the character has
- `fits(line, druid) → null | text` — `null` = allowed, otherwise the reason ("CR 2, smíš do 1", "létá", "plave", "není beast", "swarm")
- `formOptions({ list, druid, ticked, search, all }) → { lines, more, hidden }` — `all`: also what doesn't fit, with `why`
- `forms.js`: `readForms(raw) → { known, form }`; `addForm(line)`, `removeForm(line)` — `→ (raw) => raw`;
  `takeForm(line, { druid, used, statblock, free }) → (values) => changes`; `switchStar(name)`, `leaveForm()` — `→ (values) => changes`
- `formStatblock(creature, { values, druid }) →` the shape of `statblockFor`, for `Statblock`
- `hp.js`: `damage` and `heal` count with a form that has its own HP; `readHp` adds `form: null | { name, hp, max }`
- `formEnds(values, druid) → text | null`

- [ ] **Step 1: Write the failing tests**

| Given | Expected |
|---|---|
| 2024 level 1 / 2 / 3 / 4 / 7 / 8 | `null` / 4, ¼, no fly / the same / 6, ½, no fly / the same / 8, 1, fly |
| 2014 level 2 / 4 / 8 | ¼ without fly and swim / ½ without fly / 1, all |
| Moon level 3 / 5 / 6 / 9 / 14, either edition | CR 1 / 1 / 2 / 3 / 4 |
| Moon 2014 level 10 | elementals for two uses; Moon 2024 none |
| Moon of 2014 on a druid of 2024 | CR of Moon, elementals from 10; temp HP = level, no AC of 13 + Wisdom; HP stays the druid's |
| `castsFrom` at level 17 / 18, either edition | `null` / 18, from the feature "Beast Spells" |
| Druid of 2014 with a second class of 2024 | 2014 Wild Shape: the edition of the Druid class counts |
| Druid 4 / Monk 3 | limits of level 4; no druid in the classes: `null` |
| CR ½ at limit ¼; CR "0"; a line without `cr`; a swarm; CR ¼ with fly 60 at level 4 | reason; fits; "neznámé CR"; reason; "létá" |
| take Wolf, 2024 level 9, temp empty / 4 / 12 | temp 9 / 9 / no change of temp; `_used` one more; `form` with `ac` and `speed` |
| the same for Moon | temp 27; AC 13 + Wisdom when higher than the beast's |
| temp `-9` | only the form and the use; the window names the unreadable value |
| take a star form | no temp, no `ac`; `switchStar` from level 10 spends nothing |
| no uses left / with `free` | `{}` / the form without a use |
| an elemental with one use left | `{}` |
| `takeForm` run again on values that already have this form from this click | `{}` |
| 2014 Wolf 11 HP, temp 3, damage 5 / 20 | form HP 9 / form ended, own HP lower by 6 |
| 2014 heal 5 at 9 of 11 | 11, own HP unchanged |
| `leaveForm()` | `form: null`, temp and own HP unchanged; `known` and unknown keys stay |
| statblock: beast STR 12, DEX 15; druid WIS 18, proficient in Perception +4 | STR and DEX of the beast, WIS 18, Perception the higher of both |
| statblock: an empty or unreadable score of the druid | the beast's, not NaN |
| `formEnds`: 0 HP; 2024 Stunned; 2024 Prone; 2014 Stunned; 2014 Unconscious; empty HP | text; text; `null`; `null`; text; `null` |

- [ ] **Step 2: Run them.** Expected: FAIL, the files aren't there.
- [ ] **Step 3: Implement.** A form keeps an id of the click that took it, as the marks in `companionList.js`, so a repeated request counts once.
- [ ] **Step 4: Compare the limits** with the tables in the class data of both editions, for every druid level 2–20.
- [ ] **Step 5: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 6: Commit** "Wild Shape: rules".

### Task 4: On the sheet

**Interfaces**
- Consumes: Tasks 1 and 3; `useSheetState`, `useChanges` (known forms), `useCreatureList`, `useCreature`, `Statblock`, `Panel`, `turnLines`.
- Produces: `turnLines({ …, form })`, `form: null | { name, entries: [{ name, kind, entries }], noSpells: text | null }`;
  `SECTIONS.wildShape` "Wild Shape", in no layout, listed among the hidden parts.

- [ ] **Step 1: `change` waits for `_used`.** `settled()` also waits for running saves of `useChanges`; the rest buttons need the same.
- [ ] **Step 2: `FormsPanel`:** known forms with "Proměnit se", under it "+ Přidat formu" with the search. Before taking a form a line says what
  happens: "1 použití (2 → 1) · Temp HP 9". The panel stays open after adding, closes after taking. Four recommended forms only while the list is empty.
- [ ] **Step 3: Entries:** ☰ "Wild Shape", a button beside the uses in Resources, the line under the tabs. All only when `druidOf` isn't `null`, or a form is stored.
- [ ] **Step 4: `FormTab`** in the cheat sheet, opened after taking a form; "Vrátit se"; for stars the constellations. `TABS` stay two without a form,
  and a remembered third tab falls back to "Můj tah".
- [ ] **Step 5: `turn.js`:** the form's actions first, spells greyed with the reason, "Vrátit se" among Bonus Action (2014 too). Tests: with and without a form, ids of pinned lines don't change.
- [ ] **Step 6: ± window** with the beast's HP (2014), and the reminder that a form ends, in the same place as the one of concentration.
- [ ] **Step 7: Run `npm test`, lint and `npx vite build --outDir /tmp/fe-build`.** Expected: clean.
- [ ] **Step 8: Commit** "New sheet: Wild Shape".

### Task 5: Check everything

- [ ] **Step 1: In the browser with the DM Screen** on a copy of the test database:
  - Attunement: Zeevian (three items in the features text), keryth, a Thief 13, an Artificer 14, a character without a class;
  - keryth: the three constellations, changing one below and from level 10, known beasts, Wolf taken and left, uses 3 → 2, temp `-9`;
  - the same druid as Moon, as 2014 at levels 2, 8 and 10, and as Druid 4 / Monk 3;
  - DM Screen: AC, speed and the chip appear and disappear; conditions and damage from both sides meanwhile; × on the chip;
  - every line of the Review Focus, with a delayed and a dropped answer;
  - no rules data, no `items.json`; "Zakázat editaci"; layout mode; an arranged view; three looks; 1280, 820 and 375 px; keyboard.
- [ ] **Step 2: Nothing new** on Shade and the other characters but the count; companions, resources, the cheat sheet and the old sheet work as before.
- [ ] **Step 3: Compare the whole database** before and after: only the fields changed on purpose differ.
- [ ] **Step 4: Clean build** from `git archive`; neither `database.db` nor rules data is in a commit.
- [ ] **Step 5: One independent review** of the whole branch with the Review Focus; fix what matters, tests first.
- [ ] **Step 6: Ask the user** before merging, pushing and deploying.

## Deploy (after the user's yes)

Merge into `last`, push, unpack on the server and rebuild `journal`, as before. Then
`docker exec dnd-journal-1 node BE_dnd/rules/fetch.js --local`: prepares the creatures again, downloads nothing.
Compare all stored values before and after.

## Later

The rest buttons (`2026-12-16-rest-buttons.md`): Long Rest offers to end the form and to change one known form (2024).
