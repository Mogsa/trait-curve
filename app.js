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
