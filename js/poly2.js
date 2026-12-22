/* ==========================================================================
   poly2.js — deg(2) math core for _poly_explorer_mk1
   Pure functions only (no DOM). Works in the browser (window.Poly2) and in
   node (module.exports) so the identities can be tested outside the page.

   Conventions
     f(x) = A x^2 + B x + C,  A != 0
     Delta = B^2 - 4AC
     Vx    = -B / (2A)          vertex = root centroid = a
     F     = -C / B             fence point (B != 0)
     k     = C / A              Vieta product r1 r2
     eps   = A C / B^2          normalized fence (B != 0)
     roots r = a +/- b (real class)   |   a +/- i*beta (complex class)
     Gamma = Vieta circle |z| = sqrt|C/A| in the Argand plane
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Poly2 = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const TOL = 1e-9;
  const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);

  /** Relative tolerance scaled to the magnitudes involved. */
  function tol(...vals) {
    let m = 1;
    for (const v of vals) if (Number.isFinite(v)) m = Math.max(m, Math.abs(v));
    return TOL * m;
  }

  /** Numerically stable real roots (Delta >= 0), sorted ascending. */
  function realRoots(A, B, C, disc) {
    const s = Math.sqrt(Math.max(disc, 0));
    const q = -0.5 * (B + (B >= 0 ? 1 : -1) * s);
    let r1, r2;
    if (q === 0) { r1 = 0; r2 = 0; }
    else { r1 = q / A; r2 = C / q; }
    return r1 <= r2 ? [r1, r2] : [r2, r1];
  }

  /**
   * Full deg(2) analysis. Returns every quantity the page draws or reports.
   * Never throws; invalid input returns { valid:false, reason }.
   */
  function analyze(A, B, C) {
    if (![A, B, C].every(Number.isFinite)) return { valid: false, reason: "non-finite coefficient" };
    if (A === 0) return { valid: false, reason: "A = 0: not a quadratic" };

    const disc = B * B - 4 * A * C;
    const Vx = -B / (2 * A);
    const k = C / A;
    const hasFence = B !== 0;
    const F = hasFence ? -C / B : null;
    const eps = hasFence ? (A * C) / (B * B) : null;
    const tD = tol(B * B, 4 * A * C);
    const regime = Math.abs(disc) <= tD ? "double" : disc > 0 ? "real" : "complex";

    const out = {
      valid: true, A, B, C, disc, Vx, k, F, eps, hasFence, regime,
      caseAB: sgn(A * B),               // +1: Case I, -1: Case II, 0: no fence
      roots: [], rlo: null, rhi: null,   // real regime
      beta: null,                        // complex regime: imaginary half-part
      half: Math.sqrt(Math.abs(disc)) / (2 * Math.abs(A)), // |b| or beta
    };

    /* ---- roots ---------------------------------------------------------- */
    if (regime === "complex") {
      out.beta = out.half;
      out.roots = [{ re: Vx, im: out.beta }, { re: Vx, im: -out.beta }];
    } else {
      const [lo, hi] = regime === "double" ? [Vx, Vx] : realRoots(A, B, C, disc);
      out.rlo = lo; out.rhi = hi;
      out.roots = [{ re: lo, im: 0 }, { re: hi, im: 0 }];
    }

    /* ---- Vieta circle  Gamma: |z| = rho = sqrt|C/A|  (Argand plane) ---- */
    // b^2 = Vx^2 - k is the power of the point Vx w.r.t. Gamma (k > 0).
    //   k > 0: Vx outside (real, tangent construction) | on (double) | inside (complex, chord)
    //   k < 0: b^2 = Vx^2 + rho^2 = |Vx - i rho|^2   (opposite-sign real roots)
    //   k = 0: roots 0 and 2Vx
    const rho = Math.sqrt(Math.abs(k));
    let position;
    if (k === 0) position = "zero";
    else if (k < 0) position = "negative";
    else position = regime === "complex" ? "inside" : regime === "double" ? "on" : "outside";
    let tangent = null;
    if (position === "outside" && Vx !== 0) {
      const tx = k / Vx;                                // foot of T = rho^2 / Vx = 2F
      tangent = { x: tx, y: Math.sqrt(Math.max(0, k - tx * tx)) };
    }
    out.vieta = {
      rho, k, position, tangent,
      power: Vx * Vx - k,                               // = b^2 (signed)
      residual: regime === "complex"
        ? out.half * out.half - (k - Vx * Vx)           // beta^2 = rho^2 - Vx^2
        : out.half * out.half - (Vx * Vx - k),          // b^2 = Vx^2 - k
    };

    /* ---- Theorem 1: fence bound (real regime) ---------------------------- */
    if (regime !== "complex" && hasFence) {
      const s = out.caseAB;
      const refl = 2 * Vx - F;
      const t = tol(F, Vx, out.rlo, out.rhi);
      const oneSided = out.roots.every((r) => s * (F - r.re) >= -t);   // (B/A)(F-r) >= 0
      const primary = Math.abs(F - Vx) + t >= out.half;               // |F-Vx| >= |r-Vx|
      const chain = s > 0
        ? refl <= out.rlo + t && out.rlo <= Vx + t && Vx <= out.rhi + t && out.rhi <= F + t
        : F <= out.rlo + t && out.rlo <= Vx + t && Vx <= out.rhi + t && out.rhi <= refl + t;
      // gap identity: |F - r| = r^2 |A/B| for EACH real root
      const gaps = out.roots.map((r) => ({
        r: r.re, gap: Math.abs(F - r.re), pred: r.re * r.re * Math.abs(A / B),
      }));
      const gapOk = gaps.every((g) => Math.abs(g.gap - g.pred) <= tol(g.gap, g.pred, 1));
      out.fence = {
        F, refl, side: s, oneSided, primary, chain, gaps, gapOk,
        equality: Math.abs(C) <= tol(C), // |F - Vx| = |r - Vx|  <=>  C = 0
        // Theorem 1': lambda-squeeze, each root within lambda*|F - Vx| of its own fence
        lambda: (2 * A * C / (B * B - 2 * A * C)) ** 2,
        G: -C * B / (B * B - 2 * A * C),
        fOfF: A * F * F,                 // power of the fence point: f(F) = A F^2
        ok: oneSided && primary && chain && gapOk,
      };
      {
        const fe = out.fence, R = Math.abs(F - Vx), lam = fe.lambda;
        const FL = Math.min(F, refl), FR = Math.max(F, refl);
        fe.ext = { FL, FR, left: [FL, FL + lam * R], right: [FR - lam * R, FR],
          ok: out.rlo >= FL - t && out.rlo <= FL + lam * R + t && out.rhi >= FR - lam * R - t && out.rhi <= FR + t && lam <= 1 + 1e-12,
          fG: f(A, B, C, fe.G), lamfV: lam * f(A, B, C, Vx) };
        // Prop. 6 sharpness: |F - r_n| / |G - F| = (1+q^2)/2 in [1/2, 1); inner half [F2, G], F2 = (F+G)/2 = Newton(F)
        const near = Math.abs(out.rlo - F) <= Math.abs(out.rhi - F) ? out.rlo : out.rhi;
        const w = Math.abs(fe.G - F);
        fe.ext.sharp = w > 0 ? Math.abs(F - near) / w : null;
        fe.ext.sharp1 = R > 0 ? Math.abs(F - near) / R : null;
        fe.ext.F2 = (F + fe.G) / 2;
        fe.ok = fe.ok && fe.ext.ok;
      }
    }

    /* ---- per-root brackets + tightening (real, distinct, B,C != 0) -------- */
    // near root r_n in [F, Vx], far root r_f in [Vx, 2Vx - F].
    // level k+1: outer = Newton step from outer a_k; inner = chord between a_k and c_k.
    // level 2 closed forms: F2 = -(C/B)(B^2-AC)/(B^2-2AC),  G = -CB/(B^2-2AC).
    if (regime === "real" && hasFence && C !== 0) {
      out.tighten = tighten(A, B, C, 4);
    }

    /* ---- Theorem 2: annular bound (complex regime) ----------------------- */
    if (regime === "complex" && hasFence) {
      const inner = Math.abs(Vx);          // |AM|
      const outer = 2 * Math.abs(F);       // |HM|
      const mod = Math.sqrt(k);            // |r|, k > 0 forced
      const gm = Math.sqrt(inner * outer); // geometric mean of the radii
      const t = tol(inner, outer, mod);
      out.annulus = {
        inner, outer, mod, gm,
        strictLower: mod > inner,
        strictUpper: mod < outer,
        gmOk: Math.abs(gm - mod) <= t,
        ok: mod > inner && mod < outer && Math.abs(gm - mod) <= t,
      };
    }

    /* ---- means picture: M = Vx (AM), H = 2F (HM), G^2 = k ---------------- */
    if (hasFence) {
      const M = Vx, H = 2 * F;
      out.means = {
        M, H, MH: M * H, k,
        identity: Math.abs(M * H - k) <= tol(M * H, k), // G^2 = M H always
        ratio: Vx !== 0 ? Math.abs(H / M) : null,       // |H/M| = 4|eps|
      };
    }

    /* ---- normalized t-line: x = -(B/A) t  ->  t^2 - t + eps = 0 ---------- */
    if (hasFence) {
      const e = eps;
      const nd = 1 - 4 * e;
      out.tline = {
        eps: e, posts: [e, 1 - e], vertex: 0.5,
        roots: nd >= 0
          ? [(1 - Math.sqrt(nd)) / 2, (1 + Math.sqrt(nd)) / 2]
          : null,
        modulus: nd < 0 ? Math.sqrt(e) : null, // |t| = sqrt(eps), annulus 1/2 < sqrt(eps) < 2 eps
        thm1Gap: 4 * e * e,                    // (1-2e)^2 - (1-4e) = 4 e^2 >= 0
      };
    }

    /* ---- recentering on Gamma (C/A < 0)  Prop. 5 ------------------------- */
    if (k < 0) out.recenter = recenter(A, B, C);

    /* ---- efficiency metrics -------------------------------------------- */
    // real: q = r_small / r_large in [-1,1]; complex: theta = |arg r|.  eps = q/(1+q)^2 = 1/(4 cos^2 theta)
    if (hasFence) {
      const fuji = 2 * Math.max(Math.abs(B / A), Math.sqrt(Math.abs(C / (2 * A))));
      const e = {};
      if (regime !== "complex") {
        const [s1, s2] = Math.abs(out.rlo) <= Math.abs(out.rhi) ? [out.rlo, out.rhi] : [out.rhi, out.rlo];
        e.q = s2 !== 0 ? s1 / s2 : 0;
        e.eta1 = 2 * Math.abs(F - Vx) > 0 ? (out.rhi - out.rlo) / (2 * Math.abs(F - Vx)) : 1;
        e.outer = Math.max(Math.abs(F), Math.abs(2 * Vx - F));
        e.maxr = Math.max(Math.abs(out.rlo), Math.abs(out.rhi));
      } else {
        e.theta = Math.atan2(out.beta, Math.abs(Vx)) * 180 / Math.PI;
        e.kappa = Math.sqrt(k) / Math.abs(Vx);        // = 2|F|/|r| = sec(theta)
        e.outer = 2 * Math.abs(F);
        e.maxr = Math.sqrt(k);
      }
      e.fuji = fuji;
      e.oursOver = e.maxr > 0 ? e.outer / e.maxr : null;
      e.fujiOver = e.maxr > 0 ? fuji / e.maxr : null;
      e.oursTighter = e.outer <= fuji * (1 + 1e-12);
      e.predictTighter = Math.abs(eps) <= 1;          // Prop. 4(4)
      out.eff = e;
    }

    return out;
  }

  /**
   * Newton-Fourier tightening from the fence.  Returns per-root brackets by level:
   * levels[k] = { near:[a,c], far:[2Vx-a, 2Vx-c], width } , level 1 = [F, Vx].
   */
  function tighten(A, B, C, nLevels = 4) {
    const fx = (x) => (A * x + B) * x + C, fp = (x) => 2 * A * x + B;
    const Vx = -B / (2 * A);
    let a = -C / B, c = Vx;
    const levels = [];
    for (let k = 1; k <= nLevels; k++) {
      levels.push({ k, near: [a, c], far: [2 * Vx - a, 2 * Vx - c], width: Math.abs(c - a) });
      const fa = fx(a), fc = fx(c);
      if (fa === 0 || fc === fa) break;
      const a2 = a - fa / fp(a), c2 = a - fa * (c - a) / (fc - fa);
      a = a2; c = c2;
    }
    const D2 = B * B - 2 * A * C;
    return { levels, F2: -(C / B) * (B * B - A * C) / D2, G: -C * B / D2 };
  }

  /**
   * Recentering on the Vieta circle (C/A < 0): h = sgn(AB) * sqrt|C/A|, g(y) = f(y + h).
   * eps' = s/(2s+1)^2 with s = sqrt|eps|;  eps' <= 1/8 always, <= 1/9 when |eps| >= 1.
   * Returns brackets mapped back to x (near root to h: [F_h, Vx]; far: [Vx, 2Vx - F_h]).
   */
  function recenter(A, B, C) {
    if (!(C / A < 0)) return null;
    const rho = Math.sqrt(Math.abs(C / A));
    const h = (A * B === 0 ? 1 : Math.sign(A * B)) * rho;
    const Bp = 2 * A * h + B, Cp = (A * h + B) * h + C;       // g(y) = A y^2 + Bp y + Cp
    const epsP = Bp !== 0 ? (A * Cp) / (Bp * Bp) : null;
    const s = B !== 0 ? Math.sqrt(Math.abs(A * C)) / Math.abs(B) : Infinity;
    const pred = Number.isFinite(s) ? s / ((2 * s + 1) ** 2) : 0;
    let Fh = null, levels = null;
    if (Bp !== 0) {
      Fh = h - Cp / Bp;                                        // = Newton step from h
      if (Cp !== 0 && Bp * Bp - 4 * A * Cp > 0) {
        const T = tighten(A, Bp, Cp, 4);
        levels = T.levels.map((L) => ({ k: L.k, near: [L.near[0] + h, L.near[1] + h], far: [L.far[0] + h, L.far[1] + h], width: L.width }));
      }
    }
    return { h, rho, Bp, Cp, eps: epsP, epsPred: pred, s, Fh, levels };
  }

  /** f(x) evaluator. */
  const f = (A, B, C, x) => (A * x + B) * x + C;

  /** Formatter: compact, signed-zero-safe. */
  function fmt(x, d = 4) {
    if (x === null || x === undefined) return "—";
    if (!Number.isFinite(x)) return x > 0 ? "∞" : x < 0 ? "−∞" : "NaN";
    if (Math.abs(x) < 1e-12) x = 0;
    const ax = Math.abs(x);
    let s = ax !== 0 && (ax >= 1e5 || ax < 1e-3) ? x.toExponential(2) : x.toFixed(d);
    if (s.includes(".") && !s.includes("e")) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s.replace("-", "−");
  }

  return { analyze, tighten, recenter, f, fmt, sgn };
});
