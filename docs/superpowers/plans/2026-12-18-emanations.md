# Emanations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The sheet shows which auras are running and how far they reach, and the DM sees those switched on.

**Architecture:** A reviewed table of class auras and pure functions over stored values, the class details and the
spells the sheet already loads. Switching is a change through `useSheetState().change`. The server adds the
switched-on ones to the DM Screen's document as chips and takes them out of what comes back, as it does for a druid's form.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 + better-sqlite3 (`BE_dnd/`, CommonJS), `node --test`. No new dependency, no download.

**Spec:** `docs/superpowers/specs/2026-12-18-emanations-design.md`

## Global Constraints

- `equipment`, `_inventory`, `_dm` are never written. No number on the sheet changes.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" leaves only reading.
- Default layouts and arranged views don't change.
- No text from the books in git; tests use invented classes, features and spells. `BE_dnd/data/database.db` is never committed.
- The sheet opens without rules data: own auras and those already on still show and can be switched off.
- Nothing in the friend's `dnd-web` changes.
- Work in WSL `~/DnD`, branch `emanations` from `last`; `npm test`, and `npx eslint src/sheet` in `FE/`.

## Review Focus

1. "Zapnout" clicked twice, or on two devices at once: on once, nothing else in the list lost. (Task 2)
2. The DM changes conditions while an aura is on, or sends an older list with its chip: the chip never lands in `_conditions`. (Task 1)
3. Multiclass Paladin 6 / Warlock 12: the range follows the Paladin's level. (Task 2)
4. A subclass from a 2014 book on a 2024 class: Aura of Devotion has its own range there, and isn't a part of Aura of Protection. (Task 2)
5. `_auras` that is broken (not JSON, a list, `null` inside), and a feature that is on but lost with a level: the sheet opens, "Vypnout" works. (Tasks 1, 2)

## Files

| File | Job |
|---|---|
| `BE_dnd/sheet/catalogue.js`, `BE_dnd/routes/fields.js` | `_auras` allowed and compared |
| `BE_dnd/adapter/toDoc.js`, `fromDoc.js` | chips for the DM Screen, and out again |
| `FE/src/sheet/emanations/table.js` (new) | the reviewed list, and the names reviewed and left out |
| `FE/src/sheet/emanations/emanations.js` (new) | what the character has, what runs, the changes |
| `FE/src/sheet/emanations/EmanationsControls.jsx` (new) | the controls for the box and the window |
| `BE_dnd/rules/check.mjs` | the table against the data |
| `FE/src/sheet/sections/types.js`, `registry.js`, `index.js`, `state.jsx` | the section `emanationsAuto` |
| `FE/src/sheet/state/StatePanel.jsx`, `StateBar.jsx`, `cheat/CheatSheet.jsx`, `Sheet.jsx` | window, bar, Tahák, wiring |

### Task 1: Server

**Interfaces — Produces:**
- field `_auras` (hidden, sent, accepted, compared)
- `toDoc`: for each entry of `_auras.on` with a name, `S.cd` ends with `{ n: "Holy Nimbus 30 ft", w: "aura" }` (no range: only the name), after the form's chip
- `fromDoc`: entries with `w: "aura"` are dropped from the current, seen and sent list before merging, as those with `w: "form"`

- [ ] **Step 1: Write the failing tests** in `toDoc.test.js`, `fromDoc.test.js`, `fields.test.js`

| Given | Expected |
|---|---|
| one aura on with range "30 ft" / with range "" | chip with the range / only the name |
| a form and an aura | the form's chip, then the aura's |
| `_auras` empty, `"x"`, `[]`, `{"on":[null,{"id":1},{"id":"a","name":"  "}]}` | the document is the same as without it |
| the DM adds Prone while an aura is on | `_conditions` = `[{ n: "Prone" }]`, one notice, none about the aura |
| the DM sends the list without the chip / an older list with it after it was switched off | no change, no notice |
| `PUT /fields` of `_auras` over another text | 409 |

- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail, all 580 others pass.
- [ ] **Step 3: Implement.** One list of our own marks in `toDoc.js` (`form`, `aura`), used by `fromDoc.js`.
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Commit** "Server: show switched-on emanations to the DM".

### Task 2: The rules of auras

**Interfaces**
- Consumes: `turn` of `useAutomatic` (`picks`, `details`, `index`), `featureLevels(detail, pick, ticked)`, `spellsOnSheet` (`[{ name, spell }]`),
  `readConcentration`, `readConditions`, `ENDS_CONCENTRATION` from `state/conditions.js`, `readHp` from `state/hp.js`, `foundFeats`.
