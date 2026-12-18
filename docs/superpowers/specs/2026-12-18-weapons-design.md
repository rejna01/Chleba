# Weapons — design

The user asked to plan weapons before Emanations (`2026-12-18-emanations-design.md`, kept for later). The
group "weapons, spell search, coins" is split: they share nothing, so spell search and coins get their own plans.
The details below are **my calls** unless the text says otherwise. Status: waiting for approval.

## Intent

A weapon row is three texts the player counts by hand: attack, damage, notes. They have to be counted again
whenever the Proficiency Bonus or a score grows, and it is easy to forget. The player should pick a weapon,
get the numbers, see where they come from, and be told when they change.

## What the sheets say (test database, 47 filled rows)

- A trial with the 2024 base weapons, the magic weapons we have and Czech names recognised 27 rows. In 25 of them the attack can be read as
  a number, and **17 match the calculation exactly**.
- The other 8: kaz probably attacks with Charisma and Obr with Intelligence, Z33v14n has Archery and a homemade +1 with its
  own die (1d10), two can't be explained from the sheet, "Meč" can be any sword, and Keryth's dagger says +4 where the sheet gives +5.
- The other 20 rows aren't weapons from the books: cantrips, "Sorcery points", a beak, own weapons. They must stay as they are.
- Players write attacks as `1d20+8`, `+8` and `8`, and add words after the damage.
- `items.json` has 246 magic weapons but no ordinary ones. Not even a dagger.

## Goals

- "+ Zbraň": search, pick, and the row is filled: name, attack, damage with type, notes.
- A window for a row that shows how the numbers are made and lets the player change what the rules can't know.
- After a level up or a change of a score, the row offers the new number.
- Rows the player wrote by hand don't change and nothing nags about them.

## Non-goals

Cantrips and other spells in weapon rows (with the spell search); rolling dice; ammunition; charges of magic weapons;
adding the weapon to the inventory or reading it from there; range and cover; abilities such as Sneak Attack or Rage
(they can be written into "Navíc"); weapons of companions; the old sheet's look; the DM Screen's files.

## What the player sees

```
┌ Weapons & Damage Cantrips ─────────────────────────────┐
│ Name               Atk      Damage          Notes      │
│ Dagger of Venom ⚔  1d20+8   1d4+4 Piercing  Nick, Light│
│ Shortbow        ⚔  +7 ↻+8   1d6+4 Piercing  Vex        │
│ Dýka            ⚔  (+5)     (1d4+3 Piercing)           │
│ + row   − row   + Zbraň                                │
└────────────────────────────────────────────────────────┘
```

- **An empty attack or damage** beside a recognised name shows the calculated value in a lighter colour. It isn't stored.
- **A number written by hand** stays alone. No ↻ appears until the player uses the window for that row.
- **⚔** opens the window. It is on rows with a name, also an unknown one: there the player picks what it is based on.
- **↻** appears on a row set by the window when the calculation changed. One click stores the new value in the way the old one was
  written (`1d20+7` → `1d20+8`).

```
┌ Dagger of Venom ─────────────────────────── ✕ ┐
│ Základ: Dagger                      [Změnit]  │
│ Útok     1d20+8   = DEX 3 + PB 4 + magic 1    │
│ Damage   1d4+4 Piercing = DEX 3 + magic 1     │
│ Ability  [Automaticky (Dexterity) ▾]          │
│ [x] Proficiency   [ ] Obouruč (1d10)          │
│ [ ] Druhá ruka (bez modifikátoru do damage)   │
│ [x] Archery +2   [ ] Dueling +2               │
│ Magic [1]  Navíc k útoku [0]  k damage [0]    │
│ Vlastní kostka [    ]  Navíc [+1d8 fire    ]  │
│ Mastery: Nick  [x] umím                       │
│ Finesse · Light · Thrown (20/60)              │
│                   [Zapsat do řádku] [Zrušit]  │
└───────────────────────────────────────────────┘
```

Only lines that make sense for the weapon are shown: "Obouruč" for Versatile, "Druhá ruka" for Light, "Dueling" for a
melee weapon of a character with that style, mastery for 2024 characters. Names of properties and the mastery open
their text. "Zapsat do řádku" shows what it replaces when the cells already hold something else.

## The calculation

- Attack = ability + Proficiency Bonus (when ticked) + magic + Archery + own bonus. Damage = die + ability + magic + Dueling or
  Thrown Weapon Fighting + own bonus, then the type and the player's "Navíc".
- Ability: melee Strength, ranged Dexterity, Finesse the higher one. Any other is the player's choice: Hexblade, Battle Smith,
  Shillelagh and others can't be told from the weapon.
- A Monk's weapons use the higher of Strength and Dexterity and the larger of the weapon's die and the Martial Arts die.
  "Unarmed Strike" is in the list too: 1 + Strength, for a Monk the Martial Arts die.
- Second hand: a positive modifier isn't added to damage, a negative one is. Two-Weapon Fighting adds it.
- Magic: from the item, or "+1" in the name. Never more than one of them.
- Fighting styles are found in the Feats List, in the player's texts and the notes to class features, as feats are today. Archery counts by itself
  on ranged weapons. Dueling and Thrown Weapon Fighting depend on how the weapon is used, so they are offered unticked.
- Proficiency is ticked at first; the data doesn't say clearly enough who may use what.
- A score or a Proficiency Bonus that can't be read gives no number, never a wrong one.

## Recognising a weapon

The whole name of a magic weapon, else a base weapon standing in the text as words, the longest first; "Short sword" is
Shortsword. A short table of Czech names (dýka, krátký luk, těžká kuše). A word that can be more weapons ("meč", "luk",
"kuše") is not guessed. Magic and base weapons are taken from the edition of the character.

## Data

One more file of the data we already use, `items-base.json`: the ordinary weapons, their properties and masteries. It is
downloaded by `fetch.js --missing`, here and on the server, and isn't in git. **Downloading it needs the user's yes.** Without it
the rows work as before and the window says the data isn't there.

## How it is stored

The cells stay the player's texts, so the old sheet and the DM Screen read them as before. The DM sees only stored
values, not the lighter ones. A new hidden field `_weapons`, compared when saved: by the number of the row
`{ base: { name, source }, ability?, proficient?, twoHands?, offHand?, styles?, magic?, hit?, damage?, dice?, extra?, mastery? }`, only what
differs from the automatic. It counts while the row has the name it was made for, or one that means the same weapon.
What isn't understood stays there.

## Failure even if it "works"

- A cell the player wrote changed without a click.
- A ↻ on a row the player never opened in the window.
- "1d10+6 piercing / Push 10" replaced without showing what is lost.
- Settings of a weapon used for another one written into its row later.
- `equipment`, `_inventory` or `_dm` written.
- A sheet that doesn't open without the new data.
