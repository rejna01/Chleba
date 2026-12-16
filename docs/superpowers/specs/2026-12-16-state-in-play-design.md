# State in play: Conditions, Exhaustion, Concentration, HP −/+, Max HP modifier — design

Part 2 of the automatic fields, first group. The user chose the group in the conversation; the details
below are **my calls** unless the text says otherwise. Built before the rest buttons
(`2026-12-16-rest-buttons-design.md`), which will then also lower Exhaustion.

## Intent

The DM already sets conditions, exhaustion and concentration from the DM Screen. They are stored with
the character, but a player sees only a toast and can't change them. HP is rewritten by hand after
every hit. Both sides should see and change the same state.

## What is stored

| Field | Content | Today |
|---|---|---|
| `_conditions` | `[{ n, t?, l?, w? }]`: name, note, level of Exhaustion, `w` = from a weapon in the friend's diary | written by the DM Screen |
| `_exh` | level of Exhaustion as text | written by the DM Screen |
| `_conc` | `{ on, spell }` | written by the DM Screen |
| `_hpMaxMod` | a whole number such as `5` or `-10` | new |

The formats stay as they are. Exhaustion is in two places, as the DM Screen expects; both always change
together, and if they differ, the one in `_conditions` counts, because the DM Screen shows that one.

## The parts

**Conditions box.** Chips with the active conditions; a click opens the rules text, × removes one.
"+ Condition" offers the 15 of the rules, without the ones already there, and a field for an own name
("Hexed"). Below is Exhaustion 0–6 with −/+ and what the level does, by the edition of the picked
classes (2024 unless all are 2014). Numbers on the sheet don't change by themselves.

**Concentration box.** The spell being held and "Ukončit". Otherwise a choice from the character's own
spells that need concentration, or a typed name. Choosing another one says which it replaces.

**HP −/+.** A small "±" in the Hit Points box opens a window: an amount, "Zranění", "Léčení",
"Temp HP" and the Max HP modifier. The box itself keeps its size, so arranged views don't change.
- Damage takes temporary HP first; HP never goes under 0.
- Healing stops at the maximum including the modifier; HP already above it stays. From 0 HP it clears the death saves.
- New temporary HP replace the old ones only if they are higher; otherwise the window says so and leaves them.
- Modifier: the box shows "74 +5". Raising it offers to raise current HP too; lowering it offers to
  lower current HP to the new maximum. Both are tick boxes, ticked beforehand.
- The DM Screen gets the maximum including the modifier.

**Reminder.** After damage during concentration, from the player or the DM: "Hoď na koncentraci! DC 10",
with the Constitution save from the sheet, "Udržel" and "Ztratil". DC = half the damage, at least 10
(2024: at most 30). At 0 HP, or with Incapacitated, Paralyzed, Petrified, Stunned or Unconscious, it
says that concentration ends, with "Ukončit". Nothing ends by itself.

**Line under the page tabs.** While something is active: "Poisoned · Exhaustion 2 · ◉ Bless". It is on
every page, also in arranged views without the new boxes. A click opens the same controls in a window.

## Where

Deník: Conditions and Concentration on Character, between the numbers and the abilities. PHB 2014 and
2024: on Automatic. Arranged views don't change; the boxes are offered among the hidden parts.

## Values players write in their own way

HP such as `68/36` and temporary HP such as `-9` or `+5,-31` aren't numbers to count with. The window
then says which value it can't read and offers no button that would need it. Empty, `0` and `---` in
temporary HP mean none.

## Rules text

`conditionsdiseases.json` (68 kB) from the same fixed commit, prepared like the other data and not
committed. `fetch.js --missing` downloads only files not there yet. Without the data everything works;
a click on a condition then says that the text isn't loaded.

## The DM and the player at the same time

- The DM Screen sends whole lists. The server must apply only what the DM changed against what the DM
  saw, so a condition the player added meanwhile stays.
- Damage from the sheet counts from the HP the server has, also when the DM changed it a moment ago.

## Non-goals

The old sheet, recalculating skills or speed, Emanations, resistances, rolling dice, duration of conditions.

## Failure even if it "works"

- The same damage counted twice, or lost because HP was just typed in the field.
- A condition removed on one side coming back, or added on one side disappearing.
- `68/36` replaced by a number the player didn't type.
- `equipment`, `_inventory` or `_dm` written from the sheet.
