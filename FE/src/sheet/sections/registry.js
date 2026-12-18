// Every section the sheet can show: its component type, title, and the fields it holds.
// `match` covers list rows beyond the fixed ones (weaponName9, spellLevel3Spells20Range, …).
import { ABILITIES, bonusId, saveId, profId, SKILL_LABELS } from "../abilities.js";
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
    fields: ["characterName", "classAndLevel", "level", "race", "subclass", "background", "experiencePoints"],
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
  attunement: { type: "attunement", title: "Magic Item Attunement", fields: [1, 2, 3, 4, 5, 6].map((n) => `attunement${n}`) },
  coins: { type: "coins", title: "Coins", fields: ["cp", "sp", "ep", "gp", "pp"] },
};

// ---- PHB 2014 sections ----
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const SPELL_ROWS_2014 = [8, 12, 13, 13, 13, 9, 9, 9, 7, 7];
const slotTotalId = (level) => (level === 7 || level === 9 ? `spellLevel${level}total` : `spellLevel${level}Total`);
const SKILLS_2014 = ABILITIES.flatMap((a) => a.skills.map((s) => ({ id: s, short: cap(a.short.toLowerCase()) })))
  .sort((a, b) => SKILL_LABELS[a.id].localeCompare(SKILL_LABELS[b.id]));

const SECTIONS_2014 = {
  header2014: {
    type: "labelled",
    title: "",
    fields: ["characterName", "classAndLevel", "level", "background", "playerName", "race", "aligment", "experiencePoints"],
    props: {
      banner: "characterName",
      labels: {
        characterName: "Character Name",
        classAndLevel: "Class",
        playerName: "Player Name",
        race: "Race",
        aligment: "Alignment",
        experiencePoints: "Experience Points",
      },
    },
  },
  ...Object.fromEntries(
    ABILITIES.map((a) => [
      `ability${cap(a.id)}2014`,
      { type: "abilityCompact", title: cap(a.id), fields: [a.id, bonusId(a.id)], props: { ability: a.id } },
    ]),
  ),
  savingThrows2014: {
    type: "checkList",
    title: "Saving Throws",
    fields: ABILITIES.flatMap((a) => [profId(a.id), saveId(a.id)]),
    props: { rows: ABILITIES.map((a) => ({ mark: profId(a.id), value: saveId(a.id), label: cap(a.id) })) },
  },
  skills2014: {
    type: "checkList",
    title: "Skills",
    fields: SKILLS_2014.flatMap((s) => [profId(s.id), s.id]),
    props: {
      rows: SKILLS_2014.map((s) => ({ mark: profId(s.id), value: s.id, label: `${SKILL_LABELS[s.id]} (${s.short})` })),
    },
  },
  proficiencies2014: longtext("Other Proficiencies & Languages", ["otherProficienciesAndLanguages"]),
  attacks2014: {
    type: "weapons",
    title: "Attacks & Spellcasting",
    fields: [...range(3).flatMap((i) => [`weaponName${i}`, `weaponAttackBonus${i}`, `weaponDamage${i}`]), "attacsAndSpellcasting"],
    match: /^(weaponName|weaponAttackBonus|weaponDamage)\d+$/,
    props: { minRows: 3, columns: ["name", "atk", "damage"], after: "attacsAndSpellcasting" },
  },
  personalityTraits2014: longtext("Personality Traits", ["personalityTraits"]),
  ideals2014: longtext("Ideals", ["ideals"]),
  bonds2014: longtext("Bonds", ["bonds"]),
  flaws2014: longtext("Flaws", ["flaws"]),
  features2014: longtext("Features & Traits", ["featuresAndTraits"]),
  details2014: {
    type: "labelled",
    title: "",
    fields: ["characterName2", "age", "height", "weight", "eyes", "skin", "hair"],
    props: { banner: "characterName2", labels: { characterName2: "Character Name" } },
  },
  allies2014: {
    type: "allies",
    title: "Allies & Organizations",
    fields: ["alliesAndOrganizations", "alliesAndOrganizationsName", "alliesAndOrganizationsSymbol"],
  },
  backstory2014: longtext("Character Backstory", ["backstory"]),
  additionalFeatures2014: longtext("Additional Features & Traits", ["additionalFeaturesAndTraits"]),
  treasure2014: longtext("Treasure", ["treasure"]),
  spellcasting2014: {
    type: "labelled",
    title: "",
    fields: ["spellcastingClass", "spellcastingAbility", "spellSaveDC", "spellAttackBonus"],
    props: {
      banner: "spellcastingClass",
      labels: {
        spellcastingClass: "Spellcasting Class",
        spellcastingAbility: "Spellcasting Ability",
        spellSaveDC: "Spell Save DC",
        spellAttackBonus: "Spell Attack Bonus",
      },
    },
  },
  ...Object.fromEntries(
    SPELL_ROWS_2014.map((rows, level) => {
      const prefix = level === 0 ? "cantrips" : `spellLevel${level}Spells`;
      const names = range(rows).map((i) => `${prefix}${i}`);
      const fields =
        level === 0
          ? names
          : [slotTotalId(level), `spellLevel${level}Expended`, ...names.flatMap((n) => [n, `${n}Prepared`])];
      return [
        `spells2014L${level}`,
        {
          type: "spellLevel",
          title: level === 0 ? "Cantrips" : `Level ${level}`,
          fields,
          match: level === 0 ? /^cantrips\d+$/ : new RegExp(`^spellLevel${level}Spells\\d+(Prepared)?$`),
          props: { level, rows, prefix, total: level === 0 ? null : slotTotalId(level) },
        },
      ];
    }),
  ),
};

