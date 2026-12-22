/* ==========================================================================
   plot.js — small Canvas2D plotting surface (TRON light)
   world <-> screen transform, grid with nice ticks, pan (drag), zoom (wheel),
   auto-fit vs manual view, DPR-aware resize.
   ========================================================================== */
(function (root) {
  "use strict";

  const COL = {
    ink: "#0b1e2d", ink2: "#3b5262", mute: "#7b909e", grid: "#e3edf3", axis: "#9fb4c2",
    cyan: "#00a3c4", amber: "#e08e00", red: "#e8230a", ok: "#0a9b5c",
    cyanSoft: "rgba(0,163,196,0.12)", amberSoft: "rgba(224,142,0,0.14)", redSoft: "rgba(232,35,10,0.09)",
  };
  const FONT = '12px "Share Tech Mono", Consolas, monospace';

  function niceStep(range, target) {
    const raw = range / target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  const tickFmt = (v, step) => {
    if (Math.abs(v) < step * 1e-6) return "0";
    const d = Math.max(0, -Math.floor(Math.log10(step)));
    return v.toFixed(d).replace("-", "−");
  };

  class Plot {
    constructor(canvas, opts = {}) {
      this.cv = canvas;
      this.ctx = canvas.getContext("2d");
      this.equal = !!opts.equal;
      this.xlabel = opts.xlabel || "x";
      this.ylabel = opts.ylabel || "y";
      this.view = { x0: -5, x1: 5, y0: -5, y1: 5 };
      this.manual = false;
      this.onView = null; // callback after user pan/zoom
      this.onDraw = null;
      this._bindInput();
      this._resize();
      if (typeof ResizeObserver !== "undefined") {
        new ResizeObserver(() => { this._resize(); this.onDraw && this.onDraw(); }).observe(canvas);
      }
    }

    _resize() {
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(10, this.cv.clientWidth), h = Math.max(10, this.cv.clientHeight);
      this.W = w; this.H = h;
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.equal) this._equalize();
    }

    _equalize() {
      // keep the view centre, expand the short axis so 1 unit x == 1 unit y
      const v = this.view, cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2;
      const sx = this.W / (v.x1 - v.x0), sy = this.H / (v.y1 - v.y0);
      const s = Math.min(sx, sy);
      const hw = this.W / s / 2, hh = this.H / s / 2;
      this.view = { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh };
    }

    /** Fit a world box (only when not in manual mode, unless force). */
    fit(b, force = false) {
      if (this.manual && !force) return;
      let { x0, x1, y0, y1 } = b;
      if (!(x1 > x0)) { x0 -= 1; x1 += 1; }
      if (!(y1 > y0)) { y0 -= 1; y1 += 1; }
      const px = (x1 - x0) * 0.08, py = (y1 - y0) * 0.1;
      this.view = { x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py };
      if (this.equal) this._equalize();
    }

    X(x) { const v = this.view; return ((x - v.x0) / (v.x1 - v.x0)) * this.W; }
    Y(y) { const v = this.view; return this.H - ((y - v.y0) / (v.y1 - v.y0)) * this.H; }
    ix(px) { const v = this.view; return v.x0 + (px / this.W) * (v.x1 - v.x0); }
    iy(py) { const v = this.view; return v.y0 + ((this.H - py) / this.H) * (v.y1 - v.y0); }
    scaleX() { return this.W / (this.view.x1 - this.view.x0); }

    _bindInput() {
      let drag = null;
      this.cv.addEventListener("pointerdown", (e) => {
        drag = { x: e.clientX, y: e.clientY, v: { ...this.view } };
        this.cv.setPointerCapture(e.pointerId);
      });
      this.cv.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        const v = drag.v, ux = (v.x1 - v.x0) / this.W, uy = (v.y1 - v.y0) / this.H;
        this.view = { x0: v.x0 - dx * ux, x1: v.x1 - dx * ux, y0: v.y0 + dy * uy, y1: v.y1 + dy * uy };
        this.manual = true; this.onView && this.onView(); this.onDraw && this.onDraw();
      });
      const end = () => { drag = null; };
      this.cv.addEventListener("pointerup", end);
      this.cv.addEventListener("pointercancel", end);
      this.cv.addEventListener("wheel", (e) => {
        e.preventDefault();
        const r = this.cv.getBoundingClientRect();
        const mx = this.ix(e.clientX - r.left), my = this.iy(e.clientY - r.top);
        const z = Math.exp(e.deltaY * 0.0015);
        const v = this.view;
        this.view = { x0: mx + (v.x0 - mx) * z, x1: mx + (v.x1 - mx) * z, y0: my + (v.y0 - my) * z, y1: my + (v.y1 - my) * z };
        this.manual = true; this.onView && this.onView(); this.onDraw && this.onDraw();
      }, { passive: false });
    }

    /* ---- primitives ------------------------------------------------------- */
    clear() { const c = this.ctx; c.clearRect(0, 0, this.W, this.H); c.fillStyle = "#fff"; c.fillRect(0, 0, this.W, this.H); }

    grid() {
      const c = this.ctx, v = this.view;
      const sx = niceStep(v.x1 - v.x0, Math.max(4, this.W / 90));
      const sy = niceStep(v.y1 - v.y0, Math.max(3, this.H / 70));
      c.lineWidth = 1; c.strokeStyle = COL.grid; c.beginPath();
      for (let x = Math.ceil(v.x0 / sx) * sx; x <= v.x1; x += sx) { const p = Math.round(this.X(x)) + .5; c.moveTo(p, 0); c.lineTo(p, this.H); }
      for (let y = Math.ceil(v.y0 / sy) * sy; y <= v.y1; y += sy) { const p = Math.round(this.Y(y)) + .5; c.moveTo(0, p); c.lineTo(this.W, p); }
      c.stroke();
      // axes
      c.strokeStyle = COL.axis; c.lineWidth = 1.2; c.beginPath();
      const ax = this.Y(0), ay = this.X(0);
      if (ax >= 0 && ax <= this.H) { c.moveTo(0, ax); c.lineTo(this.W, ax); }
      if (ay >= 0 && ay <= this.W) { c.moveTo(ay, 0); c.lineTo(ay, this.H); }
      c.stroke();
      // tick labels (clamped to the frame edge when the axis is off-screen)
      c.font = FONT; c.fillStyle = COL.mute;
      const ty = Math.min(this.H - 4, Math.max(13, ax + 13));
      c.textAlign = "center";
      for (let x = Math.ceil(v.x0 / sx) * sx; x <= v.x1; x += sx) {
        if (Math.abs(x) < sx * 1e-6) continue;
        c.fillText(tickFmt(x, sx), this.X(x), ty);
      }
      const tx = Math.min(this.W - 4, Math.max(4, ay + 4));
      c.textAlign = ay > this.W - 40 ? "right" : "left";
      for (let y = Math.ceil(v.y0 / sy) * sy; y <= v.y1; y += sy) {
        if (Math.abs(y) < sy * 1e-6) continue;
        c.fillText(tickFmt(y, sy), tx, this.Y(y) + 4);
      }
      // axis names
      c.fillStyle = COL.ink2; c.textAlign = "right"; c.fillText(this.xlabel, this.W - 6, Math.min(this.H - 18, Math.max(26, ax - 6)));
      c.textAlign = "left"; c.fillText(this.ylabel, Math.min(this.W - 30, Math.max(6, ay + 6)), 14);
    }

    style(col, w = 1.6, dash = null) {
      const c = this.ctx; c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []);
    }

    seg(x0, y0, x1, y1, col, w, dash) {
      this.style(col, w, dash); const c = this.ctx;
      c.beginPath(); c.moveTo(this.X(x0), this.Y(y0)); c.lineTo(this.X(x1), this.Y(y1)); c.stroke(); c.setLineDash([]);
    }
    vline(x, col, w, dash) { const v = this.view; this.seg(x, v.y0, x, v.y1, col, w, dash); }
    hline(y, col, w, dash) { const v = this.view; this.seg(v.x0, y, v.x1, y, col, w, dash); }

    /** Parametric curve t in [t0,t1]; breaks the path at non-finite points. */
    curve(fn, t0, t1, n, col, w, dash) {
      this.style(col, w, dash); const c = this.ctx; c.beginPath();
      let pen = false;
      for (let i = 0; i <= n; i++) {
        const t = t0 + (t1 - t0) * (i / n);
        const [x, y] = fn(t);
        if (!Number.isFinite(x) || !Number.isFinite(y)) { pen = false; continue; }
        const px = this.X(x), py = this.Y(y);
        if (Math.abs(py) > 1e5 || Math.abs(px) > 1e5) { pen = false; continue; }
        pen ? c.lineTo(px, py) : c.moveTo(px, py); pen = true;
      }
      c.stroke(); c.setLineDash([]);
    }

    /** y = g(x) across the visible window. */
    graph(g, col, w) { const v = this.view; this.curve((x) => [x, g(x)], v.x0, v.x1, Math.ceil(this.W), col, w); }

    circle(cx, cy, r, col, w, dash, fill) {
      if (!(r > 0)) return;
      const c = this.ctx, s = this.scaleX();
      c.beginPath(); c.arc(this.X(cx), this.Y(cy), r * s, 0, Math.PI * 2);
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (col) { this.style(col, w, dash); c.stroke(); c.setLineDash([]); }
    }

    /** Annulus fill between radii r0<r1 about (cx,cy). */
    ring(cx, cy, r0, r1, fill) {
      if (!(r1 > r0)) return;
      const c = this.ctx, s = this.scaleX(), X = this.X(cx), Y = this.Y(cy);
      c.beginPath(); c.arc(X, Y, r1 * s, 0, Math.PI * 2); c.arc(X, Y, Math.max(0, r0) * s, 0, Math.PI * 2, true);
      c.fillStyle = fill; c.fill("evenodd");
    }

    band(x0, x1, fill) {
      const c = this.ctx; c.fillStyle = fill;
      const a = this.X(Math.min(x0, x1)), b = this.X(Math.max(x0, x1));
      c.fillRect(a, 0, b - a, this.H);
    }

    dot(x, y, col, r = 5, hollow = false) {
      const c = this.ctx; c.beginPath(); c.arc(this.X(x), this.Y(y), r, 0, Math.PI * 2);
      if (hollow) { c.fillStyle = "#fff"; c.fill(); c.lineWidth = 2; c.strokeStyle = col; c.setLineDash([]); c.stroke(); }
      else { c.fillStyle = col; c.fill(); c.lineWidth = 1.5; c.strokeStyle = "#fff"; c.stroke(); }
    }

    diamond(x, y, col, r = 5) {
      const c = this.ctx, X = this.X(x), Y = this.Y(y);
      c.beginPath(); c.moveTo(X, Y - r); c.lineTo(X + r, Y); c.lineTo(X, Y + r); c.lineTo(X - r, Y); c.closePath();
      c.fillStyle = col; c.fill();
    }

    label(x, y, txt, col, dx = 6, dy = -7, align = "left") {
      const c = this.ctx; c.font = FONT; c.textAlign = align;
      let X = this.X(x) + dx, Y = this.Y(y) + dy;
      X = Math.max(4, Math.min(this.W - 4, X)); Y = Math.max(12, Math.min(this.H - 4, Y));
      c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,.9)"; c.strokeText(txt, X, Y);
      c.fillStyle = col; c.fillText(txt, X, Y);
    }

    /** Fixed-position text in screen coords (corner notes). */
    note(lines, col = COL.ink2, corner = "tl") {
      const c = this.ctx; c.font = FONT;
      const right = corner.includes("r"), bottom = corner.includes("b");
      c.textAlign = right ? "right" : "left";
      const wmax = Math.max(...lines.map((t) => c.measureText(t).width)) + 12;
      const top = bottom ? this.H - 8 - lines.length * 15 - 2 : 3;
      c.fillStyle = "rgba(255,255,255,.88)";
      c.fillRect(right ? this.W - wmax - 2 : 2, top, wmax, lines.length * 15 + 6);
      lines.forEach((t, i) => {
        const X = right ? this.W - 8 : 8;
        const Y = bottom ? this.H - 8 - (lines.length - 1 - i) * 15 : 16 + i * 15;
        c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,.92)"; c.strokeText(t, X, Y);
        c.fillStyle = col; c.fillText(t, X, Y);
      });
    }

    /** Edge arrow for a point that is off-chart horizontally. */
    edgeArrow(x, y, txt, col) {
      const v = this.view, c = this.ctx;
      const left = x < v.x0, X = left ? 10 : this.W - 10, Y = Math.max(20, Math.min(this.H - 20, this.Y(y)));
      c.beginPath(); c.moveTo(X + (left ? -4 : 4), Y); c.lineTo(X + (left ? 8 : -8), Y - 6); c.lineTo(X + (left ? 8 : -8), Y + 6); c.closePath();
      c.fillStyle = col; c.fill();
      c.font = FONT; c.textAlign = left ? "left" : "right"; c.fillText(txt, X + (left ? 12 : -12), Y - 9);
    }
  }

  root.Plot = Plot;
  root.PLOT_COL = COL;
})(window);
