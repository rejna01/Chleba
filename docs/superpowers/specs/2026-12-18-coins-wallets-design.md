# Coins and wallets — design

The user asked for a plan for coins after seeing the proposal in the chat (± button, change, undo), and added wallets in their own words:
"I wanna have some coins with me but some I wanna left home in chest and some in my bussnies".
Everything else below is **my call**. Status: waiting for approval.

## Intent

Coins are five boxes the player counts by hand. Paying 3 sp with only gold in the purse is arithmetic in the middle of
a game. And the sheet can't say where the money is: what lies in a chest at home can't be spent in a dungeon.

## What the sheets say (test copy, 33 characters)

- 15 have something written in a coin box. Apart from plain numbers there is `10 GP`, several `-`, and one cell with only a line break.
- Nobody has coins written anywhere else in a way that could be read as a wallet, so there is nothing to convert.
- All three default layouts have a Coins box. The DM Screen doesn't read coins.

## Goals

- Add and spend coins, with change made from bigger coins, seeing the result first.
- As many wallets as the player wants, each with a name: "U sebe", "Truhla doma", "Obchod".
- Move coins between wallets without losing or doubling any.
- Take the last change back.

## Non-goals

The inventory (never read or written); splitting loot between characters; buying from a price list; exchanging coins
for other coins without paying; regular income of a business; weight of coins; wallets shared by more characters;
the old sheet's look; the DM Screen.

## What the player sees

```
┌ Coins ───────────────────────── ± ┐
│  CP     SP     EP     GP     PP   │   the five boxes as today: the coins with the character
│   0     17     15    222      0   │
│ Truhla doma          300 gp, 5 sp │   only for those who have more wallets
│ Obchod                      40 gp │   a click opens the window on that wallet
└───────────────────────────────────┘
```

```
┌ Coins ──────────────────────────────────── Zavřít ┐
│ [U sebe 231.2 gp] [Truhla doma 300.5 gp] [Obchod 40 gp]  + Peněženka
│ Celkem 571.7 gp                                   │
│ U sebe: 222 gp, 15 ep, 17 sp                      │
│                                                   │
│ [Přidat] [Utratit] [Přesunout]                    │
│ PP [  ] GP [12] EP [  ] SP [ 5] CP [  ]           │
│ Za co [ healing potion            ]               │
│ GP 222 → 210, SP 17 → 12                          │
│ [ Utratit ]                                       │
│                                                   │
│ Naposledy                                         │
│ −12 gp, 5 sp · U sebe · healing potion   [Vrátit] │
│ 100 gp · U sebe → Truhla doma                     │
└───────────────────────────────────────────────────┘
```

- **U sebe** is the five boxes. It is always there, first, and can't be renamed or removed. Typing into the boxes works as before.
- **Přidat / Utratit** count with the chosen wallet. **Přesunout** asks where to, and has "Všechno" that fills in all it has.
- **Nothing is stored before the main button.** Until then the window shows the new amounts.
- **Other wallets** are changed only in the window. Their name can be changed there.
- **Removing a wallet** asks first and moves what is in it to U sebe, and says so. Money never disappears by removing a wallet.
- **"Zakázat editaci"**: no ±, and the wallets in the box are only to read. While arranging boxes nothing can be clicked.

## Paying

Counted in copper: 1 sp = 10, 1 ep = 50, 1 gp = 100, 1 pp = 1000.

1. Each coin asked for is paid with the same coins, as far as they go.
2. The rest is paid with what is in the wallet, from the biggest coin that isn't worth more than what is left to pay.
3. If something is still left, the smallest bigger coin is broken. The change comes back in gp, sp and cp, never in ep or pp.

So 3 sp from 1 gp gives 7 sp back, and 3 sp from 30 cp takes the 30 cp. If the wallet doesn't have enough, the window
says how much is missing and nothing can be stored. Another wallet is never used by itself.

Moving is exact: 5 gp need 5 gp coins there. The window says which coin is missing.

## Reading the five boxes

- Empty, a line break, `-` and `–` are 0. `222`, `1 000` and `10 GP` (the unit of that very box) are numbers.
- A new number takes the place of the old one in its text: `10 GP` → `22 GP`. Boxes whose number doesn't change aren't written.
- Anything else (`asi 20`, `5+3`, `-5`, `10 SP` in the GP box) can't be read. The window names that box, leaves it out of the totals and of
  paying, and adding that coin is refused until the player corrects it.

## Data

A new hidden field `_wallets`, sent and stored like `_counters`:

```json
{ "list": [{ "id": "a1", "name": "Truhla doma", "coins": { "gp": 300, "sp": 5 } }],
  "log":  [{ "id": "b2", "at": "2026-12-18T20:00:00.000Z", "kind": "spend", "note": "healing potion",
             "asked": { "gp": 12, "sp": 5 }, "parts": [{ "wallet": "main", "delta": { "gp": -12, "sp": -5 } }] }] }
```

- `main` is U sebe, kept only in the five fields. `log` has the last 10 changes, the newest first.
- Coins and the log are stored together or not at all, by `state.change` of the rest buttons. After a conflict with another device the
  change is counted again on the new amounts, so loot added there and a payment here both count.
- The id of a change is made when its form starts. A change whose id is in the log already isn't counted again (a lost answer, a double click).
- If the new amounts no longer allow it (somebody spent the money meanwhile), nothing is stored and the window says so.
- **Undo** does the opposite of `parts` on today's amounts, not a return to the old numbers, so what was typed meanwhile stays. It
  is refused when the coins aren't there any more or the wallet is gone. The undone line leaves the list.
- Unknown keys stay. A text that can't be read is never overwritten: the window says so and only the five boxes work.

## Approaches

1. **Five boxes + `_wallets` (chosen).** The old sheet and everything that reads the boxes keep working; nobody's data moves.
2. Everything in `_wallets`, the boxes only showing it. One place, but the old sheet writes the boxes, so the two would drift apart.
3. Only a total and no counting. Cheapest, but the player still makes change by hand.

## What would make it a failure

- Coins lost or doubled by a double click, a lost answer, two devices or removing a wallet.
- Text of a box the player wrote being replaced by 0.
- The Coins box looking different for somebody with no other wallet, apart from ±.
- Anything written into `equipment`, `_inventory` or `_dm`.
