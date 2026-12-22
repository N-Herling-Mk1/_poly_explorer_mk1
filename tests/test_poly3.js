// Node test for js/poly3.js — run:  node tests/test_poly3.js
// Seeded random cubics (TEST COEFFICIENTS, not data) + hand cases. Prints progress.
"use strict";
const P = require("../js/poly3.js");

let seed = 20261205;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 20 - 10;

const N = 200000;
const fails = [];
const count = { ellipse: 0, hypEW: 0, hypNS: 0, cone: 0, triple: 0 };
const fail = (tag, ...v) => { if (fails.length < 40) fails.push([tag, ...v.map((x) => +(+x).toPrecision(6))]); };
const near = (x, y, sc, rt = 1e-7) => Math.abs(x - y) <= rt * Math.max(1, sc);

function check(p, q, tagInfo) {
  const o = P.solveDepressed(p, q);
  count[o.regime]++;
  const sc = Math.max(Math.abs(p), Math.abs(q) ** (2 / 3), 1);
  const s = o.s;
  // ---- Part I: Vieta decomposition -------------------------------------------------------
  const b2 = o.regime === "ellipse" ? o.b * o.b : -o.beta * o.beta;      // b^2 (negative for complex class)
  if (!near(3 * o.a * o.a + b2, -p, sc)) fail("V: 3a^2+b^2=-p", p, q);
  if (!near(2 * o.a * (o.a * o.a - b2), q, sc ** 1.5)) fail("V: 2a(a^2-b^2)=q", p, q);
  const disc = -4 * p ** 3 - 27 * q * q, disc2 = 4 * b2 * (9 * o.a * o.a - b2) ** 2;
  if (!near(disc, disc2, sc ** 3, 1e-6)) fail("Delta = 4b^2(9a^2-b^2)^2", p, q, disc, disc2);
  for (const r of o.real) if (!near(r ** 3 + p * r + q, 0, sc ** 1.5, 1e-6)) fail("root residual", p, q, r);
  // Theorem 1 (self-similar): 8a^3 + 2pa - q = 0 for the chosen centre
  if (!near(8 * o.a ** 3 + 2 * p * o.a - q, 0, sc ** 1.5, 1e-6)) fail("self-similar 8a^3+2pa-q", p, q);
  // Corollary 2.1 (unified forms): real parts / imaginary parts of 2s C(t + (2k+1) pi i/3)
  if (o.regime === "hypEW" || o.regime === "hypNS") {
    const t = o.t, s_ = o.s, sg = o.regime === "hypEW" ? o.sig : 1;
    for (let k = 0; k < 3; k++) {
      const ph = (2 * k + 1) * Math.PI / 3;   // cosh(t+i ph) = cosh t cos ph + i sinh t sin ph ; sinh(t+i ph) = sinh t cos ph + i cosh t sin ph
      const re = o.regime === "hypEW" ? 2 * sg * s_ * Math.cosh(t) * Math.cos(ph) : 2 * s_ * Math.sinh(t) * Math.cos(ph);
      const im = o.regime === "hypEW" ? 2 * sg * s_ * Math.sinh(t) * Math.sin(ph) : 2 * s_ * Math.cosh(t) * Math.sin(ph);
      const ok = (Math.abs(im) < 1e-9 * Math.max(1, s_) && near(re, o.real[0], s_)) || (near(re, o.a, s_) && near(Math.abs(im), o.beta, s_));
      if (!ok) fail("unified form k=" + k, p, q);
    }
  }
  if (o.complex) {                                                       // pair a +/- i beta is a root
    const x = o.a, y = o.beta;                                            // (x+iy)^3 + p(x+iy) + q
    const re = x ** 3 - 3 * x * y * y + p * x + q, im = 3 * x * x * y - y ** 3 + p * y;
    if (!near(re, 0, sc ** 1.5, 1e-6) || !near(im, 0, sc ** 1.5, 1e-6)) fail("pair residual", p, q);
    const r = o.real[0], m2 = x * x + y * y;
    if (!near(m2, r * r + p, sc)) fail("|pair|^2 = r^2 + p", p, q);
    if (r !== 0 && !near(m2, -q / r, sc, 1e-6)) fail("|pair|^2 = -q/r", p, q);
    if (Math.abs(r) > Math.cbrt(4 * Math.abs(q)) * (1 + 1e-9) + 1e-12) fail("annulus |r|<=cbrt(4|q|)", p, q);
    if (Math.sqrt(m2) < Math.cbrt(Math.abs(q) / 2) * (1 - 1e-9) - 1e-12) fail("annulus |pair|>=cbrt(|q|/2)", p, q);
  }
  if (o.regime === "ellipse") {
    // D3: rotating the normalized point (a, b/sqrt3) by 120 deg relabels the same roots
    const u = o.a, v = o.b / P.SQ3, c = -0.5, sn = Math.sqrt(3) / 2;
    const u2 = c * u - sn * v, v2 = sn * u + c * v, a2 = u2, bb = P.SQ3 * v2;
    const set1 = [...o.real].sort((x, y) => x - y), set2 = [a2 + bb, a2 - bb, -2 * a2].sort((x, y) => x - y);
    for (let i = 0; i < 3; i++) if (!near(set1[i], set2[i], s)) fail("D3 relabel", p, q);
    // 45-degree tangents: a+b <= 2s on the ellipse, equality at (s/2, 3s/2)
    if (o.a + o.b > 2 * s * (1 + 1e-12) || Math.abs(o.a - o.b) > 2 * s * (1 + 1e-12)) fail("45deg shadow <= 2s", p, q);
  }
  // ---- Part II -------------------------------------------------------------------------------
  const real = [...o.real].sort((x, y) => x - y);
  const T = P.twins(p, q);
  if (T) for (const tw of [T.plus, T.minus]) {
    for (const r of real) {
      const u = r - tw.k;
      // twin reduction: r^3+pr+q = u^3 + P u^2 + Z
      if (!near(u ** 3 + tw.P * u * u + tw.Z, r ** 3 + p * r + q, sc ** 1.5, 1e-6)) fail("twin reduction", p, q);
      // Thm 3: Z (r - fence) <= 0 ; gap |r - fence| (r-k)^2 = |Z|
      if (tw.Z * (r - tw.fence) > 1e-7 * sc ** 2.5) fail("Thm3 twin fence side", p, q, r, tw.k);
      if (!near(Math.abs(r - tw.fence) * u * u, Math.abs(tw.Z), sc ** 1.5, 1e-6)) fail("Thm3 gap identity", p, q, r);
      // Thm 4: P ((r-k)^3 + Z) <= 0
      if (tw.P * (u ** 3 + tw.Z) > 1e-7 * sc ** 2) fail("Thm4 cube-root fence", p, q, r, tw.k);
    }
    // fence point is where f takes its critical value again
    const F = tw.fence;
    if (!near(F ** 3 + p * F + q, tw.k ** 3 + p * tw.k + q, sc ** 1.5, 1e-6)) fail("f(fence)=f(k)", p, q);
  }
  if (p !== 0) {                                   // Thm 5 depressed fence
    const F0 = -q / p;
    for (const r of real) {
      if (p * r * (r - F0) > 1e-7 * sc ** 2) fail("Thm5 pX(X-F0)<=0", p, q, r);
      if (!near(Math.abs(r - F0) * Math.abs(p), Math.abs(r) ** 3, sc ** 1.5, 1e-6)) fail("Thm5 gap", p, q, r);
    }
  }
  // brackets contain the roots
  const br = P.brackets(p, q);
  if (br.length !== real.length) fail("bracket count", p, q, br.length, real.length);
  else for (let i = 0; i < real.length; i++) {
    const [l, h] = br[i], tl = 1e-7 * Math.max(1, Math.abs(real[i]), s || 0);
    if (!(l <= h + tl)) fail("bracket order", p, q, l, h);
    if (real[i] < l - tl || real[i] > h + tl) fail("bracket contains root " + i, p, q, l, real[i], h);
  }
  // per-root squeeze (all three roots), nested and containing
  const SQ = P.squeeze(p, q, 5);
  if (SQ && real.length === 3) SQ.forEach((lv, k) => lv.forEach(([l, h], i) => {
    const tl = 1e-7 * Math.max(1, s);
    if (real[i] < l - tl || real[i] > h + tl) fail("squeeze L" + (k + 1) + " root " + i, p, q, l, real[i], h);
    if (k > 0 && (l < SQ[k - 1][i][0] - tl || h > SQ[k - 1][i][1] + tl)) fail("squeeze nested", p, q);
  }));
  // middle-root squeeze
  const sq = P.squeezeMiddle(p, q, 6);
  if (sq && real.length === 3) for (const [l, h] of sq) {
    const tl = 1e-7 * Math.max(1, s);
    if (real[1] < l - tl || real[1] > h + tl) fail("squeeze contains mid", p, q, l, real[1], h);
  }
}

