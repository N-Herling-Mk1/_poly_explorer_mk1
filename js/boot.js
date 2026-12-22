/* boot.js — boot progress bar + status strip, shared by every page.
   Boot.plan([...steps]) then Boot.done(step, ok, note). Boot.set(key, text, cls). */
(function (root) {
  "use strict";
  const bar = document.getElementById("bootbar");
  const strip = document.getElementById("status");
  const slots = {};
  let plan = [], finished = 0;

  function slot(key) {
    if (slots[key]) return slots[key];
    const el = document.createElement("span");
    el.innerHTML = `<span class="s-key">${key}</span> <span class="s-val">…</span>`;
    const grow = strip.querySelector(".grow");
    strip.insertBefore(el, grow || null);
    return (slots[key] = el.querySelector(".s-val"));
  }

  const Boot = {
    plan(steps) { plan = steps; steps.forEach((s) => Boot.set(s, "pending", "s-run")); },
    done(step, ok = true, note = "") {
      Boot.set(step, (ok ? "OK" : "FAIL") + (note ? " · " + note : ""), ok ? "s-ok" : "s-warn");
      finished++;
      const pct = plan.length ? Math.min(100, (finished / plan.length) * 100) : 100;
      if (bar) {
        bar.style.width = pct + "%";
        if (pct >= 100) setTimeout(() => (bar.style.opacity = 0), 500);
      }
      console.log(`[boot] ${step}: ${ok ? "OK" : "FAIL"} ${note}`);
    },
    set(key, text, cls = "") { const v = slot(key); v.textContent = text; v.className = "s-val " + cls; },
  };

  // fonts
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => Boot.done("fonts", true), () => Boot.done("fonts", false));
  }

  // KaTeX auto-render (deferred scripts are loaded before DOMContentLoaded fires)
  Boot.katex = function () {
    if (typeof root.renderMathInElement !== "function") { Boot.done("katex", false, "CDN blocked — raw TeX shown"); return; }
    try {
      const t0 = performance.now();
      root.renderMathInElement(document.body, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\[", right: "\\]", display: true },
          { left: "$", right: "$", display: false },
        ],
        ignoredClasses: ["no-tex"],
        throwOnError: false,
      });
      Boot.done("katex", true, (performance.now() - t0).toFixed(0) + " ms");
    } catch (e) { Boot.done("katex", false, e.message); }
  };

  root.Boot = Boot;

  // plan comes from <body data-boot="fonts,katex,console">
  const steps = (document.body.dataset.boot || "fonts").split(",").map((s) => s.trim()).filter(Boolean);
  Boot.plan(steps);
  if (steps.includes("katex")) document.addEventListener("DOMContentLoaded", () => Boot.katex());
})(window);
