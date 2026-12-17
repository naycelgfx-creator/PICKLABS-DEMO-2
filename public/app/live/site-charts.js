"use strict";
// Chart switcher for PickLabs LIVE's prop history charts on picklabs.bet: Bars, Line, Area or Dots.
// It redraws the same game values the bars show (read from the chart itself); nothing is added or estimated.
(() => {
  const KEY = "pl.chartType", TYPES = ["Bars", "Line", "Area", "Dots"];
  const pick = () => { try { return localStorage.getItem(KEY) || "Bars"; } catch { return "Bars"; } };
  const NS = "http://www.w3.org/2000/svg";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function read(bars) {
    const games = [...bars.querySelectorAll(":scope > .b")].map((b) => {
      const bar = b.querySelector(".bar"); const v = parseFloat(bar?.querySelector("span")?.textContent ?? "");
      return { v: Number.isFinite(v) ? v : 0, label: (b.querySelector("em")?.innerText ?? "").replace(/\n/g, " "), hit: bar?.classList.contains("y") ? 1 : bar?.classList.contains("n") ? -1 : 0 };
    });
    const line = parseFloat(bars.querySelector(".line span")?.textContent ?? "");
    return { games, line: Number.isFinite(line) ? line : null };
  }
  function draw(holder, data, type) {
    const W = 760, H = 260, L = 36, R = 12, T = 18, B = 42, n = data.games.length;
    const max = Math.max(1, data.line ?? 0, ...data.games.map((g) => g.v)) * 1.12;
    const x = (i) => L + ((W - L - R) * (i + 0.5)) / n, y = (v) => T + (H - T - B) * (1 - v / max);
    const col = (g) => (g.hit > 0 ? "#63e06b" : g.hit < 0 ? "#ff6b6b" : "#8a948e");
    const ticks = [0, max / 3, (2 * max) / 3].map((t) => Math.round(t * 10) / 10);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Game by game, ${type.toLowerCase()} chart" style="width:100%;height:auto;display:block">`;
    s += ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#1f262c"/><text x="${L - 8}" y="${y(t) + 4}" fill="#8a948e" font-size="11" text-anchor="end">${t}</text>`).join("");
    const pts = data.games.map((g, i) => `${x(i)},${y(g.v)}`).join(" ");
    if (type === "Area") s += `<polygon points="${x(0)},${y(0)} ${pts} ${x(n - 1)},${y(0)}" fill="rgba(184,242,58,.12)"/>`;
    if (type === "Line" || type === "Area") s += `<polyline points="${pts}" fill="none" stroke="#b8f23a" stroke-width="2"/>`;
    data.games.forEach((g, i) => {
      const size = type === "Dots" ? 9 : 6;
      s += `<rect x="${x(i) - size / 2}" y="${y(g.v) - size / 2}" width="${size}" height="${size}" fill="${col(g)}"/>`;
      s += `<text x="${x(i)}" y="${y(g.v) - 10}" fill="#eef2ef" font-size="12" font-weight="700" text-anchor="middle">${g.v}</text>`;
      const [a, b] = g.label.split(/\s(?=vs|@)/);
      s += `<text x="${x(i)}" y="${H - 22}" fill="#8a948e" font-size="10.5" text-anchor="middle">${esc(a)}</text><text x="${x(i)}" y="${H - 8}" fill="#8a948e" font-size="10.5" text-anchor="middle">${esc(b ?? "")}</text>`;
    });
    if (data.line !== null) s += `<line x1="${L}" x2="${W - R}" y1="${y(data.line)}" y2="${y(data.line)}" stroke="rgba(255,255,255,.6)" stroke-dasharray="6 5" stroke-width="1.5"/><rect x="${L - 34}" y="${y(data.line) - 10}" width="32" height="20" fill="#0b0e11" stroke="#3a434b"/><text x="${L - 18}" y="${y(data.line) + 4}" fill="#eef2ef" font-size="11" font-weight="700" text-anchor="middle">${data.line}</text>`;
    holder.innerHTML = s + "</svg>";
  }
  function enhance(bars) {
    if (!bars.__plSwitch) {
      const bar = document.createElement("div"); bar.className = "pl-chartswitch"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Chart type");
      bar.innerHTML = TYPES.map((t) => `<button type="button" data-t="${t}">${t}</button>`).join("");
      const holder = document.createElement("div"); holder.className = "pl-chartalt";
      bars.before(bar); bars.after(holder);
      bar.addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (!b) return; try { localStorage.setItem(KEY, b.dataset.t); } catch {} document.querySelectorAll(".pv-bars").forEach(apply); });
      bars.__plSwitch = { bar, holder };
    }
    apply(bars);
  }
  function apply(bars) {
    const sw = bars.__plSwitch; if (!sw) return; const type = pick();
    sw.bar.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === type)));
    if (type === "Bars") { bars.style.display = ""; sw.holder.style.display = "none"; return; }
    const data = read(bars); if (!data.games.length) return;
    bars.style.display = "none"; sw.holder.style.display = ""; draw(sw.holder, data, type);
  }
  let queued = false;
  const scan = () => { queued = false; document.querySelectorAll(".pv-bars").forEach(enhance); };
  new MutationObserver(() => { if (!queued) { queued = true; setTimeout(scan, 120); } }).observe(document.documentElement, { childList: true, subtree: true });
})();

