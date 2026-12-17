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
