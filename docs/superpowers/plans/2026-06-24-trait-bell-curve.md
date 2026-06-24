# Trait Bell-Curve Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A single static web page where you place yourself on a per-trait bell curve (as a percentile), add/remove traits, and share a link so a friend can add their own dots and send it back.

**Architecture:** Vanilla HTML/CSS/JS, zero dependencies, no backend, no build step. Pure logic lives in `core.js` (geometry-independent math + state operations) and is unit-tested in Node. `app.js` handles the DOM, SVG rendering, and drag input. All state is serialized into the URL hash (`#d=<url-safe base64 JSON>`) and mirrored to `localStorage`. Hosted as static files on GitHub Pages.

**Tech Stack:** HTML5, CSS, vanilla JavaScript (ES5-compatible, non-module scripts), Node's built-in `node:test` runner (no installs). `core.js` uses a dual-export shim (`window.TraitCore` in the browser, `module.exports` in Node) so the same file runs in both and `file://` double-click previews still work.

---

## File Structure

- `package.json` — name + `test` script only, **no dependencies**, CommonJS (no `"type":"module"`).
- `.gitignore` — ignore `.DS_Store`.
- `core.js` — pure functions: percentile↔σ↔fraction math, state encode/decode, state mutations. No DOM. Dual-export shim.
- `app.js` — reads/writes hash + localStorage, renders the top bar and trait rows, draws SVG curves + dots, handles drag, add/remove trait, add person, editing selector, copy-link. Browser-only.
- `index.html` — markup shell + `<script src="core.js">` then `<script src="app.js">`.
- `styles.css` — layout and visual styling.
- `test/core.test.js` — `node:test` unit tests for everything in `core.js`.
- `README.md` — what it is + how to run/host (written in the hosting task).

### `core.js` public API (the contract every task relies on)

```
// Constants
TraitCore.Z_RANGE         // 3.2  — curve drawn over [-Z_RANGE, +Z_RANGE]
TraitCore.PALETTE         // ["#ef4444","#3b82f6","#10b981","#f59e0b","#8b5cf6","#ec4899"]

// Math (geometry-independent; pure)
TraitCore.erf(x)                       -> number
TraitCore.zToPercentile(z)             -> number 0..100
TraitCore.percentileToZ(p)             -> number (bisection inverse)
TraitCore.clampPercentile(p)           -> number, clamped to curve's valid percentile range
TraitCore.fractionToZ(f)               -> number   (f in 0..1 across the curve)
TraitCore.zToFraction(z)               -> number   (0..1)
TraitCore.fractionToPercentile(f)      -> number 0..100 (clamped)
TraitCore.percentileToFraction(p)      -> number 0..1

// State
TraitCore.defaultState()               -> {v,traits,people}
TraitCore.encodeState(state)           -> string (url-safe base64)
TraitCore.decodeState(str)             -> state object, or null if invalid
TraitCore.addTrait(state, name)        -> {ok:true, state} | {ok:false, error}
TraitCore.removeTrait(state, name)     -> state            (also strips that trait from every person)
TraitCore.addPerson(state, name)       -> {ok:true, state} | {ok:false, error}
TraitCore.setRating(state, person, trait, percentile) -> state (percentile clamped)
TraitCore.nextColor(state)             -> string (first PALETTE color not in use)
```

State shape:
```js
{ v: 1,
  traits: ["Courage"],                               // ordered master list
  people: [ { name: "Morgan", color: "#ef4444", ratings: { "Courage": 84 } } ] }
```

---

## Task 1: Project scaffold

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `test/core.test.js` (placeholder smoke test)
- Create: `core.js` (empty shim)

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "trait-curve",
  "version": "1.0.0",
  "private": true,
  "description": "Place yourself on a per-trait bell curve and share with a friend.",
  "scripts": {
    "test": "node --test"
  }
}
```

- [ ] **Step 2: Create `.gitignore`**

```
.DS_Store
```

- [ ] **Step 3: Create `core.js` with the dual-export shim and constants**

```js
(function (root) {
  var Z_RANGE = 3.2;
  var PALETTE = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"];

  var TraitCore = {
    Z_RANGE: Z_RANGE,
    PALETTE: PALETTE
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = TraitCore;
  } else {
    root.TraitCore = TraitCore;
  }
})(typeof window !== "undefined" ? window : globalThis);
```

- [ ] **Step 4: Create `test/core.test.js` smoke test**

```js
const test = require("node:test");
const assert = require("node:assert");
const Core = require("../core.js");