Object.assign(SECTIONS, SECTIONS_2014);

// ---- Boxes filled from the rules data: no fields of their own ----
SECTIONS.classFeaturesAuto = { type: "features", title: "Features by Level", fields: [], props: {} };
SECTIONS.featsAuto = { type: "feats", title: "Feats List", fields: [], props: {} };
SECTIONS.resourcesAuto = { type: "resources", title: "Resources", fields: [], props: {} };
// what the DM changes there marks the page, as with fields
SECTIONS.conditionsAuto = { type: "conditions", title: "Conditions", fields: [], match: /^_(conditions|exh)$/, props: {} };
SECTIONS.concentrationAuto = { type: "concentration", title: "Concentration", fields: [], match: /^_conc$/, props: {} };
SECTIONS.emanationsAuto = { type: "emanations", title: "Emanations", fields: [], match: /^_auras$/, props: {} }; // in no layout
SECTIONS.wildShapeAuto = { type: "wildShape", title: "Wild Shape", fields: [], props: {} }; // in no layout, only druids have it
SECTIONS.companionsAuto = { type: "companions", title: "Companions", fields: [], props: {} };

// ---- Cards sections: blocks that hold both editions' fields ----
Object.assign(SECTIONS, {
  headerCards: {
    type: "labelled",
    title: "",
    fields: [
      "characterName",
      "race",
      "classAndLevel",
      "level",
      "subclass",
      "background",
      "aligment",
      "playerName",
      "experiencePoints",
    ],
    props: {
      banner: "characterName",
      labels: { ...SECTIONS.header2014.props.labels, race: "Race / Species" },
    },
  },
  detailsCards: {
    type: "labelled",
    title: "Details",
    fields: ["age", "height", "weight", "eyes", "skin", "hair", "characterName2"],
    props: { labels: { characterName2: "Name (page 2)" } },
  },
  spellcastingCards: {
    type: "labelled",
    title: "Spellcasting",
    fields: ["spellcastingClass", "spellcastingAbility", "spellcastingModifier", "spellSaveDC", "spellAttackBonus"],
    props: { labels: { ...SECTIONS.spellcasting.props.labels, ...SECTIONS.spellcasting2014.props.labels } },
  },
  attacksCards: {
    type: "weapons",
    title: "Attacks & Spellcasting",
    fields: [...SECTIONS.weapons.fields, "attacsAndSpellcasting"],
    match: SECTIONS.weapons.match,
    props: { minRows: 3, after: "attacsAndSpellcasting" },
  },
});

export const SECTION_KEYS = new Set(Object.keys(SECTIONS));

export const sectionHolds = (section, id) =>
  section.fields.includes(id) || (section.match ? section.match.test(id) : false);
