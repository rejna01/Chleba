const { test } = require("node:test");
const assert = require("node:assert/strict");
const { prepareWeapons } = require("../rules/weapons");

const FILE = {
  itemProperty: [
    { abbreviation: "F", source: "PHB", entries: [{ type: "entries", name: "Finesse", entries: ["Old bend."] }] },
    { abbreviation: "F", source: "XPHB", entries: [{ type: "entries", name: "Finesse", entries: ["New bend."] }] },
    { abbreviation: "V", source: "XPHB", entries: [{ type: "entries", name: "Versatile", entries: ["Two ways."] }] },
    { abbreviation: "S", source: "PHB", name: "special" },
  ],
  itemMastery: [{ name: "Shine", source: "XPHB", entries: ["It shines."] }],
  baseitem: [
    {
      name: "Lamp sword", source: "XPHB", edition: "one", type: "M|XPHB", weapon: true, weaponCategory: "martial", dmg1: "1d8", dmg2: "1d10", dmgType: "S",
      property: ["F|XPHB", { uid: "V|XPHB", note: "unless lit" }, "Q|XPHB"], mastery: ["Shine|XPHB"],
    },
    { name: "Lamp bow", source: "PHB", type: "R", weapon: true, weaponCategory: "simple", dmg1: "1d6", dmgType: "P", property: ["F"], range: "80/320" },
    { name: "Lamp net", source: "PHB", edition: "classic", type: "R", weapon: true, weaponCategory: "martial", property: ["S"], entries: ["It holds."] },
    { name: "Lamp oil", source: "PHB", type: "A" },
    { name: "Lamp mail", source: "PHB", type: "HA", armor: true, ac: 16 },
  ],
};

test("weapons with the names of their properties, the rest left out", () => {
  const { weapons } = prepareWeapons(FILE);
  assert.deepEqual(weapons, [
    { name: "Lamp bow", source: "PHB", edition: "2014", ranged: true, simple: true, dice: "1d6", type: "Piercing", properties: ["Finesse"], range: "80/320" },
    { name: "Lamp net", source: "PHB", edition: "2014", ranged: true, simple: false, dice: null, type: null, properties: ["Special"], entries: ["It holds."] },
    { name: "Lamp sword", source: "XPHB", edition: "2024", ranged: false, simple: false, dice: "1d8", twoHanded: "1d10", type: "Slashing", properties: ["Finesse", "Versatile"], mastery: "Shine" },
  ]);
});

test("texts of properties by edition, and of masteries", () => {
  const { properties, masteries } = prepareWeapons(FILE);
  assert.deepEqual(properties["2014"].Finesse, ["Old bend."]);
  assert.deepEqual(properties["2024"], { Finesse: ["New bend."], Versatile: ["Two ways."] });
  assert.deepEqual(masteries, { Shine: ["It shines."] });
});
