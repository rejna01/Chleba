# Short Rest and Long Rest — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two buttons that reset HP, Hit Dice, spell slots, resources, death saves and companions after a
rest, and deal with Exhaustion, Concentration and Wild Shape, with a preview first and an undo after.

**Updated 2026-12-17** for what went live meanwhile (state in play, Attunement, Wild Shape).

**Architecture:** A pure function makes the list of lines from the stored values and what the sheet
already calculates (slots, resources, companions). The window lets the player tick and edit them, and
one request stores them together through the existing `state.change` (`useSheetState` → `changeMany` →
`PUT /api/fields/many`), which already waits for saves on their way and resends a lost one. `_rest`
remembers the last rest and how the player writes Hit Dice.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 + better-sqlite3 (`BE_dnd/`, CommonJS),
`node --test`. No new dependency, no download.

**Spec:** `docs/superpowers/specs/2026-12-16-rest-buttons-design.md`

## Global Constraints

- Nothing is stored before the player confirms the window. One request, all or none.
- "Anything that isn't a plain whole number in HP [...] is listed as it is, unticked, with a field to type the new value."
- `equipment`, `_inventory`, `_dm` are never written. `BE_dnd/data/database.db` is never committed.
- Titles and game terms English, buttons and messages Czech. With "Zakázat editaci" the buttons aren't offered.
- The sheet opens and rests work without rules data; only what the data knows is missing.
- Work in WSL `~/DnD`, branch `rests` from `last`; `npm test`, and `npx eslint src/sheet` in `FE/`.

## Review Focus

1. The DM changes HP while the window is open: the line shows the new HP, and an edit made on the old one no longer counts.
2. The server stored the rest but its answer was lost: confirming again stores the same result once, with one undo entry.
3. A resource was ticked and is still being saved when the rest is confirmed: the rest waits; the old use never comes back after it.
4. Values typed by the players (`68/36`, `38(40)`, `32\n`, `"     5/7"`, `---`, `-9`, `0/SR`, `COMMON`, `9d10`, `1d10+2d8`): none is changed without being shown.
5. A rest while in a form, with the DM adding a condition meanwhile: the condition stays, nothing is written over.
6. Class data isn't loaded: the window says which abilities it doesn't know; the rest still works for everything else.

## Files

| File | Job |
|---|---|
| `BE_dnd/sheet/catalogue.js`, `BE_dnd/routes/fields.js` | `_rest` allowed and compared |
| `FE/src/sheet/rules/hitDice.js` (new) | reads and writes Hit Dice in the players' ways; HP from dice |
| `FE/src/sheet/rules/slots.js` | `pactFieldLevel` |
| `FE/src/sheet/rules/companionList.js` | `restCompanion` |
| `FE/src/sheet/rules/rest.js` (new) | `restPlan`: the lines of one rest |
| `FE/src/sheet/rules/rests.js` (new) | `_rest`: what to save, undo |
| `FE/src/sheet/rules/RestPanel.jsx` (new) | the window |
| `FE/src/sheet/sections/resources.jsx`, `Sheet.jsx` | the buttons |

Tests sit beside each file, as `*.test.js`; the backend ones in `BE_dnd/test/`.

### Task 1: Hit Dice, pact slots, companions, `_rest`

**Interfaces — Produces:**

- `readDice(text, total, meaning) → { total, left, form } | { total, unclear: true } | null` — `form` is `"pair"`, `"number"` or `"dice"`;
  `left: null` when `meaning` (`"left"` / `"used"` / `null`) is needed and not known; `null` = empty, or only the die; `total` = the character's level or `null`
- `writeDice(text, total, meaning, left) → string` — in the same form the player used
- `diceHp({ count, die, roll, con, least }) → number` — `roll` is the sum of the rolled dice, `null` = average; `con` = modifier; `least` = 0 or 1 per die
- `diceOf(picks, details, values) → [{ die, count }]` — classes' `hd` and levels; without them the one die in `totalHitDice` or `hitDice`, else `[]`
- `pactFieldLevel(picks, details) → number | null` — the spell level whose slot fields hold pact slots (a Warlock with no other casting class)
- `restCompanion(id) → (raw) => raw` — removes `hp` and `tempHp`; keeps everything else

- [ ] **Step 1: Write the failing tests**

