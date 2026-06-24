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

  function hashData() {
    return new URLSearchParams(location.hash.slice(1)).get("d");
  }

  function loadState() {
    var fromHash = Core.decodeState(hashData());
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
      parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="' + escapeAttr(p.color) +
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
      return '<span style="color:' + escapeAttr(p.color) + '">' + txt + "</span>";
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
      return '<span class="chip"><span class="dot" style="background:' + escapeAttr(p.color) + '"></span>' +
        escapeHtml(p.name) +
        '<button class="remove-person" title="Remove person" data-remove-person="' + escapeAttr(p.name) + '">×</button></span>';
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

  // ---- Persistence + sync ----
  function persist() {
    var encoded = Core.encodeState(state);
    try { localStorage.setItem(STORAGE_KEY, encoded); } catch (e) {}
    try { history.replaceState(null, "", "#d=" + encoded); } catch (e) {}
  }

  function commit(newState) { state = newState; persist(); render(); }

  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 1800);
  }

  // ---- Controls ----
  function wireControls() {
    document.getElementById("add-trait-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var input = document.getElementById("add-trait-input");
      var r = Core.addTrait(state, input.value);
      if (!r.ok) { toast(r.error); return; }
      input.value = "";
      commit(r.state);
    });

    document.getElementById("add-person-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var input = document.getElementById("add-person-input");
      var wasEmpty = state.people.length === 0;
      var r = Core.addPerson(state, input.value);
      if (!r.ok) { toast(r.error); return; }
      input.value = "";
      editing = r.state.people[r.state.people.length - 1].name;
      if (wasEmpty) { try { localStorage.setItem(IDENTITY_KEY, editing); } catch (e2) {} }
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

    document.getElementById("legend").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-remove-person]");
      if (!btn) return;
      state = Core.removePerson(state, btn.getAttribute("data-remove-person"));
      chooseEditing(); // re-pick the edited person if we just removed them
      persist();
      render();
    });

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
  }

  // ---- Drag to rate ----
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
    // Visual + in-memory only. Persistence happens once on drag-end (see wireDrag),
    // not on every move — hammering history.replaceState/localStorage per frame
    // freezes the drag on browsers that throttle replaceState.
    svg.innerHTML = svgInner(trait);
    var row = svg.closest(".row");
    if (row) { var r = row.querySelector(".readout"); if (r) r.innerHTML = readout(trait); }
  }

  function wireDrag() {
    var dragging = null;

    function move(e) { if (dragging) applyRating(dragging, e); }
    function end() {
      if (!dragging) return;
      dragging = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      persist(); // save once, when the gesture ends
    }

    document.getElementById("rows").addEventListener("pointerdown", function (e) {
      var svg = e.target.closest("svg[data-trait]");
      if (!svg) return;
      e.preventDefault();
      dragging = svg;
      try { svg.setPointerCapture(e.pointerId); } catch (err) {}
      // Track the pointer on window so the drag follows it anywhere and never
      // freezes if it strays off the curve strip or pointer capture drops.
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      applyRating(svg, e);
    });
  }

  // ---- boot ----
  loadState();
  chooseEditing();
  render();
  wireControls();
  wireDrag();
  window.addEventListener("hashchange", function () {
    var s = Core.decodeState(hashData());
    if (s) { state = s; chooseEditing(); render(); }
  });
})();