const t0 = Date.now();
for (let i = 0; i < N; i++) {
  let A = rnd(), B = rnd(), C = rnd(), D = rnd();
  if (i % 97 === 0) D = 0;
  const d = P.depress(A, B, C, D);
  let { p, q } = d;
  if (i % 61 === 0) { const s = Math.sqrt(Math.abs(p) / 3); q = (rnd() > 0 ? 1 : -1) * 2 * s ** 3; } // double-root boundary
  if (i % 83 === 0) p = 0;
  check(p, q);
  // original-coordinate consistency: roots of A x^3 + ... from analyze3
  if (i % 10 === 0) {
    const o = P.analyze3(A, B, C, D);
    const sc = Math.max(1, ...[A, B, C, D].map(Math.abs));
    for (const x of o.roots) {
      const fx = A * x ** 3 + B * x * x + C * x + D, sx = Math.max(1, Math.abs(x)) ** 3 * sc;
      if (Math.abs(fx) > 1e-6 * sx) fail("analyze3 root residual", A, B, C, D, x);
    }
  }
  if ((i + 1) % 40000 === 0) process.stdout.write(`\r  [${"#".repeat((i + 1) / 40000)}${".".repeat(5 - (i + 1) / 40000)}] ${i + 1}/${N}`);
}
console.log(`\n  random sweep done in ${((Date.now() - t0) / 1000).toFixed(1)} s`, count);

