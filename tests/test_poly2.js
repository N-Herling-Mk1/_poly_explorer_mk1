// Node test for js/poly2.js — run:  node tests/test_poly2.js
// Random coefficient sweep (seeded) + hand-checked cases. Prints progress.
"use strict";
const P = require("../js/poly2.js");

let seed = 20261203;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 20 - 10;

const N = 200000;
const fails = [];
const count = { real: 0, double: 0, complex: 0, noFence: 0 };

for (let i = 0; i < N; i++) {
  let A = rnd(), B = rnd(), C = rnd();
  if (i % 50 === 0) C = 0;                      // force equality case
  if (i % 77 === 0) B = 0;                      // force no-fence case
  if (i % 91 === 0) { C = (B * B) / (4 * A); }  // force double root
  const o = P.analyze(A, B, C);
  count[o.regime]++;
  if (!o.hasFence) { count.noFence++; continue; }
  if (Math.abs(o.vieta.residual) > 1e-7 * Math.max(1, Math.abs(o.k), o.Vx * o.Vx)) fails.push(["vieta power", A, B, C]);
  if (o.vieta.tangent) {                          // T on Gamma, |T - Vx| = b, foot of T = 2F
    const T = o.vieta.tangent, sc = Math.max(1, Math.abs(o.k), o.Vx * o.Vx, o.F * o.F);
    if (Math.abs(T.x * T.x + T.y * T.y - o.k) > 1e-7 * sc) fails.push(["T on Gamma", A, B, C]);
    if (Math.abs((T.x - o.Vx) ** 2 + T.y * T.y - o.half * o.half) > 1e-6 * sc) fails.push(["tangent length", A, B, C]);
    if (Math.abs(T.x - 2 * o.F) > 1e-7 * sc) fails.push(["foot = 2F", A, B, C]);
  }
  if (o.tighten) {                                // per-root brackets contain the roots at every level
    const T = o.tighten, sc = Math.max(1, Math.abs(o.rlo), Math.abs(o.rhi), Math.abs(o.F)), tl = 1e-8 * sc;
    const near = Math.abs(o.rlo - o.F) <= Math.abs(o.rhi - o.F) ? o.rlo : o.rhi, far = o.rlo + o.rhi - near;
    for (const L of T.levels) {
      const [a, c] = L.near, [fa, fc] = L.far;
      if (!(Math.min(a, c) - tl <= near && near <= Math.max(a, c) + tl)) { fails.push(["near bracket", A, B, C, L.k]); break; }
      if (!(Math.min(fa, fc) - tl <= far && far <= Math.max(fa, fc) + tl)) { fails.push(["far bracket", A, B, C, L.k]); break; }
    }
    if (T.levels[1] && (Math.abs(T.levels[1].near[0] - T.F2) > 1e-8 * sc || Math.abs(T.levels[1].near[1] - T.G) > 1e-8 * sc)) fails.push(["level-2 closed form", A, B, C]);
  }
  if (o.eff && o.eff.oursTighter !== o.eff.predictTighter && Math.abs(Math.abs(o.eps) - 1) > 1e-6) fails.push(["Fujiwara crossover |eps|<=1", A, B, C, o.eps]);
  if (o.eff && o.eff.eta1 !== undefined && o.regime === "real") {
    const q = o.eff.q, pred = (1 - q * q) / (1 + q * q);
    if (Math.abs(o.eff.eta1 - pred) > 1e-7) fails.push(["eta1(q)", A, B, C]);
  }
  if (o.eff && o.eff.kappa !== undefined && Math.abs(o.eff.kappa - 1 / Math.cos(o.eff.theta * Math.PI / 180)) > 1e-7 * o.eff.kappa) fails.push(["kappa = sec theta", A, B, C]);
  if (o.recenter && o.B !== 0) {                  // Prop. 5
    const R = o.recenter;
    if (Math.abs(R.eps - R.epsPred) > 1e-9 * Math.max(1, R.epsPred)) fails.push(["recenter eps' formula", A, B, C]);
    if (!(R.eps > 0 && R.eps <= 0.125 + 1e-12)) fails.push(["recenter eps' <= 1/8", A, B, C, R.eps]);
    if (Math.abs(o.eps) >= 1 && R.eps > 1 / 9 + 1e-12) fails.push(["recenter eps' <= 1/9", A, B, C, R.eps]);
    if (R.levels) {
      const sc = Math.max(1, Math.abs(o.rlo), Math.abs(o.rhi)), tl = 1e-8 * sc;
      const near = Math.abs(o.rlo - R.h) <= Math.abs(o.rhi - R.h) ? o.rlo : o.rhi, far = o.rlo + o.rhi - near;
      for (const L of R.levels) {
        if (!(Math.min(...L.near) - tl <= near && near <= Math.max(...L.near) + tl)) { fails.push(["recenter near bracket", A, B, C, L.k]); break; }
        if (!(Math.min(...L.far) - tl <= far && far <= Math.max(...L.far) + tl)) { fails.push(["recenter far bracket", A, B, C, L.k]); break; }
      }
      const eta = (o.rhi - o.rlo) / Math.abs(R.levels[0].far[0] - R.levels[0].near[0]);
      if (eta < 2 * Math.SQRT2 / 3 - 1e-9) fails.push(["recenter eta1' >= 2sqrt2/3", A, B, C, eta]);
    }
  }
  if (o.vieta.position === "outside" && !(Math.abs(o.Vx) >= o.vieta.rho)) fails.push(["outside", A, B, C]);
  if (o.vieta.position === "inside" && !(Math.abs(o.Vx) < o.vieta.rho)) fails.push(["inside", A, B, C]);
  if (!o.means.identity) fails.push(["AM*HM=k", A, B, C]);
  if (o.regime !== "complex" && !o.fence.ok) fails.push(["thm1", A, B, C, o.fence]);
  if (o.fence && !o.fence.ext.ok) fails.push(["thm1' lambda squeeze", A, B, C]);
  if (o.fence && o.fence.ext.sharp !== null && o.regime === "real") {
    const e = o.fence.ext, sc = Math.max(1, Math.abs(o.F), Math.abs(o.fence.G)), tl = 1e-8 * sc;
    if (!(e.sharp >= 0.5 - 1e-7 && e.sharp <= 1 + 1e-7)) fails.push(["sharpness in [1/2,1]", A, B, C, e.sharp]);
    const near = Math.abs(o.rlo - o.F) <= Math.abs(o.rhi - o.F) ? o.rlo : o.rhi;
    if (!(Math.min(e.F2, o.fence.G) - tl <= near && near <= Math.max(e.F2, o.fence.G) + tl)) fails.push(["inner half", A, B, C]);
    if (Math.abs(near) > Math.min(Math.abs(o.rlo), Math.abs(o.rhi)) + tl) fails.push(["fence nearer smaller root", A, B, C]);
  }
  if (o.fence && Math.abs(o.fence.ext.fG - o.fence.ext.lamfV) > 1e-8 * Math.max(1, Math.abs(o.fence.ext.lamfV), o.F * o.F)) fails.push(["f(G) = lambda f(Vx)", A, B, C]);
  if (o.regime === "complex" && !o.annulus.ok) fails.push(["thm2", A, B, C, o.annulus]);
  // |H/M| = 4|eps|
  if (o.means.ratio !== null && Math.abs(o.means.ratio - 4 * Math.abs(o.eps)) > 1e-7 * Math.max(1, o.means.ratio)) fails.push(["ratio", A, B, C]);
  // regime <-> eps vs 1/4
  if (o.regime === "complex" && !(o.eps > 0.25)) fails.push(["eps>1/4", A, B, C]);
  if (o.regime === "real" && !(o.eps < 0.25)) fails.push(["eps<1/4", A, B, C]);
  if ((i + 1) % 40000 === 0) process.stdout.write(`  [${"#".repeat((i + 1) / 40000)}${" ".repeat(5 - (i + 1) / 40000)}] ${i + 1}/${N}\n`);
}

// hand checks
const hc = (A, B, C, want) => {
  const o = P.analyze(A, B, C);
  const got = { regime: o.regime, rlo: o.rlo, rhi: o.rhi, F: o.F, Vx: o.Vx };
  for (const key in want) if (Math.abs(got[key] - want[key]) > 1e-12 && got[key] !== want[key]) fails.push(["hand", A, B, C, key, got[key], want[key]]);
};
hc(1, 3, 2, { regime: "real", rlo: -2, rhi: -1, F: -2 / 3, Vx: -1.5 });
hc(1, -3, 2, { regime: "real", rlo: 1, rhi: 2, F: 2 / 3, Vx: 1.5 });
hc(1, 2, 1, { regime: "double", Vx: -1 });
hc(1, 1, 1, { regime: "complex", Vx: -0.5, F: -1 });
hc(1, -5, 0, { regime: "real", rlo: 0, rhi: 5, F: 0 });

console.log("regimes:", count);
if (fails.length) { console.log("FAIL", fails.length, fails.slice(0, 5)); process.exit(1); }
console.log(`PASS — ${N} random + 5 hand cases`);
