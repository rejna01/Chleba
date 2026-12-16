# Automatic fields, step 4: Slots and Resources — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The sheet knows how many spell slots the character has, and a Resources box counts limited
uses (Rages, Channel Divinity, Lucky, the player's own counters).

**Architecture:** Preparing the rules adds slot tables to the class files and `uses` to features and
feats: from the class table, a hand-written file, or common wordings. The sheet turns them into
numbers with pure functions. Slots use the existing fields; used amounts and own counters are the
hidden fields `_used` and `_counters`, saved like `_feats`.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 (`BE_dnd/`, CommonJS), `node --test`. No
new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-automatic-fields-design.md` (delivery step 4; "The rule
for automatic values", "Stored data", "4. Spell slots and resources", "Where the boxes appear").

## Global Constraints

- "An empty field shows the calculated value in a lighter colour. It isn't stored."
- "A field the player filled always shows the player's value. If the calculated value differs, a small
  ‘↻ 4’ beside it offers the calculated one; clicking stores it."
- "Only a click stores anything: the ↻, the first use of a slot, or a confirmed level up."
- "Uses are reset by hand until the rest buttons come."
- "Views the player already rearranged don't change." The box is offered there in layout mode.
- Without rules data, or with data prepared before this step, slots work as today and the Resources
  box still has the player's own counters.
- No text from the books in git; `resources.json` has only names and numbers. Test data is invented.
- `equipment`, `_inventory`, `_dm` are never written. `BE_dnd/data/database.db` is never committed.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" is respected.
- Work in WSL `~/DnD`, branch `slots-resources` from `last`; tests with `npm test`, lint with
  `npx eslint src/sheet` in `FE/`.

## Decisions made here

- **Nothing new is downloaded.** `node BE_dnd/rules/fetch.js --local` prepares everything again.
- **Players' own way of writing slots stays.** Many write "4/4" or "3/4". If the larger number is the
  calculated one, nothing is offered; the boxes stay plain texts as today.
- **A calculated 0 is never offered,** so an extra slot from an item isn't questioned.
- **Wordings are read in class features too,** not only in subclasses and feats: that finds e.g. the
  2024 Ranger's Tireless. The hand-written file wins over a wording.
- **Corrections live in `_counters`:** an entry with `of` = the resource's id changes its amount or
  rest, or hides it. Every calculated resource can be corrected or hidden, not only "z textu" ones.
- **Not counted by themselves:** optional ("volitelné") features and choices from a list (invocations,
  manoeuvres), because the sheet doesn't know whether the player has them. "+ Počítadlo" covers them.
- **Feats count from the Feats List,** not from names in texts.
- **A "↺" on each resource** sets it back to full in one click.

## Review Focus

1. Slot fields with the players' real contents ("4/4\n", "/SUROVINY", "2/SR", "0/LR", "/4"): they look
   and save as today, with at most a "↻". Test in Task 3.
2. An ability score that is empty or unreadable ("+5"): the resource shows what is missing ("Doplň
   Wisdom") instead of a wrong or zero amount. Test in Task 3.
3. Level or ability drops below what is used (6 used, now 4): shows all 4 used, nothing is stored by
   itself. Test in Task 3.
4. Fast ticking on two devices: different resources both stay; the same one takes the last click. Test
   in Task 4.
5. The class changes, or a feat is removed: its resources go, own counters stay, and the used amounts
   come back with the class. Test in Task 3.

---

### Task 1: Slot tables and class-table resources

**Files:**
- Create: `BE_dnd/rules/uses.js`, `BE_dnd/rules/resources.json`
- Modify: `BE_dnd/rules/features.js`
- Test: `BE_dnd/test/rulesUses.test.js`, `BE_dnd/test/rulesFeatures.test.js`

**Interfaces (produces):**
- A class file and each of its subclasses may get:
  - `slots: number[20][…]` (one row per level, up to 9 spell levels) from `rowsSpellProgression`, `caster: "full" | "1/2" | "artificer" | "1/3"`
    from `casterProgression`;
  - `pact: [count, slotLevel][20]` for a Warlock (a slot level may be a number or "{@filter 3rd|…}");
  - `resources: Use[]` from table columns.
- `Use = { name, max: Max, rest: Rest, text?: true }`
- `Max = { n } | { levels: number[20] } | { ability: "wis", plus?, min? } | { prof: 1 | 2 } | { perLevel: 5 }`;
  `levels` is by class level, 0 = not yet; -1 = unlimited.
- `Rest = "short" | "long" | "one-short"` (one use after a Short Rest, all after a Long Rest).
- `resources.json`:
  `{ columns: { "<column>": { name?, rest: { "2014": Rest, "2024": Rest } } }, features: { "<class or subclass>|<edition>|<feature>": Use | null }, feats: { "<name>|<source>": Use } }`;
  `null` = not a limited use.
- Columns: Rages (long; one-short), Second Wind, Channel Divinity, Wild Shape (one-short), Favored
  Enemy, Sorcery Points, Psi Points (long), Ki Points, Focus Points (short); "Number" of the 2024
  Psi Warrior and Soulknife = "Psionic Energy Dice" (one-short). All other columns are left out.

Copied classes and subclasses take tables from the original, as `value()` already does for features.

- [ ] **Step 1: Write the failing tests** on invented classes: slots and caster of a class, of a
  copied class and of a subclass; pact with both forms of slot level; Rages by level with "Unlimited"
  → -1; an unknown column is left out; a class without tables has none of the keys.
- [ ] **Step 2:** `npm test` → they fail. **Step 3: Implement.** **Step 4:** all pass.
- [ ] **Step 5: Commit** "Rules: slot tables and class resources".

### Task 2: Limited uses in features and feats

**Files:**
- Modify: `BE_dnd/rules/uses.js`, `features.js`, `feats.js`, `resources.json`, `check.mjs`
- Test: `BE_dnd/test/rulesUses.test.js`, `rulesFeats.test.js`

**Interfaces (produces):**
- `usesOf(name, entries): Use[]`, each with `text: true`; features in the class file and feats in the
  index get `uses` when there are any. A named part of a feature gives a use with the part's name.
- Order: an entry in `resources.json` (also `null`), else the class table if it has a resource with this
  name, else `usesOf`. A later feature of the same name replaces the earlier one ("Indomitable").

Wordings, with "{@…}" tags as their shown words, in either edition's capitals:
- "Once you use this feature, you can't use it again until you finish a short or long rest" and its
  forms ("can't do so again", "must finish a long rest before") → `{ n: 1 }`
- "You can use this feature twice / three times … regain all expended uses when you finish …" → `{ n }`
- "a number of times equal to your Wisdom modifier (minimum of once)" → `{ ability, min: 1 }`;
  "1 + your Charisma modifier" → `plus: 1`; "equal to (twice) your proficiency bonus" → `{ prof }`
- "a number of Luck Points equal to your Proficiency Bonus" → the points' name
- "cast … once without a spell slot … regain the ability to do so when you finish" → `{ n: 1 }`
- "regain one expended use when you finish a Short Rest, and … all … Long Rest" → `one-short`;
  "a Short Rest or Long Rest" → `short`
- Not uses: an effect that "lasts until you finish", "that creature can't … again", changing prepared
  spells or choices on a rest, text inside an option list.

By hand in `resources.json` (names and numbers only): 2014 Channel Divinity (Cleric 1/2/3 at 2/6/18,
Paladin 1 at 3; short), 2014 Wild Shape (2, short; -1 at 20), Bardic Inspiration (Cha, at least 1; long,
from level 5 short), Lay on Hands (5 per level, long), Action Surge (1, 2 at 17; short), 2014 Second
Wind (1, short), Indomitable (1/2/3 at 9/13/17, long), 2014 Divine Sense (1 + Cha, long), Superiority
Dice (4/5/6 at 3/7/15, short), Psionic Energy Dice of the older Psi Warrior and Soulknife (twice the
proficiency bonus, long), 2014 Lucky (3, long), and whatever Step 4 shows is missing or wrong.

- [ ] **Step 1: Write the failing tests:** one per wording above with invented sentences, each "not a
  use", the order of the three sources, uses of named parts, a feat's uses in the index line.
- [ ] **Step 2:** they fail. **Step 3: Implement; all pass.**
- [ ] **Step 4: The real data.** `check.mjs` prints, for every feature and feat that mentions a rest, what
  was recognised or "nothing". Read both lists whole; correct with the hand-written file or the wording
  (test first). A first try with rough patterns recognised 531 of 721 features and 124 of 141 feats;
  most of the rest weren't limited uses. The check fails if a `resources.json` key matches nothing.
- [ ] **Step 5: Commit** "Rules: limited uses of features and feats".

### Task 3: Calculating

**Files:**
- Create: `FE/src/sheet/rules/slots.js`, `FE/src/sheet/rules/resources.js`
- Modify: `FE/src/sheet/values.js` (`numberIn` moves there from `rules/feats.js`)
- Test: `slots.test.js`, `resources.test.js` beside them

**Interfaces (produces):**
- `slotTotals(picks, details): { slots: { 1: 4, 2: 3, … }, pact: { count, level } | null }`
  - one casting class (or subclass): its own table; a single Warlock: its pact slots in `slots`;
  - several: the full caster's table at the sum of: full = level, "1/2" = half down, "artificer" = half
    up, "1/3" = third down (this is how the data marks the 2014 and 2024 rounding). Warlock isn't added;
    its slots are `pact`.
- `offer(stored, calculated): number | null`: the number for "↻"; null for an empty field, a
  calculated 0, the same number, or an "a/b" whose larger number is the same.
- `resourcesOf({ picks, details, feats, index, values, pact }): Resource[]`,
  `Resource = { id, name, from, max: number | null, missing?: "Wisdom", rest, text?, used, hidden? }`
  - ids: `"Ranger:Tireless"`, `"Ranger:Drake Companion (Drakewarden)"`, `"feat:<id in the list>:<name>"`,
    `"pact"`, an own counter's id; `from` = the class, subclass or feat. Order: class table, features by
    level, pact, feats, own counters.
  - ability modifier from the score, proficiency bonus from the total level; corrections from
    `_counters` applied; `used` at most `max`.
- `readCounters(raw): Counter[]`, `Counter = { id, name, max, rest } | { id, of, max?, rest?, hidden? }`,
  `rest` also `"none"`; `readUsed(raw): { id: number }`. Damaged text → empty, broken entries skipped.

- [ ] **Step 1: Write the failing tests:** Ranger 10 (2024) → 4/3/2… as its table; Paladin 1 (2014) →
  none; Paladin 5 / Sorcerer 3 in both editions (2014: level 5, 2024: level 6); Eldritch Knight 7 alone
  and with Wizard 1; Warlock 5 alone → level 3: 2; Paladin 3 / Warlock 4 → Paladin's table + pact;
  **the real slot texts from the Review Focus** → `offer`; every `Max` at levels 1, 5 and 20; **empty score
  → `missing`**; **used above the maximum**; a correction, a hidden one; **class changed and back**; a class
  file without the new keys → no slots, no resources, no error.
- [ ] **Step 2:** they fail. **Step 3: Implement.** **Step 4:** all pass.
- [ ] **Step 5: Commit** "Slots and resources: calculating".

### Task 4: Storing

**Files:**
- Create: `FE/src/sheet/rules/useChanges.js` (the queue from `useFeats.js`, which then uses it),
  `FE/src/sheet/rules/counters.js`
- Modify: `useFeats.js`, `BE_dnd/sheet/catalogue.js` (`_used`, `_counters`), `BE_dnd/routes/fields.js`
  (both compared), `Sheet.jsx` (`savedHere`)
- Test: `counters.test.js`; `BE_dnd/test/{catalogue,fields}.test.js`

**Interfaces (produces):**
- `useChanges({ char, field, raw, onStored, failed }): { text, save(change), error, clearError }`, `text` =
  the stored text with the waiting changes.
- `(raw) => raw` changes: `setUsed(id, n)` (0 removes the key), `addCounter(counter)`,
  `editCounter(id, part)`, `removeCounter(id)`, `correct(of, part)` (one entry per resource; an empty
  `part` removes it). Unreadable entries stay.

- [ ] **Step 1: Write the failing tests:** every change; repeated ones change nothing; **two devices tick
  two resources → both stay; the same one → the last**; the existing feats tests still pass; both fields
  allowed and compared.
- [ ] **Step 2:** they fail. **Step 3: Implement.** **Step 4:** all pass, lint clean.
- [ ] **Step 5: Commit** "Slots and resources: storing".

### Task 5: Slots on the sheet and the Resources box

**Files:**
- Create: `FE/src/sheet/rules/useAutomatic.js`, `FE/src/sheet/sections/resources.jsx`,
  `FE/src/sheet/rules/CounterPanel.jsx`
- Modify: `fields/DiamondCount.jsx`, `sections/{spells,lists}.jsx`, `sections/{registry,types,index}.js`,
  `layouts/{cards,phb2014,phb2024}.json`, `Sheet.jsx`, `looks/base.css`
- Test: `layouts.test.js`

**Interfaces:**
- `useAutomatic(values, feats): { slots, resources }`: loads the picked classes (as `useClassDetails`) and
  the index only when there is a pick or a feat; empty until then and without data.
- `DiamondCount` gets `calculated` (a number or undefined). Section `resourcesAuto` =
  `{ type: "resources", title: "Resources", fields: [], props: {} }`.

Layouts: Deník, page Combat: `0,14`, 12 × 6, and Spells moves to `y: 20`; PHB 2014 and 2024, page
Automatic: `0,20`, 12 × 8.

- [ ] **Step 1: Write the failing test:** each default layout places `resourcesAuto` once, without
  overlaps. **Step 2:** it fails.
- [ ] **Step 3: Slots.** Empty total: the calculated number in a lighter colour with its diamonds;
  clicking one stores the total, then the expended. Filled and different: "↻ 4" after it, named "Použít
  vypočítané: 4"; clicking stores only the total. Not shown without editing or in layout mode.
- [ ] **Step 4: The box,** lines in columns as wide as the box allows:
  - name, small `from` and rest ("Short Rest", "Long Rest", "Short Rest: 1, Long Rest: all"), "z textu"
    for wordings;
  - up to 10: boxes to tick, filled = used, as with slots; above 10: "Zbývá [35] / 45"; unlimited: "∞";
    `missing`: "Doplň Wisdom"; "↺" when something is used;
  - "Upravit" turns on "✎" on each line and shows hidden ones with "Vrátit". ✎ opens the window:
    amount and rest for a calculated one, with "Skrýt" and "Podle pravidel"; also the name for an own
    one, with "Odebrat" → "Opravdu odebrat <name>?"; "+ Počítadlo" opens it empty (name, amount 1–999,
    rest);
  - without a picked class: "Vyber povolání, ať se tu ukážou jeho schopnosti." with the button, and
    the own counters.
- [ ] **Step 5:** `npm test`, lint and `npx vite build` pass.
- [ ] **Step 6: Commit** "New sheet: slots and resources".

### Task 6: The whole dataset and the browser

- [ ] **Step 1:** Extend `check.mjs`: every class and subclass at levels 1–20, every feat: each `max` is a
  whole number (average scores), no two resources with one id, slots never fall with level. Expected:
  "OK", and the list from Task 2 read again.
- [ ] **Step 2:** All characters of the test copy: print slots, offers and resources; read them all.
  Zeevian (Ranger 10): 4/3/2, no "↻" beside "4/4", Favored Enemy 4, Tireless by Wisdom.
- [ ] **Step 3: Browser,** on a copy of the test data: first use of an empty slot, "↻", a "4/4" field;
  ticks, number field, ↺, correction, hiding, own counter; reload; two devices. Zeevian, Keryth,
  a Warlock, Paladin / Warlock, a homebrew class, no class. All three looks; 1280, 820 and 375 px; an
  arranged view; layout mode; no data, old data, a failed request; "Zakázat editaci".
- [ ] **Step 4:** In the data only clicked slot fields, `_used` and `_counters` changed; the old sheet and
  the DM Screen show the same as before. Clean build from `git archive`.
- [ ] **Step 5: Commit** "Rules: check slots and resources". Then the final review.

**Deploy (after the user's yes):** as before, then on the server
`docker exec dnd-journal-1 node BE_dnd/rules/fetch.js --local`.
