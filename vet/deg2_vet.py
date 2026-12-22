"""
deg2_vet.py — Stage-B numerical vet for the DEG(2) results on the site.

    python vet/deg2_vet.py                 # 1,000,000 random coefficient triples
    python vet/deg2_vet.py --n 5000000 --seed 7

!! INPUTS ARE RANDOM TEST COEFFICIENTS (A,B,C ~ Uniform[-10,10]), GENERATED HERE. !!
!! They exercise the identities; they are not data and carry no physical meaning.  !!

Checks (each reported as pass count / applicable count, plus worst residual):
  V1  Vieta:         a = Vx;  a^2 - b^2 = C/A (real) | a^2 + beta^2 = C/A (complex)
  VC  Vieta circle:  C/A > 0, real: tangent point T on |z| = sqrt(C/A), |T - Vx| = b,
                     foot of T = 2F, roots an inverse pair (r_- r_+ = C/A)
  T1i Theorem 1(i):  (B/A)(F - r) >= 0 for each real root
  T1  Theorem 1(ii): |F - Vx| >= |r - Vx|, and the bracketing chain by sgn(AB)
  T1' Theorem 1':    each root within lambda*|F - Vx| of its fence, lambda = (2AC/(B^2-2AC))^2 <= 1
  G   gap identity:  |F - r| = r^2 |A/B|
  P   power point:   f(F) = A F^2
  T2  Theorem 2:     |Vx| < |r| < 2|F|  and  |r| = sqrt(|Vx| * 2|F|)
  M   means:         Vx * 2F = C/A ;  |2F / Vx| = 4|eps|
  E   regime:        Delta < 0  <=>  eps > 1/4
  RC  recentering:   C/A < 0, h = sgn(AB) sqrt|C/A|: eps' = s/(2s+1)^2 <= 1/8 (<= 1/9 if |eps| >= 1)
Requires: numpy.  Prints progress per chunk.
"""
import argparse
import sys
import time

import numpy as np


def bar(done, total, t0, width=30):
    frac = done / total
    fill = int(width * frac)
    rate = done / max(time.time() - t0, 1e-9)
    sys.stdout.write(f"\r  [{'#' * fill}{'.' * (width - fill)}] {done:>10,}/{total:,}  {rate:,.0f}/s")
    sys.stdout.flush()


