const test = require("node:test");
const assert = require("node:assert");
const Core = require("../core.js");

test("module loads and exposes constants", () => {
  assert.strictEqual(Core.Z_RANGE, 3.2);
  assert.ok(Array.isArray(Core.PALETTE));
  assert.strictEqual(Core.PALETTE.length, 6);
});

test("zToPercentile maps the standard reference points", () => {
  assert.ok(Math.abs(Core.zToPercentile(0) - 50) < 0.001);
  assert.ok(Math.abs(Core.zToPercentile(1) - 84.13) < 0.5);
  assert.ok(Math.abs(Core.zToPercentile(-1) - 15.87) < 0.5);
  assert.ok(Math.abs(Core.zToPercentile(2) - 97.72) < 0.5);
});

test("percentileToZ inverts zToPercentile", () => {
  assert.ok(Math.abs(Core.percentileToZ(50) - 0) < 0.01);
  assert.ok(Math.abs(Core.percentileToZ(Core.zToPercentile(1)) - 1) < 0.01);
  assert.ok(Math.abs(Core.percentileToZ(Core.zToPercentile(-1.5)) + 1.5) < 0.01);
});

test("clampPercentile keeps values inside the drawn curve range", () => {
  const max = Core.zToPercentile(Core.Z_RANGE);
  const min = Core.zToPercentile(-Core.Z_RANGE);
  assert.strictEqual(Core.clampPercentile(150), max);
  assert.strictEqual(Core.clampPercentile(-5), min);
  assert.strictEqual(Core.clampPercentile(50), 50);
});

test("fraction maps across the curve range", () => {
  assert.ok(Math.abs(Core.fractionToZ(0) + Core.Z_RANGE) < 1e-9);
  assert.ok(Math.abs(Core.fractionToZ(1) - Core.Z_RANGE) < 1e-9);
  assert.ok(Math.abs(Core.fractionToZ(0.5)) < 1e-9);
  assert.ok(Math.abs(Core.zToFraction(0) - 0.5) < 1e-9);
});

test("fraction <-> percentile convenience functions agree", () => {
  assert.ok(Math.abs(Core.fractionToPercentile(0.5) - 50) < 0.001);
  const f = Core.percentileToFraction(84.13);
  assert.ok(Math.abs(Core.fractionToPercentile(f) - 84.13) < 0.1);
});

test("defaultState has one starter trait and no people", () => {
  const s = Core.defaultState();
  assert.strictEqual(s.v, 1);
  assert.strictEqual(s.traits.length, 1);
  assert.deepStrictEqual(s.people, []);
});

test("encode/decode round-trips, including unicode", () => {
  const s = { v: 1, traits: ["Cöurage", "自律"], people: [
    { name: "Mörgan", color: "#ef4444", ratings: { "Cöurage": 84 } }
  ]};
  const round = Core.decodeState(Core.encodeState(s));
  assert.deepStrictEqual(round, s);
});

test("decodeState returns null on garbage", () => {
  assert.strictEqual(Core.decodeState("!!!not base64!!!"), null);
  assert.strictEqual(Core.decodeState("YWJj"), null); // valid b64 but not our JSON shape
});

test("addTrait appends and rejects blanks and case-insensitive duplicates", () => {
  let s = Core.defaultState();
  let r = Core.addTrait(s, "Courage");
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.state.traits, ["Self-discipline", "Courage"]);
  assert.strictEqual(Core.addTrait(r.state, "  courage ").ok, false);
  assert.strictEqual(Core.addTrait(r.state, "   ").ok, false);
});

test("removeTrait drops the trait and strips it from people", () => {
  let s = { v: 1, traits: ["A", "B"], people: [
    { name: "M", color: "#ef4444", ratings: { "A": 50, "B": 70 } }
  ]};
  let s2 = Core.removeTrait(s, "A");
  assert.deepStrictEqual(s2.traits, ["B"]);
  assert.deepStrictEqual(s2.people[0].ratings, { "B": 70 });
});

test("addPerson assigns a distinct color and rejects duplicate names", () => {
  let s = Core.defaultState();
  let r1 = Core.addPerson(s, "Morgan");
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(r1.state.people[0].color, Core.PALETTE[0]);
  let r2 = Core.addPerson(r1.state, "Sam");
  assert.strictEqual(r2.state.people[1].color, Core.PALETTE[1]);
  assert.strictEqual(Core.addPerson(r2.state, "morgan").ok, false);
});

test("setRating clamps and stores per person/trait", () => {
  let s = { v: 1, traits: ["A"], people: [
    { name: "M", color: "#ef4444", ratings: {} }
  ]};
  let s2 = Core.setRating(s, "M", "A", 150);
  assert.strictEqual(s2.people[0].ratings["A"], Core.clampPercentile(150));
  let s3 = Core.setRating(s2, "M", "A", 60);
  assert.strictEqual(s3.people[0].ratings["A"], 60);
});

test("decodeState rejects a person with a non-hex (injection) color", () => {
  const evil = { v: 1, traits: ["A"], people: [
    { name: "M", color: '#fff" onmouseover="alert(1)', ratings: { "A": 50 } }
  ]};
  assert.strictEqual(Core.decodeState(Core.encodeState(evil)), null);
});

test("mutations do not modify their input (immutability)", () => {
  const s = Core.defaultState();
  const before = JSON.stringify(s);
  Core.addTrait(s, "Courage");
  Core.addPerson(s, "Morgan");
  assert.strictEqual(JSON.stringify(s), before);
});

test("setRating is a no-op for an unknown person or trait", () => {
  const s = { v: 1, traits: ["A"], people: [{ name: "M", color: "#ef4444", ratings: {} }] };
  assert.deepStrictEqual(Core.setRating(s, "Nobody", "A", 50), s);
  assert.deepStrictEqual(Core.setRating(s, "M", "Unknown", 50), s);
});

test("nextColor wraps around once the palette is exhausted", () => {
  let s = Core.defaultState();
  for (let i = 0; i < Core.PALETTE.length; i++) {
    s = Core.addPerson(s, "P" + i).state;
  }
  assert.strictEqual(Core.nextColor(s), Core.PALETTE[0]);
});

test("removePerson drops that person and leaves others and traits intact", () => {
  let s = { v: 1, traits: ["A", "B"], people: [
    { name: "M", color: "#ef4444", ratings: { "A": 50 } },
    { name: "S", color: "#3b82f6", ratings: { "B": 80 } }
  ]};
  let s2 = Core.removePerson(s, "M");
  assert.deepStrictEqual(s2.people.map(function (p) { return p.name; }), ["S"]);
  assert.deepStrictEqual(s2.traits, ["A", "B"]);
  assert.deepStrictEqual(s2.people[0].ratings, { "B": 80 });
  // removing an unknown name is a no-op
  assert.deepStrictEqual(Core.removePerson(s, "Nobody").people.length, 2);
});
