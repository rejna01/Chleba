// Wallets: "U sebe" is the five boxes of the sheet, the others and the last changes are in the hidden field
// `_wallets`: { list: [{ id, name, coins }], log: [{ id, at, kind, note?, asked, parts: [{ wallet, delta }] }] }.
// Every change is (values) => { field: text } for `state.change`, {} when there is nothing to store or it
// can't be done any more. It counts on the values it gets, so after a conflict it runs again on the new ones.

import { COINS, MOST, coinsText, goldText, pay, readBox, worth, writeBox } from "./money.js";

export const MAIN = "main";
export const MAIN_NAME = "U sebe";
export const NAME_LENGTH = 40;
const FIELD = "_wallets";
const LOG = 10;
const GONE = "Peněženka už neexistuje.";

const object = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
// null: something this code didn't write
const amount = (n) => (n === undefined ? 0 : Number.isInteger(n) && n >= 0 && n <= MOST ? n : null);
const isWallet = (w) => object(w) && typeof w.id === "string" && w.id !== MAIN && typeof w.name === "string";
const isPart = (p) => object(p) && typeof p.wallet === "string" && object(p.delta) && Object.entries(p.delta).every(([c, n]) => COINS.includes(c) && Number.isInteger(n));
const isEntry = (e) => object(e) && typeof e.id === "string" && object(e.asked) && Array.isArray(e.parts) && e.parts.every(isPart);

// what is stored, with everything this code doesn't know; null when it can't be read
function stored(values) {
  if (!String(values[FIELD] ?? "").trim()) return { list: [], log: [] };
  try {
    const all = JSON.parse(values[FIELD]);
    const { list = [], log = [], ...rest } = all;
    const fits = object(all) && Array.isArray(list) && Array.isArray(log);
    const ids = fits ? list.filter(isWallet).map((w) => w.id) : [];
    return fits && new Set(ids).size === ids.length ? { ...rest, list, log } : null;
  } catch {
    return null;
  }
}

// { wallets: [{ id, name, coins }], log, broken }; a coin is null when it can't be read
export function readWallets(values) {
  const raw = stored(values);
  const main = { id: MAIN, name: MAIN_NAME, coins: Object.fromEntries(COINS.map((c) => [c, readBox(values[c], c)])) };
  const others = (raw?.list || []).filter(isWallet).map(({ id, name, coins }) => ({ id, name, coins: Object.fromEntries(COINS.map((c) => [c, amount(coins?.[c])])) }));
  return { wallets: [main, ...others], log: (raw?.log || []).filter(isEntry), broken: !raw };
}

export const booked = (values, id) => readWallets(values).log.some((e) => e.id === id);

const negative = (coins) => Object.fromEntries(Object.entries(coins).map(([c, n]) => [c, -n]));

// Why these parts can't be added to the wallets, "" when they can. `short` is said about missing coins.
function problemOf(wallets, parts, short) {
  for (const { wallet, delta } of parts) {
    const w = wallets.find((x) => x.id === wallet);
    if (!w) return GONE;
    for (const [c, n] of Object.entries(delta)) {
      if (w.coins[c] === null) return `Políčko ${c.toUpperCase()} neumím přečíst, nejdřív ho oprav.`;
      if (w.coins[c] + n < 0) return short(w, delta);
      if (w.coins[c] + n > MOST) return `Nejvíc je ${MOST}.`;
    }
  }
  return "";
}

// What a change does: { parts: [{ wallet, delta }] } or { problem }. `kind`: "add" and "spend" in `from`,
// "move" from `from` to `to`.
export function plan(values, { kind, from, to, coins }) {
  const { wallets } = readWallets(values);
  const asked = Object.fromEntries(COINS.filter((c) => coins[c] > 0).map((c) => [c, coins[c]]));
  if (!Object.keys(asked).length) return { problem: "Napiš, kolik." };
  const wallet = wallets.find((w) => w.id === from);
  if (!wallet || (kind === "move" && !wallets.some((w) => w.id === to))) return { problem: GONE };
  let parts = [{ wallet: from, delta: asked }];
  if (kind === "spend") {
    const paid = pay(wallet.coins, asked);
    if (paid.missing) return { problem: `Chybí ${goldText(paid.missing)}.` };
    parts = [{ wallet: from, delta: paid.coins }];
  }
  if (kind === "move") {
    if (from === to) return { problem: "Vyber jinou peněženku." };
    parts = [{ wallet: from, delta: negative(asked) }, { wallet: to, delta: asked }];
  }
  const lacking = (w) => `V peněžence ${w.name} není ${coinsText(Object.fromEntries(Object.entries(asked).filter(([c, n]) => w.coins[c] < n)))}.`;
  const problem = problemOf(wallets, parts, lacking);
  return problem ? { problem } : { parts };
}

