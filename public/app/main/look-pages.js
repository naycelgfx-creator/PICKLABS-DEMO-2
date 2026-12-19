"use strict";
// Helpers for look-pages.css: marks the game page and its "Last five" card so they can be styled, and adds one
// "Chart style" toggle on the player props page so the chart type / colour / pattern rows stay hidden until wanted.
(() => {
  const KEY = "pl.props.chartopts";
  const tick = () => {
    // Game page
    const mh = document.querySelector(".mh");
    if (mh) {
      const page = mh.closest(".stack") || mh.parentElement;
      if (page && !page.classList.contains("pl-matchup")) page.classList.add("pl-matchup");
      const tabs = page?.querySelector(".tabs"); if (tabs && !tabs.classList.contains("pl-mtabs")) tabs.classList.add("pl-mtabs");
      for (const card of document.querySelectorAll(".card:not(.pl-last5)")) {
        const h = card.querySelector(":scope > .card-h");
        if (h && /^\s*last five/i.test(h.textContent || "")) card.classList.add("pl-last5");
      }
    }
    // Player props: one toggle for the chart style rows
    for (const card of document.querySelectorAll(".pp-card")) {
      const title = card.querySelector(".pp-title"); if (!title || !card.querySelector(".pp-types")) continue;
      let open = false; try { open = localStorage.getItem(KEY) === "1"; } catch {}
      card.classList.toggle("pl-chartopts", open);
      if (title.querySelector(".pl-chartbtn")) continue;
      const b = document.createElement("button"); b.type = "button"; b.className = "pl-chartbtn"; b.textContent = "Chart style";
      b.setAttribute("aria-pressed", String(open));
      b.addEventListener("click", () => {
        const now = !card.classList.contains("pl-chartopts");
        card.classList.toggle("pl-chartopts", now); b.setAttribute("aria-pressed", String(now));
        try { localStorage.setItem(KEY, now ? "1" : "0"); } catch {}
      });
      const big = title.querySelector(".pp-big");
      big ? big.before(b) : title.append(b);
    }
  };
  let queued = false;
  const run = () => { if (queued) return; queued = true; setTimeout(() => requestAnimationFrame(() => { queued = false; try { tick(); } catch {} }), 250); };
  const start = () => { run(); new MutationObserver(run).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
