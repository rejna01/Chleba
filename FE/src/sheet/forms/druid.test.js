import { test } from "node:test";
import assert from "node:assert/strict";
import { druidOf, formOptions, limitText, unfit, usesOf } from "./druid.js";

const f = (level, name, entries = []) => ({ level, name, entries });
const SHAPE = f(2, "Wild Shape", ["The {@creature Mouse|AAA} and {@creature Pony|AAA} are recommended."]);
const druid = (edition, subclass = null) => ({ name: "Druid", edition, features: [f(1, "Songs"), SHAPE, f(18, "Beast Spells")], subclass });
const moon = (source) => ({
  name: "Moon",
  source,
  features: [f(2, "Circle Forms"), source === "XPHB" ? f(6, "Improved Circle Forms") : f(10, "Elemental Wild Shape")],
});
const at = (level, edition = "2024", subclass) => druidOf([{ name: "Druid", level }], [druid(edition, subclass)]);

test("limits by level and edition", () => {
  const limits = (edition, level) => {
    const d = at(level, edition);
    return d && [d.known, d.cr, d.fly, d.swim, d.temp];
  };
  assert.equal(limits("2024", 1), null);
  for (const level of [2, 3]) assert.deepEqual(limits("2024", level), [4, 0.25, false, true, level]);
  for (const level of [4, 7]) assert.deepEqual(limits("2024", level), [6, 0.5, false, true, level]);
  for (const level of [8, 20]) assert.deepEqual(limits("2024", level), [8, 1, true, true, level]);
  assert.deepEqual(
    [2, 4, 8].map((l) => limits("2014", l)),
    [[null, 0.25, false, false, 0], [null, 0.5, false, true, 0], [null, 1, true, true, 0]],
  );
  assert.deepEqual([at(17).casts, at(18).casts], [false, true]);
  assert.deepEqual(
    [limitText(at(2, "2014")), limitText(at(4)), limitText(at(8))],
    ["CR do 1/4, bez létání a plavání", "CR do 1/2, bez létání", "CR do 1"],
  );
});

test("the Circle of the Moon", () => {
  for (const [edition, source] of [["2014", "PHB"], ["2024", "XPHB"], ["2024", "PHB"]])
    assert.deepEqual([3, 5, 6, 9, 14].map((l) => at(l, edition, moon(source)).cr), [1, 1, 2, 3, 4], source);
  const now = at(9, "2024", moon("XPHB"));
  assert.deepEqual([now.temp, now.circleAc, now.circleSave, now.circleSpells, now.elementals], [27, true, true, true, false]);
  const old = at(10, "2024", moon("PHB")); // the old circle of a druid of 2024
  assert.deepEqual([old.temp, old.circleAc, old.elementals], [10, false, true]);
  assert.equal(at(9, "2014", moon("PHB")).elementals, false);
  // another book with the new feature in it
  const reprint = { ...moon("XPHB"), source: "BBB" };
  reprint.features = reprint.features.map((x) => ({ ...x, source: "XPHB" }));
  assert.deepEqual([at(9, "2024", reprint).temp, at(9, "2024", reprint).circleAc], [27, true]);
  // a known form before the list of creatures is there
  assert.deepEqual([usesOf({ name: "Fire Elemental" }, old), usesOf({ name: "Mouse" }, old)], [2, 1]);
});

test("only the Druid class counts, whatever the others are", () => {
  const monk = { name: "Monk", edition: "2024", features: [f(1, "Wild Shape")], subclass: null };
  const both = druidOf([{ name: "Monk", level: 3 }, { name: "Druid", level: 4 }], [monk, druid("2014")]);
  assert.deepEqual([both.level, both.old2014, both.cr], [4, true, 0.5]);
  assert.equal(druidOf([{ name: "Monk", level: 3 }], [monk]), null);
  assert.equal(druidOf([{ name: "Druid", level: 9 }], [undefined]), null); // not loaded
  assert.equal(druidOf([{ name: "Druid", level: 9 }], ["failed"]), null);
  assert.equal(druidOf([], []), null);
});

test("Starry Form and the recommended forms come from the features", () => {
  const starry = f(3, "Starry Form", ["Choose:", { type: "entries", name: "Bow", entries: ["It shoots."] }, { name: "Cup", entries: ["It heals."] }]);
  const stars = { name: "Stars", source: "XPHB", features: [starry, f(10, "Twinkling Constellations")] };
  assert.deepEqual(at(3, "2024", stars).stars.map((s) => s.name), ["Bow", "Cup"]);
  assert.deepEqual([at(3, "2024", stars).switching, at(10, "2024", stars).switching, at(2, "2024", stars).stars], [false, true, []]);
  assert.deepEqual(at(2).recommended, [{ name: "Mouse", source: "AAA" }, { name: "Pony", source: "AAA" }]);
});

const beast = (name, cr, speeds = { walk: 30 }, more = {}) => ({ name, source: "AAA", type: "beast", cr, speeds, ...more });

test("why a creature isn't allowed", () => {
  const why = (line, d = at(4)) => unfit(line, d);
  assert.equal(why(beast("Mouse", "0")), null);
  assert.equal(why(beast("Bear", "1/2"), at(2)), "CR 1/2, smíš do 1/4");
  assert.equal(why(beast("Bird", "1/4", { walk: 5, fly: 60 })), "létá");
  assert.equal(why(beast("Bird", "1/4", { walk: 5, fly: 60 }), at(8)), null);
  assert.equal(why(beast("Fish", "0", { swim: 40 }), at(2, "2014")), "plave");
  assert.equal(why(beast("Fish", "0", { swim: 40 }), at(2)), null);
  assert.equal(why(beast("Odd", undefined)), "neznámé CR");
  assert.equal(why({ ...beast("Swarm of Mice", "1/4"), type: "swarm of tiny beasts", swarm: true }), "swarm");
  assert.equal(why({ ...beast("Ghost", "1/4"), type: "undead" }), "není beast");
  assert.equal(why(beast("Pet", "1/4", {}, { by: "Ranger" })), "jen pro společníky");
  const fire = { name: "Fire Elemental", source: "MM", type: "elemental", cr: "5" };
  const old = at(10, "2014", moon("PHB"));
  assert.deepEqual([why(fire), why(fire, old)], ["není beast", null]);
  assert.deepEqual([usesOf(fire, old), usesOf(beast("Mouse", "0"), at(4))], [2, 1]);
});

test("forms to add", () => {
  const list = [
    beast("Mouse", "0"), beast("Wolf", "1/4"), beast("Bear", "1/2"), beast("Dire Wolf", "1"),
    { ...beast("Elk", "1/4"), source: "BBB" }, { ...beast("Wolf Lord", "1/4"), type: "fey" },
  ];
  const options = (more) => formOptions({ list, druid: at(4), ticked: new Set(["AAA"]), known: [{ name: "Mouse", source: "AAA" }], ...more });
  const names = (r) => r.lines.map((l) => l.name);
  assert.deepEqual([names(options()), options().hidden], [["Bear", "Wolf"], 1]);
  assert.deepEqual(names(options({ all: true })), ["Dire Wolf", "Bear", "Wolf"]);
  assert.deepEqual(
    options({ all: true, search: "wolf" }).lines.map((l) => [l.name, l.why]),
    [["Wolf", null], ["Wolf Lord", "není beast"], ["Dire Wolf", "CR 1, smíš do 1/2"]],
  );
  const many = Array.from({ length: 60 }, (_, i) => beast(`B${i}`, "0"));
  assert.deepEqual([options({ list: many }).lines.length, options({ list: many }).more], [50, 10]);
});