test("module loads and exposes constants", () => {
  assert.strictEqual(Core.Z_RANGE, 3.2);
  assert.ok(Array.isArray(Core.PALETTE));
  assert.strictEqual(Core.PALETTE.length, 6);
});
```

- [ ] **Step 5: Run tests, verify pass**

Run: `cd /Users/morgan/Desktop/experimentation/trait-curve && node --test`
Expected: 1 test passing.

- [ ] **Step 6: Commit**

```bash
git add package.json .gitignore core.js test/core.test.js
git commit -m "chore: scaffold trait-curve project"
```

---

## Task 2: Percentile ↔ σ math

**Files:**
- Modify: `core.js`
- Modify: `test/core.test.js`

- [ ] **Step 1: Write failing tests**

Append to `test/core.test.js`:
```js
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
```

- [ ] **Step 2: Run, verify fail**

Run: `node --test`
Expected: FAIL — `Core.zToPercentile is not a function`.

- [ ] **Step 3: Implement the math in `core.js`**

Inside the IIFE, before the `TraitCore` object literal, add:
```js
  function erf(x) {
    var sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    var a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741,
        a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    var t = 1 / (1 + p * x);
    var y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    return sign * y;
  }

  function zToPercentile(z) {
    return 100 * 0.5 * (1 + erf(z / Math.SQRT2));
  }

  var P_MIN = zToPercentile(-Z_RANGE);
  var P_MAX = zToPercentile(Z_RANGE);

  function clampPercentile(p) {
    if (p < P_MIN) return P_MIN;
    if (p > P_MAX) return P_MAX;
    return p;
  }

  function percentileToZ(p) {
    p = clampPercentile(p);
    var lo = -Z_RANGE, hi = Z_RANGE, mid;
    for (var i = 0; i < 40; i++) {
      mid = (lo + hi) / 2;
      if (zToPercentile(mid) < p) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
```

Then add these to the `TraitCore` object literal:
```js
    erf: erf,
    zToPercentile: zToPercentile,
    percentileToZ: percentileToZ,
    clampPercentile: clampPercentile,
```

- [ ] **Step 4: Run, verify pass**

Run: `node --test`
Expected: all passing.

- [ ] **Step 5: Commit**

```bash
git add core.js test/core.test.js
git commit -m "feat: add percentile/sigma conversion math"
```

---

## Task 3: Fraction (position) mappings

**Files:**
- Modify: `core.js`
- Modify: `test/core.test.js`

- [ ] **Step 1: Write failing tests**

Append to `test/core.test.js`:
```js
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
```

- [ ] **Step 2: Run, verify fail**

Run: `node --test`
Expected: FAIL — `Core.fractionToZ is not a function`.

- [ ] **Step 3: Implement in `core.js`**

Add inside the IIFE (after `percentileToZ`):
```js
  function clamp01(f) { return f < 0 ? 0 : (f > 1 ? 1 : f); }
  function fractionToZ(f) { return -Z_RANGE + clamp01(f) * 2 * Z_RANGE; }
  function zToFraction(z) { return (z + Z_RANGE) / (2 * Z_RANGE); }
  function fractionToPercentile(f) { return clampPercentile(zToPercentile(fractionToZ(f))); }
  function percentileToFraction(p) { return zToFraction(percentileToZ(p)); }
```

Add to the `TraitCore` object literal:
```js
    fractionToZ: fractionToZ,
    zToFraction: zToFraction,
    fractionToPercentile: fractionToPercentile,
    percentileToFraction: percentileToFraction,
```

- [ ] **Step 4: Run, verify pass**

Run: `node --test`
Expected: all passing.

- [ ] **Step 5: Commit**

```bash
git add core.js test/core.test.js
git commit -m "feat: add fraction/position mapping helpers"
```

---

## Task 4: State encode / decode / default

**Files:**
- Modify: `core.js`
- Modify: `test/core.test.js`

- [ ] **Step 1: Write failing tests**

Append to `test/core.test.js`:
```js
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
```

- [ ] **Step 2: Run, verify fail**

Run: `node --test`
Expected: FAIL — `Core.defaultState is not a function`.

- [ ] **Step 3: Implement in `core.js`**

Add inside the IIFE:
```js
  function defaultState() {
    return { v: 1, traits: ["Self-discipline"], people: [] };
  }

  function encodeState(state) {
    var json = JSON.stringify(state);
    var b64 = btoa(unescape(encodeURIComponent(json)));
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function isValidState(s) {
    return s && typeof s === "object" &&
      Array.isArray(s.traits) && Array.isArray(s.people);
  }

  function decodeState(str) {
    try {
      var b64 = String(str).replace(/-/g, "+").replace(/_/g, "/");
      var json = decodeURIComponent(escape(atob(b64)));
      var s = JSON.parse(json);
      return isValidState(s) ? s : null;
    } catch (e) {
      return null;
    }
  }
```

Add to the `TraitCore` object literal:
```js
    defaultState: defaultState,
    encodeState: encodeState,
    decodeState: decodeState,
```

Note: `btoa`/`atob`/`escape`/`unescape` are globals in both modern browsers and Node 16+.

- [ ] **Step 4: Run, verify pass**

Run: `node --test`
Expected: all passing.

- [ ] **Step 5: Commit**

```bash
git add core.js test/core.test.js
git commit -m "feat: add state encode/decode and default state"
```

---

## Task 5: State mutations

**Files:**
- Modify: `core.js`
- Modify: `test/core.test.js`

- [ ] **Step 1: Write failing tests**

Append to `test/core.test.js`:
```js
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
```

- [ ] **Step 2: Run, verify fail**

Run: `node --test`
Expected: FAIL — `Core.addTrait is not a function`.

- [ ] **Step 3: Implement in `core.js`**

Add inside the IIFE:
```js
  function clone(state) { return JSON.parse(JSON.stringify(state)); }
  function norm(name) { return String(name == null ? "" : name).trim(); }

  function nextColor(state) {
    var used = state.people.map(function (p) { return p.color; });
    for (var i = 0; i < PALETTE.length; i++) {
      if (used.indexOf(PALETTE[i]) === -1) return PALETTE[i];
    }
    return PALETTE[state.people.length % PALETTE.length];
  }

  function addTrait(state, name) {
    var n = norm(name);
    if (!n) return { ok: false, error: "Trait name cannot be empty" };
    var dup = state.traits.some(function (t) { return t.toLowerCase() === n.toLowerCase(); });
    if (dup) return { ok: false, error: "That trait already exists" };
    var s = clone(state);
    s.traits.push(n);
    return { ok: true, state: s };
  }

  function removeTrait(state, name) {
    var s = clone(state);
    s.traits = s.traits.filter(function (t) { return t !== name; });
    s.people.forEach(function (p) { delete p.ratings[name]; });
    return s;
  }

  function addPerson(state, name) {
    var n = norm(name);
    if (!n) return { ok: false, error: "Name cannot be empty" };
    var dup = state.people.some(function (p) { return p.name.toLowerCase() === n.toLowerCase(); });
    if (dup) return { ok: false, error: "That name already exists" };
    var s = clone(state);
    s.people.push({ name: n, color: nextColor(s), ratings: {} });
    return { ok: true, state: s };
  }

  function setRating(state, person, trait, percentile) {
    var s = clone(state);
    var p = s.people.filter(function (x) { return x.name === person; })[0];
    if (p && s.traits.indexOf(trait) !== -1) {
      p.ratings[trait] = clampPercentile(percentile);
    }
    return s;
  }
```

Add to the `TraitCore` object literal:
```js
    nextColor: nextColor,
    addTrait: addTrait,
    removeTrait: removeTrait,
    addPerson: addPerson,
    setRating: setRating,
```

- [ ] **Step 4: Run, verify pass**

Run: `node --test`
Expected: all passing.

- [ ] **Step 5: Commit**

```bash
git add core.js test/core.test.js
git commit -m "feat: add trait/person/rating state mutations"
```

---

## Task 6: HTML shell + styles

**Files:**
- Create: `index.html`
- Create: `styles.css`

No unit tests — manual visual verification.

- [ ] **Step 1: Create `index.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Where I Stand — trait bell curves</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="topbar">
    <h1>Where I Stand</h1>
    <p class="tagline">Place yourself on the curve, then share with a friend.</p>
    <div class="controls">
      <div id="legend" class="legend"></div>
      <div class="control-row">
        <label class="editing">Editing:
          <select id="editing-select"></select>
        </label>
        <button id="add-person-btn" type="button">+ Add person</button>
      </div>
      <form id="add-trait-form" class="control-row">
        <input id="add-trait-input" type="text" placeholder="Add a trait (e.g. Courage)" autocomplete="off">
        <button type="submit">Add trait</button>
      </form>
      <button id="copy-link-btn" type="button" class="primary">Copy my link</button>
    </div>
  </header>

  <main id="rows" class="rows"></main>
  <div id="toast" class="toast" hidden></div>

  <script src="core.js"></script>
  <script src="app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create `styles.css`**

```css
:root {
  --bg: #f8fafc; --panel: #ffffff; --ink: #1e293b; --muted: #64748b;
  --line: #e2e8f0; --curve: #6366f1; --accent: #4f46e5;
  --shadow: 0 1px 3px rgba(15,23,42,.08), 0 8px 24px rgba(15,23,42,.05);
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--ink);
  font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
.topbar { max-width: 760px; margin: 0 auto; padding: 28px 20px 8px; }
.topbar h1 { margin: 0; font-size: 28px; letter-spacing: -.02em; }
.tagline { margin: 4px 0 18px; color: var(--muted); }
.controls { display: flex; flex-direction: column; gap: 10px; }
.control-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.legend { display: flex; gap: 12px; flex-wrap: wrap; }
.legend .chip { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; color: var(--ink); }
.legend .dot { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
.editing { font-size: 14px; color: var(--muted); display: inline-flex; gap: 6px; align-items: center; }
input, select, button { font: inherit; }
input[type=text], select {
  padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: #fff;
}
input[type=text] { flex: 1; min-width: 180px; }
button {
  padding: 8px 14px; border: 1px solid var(--line); border-radius: 8px;
  background: #fff; cursor: pointer; color: var(--ink);
}
button:hover { border-color: var(--muted); }
button.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
button.primary:hover { background: #4338ca; }

.rows { max-width: 760px; margin: 16px auto 64px; padding: 0 20px;
  display: flex; flex-direction: column; gap: 10px; }
.row {
  background: var(--panel); border: 1px solid var(--line); border-radius: 14px;
  box-shadow: var(--shadow); padding: 12px 14px;
  display: grid; grid-template-columns: 120px 1fr 96px; align-items: center; gap: 10px;
}
.row .name { font-weight: 600; font-size: 14px; display: flex; align-items: center; gap: 6px; }
.row .name .remove {
  margin-left: auto; border: none; background: none; color: var(--muted);
  cursor: pointer; font-size: 16px; line-height: 1; padding: 2px 4px;
}
.row .name .remove:hover { color: #ef4444; }
.row svg { width: 100%; height: auto; display: block; touch-action: none; cursor: pointer; }
.row .readout { font-size: 12px; color: var(--muted); text-align: right; line-height: 1.4; }
.empty { color: var(--muted); text-align: center; padding: 40px 0; }

.toast {
  position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%);
  background: var(--ink); color: #fff; padding: 10px 16px; border-radius: 10px;
  box-shadow: var(--shadow); font-size: 14px;
}
@media (max-width: 520px) {
  .row { grid-template-columns: 88px 1fr 72px; }
}
```

- [ ] **Step 3: Manual verify**

Run: `cd /Users/morgan/Desktop/experimentation/trait-curve && python3 -m http.server 8000`
Open `http://localhost:8000/`. Expected: header "Where I Stand", controls visible (legend empty, editing select empty, add-person, add-trait field, Copy my link). Body empty (no JS yet). No console errors except `app.js` 404 is fine if not created — create it empty in next task.

- [ ] **Step 4: Commit**

```bash
git add index.html styles.css
git commit -m "feat: add HTML shell and styles"
```

---

## Task 7: Render state (read-only)

**Files:**
- Create: `app.js`

Manual visual verification (seed state via the hash).

- [ ] **Step 1: Create `app.js` with state loading + rendering**

```js
(function () {
  var Core = window.TraitCore;
  var STORAGE_KEY = "trait-curve-state";
  var IDENTITY_KEY = "trait-curve-me";

  // ---- SVG curve geometry (drawing only) ----
  var VIEW_W = 320, VIEW_H = 92, X0 = 20, X1 = 300, BASE_Y = 70, AMP = 58;

  function curveY(z) { return BASE_Y - AMP * Math.exp(-z * z / 2); }
  function fracToX(f) { return X0 + f * (X1 - X0); }
  function xToFrac(x) { return (x - X0) / (X1 - X0); }

  function buildCurvePath() {
    var n = 64, d = "", i, f, z, x, y;
    for (i = 0; i <= n; i++) {
      f = i / n; z = Core.fractionToZ(f); x = fracToX(f); y = curveY(z);
      d += (i === 0 ? "M " : " L ") + x.toFixed(1) + " " + y.toFixed(1);
    }
    return d;
  }
  var CURVE_PATH = buildCurvePath();

  var AXIS = [
    { p: 2, label: "2%" }, { p: 16, label: "16%" }, { p: 50, label: "50%" },
    { p: 84, label: "84%" }, { p: 98, label: "98%" }
  ];

  // ---- App state ----
  var state = null;
  var editing = null; // person name currently being edited

  function loadState() {
    var fromHash = null;
    if (location.hash.indexOf("d=") !== -1) {
      fromHash = Core.decodeState(location.hash.split("d=")[1]);
    }
    if (fromHash) { state = fromHash; return; }
    var stored = null;
    try { stored = Core.decodeState(localStorage.getItem(STORAGE_KEY)); } catch (e) {}
    state = stored || Core.defaultState();
  }

  function chooseEditing() {
    var me = null;
    try { me = localStorage.getItem(IDENTITY_KEY); } catch (e) {}
    var names = state.people.map(function (p) { return p.name; });
    if (me && names.indexOf(me) !== -1) editing = me;
    else editing = names.length ? names[0] : null;
  }

  // ---- Rendering ----
  function el(html) { var t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; }

  function dotsSvg(trait) {
    var parts = [];
    state.people.forEach(function (p) {
      if (typeof p.ratings[trait] !== "number") return;
      var f = Core.percentileToFraction(p.ratings[trait]);
      var z = Core.fractionToZ(f);
      var cx = fracToX(f).toFixed(1), cy = curveY(z).toFixed(1);
      parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="' + p.color +
        '" stroke="#fff" stroke-width="2"></circle>');
    });
    return parts.join("");
  }

  function axisSvg() {
    return AXIS.map(function (a) {
      var x = fracToX(Core.percentileToFraction(a.p)).toFixed(1);
      return '<text x="' + x + '" y="86" text-anchor="middle" font-size="8" fill="#94a3b8">' + a.label + '</text>';
    }).join("");
  }

  function readout(trait) {
    var parts = state.people.map(function (p) {
      var v = p.ratings[trait];
      var txt = typeof v === "number" ? Math.round(v) + "%" : "—";
      return '<span style="color:' + p.color + '">' + txt + "</span>";
    });
    return parts.join(" / ");
  }

  function svgInner(trait) {
    return (
      '<path d="' + CURVE_PATH + '" fill="#6366f1" fill-opacity="0.10" stroke="#6366f1" stroke-width="1.5"></path>' +
      '<line x1="' + X0 + '" y1="' + BASE_Y + '" x2="' + X1 + '" y2="' + BASE_Y + '" stroke="#cbd5e1" stroke-width="1"></line>' +
      axisSvg() + dotsSvg(trait)
    );
  }

  function rowEl(trait) {
    var svg = '<svg viewBox="0 0 ' + VIEW_W + ' ' + VIEW_H + '" data-trait="' + escapeAttr(trait) + '">' +
      svgInner(trait) + '</svg>';
    var node = el(
      '<div class="row">' +
        '<div class="name"><span>' + escapeHtml(trait) + '</span>' +
          '<button class="remove" title="Remove trait" data-remove="' + escapeAttr(trait) + '">×</button></div>' +
        svg +
        '<div class="readout">' + readout(trait) + '</div>' +
      '</div>'
    );
    return node;
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function escapeAttr(s) { return escapeHtml(s); }

  function renderLegend() {
    var legend = document.getElementById("legend");
    legend.innerHTML = state.people.map(function (p) {
      return '<span class="chip"><span class="dot" style="background:' + p.color + '"></span>' +
        escapeHtml(p.name) + "</span>";
    }).join("");
  }

  function renderEditingSelect() {
    var sel = document.getElementById("editing-select");
    sel.innerHTML = state.people.map(function (p) {
      return '<option value="' + escapeAttr(p.name) + '"' + (p.name === editing ? " selected" : "") + ">" +
        escapeHtml(p.name) + "</option>";
    }).join("") || '<option value="">(add a person)</option>';
  }

  function renderRows() {
    var rows = document.getElementById("rows");
    rows.innerHTML = "";
    if (!state.traits.length) {
      rows.appendChild(el('<div class="empty">No traits yet — add one above.</div>'));
      return;
    }
    state.traits.forEach(function (t) { rows.appendChild(rowEl(t)); });
  }

  function render() {
    renderLegend();
    renderEditingSelect();
    renderRows();
  }

  // expose for next tasks
  window.__app = { get state() { return state; }, render: render };

  // ---- boot ----
  loadState();
  chooseEditing();
  render();
})();
```

- [ ] **Step 2: Manual verify with seeded hash**

Run: `cd /Users/morgan/Desktop/experimentation/trait-curve && python3 -m http.server 8000`
In the browser console at `http://localhost:8000/`, generate a seed:
```js
location.hash = "d=" + TraitCore.encodeState({v:1,
  traits:["Courage","Self-discipline"],
  people:[{name:"Morgan",color:"#ef4444",ratings:{"Courage":16,"Self-discipline":84}},
          {name:"Sam",color:"#3b82f6",ratings:{"Courage":84}}]});
location.reload();
```
Expected: two rows, each a bell curve with axis labels 2/16/50/84/98%, Morgan (red) + Sam (blue) dots positioned correctly (Morgan low on Courage, high on Self-discipline; Sam high on Courage, no dot on Self-discipline), readouts `16% / 84%` and `84% / —`. Legend shows both names.

- [ ] **Step 3: Commit**

```bash
git add app.js
git commit -m "feat: render state as stacked bell-curve rows"
```

---

## Task 8: Interactions — add trait, add person, editing, remove, drag

**Files:**
- Modify: `app.js`

Manual verification.

- [ ] **Step 1: Add persistence + sync helpers**

In `app.js`, replace the `window.__app = ...` line and the boot block at the bottom with:
```js
  function persist() {
    var encoded = Core.encodeState(state);
    try { localStorage.setItem(STORAGE_KEY, encoded); } catch (e) {}
    history.replaceState(null, "", "#d=" + encoded);
  }

  function commit(newState) { state = newState; persist(); render(); }

  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 1800);
  }
```

- [ ] **Step 2: Wire the controls**

Add a `wireControls()` function in `app.js`:
```js
  function wireControls() {
    document.getElementById("add-trait-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var input = document.getElementById("add-trait-input");
      var r = Core.addTrait(state, input.value);
      if (!r.ok) { toast(r.error); return; }
      input.value = "";
      commit(r.state);
    });

    document.getElementById("add-person-btn").addEventListener("click", function () {
      var name = prompt("Your name (or your friend's):");
      if (name == null) return;
      var r = Core.addPerson(state, name);
      if (!r.ok) { toast(r.error); return; }
      editing = r.state.people[r.state.people.length - 1].name;
      if (state.people.length === 0) {
        try { localStorage.setItem(IDENTITY_KEY, editing); } catch (e) {}
      }
      commit(r.state);
    });

    document.getElementById("editing-select").addEventListener("change", function (e) {
      editing = e.target.value || null;
    });

    document.getElementById("rows").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-remove]");
      if (!btn) return;
      commit(Core.removeTrait(state, btn.getAttribute("data-remove")));
    });
  }
```

- [ ] **Step 3: Add drag-to-rate**

Add a `wireDrag()` function in `app.js`:
```js
  function svgFractionFromEvent(svg, evt) {
    var rect = svg.getBoundingClientRect();
    var px = (evt.touches ? evt.touches[0].clientX : evt.clientX) - rect.left;
    var xInView = (px / rect.width) * VIEW_W; // viewBox units
    return xToFrac(xInView);
  }

  function applyRating(svg, evt) {
    if (!editing) { toast("Add yourself first (+ Add person)"); return; }
    var trait = svg.getAttribute("data-trait");
    var f = Core.fractionToPercentile(svgFractionFromEvent(svg, evt));
    state = Core.setRating(state, editing, trait, f);
    persist();
    // Update in place so the live SVG node (which holds pointer capture) survives the drag.
    svg.innerHTML = svgInner(trait);
    var row = svg.closest(".row");
    if (row) { var r = row.querySelector(".readout"); if (r) r.innerHTML = readout(trait); }
  }

  function wireDrag() {
    var dragging = null;
    document.getElementById("rows").addEventListener("pointerdown", function (e) {
      var svg = e.target.closest("svg[data-trait]");
      if (!svg) return;
      dragging = svg; svg.setPointerCapture(e.pointerId);
      applyRating(svg, e);
    });
    document.getElementById("rows").addEventListener("pointermove", function (e) {
      if (dragging) applyRating(dragging, e);
    });
    document.getElementById("rows").addEventListener("pointerup", function () { dragging = null; });
    document.getElementById("rows").addEventListener("pointercancel", function () { dragging = null; });
  }
```

Note: during a drag we update the SVG's contents in place (`svg.innerHTML = svgInner(trait)`) instead of rebuilding the rows container, so the captured SVG node stays alive for the whole gesture. `pointermove`/`pointerup` are bound once to the stable `#rows` element via delegation; full `render()` only runs on add/remove/person actions, never mid-drag.

- [ ] **Step 4: Call the wiring in boot**

At the bottom of `app.js`, set the boot block to:
```js
  // ---- boot ----
  loadState();
  chooseEditing();
  render();
  wireControls();
  wireDrag();
  window.addEventListener("hashchange", function () {
    var s = location.hash.indexOf("d=") !== -1 ? Core.decodeState(location.hash.split("d=")[1]) : null;
    if (s) { state = s; chooseEditing(); render(); }
  });
```

- [ ] **Step 5: Manual verify**

Reload `http://localhost:8000/`. With a fresh state (clear hash + `localStorage.clear()` in console, then reload):
- Click **+ Add person**, enter "Morgan" → legend shows Morgan, editing = Morgan.
- Type "Courage" in add-trait, submit → a Courage row appears.
- Drag on the Courage curve → a red dot follows your finger/mouse, readout updates live with the percentile.
- Add person "Sam" → editing switches to Sam; drag adds a blue dot on the same row.
- Switch **Editing** back to Morgan; dragging now moves the red dot.
- Click **×** on a row → trait removed for everyone.
- Add a duplicate trait or person → toast shows the error.

- [ ] **Step 6: Commit**

```bash
git add app.js
git commit -m "feat: add trait/person/editing controls and drag-to-rate"
```

---

## Task 9: Sharing (copy link) + identity round-trip

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Wire Copy my link**

In `wireControls()` in `app.js`, add:
```js
    document.getElementById("copy-link-btn").addEventListener("click", function () {
      persist(); // ensure hash is current
      var url = location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(
          function () { toast("Link copied — paste it to your friend"); },
          function () { window.prompt("Copy this link:", url); }
        );
      } else {
        window.prompt("Copy this link:", url);
      }
    });
```

- [ ] **Step 2: Manual verify the full back-and-forth**

1. Fresh page (`localStorage.clear()`, clear hash, reload). Add person "Morgan", add traits "Courage" + "Self-discipline", drag dots. Click **Copy my link**, confirm toast, copy the URL.
2. Open that URL in a **private/incognito window** (simulates the friend, no shared localStorage). Expected: Morgan's dots render exactly as sent.
3. In the incognito window: **+ Add person** "Sam", drag Sam's dots, **Copy my link**.
4. Back in the original window: paste the new URL into the address bar, load. Expected: both Morgan's and Sam's dots appear. Editing select defaults to Morgan (local identity remembered).

- [ ] **Step 3: Commit**

```bash
git add app.js
git commit -m "feat: add copy-link sharing"
```

---

## Task 10: Empty-state polish + final verification

**Files:**
- Modify: `app.js` (only if a gap is found)

- [ ] **Step 1: Verify the cold-open experience**

`localStorage.clear()`, open `http://localhost:8000/` with no hash. Expected: one starter trait row ("Self-discipline"), empty legend, editing select shows "(add a person)". Dragging a curve with no person selected shows the toast "Add yourself first (+ Add person)". No console errors.

- [ ] **Step 2: Verify edge cases**

- Garbled hash: set `location.hash = "d=@@@@"` and reload → falls back to default/last state, no crash.
- Long trait name (e.g. 40 chars) → wraps without breaking layout.
- Mobile width: shrink the window to ~380px → rows stay usable, drag works with touch (use device emulation).

- [ ] **Step 3: Run the full test suite once more**

Run: `cd /Users/morgan/Desktop/experimentation/trait-curve && node --test`
Expected: all `core.js` tests passing.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix: empty-state and edge-case polish"
```

---

## Task 11: README + hosting on GitHub Pages

**Files:**
- Create: `README.md`

> **Requires the user's go-ahead before pushing.** Pushing publishes the page. Confirm the repo name/visibility with the user, and `gh auth status` must be authenticated.

- [ ] **Step 1: Write `README.md`**

```markdown
# Where I Stand

Place yourself on a per-trait bell curve (as a percentile), add the traits you care
about, and share a link so a friend can drop their own dots next to yours and send it back.

## Run locally
Open `index.html` directly, or serve it:
```
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Test
```
node --test
```

## How sharing works
All data is encoded into the URL hash (`#d=...`) — no server, no database. "Copy my link"
puts the whole sheet into the link; opening a link loads it. It's encoded, not encrypted:
anyone with the link can read it.

## Host on GitHub Pages
1. Push this repo to GitHub.
2. Settings → Pages → Source: `main` branch, `/` root.
3. Live at `https://<username>.github.io/trait-curve/` within ~1 minute.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add README"
```

- [ ] **Step 3: Create the GitHub repo and push (after user confirms)**

```bash
gh repo create trait-curve --public --source=. --remote=origin --push
```

- [ ] **Step 4: Enable Pages**

```bash
gh api -X POST repos/{owner}/trait-curve/pages -f "source[branch]=main" -f "source[path]=/" || \
  echo "If this errors, enable Pages manually in Settings → Pages (main / root)."
```

- [ ] **Step 5: Verify the live URL**

Wait ~1 minute, then open `https://<username>.github.io/trait-curve/`. Confirm it loads, add a trait + person, drag a dot, copy the link, open it in another browser — dots persist.

---

## Self-Review Notes

- **Spec coverage:** relative/percentile placement (Tasks 2–3), stacked mini-curves with % axis (Tasks 6–7), add/remove traits (Tasks 5, 8), multiple people + comparison (Tasks 5, 7), drag input mouse+touch (Task 8), link sharing + latest-link-wins adoption + local identity (Tasks 7, 9), localStorage mirror (Task 8), edge cases (Task 10), GitHub Pages hosting (Task 11). All spec sections map to a task.
- **No placeholders:** every code step contains full code; every test step contains assertions; commands include expected output.
- **Type/name consistency:** `core.js` API names (`fractionToPercentile`, `percentileToFraction`, `setRating`, `addTrait`, `removeTrait`, `addPerson`, `encodeState`, `decodeState`, `defaultState`) are used identically across tasks and tests.
- **Known limitation (documented):** turn-based sharing; editing out of turn can lose data (latest link wins).
