# Emanations — design

The last automatic field the friend's diary has and the state in play lacks. Left out of the chat
(`2026-12-17-dm-chat-design.md`) as its own small step. The details below are **my calls** unless the
text says otherwise. Status: waiting for approval.

## Intent

An aura is easy to forget: the paladin's bonus for everyone within 10 ft, the spell the druid is holding,
a blessing the DM gave. The player should see which auras are running and how far they reach, and the DM
should see the ones that were switched on.

## What the data and the sheets say

- A spell says it exactly: its range has the type "emanation". With a duration that gives 14 spells that need
  concentration, and nothing wrong among them. No words have to be guessed. The sheet's spell data has only the 2024 book.
- Class features don't. "Aura" or "emanation" is in about 100 features, mostly single blasts and lists of
  spells. The friend's diary guesses from the words and takes blasts too.
- In the test database, Keryth has Aura of Life written among the spells, Ruth Pass without Trace, Aghness
  Spirit Guardians and a blessing with "aura 10 ft", Kocour the Hollow Warden's aura; three more are paladins.
  Shade and Z33v14n have none.

## Goals

- Auras the character has from class, subclass and feats show by themselves with the right range.
- One click switches on an aura that has to be activated. A concentration spell needs no click.
- Own auras: name, range, effect.

## Non-goals

A map or who stands inside; adding the bonus into saving throws or any other number on the sheet; rounds and
minutes; ending anything by itself or with a rest; auras of monsters and companions; spells that don't need
concentration or that sit on a point (Darkness): these can be added as own; the old sheet; the friend's code.

## What the player sees

```
┌ Emanations ────────────────────────────┐
│ ● Aura of Protection · 30 ft           │
│   +4 k saving throwům · Aura of Courage│
│ ● Aura of Life · 30 ft   koncentrace   │
│ ○ Holy Nimbus · 30 ft        [Zapnout] │
│ ● Blessing · 10 ft    [Vypnout] [✎][×] │
│ + Emanation                            │
└────────────────────────────────────────┘
```

- **Always on** (Aura of Protection): no switch. While the rules stop it, it says why: "neplatí: Incapacitated".
- **Features that only add to another aura** (2024 Aura of Courage) are named under it, not as auras of their own.
- **Switched on**: "Zapnout" / "Vypnout". It spends nothing; the uses stay in Resources.
- **Concentration**: runs while the spell is held, ends with it.
- **Own**: "+ Emanation" asks for a name, a range and an effect. Only the name is needed. × asks first.
- Clicking a name opens its text: the feature, the spell or the player's effect.

It is in three places:

1. A box "Emanations" the player can add in "Upravit rozložení". No default layout changes, so nobody's page moves.
2. The window "Conditions & Concentration" gets it as a third part, so it works without the box.
3. Tahák, "Můj tah": the running ones are in the list at the top.

The bar under the page tabs shows only what was switched on ("◎ Holy Nimbus 30 ft"). A held spell gets its
range there ("◉ Aura of Life · 30 ft"). Auras that always run aren't in the bar: they would be there forever.

**The DM** sees the ones switched on as a chip among the conditions, like a druid's form. A held spell the DM
sees already. The DM can't switch an aura off: the chip comes back, as with the form.

"Zakázat editaci" leaves only reading.

## The list of class auras

A table in our code: class or subclass, feature, range by level, and how it runs. It has names and numbers only,
no text from the books. `check.mjs` compares it with the data: a name that isn't there any more and a
feature with "aura" or "emanation" nobody has looked at yet are both reported, so a new book isn't missed silently.

## How it is stored

Hidden field `_auras`, compared when saved like `_conditions`:
`{ on: [{ id, name, range }], own: [{ id, name, range, text }] }`. `on` keeps name and range for the DM Screen and for a
feature the character lost meanwhile: it still shows and can be switched off. What isn't understood stays there.

## Failure even if it "works"

- A single blast (Radiance of the Dawn) offered as an aura.
- 10 ft at level 18, or 30 ft from another class's levels.
- A chip of an aura stored among the player's conditions.
- Anything new on the sheet of somebody without auras, apart from "+ Emanation" in the window.
- `equipment`, `_inventory` or `_dm` written; a number on the sheet changed.
