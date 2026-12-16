// Invented data in the dataset's format; no text from the books.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tablesOf, usesOf, handWritten } = require("../rules/uses");
const { prepareClasses } = require("../rules/features");
const { prepareFeats } = require("../rules/feats");

const row = (n) => [n, 0, 0];
const twenty = (f) => Array.from({ length: 20 }, (_, i) => f(i + 1));

test("slots and who casts how", () => {
  const groups = [{ colLabels: ["Cantrips"], rows: twenty(() => [2]) }, { rowsSpellProgression: twenty(row) }];
  const t = tablesOf(groups, "1/2", "2014");
  assert.equal(t.caster, "1/2");
  assert.deepEqual(t.slots[4], [5, 0, 0]);
  assert.equal("resources" in t, false);
  assert.deepEqual(tablesOf(undefined, undefined, "2024"), {});
});

test("pact slots, with a slot level as a number or as a tag", () => {
  const rows = twenty((l) => [l < 2 ? 1 : 2, l < 3 ? 1 : "{@filter 2nd|spells|level=2}"]);
  const t = tablesOf([{ colLabels: ["Spell Slots", "Slot Level"], rows }], "pact", "2014");
  assert.deepEqual([t.pact[0], t.pact[1], t.pact[2]], [[1, 1], [2, 1], [2, 2]]);
  assert.equal("slots" in t, false);
});

test("counted columns of the class table", () => {
  const rows = twenty((l) => [l === 20 ? "Unlimited" : String(l), { type: "bonus", value: 2 }]);
  const t = (edition) => tablesOf([{ colLabels: ["Rages", "Rage Damage"], rows }], undefined, edition);
  const [rages, ...others] = t("2014").resources;
  assert.deepEqual(others, []);
  assert.deepEqual([rages.name, rages.rest, rages.max.levels[0], rages.max.levels[19]], ["Rages", "long", 1, -1]);
  assert.equal(t("2024").resources[0].rest, "one-short");
});

const uses = (...entries) => usesOf("Trick", entries);
const one = (max, rest, name = "Trick") => [{ name, max, rest, text: true }];

test("once, until a rest", () => {
  for (const s of [
    "Once you use this feature, you can't use it again until you finish a {@variantrule Long Rest|XPHB}.",
    "Once you use this feature, you can't do so again until you finish a long rest.",
    "After you do it in this way, you can't use this feature again until you finish a long rest.",
    "You must finish a long rest before you can use this feature again.",
    "To use this feature again, you must finish a long rest.",
    "Once you perform it, you can't do so again until you start a long rest.",
    "Once you use this feature, you can't use it again until you finish 1d4 long rests.",
    "After you regain uses of Anger in this way, you can't do so again until you finish a Long Rest.",
    "Once it is active, the knight can't do so again until he or she finishes a long rest.",
    "You can cast {@spell Shield} once without a spell slot, and you regain the ability to do so when you finish a Long Rest.",
  ])
    assert.deepEqual(uses(s), one({ n: 1 }, "long"), s);
  assert.deepEqual(uses("Once you use it, you can't use it again until you finish a Short Rest or Long Rest."), one({ n: 1 }, "short"));
  assert.deepEqual(uses("Once you use it, you can't use it again until you finish a short or long rest."), one({ n: 1 }, "short"));
});

test("several uses", () => {
  const again = " You regain all expended uses when you finish a long rest.";
  assert.deepEqual(uses("You can use this feature twice." + again), one({ n: 2 }, "long"));
  assert.deepEqual(uses("You can use this feature three times." + again), one({ n: 3 }, "long"));
  assert.deepEqual(
    uses("You can use this feature a number of times equal to your Wisdom modifier (minimum of once), and you regain all expended uses when you finish a Long Rest."),
    one({ ability: "wis", min: 1 }, "long"),
  );
  assert.deepEqual(uses("You can do it a number of times equal to 1 + your Charisma modifier." + again), one({ ability: "cha", plus: 1 }, "long"));
  assert.deepEqual(uses("You can do it a number of times equal to your proficiency bonus." + again), one({ prof: 1 }, "long"));
  assert.deepEqual(uses("You can do it a number of times equal to twice your Proficiency Bonus." + again), one({ prof: 2 }, "long"));
  assert.deepEqual(
    uses("You can use this twice. You regain one expended use when you finish a Short Rest, and you regain all expended uses when you finish a Long Rest."),
    one({ n: 2 }, "one-short"),
  );
  assert.deepEqual(
    uses("You have a number of Moon Points equal to your Proficiency Bonus. You regain your expended Moon Points when you finish a Long Rest."),
    one({ prof: 1 }, "long", "Moon Points"),
  );
  assert.deepEqual(uses("You have two uses of this ability, and you regain all of them when you finish a short or long rest."), one({ n: 2 }, "short"));
  assert.deepEqual(uses("You gain 2 odd points. You regain all spent odd points when you finish a long rest."), one({ n: 2 }, "long", "Odd Points"));
  for (const s of [
    "Once you cast either spell in this way, you can't cast that spell in this way again until you finish a Long Rest.",
    "You can cast each spell once without a spell slot, and you regain the ability to cast it in that way when you finish a Long Rest.",
  ])
    assert.deepEqual(uses(s), one({ n: 2 }, "long"), s);
});

test("a rest that isn't about uses", () => {
  for (const s of [
    "The ward lasts until you finish a long rest.",
    "Whenever you finish a long rest, you can change your list of prepared spells.",
    "If it succeeds, you can't use this feature on it again until you finish a long rest.",
    "On a success, you can't use this feature on the attacker again until you finish a long rest.",
    "That creature can't benefit from it again until it finishes a long rest.",
    "You regain all expended spell slots when you finish a long rest.",
  ])
    assert.deepEqual(uses(s), [], s);
  assert.deepEqual(uses({ type: "options", entries: ["Once you use it, you can't use it again until you finish a long rest."] }), []);
});