// the fields after `parts`, with the list and the log that `edit` makes of the changed ones
function applied(values, parts, edit) {
  const raw = stored(values);
  const next = {};
  let { list } = raw;
  for (const { wallet, delta } of parts) {
    const now = readWallets(values).wallets.find((w) => w.id === wallet).coins;
    const coins = Object.fromEntries(Object.entries(delta).map(([c, n]) => [c, now[c] + n]));
    if (wallet === MAIN) for (const [c, n] of Object.entries(coins)) next[c] = writeBox(values[c], n);
    else list = list.map((w) => (w?.id === wallet ? { ...w, coins: { ...(object(w.coins) && w.coins), ...coins } } : w));
  }
  return { ...next, [FIELD]: JSON.stringify(edit({ ...raw, list })) };
}

const logged = (entry) => (raw) => ({ ...raw, log: [entry, ...raw.log].slice(0, LOG) });
const askedOf = (coins) => Object.fromEntries(COINS.filter((c) => coins[c] > 0).map((c) => [c, coins[c]]));

// `id` is the same for all tries of one change, so it counts once
export const book = ({ id, at, note = "", ...what }) => (values) => {
  if (readWallets(values).broken || booked(values, id)) return {};
  const { parts } = plan(values, what);
  if (!parts) return {};
  return applied(values, parts, logged({ id, at, kind: what.kind, ...(note.trim() && { note: note.trim() }), asked: askedOf(what.coins), parts }));
};

const reversed = (entry) => entry.parts.map(({ wallet, delta }) => ({ wallet, delta: negative(delta) }));

export function undoProblem(values, id) {
  const { wallets, log } = readWallets(values);
  const entry = log.find((e) => e.id === id);
  return entry ? problemOf(wallets, reversed(entry), () => "Tyhle mince už tam nejsou.") : "Tahle změna už je vrácená.";
}

// the opposite of what was done, so what was typed meanwhile stays
export const undo = (id) => (values) => {
  if (readWallets(values).broken || undoProblem(values, id)) return {};
  const entry = readWallets(values).log.find((e) => e.id === id);
  return applied(values, reversed(entry), (raw) => ({ ...raw, log: raw.log.filter((e) => e?.id !== id) }));
};

const cleanName = (name) => name.trim().slice(0, NAME_LENGTH).trim();

// changes only `_wallets`; the same one back means no change
const editing = (edit) => (values) => {
  if (readWallets(values).broken) return {};
  const raw = stored(values);
  const list = edit(raw.list);
  return list === raw.list ? {} : { [FIELD]: JSON.stringify({ ...raw, list }) };
};

export const addWallet = ({ id, name }) =>
  editing((list) => (!cleanName(name) || list.some((w) => w?.id === id) ? list : [...list, { id, name: cleanName(name), coins: {} }]));

export const renameWallet = (id, name) =>
  editing((list) => {
    const next = cleanName(name);
    return next && list.some((w) => isWallet(w) && w.id === id && w.name !== next) ? list.map((w) => (w?.id === id ? { ...w, name: next } : w)) : list;
  });

const removal = (values, wallet) => plan(values, { kind: "move", from: wallet.id, to: MAIN, coins: wallet.coins });

// Why a wallet can't be removed, "" when it can: what is in it goes to "U sebe".
export function removeProblem(values, id) {
  const wallet = readWallets(values).wallets.find((w) => w.id === id && id !== MAIN);
  if (!wallet) return GONE;
  if (COINS.some((c) => wallet.coins[c] === null)) return `V peněžence ${wallet.name} je něco, co neumím přečíst.`;
  return worth(wallet.coins) ? (removal(values, wallet).problem ?? "") : "";
}

export const removeWallet = (id, { id: entry, at }) => (values) => {
  const { wallets, broken } = readWallets(values);
  const wallet = wallets.find((w) => w.id === id);
  if (broken || removeProblem(values, id)) return {};
  const without = (raw) => ({ ...raw, list: raw.list.filter((w) => w?.id !== id) });
  if (!worth(wallet.coins)) return editing((list) => without({ list }).list)(values);
  const { parts } = removal(values, wallet);
  // the list of changes can't look the name up any more
  const named = parts.map((p) => (p.wallet === id ? { ...p, name: wallet.name } : p));
  return applied(values, parts, (raw) => logged({ id: entry, at, kind: "move", asked: askedOf(wallet.coins), parts: named })(without(raw)));
};
