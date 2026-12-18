"use strict";
// Quick filter for the price lists (EV+, All books): one tap on a sport, or type a team or player, and the list
// shows only those rows. Tapping the sport tag on any row does the same. It only hides rows the page already
// shows; it never changes prices, filters or templates saved in the app.
(() => {
  if (!location.pathname.includes("/live/")) return;
  const KEY = "pl.quickFilter";
  let state = { sport: "", q: "" };
  try { state = { ...state, ...JSON.parse(sessionStorage.getItem(KEY) || "{}") }; } catch {}
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  const css = document.createElement("style");
  css.textContent = `
    .pl-qf { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 10px; }
    .pl-qf button { font: 600 12px/1 inherit; font-family: inherit; color: #a7adb8; background: transparent; cursor: pointer;
      border: 1px solid rgba(255,255,255,.1); padding: 7px 11px; white-space: nowrap; }
    .pl-qf button:hover { color: #fff; border-color: rgba(255,255,255,.25); }
    .pl-qf button[aria-pressed="true"] { color: #0a0c10; background: var(--accent, #b6ff3b); border-color: transparent; }
    .pl-qf button small { opacity: .6; margin-left: 5px; font-weight: 600; }
    .pl-qf input { flex: 1 1 220px; max-width: 320px; font: 13px/1 inherit; font-family: inherit; color: #fff; background: #0d1015;
      border: 1px solid rgba(255,255,255,.14); padding: 8px 10px; }
    .pl-qf input:focus { outline: 2px solid #a68cff; outline-offset: 1px; }
    .pl-qf .pl-qf-count { color: #8f99a6; font-size: 12px; margin-left: 4px; }
    .pl-qf button:focus-visible { outline: 2px solid #a68cff; outline-offset: 2px; }
    .pv-table .pv-row.pl-qf-hide { display: none !important; }
    .pv-table .pv-lgp { cursor: pointer; }
    .pv-table .pv-lgp:hover { outline: 1px solid var(--accent, #b6ff3b); }
  `;
  document.head.appendChild(css);

  const rowsOf = (t) => [...t.querySelectorAll(":scope > .pv-row")];
  const sportOf = (r) => (r.querySelector(".pv-lgp")?.textContent || "").trim();
  const textOf = (r) => norm(r.querySelector(".pv-pick")?.textContent || r.querySelector(".pv-line")?.textContent || r.textContent);

  const apply = (t, bar) => {
    const rows = rowsOf(t); const q = norm(state.q); let shown = 0;
    for (const r of rows) {
      const ok = (!state.sport || sportOf(r) === state.sport) && (!q || textOf(r).includes(q));
      if (r.classList.contains("pl-qf-hide") === ok) r.classList.toggle("pl-qf-hide", !ok);
      if (ok) shown++;
    }
    // Sport buttons: one per sport in the list, with how many rows each has.
    const counts = new Map(); for (const r of rows) { const s = sportOf(r); if (s) counts.set(s, (counts.get(s) || 0) + 1); }
    const want = ["", ...[...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a))];
    const chips = bar.querySelector(".pl-qf-chips");
    const sig = want.map((s) => s + ":" + (s ? counts.get(s) : rows.length)).join("|");
    if (chips.dataset.sig !== sig) {
      chips.dataset.sig = sig; chips.replaceChildren();
      for (const s of want) {
        const b = document.createElement("button"); b.type = "button"; b.dataset.sport = s;
        b.append(s || "All sports"); const n = document.createElement("small"); n.textContent = s ? counts.get(s) : rows.length; b.append(n);
        b.addEventListener("click", () => { state.sport = state.sport === s ? "" : s; save(); apply(t, bar); });
        chips.append(b);
      }
    }
    for (const b of chips.children) b.setAttribute("aria-pressed", String((b.dataset.sport || "") === state.sport));
    const count = bar.querySelector(".pl-qf-count");
    const msg = state.sport || state.q ? `Showing ${shown} of ${rows.length}` : "";
    if (count.textContent !== msg) count.textContent = msg;
  };

  const attach = (t) => {
    if (t.previousElementSibling?.__table === t) return;
    const first = !t.__plQf; t.__plQf = true;
    const bar = document.createElement("div"); bar.className = "pl-qf"; bar.setAttribute("role", "search");
    const chips = document.createElement("span"); chips.className = "pl-qf-chips"; chips.style.display = "contents";
    const input = document.createElement("input"); input.type = "search"; input.placeholder = "Team or player"; input.value = state.q;
    input.setAttribute("aria-label", "Show only a team or player");
    input.addEventListener("input", () => { state.q = input.value; save(); apply(t, bar); });
    const count = document.createElement("span"); count.className = "pl-qf-count"; count.setAttribute("aria-live", "polite");
    bar.append(chips, input, count);
    bar.__table = t; t.before(bar);
    t.__plQfBar = bar;
    if (!first) { apply(t, bar); return; }
    // Tap the sport tag on a row to show only that sport (tap again for all).
    t.addEventListener("click", (e) => {
      const tag = e.target.closest(".pv-lgp"); if (!tag) return;
      e.stopPropagation(); const s = tag.textContent.trim(); state.sport = state.sport === s ? "" : s; save(); apply(t, t.__plQfBar);
    }, true);
    let queued = false;
    new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (t.isConnected && t.__plQfBar) apply(t, t.__plQfBar); }); })
      .observe(t, { childList: true, subtree: true, characterData: true });
    apply(t, bar);
  };

  const scan = () => {
    document.querySelectorAll(".pl-qf").forEach((b) => { if (!b.__table?.isConnected || b.nextElementSibling !== b.__table) b.remove(); }); document.querySelectorAll(".pv-main .pv-table").forEach((t) => { if (t.querySelector(".pv-lgp") || t.classList.contains("ev")) attach(t); });
  };
  setInterval(scan, 800);
})();
