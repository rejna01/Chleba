# Coins and Wallets — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player adds, spends and moves coins between any number of named wallets, with change made for them and the last change undoable.

**Architecture:** "U sebe" stays in the five fields `cp sp ep gp pp`; other wallets and the last changes are in one hidden field `_wallets`. Pure functions build a
change `(values) => { field: text }`, which the sheet sends through `state.change` (all fields or none, counted again after a conflict).

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 + better-sqlite3 (`BE_dnd/`, CommonJS), `node --test`. No new dependency, no download.

**Spec:** `docs/superpowers/specs/2026-12-18-coins-wallets-design.md`

## Global Constraints

- `equipment`, `_inventory`, `_dm` are never read or written.
- Nothing is stored without the main button, "Vrátit", or a confirmed removal. A box whose number doesn't change isn't written.
- Titles and game terms English, buttons and messages Czech. "Zakázat editaci" leaves only reading.
- Default layouts and arranged views don't change. The old sheet and the friend's `dnd-web` don't change.
- `BE_dnd/data/database.db` is never committed.
- Work in WSL `~/DnD`, branch `coins` from `last`; `npm test` (668 pass today), and `npx eslint src/sheet src/dnd/live src/dnd/DND_Denik.jsx` in `FE/`.

## Review Focus

1. A double click, or a repeated request after a lost answer: the coins change once. (Task 2)
2. Boxes with `-`, `"\n"`, `10 GP`, `1 000`, `asi 20`, `5+3`: the right number, or left alone; never 0 in place of a text. (Task 1)
3. Another device spends the money, or removes the wallet, while the window is open: nothing is stored and the window says why. (Task 2)
4. Undo after the boxes were typed over, after the change was spent, and after the wallet was removed: what was typed stays, or a refusal. (Task 2)
5. Long wallet names and many wallets, at 375 px and in the 2014 layout where the Coins box is two rows high: nothing overlaps. (Task 3)

## Files

| File | Job |
|---|---|
| `FE/src/sheet/coins/money.js` (new) | reading and writing a box, worth, paying, texts |
| `FE/src/sheet/coins/wallets.js` (new) | reading `_wallets`, all changes of wallets, undo |
| `FE/src/sheet/coins/CoinsPanel.jsx`, `Coins.module.css` (new) | the window |
| `FE/src/sheet/sections/basic.jsx` | ± and the lines of wallets in `CoinsSection` |
| `FE/src/sheet/Sheet.jsx` | opening the window, `p.coins` |
| `FE/src/sheet/looks/base.css` | the lines of wallets |
| `BE_dnd/sheet/catalogue.js`, `BE_dnd/routes/fields.js` | `_wallets` in `SHEET_DATA` and `COMPARED` |

---

### Task 1: Money

**Files:** Create `FE/src/sheet/coins/money.js`; Test `FE/src/sheet/coins/money.test.js`