// ---- hand cases ------------------------------------------------------------------------------
const hand = [
  ["X^3-3X+1", -3, 1], ["X^3-3X", -3, 0], ["X^3-3X+2 (double)", -3, 2], ["X^3-3X+4", -3, 4],
  ["X^3+3X-4", 3, -4], ["X^3+8", 0, 8], ["X^3-3X-1", -3, -1], ["X^3-3X+1.7", -3, 1.7],
];
for (const [name, p, q] of hand) {
  check(p, q);
  const o = P.solveDepressed(p, q), br = P.brackets(p, q);
  console.log(`  ${name.padEnd(20)} ${o.regime.padEnd(8)} a=${o.a.toFixed(4)} ${o.regime === "ellipse" ? "b=" + o.b.toFixed(4) : "beta=" + o.beta.toFixed(4)}`
    + `  real=[${o.real.map((r) => r.toFixed(4)).join(", ")}]  brackets=${br.map(([l, h]) => `[${l.toFixed(4)}, ${h.toFixed(4)}]`).join(" ")}`);
}
for (const lv of P.squeeze(-3, 1, 4)) console.log("  squeeze X^3-3X+1:", lv.map(([l, h]) => `[${l.toFixed(5)}, ${h.toFixed(5)}]`).join(" "));
for (const lv of P.squeeze(-3, 0, 3)) console.log("  squeeze X^3-3X  :", lv.map(([l, h]) => `[${l.toFixed(5)}, ${h.toFixed(5)}]`).join(" "));
const sq = P.squeezeMiddle(-3, 1, 4);
console.log("  squeeze X^3-3X+1 middle root:", sq.map(([l, h]) => `[${l.toFixed(6)}, ${h.toFixed(6)}]`).join(" "));

// ---- efficiency (closed form in the trace parameter; s = 1) ----------------------------------
// three real roots: bracket widths relative to s, worst over phi in [0, pi/3]
let worst = [0, 0, 0];
for (let k = 0; k <= 3000; k++) {
  const phi = (k / 3000) * Math.PI / 3, q = 2 * Math.cos(3 * phi);
  const br = P.brackets(-3, q);
  br.forEach(([l, h], i) => { worst[i] = Math.max(worst[i], h - l); });
}
console.log("  3-real worst bracket width / s  (lo, mid, hi):", worst.map((w) => w.toFixed(4)).join(", "));
// one real root, p<0: relative width (hi-lo)/|r| as t grows
const relW = [];
for (const t of [0.05, 0.25, 0.5, 1, 2, 4]) {
  const q = 2 * Math.cosh(3 * t), r = -2 * Math.cosh(t), [[l, h]] = P.brackets(-3, q);
  relW.push(`t=${t}: ${((h - l) / Math.abs(r)).toFixed(4)}`);
}
console.log("  p<0 one real root, (hi-lo)/|r|:", relW.join("  "));
let worstNS = 0, argNS = 0;
for (let k = 1; k <= 4000; k++) {
  const t = k / 400, q = 2 * Math.sinh(3 * t), r = -2 * Math.sinh(t), [[l, h]] = P.brackets(3, q);
  const w = (h - l) / Math.abs(r); if (w > worstNS) { worstNS = w; argNS = t; }
}
console.log(`  p>0: worst (hi-lo)/|r| = ${worstNS.toFixed(4)} at t = ${argNS.toFixed(3)}`);

if (fails.length) { console.log("FAIL", fails.length); for (const f of fails) console.log("  ", f); process.exit(1); }
console.log("PASS");