- Produces, in `table.js`:
  - `AURAS: [{ of, name, books?, range: [[level, feet], …] | "protection", runs: "always" | "switch" | "part", stops?: "incapacitated" | "unconscious", bonus?: true }]`
    — `of` is the class or subclass name (`"feat"` for a feat); `books` are sources of that class or subclass, without it any;
    `"protection"` is the range of the same class's Aura of Protection
  - `REVIEWED: [name]` — features that mention an aura and aren't one of their own
- Produces, in `emanations.js`:
  - `emanations({ values, picks, details, index, feats, spells }) → [{ id, name, range, runs: "always" | "switch" | "spell" | "own", on, stopped: text | null, bonus: text | null, parts: [{ name, entries }], entries | spell | feat | text }]`
    in the order always, spell, switch, own; `range` is text ("30 ft" or what the player wrote)
  - `readAuras(values) → { on, own }`
  - `switchOn(aura)`, `switchOff(id)`, `addOwn({ id, name, range, text })`, `changeOwn(id, { name, range, text })`, `removeOwn(id)` — `→ (values) => changes`

The table (`always` unless it says otherwise):

| Of | Feature | Books | Range | Notes |
|---|---|---|---|---|
| Paladin, Death Knight | Aura of Protection | all | 10, from 18: 30 | `bonus`; stops: PHB unconscious, others incapacitated |
| Paladin, Death Knight | Aura of Courage | PHB | 10, from 18: 30 | unconscious; other books: part |
| Oath of Devotion | Aura of Devotion | PHB | 10, from 18: 30 | unconscious; other books: part |
| Oath of the Ancients | Aura of Warding | PHB | 10, from 18: 30 | other books: part |
| Oathbreaker | Aura of Hate | DMG | 10, from 18: 30 | |
| Oath of Conquest | Aura of Conquest | XGE | 10, from 18: 30 | incapacitated |
| Oath of Redemption | Aura of the Guardian | XGE | 10, from 18: 30 | |
| Oath of Glory | Aura of Alacrity | TCE | 5, from 18: 10 | incapacitated; other books: part |
| Oath of the Watchers | Aura of the Sentinel | TCE | 10, from 18: 30 | incapacitated |
| Oath of the Noble Genies / Oath of the Ebon Blade / Oath of the Holy | Aura of Elemental Shielding / Aura of Deathly Endurance / Lightbringer's Aura | all | — | part |
| Order of the Avatar | Avatar of Battle, Avatar of Healing, Avatar of Speed | all | 30 | incapacitated |
| Oath of Devotion | Holy Nimbus | PHB 30, others `protection` | | switch |
| Oath of Vengeance | Avenging Angel | PHB 30, others `protection` | | switch |
| Oath of the Ancients | Elder Champion | PHB 10, others `protection` | | switch |
| Oath of the Holy | Holy Deliverance | all | `protection` | switch |
| Oathbreaker | Dread Lord | DMG | 30 | switch |
| Path of the Storm Herald | Storm Aura | all | 10 | switch |
| Barbarian, Shaman | Totems | all | 30 | switch |
| Light Domain | Corona of Light | all | 60 | switch |
| Circle of the Shepherd | Spirit Totem | all | 30 | switch, incapacitated |
| Circle of the Sea | Wrath of the Sea | all | 5, from 6: 10 | switch, incapacitated |
| Way of the Sun Soul | Sun Shield | all | 30 | switch |
| Way of the Ascendant Dragon | Aspect of the Wyrm | all | 10 | switch |
| Winter Walker | Frozen Haunt | all | 15 | switch |
| Hollow Warden | Wrath of the Wild | all | 10 | switch, incapacitated |
| Draconic Bloodline | Draconic Presence | all | 60 | switch |
| feat | Soul of the Storm Giant | all | 10 | switch, incapacitated |
| feat | Boon of the Bright Sun | all | 30 | switch, incapacitated |

- [ ] **Step 1: Write the failing tests** in `emanations.test.js`. The functions take the table as a last parameter with `AURAS` as default, so
  the tests give an invented one: class Lamp with Glow (always, 10, from 18: 30, `bonus`, incapacitated), Warmth (part), Flare (switch, `"protection"` of Glow), and the same Warmth from the book OLD (always, own range).

