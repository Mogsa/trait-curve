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
