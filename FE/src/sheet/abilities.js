// The six abilities and their skills, as the sheet stores them (same ids as the old sheet).
export const ABILITIES = [
  { id: "strength", short: "STR", skills: ["athletics"] },
  { id: "dexterity", short: "DEX", skills: ["acrobatics", "sleightOfHand", "stealth"] },
  { id: "constitution", short: "CON", skills: [] },
  { id: "intelligence", short: "INT", skills: ["arcana", "history", "investigation", "nature", "religion"] },
  { id: "wisdom", short: "WIS", skills: ["animalHandling", "insight", "medicine", "perception", "survival"] },
  { id: "charisma", short: "CHA", skills: ["deception", "intimidation", "performance", "persuasion"] },
];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const bonusId = (ability) => `${ability}Bonus`;
export const saveId = (ability) => `savingThrow${cap(ability)}`;
export const profId = (skillOrAbility) => `${skillOrAbility}Checkbox`;

export const SKILL_LABELS = {
  athletics: "Athletics",
  acrobatics: "Acrobatics",
  sleightOfHand: "Sleight of Hand",
  stealth: "Stealth",
  arcana: "Arcana",
  history: "History",
  investigation: "Investigation",
  nature: "Nature",
  religion: "Religion",
  animalHandling: "Animal Handling",
  insight: "Insight",
  medicine: "Medicine",
  perception: "Perception",
  survival: "Survival",
  deception: "Deception",
  intimidation: "Intimidation",
  performance: "Performance",
  persuasion: "Persuasion",
};