**Interfaces — Produces:**
- `COINS = ["pp", "gp", "ep", "sp", "cp"]`, `WORTH = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 }`, `MOST = 999999`
- `readBox(text, coin) -> number | null` (null: can't be read)
- `writeBox(text, n) -> string` (`text` as stored before)
- `worth(coins) -> number` in cp; missing and null coins are 0
- `pay(have, price) -> { coins } | { missing }`: `coins` is the delta `{ coin: ±n }` without zeros, `missing` in cp
- `coinsText(coins) -> string`: `"12 gp, 5 sp"`, in the order of `COINS`; `"0 gp"` for none. `goldText(cp) -> string`: `"241.2 gp"`

- [ ] **Step 1: Write the failing test**

```js
test("a box", () => {
  const read = (...texts) => texts.map((t) => readBox(t, "gp"));
  assert.deepEqual(read(undefined, "", "\n", "-", "–", "0"), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(read("222", " 15 ", "10 GP", "10gp", "1 000", "1\u00a0000"), [222, 15, 10, 10, 1000, 1000]);
  assert.deepEqual(read("asi 20", "5+3", "-5", "10 SP", "1.5", "1 5", "1000000"), [null, null, null, null, null, null, null]);
});

test("a new number keeps the rest of the text", () => {
  assert.deepEqual([["10 GP", 22], ["-", 3], ["", 3], ["\n", 3], ["1 000", 7]].map((a) => writeBox(...a)), ["22 GP", "3", "3", "3", "7"]);
});

test("paying", () => {
  const p = (have, price) => pay(have, price).coins;
  assert.deepEqual(p({ gp: 222, sp: 17 }, { gp: 12, sp: 5 }), { gp: -12, sp: -5 });
  assert.deepEqual(p({ gp: 1 }, { sp: 3 }), { gp: -1, sp: 7 });
  assert.deepEqual(p({ gp: 1, cp: 30 }, { sp: 3 }), { cp: -30 });
  assert.deepEqual(p({ pp: 1 }, { cp: 1 }), { pp: -1, gp: 9, sp: 9, cp: 9 });
  assert.deepEqual(p({ pp: 3 }, { gp: 25 }), { pp: -3, gp: 5 });
  assert.deepEqual(p({ ep: 3 }, { gp: 1, sp: 2 }), { ep: -3, sp: 3 });
  assert.deepEqual(pay({ gp: 2, sp: 1 }, { gp: 3 }), { missing: 90 });
  assert.deepEqual(pay({ gp: 2, sp: null }, { gp: 2 }), { coins: { gp: -2 } });
});

test("paying never makes or loses money", () => {
  // every wallet of 0-3 of each coin, every price up to 3 gp 9 sp 9 cp by steps of 7 cp
  // worth(delta) === -worth(price), no coin under 0, missing only when worth(have) < worth(price)
});

test("texts", () => {
  assert.deepEqual([coinsText({ sp: 5, gp: 12, cp: 0 }), coinsText({}), goldText(24120), goldText(5), goldText(30000)], ["12 gp, 5 sp", "0 gp", "241.2 gp", "0.05 gp", "300 gp"]);
});
```

The third test is written out in full as its comment says: nested loops and three assertions.

- [ ] **Step 2: Run** `node --test FE/src/sheet/coins` — Expected: FAIL, module not found
- [ ] **Step 3: Implement `money.js`.** `pay`: (1) `min(have, price)` of each coin; (2) the rest in cp from the biggest to the smallest coin, `floor(left / WORTH)` at most;
  (3) if something is left, one of the smallest coin still held, the difference back in gp, sp, cp.
- [ ] **Step 4: Run** `node --test FE/src/sheet/coins` — Expected: PASS
- [ ] **Step 5: Commit** "Coins: read the boxes and pay with change"

### Task 2: Wallets

**Files:** Create `FE/src/sheet/coins/wallets.js`; Modify `BE_dnd/sheet/catalogue.js`, `BE_dnd/routes/fields.js`; Test `FE/src/sheet/coins/wallets.test.js`, `BE_dnd/test/fields.test.js`

**Interfaces**
- Consumes: Task 1; `newId()` from `rules/newId.js`
- Produces (every change is `(values) => { field: text }`, `{}` for nothing to store):
  - `MAIN = "main"`
  - `readWallets(values) -> { wallets: [{ id, name, coins }], log, broken }`: U sebe first; `coins` has all five, null for a box that can't be read; `broken` when `_wallets` isn't readable (then only U sebe)
  - `plan(values, { kind, from, to, coins }) -> { parts } | { problem }`: `kind` `"add" | "spend" | "move"`; add and spend use `from`
  - `book({ id, at, note, ...what })`, `undo(id)`, `addWallet({ id, name })`, `renameWallet(id, name)`, `removeWallet(id, { id, at })`
  - `booked(values, id) -> boolean`: is this change in the log
  - `undoProblem(values, id) -> string`: `""` when it can be undone

Texts of `problem`: `Chybí 0.9 gp.` · `V peněžence U sebe není 5 gp.` · `Políčko SP neumím přečíst, nejdřív ho oprav.` · `Peněženka už neexistuje.` · `Nejvíc je 999999.` ·
`Napiš, kolik.` Of `undoProblem`: the same, with `Tyhle mince už tam nejsou.` for missing coins.

- [ ] **Step 1: Write the failing tests**, with `run(values, ...changes)` applying each to the result of the one before:

```js
const START = { gp: "222", sp: "17", ep: "-", _wallets: '{"list":[{"id":"a","name":"Truhla","coins":{"gp":300},"x":1}],"y":2}' };
const spend = (coins, more) => book({ id: "1", at: "T", kind: "spend", from: "main", coins, note: "potion", ...more });

test("spending writes only the changed boxes and the log", () => {
  const next = spend({ gp: 12 })(START);
  assert.deepEqual(Object.keys(next).sort(), ["_wallets", "gp"]);
  assert.equal(next.gp, "210");
  const stored = JSON.parse(next._wallets);
  assert.deepEqual([stored.y, stored.list[0].x, stored.log[0].parts], [2, 1, [{ wallet: "main", delta: { gp: -12 } }]]);
});
test("the same change counts once", () => { /* run(START, spend({ gp: 12 }), spend({ gp: 12 })).gp === "210"; booked(…, "1") */ });
test("another wallet", () => { /* spend from "a": the five boxes aren't in the result; list[0].coins is { gp: 288 } */ });
test("moving", () => { /* move 100 gp main → a: gp "122", a 400; 500 gp: problem "V peněžence U sebe není 500 gp."; main → main: problem */ });
test("the worth of everything is the same after a move and after a removal", () => { /* sum of worth over readWallets before and after */ });
test("what changed meanwhile", () => {
  assert.deepEqual(spend({ gp: 12 })({ ...START, gp: "5", sp: "" }), {}); // somebody spent it
  assert.deepEqual(spend({ gp: 12 }, { from: "gone" })(START), {});
});
test("a box that can't be read", () => {
  const odd = { ...START, sp: "asi 20" };
  assert.equal(plan(odd, { kind: "add", from: "main", coins: { sp: 1 } }).problem, "Políčko SP neumím přečíst, nejdřív ho oprav.");
  assert.ok(!("sp" in spend({ gp: 12 })(odd))); // the others still work
  assert.equal(plan({ gp: "1", sp: "asi 20" }, { kind: "spend", from: "main", coins: { cp: 5 } }).problem, "Políčko SP neumím přečíst, nejdřív ho oprav."); // the change would go there
});
test("undo", () => {
  // after spending 12 gp: typed "300" → 312; the line is gone from the log
  // 3 sp from { gp: "1" } and then sp "2": undoProblem "Tyhle mince už tam nejsou.", undo is {}
  // a move whose wallet is removed: undoProblem "Peněženka už neexistuje."
});
test("wallets", () => {
  // addWallet twice with one id: one wallet; names are trimmed, 40 characters at most, empty: {}
  // removeWallet("a"): gp "522", no wallet, a log line of the kind "move"; with gp "asi 20": {}
  // removeWallet of an empty one writes only _wallets
});
test("the log keeps ten", () => { /* 12 changes: 10 lines, the newest first */ });
test("a stored text that can't be read is never overwritten", () => {
  const odd = { ...START, _wallets: "[oops" };
  assert.equal(readWallets(odd).broken, true);
  for (const change of [spend({ gp: 1 }), addWallet({ id: "b", name: "B" }), undo("1")]) assert.deepEqual(change(odd), {});
});
```

Each comment is the assertion to write, with those values. In `fields.test.js` add `"_wallets"` to the list of "uses and counters changed on another device aren't overwritten".

- [ ] **Step 2: Run** `node --test FE/src/sheet/coins BE_dnd/test/fields.test.js` — Expected: FAIL (no module; 400 for `_wallets`)
- [ ] **Step 3: Implement.** Every change starts from `values` it is given, never from the ones shown, so a repeat after a conflict counts on the new amounts.
  `_wallets` goes into `SHEET_DATA` and `COMPARED`.
- [ ] **Step 4: Run** the same — Expected: PASS
- [ ] **Step 5: Commit** "Wallets: add, spend, move, undo"

### Task 3: The box and the window

**Files:** Create `FE/src/sheet/coins/CoinsPanel.jsx`, `Coins.module.css`; Modify `FE/src/sheet/sections/basic.jsx`, `Sheet.jsx`, `looks/base.css`

**Interfaces**
- Consumes: Tasks 1, 2; `state.change` (`onState`, resolves to `{ ok, stored, from }`), `stateError`, `ui/Panel.jsx`
- Produces: `p.coins = { wallets, onOpen? }`: `onOpen(walletId)` is missing without editing and while arranging; `<CoinsPanel values start error onState onClose />`

- [ ] **Step 1: `CoinsSection`.** ± (`sheet-mini`, `aria-label="Přidat nebo utratit mince"`) with `onOpen`. Under the boxes one line for each other wallet, name and `coinsText`:
  a button with `onOpen`, else text. Without other wallets the markup of the five boxes stays as it is.
- [ ] **Step 2: `CoinsPanel`** as drawn in the spec:
  - Wallets as buttons with `aria-pressed`; "+ Peněženka" opens a name field; "Přejmenovat" and "Odebrat" for all but U sebe. Odebrat asks
    `Opravdu odebrat? 300 gp se přesune do U sebe.`, or only `Opravdu odebrat?` for an empty one.
  - Přidat, Utratit, Přesunout (only with more wallets; with a select "Kam" and "Všechno"). Five inputs `inputMode="numeric"`, whole numbers only; a note of 80 characters at most. Enter sends the form.
  - The new amounts come from `plan`; its `problem` stands beside the main button, which is disabled. `Napiš, kolik.` isn't shown as an error before something is typed.
  - The main button calls `onState(book(...))` with an id made when the form was started. While it waits, the window is `inert`. Then, with `booked(after, id)`, the form is
    emptied and gets a new id; when it isn't there, `Mezitím se něco změnilo. Zkontroluj to a potvrď znovu.` A failed save keeps the form and its id.
  - "Naposledy": the log, "Vrátit" only on the newest one, disabled with `undoProblem` as its text.
  - `broken`: `Uložené peněženky neumím přečíst, nic v nich neměním.` and no forms.
- [ ] **Step 3: `Sheet.jsx`.** `coinsOpen` holds the id of a wallet or null; `stateWindow` includes it, so messages show in the window.
- [ ] **Step 4: Run** `npm test`, the lint and `npx vite build --outDir /tmp/fe-build --emptyOutDir` — Expected: all pass
- [ ] **Step 5: Commit** "Coins: the button and the window of wallets"

### Task 4: Check it whole

With a copy of the test database, never the live one.

- [ ] **Step 1: Browser**, as Z33v14n (222 gp, 15 ep, 17 sp):
  - spend 12 gp 5 sp → 210 and 12; add wallets "Truhla doma" and "Obchod"; move 100 gp; spend from Obchod without money; undo; remove Truhla doma with money in it
  - double click on the main button; the connection lost after sending (server stopped, started, sent again): counted once
  - two tabs: both add 10 gp to the same wallet → +20; one removes the wallet the other is paying from → the message
  - typing into a box and at once ±: the typed number counts
- [ ] **Step 2: Odd boxes**: KarstaVeyran (`10 GP`), Energo (`-`), ramu (`"\n"`), and `asi 20` typed into one
- [ ] **Step 3: Looks**: all three layouts, 375 px, a name of 40 characters, 8 wallets; layout mode; "Zakázat editaci"; keyboard only; the old sheet shows U sebe
- [ ] **Step 4: Compare the databases** — Expected: only `cp sp ep gp pp` and `_wallets` of the characters used; `equipment`, `_inventory`, `_dm` the same everywhere
- [ ] **Step 5:** `npm test`, lint, build; then one independent review of the whole branch, fixes RED→GREEN, and the report. Merging, pushing and deploying only with the user's yes.
