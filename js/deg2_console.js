/* ==========================================================================
   deg2_console.js — the DEG(2) console: one coefficient state (A,B,C)
   driving four synchronized views:
     1  REAL LINE · FENCE    parabola, Vx, F, reflected fence 2Vx−F, f(F)=AF²
     2  ARGAND PLANE         inner |Vx|, outer 2|F|, modulus √(C/A), Re z = Vx
     3  VIETA CIRCLE         Γ: |z| = √|C/A|; tangent / chord / right-triangle root construction
     4  NORMALIZED t-PLANE   x = −(B/A)t  →  t² − t + ε = 0
   State is mirrored to the URL hash (#A=..&B=..&C=..) so views are linkable.
   ========================================================================== */
(function () {
  "use strict";
  const P = window.Poly2, K = window.PLOT_COL, fmt = P.fmt;
  const $ = (id) => document.getElementById(id);

  const LIM = 10;
  const state = { A: 1, B: 3, C: 2 };
  const PRESETS = [
    ["CASE I · real", 1, 3, 2],
    ["CASE II · real", 1, -3, 2],
    ["A<0 · real", -2, 3, 5],
    ["opp-sign roots", 1, 1, -6],
    ["double root", 1, 2, 1],
    ["C=0 · equality", 1, -5, 0],
    ["complex", 1, 1, 1],
    ["complex · A<0", -1, 1.2, -2],
    ["B=0 · no fence", 1, 0, -4],
  ];

  /* ---- read hash -------------------------------------------------------- */
  (function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    for (const k of ["A", "B", "C"]) {
      const v = parseFloat(h.get(k));
      if (Number.isFinite(v)) state[k] = Math.max(-LIM, Math.min(LIM, v));
    }
  })();
  let hashTimer = null;
  const writeHash = () => {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => history.replaceState(null, "", `#A=${+state.A.toFixed(4)}&B=${+state.B.toFixed(4)}&C=${+state.C.toFixed(4)}`), 200);
  };

  /* ---- plots -------------------------------------------------------------- */
  const plots = {
    fence: new Plot($("cvFence"), { xlabel: "x", ylabel: "f(x)" }),
    argand: new Plot($("cvArgand"), { equal: true, xlabel: "Re z", ylabel: "Im z" }),
    vieta: new Plot($("cvVieta"), { equal: true, xlabel: "Re z", ylabel: "Im z" }),
    t: new Plot($("cvT"), { equal: true, xlabel: "Re t", ylabel: "Im t" }),
  };
  for (const [name, pl] of Object.entries(plots)) {
    pl.onDraw = () => render(false);
    pl.onView = () => { const b = document.querySelector(`[data-fit="${name}"]`); if (b) b.classList.add("on"); };
  }
  document.querySelectorAll("[data-fit]").forEach((b) => b.addEventListener("click", () => {
    plots[b.dataset.fit].manual = false; b.classList.remove("on"); render(true);
  }));

  /* ---- controls ----------------------------------------------------------- */
  for (const k of ["A", "B", "C"]) {
    const rg = $("k" + k), nm = $("n" + k);
    rg.min = -LIM; rg.max = LIM; rg.step = 0.01; nm.step = "any";
    rg.addEventListener("input", () => set(k, parseFloat(rg.value)));
    nm.addEventListener("change", () => set(k, parseFloat(nm.value)));
  }
  function set(k, v) {
    if (!Number.isFinite(v)) return;
    state[k] = Math.max(-LIM, Math.min(LIM, v));
    render(true);
  }
  function syncInputs() {
    for (const k of ["A", "B", "C"]) {
      $("k" + k).value = state[k];
      if (document.activeElement !== $("n" + k)) $("n" + k).value = +state[k].toFixed(4);
    }
  }

  const pre = $("presets");
  PRESETS.forEach(([name, A, B, C]) => {
    const b = document.createElement("button");
    b.className = "b"; b.textContent = name;
    b.title = `A=${A}, B=${B}, C=${C}`;
    b.addEventListener("click", () => { stopSweep(); Object.assign(state, { A, B, C }); render(true); });
    pre.appendChild(b);
  });

  /* ---- recentering toggle (Prop. 5) ---------------------------------------- */
  let recenterOn = false;
  const rcBtn = $("recenterBtn");
  rcBtn.addEventListener("click", () => { recenterOn = !recenterOn; rcBtn.classList.toggle("on", recenterOn); render(true); });

  /* ---- B sweep ------------------------------------------------------------ */
  let sweep = null;
  const sweepBtn = $("sweep");
  sweepBtn.addEventListener("click", () => (sweep ? stopSweep() : startSweep()));
  function startSweep() {
    sweepBtn.classList.add("on"); sweepBtn.textContent = "■ STOP SWEEP";
    const B0 = state.B, t0 = performance.now(), T = 9000;
    sweep = () => {
      if (!sweep) return;
      const u = ((performance.now() - t0) % T) / T;             // 0..1
      state.B = +(LIM * Math.sin(2 * Math.PI * u + Math.asin(Math.max(-1, Math.min(1, B0 / LIM))))).toFixed(3);
      render(true);
      Boot.set("sweep", `B = ${fmt(state.B, 3)}`, "s-run");
      requestAnimationFrame(sweep);
    };
    requestAnimationFrame(sweep);
  }
  function stopSweep() {
    if (!sweep) return;
    sweep = null; sweepBtn.classList.remove("on"); sweepBtn.textContent = "▶ SWEEP B";
    Boot.set("sweep", "idle");
  }

  /* ---- helpers -------------------------------------------------------------- */
  const sgnTxt = (v, name) => (v >= 0 ? `+ ${fmt(Math.abs(v), 3)}${name}` : `− ${fmt(Math.abs(v), 3)}${name}`);
  const eqTxt = ({ A, B, C }) => `${fmt(A, 3)}x² ${sgnTxt(B, "x")} ${sgnTxt(C, "")} = 0`;
  const zTxt = (z) => (z.im === 0 ? fmt(z.re) : `${fmt(z.re)} ${z.im >= 0 ? "+" : "−"} ${fmt(Math.abs(z.im))}i`);

  /** Bounds helper: include values, but drop far outliers (shown as edge arrows). */
  function span(core, extra, factor = 10) {
    let lo = Math.min(...core), hi = Math.max(...core);
    const w = Math.max(hi - lo, 1);
    for (const v of extra) if (v !== null && Number.isFinite(v) && v > lo - factor * w && v < hi + factor * w) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return [lo, hi];
  }

  /* ---- pane 1: real line / fence -------------------------------------------- */
  function drawFence(o, refit) {
    const pl = plots.fence, { A, B, C } = o;
    const half = o.half || 0;
    const core = o.regime === "complex" ? [o.Vx - 2 * half - 0.5, o.Vx + 2 * half + 0.5] : [o.rlo, o.rhi, o.Vx];
    const rcOn = recenterOn && o.recenter && o.recenter.Fh !== null;
    const extra = rcOn ? [o.recenter.Fh, 2 * o.Vx - o.recenter.Fh, o.recenter.h, 0]
                       : (o.hasFence ? [o.F, o.fence ? o.fence.refl : null, 0] : [0]);
    const [x0, x1] = span(core, extra);
    if (refit) {
      const xs = [x0, x1, o.Vx];
      if (recenterOn && o.recenter) xs.push(o.recenter.h); let y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i <= 60; i++) { const y = P.f(A, B, C, x0 + (x1 - x0) * i / 60); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      y0 = Math.min(y0, 0); y1 = Math.max(y1, 0);
      if (o.hasFence) { const yf = A * o.F * o.F; if (o.F >= x0 && o.F <= x1) { y0 = Math.min(y0, yf); y1 = Math.max(y1, yf); } }
      pl.fit({ x0: Math.min(...xs), x1: Math.max(...xs), y0, y1 });
    }
    pl.clear();
    const RC = recenterOn && o.recenter && o.recenter.levels ? o.recenter : null;
    if (RC) pl.band(RC.levels[0].near[0], RC.levels[0].far[0], K.amberSoft);   // recentered bracket
    else if (o.fence) pl.band(o.fence.F, o.fence.refl, K.redSoft);           // fence-post bracket
    pl.grid();
    pl.graph((x) => P.f(A, B, C, x), K.ink, 2);
    pl.vline(o.Vx, K.amber, 1.4, [6, 4]);
    pl.label(o.Vx, pl.iy(48), "Vx", K.amber, 5, 0);
    if (o.hasFence) {
      const inView = o.F >= pl.view.x0 && o.F <= pl.view.x1;
      if (inView) {
        pl.vline(o.F, K.red, 1.6);
        pl.label(o.F, 0, "F", K.red, 5, 16);
        const yf = A * o.F * o.F;
        pl.seg(o.F, 0, o.F, yf, K.red, 1, [2, 3]);
        pl.diamond(o.F, yf, K.red, 5);
        pl.label(o.F, yf, `f(F) = AF² = ${fmt(yf, 3)}`, K.red, 8, A > 0 ? -8 : 16);
      } else pl.edgeArrow(o.F, 0, `F = ${fmt(o.F, 3)}`, K.red);
      if (o.fence) {
        const r = o.fence.refl;
        if (r >= pl.view.x0 && r <= pl.view.x1) { pl.vline(r, K.red, 1.2, [4, 4]); pl.label(r, 0, "2Vx−F", K.red, 5, 16); }
      }
    }
    const TT = RC ? { levels: RC.levels } : o.tighten;
    if (RC) {
      pl.diamond(RC.h, 0, K.amber, 6); pl.label(RC.h, 0, "h", K.amber, 6, -10);
      if (RC.Fh >= pl.view.x0 && RC.Fh <= pl.view.x1) { pl.vline(RC.Fh, K.amber, 1.6); pl.label(RC.Fh, 0, "F_h", K.amber, 5, 30); }
      const rf = 2 * o.Vx - RC.Fh;
      if (rf >= pl.view.x0 && rf <= pl.view.x1) pl.vline(rf, K.amber, 1.2, [4, 4]);
    }
    if (TT && TT.levels[1]) {             // level-2 bracket of each root (Prop. 3)
      const L2 = TT.levels[1];
      for (const [x0, x1] of [L2.near, L2.far]) {
        const y = -0.04 * (pl.view.y1 - pl.view.y0);
        pl.seg(x0, y, x1, y, K.red, 3);
      }
      pl.label(L2.near[0], -0.04 * (pl.view.y1 - pl.view.y0), "lvl 2", K.red, 0, 16);
    }
    if (o.regime !== "complex") {
      pl.dot(o.rlo, 0, K.cyan, 6); pl.label(o.rlo, 0, o.regime === "double" ? "r (double)" : "r₋", K.cyan, -6, -10, "right");
      if (o.regime === "real") { pl.dot(o.rhi, 0, K.cyan, 6); pl.label(o.rhi, 0, "r₊", K.cyan, 6, -10); }
    }
    const notes = [];
    if (!o.hasFence) notes.push("B = 0 → fence at ∞ (no Theorem 1 bound)");
    else if (o.fence) notes.push(`CASE ${o.caseAB > 0 ? "I  (AB>0): roots ≤ F" : "II (AB<0): roots ≥ F"}`);
    if (recenterOn) notes.push(o.recenter ? `RECENTERED at h = ${fmt(o.recenter.h, 3)}: ε' = ${fmt(o.recenter.eps, 4)} (was ${fmt(o.eps, 3)})` : "recentering applies only when C/A < 0");
    else notes.push("Δ < 0: no real roots — Theorem 2 in the Argand pane");
    pl.note(notes, K.ink2, "tl");
  }

  /* ---- pane 2: Argand ------------------------------------------------------- */
  function drawArgand(o, refit) {
    const pl = plots.argand;
    const inner = Math.abs(o.Vx), outer = o.hasFence ? 2 * Math.abs(o.F) : null;
    const mod = o.k > 0 ? Math.sqrt(o.k) : null;
    const pts = [inner, mod, Math.abs(o.rlo || 0), Math.abs(o.rhi || 0), o.half || 0];
    const base = Math.max(...pts.filter(Number.isFinite), 0.5);
    let R = base;
    if (outer !== null && outer < 10 * base) R = Math.max(R, outer);
    if (o.hasFence && Math.abs(o.F) < 10 * base) R = Math.max(R, Math.abs(o.F));
    if (refit) pl.fit({ x0: -R * 1.08, x1: R * 1.08, y0: -R * 1.08, y1: R * 1.08 });
    pl.clear();
    const active = o.regime === "complex" && o.annulus;
    if (active) pl.ring(0, 0, inner, outer, K.redSoft);
    pl.grid();
    pl.circle(0, 0, inner, K.amber, active ? 1.8 : 1, active ? null : [3, 4]);
    if (outer !== null) pl.circle(0, 0, outer, K.red, active ? 1.8 : 1, active ? null : [3, 4]);
    if (mod) pl.circle(0, 0, mod, K.cyan, 1.3, [6, 4]);
    pl.vline(o.Vx, K.amber, 1, [2, 4]);
    if (o.hasFence) { pl.diamond(o.F, 0, K.red, 5); pl.label(o.F, 0, "F", K.red, 6, 16); }
    if (inner > 0) pl.label(o.Vx, 0, "Vx", K.amber, 6, 16);
    for (const z of o.roots) pl.dot(z.re, z.im, K.cyan, 6);
    if (o.regime === "complex") { pl.label(o.Vx, o.beta, "r", K.cyan, 8, -6); pl.label(o.Vx, -o.beta, "r̄", K.cyan, 8, 14); }
    const n = [];
    if (active) {
      n.push(`|Vx| = ${fmt(inner, 3)}  <  |r| = ${fmt(o.annulus.mod, 3)}  <  2|F| = ${fmt(outer, 3)}`);
      n.push(`√(|Vx|·2|F|) = ${fmt(o.annulus.gm, 3)}  (= |r|)`);
    } else if (o.regime === "complex") n.push("B = 0: Re r = 0, outer radius → ∞");
    else n.push("real regime: roots on the real axis (Theorem 1)");
    pl.note(n, active ? K.red : K.ink2, "bl");
  }

  /* ---- pane 3: Vieta circle construction (Argand) -------------------------- */
  // Gamma: |z| = rho = sqrt|C/A|.  b^2 = Vx^2 - C/A is the power of Vx w.r.t. Gamma.
  function drawVieta(o, refit) {
    const pl = plots.vieta, v = o.vieta, rho = v.rho, a = o.Vx, b = o.half;
    const pts = [rho, Math.abs(a), Math.abs(o.rlo || 0), Math.abs(o.rhi || 0), b];
    let R = Math.max(...pts.filter(Number.isFinite), 0.5);
    if (o.hasFence && Math.abs(2 * o.F) < 3 * R) R = Math.max(R, Math.abs(2 * o.F));
    if (refit) pl.fit({ x0: -R * 1.1, x1: R * 1.1, y0: -R * 1.1, y1: R * 1.1 });
    pl.clear(); pl.grid();
    const notes = [];
    if (v.position !== "zero") pl.circle(0, 0, rho, K.cyan, 2, v.position === "negative" ? [6, 4] : null);

    if (v.position === "outside") {                       // tangent construction
      const T = v.tangent;
      pl.circle(a, 0, b, K.amber, 1.4, [6, 4]);           // orthogonal circle through T
      pl.seg(0, 0, T.x, T.y, K.ink2, 1);                  // radius O-T
      pl.seg(T.x, T.y, a, 0, K.ink, 2);                   // tangent T-Vx (length b)
      pl.seg(T.x, T.y, T.x, 0, K.red, 1, [2, 3]);         // foot of T = 2F
      pl.dot(T.x, T.y, K.ink, 4); pl.label(T.x, T.y, "T", K.ink, -6, -8, "right");
      pl.label((T.x + a) / 2, T.y / 2, "b", K.ink, 6, -4);
      notes.push("Vx outside Γ → real roots, same sign");
      notes.push(`b = tangent length = ${fmt(b, 3)} · r₋·r₊ = ρ² (inverse pair)`);
    } else if (v.position === "on") {
      notes.push("Vx on Γ → double root");
    } else if (v.position === "inside") {                 // chord construction
      pl.vline(a, K.amber, 1, [2, 4]);
      pl.seg(0, 0, a, o.beta, K.ink2, 1); pl.seg(0, 0, a, 0, K.ink, 2); pl.seg(a, 0, a, o.beta, K.ink, 2);
      pl.label(a, o.beta / 2, "β", K.ink, 6, 4);
      notes.push("Vx inside Γ → complex roots on Γ");
      notes.push(`β² = ρ² − Vx² = ${fmt(o.beta * o.beta, 3)}`);
    } else if (v.position === "negative") {               // right-triangle construction
      pl.circle(a, 0, b, K.amber, 1.4, [6, 4]);           // centre Vx through ±iρ
      pl.seg(0, 0, 0, rho, K.ink, 2); pl.seg(0, 0, a, 0, K.ink, 2); pl.seg(a, 0, 0, rho, K.ink, 2);
      pl.dot(0, rho, K.ink, 4); pl.dot(0, -rho, K.ink, 4);
      pl.label(0, rho, "iρ", K.ink, -6, -6, "right");
      pl.label(a / 2, rho / 2, "b", K.ink, 8, -2);
      notes.push("C/A < 0 → opposite-sign real roots");
      notes.push(`b² = Vx² + ρ² = |Vx − iρ|² = ${fmt(b * b, 3)}`);
    } else {
      notes.push("C = 0 → roots 0 and 2Vx (Γ is the origin)");
    }
    if (o.hasFence && v.position !== "zero") {
      const H = 2 * o.F;
      if (H >= pl.view.x0 && H <= pl.view.x1) { pl.dot(H, 0, K.red, 4); pl.label(H, 0, "2F", K.red, 4, 16); }
      if (o.k > 0) notes.push("2F = ρ²/Vx : inverse of Vx in Γ");
    }
    if (recenterOn && o.recenter) { pl.diamond(o.recenter.h, 0, K.amber, 6); pl.label(o.recenter.h, 0, "h", K.amber, -6, 16, "right"); }
    pl.dot(a, 0, K.amber, 6, true); pl.label(a, 0, "Vx", K.amber, 6, -10);
    for (const z of o.roots) pl.dot(z.re, z.im, K.cyan, 6);
    pl.note([`Γ: |z| = √|C/A| = ${fmt(rho, 3)}`, ...notes], K.ink2, "tl");
  }

  /* ---- pane 4: normalized t-plane ------------------------------------------ */
  function drawT(o, refit) {
    const pl = plots.t;
    if (!o.tline) {
      pl.clear(); pl.grid();
      pl.note(["B = 0 → ε = AC/B² undefined", "(the normalization x = −(B/A)t needs B ≠ 0)"], K.red, "tl");
      return;
    }
    const e = o.tline.eps;
    const xs = [0, 1, e, 1 - e];
    if (o.tline.roots) xs.push(...o.tline.roots);
    const R0 = o.tline.modulus ? Math.max(2 * e, 1) : 0;
    let lo = Math.min(...xs, -R0), hi = Math.max(...xs, R0);
    if (hi - lo > 40) { lo = Math.max(lo, -20); hi = Math.min(hi, 20); }
    if (refit) {
      if (o.tline.modulus) { const R = Math.min(2 * e, Math.max(4 * Math.sqrt(e), 1.5)) * 1.05; pl.fit({ x0: -R, x1: R, y0: -R, y1: R }); }
      else { const h = (hi - lo) / 2.4; pl.fit({ x0: lo, x1: hi, y0: -h, y1: h }); }
    }
    pl.clear();
    const cplx = !!o.tline.modulus;
    if (cplx) pl.ring(0, 0, 0.5, 2 * e, K.redSoft);
    else pl.band(e, 1 - e, K.redSoft);
    pl.grid();
    pl.vline(0.5, K.amber, 1.2, [6, 4]); pl.label(0.5, pl.iy(48), "½", K.amber, 5, 0);
    if (cplx) {
      pl.circle(0, 0, 0.5, K.amber, 1.6);
      pl.circle(0, 0, 2 * e, K.red, 1.6);
      pl.circle(0, 0, o.tline.modulus, K.cyan, 1.3, [6, 4]);
      const im = Math.sqrt(e - 0.25);
      pl.dot(0.5, im, K.cyan, 6); pl.dot(0.5, -im, K.cyan, 6);
      pl.note([`ε = ${fmt(e)}  > ¼  → complex`, `½ < √ε = ${fmt(Math.sqrt(e), 3)} < 2ε = ${fmt(2 * e, 3)}`], K.red, "tl");
    } else {
      pl.vline(e, K.red, 1.6); pl.vline(1 - e, K.red, 1.2, [4, 4]);
      pl.label(e, 0, "ε", K.red, 5, 16); pl.label(1 - e, 0, "1−ε", K.red, 5, 16);
      const [t1, t2] = o.tline.roots;
      pl.dot(t1, 0, K.cyan, 6); pl.dot(t2, 0, K.cyan, 6);
      pl.note([`ε = ${fmt(e)}  ≤ ¼  → real`, `(1−2ε)² − (1−4ε) = 4ε² = ${fmt(o.tline.thm1Gap)}  ≥ 0`], K.ink2, "tl");
    }
  }

  /* ---- readouts ------------------------------------------------------------- */
  function readouts(o) {
    const kv = [
      ["Δ = B² − 4AC", fmt(o.disc)],
      ["a = Vx = −B/2A", fmt(o.Vx)],
      ["F = −C/B", o.hasFence ? fmt(o.F) : "∞ (B=0)"],
      ["2Vx − F", o.fence ? fmt(o.fence.refl) : "—"],
      ["k = C/A", fmt(o.k)],
      ["ε = AC/B²", o.hasFence ? fmt(o.eps) : "—"],
      ["b (half-split)", fmt(o.half) + (o.regime === "complex" ? "  (imag. class)" : "")],
      ["roots", o.roots.map(zTxt).join(" ,  ")],
      ["case", o.hasFence ? (o.caseAB > 0 ? "I  (AB > 0)" : "II (AB < 0)") : "—"],
      ["ρ = √|C/A|", fmt(o.vieta.rho)],
      ["Vx vs Γ", o.vieta.position],
      ["level-2 [F₂, G]", o.tighten ? `[${fmt(o.tighten.F2)}, ${fmt(o.tighten.G)}]` : "—"],
      [o.regime === "complex" ? "θ = |arg r|, sec θ" : "q = r_s/r_l, η₁", o.eff ? (o.regime === "complex" ? `${fmt(o.eff.theta, 2)}°, ${fmt(o.eff.kappa, 3)}` : `${fmt(o.eff.q, 3)}, ${fmt(o.eff.eta1, 3)}`) : "—"],
      ["recenter h, ε'", o.recenter ? `${fmt(o.recenter.h, 4)}, ${fmt(o.recenter.eps, 4)}` : "— (C/A ≥ 0)"],
      ["overest. ours / Fujiwara", o.eff && o.eff.oursOver !== null ? `${fmt(o.eff.oursOver, 3)} / ${fmt(o.eff.fujiOver, 3)}` : "—"],
    ];
    $("kv").innerHTML = kv.map(([k, v]) => `<span class="k">${k}</span><span>${v}</span>`).join("");

    const ck = [];
    const row = (st, txt) => ck.push(`<div class="ck"><span class="${st === true ? "ok" : st === false ? "no" : "na"}">${st === true ? "✓" : st === false ? "✗" : "·"}</span> ${txt}</div>`);
    row(Math.abs(o.vieta.residual) < 1e-7 * Math.max(1, Math.abs(o.k), o.Vx * o.Vx), `b² = Vx² − C/A (power of Vx in Γ): residual ${fmt(o.vieta.residual)}`);
    if (o.fence) {
      const f = o.fence;
      row(f.oneSided, `Thm 1 (i) one-sided: (B/A)(F − r) ≥ 0 for each root`);
      row(f.primary, `Thm 1 (ii) |F − Vx| = ${fmt(Math.abs(o.F - o.Vx))} ≥ |r − Vx| = ${fmt(o.half)}`);
      row(f.chain, o.caseAB > 0
        ? `chain 2Vx−F ≤ r₋ ≤ Vx ≤ r₊ ≤ F`
        : `chain F ≤ r₋ ≤ Vx ≤ r₊ ≤ 2Vx−F`);
      row(f.gapOk, `gap |F − r| = r²·|A/B|: ${f.gaps.map((g) => fmt(g.gap, 3) + " = " + fmt(g.pred, 3)).join(" ; ")}`);
      row(f.equality ? true : null, f.equality ? "equality case: C = 0 (a root sits on F)" : "equality iff C = 0 — not active");
      const e = f.ext;
      row(e.ok, `Thm 1′ λ = ${fmt(f.lambda, 4)}: r₋ ∈ [${fmt(e.left[0], 3)}, ${fmt(e.left[1], 3)}], r₊ ∈ [${fmt(e.right[0], 3)}, ${fmt(e.right[1], 3)}]`);
      row(Math.abs(e.fG - e.lamfV) <= 1e-9 * Math.max(1, Math.abs(e.lamfV)), `f(G) = λ·f(Vx) = ${fmt(e.lamfV, 4)}`);
      if (e.sharp !== null) row(e.sharp >= 0.5 - 1e-9 && e.sharp <= 1 + 1e-9,
        `sharpness |F−rₙ|/|G−F| = ${fmt(e.sharp, 3)} ≥ ½ (Thm 1: ${fmt(e.sharp1, 3)}) · inner half [${fmt(e.F2, 4)}, ${fmt(f.G, 4)}]`);
    } else if (o.regime !== "complex") row(null, "Thm 1 needs B ≠ 0");
    if (o.annulus) {
      const a = o.annulus;
      row(a.strictLower && a.strictUpper, `Thm 2 |Vx| < |r| < 2|F|: ${fmt(a.inner, 3)} < ${fmt(a.mod, 3)} < ${fmt(a.outer, 3)}`);
      row(a.gmOk, `|r| = √(|Vx|·2|F|) = ${fmt(a.gm, 3)}`);
    } else if (o.regime === "complex") row(null, "Thm 2 needs B ≠ 0");
    if (o.tighten) {
      const near = Math.abs(o.rlo - o.F) <= Math.abs(o.rhi - o.F) ? o.rlo : o.rhi;
      const lv = o.tighten.levels, sc = 1e-9 * Math.max(1, Math.abs(near));
      const ok = lv.every((L) => Math.min(...L.near) - sc <= near && near <= Math.max(...L.near) + sc);
      row(ok, `tightening: near root in every bracket; widths ${lv.map((L) => fmt(L.width, 2)).join(" → ")}`);
    }
    if (o.eff && o.eff.oursOver !== null) row(o.eff.oursTighter === o.eff.predictTighter ? true : false,
      `outer bound ${o.eff.oursTighter ? "≤" : ">"} Fujiwara  (predicted by |ε| ${Math.abs(o.eps) <= 1 ? "≤" : ">"} 1)`);
    if (o.recenter && o.B !== 0) {
      const R = o.recenter;
      row(Math.abs(R.eps - R.epsPred) < 1e-9 * Math.max(1, R.epsPred) && R.eps <= 0.125 + 1e-12,
        `recentered ε' = s/(2s+1)² = ${fmt(R.eps, 4)} ≤ 1/8${Math.abs(o.eps) >= 1 ? "  (≤ 1/9 since |ε| ≥ 1)" : ""}`);
    }
    if (o.means) row(o.means.identity, `AM·HM = Vx·2F = ${fmt(o.means.MH, 3)} = C/A`);
    $("checks").innerHTML = ck.join("");
  }

  /* ---- main render ------------------------------------------------------------ */
  let frames = 0;
  function render(refit) {
    const t0 = performance.now();
    syncInputs();
    const o = P.analyze(state.A, state.B, state.C);
    $("eqn").textContent = eqTxt(state);
    const badge = $("regime");
    if (!o.valid) {
      badge.className = "badge bad"; badge.textContent = o.reason;
      Boot.set("state", o.reason, "s-warn");
      for (const pl of Object.values(plots)) { pl.clear(); pl.grid(); pl.note([o.reason], K.red); }
      return;
    }
    badge.className = "badge " + o.regime;
    badge.textContent = { real: "Δ > 0 · REAL", double: "Δ = 0 · DOUBLE", complex: "Δ < 0 · COMPLEX" }[o.regime];
    drawFence(o, refit); drawArgand(o, refit); drawVieta(o, refit); drawT(o, refit);
    readouts(o);
    if (refit) writeHash();
    frames++;
    Boot.set("render", `${(performance.now() - t0).toFixed(1)} ms · #${frames}`, "s-ok");
    const allOk = (!o.fence || o.fence.ok) && (!o.annulus || o.annulus.ok);
    Boot.set("theorems", allOk ? "all checks pass" : "CHECK FAILED", allOk ? "s-ok" : "s-warn");
  }

  window.addEventListener("hashchange", () => {
    const h = new URLSearchParams(location.hash.slice(1));
    let changed = false;
    for (const k of ["A", "B", "C"]) { const v = parseFloat(h.get(k)); if (Number.isFinite(v) && v !== state[k]) { state[k] = v; changed = true; } }
    if (changed) render(true);
  });

  try {
    render(true);
    Boot.set("sweep", "idle");
    Boot.done("console", true, "4 panes");
  } catch (e) {
    console.error(e);
    Boot.done("console", false, e.message);
  }
})();
