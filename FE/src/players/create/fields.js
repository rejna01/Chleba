// The sheet's fields of a new character, calculated by the sheet's own functions.
import { ABILITIES, bonusId, profId, saveId } from "../../sheet/abilities.js";
import { derived } from "../../sheet/calculate.js";
import { pickSaves } from "../../sheet/rules/classes.js";
import { addFeat, readFeats } from "../../sheet/rules/featList.js";
import { hpExtras } from "../../sheet/rules/hitPoints.js";
import { numbers, proficiencyAt, slotField } from "../../sheet/rules/levelUp.js";
import { slotTotals } from "../../sheet/rules/slots.js";
import { bonusPlaces, bonuses, featChoices, skillChoices } from "./draft.js";
import { SHORTS, scoreOf, withBonus } from "./scores.js";

const LEVEL = 1;
const YES = "1.0";
const ARMOR_FIELDS = { light: "armorTrainingLight", medium: "armorTrainingMedium", heavy: "armorTrainingHeavy", shield: "armorTrainingShields" };
const ARMOR_WORDS = { light: "Light", medium: "Medium", heavy: "Heavy", shield: "Shields" };
const abilityOf = (short) => ABILITIES.find((a) => a.id.startsWith(short));

const unique = (list) => [...new Set(list)];
const given = ({ species, background, detail }, what) => unique([detail?.start?.[what], species?.[what], background?.[what]].flatMap((l) => l || []));

// The 2024 species, and the later 2014 ones, don't name any: the rules give them to everyone.
function languagesOf(draft, data) {
  const { species } = data;
  const languages = given(data, "languages");
  const common = languages.includes("Common") ? [] : ["Common"];
  if (draft.edition === "2024") return [...common, ...(languages.length ? languages : ["2 standard languages of your choice"])];
  const silent = species && !species.own && !species.languages?.length;
  return silent ? [...common, "1 language of your choice", ...languages] : languages;
}

// What "Jazyky a proficiencies" says until the player edits it.
export function proficiencyText(draft, data) {
  if (!data.detail && !data.species && !data.background) return "";
  const lines = [
    ["Languages", languagesOf(draft, data)],
    ["Armor", given(data, "armor").map((a) => ARMOR_WORDS[a])],
    ["Weapons", given(data, "weapons")],
    ["Tools", given(data, "tools")],
  ];
  return lines.filter(([, list]) => list.length).map(([name, list]) => `${name}: ${list.join(", ")}`).join("\n");
}

const featName = (f) => f.name + (f.note ? ` (${f.note})` : "");

function featureText({ species, background }, feats) {
  return [
    species?.traits?.length && `${species.name}: ${species.traits.join(", ")}`,
    background?.traits?.length && `${background.name}: ${background.traits.join(", ")}`,
    feats.length && `Feats: ${feats.map(featName).join(", ")}`,
  ].filter(Boolean).join("\n");
}

