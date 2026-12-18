import assert from "node:assert/strict";
import { test } from "node:test";
import { worth } from "./money.js";
import { addWallet, book, booked, plan, readWallets, removeProblem, removeWallet, renameWallet, undo, undoProblem } from "./wallets.js";

const START = { gp: "222", sp: "17", ep: "-", _wallets: '{"list":[{"id":"a","name":"Truhla","coins":{"gp":300},"x":1}],"y":2}' };
const spend = (coins, more) => book({ id: "1", at: "T", kind: "spend", from: "main", coins, note: "potion", ...more });
const move = (coins, more) => book({ id: "2", at: "T", kind: "move", from: "main", to: "a", coins, ...more });
const run = (values, ...changes) => changes.reduce((v, change) => ({ ...v, ...change(v) }), values);
const stored = (values) => JSON.parse(values._wallets);
const all = (values) => readWallets(values).wallets.reduce((sum, w) => sum + worth(w.coins), 0);

test("reading", () => {
  const { wallets, log, broken } = readWallets(START);
  assert.deepEqual(wallets.map((w) => [w.id, w.name, w.coins.gp, w.coins.ep]), [["main", "U sebe", 222, 0], ["a", "Truhla", 300, 0]]);
  assert.deepEqual([log, broken], [[], false]);
  assert.deepEqual(readWallets({}).wallets.length, 1);
  // what isn't a wallet or an amount
  const odd = readWallets({ _wallets: '{"list":[null,{"id":"main","name":"x"},{"id":"b"},{"id":"c","name":"C","coins":{"gp":-5,"sp":"2"}}],"log":[null,{"id":"z"}]}' });
  assert.deepEqual([odd.wallets.map((w) => w.id), odd.wallets[1].coins.gp, odd.wallets[1].coins.sp, odd.log], [["main", "c"], null, null, []]); // not 0: something is there
});

test("spending writes only the changed boxes and the log", () => {
  const next = spend({ gp: 12 })(START);
  assert.deepEqual(Object.keys(next).sort(), ["_wallets", "gp"]);
  assert.equal(next.gp, "210");
  const { y, list, log } = stored(next);
  assert.deepEqual([y, list[0].x], [2, 1]);
  assert.deepEqual(log, [{ id: "1", at: "T", kind: "spend", note: "potion", asked: { gp: 12 }, parts: [{ wallet: "main", delta: { gp: -12 } }] }]);
});

test("the same change counts once", () => {
  const twice = run(START, spend({ gp: 12 }), spend({ gp: 12 }));
  assert.deepEqual([twice.gp, booked(twice, "1"), booked(START, "1")], ["210", true, false]);
});

test("another wallet", () => {
  const next = spend({ gp: 12 }, { from: "a" })(START);
  assert.deepEqual(Object.keys(next), ["_wallets"]);
  assert.deepEqual(stored(next).list[0], { id: "a", name: "Truhla", coins: { gp: 288 }, x: 1 });
  assert.equal(stored(run(START, book({ id: "3", at: "T", kind: "add", from: "a", coins: { sp: 4 } }))).list[0].coins.sp, 4);
});

test("moving", () => {
  const next = run(START, move({ gp: 100 }));
  assert.deepEqual([next.gp, stored(next).list[0].coins.gp, all(next)], ["122", 400, all(START)]);
  assert.equal(plan(START, { kind: "move", from: "main", to: "a", coins: { gp: 500 } }).problem, "V peněžence U sebe není 500 gp.");
  assert.ok(plan(START, { kind: "move", from: "main", to: "main", coins: { gp: 1 } }).problem);
  assert.equal(plan(START, { kind: "move", from: "main", to: "gone", coins: { gp: 1 } }).problem, "Peněženka už neexistuje.");
});

test("what can't be done", () => {
  const of = (kind, coins, values = START) => plan(values, { kind, from: "main", coins }).problem;
  assert.equal(of("spend", { gp: 226 }), "Chybí 2.3 gp.");
  for (const coins of [{}, { gp: 0 }]) assert.equal(of("add", coins), "Napiš, kolik.");
  assert.equal(of("add", { gp: 999999 }), "Nejvíc je 999999.");
});

test("what changed meanwhile", () => {
  assert.deepEqual(spend({ gp: 12 })({ ...START, gp: "5", sp: "" }), {}); // somebody spent it
  assert.deepEqual(spend({ gp: 12 }, { from: "gone" })(START), {});
});

test("a box that can't be read", () => {
  const odd = { ...START, sp: "asi 20" };
  const problem = "Políčko SP neumím přečíst, nejdřív ho oprav.";
  assert.equal(plan(odd, { kind: "add", from: "main", coins: { sp: 1 } }).problem, problem);
  assert.ok(!("sp" in spend({ gp: 12 })(odd))); // the others still work
  assert.equal(plan({ gp: "1", sp: "asi 20" }, { kind: "spend", from: "main", coins: { cp: 5 } }).problem, problem); // the change would go there
  assert.equal(plan(odd, { kind: "move", from: "a", to: "main", coins: { gp: 1 } }).problem, undefined);
});

