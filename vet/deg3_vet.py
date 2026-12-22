"""
deg3_vet.py — Stage-B numerical vet for the DEG(3) paper (paper/deg3/deg3_paper.tex).

    python vet/deg3_vet.py                 # 1,000,000 random cubics
    python vet/deg3_vet.py --n 5000000 --seed 7

!! INPUTS ARE RANDOM TEST COEFFICIENTS (A,B,C,D ~ Uniform[-10,10]), GENERATED HERE. !!
!! They exercise the identities; they are not data and carry no physical meaning.    !!

Roots are computed independently of the paper's formulas (eigenvalues of the companion
matrix of X^3 + pX + q), then the paper's statements are checked against them:
  V    Vieta decomposition:  3a^2 + b^2 = -p,  2a(a^2 - b^2) = q   (b^2 < 0 for the complex class)
  D    discriminant:         -4p^3 - 27q^2 = 4 b^2 (9a^2 - b^2)^2
  S    Theorem 1 (solution): trig / hyperbolic formulas reproduce the eigenvalue roots
  T2   Theorem 2 (twin):     Z_k (X + 2k) <= 0,  |X + 2k|(X - k)^2 = |Z_k|,  k((X-k)^3 + Z_k) <= 0
  T3   Theorem 3 (depr.):    pX(X - F0) <= 0,  |X - F0| |p| = |X|^3
  T4   Theorem 4 (brackets): every real root inside its bracket
  P6   Proposition 6:        one squeeze step stays a bracket
  T5   Theorem 5 (complex):  |z|^2 = r^2 + p,  |r| <= cbrt(4|q|),  |z| >= cbrt(|q|/2)
Requires: numpy.  Prints a progress bar per chunk.
"""
import argparse
import sys
import time

import numpy as np

SQ3 = np.sqrt(3.0)


def bar(done, total, t0, width=30):
    frac = done / total
    fill = int(width * frac)
    rate = done / max(time.time() - t0, 1e-9)
    sys.stdout.write(f"\r  [{'#' * fill}{'.' * (width - fill)}] {done:>10,}/{total:,}  {rate:,.0f}/s")
    sys.stdout.flush()


class Acc:
    def __init__(self):
        self.d = {}

    def add(self, key, ok, resid=None):
        ok = np.asarray(ok)
        p, n, w = self.d.get(key, (0, 0, 0.0))
        p += int(ok.sum()); n += int(ok.size)
        if resid is not None and np.size(resid):
            w = max(w, float(np.nanmax(np.abs(resid))))
        self.d[key] = (p, n, w)


def eig_roots(p, q):
    """Roots of X^3 + pX + q via companion-matrix eigenvalues, shape (N,3) complex."""
    N = p.size
    M = np.zeros((N, 3, 3))
    M[:, 1, 0] = 1.0; M[:, 2, 1] = 1.0
    M[:, 0, 2] = -q; M[:, 1, 2] = -p
    return np.linalg.eigvals(M)


def brackets(p, q):
    """Theorem 4 brackets, (N,3,2) with NaN rows unused; uses q >= 0 then mirrors."""
    flip = q < 0
    Q = np.abs(q)
    s = np.sqrt(np.abs(p) / 3.0)
    s3 = s ** 3
    out = np.full(p.shape + (3, 2), np.nan)
    three = (p < 0) & (Q <= 2 * s3)
    one_neg = (p < 0) & (Q > 2 * s3)
    pos = p > 0
    with np.errstate(divide="ignore", invalid="ignore"):
        F0 = Q / (3 * s * s)
        out[three, 0] = np.stack([-2 * s, -SQ3 * s], -1)[three]
        out[three, 1] = np.stack([F0, F0 + s / 3], -1)[three]
        out[three, 2] = np.stack([s, np.minimum(SQ3 * s, s + np.cbrt(2 * s3 - Q))], -1)[three]
        lo = np.maximum(-s - np.cbrt(Q + 2 * s3), -np.cbrt(4 * Q))
        hi = np.minimum(-2 * s, s - np.cbrt(Q - 2 * s3))
        out[one_neg, 0] = np.stack([lo, hi], -1)[one_neg]
        lo = -np.minimum(np.cbrt(Q), Q / np.abs(p))
        hi = -Q / (Q ** (2 / 3) + np.abs(p))
        out[pos, 0] = np.stack([lo, hi], -1)[pos]
    # mirror q < 0: X -> -X reverses the order
    m = flip & three
    out[m] = -out[m][:, ::-1, ::-1]
    m = flip & (one_neg | pos)
    out[m, 0] = -out[m, 0][:, ::-1]
    return out, three


