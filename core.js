(function (root) {
  var Z_RANGE = 3.2;
  var PALETTE = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"];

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

  function defaultState() {
    return { v: 1, traits: ["Self-discipline"], people: [] };
  }

  function encodeState(state) {
    var json = JSON.stringify(state);
    var b64 = btoa(unescape(encodeURIComponent(json)));
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  var HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;

  function isValidState(s) {
    if (!s || typeof s !== "object") return false;
    if (!Array.isArray(s.traits) || !Array.isArray(s.people)) return false;
    if (!s.traits.every(function (t) { return typeof t === "string"; })) return false;
    return s.people.every(function (p) {
      return p && typeof p === "object" &&
        typeof p.name === "string" &&
        typeof p.color === "string" && HEX_COLOR.test(p.color) &&
        p.ratings && typeof p.ratings === "object";
    });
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

  function removePerson(state, name) {
    var s = clone(state);
    s.people = s.people.filter(function (p) { return p.name !== name; });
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

  function clamp01(f) { return f < 0 ? 0 : (f > 1 ? 1 : f); }
  function fractionToZ(f) { return -Z_RANGE + clamp01(f) * 2 * Z_RANGE; }
  function zToFraction(z) { return (z + Z_RANGE) / (2 * Z_RANGE); }
  function fractionToPercentile(f) { return clampPercentile(zToPercentile(fractionToZ(f))); }
  function percentileToFraction(p) { return zToFraction(percentileToZ(p)); }

  var TraitCore = {
    Z_RANGE: Z_RANGE,
    PALETTE: PALETTE,
    erf: erf,
    zToPercentile: zToPercentile,
    percentileToZ: percentileToZ,
    clampPercentile: clampPercentile,
    fractionToZ: fractionToZ,
    zToFraction: zToFraction,
    fractionToPercentile: fractionToPercentile,
    percentileToFraction: percentileToFraction,
    defaultState: defaultState,
    encodeState: encodeState,
    decodeState: decodeState,
    nextColor: nextColor,
    addTrait: addTrait,
    removeTrait: removeTrait,
    removePerson: removePerson,
    addPerson: addPerson,
    setRating: setRating,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = TraitCore;
  } else {
    root.TraitCore = TraitCore;
  }
})(typeof window !== "undefined" ? window : globalThis);