| Given | Expected |
|---|---|
| Lamp 5 (Glow comes at 6) / 6 / 17 / 18 | nothing / 10 ft / 10 ft / 30 ft |
| Lamp 6 / Torch 12 | Glow 10 ft |
| Warmth of the new book / of OLD on the new class | named in `parts` of Glow / an aura of its own |
| Charisma 18 / 8 / empty | `+4 k saving throwům` / `+1 k saving throwům` / `null` |
| Stunned; 0 of 20 HP; Prone | `stopped` "Stunned"; "0 HP"; `null` |
| an aura that stops when unconscious, with Stunned / Unconscious | `null` / "Unconscious" |
| held spell with range type emanation, 30 feet, timed / instant / a sphere / unknown name / concentration off | `runs: "spell"`, "30 ft" / none / none / none / none |
| `switchOn(flare)` twice, or on values where another aura was just added | one entry, the other stays; the second time `{}` |
| `switchOff` of one that isn't on | `{}` |
| on, then the level drops below the feature | still listed, from the stored name, `on: true` |
| `addOwn` without a name / name with spaces around | `{}` / trimmed |
| `changeOwn` of one that is on | `own` and `on` both have the new name and range |
| `removeOwn` of one that is on | gone from both |
| `_auras` "x", `[]`, `{"own":[null]}`, with a key `later` | `{ on: [], own: [] }`; after a change `later` is still there |
| no class data (`details` still loading) | own ones and those on |

- [ ] **Step 2: Run them.** Expected: FAIL, the files aren't there.
- [ ] **Step 3: Implement** both files; run `npm test`. Expected: 0 failures.
- [ ] **Step 4: Extend `check.mjs`**: every row of `AURAS` matches a feature or feat in the data; every feature or feat whose text or name has
  "aura" or "emanation" outside `{@spell …}` is in `AURAS` or `REVIEWED`. Where the text gives a number of feet with that word and it isn't in the row's range, say so.
  Expected: "OK" after `REVIEWED` is filled by reading each remaining feature.
- [ ] **Step 5: Print the result for every character of a copy of the database**, and for Paladins 2014 and 2024 at 6, 7, 10, 18, 20 with each oath. Read it against the data.
- [ ] **Step 6: Commit** "Know which emanations a character has".

### Task 3: On the sheet

**Interfaces**
- Consumes: Task 2; `stateProps` in `Sheet.jsx`, which gains `auras` (the list) and `onAura(how)` = `onState`.
- Produces: `EmanationsControls({ auras, onState })`; section `emanationsAuto` (type `emanations`, title "Emanations", `match: /^_auras$/`, in no layout).

- [ ] **Step 1: Write the failing tests**: `layouts.test.js` — `emanationsAuto` is in `SECTIONS`, in no default layout, and is offered among hidden sections. Run. Expected: FAIL.
- [ ] **Step 2: The controls.** Rows as in the spec. The name is a button with `aria-expanded` that opens the text under it (`Entries`, `FeatText`, or the player's text). "Zapnout" / "Vypnout",
  ✎ and × only with `onState`; × asks "Odebrat?" as the other lists do. "+ Emanation" opens a form: "Název" (at most 60), "Dosah" (20), "Efekt" (500, more lines), "Uložit", "Zrušit". A failed save keeps the form.
- [ ] **Step 3: The places.** The box; third part of `StatePanel`; `StateBar`: switched-on ones as "◎ name range" opening `StatePanel`, and " · range" after a held spell that is an aura;
  Tahák's top list: running ones as "name range: bonus, parts or the player's text", the stopped ones with "neplatí: …".
- [ ] **Step 4: Run `npm test`, lint and the build.** Expected: clean; no layout file changed.
- [ ] **Step 5: Commit** "Show emanations on the sheet".

### Task 4: Check it whole

On a copy of the database, with the DM Screen next to it. Never on the live server.

- [ ] **Step 1: In the browser**
  - Keryth holds Aura of Life: 30 ft in the bar, the window and Tahák; ends with the concentration.
  - A Paladin 2024 at 18 with an oath: Aura of Protection 30 ft with its parts; Stunned from the DM Screen: "neplatí"; removed: runs again.
  - Holy Nimbus on: chip in the DM Screen within two seconds; the DM adds and removes a condition: the chip isn't stored, the aura stays.
  - Own aura: add, change while on, remove; "Zapnout" in two windows at once; server stopped: message, nothing lost.
  - Shade: nothing new on the sheet. A character without a class, without rules data, and one with the old sheet.
  - Box added in "Upravit rozložení"; three looks, 375 px, keyboard only, "Zakázat editaci".
- [ ] **Step 2: Compare the database** with its copy from before. Expected: only `_auras`, `_conc`, `_conditions`, `_layout` and notices of the tested characters.
- [ ] **Step 3: Run the full tests, lint and build.** Expected: 0 failures, clean.
