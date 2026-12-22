/* ==========================================================================
   poly3.js — deg(3) math core for _poly_explorer_mk1
   Pure functions only (no DOM). Browser: window.Poly3. Node: module.exports.

   Conventions
     f(x) = A x^3 + B x^2 + C x + D,  A != 0
     x = X + h,  h = -B/(3A)            (inflection point = root centroid)
     X^3 + p X + q = 0                  depressed cubic
       p = (3AC - B^2)/(3A^2),  q = (2B^3 - 9ABC + 27A^2 D)/(27A^3)
     roots X = a + b, a - b, -2a        Vieta decomposition
       3a^2 + b^2 = -p,   2a(a^2 - b^2) = q
     b real  -> three real roots (Vieta ellipse, p < 0)
     b = i*beta -> one real root -2a, pair a +/- i*beta (Vieta hyperbola)
     s = sqrt(|p|/3)                    critical points X = +/- s when p < 0
     Delta = -4p^3 - 27q^2 = 4 b^2 (9a^2 - b^2)^2
   Twin cubics (p < 0): X = k + u, k = +/- s:  u^3 + P u^2 + Z = 0,
     P = 3k = +/- 3s,  Z = q - 2k^3 = q -/+ 2s^3,  twin fence at X = k - P = -2k
   Depressed fence: F0 = -q/p  (root of the linear part pX + q)
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Poly3 = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SQ3 = Math.sqrt(3);
  const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
  const cbrt = Math.cbrt;

  /** Depressed form of A x^3 + B x^2 + C x + D. */
  function depress(A, B, C, D) {
    return {
      h: -B / (3 * A),
      p: (3 * A * C - B * B) / (3 * A * A),
      q: (2 * B * B * B - 9 * A * B * C + 27 * A * A * D) / (27 * A * A * A),
    };
  }

  /**
   * Pair point and roots of X^3 + pX + q from the parameterized Vieta conic.
   * Canonical labeling: three real roots -> phi in [0, pi/3], so
   *   a+b (largest)  >=  a-b (middle)  >=  -2a (smallest).
   * One real root -> r3 = -2a is the real root, pair a +/- i beta (beta >= 0).
   */
  function solveDepressed(p, q) {
    const o = { p, q };
    if (p < 0) {
      const s = Math.sqrt(-p / 3), c = q / (2 * s * s * s);
      o.s = s; o.c = c;
      if (Math.abs(c) <= 1) {
        const phi = Math.acos(c) / 3;               // cos 3phi = q / 2s^3
        o.regime = "ellipse"; o.phi = phi;
        o.a = s * Math.cos(phi); o.b = SQ3 * s * Math.sin(phi); o.beta = 0;
        o.real = [o.a + o.b, o.a - o.b, -2 * o.a];   // hi, mid, lo
      } else {
        const sig = sgn(q), t = Math.acosh(Math.abs(c)) / 3;  // cosh 3t = |q| / 2s^3
        o.regime = "hypEW"; o.t = t; o.sig = sig;
        o.a = sig * s * Math.cosh(t); o.beta = SQ3 * s * Math.sinh(t); o.b = NaN;
        o.real = [-2 * o.a];
      }
    } else if (p > 0) {
      const s = Math.sqrt(p / 3), t = Math.asinh(q / (2 * s * s * s)) / 3;  // sinh 3t = q / 2s^3
      o.s = s; o.regime = "hypNS"; o.t = t;
      o.a = s * Math.sinh(t); o.beta = SQ3 * s * Math.cosh(t); o.b = NaN;
      o.real = [-2 * o.a];
    } else {
      o.s = 0; o.regime = q === 0 ? "triple" : "cone";
      o.a = cbrt(q) / 2; o.beta = SQ3 * Math.abs(o.a); o.b = q === 0 ? 0 : NaN;
      o.real = q === 0 ? [0, 0, 0] : [-2 * o.a];
    }
    o.complex = o.real.length === 1 && o.beta > 0 ? { re: o.a, im: o.beta } : null;
    return o;
  }

  /** Twin-cubic data at the critical points k = +s (local min) and k = -s (local max). p < 0 only. */
  function twins(p, q) {
    if (!(p < 0)) return null;
    const s = Math.sqrt(-p / 3);
    const mk = (k) => ({ k, P: 3 * k, Z: q - 2 * k * k * k, fence: -2 * k, cubeFence: k + cbrt(-(q - 2 * k * k * k)) });
    return { s, plus: mk(s), minus: mk(-s) };
  }

  /**
   * Certified brackets for the real roots of X^3 + pX + q (depressed coordinates).
   * Returns an array of [lo, hi], one per real root, ascending.
   * Uses q >= 0 and the symmetry X -> -X for q < 0.
   */
  function brackets(p, q) {
    if (q < 0) return brackets(p, -q).map(([l, h]) => [-h, -l]).reverse();
    if (p < 0) {
      const s = Math.sqrt(-p / 3), s3 = s * s * s, F0 = q / (3 * s * s);
      if (q <= 2 * s3) {                               // three real roots (or a double root)
        return [
          [-2 * s, -SQ3 * s],                              // Thm: twin fence (k=+s)  &  X^2 + p = -q/X
          [F0, F0 + s / 3],                                // depressed fence + gap identity
          [s, Math.min(SQ3 * s, s + cbrt(2 * s3 - q))],    // critical point, sqrt(-p), cube-root fence
        ];
      }
      const lo = Math.max(-s - cbrt(q + 2 * s3), -cbrt(4 * q));   // cube-root fence (k=-s), annulus
      const hi = Math.min(-2 * s, s - cbrt(q - 2 * s3));          // twin fence (k=+s), cube-root fence (k=+s)
      return [[lo, hi]];
    }
    if (p > 0) {
      if (q === 0) return [[0, 0]];
      return [[-Math.min(cbrt(q), q / p), -q / (Math.pow(q, 2 / 3) + p)]];
    }
    return [[-cbrt(q), -cbrt(q)]];
  }

  /** Middle-root squeeze (p < 0, three real roots): X <- -(q + X^3)/p from 0 (below) and from s (above). */
  function squeezeMiddle(p, q, n) {
    if (!(p < 0)) return null;
    const flip = q < 0, Q = Math.abs(q), s = Math.sqrt(-p / 3);
    if (Q > 2 * s * s * s) return null;
    const g = (X) => -(Q + X * X * X) / p;
    let lo = 0, hi = s;
    const levels = [];
    for (let k = 0; k < n; k++) {
      lo = g(lo); hi = g(hi);
      levels.push(flip ? [-hi, -lo] : [lo, hi]);
    }
    return levels;
  }

  /**
   * Per-root squeeze, three real roots (p < 0, |q| <= 2s^3). Level 1 = brackets().
   * Level k+1 substitutes level k into the three gap identities
   *   (X + 2s)(X - s)^2 = 2s^3 - q,   X^3 = 3s^2 (X - F0),   (2s - X)(X + s)^2 = q + 2s^3,
   * each of which is an increasing map on its root's bracket. Returns levels[0..n-1].
   */
  function squeeze(p, q, n) {
    if (!(p < 0)) return null;
    const s = Math.sqrt(-p / 3);
    if (Math.abs(q) > 2 * s * s * s) return null;
    if (q < 0) return squeeze(p, -q, n).map((lv) => lv.map(([l, h]) => [-h, -l]).reverse());
    const Kp = 2 * s * s * s - q, Km = q + 2 * s * s * s, F0 = q / (3 * s * s);
    const mLo = (X) => -2 * s + Kp / ((X - s) * (X - s));
    const mMid = (X) => F0 + (X * X * X) / (3 * s * s);
    const mHi = (X) => 2 * s - Km / ((X + s) * (X + s));
    let cur = brackets(p, q);
    const levels = [cur];
    for (let k = 1; k < n; k++) {
      const maps = [mLo, mMid, mHi];
      cur = cur.map(([l, h], i) => [Math.max(l, maps[i](l)), Math.min(h, maps[i](h))]);
      levels.push(cur);
    }
    return levels;
  }

  /** Full analysis in x (original) coordinates. */
  function analyze3(A, B, C, D) {
    const dp = depress(A, B, C, D);
    const sol = solveDepressed(dp.p, dp.q);
    const shift = (v) => v + dp.h;
    const br = brackets(dp.p, dp.q);
    return {
      ...dp, ...sol,
      disc: -4 * dp.p ** 3 - 27 * dp.q ** 2,
      roots: sol.real.map(shift),
      pair: sol.complex ? { re: shift(sol.complex.re), im: sol.complex.im } : null,
      twins: twins(dp.p, dp.q),
      F0: dp.p !== 0 ? -dp.q / dp.p : NaN,
      brackets: br, bracketsX: br.map(([l, h]) => [shift(l), shift(h)]),
      vietaPair: sol.complex ? { mod2: sol.real[0] ** 2 + dp.p } : null,   // |pair|^2 = r^2 + p
    };
  }

  return { depress, solveDepressed, twins, brackets, squeeze, squeezeMiddle, analyze3, sgn, SQ3 };
});
