// Coins as numbers: reading and writing the boxes of the sheet, what coins are worth, and paying.

export const COINS = ["pp", "gp", "ep", "sp", "cp"]; // the biggest first
export const WORTH = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };
export const MOST = 999999;
const CHANGE = ["gp", "sp", "cp"]; // what comes back when a bigger coin is broken

const NUMBER = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+/;

// "222", "10 GP" in the box of gp, "1 000"; an empty one or "-" is 0. null: can't be read.
export function readBox(text, coin) {
  const t = String(text ?? "").trim();
  if (/^[-–—]?$/.test(t)) return 0;
  const found = new RegExp(`^(${NUMBER.source})\\s*(?:${coin})?$`, "i").exec(t);
  const n = found ? Number(found[1].replace(/\D/g, "")) : null;
  return n === null || n > MOST ? null : n;
}

// the number in the form the box had before
export const writeBox = (text, n) => {
  const before = String(text ?? "").trim();
  return NUMBER.test(before) ? before.replace(NUMBER, String(n)) : String(n);
};

export const worth = (coins) => COINS.reduce((sum, c) => sum + (coins[c] ?? 0) * WORTH[c], 0);

// What changes in a wallet: { coins: { coin: ±n } }, or { missing } in cp. First with the coins asked for, then
// with the others from the biggest; what is still left breaks the smallest bigger coin.
export function pay(have, price) {
  const missing = worth(price) - worth(have);
  if (missing > 0) return { missing };
  const held = Object.fromEntries(COINS.map((c) => [c, have[c] ?? 0]));
  const changed = Object.fromEntries(COINS.map((c) => [c, 0]));
  const give = (c, n) => {
    held[c] -= n;
    changed[c] -= n;
    return n * WORTH[c];
  };
  let left = worth(price);
  for (const c of COINS) left -= give(c, Math.min(held[c], price[c] ?? 0));
  for (const c of COINS) left -= give(c, Math.min(held[c], Math.floor(left / WORTH[c])));
  if (left) {
    let back = give(COINS.findLast((c) => held[c]), 1) - left;
    for (const c of CHANGE) {
      changed[c] += Math.floor(back / WORTH[c]);
      back %= WORTH[c];
    }
  }
  return { coins: Object.fromEntries(COINS.filter((c) => changed[c]).map((c) => [c, changed[c]])) };
}

// What EP is for a character: "normal" is half a gold; "own" is a currency with its own name and "off" isn't
// used, neither has a price in other coins.
export const NORMAL_EP = { kind: "normal", name: "ep" };
export const coinName = (coin, ep) => (coin === "ep" && ep.kind === "own" ? ep.name : coin.toUpperCase());

export const coinsText = (coins, ep = NORMAL_EP) => COINS.filter((c) => coins[c]).map((c) => `${coins[c]} ${c === "ep" ? ep.name : c}`).join(", ") || "0 gp";
export const goldText = (cp) => `${cp / WORTH.gp} gp`;
export const totalText = (coins, ep) =>
  ep.kind === "normal" ? goldText(worth(coins)) : [goldText(worth({ ...coins, ep: 0 })), ...(coins.ep ? [`${coins.ep} ${ep.name}`] : [])].join(" + ");