def vet_chunk(A, B, C, D, acc, rtol=1e-7):
    p = (3 * A * C - B * B) / (3 * A * A)
    q = (2 * B ** 3 - 9 * A * B * C + 27 * A * A * D) / (27 * A ** 3)
    sc = np.maximum.reduce([np.abs(p), np.abs(q) ** (2 / 3), np.ones_like(p)])
    R = eig_roots(p, q)
    disc = -4 * p ** 3 - 27 * q ** 2
    three = disc > 1e-9 * sc ** 3
    one = disc < -1e-9 * sc ** 3
    # ---- real root r3 and (a, b^2) ----
    Rs = np.sort_complex(R)
    reals = np.sort(np.real(R), axis=1)
    # three real: canonical labeling r3 = smallest, (r1, r2) = (hi, mid)
    a3 = -reals[:, 0] / 2
    b3 = (reals[:, 2] - reals[:, 1]) / 2
    # one real: the root with smallest |imag|
    idx = np.argmin(np.abs(np.imag(R)), axis=1)
    rr = np.real(R[np.arange(R.shape[0]), idx])
    a1 = -rr / 2
    beta = np.max(np.abs(np.imag(R)), axis=1)
    a = np.where(three, a3, a1)
    b2 = np.where(three, b3 ** 2, -beta ** 2)
    ok = three | one
    r1 = 3 * a ** 2 + b2 + p
    r2 = 2 * a * (a ** 2 - b2) - q
    acc.add("V   3a^2+b^2=-p", (np.abs(r1) <= rtol * 10 * sc)[ok], (r1 / sc)[ok])
    acc.add("V   2a(a^2-b^2)=q", (np.abs(r2) <= rtol * 10 * sc ** 1.5)[ok], (r2 / sc ** 1.5)[ok])
    rd = disc - 4 * b2 * (9 * a ** 2 - b2) ** 2
    acc.add("D   Delta factorization", (np.abs(rd) <= 1e-5 * sc ** 3)[ok], (rd / sc ** 3)[ok])
    # ---- Theorem 1: formulas vs eigenvalues ----
    s = np.sqrt(np.abs(p) / 3)
    with np.errstate(invalid="ignore", divide="ignore"):
        phi = np.arccos(np.clip(q / (2 * s ** 3), -1, 1)) / 3
        t_ew = np.arccosh(np.maximum(np.abs(q) / (2 * s ** 3), 1)) / 3
        t_ns = np.arcsinh(q / (2 * s ** 3)) / 3
    m = three & (p < 0)
    pred = -2 * s * np.cos(phi)
    acc.add("S   Thm1 ellipse (r3 = -2s cos phi)", (np.abs(pred - reals[:, 0]) <= 1e-6 * np.sqrt(sc))[m], (pred - reals[:, 0])[m])
    m = one & (p < 0)
    pred = -2 * np.sign(q) * s * np.cosh(t_ew)
    acc.add("S   Thm1 E-W hyperbola", (np.abs(pred - rr) <= 1e-6 * np.sqrt(sc))[m], (pred - rr)[m])
    m = one & (p > 0)
    pred = -2 * s * np.sinh(t_ns)
    acc.add("S   Thm1 N-S hyperbola", (np.abs(pred - rr) <= 1e-6 * np.sqrt(sc))[m], (pred - rr)[m])
    # ---- Theorems 2, 3 on every real root ----
    realmask = np.where(three[:, None], True, np.abs(np.imag(R)) <= np.abs(np.imag(R)).min(axis=1, keepdims=True))
    X = np.real(R)
    tl = 1e-6 * sc[:, None] ** 1.5
    for k_sign in (1, -1):
        k = (k_sign * s)[:, None]
        Z = q[:, None] - 2 * k ** 3
        m = (p < 0)[:, None] & realmask
        acc.add(f"T2  Z(X+2k)<=0 (k={'+' if k_sign > 0 else '-'}s)", (Z * (X + 2 * k) <= tl * sc[:, None])[m])
        gap = np.abs(X + 2 * k) * (X - k) ** 2 - np.abs(Z)
        acc.add(f"T2  gap identity (k={'+' if k_sign > 0 else '-'}s)", (np.abs(gap) <= tl)[m], (gap / sc[:, None] ** 1.5)[m])
        acc.add(f"T2  cube-root fence (k={'+' if k_sign > 0 else '-'}s)", (k * ((X - k) ** 3 + Z) <= tl * np.sqrt(sc[:, None]))[m])
    with np.errstate(divide="ignore", invalid="ignore"):
        F0 = (-q / p)[:, None]
    m = (p != 0)[:, None] & realmask
    acc.add("T3  pX(X-F0)<=0", (p[:, None] * X * (X - F0) <= tl * np.sqrt(sc[:, None]))[m])
    g = np.abs(X - F0) * np.abs(p)[:, None] - np.abs(X) ** 3
    acc.add("T3  gap |X-F0||p|=|X|^3", (np.abs(g) <= tl)[m], (g / sc[:, None] ** 1.5)[m])
    # ---- Theorem 4 brackets ----
    br, three_b = brackets(p, q)
    tb = 1e-7 * np.maximum(1, np.sqrt(sc))
    m3 = three & three_b
    for i, nm in enumerate(("lo", "mid", "hi")):
        inside = (reals[:, i] >= br[:, i, 0] - tb) & (reals[:, i] <= br[:, i, 1] + tb)
        acc.add(f"T4  bracket three-real {nm}", inside[m3])
    m1 = one & (p != 0)
    inside = (rr >= br[:, 0, 0] - tb) & (rr <= br[:, 0, 1] + tb)
    acc.add("T4  bracket one-real", inside[m1])
    # ---- Proposition 6: one squeeze step (q >= 0 orientation) ----
    Q = np.abs(q); fl = q < 0
    with np.errstate(divide="ignore", invalid="ignore"):
        Kp, Km, F0q = 2 * s ** 3 - Q, Q + 2 * s ** 3, Q / (3 * s * s)
        lo_b = np.where(fl[:, None, None], -br[:, ::-1, ::-1], br)  # back to the q >= 0 frame
        rq = np.where(fl[:, None], -reals[:, ::-1], reals)
        mL = lambda x: -2 * s + Kp / (x - s) ** 2
        mM = lambda x: F0q + x ** 3 / (3 * s * s)
        mH = lambda x: 2 * s - Km / (x + s) ** 2
        for i, mp in enumerate((mL, mM, mH)):
            L2 = np.maximum(lo_b[:, i, 0], mp(lo_b[:, i, 0])); U2 = np.minimum(lo_b[:, i, 1], mp(lo_b[:, i, 1]))
            inside = (rq[:, i] >= L2 - tb) & (rq[:, i] <= U2 + tb)
            acc.add(f"P6  squeeze level 2, root {i}", inside[m3])
    # ---- Theorem 5 ----
    m = one & (q != 0)
    mod2 = a1 ** 2 + beta ** 2
    e = mod2 - (rr ** 2 + p)
    acc.add("T5  |z|^2 = r^2 + p", (np.abs(e) <= 1e-6 * sc)[m], (e / sc)[m])
    acc.add("T5  |r| <= cbrt(4|q|)", (np.abs(rr) <= np.cbrt(4 * np.abs(q)) * (1 + 1e-9) + 1e-12)[m])
    acc.add("T5  |z| >= cbrt(|q|/2)", (np.sqrt(mod2) >= np.cbrt(np.abs(q) / 2) * (1 - 1e-9) - 1e-12)[m])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1_000_000)
    ap.add_argument("--seed", type=int, default=20261205)
    ap.add_argument("--chunk", type=int, default=200_000)
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    acc = Acc()
    print("deg3_vet — RANDOM TEST COEFFICIENTS (not data), Uniform[-10,10]")
    t0 = time.time(); done = 0
    while done < a.n:
        m = min(a.chunk, a.n - done)
        A, B, C, D = (rng.uniform(-10, 10, m) for _ in range(4))
        A = np.where(np.abs(A) < 1e-3, 1.0, A)
        vet_chunk(A, B, C, D, acc)
        done += m
        bar(done, a.n, t0)
    print(f"\n  done in {time.time() - t0:.1f} s\n")
    bad = 0
    for k, (p, n, w) in acc.d.items():
        flag = "PASS" if p == n else "FAIL"
        bad += p != n
        print(f"  {flag}  {k:<40} {p:>10,}/{n:<10,}  worst resid {w:.2e}")
    print("\nALL PASS" if not bad else f"\n{bad} check(s) with failures — inspect worst residuals (near-double roots are expected to be ill-conditioned)")
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())
