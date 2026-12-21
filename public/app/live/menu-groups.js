"use strict";
// One menu entry per job. Screens that do the same kind of work are grouped under one entry, and a row of tabs at the
// top of the page switches between them. Every screen still exists; only the duplicate menu entries are gone.
// Works on top of site-embed.js, which has already merged the LIVE and PickLabs screens into one list.
(() => {
  if (!location.pathname.includes("/live/")) return;
  // The ten places in the brief, in order: Home, Picks, Games, Player Props, Teams, Market Scanner (opens the website's
  // one scanner, added by site-embed.js), Analytics (with the track record), My Bets, Notifications, Settings.
  const GROUPS = [
    { label: "Home", items: ["Dashboard"] },
    { label: "Picks", items: ["Today's Best", "Daily Top Picks", "Precision Hub", "Sports AI"] },
    { label: "Games", items: ["Games", "Live Games", "Live Board"] },
    { label: "Player Props", items: ["Player Props", "Props", "Players", "Insights"] },
    { label: "Teams", items: ["Teams", "Injuries & Lineups"] },
    { label: "Odds", items: ["Odds Screen", "EV+", "Arbitrage", "Middle Bets", "Boosts", "Calculator", "Advanced Scanner"] },
    { label: "Analytics", items: ["Performance Analytics", "Analytics Studio", "Record", "Model Performance", "Quantitative Lab", "Mathematical Audit"] },
    { label: "My Bets", items: ["My Picks", "Live Tracker", "Parlay"] },
    { label: "Notifications", items: ["Alerts"] },
  ];
  // Shorter tab names where the screen's own name repeats the group's.
  const TAB_NAME = { "Injuries & Lineups": "Injuries", "Record": "Track record", "Today's Best": "Top picks", "Daily Top Picks": "Daily card", "Odds Screen": "All books", "Live Board": "Board", "Live Games": "Live now", "Games": "Schedule", "Players": "Players", "Mathematical Audit": "Audit", "Player Props": "Prop research", "Props": "Prop prices" };
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
  const label = (b) => norm((b.querySelector("span")?.innerText || b.innerText || "").split("\n")[0]);
  const LAST_KEY = "pl.menu.last";
  let last = {}; try { last = JSON.parse(localStorage.getItem(LAST_KEY) || "{}") || {}; } catch {}
  let saved = JSON.stringify(last);
  const saveLast = () => {
    const next = JSON.stringify(last);
    if (next === saved) return;
    try { localStorage.setItem(LAST_KEY, next); saved = next; } catch {}
  };

  const css = document.createElement("style");
  css.textContent = `
    .pv-side .pl-grouped { display: none !important; }
    .pv-side button.pl-group em.g { margin-left: auto; }
    .pl-subtabs { flex: none; position: sticky; top: 0; z-index: 30; display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none;
      padding: 6px 12px; background: #0a0c10; border-bottom: 1px solid rgba(255,255,255,.07); }
    .pl-subtabs::-webkit-scrollbar { display: none; }
    .pl-subtabs[hidden] { display: none !important; }
    .pl-subtabs button { flex: none; font-size: 13px; font-weight: 600; line-height: 1.25; min-height: 38px; font-family: inherit; color: #a7adb8; background: transparent;
      border: 1px solid rgba(255,255,255,.1); border-radius: 10px; padding: 7px 13px; cursor: pointer; white-space: nowrap; }
    @media(max-width:860px) { .pl-subtabs { padding: 6px 16px; gap: 8px; } .pl-subtabs button { min-height: 44px; } }
    .pl-subtabs button:hover { color: #fff; border-color: rgba(255,255,255,.22); }
    .pl-subtabs button[aria-selected="true"] { color: #0a0c10; background: var(--accent, #b6ff3b); border-color: transparent; }
    html[data-theme="light"] .pl-subtabs { background: #f8fafc; border-color: #dbe1ea; }
    html[data-theme="light"] .pl-subtabs button { color: #334155; border-color: #cbd5e1; }
    html[data-theme="light"] .pl-subtabs button:hover { background: #ede9fe; }
    html[data-theme="light"] .pl-subtabs button[aria-selected="true"] { color: white; background: #6d28d9; border-color: transparent; }
    .pl-subtabs button:focus-visible { outline: 2px solid #a68cff; outline-offset: 2px; }
    html.pl-ext-open .pv-main > .pl-subtabs:not([hidden]) { display: flex !important; }
  `;
  document.head.appendChild(css);

  let nav, bar, groupBtns = new Map(), busy = false;
  const screens = new Map();
  const members = (g) => g.items.map((name) => screens.get(norm(name))).filter(Boolean);
  // A screen the app itself has switched off (inline display:none before we grouped it) gets no tab.
  const available = (b) => b.dataset.plHiddenByApp !== "1";

  const paint = () => {
    let active = null;
    for (const g of GROUPS) {
      const btn = groupBtns.get(g.label); if (!btn) continue;
      const ms = members(g);
      const on = ms.find((b) => b.classList.contains("on") && !b.classList.contains("pl-was-on"));
      btn.classList.toggle("on", !!on);
      const hide = !ms.some(available); if (btn.hidden !== hide) btn.hidden = hide;
      const total = ms.reduce((n, b) => n + (parseInt(b.querySelector("em")?.innerText, 10) || 0), 0);
      let em = btn.querySelector("em.g"); if (total) { if (!em) { em = document.createElement("em"); em.className = "g"; btn.append(em); } if (em.textContent !== String(total)) em.textContent = total; } else em?.remove();
      if (on) { active = { g, on, ms }; last[g.label] = label(on); }
    }
    if (!bar) return;
    if (!active || active.ms.filter(available).length < 2) { bar.hidden = true; return; }
    bar.hidden = false;
    const want = active.ms.filter(available).map((b) => label(b)).join("|");
    if (bar.dataset.set !== want) {
      bar.dataset.set = want; bar.replaceChildren();
      for (const m of active.ms.filter(available)) {
        const name = active.g.items.find((n) => norm(n) === label(m));
        const t = document.createElement("button"); t.type = "button"; t.setAttribute("role", "tab");
        t.textContent = TAB_NAME[name] || name; t.dataset.target = label(m);
        t.addEventListener("click", () => { const target = members(active.g).find((b) => label(b) === t.dataset.target); target?.click(); });
        bar.append(t);
      }
    }
    const current = label(active.on);
    for (const t of bar.children) {
      const selected = t.dataset.target === current;
      if (t.getAttribute("aria-selected") === String(selected)) continue;
      t.setAttribute("aria-selected", String(selected));
      if (selected) bar.scrollLeft = t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2;
    }
    saveLast();
  };

  const apply = () => {
    if (busy) return; busy = true;
    try {
      nav = document.querySelector(".pv-side nav.pl-merged"); if (!nav) return;
      const main = document.querySelector(".pv-main");
      if (main && !bar?.isConnected) { bar = document.createElement("div"); bar.className = "pl-subtabs"; bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Pages in this section"); bar.hidden = true; main.prepend(bar); }
      screens.clear();
      for (const b of nav.querySelectorAll(":scope > button:not(.pl-group)")) {
        const key = label(b);
        if (!screens.has(key)) screens.set(key, b);
      }
      for (const g of GROUPS) {
        const ms = members(g); if (!ms.length) continue;
        for (const m of ms) {
          if (!m.classList.contains("pl-grouped")) { if (m.style.display === "none") m.dataset.plHiddenByApp = "1"; m.classList.add("pl-grouped"); }
          else if (m.style.display === "none") m.dataset.plHiddenByApp = "1"; else delete m.dataset.plHiddenByApp;
        }
        let btn = groupBtns.get(g.label);
        if (!btn || !btn.isConnected) {
          btn = document.createElement("button"); btn.type = "button"; btn.className = "pl-group"; btn.dataset.plGroup = g.label; btn.dataset.plExt = "group";
          const svg = ms[0].querySelector("svg"); if (svg) btn.append(svg.cloneNode(true));
          const s = document.createElement("span"); s.textContent = g.label; btn.append(s);
          btn.addEventListener("click", () => {
            const ms2 = members(g).filter(available);
            const pick = ms2.find((b) => label(b) === last[g.label]) || ms2[0];
            pick?.click();
          });
          groupBtns.set(g.label, btn);
        }
      }
      // Fixed order: the groups, with Market Scanner after Teams and Forecast Lab after Analytics, then Settings.
      // Reorder only when the order is wrong, so this never triggers itself again.
      const settings = [...nav.querySelectorAll(":scope > button")].find((b) => label(b) === "settings");
      const scanner = nav.querySelector(':scope > [data-pl-ext="pro"]');
      const forecast = nav.querySelector(':scope > [data-pl-ext="forecast"]');
      const want = [];
      for (const g of GROUPS) { const b = groupBtns.get(g.label); if (!b) continue; want.push(b); if (g.label === "Teams" && scanner) want.push(scanner); if (g.label === "Analytics" && forecast) want.push(forecast); }
      if (scanner && !want.includes(scanner)) want.push(scanner);
      if (forecast && !want.includes(forecast)) want.push(forecast);
      if (settings) want.push(settings);
      const now = [...nav.children].filter((c) => want.includes(c));
      const anchor = nav.querySelector(':scope > [data-pl-ext="account"]');
      const inPlace = now.length === want.length && now.every((c, i) => c === want[i]) && (!anchor || want[want.length - 1].nextElementSibling === anchor);
      if (!inPlace) for (const b of want) nav.insertBefore(b, anchor);

      paint();
    } finally { busy = false; }
  };

  const start = setInterval(() => {
    if (!document.querySelector(".pv-side nav.pl-merged [data-pl-ext='screen']")) return;
    clearInterval(start);
    apply();
    let queued = false;
    new MutationObserver(() => { if (queued || busy) return; queued = true; requestAnimationFrame(() => { queued = false; apply(); }); })
      .observe(document.querySelector(".pv-side"), { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style"] });
  }, 300);
})();
