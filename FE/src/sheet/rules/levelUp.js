// What a level up changes, as lines old → new. Nothing here stores anything: the window shows
// the lines, and the ones the player leaves ticked are saved together (see levelUps.js).

import { ABILITIES, SKILL_LABELS, bonusId, saveId } from "../abilities.js";
import { derived } from "../calculate.js";
import { numberIn } from "../values.js";
import { tickedBooks } from "./books.js";
import { classText, currentClasses, pickSaves } from "./classes.js";
import { addFeat, readFeats } from "./featList.js";
import { BOON, featureLevels, isIncrease, readChoices, withNotes } from "./features.js";
import { hpExtras, hpGain } from "./hitPoints.js";
import { raise, raiseHitDice } from "./raise.js";
import { resourcesOf } from "./resources.js";
import { offer, slotTotals } from "./slots.js";

const MOST_SCORE = 20;

const str = (v) => String(v ?? "").trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const abilityOf = (short) => ABILITIES.find((a) => a.id.startsWith(short));
const known = (detail) => Boolean(detail && typeof detail === "object");
const levelOf = (picks) => picks.reduce((sum, p) => sum + p.level, 0);
export const proficiencyAt = (level) => 2 + Math.floor((level - 1) / 4);

// levels 7 and 9 were stored with a lowercase "total" by the old sheet
export const slotField = (l) => (l === 7 || l === 9 ? `spellLevel${l}total` : `spellLevel${l}Total`);

const signed = (text) => (/^[+-]?\d+$/.test(text) ? Number(text) : null);
const like = (text, n) => (text.startsWith("+") && n >= 0 ? `+${n}` : String(n));

export const LABELS = {
  classAndLevel: "Class",
  level: "Level (samostatně)",
  subclass: "Subclass",
  currentHitPointsMaximum: "HP maximum",
  currentHitPoints: "Current HP",
  totalHitDice: "Hit Dice: Total",
  hitDice: "Hit Dice",
  proeficiencyBonus: "Proficiency Bonus",
  initiative: "Initiative",
  passiveWisdom: "Passive Perception",
  spellcastingModifier: "Spellcasting Modifier",
  spellSaveDC: "Spell Save DC",
  spellAttackBonus: "Spell Attack Bonus",
  ...SKILL_LABELS,
  ...Object.fromEntries(
    ABILITIES.flatMap((a) => [
      [a.id, cap(a.id)],
      [bonusId(a.id), `${cap(a.id)} modifier`],
      [saveId(a.id), `Saving Throw: ${cap(a.id)}`],
    ]),
  ),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => [slotField(l), `Sloty level ${l}`])),
};

// The classes after the level up. `at` = which one goes up, or picks.length with `newClass`.
export function nextPicks(picks, { at, newClass, sub, subSource }) {
  const list = newClass ? [...picks, { name: newClass.name, source: newClass.source, sub: null, subSource: null, level: 0 }] : picks;
  return list.map((p, i) => (i === at ? { ...p, level: p.level + 1, ...(sub && { sub, subSource: subSource ?? null }) } : p));
}

// What the player chooses at the new level. `pick` as it is after the level up, without a
// subclass picked in the window; `increase` is the feature the choice belongs to.
export function choicesAt(detail, pick) {
  if (!known(detail)) return { subclass: false, increase: null, boon: false };
  const gives = detail.features.find((f) => f.level === pick.level && isIncrease(f));
  return {
    subclass: !pick.sub && Boolean(detail.subclassLevel) && pick.level >= detail.subclassLevel,
    increase: gives ? `${detail.name}:${gives.level}:${gives.name}` : null,
    boon: gives?.name === BOON,
  };
}

