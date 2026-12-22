"""
deg2_efficiency.py — efficiency curves for the deg(2) bounds (Prop. 4) and the tightening (Prop. 3).

    python vet/deg2_efficiency.py              # writes vet/out/deg2_efficiency.csv + .png
    python vet/deg2_efficiency.py --no-plot

Every number here is computed from closed forms on a parameter grid (q for real roots, theta for complex roots).
!! NO DATA: the grid is a deterministic sweep of root shapes, not measurements or samples. !!

Real roots, r_l = 1, r_s = q in (-1, 1):
    eta1 = spread / bracket width,  outer fence / max|r|,  Fujiwara / max|r|,  level-2 width / level-1 width,
    eta1' after recentering on Gamma (Prop. 5, q < 0)
Complex roots, r = e^{+/- i theta}:
    annulus slack sec(theta),  Fujiwara / |r|
Checks the closed forms against direct computation and prints the crossovers (q = -1/phi^2, theta = 60 deg).
Requires numpy; matplotlib for the plot.
"""
import argparse
import csv
import math
import pathlib
import sys
import time

import numpy as np

OUT = pathlib.Path(__file__).resolve().parent / "out"


def bar(i, n, label):
    w = 30
    f = int(w * i / n)
    sys.stdout.write(f"\r  {label:<10} [{'#' * f}{'.' * (w - f)}] {i}/{n}")
    sys.stdout.flush()
    if i == n:
        sys.stdout.write("\n")


def real_row(q):
    A, B, C = 1.0, -(1.0 + q), q          # roots q, 1
    Vx, F = -B / (2 * A), -C / B
    spread = 1.0 - q
    width = 2 * abs(F - Vx)
    outer = max(abs(F), abs(2 * Vx - F))
    fuji = 2 * max(abs(B / A), math.sqrt(abs(C / (2 * A))))
    # level 2 (closed forms) around the near root
    D2 = B * B - 2 * A * C
    F2, G = -(C / B) * (B * B - A * C) / D2, -C * B / D2
    return {
        "q": q, "eps": A * C / B**2,
        "eta1": spread / width, "eta1_closed": (1 - q * q) / (1 + q * q),
        "outer_over": outer, "outer_closed": (1 + q + q * q) / (1 + q),
        "fuji_over": fuji, "small_rel_err": abs(F - q) / abs(q) if q else 0.0,
        "lvl2_over_lvl1": abs(G - F2) / abs(Vx - F) if abs(Vx - F) > 0 else float("nan"),
        "eta1_recentered": recentered_eta(A, B, C) if q < 0 else float("nan"),
    }


def recentered_eta(A, B, C):
    """Prop. 5: shift to h = sgn(AB) sqrt|C/A|, return bracket efficiency of the shifted quadratic."""
    h = math.copysign(1.0, A * B) * math.sqrt(abs(C / A))
    Bp, Cp = 2 * A * h + B, (A * h + B) * h + C
    D = Bp * Bp - 4 * A * Cp
    r1, r2 = (-Bp - math.sqrt(D)) / (2 * A), (-Bp + math.sqrt(D)) / (2 * A)
    Vp, Fp = -Bp / (2 * A), -Cp / Bp
    return abs(r2 - r1) / (2 * abs(Fp - Vp))


