# Spells — design

The user skipped Emanations (`2026-12-18-emanations-design.md`, kept for later) and approved this design in the
chat, with the counter of free casts. Details are **my calls** unless the text says otherwise.

## Intent

A spell row has columns for casting time, range, C · R · M and notes, and nobody fills them: players write
"bless (A, 30 feet, concentration)" into the name. The sheet should know these things itself, find spells also
in other books than the Player's Handbook, and remember what is cast for free.

## What the sheets say (test database, 275 filled spell rows)

- Casting Time, Range, Material and Notes are empty in all of them. Concentration was touched once.
- 219 rows are a spell of the 2024 Player's Handbook, 149 of them by the whole name; the others add a bracket, "+ int mod",
  "- Elf" or "C,R" behind it. That is all the spell data the journal has (391 spells, without classes).
- About ten more rows are spells of other books: Silvery Barbs, Booming Blade, Tidal Wave, Catapult, Gift of Alacrity, …
- The rest isn't spells: Shade keeps potions and poisons there, with prices and dividing lines. It must stay untouched.
- Eight characters count free casts in the name: "(1x free)", "(3/4x free)", "(1/LR free: 0 expended)".
- Z33v14n has 12 spells ticked as prepared where the class allows 9. Hunter's Mark (Ranger) and Darkness (Drow) are always
  prepared and don't count, so 10 are left: one too many, which the player confirmed they suspected. Nothing in the class, subclass, species
  or feats on the sheet gives another one. A plain count of ticks would say 12.
- Four weapon rows are damage cantrips: "+6" with "1d8 Radiant", or "DC 16 dex" with "3d8 radiant".

## Goals

- "+ Kouzlo": search by name, level, class and school in the player's books; a click writes the spell into its level.
- Empty cells of a known spell show its details in a lighter colour, without storing them.
- A counter of free casts beside the spell, given back by the rest buttons.
- "Prepared 7 / 9", without the spells that are always prepared.
- "+ Zbraň" finds spells with a spell attack, or with a save and damage; their numbers are calculated and offered again
  when the level grows.

## Non-goals

Spending slots by casting; damage at higher slots; summoned creatures; spells of creatures; changing what is already written,
such as moving "(1x free)" into a counter; number of known spells and cantrips; 2014 classes that *know* spells
instead of preparing them; spells that attack with a weapon (True Strike, Booming Blade, Shillelagh) in weapon rows;
rows the DM Screen doesn't read (more than 7 to 13 spells in a level, 8 cantrips), the same as with "+ row"; the old sheet.

## What the player sees

```
┌ Cantrips & Prepared Spells ────────────── Prepared 7 / 9 ┐
│ P  Name                  Casting  Range  C·R·M  Notes    │
│ Level 1                              + row   + Kouzlo    │
│ ◆  Hunter's Mark  ✦ ◇◇◆  (Bonus)  (90 ft) (◆)◇◇ (1 h)    │
│ ◆  Longstrider    ✦ ◇    (Action) (Touch)  ◇◇(◆) (1 h)   │
└──────────────────────────────────────────────────────────┘
```

- **Lighter details**, in brackets above: only in cells where nothing is stored. A mark the player switched off stays off. Notes say the
  duration and the save or attack ("1 min · Wis save").
- **✦** on a row with a known spell, or with its own counter, opens the window of the spell.
- **The small diamonds** are free casts. A click spends one or takes it back, as elsewhere on the sheet.
- The 2014 look has only names and marks in its spell boxes: there are ✦, the counter and "+ Kouzlo", no details.

```
┌ Kouzla ───────────────────────────────── ✕ ┐   ┌ Longstrider ─────────────── ✕ ┐
│ [Hledat kouzlo                           ] │   │ Level 1 · Transmutation       │
│ Class [Ranger ▾] Level [vše ▾] School [vše]│   │ Action · Touch · 1 h · V S M  │
│ Level 1                                    │   │ (text of the spell)           │
│  Hunter's Mark  Bonus · 90 ft · C   už máš │   │ Zdarma [1] × [Long Rest ▾]    │
│  Longstrider    Action · Touch          +  │   │ [x] Vždy připravené (nepočítá │
│ Další 12 v jiných knihách. [Ukázat]        │   │     se do Prepared)           │
└────────────────────────────────────────────┘   │        [Uložit] [Zrušit]      │
                                                 └───────────────────────────────┘
```

The search stays open, so a new character can add ten spells in a row; "+" changes to "přidáno". The class is the one
of the character (Wizard for Eldritch Knight and Arcane Trickster); more classes give all of theirs, no picked class gives every spell.
The name opens the text.

## Recognising a spell

The whole name, after everything from a bracket, " - ", " +", "!", a count ("1x") or trailing C, R, M is taken away, and invisible characters
too. Case and the kind of apostrophe don't matter. Aliases from the data count ("Firebolt"). Other words around a name mean that it
isn't it: "Fire Bolt arrow" gets no details, only the link to the text as today. With more books of the same spell: the edition of the
character first, then the newer one.

## The numbers

- **Prepared**: ticked rows of levels 1 to 9 that aren't always prepared, against the sum of the picked classes: the 2024 table, or for
  2014 Cleric, Druid, Paladin, Wizard and Artificer level (half of it) + modifier, at least 1. Without a picked class, or with one
  that gives no number, only the limit is missing and nothing is shown. It is never a warning and stops nothing. A click on it lists which spells count
  and which are always prepared and why, so a spell too many can be found.
- **Always prepared** by itself: the spells the class, subclass, species and feats give by name at this level
  (Ranger: Hunter's Mark; Drow: Faerie Fire, Darkness; Fey-Touched: Misty Step), and spells with a counter of free casts. One the player chose for a feat
  isn't known by name, so they switch it on. The player
  can switch it either way.
- **Spell in a weapon row**: attack = ability + Proficiency Bonus; with a save "DC 15 Dex". The ability is the one written under
  Spellcasting, else the class's; the window lets the player choose. Damage by the character's level for cantrips, at the lowest slot for others. "Navíc" holds
  Agonizing Blast, Potent Spellcasting and the like. Eldritch Blast shows one beam.
- A score that can't be read gives no number.

## Data

From the data we use already: the spell files of all books and the list which classes have which spell, about 2 MB
(`spells/index.json`, the files it names, `spells/sources.json`). Downloaded by `fetch.js --missing`, here and on the server, not in git.
**Downloading needs the user's yes.** Without it the sheet works with the 2024 spells it has now; the search then can't sort by class and says so.

## How it is stored

- Names stay in the same fields as today, so the old sheet and the DM Screen read them as before.
- Free casts are the player's own counters (`_counters`), with one more key `spell`: the rest buttons and "Class Resources" work with
  them already.
- `_spells`, hidden and compared when saved: `{ always: { "<name of the spell>": true | false } }`, only what differs from the automatic.
- A spell in a weapon row: `_weapons` with `base: { name, source, spell: true }`.

## Failure even if it "works"

- A cell, mark or name of the player changed without a click, or calculated details stored.
- A potion, a homebrew spell or "Fire Bolt arrow" given details of another spell.
- "Prepared 12 / 9" for a character who has one spell too many, or any number that can't be explained by the list behind it.
- The same spell added twice by a double click, or written over a row another device has just filled.
- A sheet that opens slower for waiting for the spells, or doesn't open without them.
- `equipment`, `_inventory` or `_dm` written.
