# Attunement and Wild Shape — design

Part 2 of the automatic fields, second group, asked for by the user ("exhaustion, wild shape,
attunements and conditions"; the first two parts of that are live). The details below are **my calls**
unless the text says otherwise. Built before the rest buttons, which will then also offer to end a form.

## Intent

- **Attunement:** today three empty text lines that nobody uses; Zeevian keeps "Attunement 2/3" with the
  items in the features text. The sheet knows 887 items that need attunement and should count and check.
- **Wild Shape:** a druid has to look up which beasts are allowed, then the statblock, then rework the
  numbers. The sheet has 401 beasts, the druid's level and the uses. Keryth, the only druid now, is a
  2024 Circle of the Stars, so Starry Form counts as much as beasts.

## Attunement

The same box and the same fields (`attunement1`–`3`), so views that show it don't change.

- **Count** in the title: "2 / 3". The maximum comes from the features the character has (Artificer 10,
  14, 18; Thief 13 in 2024: up to four, five, six). Rows 4–6 (`attunement4`–`6`, new) show only when
  allowed or filled in. More filled rows than allowed: "Naladěno víc, než smíš".
- **Beside each row** what the rules say: nothing when all is right; "nepotřebuje attunement"; the
  requirement ("by a warlock"), with ⚠ only when it names classes and the character has none of them.
  19 items need it in one edition only (Broom of Flying): the character's edition counts.
  Two rows with the same item: "na dvě kopie se naladit nejde". An unknown name says nothing.
- **"Mohl by ses naladit (3)"**, folded: items that need attunement found in the player's own texts
  (equipment, features, weapons) and not attuned yet. "+ Naladit" writes the name into the first empty
  row. The text it was found in stays as it is.

It only informs; nothing is forbidden. Items the DM gave through the DM Screen aren't in the player's
texts and aren't offered, as the inventory rule says. `equipment` is only read.

## Wild Shape

### Where

A window "Wild Shape" opened from the ☰ menu, from the line under the page tabs while in a form, and
from the Resources box beside the uses. All three only for a character with the Wild Shape feature, so
others see nothing new and no default page gets an empty box. The same content is offered as a box
among the hidden parts, for those who want it on a page.

### Known forms

- A list chosen from the beasts of the ticked books: search, CR, "jen co smíš" ticked beforehand. A line
  shows CR, speeds and book; a click opens the statblock.
- What is allowed, by druid level:

| Level | 2024: known / CR / flying | 2014: CR / speeds |
|---|---|---|
| 2 | 4 / ¼ / no | ¼ / no flying, no swimming |
| 4 | 6 / ½ / no | ½ / no flying |
| 8 | 8 / 1 / yes | 1 / all |

- Circle of the Moon: CR = level ÷ 3 rounded down, at least 1. 2014 Moon from level 10: the four elementals, for two uses.
  A 2014 Moon subclass on a 2024 druid keeps its own rules; HP follows the edition of the druid.
- Swarms aren't allowed. A beast outside the limits can still be added (the DM may allow it); the line says why it doesn't fit.
- 2024 counts "5 / 6" known forms; 2014 has no number, the list is favourites. Nothing is added by itself;
  a new druid is offered the four recommended by the rules.
- Circle of the Stars: Archer, Chalice and Dragon stand first, from the class data, nothing to add.

### Taking a form

"Proměnit se" on a form shows what will happen, then stores it all in one request:
- one use of Wild Shape (two for an elemental) is ticked in Resources; with none left the button says so
  and "Přesto" does it without a use;
- 2024: temporary HP = druid level, Moon three times that, only when higher than the present ones;
- 2014: the beast's own HP, beside the character's;
- Starry Form: no HP change.

While in a form:
- **The line under the tabs** shows "🐾 Wolf" or "✦ Archer".
- **The cheat sheet** gets a third tab with the form: the beast's statblock with the character's Intelligence,
  Wisdom, Charisma and proficiencies in it, where the higher bonus counts; AC of the Moon circle (13 + Wisdom)
  when higher. For Starry Form the text of the constellation, and changing it without a use from level 10.
- **Můj tah** lists the beast's actions first, greys out spells with the reason "Wild Shape" (not for
  Starry Form, nor from level 18, when druids cast in beast form; Moon 2024 says that its circle spells still work), and
  adds "Vrátit se" to Bonus Action.
- **The sheet's own numbers don't change.** AC, speed and scores on the page are still the druid's.
- **The DM Screen** shows AC and speed of the form and a chip "Wild Shape: Wolf". Removing the chip there does nothing.

"Vrátit se" ends it; temporary HP stay, as in the rules. At 0 HP or with a condition that ends the form
(2024 Incapacitated and those that include it; 2014 Unconscious) a reminder offers it. Nothing ends by
itself, also not after the hours it lasts, which are only shown.

**2014 HP.** The ± window shows the beast's HP first: "Wolf 11/11 · ty 39/48". Damage takes temporary HP,
then the beast, then what is left over the character, and the form ends at 0. Healing goes to the beast.
Damage from the DM Screen goes to the character's own HP, because the DM Screen knows only those; the
sheet says so in the window. No druid in the journal is 2014 now.

## What is stored

| Field | Content |
|---|---|
| `attunement4`–`attunement6` | text, as the first three |
| `_wildShape` | `{ known: [{ name, source }], form: null or { kind: "beast" or "star", name, source?, ac?, speed?, hp? } }` |

`ac` and `speed` are stored when the form is taken, so the server needs no rules data to tell the DM.
A 2014 beast also has `max` (its own HP) and, once hurt, `hp`.
`PUT /fields/many` takes `first: true`: the same text stored by somebody else is then a conflict, not
the same request again, so two changes that end at the same number both count.
`hp` only in 2014 and only when not full. `_wildShape` is compared when saving, like `_companions`.

## Rules data

Nothing to download. The line of a creature in the list gets its speeds, so the data is prepared again
from the files already there (`fetch.js --local`), here and on the server.

## Non-goals

Item charges, effects of items on AC or saves, curses, time and rests needed to attune; counting hours;
Polymorph, Wild Companion (its familiar is in Companions already) and other spells that change shape; other
subclasses that spend Wild Shape (tick the use in Resources); the old sheet; changing the DM Screen's files.

## Failure even if it "works"

- A use of Wild Shape spent twice, or temporary HP lowered by taking a form.
- The character's own HP, AC or scores overwritten by a beast's.
- The DM's chip stored among the player's conditions.
- A beast shown as allowed that isn't, or ⚠ on an item the character may use.
- `equipment` changed, or a row of attunement overwritten by "+ Naladit".
- Anything new on the sheet of somebody who isn't a druid, apart from the count in the Attunement box.