def vet_chunk(A, B, C, acc, rtol=1e-9):
    m = (A != 0) & (B != 0)
    A, B, C = A[m], B[m], C[m]
    D = B * B - 4 * A * C
    # double-root band: |Delta| within float noise of B^2, 4AC (same idea as poly2.js)
    tolD = 1e-12 * np.maximum(B * B, np.abs(4 * A * C))
    D = np.where(np.abs(D) <= tolD, 0.0, D)
    Vx = -B / (2 * A)
    F = -C / B
    k = C / A
    eps = A * C / (B * B)
    scale = np.maximum.reduce([np.ones_like(A), np.abs(Vx), np.abs(F), np.abs(k)])

    def tally(key, ok, resid=None):
        a = acc.setdefault(key, [0, 0, 0.0])
        a[0] += int(np.count_nonzero(ok)); a[1] += int(ok.size)
        if resid is not None and resid.size:
            a[2] = max(a[2], float(np.max(resid)))

    # ---- real regime -------------------------------------------------------
    R = D >= 0
    if R.any():
        a_, b_, s = Vx[R], np.sqrt(D[R]) / (2 * np.abs(A[R])), np.sign(A[R] * B[R])
        sq = np.sqrt(D[R])
        q = -0.5 * (B[R] + np.where(B[R] >= 0, 1.0, -1.0) * sq)
        r1 = np.where(q != 0, q / A[R], 0.0)
        r2 = np.where(q != 0, C[R] / np.where(q != 0, q, 1), 0.0)
        lo, hi = np.minimum(r1, r2), np.maximum(r1, r2)
        sc = scale[R]
        tol = rtol * sc * sc

        res = np.abs(a_ * a_ - b_ * b_ - k[R]); tally("V1 b^2 = Vx^2 - C/A (real)", res <= tol * 10, res / (sc * sc))
        FF = F[R]
        t = rtol * sc * 10
        one = (s * (FF - lo) >= -t) & (s * (FF - hi) >= -t); tally("T1i one-sided", one)
        prim = np.abs(FF - a_) + t >= b_
        refl = 2 * a_ - FF
        chainI = (refl <= lo + t) & (lo <= a_ + t) & (a_ <= hi + t) & (hi <= FF + t)
        chainII = (FF <= lo + t) & (lo <= a_ + t) & (a_ <= hi + t) & (hi <= refl + t)
        chain = np.where(s > 0, chainI, chainII)
        tally("T1 |F-Vx|>=|r-Vx| + chain", prim & chain)
        lam = (2 * A[R] * C[R] / (B[R] ** 2 - 2 * A[R] * C[R])) ** 2
        FLo, FRo = np.minimum(FF, refl), np.maximum(FF, refl)
        rad = np.abs(FF - a_)
        ext = (lam <= 1 + 1e-12) & (lo >= FLo - t) & (lo <= FLo + lam * rad + t) & (hi >= FRo - lam * rad - t) & (hi <= FRo + t)
        tally("T1' lambda squeeze", ext)
        gl = np.abs(np.abs(FF - lo) - lo * lo * np.abs(A[R] / B[R]))
        gh = np.abs(np.abs(FF - hi) - hi * hi * np.abs(A[R] / B[R]))
        g = np.maximum(gl, gh) / (sc * sc)
        tally("G gap identity", g <= 1e-7, g)

        kp = (k[R] > 0) & (b_ > 0)
        if kp.any():
            kk, vx, bb = k[R][kp], a_[kp], b_[kp]
            tx = kk / vx
            ty = np.sqrt(np.maximum(kk - tx * tx, 0))
            s2 = sc[kp] ** 2
            e1 = np.abs((tx - vx) ** 2 + ty ** 2 - bb ** 2) / s2
            e2 = np.abs(tx - 2 * FF[kp]) / sc[kp]
            e3 = np.abs(lo[kp] * hi[kp] - kk) / s2
            tally("VC tangent length = b", e1 <= 1e-7, e1)
            tally("VC foot of T = 2F", e2 <= 1e-8, e2)
            tally("VC roots inverse pair", e3 <= 1e-7, e3)

    # ---- complex regime ----------------------------------------------------
    Cx = D < 0
    if Cx.any():
        beta = np.sqrt(-D[Cx]) / (2 * np.abs(A[Cx]))
        mod = np.abs(Vx[Cx] + 1j * beta)
        inner, outer = np.abs(Vx[Cx]), 2 * np.abs(F[Cx])
        sc = scale[Cx]
        res = np.abs(Vx[Cx] ** 2 + beta ** 2 - k[Cx]) / (sc * sc)
        tally("V1 beta^2 = C/A - Vx^2 (complex)", res <= 1e-8, res)
        tally("T2 |Vx| < |r| < 2|F|", (inner < mod) & (mod < outer))
        gm = np.abs(np.sqrt(inner * outer) - mod) / sc
        tally("T2 |r| = sqrt(|Vx| 2|F|)", gm <= 1e-8, gm)

    # ---- all regimes -------------------------------------------------------
    fF = A * F * F + B * F + C
    pres = np.abs(fF - A * F * F) / (scale * scale * np.maximum(1, np.abs(A)))
    tally("P f(F) = A F^2", pres <= 1e-8, pres)
    mres = np.abs(Vx * 2 * F - k) / (scale * scale)
    tally("M Vx*2F = C/A", mres <= 1e-8, mres)
    nz = Vx != 0
    rres = np.abs(np.abs(2 * F[nz] / Vx[nz]) - 4 * np.abs(eps[nz])) / np.maximum(1, 4 * np.abs(eps[nz]))
    tally("M |2F/Vx| = 4|eps|", rres <= 1e-8, rres)
    # ---- recentering on Gamma (Prop. 5): C/A < 0, h = sgn(AB) sqrt|C/A| ----
    neg = k < 0
    if neg.any():
        An, Bn, Cn = A[neg], B[neg], C[neg]
        h = np.sign(An * Bn) * np.sqrt(np.abs(Cn / An))
        Bp = 2 * An * h + Bn
        Cp = (An * h + Bn) * h + Cn
        epsp = An * Cp / (Bp * Bp)
        sv = np.sqrt(np.abs(An * Cn)) / np.abs(Bn)
        pred = sv / (2 * sv + 1) ** 2
        rr = np.abs(epsp - pred) / np.maximum(1, pred)
        tally("RC eps' = s/(2s+1)^2", rr <= 1e-9, rr)
        tally("RC 0 < eps' <= 1/8", (epsp > 0) & (epsp <= 0.125 + 1e-12))
        big = np.abs(eps[neg]) >= 1
        tally("RC eps' <= 1/9 if |eps| >= 1", epsp[big] <= 1 / 9 + 1e-12)

    clear = D != 0                                     # skip the double-root band itself
    tally("E Delta<0 <=> eps>1/4", (D[clear] < 0) == (eps[clear] > 0.25))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1_000_000)
    ap.add_argument("--seed", type=int, default=20261203)
    ap.add_argument("--chunk", type=int, default=100_000)
    args = ap.parse_args()

    print("deg2_vet — RANDOM TEST COEFFICIENTS (not data), Uniform[-10,10]^3")
    print(f"  n = {args.n:,}  seed = {args.seed}  chunk = {args.chunk:,}")
    rng = np.random.default_rng(args.seed)
    acc = {}
    t0 = time.time()
    done = 0
    while done < args.n:
        m = min(args.chunk, args.n - done)
        A, B, C = rng.uniform(-10, 10, (3, m))
        C[::50] = 0.0                                   # equality case C = 0
        C[1::91] = B[1::91] ** 2 / (4 * A[1::91])       # near-double roots
        vet_chunk(A, B, C, acc)
        done += m
        bar(done, args.n, t0)
    print(f"\n  done in {time.time() - t0:.1f} s\n")

    w = max(len(k) for k in acc)
    allok = True
    for key, (ok, n, worst) in acc.items():
        flag = "PASS" if ok == n else "FAIL"
        allok &= ok == n
        print(f"  {flag}  {key:<{w}}  {ok:>10,}/{n:<10,}  worst resid {worst:.2e}")
    print("\n  RESULT:", "ALL PASS" if allok else "FAILURES — inspect above")
    sys.exit(0 if allok else 1)


if __name__ == "__main__":
    main()
