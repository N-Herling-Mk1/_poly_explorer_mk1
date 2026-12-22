"""
build_figs.py — compile the deg(3) paper figures and export SVGs for the site.

    python paper/deg3/figs/build_figs.py          (from the repo root, or anywhere)

For each fig_*.tex in this folder:
  1. latexmk -pdf  ->  figN_*.pdf  (used by deg3_paper.tex via \\includegraphics)
  2. pdftocairo -svg -> <repo>/img/deg3/figN_*.svg  (used by deg3.html / paper.html)
Needs: a TeX distribution with latexmk + pgfplots (TeX Live or MiKTeX), and poppler's pdftocairo for step 2.
Step 2 is skipped with a warning if pdftocairo is not on PATH.
"""
import pathlib
import shutil
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[2]
SVG_DIR = REPO / "img" / "deg3"


def step(i, n, msg):
    bar = "#" * i + "." * (n - i)
    print(f"[{bar}] {i}/{n}  {msg}", flush=True)


def main():
    figs = sorted(HERE.glob("fig_*.tex"))
    if not figs:
        print("no fig*.tex found"); return 1
    have_cairo = shutil.which("pdftocairo") is not None
    if not have_cairo:
        print("WARNING: pdftocairo not found -> SVG export skipped (install poppler)")
    SVG_DIR.mkdir(parents=True, exist_ok=True)
    n = len(figs) * (2 if have_cairo else 1)
    k = 0
    failed = []
    t0 = time.time()
    for tex in figs:
        k += 1
        step(k, n, f"latexmk  {tex.name}")
        r = subprocess.run(["latexmk", "-pdf", "-interaction=nonstopmode", "-halt-on-error", tex.name],
                           cwd=HERE, capture_output=True, text=True)
        if r.returncode != 0:
            failed.append(tex.name)
            print(f"   FAIL — see {tex.with_suffix('.log').name}")
            continue
        subprocess.run(["latexmk", "-c", tex.name], cwd=HERE, capture_output=True)
        if have_cairo:
            k += 1
            svg = SVG_DIR / (tex.stem + ".svg")
            step(k, n, f"svg      {svg.relative_to(REPO)}")
            subprocess.run(["pdftocairo", "-svg", str(tex.with_suffix(".pdf")), str(svg)], check=False)
    print(f"done in {time.time() - t0:.1f} s" + (f" — FAILED: {', '.join(failed)}" if failed else " — all OK"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