// Player-prop history chart (.pv-schart, an SVG): square corners, Bars / Line / Area / Dots, and a line you can move.
// Moving the line feeds LIVE's own "Your line" setting (ALT LINES → Custom → Use line), so the whole prop page —
// hit rates, analysis, Over/Under — is recalculated by the app itself from the same ESPN game logs.
(() => {
  const KEY = "pl.chartType", TYPES = ["Bars", "Line", "Area", "Dots"], NS = "http://www.w3.org/2000/svg";
  const pick = () => { try { return localStorage.getItem(KEY) || "Bars"; } catch { return "Bars"; } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const snap = (v) => Math.max(0, Math.round(v * 2) / 2);
  // Value ↔ y from the chart's own axis labels.
  const scale = (svg) => {
    const t = [...svg.querySelectorAll("text.ax")].map((e) => [parseFloat(e.textContent), parseFloat(e.getAttribute("y")) - 3]).filter(([v, y]) => Number.isFinite(v) && Number.isFinite(y));
    if (t.length < 2) return null;
    const [a, b] = [t[0], t[t.length - 1]], k = (b[1] - a[1]) / (b[0] - a[0]);
    return { y: (v) => a[1] + (v - a[0]) * k, v: (y) => a[0] + (y - a[1]) / k };
  };
  function square(svg) { svg.querySelectorAll("rect[rx]").forEach((r) => { r.setAttribute("rx", "0"); r.removeAttribute("ry"); }); }
  function shape(svg, type) {
    svg.querySelector(".pl-alt")?.remove();
    const bars = [...svg.querySelectorAll("rect.bar")];
    svg.classList.toggle("pl-nobars", type !== "Bars");
    if (type === "Bars" || !bars.length) return;
    const base = Math.max(...bars.map((r) => +r.getAttribute("y") + +r.getAttribute("height")));
    const pts = bars.map((r) => ({ x: +r.getAttribute("x") + +r.getAttribute("width") / 2, y: +r.getAttribute("y"), hit: r.classList.contains("y") }));
    const g = document.createElementNS(NS, "g"); g.setAttribute("class", "pl-alt");
    const d = pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
    if (type === "Area") { const a = document.createElementNS(NS, "path"); a.setAttribute("d", `${d} L${pts.at(-1).x},${base} L${pts[0].x},${base} Z`); a.setAttribute("class", "area"); g.append(a); }
    if (type !== "Dots") { const l = document.createElementNS(NS, "path"); l.setAttribute("d", d); l.setAttribute("class", "path"); g.append(l); }
    for (const p of pts) { const m = document.createElementNS(NS, "rect"); m.setAttribute("x", p.x - 6); m.setAttribute("y", p.y - 6); m.setAttribute("width", 12); m.setAttribute("height", 12); m.setAttribute("class", p.hit ? "mk y" : "mk n"); g.append(m); }
    const ln = svg.querySelector("line.ln"); svg.insertBefore(g, ln ?? null);
  }
  // Drive LIVE's own custom-line control.
  let busy = false;
  const waitFor = async (fn, ms = 2500) => { for (let t = 0; t < ms; t += 50) { const v = fn(); if (v) return v; await sleep(50); } return null; };
  async function setLine(value) {
    if (busy) return; busy = true; document.documentElement.classList.add("pl-autoline");
    try {
      const open = [...document.querySelectorAll(".pv-pop > button")].find((b) => /alt lines/i.test(b.textContent));
      if (!open) return;
      if (!document.querySelector(".pv-pop-in")) open.click();
      await sleep(150);
      let input = null;
      for (let tries = 0; tries < 3 && !input; tries++) {
        const custom = await waitFor(() => [...document.querySelectorAll(".pv-pop-in .pv-seg button")].find((b) => /custom/i.test(b.textContent)));
        if (!custom) { if (!document.querySelector(".pv-pop-in")) open.click(); continue; }
        if (!custom.classList.contains("on")) custom.click();
        input = await waitFor(() => document.querySelector('.pv-pop-in .pv-num input[type="number"]'), 700);
      }
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(value));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const use = await waitFor(() => { const b = [...document.querySelectorAll(".pv-pop-in button")].find((x) => /use line/i.test(x.textContent)); return b && !b.disabled ? b : null; });
      use?.click();
      await waitFor(() => !document.querySelector(".pv-pop-in"), 1500);
    } finally { document.documentElement.classList.remove("pl-autoline"); busy = false; }
  }
  const current = (svg) => parseFloat(svg.querySelector("text.lntx")?.textContent ?? "");
  function enhance(svg) {
    square(svg);
    const box = svg.parentElement;
    let bar = box.querySelector(":scope > .pl-schart-bar");
    if (!bar) {
      bar = document.createElement("div"); bar.className = "pl-schart-bar";
      bar.innerHTML = `<div class="pl-chartswitch" role="group" aria-label="Chart type">${TYPES.map((t) => `<button type="button" data-t="${t}">${t}</button>`).join("")}</div>
        <div class="pl-linebox" role="group" aria-label="Your line"><span>Your line</span><button type="button" data-d="-0.5" aria-label="Lower the line by half a point">−</button><input type="number" step="0.5" min="0" inputmode="decimal" aria-label="Line value"><button type="button" data-d="0.5" aria-label="Raise the line by half a point">+</button></div>`;
      box.insertBefore(bar, svg);
      bar.addEventListener("click", (e) => {
        const t = e.target.closest("[data-t]");
        if (t) { try { localStorage.setItem(KEY, t.dataset.t); } catch {} document.querySelectorAll(".pv-schart").forEach((s) => { s.dataset.plType = ""; enhance(s); }); return; }
        const d = e.target.closest("[data-d]"); const s = box.querySelector(".pv-schart");
        if (d && s) { const v = snap((current(s) || 0) + Number(d.dataset.d)); bar.querySelector("input").value = v; setTimeout(() => setLine(v), 0); }
      });
      bar.querySelector("input").addEventListener("change", (e) => { const v = snap(parseFloat(e.target.value)); if (Number.isFinite(v)) setLine(v); });
    }
    const type = pick();
    bar.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === type));
    const inp = bar.querySelector("input"), cur = current(svg);
    if (document.activeElement !== inp && Number.isFinite(cur)) inp.value = cur;
    const sig = type + "|" + svg.querySelectorAll("rect.bar").length + "|" + cur + "|" + [...svg.querySelectorAll("rect.bar")].map((r) => r.getAttribute("y")).join(",");
    if (svg.dataset.plType !== sig) { svg.dataset.plType = sig; shape(svg, type); }
    if (!svg.dataset.plDrag) {
      svg.dataset.plDrag = "1";
      let drag = null;
      const toSvgY = (ev) => { const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; return vb.y + ((ev.clientY - r.top) / r.height) * vb.height; };
      svg.addEventListener("pointerdown", (ev) => {
        const ln = svg.querySelector("line.ln"); if (!ln) return;
        const y = toSvgY(ev), ly = +ln.getAttribute("y1");
        if (Math.abs(y - ly) > 14 && !ev.target.closest(".lnlab,.lntx")) return;
        drag = { sc: scale(svg) }; if (!drag.sc) { drag = null; return; }
        svg.setPointerCapture(ev.pointerId); svg.classList.add("pl-dragging"); ev.preventDefault();
      });
      svg.addEventListener("pointermove", (ev) => {
        const ln = svg.querySelector("line.ln");
        if (!drag) { if (ln) svg.style.cursor = Math.abs(toSvgY(ev) - +ln.getAttribute("y1")) <= 14 ? "ns-resize" : ""; return; }
        const v = snap(drag.sc.v(toSvgY(ev))), y = drag.sc.y(v); drag.v = v;
        ln.setAttribute("y1", y); ln.setAttribute("y2", y);
        const lab = svg.querySelector(".lnlab"), tx = svg.querySelector(".lntx");
        if (lab) lab.setAttribute("y", y - 10); if (tx) { tx.setAttribute("y", y + 4); tx.textContent = v; }
        bar.querySelector("input").value = v;
      });
      const end = () => { if (!drag) return; const v = drag.v; drag = null; svg.classList.remove("pl-dragging"); if (Number.isFinite(v)) setLine(v); };
      svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    }
  }
  let queued = false;
  const scan = () => { queued = false; document.querySelectorAll(".pv-schart").forEach(enhance); };
  new MutationObserver(() => { if (!queued) { queued = true; setTimeout(scan, 120); } }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["y", "height"] });
  scan();
})();
