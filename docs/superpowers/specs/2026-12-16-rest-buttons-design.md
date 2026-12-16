# Short Rest and Long Rest — design

The first piece of part 2 of the automatic fields (`2026-12-16-automatic-fields-design.md`). Approved
by the user as described in the conversation; lines marked **(my call)** were added while writing.

## Intent

Slots, resources, HP and companions are reset by hand today. A rest should do it in a few clicks,
without ever destroying what a player wrote in their own way.

## Goals

- "Short Rest" and "Long Rest" in the ☰ menu and in the Resources box.
- A window lists every change, old → new, each with a tick box. Nothing is stored before it is confirmed.
- The last rest can be undone.

## Non-goals

Exhaustion (the sheet has no field for it), item charges, Arcane Recovery and similar features (only
named as a reminder), Heroic Inspiration of a 2024 Human, the old sheet, the DM Screen, resting the
whole party at once.

## What a rest changes

| | Short Rest | Long Rest |
|---|---|---|
| HP | spend Hit Dice: the player's roll or the average, Con added per die | maximum; temporary HP cleared |
| Hit Dice | the spent ones are taken away | 2024: all back; 2014: half of the total, at least 1 |
| Spell slots | Warlock pact slots only | all |
| Resources | Short Rest ones; "Short Rest: 1" gets one use back | all that name a rest |
| Death saves | unchanged | cleared |
| Companions | unchanged | full HP, temporary HP cleared |

- Counters set to "Ručně" never reset by themselves and aren't listed.
- Without a picked class, HP, Hit Dice, slots (Long Rest), death saves, own counters and companions work.
- A companion at 0 HP is listed unticked, because it may be dead **(my call)**.
- "All back / Half back" is a choice in the window, set beforehand by the edition of the picked
  classes; 2024 if they are mixed or none is picked **(my call)**.
- HP gained from dice: each die gives at least 0 (2014) or 1 (2024) after Con, and never goes over the maximum.

## Hit Dice written in two ways

Players write `10/10` or `0/3` and both can mean "all available". When the field holds a pair or one
number, the window asks once "Co znamená 10/10?" with "zbývá 10" and "použito 10". The answer is kept
for the character and can be changed in the window. `9d8` always means nine dice left.

## Unclear values

Anything that isn't a plain whole number in HP (`68/36`, `38(40)`), a slot count such as `4/4` or
`0/SR`, or Hit Dice such as `1d10+2d8` is listed as it is, unticked, with a field to type the new
value. Words in slot fields (`COMMON`) aren't listed at all.

## Stored data

One new hidden field, `_rest`: `{ "dice": "left" | "used", "last": { "at", "kind", "changes": { field: [before, after] } } }`.
All changes of a rest go through `PUT /api/fields/many`: all of them or none.

## Undo

"Vrátit" in the same window takes back the last rest, after showing what returns. A field changed
since then keeps its current value and is named. Resources are one field, and so are companions: if
any resource was used since the rest, none of them returns **(my call)**.

## Approaches

- **A. One window with a preview, like Level up. Chosen.** The same parts and the same saving exist.
- B. One click and a message, like the friend's. Faster, but it would overwrite HP such as `68/36`.
- C. Only a "reset all" button in each box. Simple, but a Long Rest would be five clicks in three places.

## Failure even if it "works"

- A value a player wrote by hand is replaced without showing it first.
- `equipment`, `_inventory` or `_dm` written.
- A rest saved by halves, or applied twice when the server's answer is lost.
- HP the DM changed while the window was open is overwritten.
