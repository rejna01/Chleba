// What a Short or Long Rest changes, as lines the player sees first. Nothing is stored here.

import { leaveForm } from "../forms/forms.js";
import { readForms } from "../forms/stored.js";
import { endConcentration, readConcentration, readConditions, readExhaustion, setExhaustion } from "../state/conditions.js";
import { DEATH_SAVES, readHp } from "../state/hp.js";
import { isChecked, numberIn } from "../values.js";
import { characterLevel } from "./classes.js";
import { diceHp, diceOf, readDice, writeDice } from "./hitDice.js";
import { pactFieldLevel } from "./slots.js";

export const RESTED = { short: "Short Rest", long: "Long Rest" };
const REMINDED = ["Arcane Recovery", "Natural Recovery"];
const HP = "currentHitPoints";
const TEMP = "temporaryHitPoints";
const MOD = "_hpMaxMod";

const str = (v) => String(v ?? "").trim();
const changed = (fields) => Object.keys(fields).length > 0;

// the dice to choose from: which ones, how many are left, what the player has to explain
export function restDice({ values, picks, details, dice }) {
  const level = characterLevel(values);
  const read = readDice(values.hitDice, level, dice);
  const total = read?.total ?? level;
  const con = numberIn(values.constitution, 30);
  return {
    read,
    total,
    left: read ? (read.left ?? null) : total, // an empty field means all of them
    kinds: diceOf(picks, details, total, values),
    con: con === null ? null : Math.floor((con - 10) / 2),
    ask: read && !read.unclear && read.left === null ? str(values.hitDice) : null,
  };
}

function hpLines({ kind, values, gain, clearMod }) {
  const { hp, full, max, top, mod } = readHp(values);
  const clear = clearMod ?? mod < 0;
  const lines = [];
  if (kind === "long" && mod)
    lines.push({
      key: MOD, field: MOD, label: "Max HP modifier", before: str(values[MOD]), after: "", ticked: clear,
      note: mod > 0 ? "Aid a podobné při Long Restu většinou skončí." : "",
    });
  if (full) return lines; // an empty field means full HP
  const line = { key: HP, field: HP, label: "HP", before: str(values[HP]), editable: true };
  const gained = kind === "short" && gain ? `Z Hit Dice +${gain}.` : "";
  if (hp === null || (kind === "long" && max === null)) {
    if (kind === "short" && !gain) return lines;
    return [...lines, { ...line, after: line.before, ticked: false, note: [gained, "Tohle neumím spočítat, napiš to."].filter(Boolean).join(" ") }];
  }
  const target = kind === "long" ? (clear ? max : top) : Math.max(hp, Math.min(hp + gain, top ?? Infinity));
  // a removed bonus takes the HP over the maximum with it
  const next = kind === "long" && hp > target && !(clear && mod > 0) ? hp : target;
  if (next === hp) return lines;
  return [...lines, { ...line, after: String(next), ticked: true, note: gained && top === null ? `${gained} Maximum neumím přečíst, zkontroluj to.` : gained }];
}

function diceLines({ kind, values, half, spent }, { read, total }, meaning) {
  const line = { key: "hitDice", field: "hitDice", label: "Hit Dice", before: str(values.hitDice), editable: true };
  const used = spent.reduce((sum, s) => sum + s.count, 0);
  if (kind === "short" && !used) return [];
  if (read?.unclear) {
    const onlyDie = /^1\s*([dk]\s*\d+)$/i.exec(line.before);
    const after = kind === "long" && onlyDie && total ? `${total}${onlyDie[1]}` : line.before;
    return [{ ...line, after, ticked: false, note: "Tohle neumím spočítat, napiš to." }];
  }
  if (!read && kind === "short" && !total) return [{ ...line, after: "", ticked: false, note: "Neznám tvůj level, zapiš si je ručně." }];
  if (read ? read.left === null : kind === "long") return [];
  const now = read ? read.left : total;
  const left = kind === "short" ? Math.max(0, now - used) : half ? Math.min(total, now + Math.max(1, Math.floor(total / 2))) : total;
  if (left === now) return [];
  return [{ ...line, after: writeDice(values.hitDice, total, meaning ?? "left", left), ticked: true, note: `Zbude ${left} z ${total}.` }];
}

