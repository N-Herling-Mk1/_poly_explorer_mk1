# _poly_explorer_mk1

A public front end for root geometry in degree 2 and 3. It holds interactive notes, a four-pane console, and two working papers:

- **deg(2):** *Vieta Conditions and a Real (a,b) Parameterization: Bounding Real and Complex Quadratic Roots* (target: *Elemente der Mathematik*).
- **deg(3):** *Vieta Conditions and a Real (a,b) Parameterization of the Cubic: The Lifted Root Circle, a Forced Substitution, and Root Bounds* (working draft; target: *The Mathematical Gazette*). Roots $a\pm b,\ -2a$; the root circle $(x-a)^2+(y-k)^2=b^2$ drawn over the graph, with free lift $k$ (only $D=b^2-k^2$ matters); the self-similar equation $8a^3+2pa-q=0$ and the substitution it forces.

Static HTML/CSS/JS with no build step. Math is rendered by KaTeX from the jsDelivr CDN.

## Layout

```
index.html               hub
deg2.html                DEG(2): (a,b) derivation, Vieta circle constructions, Theorem 1 (real proof), Theorem 2 (Argand proof), ε unification, console
paper.html               DEG(2) paper outline + status; DEG(3) draft section (#deg3)
css/style.css            TRON light theme
js/poly2.js              deg(2) math core: pure functions, runs in the browser and in node
js/poly3.js              deg(3) math core: depressed form, (a,b) solution, twin/depressed fences, brackets, squeeze
js/plot.js               canvas plotting (pan / zoom / fit)
js/deg2_console.js       the four-pane console
js/boot.js               boot progress bar + status strip
paper/deg2/              deg2_paper.tex + compiled deg2_paper.pdf
paper/deg2/figs/         pgfplots figure sources (fig_*.tex), PDFs, build_figs.py
img/deg2/                SVG exports of the paper figures (used by the site)
paper/deg3/              deg3_paper.tex + deg3_paper.pdf (working draft, same two-part plan)
paper/deg3/figs/         deg(3) figure sources, PDFs, build_figs.py
img/deg3/                SVG exports of the deg(3) figures
vet/deg2_vet.py          Stage-B numerical vet (numpy), progress output
vet/deg3_vet.py          deg(3) vet: companion-matrix roots vs. every Part I/II statement
tests/test_poly2.js      node test of js/poly2.js
tests/test_poly3.js      node test of js/poly3.js
```

## Run locally

```powershell
python -m http.server 8000      # from the repo root, then open http://localhost:8000
```

## Verify

```powershell
node tests/test_poly2.js                  # 200k random cases + hand cases against the JS core
python vet/deg2_vet.py --n 5000000        # same identities in numpy, independent of the JS
node tests/test_poly3.js                  # deg(3) core: 200k random cubics + hand cases + efficiency sweep
python vet/deg3_vet.py --n 5000000        # deg(3) statements vs. companion-matrix eigenvalue roots
```

Both tests use **random test coefficients**, generated in the scripts. These are test inputs, not data.

## Console

- One state $(A,B,C)$ drives four panes: real line / fence, Argand annulus, Vieta-circle root construction, and normalized $t$-plane.
- The URL hash stores the state, so a link like `deg2.html#A=1&B=1&C=1` reproduces a view exactly. Use these links for paper figures.
- Drag to pan and use the wheel to zoom. **FIT** returns a pane to auto-fit.

## Publish (GitHub Pages, free tier)

Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`. The `.nojekyll` file makes Pages serve the files as-is.

## Papers

```powershell
cd paper/deg2; latexmk -pdf deg2_paper.tex      # amsart, standard packages
cd paper/deg3; latexmk -pdf deg3_paper.tex
```

`[TODO]`, `[VET]` and `[DISCUSS]` markers in the sources show what is still open.

After editing any figure, run `python paper/deg2/figs/build_figs.py` (or `paper/deg3/figs/build_figs.py`). It rebuilds each figure PDF and its SVG in `img/deg2/` or `img/deg3/`, printing progress as it goes. Then rebuild the paper. Needs a TeX distribution with `latexmk` and `pdftocairo` (Poppler) on the path.

## Status

| | deg(2) | deg(3) |
|---|---|---|
| Paper | 19 pp, Parts I–II drafted; literature checks open | 14 pp; Part I (root circle, gauge pencil, $H$, forced substitution, worked examples) drafted; Part II bounds to be trimmed against prior art |
| Site | notes page + four-pane console | paper outline + figure gallery (`paper.html#deg3`) |
| Tests | `test_poly2.js`, `deg2_vet.py` | `test_poly3.js`, `deg3_vet.py` |