```js
assert.deepEqual(readDice("     5/7", 7, "left"), { total: 7, left: 5, form: "pair" });
assert.deepEqual(readDice("0/9", 9, "used"), { total: 9, left: 9, form: "pair" });
assert.deepEqual(readDice("10/10", 10, null), { total: 10, left: null, form: "pair" });
assert.deepEqual(readDice("3", 4, "left"), { total: 4, left: 3, form: "number" });
assert.deepEqual(readDice("9d10", 9, null), { total: 9, left: 9, form: "dice" });
assert.equal(readDice("1d8", 9, null), null); // only the die, no count
assert.deepEqual(readDice("1d10+2d8", 7, null), { total: 7, unclear: true });
assert.deepEqual(readDice("12/9", 9, "left"), { total: 9, unclear: true });
assert.equal(readDice(" ", 9, null), null);
assert.equal(writeDice("     0/9", 9, "used", 7), "2/9");
assert.equal(writeDice("10/10", 10, "left", 8), "8/10");
assert.equal(writeDice("9d10", 9, null, 7), "7d10");
assert.equal(writeDice("3", 4, "used", 4), "0");
assert.equal(diceHp({ count: 2, die: 10, roll: null, con: 2, least: 1 }), 16);
assert.equal(diceHp({ count: 2, die: 6, roll: 3, con: -3, least: 1 }), 2);
assert.equal(diceHp({ count: 2, die: 6, roll: 3, con: -3, least: 0 }), 0);
```

  Also: a pair's second number wins over the level as `total` (`"3/5"` at level 7 → `total: 5`);
  `pactFieldLevel`: Warlock 3 → 2, Warlock 3 / Fighter 2 → 2, Warlock 4 / Bard 3 → null, no Warlock → null;
  `restCompanion` keeps `label`, `typed`, `done` and an unknown key, and changes nothing for an id that isn't there.
  Backend (`SHEET_DATA`, `COMPARED`): `_rest` is accepted by `PUT /many` and a plain `PUT` over another text answers 409.

- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail, all 522 others pass.
- [ ] **Step 3: Implement.** Dice rolled together are one sum, so the least is applied to the whole: `max(least × count, sum + con × count)`.
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Commit** "Rests: Hit Dice, pact slots, companions at full HP".

### Task 2: The lines of a rest

**Interfaces**
- Consumes: Task 1; `resourcesOf(...)` list items `{ id, name, max, used, rest, hidden }`; `readCompanions`; `slotInfo`, `isChecked` from `values.js`;
  `readHp` from `state/hp.js`; `readExhaustion`, `setExhaustion`, `readConditions`, `readConcentration`, `endConcentration`
  from `state/conditions.js`; `readForms` and `leaveForm` from `forms/`.
- Produces: `restPlan({ kind, values, picks, details, resources, companions, dice, spent, half, clearMod }) → { lines, ask, gain, reminders, stay, zero }`
  - `kind`: `"short"` / `"long"`; `dice`: the remembered meaning or `null`; `half`: boolean; `clearMod`: whether the Max HP modifier's line is ticked
  - `spent`: `[{ die, count, roll }]`
  - line: `{ key, label, before, after, ticked, editable, note }` plus what it stores: `field`, or `used: [id, n]`, or `companion: id`, or `change` (a function of the values, for Exhaustion, Concentration and the form), or `fields: {…}` (death saves)
  - `ask`: the Hit Dice text the player has to explain, or `null`; `gain`: HP from dice
  - `reminders`: names of the picked classes' features the player has at their level from `["Arcane Recovery", "Natural Recovery"]`, Short Rest only
  - `stay`: names of the conditions that stay; `zero`: HP are 0
- `half` is set beforehand by `automatic.old2014`, which exists.

- [ ] **Step 1: Write the failing tests** (`rest.test.js`, invented resources and companions), one per row:

