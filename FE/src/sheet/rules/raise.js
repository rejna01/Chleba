// Raising amounts the players wrote in their own ways. null = the text says something else, so
// the player has to decide.

const PAIR = /^(\d+)\s*\/\s*(\d+)$/;
const DICE = /^(\d+)\s*d\s*(\d+)$/i;
const str = (v) => String(v ?? "").trim();

// "4" or "4/4" (left/total). 0 stays: many players count the used ones, and none are used.
export function raise(text, from, to) {
  const t = str(text);
  if (t === String(from)) return String(to);
  const pair = PAIR.exec(t);
  if (!pair || Number(pair[2]) !== from) return null;
  const first = Number(pair[1]);
  return `${first === 0 ? 0 : Math.max(0, first + to - from)}/${to}`;
}

// Hit Dice for one more level: "9/9", "9d8", "9"; undefined = nothing to change ("1d8" is only
// the die). `level` is the character's before; `sameClass`: they have one class only.
export function raiseHitDice(text, level, die, sameClass) {
  const t = str(text);
  if (!t) return undefined;
  const dice = DICE.exec(t);
  if (!dice) return raise(t, level, level + 1);
  const [count, faces] = [Number(dice[1]), Number(dice[2])];
  if (count === 1 && level > 1) return undefined;
  if (count !== level) return null;
  return !sameClass && die && die !== faces ? `${t}+1d${die}` : `${count + 1}d${faces}`;
}
