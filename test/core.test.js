const test = require("node:test");
const assert = require("node:assert");
const Core = require("../core.js");

test("module loads and exposes constants", () => {
  assert.strictEqual(Core.Z_RANGE, 3.2);
  assert.ok(Array.isArray(Core.PALETTE));
  assert.strictEqual(Core.PALETTE.length, 6);
});