| Given | Expected |
|---|---|
| long, HP 39 of 48, temp `""` | `currentHitPoints` 39 → 48 ticked; no temp line |
| long, HP 48 of 48 | no HP line |
| long, `68/36` of `68/36`; `40` of `38(40)` | line unticked, editable, `after` = `before` |
| long, max `32\n`, HP 22 | 22 → 32 ticked |
| long, HP empty (= full) | no HP line |
| long, HP 39 of 48, `_hpMaxMod` `5` | modifier line 5 → 0 unticked, HP → 53; with `clearMod` HP → 48 |
| long, HP 39 of 48, `_hpMaxMod` `-10` | modifier line ticked, HP → 48; without `clearMod` no HP line (39 is over 38, it stays) |
| long, max empty | line unticked, `after` = `before` |
| long, temp `10`, `-9`, `+5,-31` | → empty, ticked |
| long, temp `0`, `---`, `0/0` | no line |
| short, HP 39 of 48, 2 × d8 average, Con 14 | 39 → 48 (14 gained, the maximum holds); Hit Dice −2 |
| short, nothing spent | no HP and no Hit Dice line |
| short, HP `68/36`, dice spent | HP unticked, its note says how much was gained; Hit Dice ticked |
| `0/9` without a meaning | `ask: "0/9"`, no Hit Dice line until it's known |
| long, `3/9` left, half | 7/9; all: 9/9; level 1 half: 1/1 |
| long, `1d10+2d8` | unticked, editable, `after` = `before`; the same on a short rest with dice spent |
| long, slots Expended `2` of `4` | → `0` ticked |
| long, Expended `4/4`, `0/SR\n0/LR` | unticked, editable |
| long, Expended `0`, `""`, `COMMON` | no line |
| short, Warlock 3, level 2 Expended `1` | → `0`; level 1 Expended not listed |
| resources short 2 used, long 1, one-short 2, none 1 | short rest: 0, –, 1, –; long rest: 0, 0, 0, – |
| hidden, or `max: Infinity` | not listed |
| long, a ticked death save | one line "Death Saves" storing `"0.0"` in the ticked fields only |
| short, HP 0, dice spent | HP line, and the death saves ticked on the sheet cleared; `zero` |
| long, Exhaustion 3; 1; 0 | 3 → 2; 1 → 0; no line; `_conditions` keeps the others, `_exh` agrees |
| short, Exhaustion 3 | no line |
| Concentration on "Bless" | long: ticked; short: unticked; off: no line |
| form Wolf | long: "Wolf → vlastní podoba" ticked; short: unticked |
| form Archer (star) | ticked on both |
| conditions Poisoned, Prone | in `stay`, no line |
| companion hp 20, tempHp 5 | "20 +5" → "maximum", ticked; hp 0 → unticked; full → no line |

- [ ] **Step 2: Run them.** Expected: FAIL, `rest.js` isn't there.
- [ ] **Step 3: Implement `restPlan`.** Order of lines: Max HP modifier, HP, temporary HP, Hit Dice, death
  saves, Exhaustion, Concentration, form, slots, resources, companions.
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Commit** "Rests: what a rest changes".

### Task 3: Saving and undo

**Interfaces**
- Consumes: lines from Task 2; `setUsed`; `restCompanion`; the undo rules of `levelUps.js`.
- Produces (`rests.js`):
  - `readRest(values) → { dice: "left" | "used" | null, last: entry | null }`
  - `restChange(shown, lines, { at, kind, dice }) → (values) => { field: text }` for `state.change`: `{}` when a field it
    touches differs from `shown`, or when `_rest` already has this `at`
  - `restDone(values, at) → boolean`: whether that rest is stored
  - `undoRest(values) → { entry, back, stays, change } | null`, like `undoPlan`; `_conditions` with `_exh` return together or not at all
  - `REST_LABELS`: field → name for messages; `_used` "Resources", `_companions` "Companions", `_conditions` "Exhaustion", `_conc` "Concentration", `_wildShape` "Wild Shape", `_hpMaxMod` "Max HP modifier"

- [ ] **Step 1: Write the failing tests**
  - two ticked resources and one unticked → one change of `_used`, the unticked use and ids the sheet doesn't know stay in it;
  - two companions → one change of `_companions`;
  - unticked lines and lines with `after` equal to the stored text store nothing;
  - HP changed since `shown` → `{}` and `restDone` is false; an untouched field changed since → the rest is stored;
  - `_rest` always holds `dice` and the entry; a `_rest` that can't be read becomes a fresh one;
  - run again on what it stored → `{}` and `restDone` is true (Review Focus 2);
  - undo: everything returns; HP changed since → HP is in `stays`, the rest returns; a resource used
    since → `_used` stays whole; a condition added since → Exhaustion stays and is named; a form returns; `dice` survives the undo; a second undo gives `null`;
  - no change is ever named `equipment`, `_inventory` or `_dm`.
- [ ] **Step 2: Run them.** Expected: FAIL, `rests.js` isn't there.
- [ ] **Step 3: Implement.** Only the last rest is kept.
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Commit** "Rests: saving and undo".

### Task 4: The window and the buttons

**Interfaces**
- Consumes: Tasks 1–3; `onState(change) → { ok, unsure, stored, from }`; `automatic.turn` (`picks`, `details`), `automatic.old2014`; `Panel`, `RulesState`, `Rules.module.css`.
- Produces: `RestPanel({ kind, values, automatic, companions, druid, onState, onForms, onClose })`;
  the sections get `onRest(kind)`, undefined in layout mode.

