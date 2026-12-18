"use strict";
// One look for the small team logo that sits on a player's photo, on every screen: a round badge with a lime ring,
// the logo fitted inside it. The screens draw that badge in several different ways, so it is found by what it is
// (a small team logo laid over a player headshot), not by one class name.
(() => {
  const css = document.createElement("style");
  css.textContent = `
    html body :is(.pl-tbadge, #pl-round) {
      border-radius: 50% !important; overflow: hidden !important; box-sizing: border-box !important;
      display: flex !important; align-items: center !important; justify-content: center !important;
      background: #0b0d12 !important; border: 2px solid var(--accent, #a3fe00) !important;
      box-shadow: 0 2px 10px rgba(0, 0, 0, .55) !important; padding: 3px !important; aspect-ratio: 1 / 1; min-width: 26px !important; min-height: 26px !important;
      outline: none !important;
    }
    html body :is(.pl-tbadge, #pl-round) > :is(img, svg, div, span) {
      width: 100% !important; height: 100% !important; max-width: 100% !important; max-height: 100% !important;
      object-fit: contain !important; border: 0 !important; background: none !important; box-shadow: none !important;
      margin: 0 !important; padding: 0 !important; border-radius: 0 !important;
    }
  `;
  document.head.appendChild(css);

  const TEAM_LOGO = /teamlogos|team-logos|\/logos?\/|logo/i;
  const HEADSHOT = /headshots?|\/players?\/|athlete/i;
  const mark = () => {
    for (const img of document.querySelectorAll("img")) {
      if (img.__plB || !TEAM_LOGO.test(img.currentSrc || img.src || "") || HEADSHOT.test(img.src)) continue;
      const box = img.parentElement; if (!box || box.classList.contains("pl-tbadge")) continue;
      const cs = getComputedStyle(box);
      if (cs.position !== "absolute") continue;
      const r = box.getBoundingClientRect(); if (!r.width || r.width > 72 || r.height > 72) continue;
      // It must sit on a player's photo: a headshot image (or the stand-in silhouette) in the same frame.
      const frame = box.parentElement;
      if (!frame || !frame.querySelector('img[src*="headshot"], img.head, img[src*="/players/"], svg')) continue;
      img.__plB = true; box.classList.add("pl-tbadge");
    }
  };
  let queued = false, last = 0;
  const run = () => {
    if (queued) return; queued = true;
    const wait = Math.max(0, 400 - (Date.now() - last));
    setTimeout(() => requestAnimationFrame(() => { queued = false; last = Date.now(); try { mark(); } catch {} }), wait);
  };
  const start = () => { run(); new MutationObserver(run).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
  addEventListener("load", run, true);
})();