def cplx_row(theta_deg):
    t = math.radians(theta_deg)
    A, B, C = 1.0, -2 * math.cos(t), 1.0  # roots e^{+/- i t}
    Vx, F = -B / (2 * A), -C / B
    fuji = 2 * max(abs(B / A), math.sqrt(abs(C / (2 * A))))
    return {"theta": theta_deg, "eps": A * C / B**2, "slack": 2 * abs(F) / 1.0,
            "sec": 1 / math.cos(t), "inner_slack": 1.0 / abs(Vx), "fuji_over": fuji}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=2001)
    ap.add_argument("--no-plot", action="store_true")
    args = ap.parse_args()
    OUT.mkdir(exist_ok=True)
    t0 = time.time()
    print("deg2_efficiency — closed-form sweep over root shape (no data)")

    qs = np.linspace(-0.995, 0.995, args.n)
    real = []
    for i, q in enumerate(qs, 1):
        if abs(q) < 1e-12:
            continue
        real.append(real_row(float(q)))
        if i % max(1, args.n // 30) == 0 or i == args.n:
            bar(i, args.n, "real")
    ths = np.linspace(0.5, 85.0, args.n)
    cplx = []
    for i, th in enumerate(ths, 1):
        cplx.append(cplx_row(float(th)))
        if i % max(1, args.n // 30) == 0 or i == args.n:
            bar(i, args.n, "complex")

    # ---- checks
    e1 = max(abs(r["eta1"] - r["eta1_closed"]) for r in real)
    e2 = max(abs(r["outer_over"] - r["outer_closed"]) for r in real)
    e3 = max(abs(r["slack"] - r["sec"]) + abs(r["inner_slack"] - r["sec"]) for r in cplx)
    cross_q = [r["q"] for r in real if r["q"] < 0 and r["outer_over"] <= r["fuji_over"]]
    cross_t = [r["theta"] for r in cplx if r["slack"] <= r["fuji_over"]]
    ss = [r for r in real if r["q"] >= 0]
    print(f"  eta1 closed form          max err {e1:.2e}")
    print(f"  outer/max|r| closed form  max err {e2:.2e}")
    print(f"  sec(theta) both sides     max err {e3:.2e}")
    print(f"  ours <= Fujiwara for q in [{min(cross_q):.4f}, 0)  (predicted -(3-sqrt5)/2 = {-(3 - 5**0.5) / 2:.4f})")
    print(f"  ours <= Fujiwara for theta <= {max(cross_t):.2f} deg  (predicted 60)")
    rc = [r["eta1_recentered"] for r in real if r["q"] < 0]
    print(f"  recentered eta1' min {min(rc):.6f}  (predicted 2 sqrt2/3 = {2 * 2**0.5 / 3:.6f})")
    print(f"  same-sign real: ours over in [{min(r['outer_over'] for r in ss):.3f}, {max(r['outer_over'] for r in ss):.3f}]"
          f", Fujiwara over in [{min(r['fuji_over'] for r in ss):.3f}, {max(r['fuji_over'] for r in ss):.3f}]")

    with open(OUT / "deg2_efficiency_real.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(real[0].keys())); w.writeheader(); w.writerows(real)
    with open(OUT / "deg2_efficiency_complex.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(cplx[0].keys())); w.writeheader(); w.writerows(cplx)
    print(f"  wrote {OUT / 'deg2_efficiency_real.csv'}")
    print(f"  wrote {OUT / 'deg2_efficiency_complex.csv'}")

    if not args.no_plot:
        try:
            import matplotlib
            matplotlib.use("Agg")
            import matplotlib.pyplot as plt
        except ImportError:
            print("  matplotlib not installed — plot skipped"); return 0
        fig, ax = plt.subplots(1, 2, figsize=(11, 4.2))
        q = [r["q"] for r in real]
        ax[0].plot(q, [r["eta1"] for r in real], label="eta1 (bracket efficiency)")
        ax[0].plot(q, [r["outer_over"] for r in real], label="outer fence / max|r|")
        ax[0].plot(q, [r["fuji_over"] for r in real], "--", label="Fujiwara / max|r|")
        ax[0].plot(q, [r["lvl2_over_lvl1"] for r in real], ":", label="level-2 / level-1 width")
        ax[0].plot(q, [r["eta1_recentered"] for r in real], "-.", label="eta1' recentered on Gamma (q<0)")
        ax[0].axvline(-(3 - 5**0.5) / 2, color="gray", lw=0.8); ax[0].set_ylim(0, 4.5)
        ax[0].set_xlabel("q = r_small / r_large"); ax[0].set_title("real roots"); ax[0].legend(fontsize=8)
        th = [r["theta"] for r in cplx]
        ax[1].plot(th, [r["sec"] for r in cplx], label="annulus slack sec(theta)")
        ax[1].plot(th, [r["fuji_over"] for r in cplx], "--", label="Fujiwara / |r|")
        ax[1].axvline(60, color="gray", lw=0.8); ax[1].set_ylim(0, 4.5)
        ax[1].set_xlabel("theta = |arg r| (deg)"); ax[1].set_title("complex roots"); ax[1].legend(fontsize=8)
        fig.tight_layout(); fig.savefig(OUT / "deg2_efficiency.png", dpi=150)
        print(f"  wrote {OUT / 'deg2_efficiency.png'}")
    print(f"done in {time.time() - t0:.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