- [ ] **Step 1: Move `Line` out of `LevelUpPanel.jsx`** into `rules/ChangeLine.jsx`, unchanged, and use it in both windows.
- [ ] **Step 2: Build `RestPanel`,** titled "Short Rest" or "Long Rest":
  - Short Rest starts with "Hit Dice": for each die −/+ up to what is left, then "průměr" or "hod" with the
    sum of the dice, and "+ 2 Con za kostku". Without Con: "Doplň Constitution, počítám bez ní." Without
    a known die only the sum can be typed.
  - Long Rest has "Hit Dice zpět: všechny / polovina" when the Hit Dice are readable.
  - The question "Co znamená 10/10?" with "zbývá 10" / "použito 10" comes first when needed. Afterwards
    the window shows "10/10 = zbývá 10" with "Změnit".
  - "S 0 HP se odpočívat nedá." when `zero`.
  - "Změní se" with the lines, or "Nic k obnovení." Under them "Zůstává: Poisoned, Prone." Reminders: "Nezapomeň: Arcane Recovery."
  - Class data not ready: `RulesState` above the lines and "Schopnosti povolání teď neznám, uprav si je ručně."
    For Short Rest of an unknown class also "Pact sloty neznám".
  - Confirm is named as the rest; disabled while nothing is ticked, the question isn't answered or
    it is being stored; a second click before the answer does nothing.
  - An edit of a line counts only for the value it was made on, as in `LevelUpPanel`. One `at` for all tries.
  - Stored without `restDone`: "Mezitím se změnilo: HP. Zkontroluj to a potvrď znovu." A failed or unsure answer shows
    the message `useSheetState` already has.
  - After a Long Rest of a 2024 druid with known forms: "Hotovo. Můžeš vyměnit jednu známou formu." with "Vyměnit
    známou formu" (`onForms`) and "Zavřít"; otherwise the window closes. The turn marks ("Použito") of the cheat sheet reset.
  - "Poslední: Long Rest, 16. 12." with "Vrátit", which shows what returns and what stays, then asks.
- [ ] **Step 3: Add the buttons.** ☰ menu: "Short Rest" and "Long Rest" first, not in layout mode nor with
  "Zakázat editaci". Resources box: both in the row with "+ Počítadlo", also when it's empty. They
  mustn't change the size of an arranged box beyond one more wrapped row.
- [ ] **Step 4: Run `npm test`, lint and `npx vite build --outDir /tmp/fe-build`.** Expected: clean.
- [ ] **Step 5: Commit** "New sheet: Short Rest and Long Rest".

### Task 5: Check everything

- [ ] **Step 1: In the browser, on a copy of the test database:**
  - Zeevian: use slots, Favored Enemy, hurt him and the drake; Short Rest with 2 dice; Long Rest; undo both ways;
  - Sariel (Warlock): pact slots on a Short Rest; Kaien (Monk, `5/7`, max `38(40)`); Eliz (`9d10`, slots `4/4`);
    kocour (`68/36`); kaz (two classes, `0/SR`); hermelin (Wizard, the reminder); a character with no class;
  - Review Focus 1: HP changed through the API while the window is open; 2: the answer dropped, then confirmed again; 3: a slow `_used` save; 5: the DM Screen adds a condition while the window is open;
  - keryth: a Long Rest as Wolf and as Archer, with Exhaustion 2, Concentration and Aid (+5), then undo; a 2014 druid hurt in a
    beast form; HP 0 with death saves; the DM Screen shows the Exhaustion, AC and chip afterwards;
  - undoing a rest lowers HP: no Concentration reminder appears;
  - no rules data; "Zakázat editaci"; layout mode; an arranged view without the Resources box;
  - three looks; 1280, 820 and 375 px; keyboard.
- [ ] **Step 2: Compare the whole database** before and after: only the fields the windows listed and `_rest` differ.
- [ ] **Step 3: Level up, the old sheet and the DM Screen** work as before (`Line` was moved).
- [ ] **Step 4: Clean build** from `git archive`; `database.db` isn't in any commit.
- [ ] **Step 5: One independent review** of the whole branch with the Review Focus; fix what matters, tests first.
- [ ] **Step 6: Ask the user** before merging, pushing and deploying.

## Deploy (after the user's yes)

Merge into `last`, push, unpack on the server and rebuild `journal`, as before. No download and no data
to prepare. Compare all stored values before and after.
