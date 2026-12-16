# State in Play — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Conditions, Exhaustion, Concentration, HP −/+ and a Max HP modifier on the sheet, shared live
with the DM Screen, and a movable cheat sheet with what the character can do now.

**Architecture:** The hidden fields the DM Screen already writes become readable and writable for the
sheet. Pure functions turn "5 damage" or "add Poisoned" into changes of several fields, stored together
through `PUT /api/fields/many` and computed again on the server's newer values after a conflict. The
server merges the DM's list of conditions instead of replacing it.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 + better-sqlite3 (`BE_dnd/`, CommonJS),
`node --test`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-state-in-play-design.md`

## Global Constraints

- Formats of `_conditions`, `_exh` and `_conc` stay as the DM Screen writes them; unknown keys of an entry are kept.
- Exhaustion always changes in `_conditions` and `_exh` together; `_conditions` counts when they differ.
- `equipment`, `_inventory`, `_dm` are never written and the last two never sent to the sheet.
- No text from the books in git, test conditions are invented. `BE_dnd/data/database.db` is never committed.
- **Each download needs the user's go-ahead**: two files, 113 kB, on this computer, and again on the server.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" leaves only reading.
- Arranged views don't change. The sheet opens and all controls work without rules data.
- Work in WSL `~/DnD`, branch `state-in-play` from `last`; `npm test`, and `npx eslint src/sheet` in `FE/`.

## Review Focus

1. The player types HP and clicks "Zranění" at once: the typed value is stored first and the damage counts from it.
2. The answer to a damage request is lost: it is sent again and counts once.
3. The DM and the player change conditions in the same moment: both changes stay, in both orders.
4. Values written by the players (`68/36`, `38(40)`, `32\n`, `-9`, `+5,-31`, `---`, `0/0`, empty HP): none is replaced without being typed.
5. The cheat sheet lists something wrong: a feature that only mentions another creature's reaction, one from a higher level, one from an unticked book.
6. The DM lowers HP while the sheet is open: one reminder with the right DC; none after a reload or a reconnect, none for healing.

## Files

| File | Job |
|---|---|
| `BE_dnd/sheet/catalogue.js`, `BE_dnd/routes/fields.js` | the five fields allowed; all but `_hpMaxMod` compared |
| `BE_dnd/adapter/fromDoc.js`, `toDoc.js` | the DM's difference merged; maximum with the modifier |
| `BE_dnd/rules/fetch.js`, `conditions.js` (new), `routes/rules.js`, `check.mjs` | rules text of conditions and actions; `--missing` |
| `BE_dnd/rules/kinds.js` (new), `features.js`, `feats.js` | which kind of action a feature or feat is |
| `FE/src/sheet/state/conditions.js` (new) | reading and changing conditions, exhaustion, concentration |
| `FE/src/sheet/state/hp.js` (new) | reading HP, damage, healing, temporary HP, modifier |
| `FE/src/sheet/state/changeMany.js` (new) | one change of several fields, repeated on newer values |
| `FE/src/sheet/state/useSheetState.js` (new) | the above for one character |
| `FE/src/sheet/state/HpPanel.jsx`, `StateBar.jsx`, `ConcentrationAlert.jsx` (new) | window, line under the tabs, reminder |
| `FE/src/sheet/cheat/notes.js` (new) | one-line summaries of conditions, what they take away |
| `FE/src/sheet/cheat/turn.js` (new) | the lines of "Můj tah" |
| `FE/src/sheet/cheat/cheatList.js` (new) | `_cheatSheet`: pin, hide, own lines |
| `FE/src/sheet/cheat/place.js`, `FloatingWindow.jsx`, `CheatSheet.jsx` (new) | the movable window and its contents |
| `FE/src/sheet/sections/state.jsx` (new), `combat.jsx`, `registry.js`, `types.js`, `index.js`, `layouts/*.json`, `Sheet.jsx` | boxes, "±", places |

Tests sit beside each frontend file as `*.test.js`; backend ones in `BE_dnd/test/`.

### Task 1: The server lets both sides change the state

**Interfaces — Produces:**
- `GET /api/fields/:id/values` also sends `_conditions`, `_exh`, `_conc`, `_hpMaxMod`, `_cheatSheet`; `PUT /fields` and `/many` accept them;
  `_cheatSheet` is compared too
- `mergeConditions(current, seen, sent) → list` in `fromDoc.js`
- `toDoc`: `S.hpm` and `sum.hpm` = leading number of `currentHitPointsMaximum` + `_hpMaxMod`; with an empty maximum still 0

- [ ] **Step 1: Write the failing tests**

```js
const P = { n: "Poisoned" }, B = { n: "Blinded", t: "do konce kola" }, X = (l) => ({ n: "Exhaustion", l });
assert.deepEqual(mergeConditions([P, B], [P], [P, X(1)]), [P, B, X(1)]); // the player's B stays
assert.deepEqual(mergeConditions([P, B], [P], []), [B]);
assert.deepEqual(mergeConditions([], [P], [P]), []); // the player removed it, the DM didn't touch it
assert.deepEqual(mergeConditions([X(2)], [X(1)], [X(3)]), [X(3)]);
assert.deepEqual(mergeConditions([{ ...P, extra: 1 }], [P], [P]), [{ ...P, extra: 1 }]);
```

  Also: a DM write of only HP changes no condition the player edited since; `_exh` follows the merged list;
  notices name only what the DM changed; `_inventory` and `_dm` are still neither sent nor accepted; a
  compared field over another text answers 409; `hpm` of `"74"` with `_hpMaxMod` `"5"` is 79, of `"38(40)"` 43;
  the event after a player's change carries the new field, so the DM Screen reloads the character.
- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail, all 433 others pass.
- [ ] **Step 3: Implement.** An entry differs when its JSON differs; entries are matched by `n`.
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Commit** "Sheet may read and change conditions, exhaustion and concentration".

### Task 2: Rules text of conditions and actions, kinds of features

**Interfaces — Produces:**
- `prepareConditions(file) → [{ name, source, entries }]` from `condition` and the status `Concentration`, sources `XPHB` and `PHB`
- `prepareActions(file) → [{ name, source, kind, entries }]`, `kind` by its time, same two sources
- `GET /api/rules/conditions` → `{ conditions, actions }`; 404 as the other requests when it isn't there
- `kindsOf(name, entries) → [{ kind: "action" | "bonus" | "reaction", name }]`: `name` is the nearest named part; a
  feature and a feat get `kinds` beside `uses`, in the class answer and in the index
- `node BE_dnd/rules/fetch.js --missing`: files already in `raw` are read from there, the others downloaded

- [ ] **Step 1: Write the failing tests** with invented conditions and actions: both editions kept, other books and
  diseases left out; `--local` without the files prepares everything else; `--missing` downloads exactly the absent files. And `kindsOf`:

| Text of an invented feature | Kinds |
|---|---|
| "As a {@variantrule Bonus Action\|XPHB}, you glow." / "As a bonus action, you can glow." | bonus |
| "you can take a Reaction to halve it" / "you can use your reaction to" | reaction |
| "As a Magic action, you" / "As an action, you can" / "you can use an action to" | action |
| "the target can't take reactions" / "without provoking" / "until the end of its next action" | none |
| named parts "Leap" (bonus) and "Guard" (reaction) | both, each with the name of its part |
| the same kind twice in one part | once |

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement**, and let `check.mjs` require the 15 conditions in both editions
  without unknown tags, and print how many features have each kind. Read all lines for the players' real classes
  (Drakewarden 10, Assassin 9, Circle of the Stars 9, Monk 7, Paladin 9, Wizard 9) against their texts.
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Download** (the user's yes covers 113 kB here): `node BE_dnd/rules/fetch.js --missing`, then
  `node BE_dnd/rules/check.mjs`. Expected: two files downloaded, "OK".
- [ ] **Step 6: Commit** "Rules data: conditions, actions, kinds of features".

### Task 3: The rules of state and HP

**Interfaces — Produces** (pure; `values` are the stored fields, the result `{ field: newText }`, `{}` = no change):
- `conditions.js`: `CONDITIONS` (15 names), `ENDS_CONCENTRATION`, `readConditions(values) → [{ n, t?, w? }]` without Exhaustion,
  `readExhaustion(values) → 0–6`, `readConcentration(values) → { on, spell }`,
  `addCondition(n)`, `removeCondition(n)`, `setExhaustion(level)`, `concentrate(spell)`, `endConcentration()` — each `→ (values) => changes`
- `exhaustionEffects(level, old2014) → [text]`
- `hp.js`: `readHp(values) → { hp, temp, max, mod, problems: [field] }`, numbers or `null`;
  `damage(n)`, `heal(n)`, `giveTemp(n)`, `setMaxMod(n, { alsoCurrent }) → (values) => changes`; `saveDc(damage, old2014)`
- `changeMany({ char, values, change, fetchFn }) → { ok, stored, from }`: 409 → `change` runs again on
  the server's values, at most 5 times; no answer → the same request once more; `from` = the values it was computed on

- [ ] **Step 1: Write the failing tests**

| Given | Expected |
|---|---|
| HP 39, temp 10, damage 4 / 14 / 60 | temp 6 / temp empty, HP 35 / HP 0 |
| HP 39, max 48, heal 5 / 20 | 44 / 48 |
| HP 50, max 48, heal 5 | `{}` |
| max 48, mod 5, HP 48, heal 20 | 53 |
| HP 0, failures ticked, heal 1 | HP 1 and the ticked death saves `"0.0"` |
| HP empty, max 30, damage 5 | 25 |
| HP `68/36` | `problems` has `currentHitPoints`; damage and heal give `{}` |
| temp `-9`, damage 5 / heal 5 | `{}` and a problem with temp / heals |
| temp `---`, `0/0`, `0`, empty | none |
| max `32\n`; `38(40)` | 32; `null`, healing without a maximum |
| temp 10, `giveTemp(5)` / `giveTemp(12)` | `{}` / 12 |
| max 48, HP 48, `setMaxMod(5, { alsoCurrent: true })`, then `0` | HP 53; then 48 |
| damage 0, negative, 1.5 | `{}` |
| `saveDc(9)`, `saveDc(23)`, `saveDc(80)`, `saveDc(80, true)` | 10, 11, 30, 40 |
| `setExhaustion(2)` with `[{n:"Poisoned"}]` | both fields, Poisoned stays; `0` removes the entry and stores `"0"` |
| `_exh` `"3"` without an entry / entry level 1 | 3 / 1 |
| add a condition that is there (other letter case too) | `{}` |
| remove one with `w` | `{}` |
| unreadable JSON | read as none; adding writes a fresh list |
| `endConcentration()` | `{ on: false, spell }` with the spell kept |
| 2024 level 2 / 2014 level 3 | "−4 ke všem d20 testům", "−10 ft Speed" / the three 2014 effects |

  `changeMany`: the DM took 10 meanwhile (409) → damage 5 counts from the newer HP; answer lost after storing → counted once;
  five conflicts → `ok: false`, nothing half stored.
- [ ] **Step 2: Run them.** Expected: FAIL, the files aren't there.
- [ ] **Step 3: Implement.** Texts of exhaustion effects are own short wording.
- [ ] **Step 4: Run `npm test`.** Expected: 0 failures.
- [ ] **Step 5: Commit** "State in play: rules".

### Task 4: On the sheet

**Interfaces**
- Consumes: Tasks 1–3; `Panel`, `Frame`, `Entries`, `useLiveCharacter`; `isOld2014` goes to `rules/classes.js`, so the rest buttons can use it later.
- Produces: `useSheetState({ char, values, settled, onStored }) → { change, saving, error, clearError }`; sections get
  `state` and `onState`, undefined in layout mode; `SECTIONS.conditionsAuto` "Conditions", `SECTIONS.concentrationAuto` "Concentration".

- [ ] **Step 1: Let saves wait for each other.** `Sheet.jsx` keeps the promises of running `PUT /fields`; `change` waits for
  them (`settled()`), and changes of state run one after another.
- [ ] **Step 2: The boxes** as in the design. Own spells needing concentration: names on the sheet found in the spell
  data the tooltips use, or ticked Concentration. A click on a condition opens its text in the edition of the character.
- [ ] **Step 3: "±" and `HpPanel`:** the amount is focused; Enter does nothing until a button is chosen, so nothing is
  healed instead of hurt. After a change the window stays, shows "39 → 35" and empties the amount. Failure: "Uložit se
  nepodařilo, HP se nezměnilo." Max shows "74 +5" in the box.
- [ ] **Step 4: `ConcentrationAlert`:** after own damage the whole amount counts, also what temporary HP took. After the DM's: the
  drop of HP + temp in a live event, not in a load. A second hit before an answer adds its own line.
- [ ] **Step 5: `StateBar`** under the tabs, only while something is active, not in layout mode nor in print.
- [ ] **Step 6: Layouts.** Deník, Character: Conditions `0 13 6 4`, Concentration `6 13 6 4`, abilities from row 17. PHB: both first on Automatic.
  Changes from the DM flash the box and mark its page like other fields.
- [ ] **Step 7: Run `npm test`, lint and `npx vite build --outDir /tmp/fe-build`.** Expected: clean.
- [ ] **Step 8: Commit** "New sheet: conditions, exhaustion, concentration, HP −/+".

### Task 5: The cheat sheet

**Interfaces**
- Consumes: Tasks 2–4; `resourcesOf` items; `SPELL_MATCHERS` entities (`time[0].unit`); `isOld2014`; `useChanges`.
- Produces (pure):
  - `notes.js`: `summary(name, { old2014, level }) → text | null`, `taken(conditions) → { action, bonus, reaction }`, each the name of the condition or `null`
  - `turn.js`: `turnLines({ picks, details, feats, index, values, spells, resources, actions, cheat }) → { action, bonus, reaction }`,
    each `{ pinned, own, spells, basic, hidden }` of `{ id, name, from, left?, max?, entries?, note? }`; ids don't depend on the order or the level
  - `cheatList.js`: `readCheat(raw)`, `pin(id)`, `unpin(id)`, `hide(id)`, `show(id)`, `addOwn(line)`, `removeOwn(id)` — each `→ (raw) => raw`
  - `place.js`: `fit({ x, y, w, h }, screen) → place` (least 280 × 200, the header always reachable), `readPlace(text)`

- [ ] **Step 1: Write the failing tests**
  - a feature above the character's level, a subclass feature before its level, and one from an unticked book aren't listed; a feat is;
  - uses: "Wild Shape" 1 used of 2 → `left: 1, max: 2`; an ability without uses has neither; a hidden resource gives none;
  - spells: bonus, action and reaction go to their group, a ritual of 10 minutes nowhere; prepared ones only when any is ticked; an unknown name is skipped; the same spell twice once;
  - pinned first and not repeated below; hidden only in `hidden`; pin and hide of an id that no longer exists does nothing and stays stored;
  - `taken`: Stunned, Paralyzed, Petrified, Unconscious and Incapacitated take all three; Poisoned none; two of them name the first;
  - every one of the 15 conditions and Exhaustion 1–6 has a summary for both editions; an own condition gives `null`;
  - `fit`: a place from a bigger screen comes back inside; unreadable storage gives the default.
- [ ] **Step 2: Run them.** Expected: FAIL, the files aren't there.
- [ ] **Step 3: Implement** the pure files; run `npm test`. Expected: 0 failures.
- [ ] **Step 4: Compare each summary with the rules text** of its edition, one by one.
- [ ] **Step 5: Build `FloatingWindow`:** not modal; pointer events for dragging and resizing, none of them saves until released; arrows move it when the header
  has focus, Esc closes it when the focus is inside; `localStorage` may be missing. Under 761 px a sheet from the bottom, at most 70 % high.
- [ ] **Step 6: Build `CheatSheet`** as in the design, with the looks of the sheet. Class data not ready: `RulesState` and
  the basic actions. ★, hide and own lines are missing with "Zakázat editaci"; "Použito" works. Not in layout mode.
- [ ] **Step 7: Run `npm test`, lint and the build.** Expected: clean.
- [ ] **Step 8: Commit** "New sheet: cheat sheet".

### Task 6: Check everything

- [ ] **Step 1: In the browser, sheet and DM Screen side by side** on a copy of the test database:
  - conditions, exhaustion and concentration set, changed and removed from each side; an own name "Hexed" on the DM Screen;
  - Zeevian: damage over temp HP, healing, Aid (+5) on and off, 0 HP and back, the reminder from both sides;
  - Kaien `38(40)`, kocour `68/36`, keryth temp `-9`, a character with empty HP;
  - the cheat sheet: Zeevian, Shade, keryth, Kaien, a Warlock / Paladin, a homebrew class, no class; drag, resize, reload, a smaller window,
    typing in the sheet while it's open, another window opened over it, Stunned set by the DM, phone;
  - every line of the Review Focus, with a delayed and a dropped answer;
  - no rules data; "Zakázat editaci"; layout mode; an arranged view; three looks; 1280, 820 and 375 px; keyboard.
- [ ] **Step 2: Level up, companions, the old sheet and toasts** work as before.
- [ ] **Step 3: Compare the whole database** before and after: only the fields changed on purpose differ.
- [ ] **Step 4: Clean build** from `git archive`; neither `database.db` nor rules data is in a commit.
- [ ] **Step 5: One independent review** of the whole branch with the Review Focus; fix what matters, tests first.
- [ ] **Step 6: Ask the user** before merging, pushing and deploying, and name the download on the server.

## Deploy (after the user's yes)

Merge into `last`, push, unpack on the server and rebuild `journal`, as before. Then
`docker exec dnd-journal-1 node BE_dnd/rules/fetch.js --missing`: two files, 113 kB; it also prepares the
classes and feats again with their kinds. Compare all stored
values before and after. Conditions the DM set earlier appear on the sheets right away.