test("a list to choose from isn't counted, a list of what you get is", () => {
  const list = { type: "options", entries: [{ type: "entries", name: "Jump", entries: ["Once you jump, you can't do so again until you finish a short rest."] }] };
  assert.deepEqual(uses("Choose one of the following options.", list), []);
  assert.deepEqual(uses("You learn new ways to move, detailed below.", list), one({ n: 1 }, "short"));
});

test("named parts are told apart; a single use has the feature's name", () => {
  const part = (name, rest) => ({ type: "entries", name, entries: [`Once you use it, you can't use it again until you finish a ${rest} rest.`] });
  assert.deepEqual(uses("You learn two.", part("Fire", "long"), part("Ice", "short")), [
    ...one({ n: 1 }, "long", "Fire"),
    ...one({ n: 1 }, "short", "Ice"),
  ]);
  assert.deepEqual(uses(part("Number of Uses", "long")), one({ n: 1 }, "long"));
});

const HAND = { features: { "Ranger|2014|Aim": { max: { n: 2 }, rest: "short" }, "*|2014|Run": null, "Scout|*|Both": [{ name: "A", max: { n: 1 }, rest: "long" }, { name: "B", max: { n: 2 }, rest: "long" }], "Scout|*|Hide": { max: { n: 3 }, rest: "long", name: "Hides" } } };

test("the hand-written file: for one class or edition, or any", () => {
  assert.deepEqual(handWritten(HAND, "Ranger", "2014", "Aim"), [{ name: "Aim", max: { n: 2 }, rest: "short" }]);
  assert.equal(handWritten(HAND, "Ranger", "2024", "Aim"), undefined);
  assert.deepEqual(handWritten(HAND, "Bard", "2014", "Run"), []);
  assert.deepEqual(handWritten(HAND, "Scout", "2024", "Both").map((u) => u.name), ["A", "B"]);
  assert.deepEqual(handWritten(HAND, "Scout", "2024", "Hide"), [{ name: "Hides", max: { n: 3 }, rest: "long" }]);
});

test("a class file has the uses of its features, and tables also for copies", () => {
  const ONCE = "Once you use it, you can't use it again until you finish a long rest.";
  const feature = (name, level, more) => ({ name, className: "Barbarian", classSource: "X", source: "X", level, entries: [ONCE], ...more });
  const table = [{ colLabels: ["Rages"], rows: twenty(() => ["2"]) }];
  const files = prepareClasses({
    classFiles: [{
      class: [
        { name: "Barbarian", source: "X", edition: "one", classTableGroups: table, classFeatures: ["Rage|Barbarian|X|1", "Shout|Barbarian|X|2", "Maybe|Barbarian|X|3"] },
        { name: "Shaman", source: "Y", _copy: { name: "Barbarian", source: "X" } },
      ],
      classFeature: [feature("Rage", 1), feature("Shout", 2), feature("Maybe", 3, { isClassFeatureVariant: true })],
      subclass: [
        { name: "Seer", shortName: "Seer", source: "X", className: "Barbarian", classSource: "X", casterProgression: "1/3", subclassTableGroups: [{ rowsSpellProgression: twenty(row) }], subclassFeatures: [] },
        { name: "Seer", shortName: "Seer", source: "X", className: "Shaman", classSource: "Y", _copy: { name: "Seer", shortName: "Seer", source: "X", className: "Barbarian", classSource: "X" } },
      ],
    }],
    optionalFeatures: {},
  });
  const cls = files.get("barbarian-x.json");
  assert.equal(cls.resources[0].name, "Rages");
  assert.equal("uses" in cls.features[0], false); // the table counts it
  assert.deepEqual(cls.features[1].uses, [{ name: "Shout", max: { n: 1 }, rest: "long", text: true }]);
  assert.equal("uses" in cls.features[2], false); // optional: not known if the player has it
  assert.equal(files.get("shaman-y.json").resources[0].name, "Rages");
  for (const f of ["barbarian-x.json", "shaman-y.json"]) assert.equal(files.get(f).subclasses[0].caster, "1/3", f);
});

test("a feat's line has its uses", () => {
  const { list } = prepareFeats([
    { name: "Duck", source: "X", entries: ["Once you duck, you can't do so again until you finish a short rest."] },
    { name: "Plain", source: "X", entries: ["You run."] },
  ]);
  assert.deepEqual(list[0].uses, [{ name: "Duck", max: { n: 1 }, rest: "short", text: true }]);
  assert.equal("uses" in list[1], false);
});

test("a subclass of the older rules under a newer class keeps its own edition", () => {
  const cls = { name: "Druid", source: "N", edition: "one", classFeatures: [] };
  const sub = (edition, source) => ({ name: "Light Domain", shortName: "Light", source, edition, className: "Druid", classSource: "N", subclassFeatures: [`Warding Flare|Druid|N|Light|${source}|3`] });
  const text = (source) => ({ name: "Warding Flare", className: "Druid", classSource: "N", subclassShortName: "Light", subclassSource: source, source, level: 3, entries: ["You flare."] });
  const files = prepareClasses({
    classFiles: [{ class: [cls], subclass: [sub("classic", "O"), sub("one", "N")], subclassFeature: [text("O"), text("N")] }],
    optionalFeatures: {},
  });
  const [old, now] = ["O", "N"].map((s) => files.get("druid-n.json").subclasses.find((x) => x.source === s).features[0]);
  assert.equal("uses" in old, false);
  assert.equal(now.uses[0].later["6"], "short");
});
