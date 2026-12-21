"use strict";
// PickLabs (main edition) screens inside the iPhone app, and on picklabs.bet/app/main.
// 1. "#pl=<page name>" opens that page, so other screens can link straight to e.g. Daily Top Picks.
// 2. Inside the iPhone app only, the screens get the app's own look (app-phone.css): the app header with the
//    page name, the app's bottom bar, and the page list as a bottom sheet.
(() => {
  const inApp = location.protocol === "capacitor:" || !!window.Capacitor?.isNativePlatform?.() || /[?&]inapp=1\b/.test(location.search);
  const want = decodeURIComponent((/[#&]pl=([^&]+)/.exec(location.hash) || [])[1] || "").trim();
  const items = () => [...document.querySelectorAll("aside.sidebar nav button, nav .nav-item")];
  const navBtn = (name) => items().find((b) => b.textContent.trim() === name);
  // The page sets itself up in steps, so keep pressing the page's menu button until it stays selected (up to 40 s).
  if (want) {
    let tries = 0;
    const t = setInterval(() => {
      const b = navBtn(want);
      if (b && /\bactive\b/.test(b.className)) { clearInterval(t); return; }
      if (++tries > 80) { clearInterval(t); return; }
      if (b) { b.click(); window.scrollTo(0, 0); }
    }, 500);
  }
  if (!inApp) return;
  document.documentElement.classList.add("pl-app", "pl-embed");
  if (!document.querySelector('link[href*="app-phone.css"]')) {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "./app-phone.css"; document.head.appendChild(l);
  }
  const bar = document.createElement("header");
  bar.id = "pl-appbar";
  bar.innerHTML = '<a class="pl-logo" href="../index.html#picks" aria-label="PickLabs home"><img src="../icons/hdr-word.png" alt="" /></a><h1 id="pl-appbar-title">PickLabs</h1><button type="button" class="pl-ib" id="pl-appbar-menu" aria-expanded="false" aria-label="All pages"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 5h16v2.4H4Zm0 5.8h16v2.4H4Zm0 5.8h16V19H4Z"/></svg></button>';
  const tabs = document.createElement("nav");
  tabs.id = "pl-apptabs"; tabs.setAttribute("aria-label", "Sections");
  tabs.innerHTML = '<a href="../index.html#picks"><span class="ti" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6l-5.2 9a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7.4 15.2h9.2"/><circle cx="11" cy="18" r=".9" fill="currentColor"/><circle cx="14" cy="17.2" r=".6" fill="currentColor"/></svg></span>Picks</a><a href="../index.html#results"><span class="ti" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3l6 6M16.5 4.5L7 14a3.5 3.5 0 0 0 5 5l9.5-9.5"/><path d="M9.5 11.5h6"/><path d="M2.8 6.6l1.8 1.8L8 5"/></svg></span>Results</a><a href="../index.html#scores"><span class="ti" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2" fill="currentColor"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(-60 12 12)"/></svg></span>Games</a><a href="../index.html#props"><span class="ti" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 3.5l4 2-3 6.2-4-2z"/><path d="M6.5 9.7L5.4 12M5 20.5h14M14 20.5a5.5 5.5 0 0 0-1.8-9.4M8.5 17.5h5"/></svg></span>Props</a><a href="../index.html#more-tools" aria-current=\"page\"><span class="ti" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="3.2"/><circle cx="17" cy="7" r="3.2"/><circle cx="7" cy="17" r="3.2"/><circle cx="17" cy="17" r="3.2"/><circle cx="17" cy="17" r="1" fill="currentColor"/></svg></span>More</a>';
  const put = () => {
    if (!document.getElementById("pl-appbar")) document.body.prepend(bar);
    if (!document.getElementById("pl-apptabs")) document.body.appendChild(tabs);
  };
  if (document.body) put(); else document.addEventListener("DOMContentLoaded", put);
  const isOpen = () => document.body.classList.contains("pl-menu-open");
  const setMenu = (open) => {
    document.body.classList.toggle("pl-menu-open", open);
    document.getElementById("pl-appbar-menu")?.setAttribute("aria-expanded", String(open));
    const side = document.querySelector(".app > aside.sidebar");
    if (side) { side.setAttribute("aria-hidden", String(!open)); if (open) side.querySelector(".nav-item.active, .nav-item")?.focus(); }
    if (!open) document.getElementById("pl-appbar-menu")?.focus({ preventScroll: true });
  };
  bar.addEventListener("click", (e) => { if (e.target.closest("#pl-appbar-menu")) setMenu(!isOpen()); });
  document.addEventListener("click", (e) => {
    if (!isOpen()) return;
    if (e.target.closest(".app > aside.sidebar .nav-item")) { setTimeout(() => { setMenu(false); window.scrollTo(0, 0); }, 30); return; }
    if (!e.target.closest(".app > aside.sidebar") && !e.target.closest("#pl-appbar")) setMenu(false);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) setMenu(false); });
  // The header title follows the page you are on.
  const mark = () => {
    const on = items().find((b) => b.getAttribute("aria-current") || /\b(active|on|selected)\b/.test(b.className));
    const el = document.getElementById("pl-appbar-title");
    if (el && on && el.textContent !== on.textContent.trim()) { el.textContent = on.textContent.trim(); document.title = `${el.textContent} · PickLabs`; }
    const side = document.querySelector(".app > aside.sidebar");
    if (side && !isOpen() && side.getAttribute("aria-hidden") !== "true") side.setAttribute("aria-hidden", "true");
  };
  document.addEventListener("click", (e) => { if (e.target.closest("nav button")) setTimeout(mark, 80); });
  setInterval(mark, 1000);
})();
