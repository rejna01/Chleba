# Character creation step by step — design

Approved in the conversation on 2026-12-18 ("Write the plan"). Details marked **my call** were not discussed.

## Intent

"+ Nová postava" makes an empty deník and everything for level 1 is filled in by hand. Level Up already does
the levels after it. This does the first one: the player chooses, the deník gets the numbers.

## Goals

- A level 1 character by the 2014 or the 2024 rules, usable at once in both deníks and on the DM Screen.
- Every step can be skipped and filled in later. Nothing is stored before "Vytvořit".
- The empty deník stays as the other choice, as quick as now.

## Non-goals

Higher starting levels (Level Up does them), choosing spells, starting gold, rolling dice, portraits and the
story, changing an existing character, levels of multiclassing, optional rules (Tasha's free ability bonuses
in 2014: "Vlastní" scores do it). Never written: the inventory (`equipment`, `_inventory`), coins and `_dm`.

## Approaches

- **A page of its own from the player's list (picked).** Works for both deníks and on a phone; nothing half
  made exists anywhere until the end.
- A window inside the new deník: shorter to build, but the old deník is the default and wouldn't have it.
- Empty deník plus hints in it: no calculation, which is the point.

## What the player sees

"+ Nová postava" offers **Prázdný deník** (today's form) and **Krok za krokem** → `/player/Tonda/nova`.

```
Nová postava                        (•) 2024  ( ) 2014
Jméno [Mira        ]  Adresa [Mira]
1 Class       Ranger                          [Změnit]
2 Species     Elf (Wood Elf)                  [Změnit]
3 Background  Guide                           [Změnit]
4 Abilities   [Standard array][Point buy][Vlastní]
   STR 12   DEX 15 +2   CON 14   …
5 Skills      vyber 3 (ještě 1): ☑ Stealth ☑ Survival …
6 Souhrn      HP 12 · Prof +2 · …      [Zrušit] [Vytvořit]
```

One page with the steps under each other, all open to changes in any order (**my call**: no "Další" buttons,
so a later change of class doesn't mean going back). Titles English, buttons and messages Czech.

- **Rules switch**, 2024 first. It decides which edition of classes, species and backgrounds is listed first
  and where ability bonuses come from. The other edition stays reachable by search (**my call**; people mix books).
- **Class, Species, Background**: search among the ticked books, with the text to read before picking, and
  "Vlastní" for a typed species or background. "Vybrat knihy" as in the other windows.
  In 2014 the box is called Race.
- **Abilities**: standard array 15, 14, 13, 12, 10, 8 (each once), point buy 27 points with scores 8–15
  (costs 0, 1, 2, 3, 4, 5, 7, 9), or own numbers 1–30. Bonuses are chosen beside them.
- **Bonuses**: 2014 from race. 2024 from background: +2 and +1, or +1 three times, among its three abilities;
  a race's 2014 bonus is then not added. When the one that should give them has none in the data, or is the
  player's own, the same choice is free among all six. A bonus never raises a score over 20.
- **Skills**: fixed ones of species and background are ticked and locked, the class's are chosen. A skill given
  twice gives one free choice instead. More than the allowed number can't be ticked.
- **Origin feat** of the background (2024) and a species that gives a feat (2014 variant human, 2024 human):
  the fixed one is added, a choice is made in the same feat window as at Level Up. A feat that raises an ability
  or lets the player choose something is only named; the summary says "doplň v deníku".
- **Jazyky a proficiencies**: one text prepared from the data, the player can edit it. "Vyber si" parts stay
  in it as words ("one musical instrument").
- **Summary**: everything that will be stored, what was skipped, and "Starting equipment" to read with
  "Zkopírovat" and the sentence that it isn't put into the inventory.

A draft survives a reload of the page and a phone that closed the tab (kept in the browser, one per player),
until it is created or "Zrušit" is confirmed.

## What gets stored

Only ordinary fields both deníks have, except where the old one has none.

| Field | Value |
|---|---|
| `characterName`, `playerName` | as in the empty deník |
| `classAndLevel`, `_classes`, `level` | `pickSaves` of the class at level 1 |
| `_books` | only when the player changed them |
| `race`, `background` | names; a subrace or lineage as "Elf (Wood Elf)" |
| six scores, modifiers, saves, skills | scores with bonuses; the rest by `derived` |
| `…Checkbox` of saves and skills | `1.0` where proficient |
| `proeficiencyBonus` | `+2` |
| `currentHitPointsMaximum`, `currentHitPoints` | hit die + Con + `hpExtras`, at least 1 |
| `totalHitDice`, `hitDice` | `1d10` |
| `initiative`, `passiveWisdom`, `Speed` | Dex modifier; 10 + Perception; `30`, others as words |
| `spellcastingClass`, `spellcastingAbility`, `spellcastingModifier`, `spellSaveDC`, `spellAttackBonus`, `spellLevelNTotal` | only when the class casts at level 1 |
| `_feats` | the feats |
| `otherProficienciesAndLanguages` | the edited text |
| `featuresAndTraits` | names of species traits and the 2014 background feature, no text of them |
| `armorTraining…` | `1.0`, shown only by the new deník |

Without abilities nothing that needs them is stored, HP included. Without a class: no HP, saves or hit dice.
AC is left empty, because armor isn't put on; the summary says so. Class features show by themselves in the new
deník from `_classes`. Calculated numbers use the sheet's own functions, so "Dopočítat" right after changes nothing.

## Data

Two more files from the same source and commit as the rest: `races.json` and `backgrounds.json`. Prepared into
`origins.json` (lists without text) and `originTexts.json`. Class files get their level 1 proficiencies and the text of
the starting equipment from what is already downloaded. Never in git. The server gets them at deploy with `--missing`.

Books that have only species or backgrounds join the list of books. An older choice of books stays as it is:
such a book starts unticked there, and no creature, class or feat disappears from anyone.

Without the data (or an older preparation) the page says so and offers the empty deník.

## Creating

`POST /api/players/:name/characters` takes an optional `fields`. The server accepts only known sheet fields, never the
inventory, coins or DM data, and stores all of it in one transaction with the name, or nothing. Taken addresses, capitals,
the trash and the friend's characters are checked as today. If the answer is lost, the page says that the character may
already exist and looks, before it offers a second try.