function stateLines({ kind, values, old2014 }, revived) {
  const long = kind === "long";
  const lines = [];
  const saves = DEATH_SAVES.filter((id) => isChecked(values[id]));
  if (saves.length && (long || revived))
    lines.push({ key: "deathSaves", label: "Death Saves", before: String(saves.length), after: "0", ticked: true, fields: Object.fromEntries(saves.map((id) => [id, "0.0"])) });
  const level = readExhaustion(values);
  if (long && level)
    lines.push({
      key: "exhaustion", label: "Exhaustion", before: String(level), after: String(level - 1), ticked: true, fields: setExhaustion(level - 1)(values),
      note: old2014 ? "Jen když máš co jíst a pít." : "",
    });
  const held = readConcentration(values);
  if (held.on) lines.push({ key: "concentration", label: "Concentration", before: held.spell || "kouzlo", after: "konec", ticked: long, fields: endConcentration()(values) });
  const { form } = readForms(values._wildShape);
  if (form)
    lines.push({
      key: "form", label: form.kind === "star" ? "Starry Form" : "Wild Shape", before: form.name, after: "vlastní podoba",
      ticked: long || form.kind === "star", fields: leaveForm()(values),
    });
  return lines.filter((l) => changed(l.fields));
}

function slotLines({ kind, values, picks, details }) {
  const pact = pactFieldLevel(picks, details);
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((level) => {
    const field = `spellLevel${level}Expended`;
    const before = str(values[field]);
    if ((kind === "short" && level !== pact) || !/\d/.test(before) || /^0+$/.test(before)) return [];
    const plain = /^\d+$/.test(before);
    return { key: field, field, label: `Použité sloty level ${level}`, before, after: plain ? "0" : before, ticked: plain, editable: !plain, note: plain ? "" : "Tohle neumím spočítat, napiš to." };
  });
}

function resourceLines({ kind, resources }) {
  return resources.flatMap(({ id, name, max, used, rest, hidden }) => {
    if (hidden || !used || !Number.isFinite(max) || max === null || rest === "none" || (kind === "short" && rest === "long")) return [];
    const next = kind === "short" && rest === "one-short" ? used - 1 : 0;
    return { key: `used:${id}`, label: name, before: `${max - used}/${max}`, after: `${max - next}/${max}`, ticked: true, used: [id, next] };
  });
}

const companionLines = ({ kind, companions }) =>
  kind === "short"
    ? []
    : companions
        .filter((c) => c.hp !== undefined || c.tempHp)
        .map((c) => ({
          key: `companion:${c.id}`, label: c.label || c.name, before: `${c.hp ?? "maximum"}${c.tempHp ? ` +${c.tempHp}` : ""} HP`, after: "maximum",
          ticked: c.hp !== 0, companion: c.id, note: c.hp === 0 ? "Má 0 HP. Zaškrtni, jestli žije." : "",
        }));

// `spent`: [{ die, count, roll }]; `half`: only half of the Hit Dice comes back; `clearMod`: whether
// the Max HP modifier ends, undefined = only a lowering one. `ask` is the text of the Hit Dice the
// player has to explain, `stay` the conditions a rest doesn't end.
export function restPlan({ spent = [], half = false, resources = [], companions = [], ...p }) {
  const { kind, values, picks, details, old2014 } = p;
  const dice = restDice(p);
  const gain =
    kind === "short" ? spent.reduce((sum, s) => sum + diceHp({ ...s, con: dice.con ?? 0, least: old2014 ? 0 : 1 }), 0) : 0;
  const { hp, full, temp } = readHp(values);
  const zero = hp === 0 && !full;
  const hpChange = hpLines({ ...p, gain });
  const lines = [
    ...hpChange,
    ...(kind === "long" && temp !== 0 ? [{ key: TEMP, field: TEMP, label: "Temporary HP", before: str(values[TEMP]), after: "", ticked: true }] : []),
    ...diceLines({ ...p, half, spent }, dice, p.dice),
    ...stateLines(p, zero && gain > 0 && hpChange.some((l) => l.key === HP && l.ticked)),
    ...slotLines(p),
    ...resourceLines({ kind, resources }),
    ...companionLines({ kind, companions }),
  ];
  const features = picks.flatMap((pick, i) =>
    details[i] && typeof details[i] === "object"
      ? [...(details[i].features || []), ...(details[i].subclass?.features || [])].filter((f) => f.level <= pick.level).map((f) => f.name)
      : [],
  );
  return {
    lines,
    ask: dice.ask,
    gain,
    reminders: kind === "short" ? REMINDED.filter((name) => features.includes(name)) : [],
    stay: readConditions(values).map((c) => c.n),
    zero,
  };
}

// The lines with what the player changed on them: `own` is { key: { before, ticked, after } } and
// counts only for the value it was made on (the DM may change HP meanwhile). Death saves of a
// character at 0 HP end only when HP rise.
export function chosenLines({ lines, zero }, own) {
  const chosen = lines.map((l) => {
    const mine = own[l.key]?.before === l.before ? own[l.key] : {};
    const after = mine.after ?? l.after;
    return { ...l, after, ticked: mine.ticked ?? (mine.after !== undefined ? after.trim() !== l.before : l.ticked) };
  });
  const rises = chosen.some((l) => l.key === HP && l.ticked && !/^0*$/.test(l.after.trim()));
  return zero && !rises ? chosen.filter((l) => l.key !== "deathSaves") : chosen;
}
