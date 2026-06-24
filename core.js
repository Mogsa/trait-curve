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
