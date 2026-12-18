// Emanations of classes, subclasses and feats: names and numbers only, read feature by feature.
// `of` is the class or subclass ("feat" for a feat), `books` the sources of that class or subclass,
// without it any; a row with books comes first. `range` is [[from level, feet], …], or "protection":
// as far as the aura with the bonus of the same class. `runs`: "always", "switch" (the player
// activates it) or "part" (it only adds to the aura with the bonus). `stops`: the condition without
// which it ends. BE_dnd/rules/check.mjs compares all this with the data.

const PALADIN = [[1, 10], [18, 30]]; // features of older books say it themselves, 2024 has Aura Expansion
const always = { range: PALADIN, runs: "always" };
const part = { runs: "part" };
const on = (range, more) => ({ range: Array.isArray(range) ? range : [[1, range]], runs: "switch", ...more });
const incapacitated = { stops: "incapacitated" };
const imbued = { range: "protection", runs: "switch", ...incapacitated }; // it is in the aura, so it stops with it
const unconscious = { stops: "unconscious" };
const PHB = { books: ["PHB"] };

export const AURAS = [
  { of: "Paladin", name: "Aura of Protection", ...PHB, ...always, ...unconscious, bonus: true },
  ...["Paladin", "Death Knight"].map((of) => ({ of, name: "Aura of Protection", ...always, ...incapacitated, bonus: true })),
  { of: "Paladin", name: "Aura of Courage", ...PHB, ...always, ...unconscious },
  ...["Paladin", "Death Knight"].map((of) => ({ of, name: "Aura of Courage", ...part })),
  { of: "Oath of Devotion", name: "Aura of Devotion", ...PHB, ...always, ...unconscious },
  { of: "Oath of Devotion", name: "Aura of Devotion", ...part },
  { of: "Oath of the Ancients", name: "Aura of Warding", ...PHB, ...always },
  { of: "Oath of the Ancients", name: "Aura of Warding", ...part },
  { of: "Oathbreaker", name: "Aura of Hate", ...always },
  { of: "Oath of Conquest", name: "Aura of Conquest", ...always, ...incapacitated },
  { of: "Oath of Redemption", name: "Aura of the Guardian", ...always },
  { of: "Oath of Glory", name: "Aura of Alacrity", books: ["TCE"], range: [[1, 5], [18, 10]], runs: "always", ...incapacitated },
  { of: "Oath of Glory", name: "Aura of Alacrity", ...part },
  { of: "Oath of the Watchers", name: "Aura of the Sentinel", ...always, ...incapacitated },
  { of: "Oath of the Noble Genies", name: "Aura of Elemental Shielding", ...part },
  { of: "Oath of the Ebon Blade", name: "Aura of Deathly Endurance", ...part },
  { of: "Oath of the Holy", name: "Lightbringer's Aura", ...part },
  ...["Battle", "Healing", "Speed"].map((of) => ({ of: "Order of the Avatar", name: `Avatar of ${of}`, range: [[1, 30]], runs: "always", ...incapacitated })),
  { of: "Oath of Devotion", name: "Holy Nimbus", ...PHB, ...on(30) },
  { of: "Oath of Devotion", name: "Holy Nimbus", ...imbued },
  { of: "Oath of Vengeance", name: "Avenging Angel", ...PHB, ...on(30) },
  { of: "Oath of Vengeance", name: "Avenging Angel", ...imbued },
  { of: "Oath of the Ancients", name: "Elder Champion", ...PHB, ...on(10) },
  { of: "Oath of the Ancients", name: "Elder Champion", ...imbued },
  { of: "Oath of the Holy", name: "Holy Deliverance", ...imbued },
  { of: "Oathbreaker", name: "Dread Lord", ...on(30) },
  { of: "Oath of the Crown", name: "Exalted Champion", ...on(30, incapacitated) },
  { of: "Path of the Storm Herald", name: "Storm Aura", ...on(10) },
  ...["Barbarian", "Shaman"].map((of) => ({ of, name: "Totems", ...on(30) })),
  { of: "Light Domain", name: "Corona of Light", ...on(60) },
  { of: "Twilight Domain", name: "Channel Divinity: Twilight Sanctuary", ...on(30, incapacitated) },
  { of: "Circle of the Shepherd", name: "Spirit Totem", ...on(30, incapacitated) },
  { of: "Circle of the Sea", name: "Wrath of the Sea", ...on([[1, 5], [6, 10]], incapacitated) },
  { of: "Way of the Sun Soul", name: "Sun Shield", ...on(30) },
  { of: "Way of the Ascendant Dragon", name: "Aspect of the Wyrm", ...on(10) },
  { of: "Winter Walker", name: "Frozen Haunt", ...on(15) },
  { of: "Hollow Warden", name: "Wrath of the Wild", ...on(10, incapacitated) },
  { of: "Draconic Bloodline", name: "Draconic Presence", ...on(60, incapacitated) },
  { of: "feat", name: "Child of the Sun", range: [[1, 10]], runs: "always" },
  { of: "feat", name: "Soul of the Storm Giant", ...on(10, incapacitated) },
  { of: "feat", name: "Boon of the Bright Sun", ...on(30, incapacitated) },
];

// Spells whose data don't say it right: how far they reach around the caster, 0 for one that only
// chooses its targets so.
export const SPELLS = new Map([["Mass Polymorph", 0], ["Antimagic Field", 10], ["Pass without Trace", 30], ["Holy Aura", 30]]);

// They mention an aura or emanation and aren't one to follow: single blasts, auras of others, and
// what changes one that is above.
export const REVIEWED = [
  // one blast, or something that happens once
  "Radiance of the Dawn", "Intimidating Presence", "Elemental Smite", "Runic Power", "Soul Fragments", "Spirits from Beyond",
  "Reanimator's Skill Set", "Necrotic Husk", "Death's Master", "Aura of Malevolence", "Arcane Shot Options", "Group Recovery",
  "Rallying Surge", "Ascendant Aspect", "Torment", "Rot and Violence",
  "Inspiring Surge", "Maneuver Options", "Wild Magic Surge", "Storm Guide", "Lunar Phenomenon", "Cohort of Chaos",
  "Ember of the Fire Giant", "Gift of the Gem Dragon", "Mythal Touched",
  // around a companion or a place
  "Macabre Modifications", "Elemental Familiar", "Soothing Familiar", "Magical Ammunition",
  // they change or use one that is above, a longer range is in its row
  "Aura improvements", "Aura Expansion", "Aquatic Affinity", "Oceanic Gift", "Guardian Spirit", "Storm Soul", "Shielding Storm",
  "Raging Storm", "Smite of Protection", "Noble Scion", "Inspiring Commander", "Empowered Channeling",
  // only the word
  "Tranquility", "Wind Speaker",
];