// `index`: the rules index. Returns { fields, skipped, todo }: what is stored, which steps were left
// out, and what the player still has to write themselves.
export function createFields({ draft, index, data }) {
  const { detail, species, background } = data;
  const fields = {};
  const set = (id, value) => {
    if (value !== null && value !== undefined && value !== "") fields[id] = String(value);
  };

  // the class
  const picks = detail ? [{ name: detail.name, source: detail.source, sub: null, subSource: null, level: LEVEL }] : [];
  Object.entries(pickSaves({}, picks)).forEach(([id, value]) => set(id, value));
  if (draft.books !== null) set("_books", draft.books);

  // where they come from
  set("race", species?.name.trim());
  set("background", background?.name.trim());
  set("Speed", species?.speed);

  // ability scores, and what the character is proficient in
  const extra = bonuses(draft, data);
  const scores = Object.fromEntries(SHORTS.map((id) => [id, withBonus(scoreOf(draft.scores, id), extra[id] || 0)]));
  for (const id of SHORTS) set(abilityOf(id).id, scores[id]);
  for (const id of detail?.start?.saves || []) set(profId(abilityOf(id).id), YES);
  const skills = skillChoices(draft, data);
  for (const skill of [...skills.fixed, ...skills.groups.flatMap((g) => g.picked)]) set(profId(skill), YES);
  for (const kind of given(data, "armor")) set(ARMOR_FIELDS[kind], YES);
  const known = ABILITIES.filter((a) => scores[a.id.slice(0, 3)] !== null);
  if (detail || known.length) set("proeficiencyBonus", `+${proficiencyAt(LEVEL)}`);

  // feats
  const { fixed, groups } = featChoices(draft, data, index);
  const feats = [...fixed, ...groups.map((g) => g.picked).filter(Boolean)];
  const list = feats.reduce((raw, { name, source, note }, i) => addFeat({ id: `start${i + 1}`, name, source, level: LEVEL, ...(note && { note }) })(raw), "");
  set("_feats", list);

  // spells, when the class has slots at once
  const slots = Object.entries(slotTotals(picks, detail ? [detail] : []).slots).filter(([, n]) => n > 0);
  const casts = slots.length > 0 && Boolean(detail.ability);
  if (casts) {
    set("spellcastingClass", detail.name);
    set("spellcastingAbility", detail.ability.toUpperCase());
    for (const [level, n] of slots) set(slotField(Number(level)), n);
  }

  // numbers calculated from the scores there are
  const all = { ...derived(fields), ...numbers(fields) };
  for (const a of known) for (const id of [bonusId(a.id), saveId(a.id), ...a.skills]) set(id, all[id]);
  if (scores.dex !== null) set("initiative", all.initiative);
  if (scores.wis !== null) set("passiveWisdom", all.passiveWisdom);
  for (const id of ["spellcastingModifier", "spellSaveDC", "spellAttackBonus"]) if (casts) set(id, all[id]);

  // hit points
  if (detail?.hd) {
    set("totalHitDice", `${LEVEL}d${detail.hd}`);
    set("hitDice", `${LEVEL}d${detail.hd}`);
    if (scores.con !== null) {
      const more = hpExtras({ values: fields, feats: readFeats(list), index, picks, details: [detail], level: LEVEL });
      const hp = Math.max(1, detail.hd + all.constitutionBonus) + more.reduce((sum, e) => sum + e.total, 0);
      set("currentHitPointsMaximum", hp);
      set("currentHitPoints", hp);
    }
  }

  set("otherProficienciesAndLanguages", draft.profText ?? proficiencyText(draft, data));
  set("featuresAndTraits", featureText(data, feats));

  const missing = SHORTS.filter((id) => scores[id] === null).length;
  const openSkills = skills.groups.reduce((sum, g) => sum + g.count - g.picked.length, 0);
  const skipped = [
    !detail && "Class",
    !species && (draft.edition === "2014" ? "Race" : "Species"),
    !background && "Background",
    missing > 0 && (missing === SHORTS.length ? "Abilities" : `Abilities (chybí ${missing})`),
    bonusPlaces(draft, data).some((p) => !p.picked) && "Bonusy k abilities",
    openSkills > 0 && `Skills (zbývá vybrat ${openSkills})`,
    groups.some((g) => !g.picked) && "Feat",
  ].filter(Boolean);

  const gains = feats.filter((f) => index?.feats.find((x) => x.name === f.name && x.source === f.source)?.gain);
  const unclear = [species, background].filter((x) => x?.unknown?.length).map((x) => `${x.name}: ${x.unknown.join(", ")}`);
  const todo = [
    Object.keys(fields).length > 0 && "Armor Class podle zbroje",
    detail && !detail.start && "Saves, skills a proficiencies povolání (data pravidel na serveru jsou starší)",
    detail?.subclassLevel && detail.subclassLevel <= LEVEL && "Subclass: vybírá se už na levelu 1, i s tím, co dává (proficiencies, HP, kouzla)",
    (casts || species?.spells || background?.spells) && "Kouzla",
    ...feats.map((f) => `Feat ${featName(f)}: volby, které dává`),
    ...gains.map((f) => `Feat ${f.name}: zvýšení ability`),
    /of your choice|see the text/.test(fields.otherProficienciesAndLanguages || "") && "Jazyky a proficiencies, kde je „of your choice“ nebo „see the text“",
    ...unclear.map((text) => `${text} (tohle z dat neumím přečíst)`),
  ].filter(Boolean);

  return { fields, skipped, todo };
}
