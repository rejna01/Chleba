// Every section the sheet can show: its component type, title, and the fields it holds.
// `match` covers list rows beyond the fixed ones (weaponName9, spellLevel3Spells20Range, …).
import { ABILITIES, bonusId, saveId, profId } from "../abilities.js";
import { FIELDS } from "../catalogue.js";

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const existing = (re) => [...FIELDS.keys()].filter((id) => re.test(id));

const abilitySection = (a) => ({
  type: "ability",
  title: a.id.charAt(0).toUpperCase() + a.id.slice(1),
  props: { ability: a.id },
  fields: [a.id, bonusId(a.id), profId(a.id), saveId(a.id), ...a.skills.flatMap((s) => [s, profId(s)])],
});

const longtext = (title, fields, labels) => ({ type: "longtext", title, fields, props: { labels } });
const stat = (title, id, shape = "box") => ({ type: "stat", title, fields: [id], props: { shape } });

export const SECTIONS = {
  header: {
    type: "labelled",
    title: "",
    fields: ["characterName", "background", "classAndLevel", "race", "subclass", "level", "experiencePoints"],
    props: {
      labels: { characterName: "Character Name", classAndLevel: "Class", race: "Species", experiencePoints: "XP" },
      wide: ["characterName"],
    },
  },
  armorClass: stat("Armor Class", "armorClass", "shield"),
  hitPoints: {
    type: "hitPoints",
    title: "Hit Points",
    fields: ["currentHitPoints", "temporaryHitPoints", "currentHitPointsMaximum"],
  },
  hitDice: { type: "hitDice", title: "Hit Dice", fields: ["hitDice", "totalHitDice"] },
  deathSaves: {
    type: "deathSaves",
    title: "Death Saves",
    fields: [1, 2, 3].flatMap((i) => [`deathSavesCheckboxSuccess${i}`, `deathSavesCheckboxFailure${i}`]),
  },
  proficiencyBonus: stat("Proficiency Bonus", "proeficiencyBonus"),
  ...Object.fromEntries(
    ABILITIES.map((a) => ["ability" + a.id.charAt(0).toUpperCase() + a.id.slice(1), abilitySection(a)]),
  ),
  heroicInspiration: { type: "inspiration", title: "Heroic Inspiration", fields: ["inspiration"] },
  initiative: stat("Initiative", "initiative"),
  speed: stat("Speed", "Speed"),
  size: stat("Size", "size"),
  passivePerception: stat("Passive Perception", "passiveWisdom"),
  weapons: {
    type: "weapons",
    title: "Weapons & Damage Cantrips",
    fields: range(3).flatMap((i) => [`weaponName${i}`, `weaponAttackBonus${i}`, `weaponDamage${i}`]),
    match: /^(weaponName|weaponAttackBonus|weaponDamage|weaponNotes)\d+$/,
    props: { minRows: 3 },
  },
  classFeatures: longtext("Class Features", ["classFeatures"]),
  speciesTraits: longtext("Species Traits", ["speciesTraits"]),
  feats: longtext("Feats", ["feats"]),
  training: {
    type: "training",
    title: "Equipment Training & Proficiencies",
    fields: [
      "armorTrainingLight",
      "armorTrainingMedium",
      "armorTrainingHeavy",
      "armorTrainingShields",
      "weaponProficiencies",
      "toolProficiencies",
    ],
  },
  spellcasting: {
    type: "labelled",
    title: "Spellcasting",
    fields: ["spellcastingAbility", "spellcastingModifier", "spellSaveDC", "spellAttackBonus"],
    props: {
      labels: {
        spellcastingAbility: "Spellcasting Ability",
        spellcastingModifier: "Spellcasting Modifier",
        spellSaveDC: "Spell Save DC",
        spellAttackBonus: "Spell Attack Bonus",
      },
    },
  },
  spellSlots: {
    type: "spellSlots",
    title: "Spell Slots",
    fields: existing(/^spellLevel[1-9](Total|total|Expended)$/),
  },
  spells: {
    type: "spells",
    title: "Cantrips & Prepared Spells",
    fields: existing(/^(cantrips\d+|spellLevel[1-9]Spells\d+(Prepared)?)$/),
    match: /^(cantrips\d+|spellLevel[1-9]Spells\d+)(Prepared|CastingTime|Range|Concentration|Ritual|Material|Notes)?$/,
  },
  appearance: { type: "portrait", title: "Appearance", fields: ["appearance"] },
  backstory: longtext("Backstory & Personality", ["backstory", "aligment"], { aligment: "Alignment" }),
  languages: longtext("Languages", ["languages"]),
  equipment: longtext("Equipment", ["equipment"]),
  attunement: { type: "attunement", title: "Magic Item Attunement", fields: ["attunement1", "attunement2", "attunement3"] },
  coins: { type: "coins", title: "Coins", fields: ["cp", "sp", "ep", "gp", "pp"] },
};

export const SECTION_KEYS = new Set(Object.keys(SECTIONS));

export const sectionHolds = (section, id) =>
  section.fields.includes(id) || (section.match ? section.match.test(id) : false);