// every number the sheet can calculate from scores and proficiency
export function numbers(values) {
  const all = derived(values);
  const bonus = proficiencyOf(values);
  const written = str(values.spellcastingAbility).toLowerCase();
  const spell = ABILITIES.find((a) => written === a.id || written === a.id.slice(0, 3));
  const scoreKnown = spell && numberIn(values[spell.id], 30) !== null;
  const spellMod = scoreKnown ? all[bonusId(spell.id)] : null;
  return {
    ...all,
    initiative: all.dexterityBonus,
    passiveWisdom: 10 + all.perception,
    ...(scoreKnown && { spellcastingModifier: spellMod, spellSaveDC: 8 + bonus + spellMod, spellAttackBonus: bonus + spellMod }),
  };
}
const proficiencyOf = (values) => parseInt(values.proeficiencyBonus, 10) || 0;

// `picks`/`details` now, `next`/`nextDetails` after. `choice`: { at, newClass, sub, subSource,
// roll, scores: { con: 2 }, feat: { id, name, source, ability, amount, max }, proficiency }.
// A line: { field, label, before, after, ticked, locked, editable, hidden, note }; `shown` are
// changes nothing is stored for, `kept` the player's own numbers that stay.
export function levelUpPlan({ values, index, picks, details, next, nextDetails, choice, feats }) {
  const lines = [];
  const shown = [];
  const now = (field) => str(values[field]);
  const line = (field, after, more = {}) =>
    lines.push({ field, label: LABELS[field], before: now(field), after, ticked: true, ...more });
  const unclear = (field, note, more) => line(field, now(field), { ticked: false, editable: true, note, ...more });
  const after = { ...values };
  const set = (field, value, more) => {
    after[field] = value;
    line(field, value, more);
  };

  const level = levelOf(picks);
  const cls = next[choice.at];
  const detail = nextDetails[choice.at];
  const ticked = index ? tickedBooks(values, index) : null;

  // class
  for (const [field, value] of Object.entries(pickSaves(values, next)))
    set(field, value, { locked: true, ...(field.startsWith("_") && { hidden: true }) });

  // ability scores and the feat
  const raised = [];
  const raiseScore = (short, amount, max = MOST_SCORE) => {
    const { id } = abilityOf(short);
    const score = numberIn(values[id], 30);
    if (score === null || score >= max) return;
    set(id, String(Math.min(max, score + amount)), { locked: true });
    raised.push(`${cap(id)} +${Math.min(max, score + amount) - score}`);
  };
  for (const [short, amount] of Object.entries(choice.scores || {})) raiseScore(short, amount);
  const { feat } = choice;
  if (feat) {
    if (feat.ability) raiseScore(feat.ability, feat.amount ?? 1, feat.max);
    const { id, name, source } = feat;
    set("_feats", addFeat({ id, name, ...(source && { source }), level: level + 1 })(values._feats), { locked: true, hidden: true });
  }
  const { increase } = choicesAt(detail, cls);
  const note = feat ? feat.name + (raised.length ? ` (${raised.join(", ")})` : "") : raised.join(", ");
  if (increase && note && !readChoices(values)[increase]?.trim())
    set("_choices", withNotes(values._choices, { [increase]: note }), { locked: true, hidden: true, choice: [increase, note] });
  const nextFeats = feat ? readFeats(after._feats) : feats;

  // proficiency bonus
  const bonus = proficiencyAt(level + 1);
  if (bonus !== proficiencyAt(level) && now("proeficiencyBonus") && signed(now("proeficiencyBonus")) !== bonus) {
    const expected = signed(now("proeficiencyBonus")) === proficiencyAt(level);
    const on = choice.proficiency ?? expected;
    const value = like(now("proeficiencyBonus"), bonus);
    line("proeficiencyBonus", value, { ticked: on, ...(!expected && { note: `podle pravidel ${bonus}` }) });
    if (on) after.proeficiencyBonus = value;
  }

  // hit points
  const extrasNow = hpExtras({ values, feats, index, picks, details, level });
  const extras = hpExtras({ values: after, feats: nextFeats, index, picks: next, details: nextDetails, level: level + 1 }).map((e) => ({
    name: e.name,
    total: e.total - (extrasNow.find((x) => x.name === e.name)?.total || 0),
  }));
  const conScore = numberIn(after.constitution, 30);
  const hp = hpGain({
    die: detail?.hd ?? null, roll: choice.roll ?? null, conScore, oldConScore: numberIn(values.constitution, 30), level, extras,
  });
  const why = hp ? hp.parts : conScore === null ? "Doplň Constitution, nebo napiš HP ručně" : "Kostka životů není v datech, napiš HP ručně";
  const raiseHp = (field, sure) => {
    if (!hp) return unclear(field, why);
    if (!/^\d+$/.test(now(field))) return unclear(field, `přibude ${hp.gain + hp.conGain} (${why}), napiš výsledek`);
    return line(field, String(Number(now(field)) + hp.gain + hp.conGain), { ticked: sure, editable: true, note: why });
  };
  const maxKnown = /^\d+$/.test(now("currentHitPointsMaximum"));
  raiseHp("currentHitPointsMaximum", true);
  if (now("currentHitPoints")) raiseHp("currentHitPoints", maxKnown);

  for (const field of ["hitDice", "totalHitDice"]) {
    const value = raiseHitDice(values[field], level, detail?.hd ?? null, next.length === 1);
    if (value === null) unclear(field);
    else if (value !== undefined) line(field, value, { editable: true });
  }

  // numbers calculated from scores and proficiency
  const kept = [];
  const [was, will] = [numbers(values), numbers(after)];
  for (const field of Object.keys(will)) {
    if (was[field] === undefined || was[field] === will[field] || !now(field)) continue;
    const stored = signed(now(field));
    if (stored === was[field]) line(field, like(now(field), will[field]));
    else if (stored !== will[field]) kept.push(LABELS[field]);
  }

  // spell slots
  const slotsNow = slotTotals(picks, details);
  const slots = slotTotals(next, nextDetails);
  for (let l = 1; l <= 9; l++) {
    const [from, to] = [slotsNow.slots[l] ?? 0, slots.slots[l] ?? 0];
    if (from === to) continue;
    const field = slotField(l);
    const value = raise(values[field], from, to);
    if (!now(field)) shown.push(`${LABELS[field]}: ${from} → ${to}`);
    else if (value !== null) line(field, value, { editable: true });
    else if (offer(values[field], to) !== null) unclear(field, `podle pravidel ${from} → ${to}`);
  }

  // resources: calculated, so nothing is stored for them
  const before = resourcesOf({ picks, details, feats, index, values, pact: slotsNow.pact });
  for (const r of resourcesOf({ picks: next, details: nextDetails, feats: nextFeats, index, values: after, pact: slots.pact })) {
    const old = before.find((x) => x.id === r.id);
    if (r.own || r.hidden || r.max === null || (old?.max === r.max && old.name === r.name)) continue;
    const amount = (n) => (n === Infinity ? "∞" : n);
    shown.push(`${r.name}: ${old?.max == null ? `nově ${amount(r.max)}` : `${amount(old.max)} → ${amount(r.max)}`}`);
  }

  // new features; with a subclass picked after its level, also the ones missed
  const features = !known(detail)
    ? []
    : featureLevels(detail, cls, ticked)
        .filter((l) => !l.ahead)
        .flatMap((l) => l.items.filter((i) => l.level === cls.level || (choice.sub && i.id.endsWith(` (${choice.sub})`))));

  return { title: titleOf(picks, next, choice.at), lines, shown, kept, features };
}

// "Ranger 10 → 11"; a new class is "Warlock 1"
function titleOf(picks, next, at) {
  const cls = next[at];
  return picks[at] ? `${cls.name} ${picks[at].level} → ${cls.level}` : classText([cls]);
}

export const canLevelUp = (values) => {
  const picks = currentClasses(values);
  return picks && levelOf(picks) < 20;
};