test("undo", () => {
  const typed = { ...run(START, spend({ gp: 12 })), gp: "300" };
  const back = run(typed, undo("1"));
  assert.deepEqual([back.gp, stored(back).log], ["312", []]);
  assert.equal(all(run(START, spend({ ep: 1 }), undo("1"))), all(START));
  const broke = run({ gp: "1" }, spend({ sp: 3 }));
  assert.deepEqual([broke.gp, broke.sp], ["0", "7"]);
  const spent = { ...broke, sp: "2" };
  assert.deepEqual([undoProblem(spent, "1"), undo("1")(spent), undoProblem(broke, "1")], ["Tyhle mince už tam nejsou.", {}, ""]);
  const gone = run(START, move({ gp: 100 }), removeWallet("a", { id: "9", at: "T" }));
  assert.equal(undoProblem(gone, "2"), "Peněženka už neexistuje.");
  assert.deepEqual(undo("nothing")(START), {});
});

test("wallets", () => {
  const b = addWallet({ id: "b", name: `  ${"Obchod".repeat(10)} ` });
  const two = run(START, b, b);
  assert.deepEqual(stored(two).list.map((w) => w.name), ["Truhla", "Obchod".repeat(10).slice(0, 40)]);
  for (const name of ["", "  "]) assert.deepEqual([addWallet({ id: "c", name })(START), renameWallet("a", name)(START)], [{}, {}]);
  assert.deepEqual(stored(renameWallet("a", "Doma")(START)).list[0], { id: "a", name: "Doma", coins: { gp: 300 }, x: 1 });
  assert.deepEqual([renameWallet("a", "Truhla")(START), renameWallet("main", "x")(START)], [{}, {}]);
});

test("removing a wallet keeps its money", () => {
  const remove = removeWallet("a", { id: "9", at: "T" });
  const next = run(START, remove);
  assert.deepEqual([next.gp, stored(next).list, stored(next).log[0].kind, all(next)], ["522", [], "move", all(START)]);
  assert.equal(stored(next).log[0].parts[0].name, "Truhla"); // its name stays in the list of changes
  assert.deepEqual(run(next, remove), next);
  assert.deepEqual(remove({ ...START, gp: "asi 20" }), {});
  assert.deepEqual(Object.keys(remove({ gp: "asi 20", _wallets: '{"list":[{"id":"a","name":"T"}]}' })), ["_wallets"]); // an empty one
  assert.deepEqual(removeWallet("main", { id: "9", at: "T" })(START), {});
});

test("the log keeps ten", () => {
  const adds = Array.from({ length: 12 }, (_, i) => book({ id: `n${i}`, at: "T", kind: "add", from: "main", coins: { gp: 1 } }));
  const { log } = readWallets(run(START, ...adds));
  assert.deepEqual([log.length, log[0].id, log[9].id], [10, "n11", "n2"]);
});

test("a stored text that can't be read is never overwritten", () => {
  for (const _wallets of ["[oops", "[]", "5", '{"list":5}', '{"log":{}}']) {
    const odd = { ...START, _wallets };
    assert.deepEqual([readWallets(odd).broken, readWallets(odd).wallets.length], [true, 1], _wallets);
    for (const change of [spend({ gp: 1 }), addWallet({ id: "b", name: "B" }), renameWallet("a", "B"), undo("1")]) assert.deepEqual(change(odd), {});
  }
});

test("a wallet that can't be removed says why", () => {
  assert.equal(removeProblem(START, "a"), "");
  assert.equal(removeProblem({ ...START, gp: "asi 20" }, "a"), "Políčko GP neumím přečíst, nejdřív ho oprav.");
  assert.equal(removeProblem({ ...START, gp: "999998" }, "a"), "Nejvíc je 999999.");
  assert.equal(removeProblem(START, "gone"), "Peněženka už neexistuje.");
});

test("amounts that can't be read aren't thrown away", () => {
  for (const coins of ['{"gp":"300"}', '{"gp":2.5}', '{"gp":-1}', '{"gp":1,"sp":"5"}', '{"gp":1000000}']) {
    const odd = { gp: "1", _wallets: `{"list":[{"id":"a","name":"Truhla","coins":${coins}}]}` };
    assert.equal(removeProblem(odd, "a"), "V peněžence Truhla je něco, co neumím přečíst.", coins);
    assert.deepEqual(removeWallet("a", { id: "9", at: "T" })(odd), {}, coins);
  }
});

test("two wallets of one id can't be told apart, so nothing is changed", () => {
  const odd = { ...START, _wallets: '{"list":[{"id":"a","name":"A","coins":{"gp":5}},{"id":"a","name":"B","coins":{"gp":50}}]}' };
  assert.equal(readWallets(odd).broken, true);
  assert.deepEqual(spend({ gp: 1 }, { from: "a" })(odd), {});
});

test("undo writes only coins", () => {
  const odd = { equipment: "ropes", gp: "5", _wallets: '{"log":[{"id":"1","asked":{},"parts":[{"wallet":"main","delta":{"equipment":1}}]}]}' };
  assert.deepEqual([readWallets(odd).log, undo("1")(odd)], [[], {}]);
});
