// Journal fields -> the DM Screen's character document { s, sum }.
// S follows the friend's diary format (dnd-web), only the keys the DM Screen reads.

const { buildInv } = require("./inventory");
const { readMessages } = require("./messages");

const DM_KEYS = ["hp", "thp", "insp", "ds", "inv", "cd", "conc", "concs", "exh", "dmm"];
const ABILITIES = [
  ["str", "strength"],
  ["dex", "dexterity"],
  ["con", "constitution"],
  ["int", "intelligence"],
  ["wis", "wisdom"],
  ["cha", "charisma"],
];
const SPELL_SLOTS = { 1: 12, 2: 13, 3: 13, 4: 13, 5: 9, 6: 9, 7: 9, 8: 7, 9: 7 };

const str = (v) => (v == null ? "" : String(v));
const checked = (v) => {
  const t = str(v).trim();
  return t !== "" && parseFloat(t) !== 0;
};
const json = (v, fallback) => {
  try {
    const parsed = JSON.parse(v);
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
};

// levelField: the sheet's own level field, used when the text has no level in it
function parseClassAndLevel(text, levelField) {
  const t = str(text)
    .replace(/\(\s*(\d+)\s*\)/g, " $1") // "Monk (7)": a level, not a subclass
    .trim();
  const subMatch = t.match(/\(([^)]*)\)/);
  const sub = subMatch ? subMatch[1].trim() : "";
  const levels = (t.replace(/\([^)]*\)/g, "").match(/\d+/g) || []).map(Number);
  const cls = t
    .replace(/\([^)]*\)/g, "")
    .replace(/\d+/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*\/\s*/g, " / ")
    .trim()
    .replace(/^\/\s*|\s*[/&,-]$/g, "");
  return {
    cls: cls || "?",
    sub,
    lvl: levels.length ? levels.reduce((a, b) => a + b, 0) : parseInt(levelField, 10) || 1,
  };
}

function deathSaves(f) {
  const p = [1, 2, 3].filter((i) => checked(f["deathSavesCheckboxSuccess" + i])).length;
  const x = [1, 2, 3].filter((i) => checked(f["deathSavesCheckboxFailure" + i])).length;
  return [...Array(p).fill("p"), ...Array(x).fill("f")].slice(0, 5);
}

function spells(f) {
  const out = [];
  for (let i = 1; i <= 8; i++) {
    const n = str(f["cantrips" + i]).trim();
    if (n) out.push({ n, l: 0, c: false, t: "" });
  }
  for (let l = 1; l <= 9; l++) {
    for (let i = 1; i <= SPELL_SLOTS[l]; i++) {
      const n = str(f[`spellLevel${l}Spells${i}`]).trim();
      if (n) out.push({ n, l, c: false, t: "" });
    }
  }
  return out;
}

// The sheet's subclass field, unless it was picked for other classes than the text now says
// (the old sheet changes only the text).
function sheetSubclass(f, cls) {
  const subclass = str(f.subclass).trim();
  const stored = json(f._classes, []);
  const picked = Array.isArray(stored) ? stored.filter((c) => c && c.name) : [];
  const letters = (names) => names.toLowerCase().replace(/[^\p{L}]/gu, "");
  const sameClasses = letters(picked.map((c) => c.name).join("")) === letters(cls);
  const fromPick = subclass === picked.map((c) => c.sub).filter(Boolean).join(" / ");
  return fromPick && picked.length && !sameClasses ? "" : subclass;
}

// with the player's modifier (Aid and similar); no maximum stays none
function maxHp(f) {
  const max = parseInt(f.currentHitPointsMaximum, 10) || 0;
  return max && Math.max(0, max + (parseInt(f._hpMaxMod, 10) || 0));
}

// What the sheet adds for the DM among the conditions: a druid's form and the emanations switched on.
// The chips are marked, so that they never get among the player's own (see fromDoc).
const FORM = "form";
const AURA = "aura";
const isOurChip = (c) => [FORM, AURA].includes(c?.w);
const FORM_KINDS = { beast: "Wild Shape", star: "Starry Form" };
function readForm(f) {
  const form = json(f._wildShape, {}).form;
  if (!form || !Object.hasOwn(FORM_KINDS, form.kind) || typeof form.name !== "string") return null;
  return { ac: str(form.ac), speed: str(form.speed), chip: { n: `${FORM_KINDS[form.kind]}: ${form.name}`, w: FORM } };
}

function auraChips(f) {
  const { on } = json(f._auras, {});
  return (Array.isArray(on) ? on : [])
    .filter((a) => a && typeof a.name === "string" && a.name.trim())
    .map(({ name, range }) => ({ n: `${name.trim()} ${typeof range === "string" ? range.trim() : ""}`.trim(), w: AURA }));
}

function buildS(f) {
  const { cls, sub, lvl } = parseClassAndLevel(f.classAndLevel, f.level);
  const subclass = sub || sheetSubclass(f, cls);
  const conc = json(f._conc, {});
  const form = readForm(f);
  const S = {
    nm: str(f.characterName),
    cls,
    sub: subclass,
    lvl: String(lvl),
    spc: str(f.race),
    pb: parseInt(f.proeficiencyBonus, 10) || 2,
    spd: form?.speed || str(f.Speed),
    hpm: maxHp(f),
    hp: str(f.currentHitPoints),
    thp: str(f.temporaryHitPoints),
    insp: str(f.inspiration).trim() !== "",
    ds: deathSaves(f),
    inv: buildInv(json(f._inventory, []), f.equipment),
    sp: spells(f),
    cd: json(f._conditions, []),
    conc: conc.on === true,
    concs: str(conc.spell),
    exh: String(parseInt(f._exh, 10) || 0),
    dmm: readMessages(f._dmMessages),
  };
  ABILITIES.forEach(([key, field], i) => {
    S[key] = str(f[field]);
    S["sv" + i] = checked(f[field + "Checkbox"]);
  });
  if (!Array.isArray(S.cd)) S.cd = [];
  S.cd = [...S.cd, ...(form ? [form.chip] : []), ...auraChips(f)];
  return S;
}

function pickDm(S) {
  return JSON.parse(JSON.stringify(Object.fromEntries(DM_KEYS.map((k) => [k, S[k]]))));
}

function toDoc(f) {
  const S = buildS(f);
  const atk = [1, 2, 3]
    .map((i) => ({
      n: str(f["weaponName" + i]).trim(),
      hit: str(f["weaponAttackBonus" + i]),
      dmg: str(f["weaponDamage" + i]),
    }))
    .filter((a) => a.n);
  const sum = {
    nm: S.nm,
    cls: S.cls,
    sub: S.sub,
    spc: S.spc,
    lvl: parseInt(S.lvl, 10),
    pb: S.pb,
    ac: readForm(f)?.ac || str(f.armorClass),
    init: str(f.initiative),
    spd: S.spd,
    hp: S.hp,
    hpm: S.hpm,
    thp: S.thp,
    ab: Object.fromEntries(ABILITIES.map(([key]) => [key, parseInt(S[key], 10) || 10])),
    sv: ABILITIES.map((_, i) => S["sv" + i]),
    atk,
    feat: [],
    dc: str(f.spellSaveDC),
    sat: str(f.spellAttackBonus),
    _dm: pickDm(S),
  };
  return { s: JSON.stringify(S), sum };
}

module.exports = { DM_KEYS, isOurChip, parseClassAndLevel, buildS, toDoc, pickDm };
