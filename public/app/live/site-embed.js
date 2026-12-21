"use strict";
// Loaded by the PickLabs and PickLabs LIVE screens on picklabs.bet.
// 1) Inside the website, the website's menu drives the app (the app's own sidebar is hidden by site-skin.css).
// 2) Channel names ("ESPN, ABC") are shown as logos: one-color brand icons from Simple Icons (CC0) where available,
//    and a plain square name badge for channels that have no free icon. Nothing is drawn to imitate a logo.
// Full screen: when the browser refuses real full screen (for example inside a frame), the panel fills the window instead.
// Pressing the same button again, or Escape, puts it back.
(() => {
  const real = Element.prototype.requestFullscreen;
  if (!real) return;
  const off = () => document.querySelectorAll(".pl-fs").forEach((el) => el.classList.remove("pl-fs"));
  Element.prototype.requestFullscreen = function (...args) {
    const el = this;
    if (el.classList.contains("pl-fs")) { off(); return Promise.resolve(); }
    return real.apply(el, args).catch(() => { off(); el.classList.add("pl-fs"); });
  };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") off(); });
  const css = document.createElement("style");
  css.textContent = ".pl-fs{position:fixed!important;inset:0!important;z-index:2147483000!important;width:auto!important;height:auto!important;max-width:none!important;max-height:none!important;margin:0!important;overflow:auto!important;background:#0b0d10!important}";
  document.head.appendChild(css);
})();
(() => {
  const embedded = window.top !== window.self;
  if (embedded) document.documentElement.classList.add("pl-embed");
  const side = () => document.querySelector(".sidebar nav, aside.sidebar, .pv-side");
  const buttons = () => [...document.querySelectorAll(".sidebar button, .pv-side button")];
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
  const current = () => { const b = buttons().find((x) => x.classList.contains("active") || x.classList.contains("on") || x.getAttribute("aria-current")); return b ? b.innerText.trim() : ""; };
  // Called by the website: open a screen by the label of its menu item. Waits for the app to finish starting.
  window.__plGo = (label) => new Promise((resolve) => {
    let tries = 0;
    const tick = () => {
      const b = buttons().find((x) => norm(x.innerText) === norm(label));
      if (b) { b.click(); try { document.querySelector(".pv-main, main.content")?.scrollTo(0, 0); } catch {} resolve(true); }
      else if (++tries > 120) resolve(false); else setTimeout(tick, 100);
    };
    tick();
  });
  window.__plReady = () => !!side();
  window.__plCurrent = current;
  if (embedded) {
    let last = "";
    setInterval(() => { const c = current(); if (c && c !== last) { last = c; try { window.parent.postMessage({ type: "pl:screen", label: c }, location.origin); } catch {} } }, 400);
  }

  // ── PickLabs features inside PickLabs LIVE's sidebar ──
  // The desktop PickLabs screens load once in a frame inside LIVE's content area; their menu items (labels and icons)
  // are copied from PickLabs' own sidebar, so every PickLabs screen appears in LIVE's menu.
  // PickLabs screens LIVE already has, or that are turned off on the website, are not added again.
  const SKIP_MAIN = new Set(["live games", "settings & api", "my sports data center", "upcoming games", "video center", "sports news", "formula 1"]);
  const liveSide = () => document.querySelector(".pv-side");
  if (location.pathname.includes("/live/")) {
    const setup = () => {
      const side = liveSide(), main = document.querySelector(".pv-main");
      if (!side || !main) return false;
      if (side.querySelector(".pl-merged")) return true;
      const navs = side.querySelectorAll(":scope > nav"); if (!navs.length) return false;
      // The PickLabs half of the app starts only when one of its screens is opened (or after the first screen has had
      // 25 seconds to load), so it no longer competes with the first screen for data.
      const frame = document.createElement("iframe");
      frame.className = "pl-ext-frame"; frame.title = "PickLabs"; frame.allow = "fullscreen; clipboard-write; web-share"; frame.allowFullscreen = true;
      main.prepend(frame);
      // One Light/Dark switch for the whole site: the PickLabs screens follow the LIVE theme.
      const syncTheme = () => {
        const want = document.documentElement.dataset.theme, fd = frame.contentDocument, fw = frame.contentWindow;
        if (!want || !fd?.documentElement || fd.documentElement.dataset.theme === want) return;
        const b = fd.querySelector('.topbar button[aria-label="Toggle theme"], .topbar button[title="Toggle theme"]'); if (!b) return;
        for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) b.dispatchEvent(new fw.MouseEvent(t, { bubbles: true, cancelable: true, view: fw }));
      };
      new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      frame.addEventListener("load", () => { for (const ms of [500, 1500, 4000]) setTimeout(syncTheme, ms); });
      let started = false;
      const startFrame = () => { if (!started) { started = true; frame.src = "../main/"; } };
      const ITEMS_KEY = "pl.menu.items";
      const wantNow = /[#&]pl=/.test(location.hash);
      // It no longer starts on its own after a delay: a visit that never opens a PickLabs screen never downloads it.
      if (wantNow) startFrame();
      // One menu: the PickLabs screens go straight into LIVE's main list; Account goes at the end of Tools.
      const nav = navs[0]; nav.classList.add("pl-merged");
            const account = document.createElement("button"); account.type = "button"; account.dataset.plExt = "account";
      account.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>Account';
      account.addEventListener("click", () => { window.top.location.href = "/account"; });
      // Everything from the lower sections moves into the one top list: copies that press the original (hidden) buttons.
      const mirrors = [];
      for (const other of [...navs].slice(1)) {
        for (const orig of other.querySelectorAll("button")) {
          const m = document.createElement("button"); m.type = "button"; m.dataset.plExt = "mirror"; m.innerHTML = orig.innerHTML;
          m.addEventListener("click", () => { close(); orig.click(); });
          const sync = () => { m.classList.toggle("on", orig.classList.contains("on")); m.style.display = orig.style.display; };
          new MutationObserver(sync).observe(orig, { attributes: true, attributeFilter: ["class", "style"] }); sync();
          mirrors.push(m);
        }
        other.classList.add("pl-folded");
      }
      side.querySelectorAll(".pv-navlbl").forEach((l) => l.classList.add("pl-folded"));
      const forecast = document.createElement("button");
      forecast.type = "button"; forecast.dataset.plExt = "forecast";
      forecast.textContent = "Forecast Lab";
      forecast.addEventListener("click", () => { window.top.location.href = "/forecast"; });
      const proBtn = document.createElement("button");
      proBtn.type = "button"; proBtn.dataset.plExt = "pro";
      proBtn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>Market Scanner';
      proBtn.addEventListener("click", () => { window.top.location.href = "/pro#scan/ev"; });
      const tail = [...mirrors, proBtn, forecast, account];
      tail.forEach((m) => nav.append(m));
      let navigation=0;
      const open = async (labelText, btn) => {
        const token=++navigation;
        startFrame();
        document.documentElement.classList.add("pl-ext-open");
        side.querySelectorAll("button.on").forEach((x) => { if (x !== btn && !x.dataset.plExt) x.classList.add("pl-was-on"); });
        side.querySelectorAll('[data-pl-ext="screen"]').forEach((x) => x.classList.toggle("on", x === btn));
        let w = frame.contentWindow; for (let i = 0; i < 300 && !(w = frame.contentWindow)?.__plGo; i++) await new Promise((r) => setTimeout(r, 100));
        if(token!==navigation)return;
        await w?.__plGo?.(labelText);
        if(token!==navigation)return;
        try { history.replaceState(null, "", "#pl=" + encodeURIComponent(labelText)); } catch {}
      };
      const close = () => {
        navigation++;
        document.documentElement.classList.remove("pl-ext-open");
        side.querySelectorAll('[data-pl-ext="screen"].on').forEach((x) => x.classList.remove("on"));
        side.querySelectorAll(".pl-was-on").forEach((x) => x.classList.remove("pl-was-on"));
      };
      side.addEventListener("click", (e) => { const b = e.target.closest("nav button"); if (b && !b.dataset.plExt) close(); }, true);
      document.getElementById("pl-tabs")?.addEventListener("click", close, true);
      const build = (items) => {
        nav.querySelectorAll('[data-pl-ext="screen"]').forEach((x) => x.remove());
        for (const it of items) {
          const b = document.createElement("button"); b.type = "button"; b.dataset.plExt = "screen"; b.innerHTML = it.icon; b.append(document.createTextNode(it.text));
          b.addEventListener("click", () => open(it.text, b)); nav.insertBefore(b, tail[0]);
        }
      };
      // The menu shows at once: from the last visit (with icons), or the built-in list of screen names on a first visit.
      const BLANK = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16"/></svg>';
      let saved = null; try { saved = JSON.parse(localStorage.getItem(ITEMS_KEY) || "null"); } catch {}
      if (Array.isArray(saved) && saved.length && !saved.some((x) => norm(x.text) === "player props")) saved.push({ text: "Player Props", icon: BLANK });
      build((Array.isArray(saved) && saved.length ? saved : ["Live Board", "Sports AI", "Precision Hub", "Today's Best", "Daily Top Picks", "Dashboard", "Teams", "Players", "Player Props", "Injuries & Lineups", "Performance Analytics", "Analytics Studio", "Quantitative Lab", "Model Performance", "Mathematical Audit"].map((text) => ({ text, icon: BLANK }))).filter((x) => x.text && !SKIP_MAIN.has(norm(x.text))));
      frame.addEventListener("load", async () => {
        if (!started) return;
        const w = frame.contentWindow; for (let i = 0; i < 100 && !(w?.__plReady?.()); i++) await new Promise((r) => setTimeout(r, 100));
        const items = [...frame.contentDocument.querySelectorAll(".sidebar nav button")].map((b) => ({ text: b.innerText.trim(), icon: b.querySelector("svg")?.outerHTML ?? "" })).filter((x) => x.text && !SKIP_MAIN.has(norm(x.text)));
        if (!items.length) return;
        try { localStorage.setItem(ITEMS_KEY, JSON.stringify(items)); } catch {}
        const onNow = nav.querySelector('[data-pl-ext="screen"].on')?.innerText.trim();
        build(items);
        if (onNow) [...nav.querySelectorAll('[data-pl-ext="screen"]')].find((b) => b.innerText.trim() === onNow)?.classList.add("on");
        const want = decodeURIComponent((/[#&]pl=([^&]+)/.exec(location.hash) || [])[1] || "");
        const hit = want && [...nav.querySelectorAll('[data-pl-ext="screen"]')].find((b) => norm(b.innerText) === norm(want));
        if (hit && !onNow && navigation===0) open(want, hit);
      });
      return true;
    };
    const t = setInterval(() => { if (setup()) clearInterval(t); }, 300);
  }

  const ICONS = {"cbs": {"t": "CBS", "p": "M12 24C5.314 24 .068 18.587.068 11.949.068 5.413 5.314 0 12 0s11.932 5.413 11.932 11.949C23.932 18.587 18.686 24 12 24zm0-5.106c5.452 0 9.36-3.473 11.109-6.945C21.875 9.294 18.172 5.106 12 5.106c-5.452 0-9.36 3.37-11.109 6.843C2.537 15.42 6.548 18.894 12 18.894zm0-.613c-3.497 0-6.377-2.86-6.377-6.332S8.503 5.617 12 5.617s6.377 2.86 6.377 6.332c0 3.574-2.88 6.332-6.377 6.332Z"}, "nbc": {"t": "NBC", "p": "M14.8281 4.6055c-1.4058.0067-2.5666 1.2083-2.416 2.7851h1.08s.5026-.0062.6485.338c0 0-1.594.6128-1.4668 1.6093l.9922 7.3281 3.4727-8.4316c.5296-1.279-.0616-3.1668-1.6973-3.5567a2.5497 2.5497 0 0 0-.6133-.0722zm-5.6426.002a2.5551 2.5551 0 0 0-.627.0722c-1.6356.3878-2.2268 2.2757-1.6972 3.5566l3.4727 8.4317 1.2422-9.1582c.2194-1.629-.9564-2.8876-2.3907-2.9024zM4.293 8.3104c-.5719.0213-1.1298.2465-1.5586.6583-.803.7737-1.4275 2.8792.371 4.1562l6.9532 4.9258-3.334-8.0762c-.4878-1.1698-1.4785-1.6994-2.4316-1.664zm15.2715 0c-.9075.0203-1.8246.5528-2.2891 1.6641l-3.332 8.0762 6.953-4.9258c1.7987-1.275 1.172-3.3825.3692-4.1563-.4638-.446-1.0802-.672-1.7011-.6582zm1.9394 5.7872c-.4523.0075-.9351.1573-1.42.502l-6.7694 4.7948h8.0253c1.8734 0 3.0648-1.5828 2.5332-3.4843-.2595-.9264-1.2131-1.8318-2.369-1.8125zm-19.0078.002C1.3405 14.081.3879 14.9851.127 15.9101c-.5316 1.9015.6597 3.4843 2.5332 3.4843h8.0253L3.916 14.5996c-.4848-.344-.9677-.4927-1.42-.5z"}, "fox": {"t": "FOX", "p": "M3.069 9.7h3.42L6.3 6.932H0v10.136h3.069V13.8h2.789v-2.778H3.069ZM24 6.932h-3.291L19.48 9.1l-1.231-2.168h-3.292l2.871 5.076-2.871 5.06h3.308l1.215-2.142 1.213 2.142H24l-2.871-5.06Zm-12.592 0A5.067 5.067 0 1 0 16.475 12a5.067 5.067 0 0 0-5.067-5.065Zm.888 7.146a.867.867 0 0 1-.873.847.847.847 0 0 1-.837-.858V9.919a.882.882 0 0 1 .837-.9.913.913 0 0 1 .873.9Z"}, "paramountplus": {"t": "Paramount+", "p": "M16.347 21.373c.057-.084.151-.314-.025-.74l-.53-1.428c-.073-.182.084-.293.19-.173 0 0 1.004 1.157 1.264 1.64l.495.822c.425.028 1.6.06 2.732.06a3.26 3.26 0 0 1-.316-.364c-1.93-2.392-3.154-3.724-3.166-3.737-.391-.426-.572-.508-.87-.643a4.82 4.82 0 0 1-.138-.065v.364c0 .047-.057.073-.086.022l-2.846-5.001a1.598 1.598 0 0 0-.508-.587l-.277-.194-1.354 3.123c.212 0 .354.216.27.409l-1.25 2.893h1.147c.443 0 .883.087 1.294.255l.302.125s-.913 1.878-.913 2.867c0 .181.028.362.075.534h2.104l-.096-.595s1.266.294 2.502.413M12 2.437c-6.627 0-12 5.373-12 12 0 2.669.873 5.133 2.346 7.126.503-.218.783-.542.983-.791l2.234-2.858a.467.467 0 0 1 .179-.138l.336-.146 3.674-4.659.534-.417 1.094-1.524a.482.482 0 0 1 .101-.102l.478-.347a.34.34 0 0 1 .398-.004l.578.407c.308.216.557.504.726.84l2.322 4.077c.051.09.09.129.182.174.454.227.732.268 1.33.913.277.304 1.495 1.666 3.203 3.784.236.318.538.588.963.783A11.948 11.948 0 0 0 24 14.437c0-6.627-5.373-12-12-12M3.236 15.1l-.778-.253-.48.662v-.818l-.778-.253.778-.253v-.818l.48.662.778-.253-.48.662Zm-.185 2.676-.252.778-.253-.778h-.818l.661-.481-.253-.777.663.48.66-.48-.252.777.662.481Zm.156-6.195.253.778-.661-.48-.663.48.253-.778-.66-.48h.817l.253-.778.252.777h.818Zm1.314-1.76L4.04 9.16l-.778.253.48-.661-.48-.663.778.254.48-.662v.818l.778.253-.777.252Zm2.045-2.862-.253.777-.252-.777h-.818l.662-.48-.253-.778.661.48.661-.48-.252.777.662.48Zm2.577-1.313-.48.661V5.49l-.779-.254.778-.253v-.817l.48.66.78-.253-.481.663.48.66zm3.265-.75.253.778-.661-.48-.662.48.252-.777-.66-.481h.818L12 3.637l.252.778h.818zm2.93.595v.816l-.481-.661-.777.252.48-.662-.48-.662.777.253.48-.66v.817l.779.252zm5.426 8.285.778.253.48-.662v.818l.778.253-.778.253v.818l-.48-.662-.778.253.48-.662zm-3.077-6.04-.253-.777h-.818l.662-.48-.253-.778.662.48.662-.48-.254.778.662.48h-.818zm1.792 2.086v-.818l-.777-.252.777-.253V7.68l.481.662.777-.254-.48.663.48.66-.777-.252zm1.469 1.278.253-.777.254.777h.816l-.66.481.252.778-.662-.48-.661.48.253-.778-.662-.48zm.506 6.676-.253.778-.253-.778h-.817l.662-.481-.253-.777.66.48.663-.48-.253.777.661.481zm-12.08-.615.76-1.588c.024-.048-.032-.108-.067-.067l-.664.668c-.313.329-.847 1.25-.95 1.421l-.808 1.335a.109.109 0 0 1 .1.162l-.739 1.238c-.18.309.145.523.189.452 1.157-1.868 1.832-1.719 1.832-1.719l.387-.897c.022-.047-.001-.1-.05-.12-.12-.05-.316-.27.01-.885z"}, "max": {"t": "Max", "p": "M1.769 0A1.77 1.77 0 0 0 0 1.769V22.23A1.77 1.77 0 0 0 1.769 24H22.23A1.77 1.77 0 0 0 24 22.231V1.77A1.77 1.77 0 0 0 22.231 0zm12.485 3.28a4.301 4.301 0 0 1 4.3 4.302 4.301 4.301 0 0 1-1.993 3.63 6.085 6.085 0 0 1 1.054 3.422 6.085 6.085 0 0 1-6.085 6.085 6.085 6.085 0 0 1-6.085-6.085 6.085 6.085 0 0 1 4.66-5.916 4.301 4.301 0 0 1-.152-1.136 4.301 4.301 0 0 1 4.301-4.301zm0 1.849a2.453 2.453 0 0 0-2.453 2.453 2.453 2.453 0 0 0 2.453 2.453 2.453 2.453 0 0 0 2.453-2.453 2.453 2.453 0 0 0-2.453-2.453zm-2.724 5.268a4.237 4.237 0 0 0-4.237 4.237 4.237 4.237 0 0 0 4.237 4.237 4.237 4.237 0 0 0 4.237-4.237 4.237 4.237 0 0 0-4.237-4.237zm.032 2.54a1.781 1.781 0 1 1 0 3.562 1.781 1.781 0 0 1 0-3.562Z"}, "hbo": {"t": "HBO", "p": "M7.042 16.896H4.414v-3.754H2.708v3.754H.01L0 7.22h2.708v3.6h1.706v-3.6h2.628zm12.043.046C21.795 16.94 24 14.689 24 11.978a4.89 4.89 0 0 0-4.915-4.92c-2.707-.002-4.09 1.991-4.432 2.795.003-1.207-1.187-2.632-2.58-2.634H7.59v9.674l4.181.001c1.686 0 2.886-1.46 2.888-2.713.385.788 1.72 2.762 4.427 2.76zm-7.665-3.936c.387 0 .692.382.692.817 0 .435-.305.817-.692.817h-1.33v-1.634zm.005-3.633c.387 0 .692.382.692.817 0 .436-.305.818-.692.818h-1.33V9.373zm1.77 2.607c.305-.039.813-.387.992-.61-.063.276-.068 1.074.006 1.35-.204-.314-.688-.701-.998-.74zm3.43 0a2.462 2.462 0 1 1 4.924 0 2.462 2.462 0 0 1-4.925 0zm2.462 1.936a1.936 1.936 0 1 0 0-3.872 1.936 1.936 0 0 0 0 3.872Z"}, "youtubetv": {"t": "YouTube TV", "p": "M21.794 10.609h-.618v3.286h-.607v-3.286h-.617v-.504h1.842v.504zm.135-.504h.649l.202 1.703c.057.488.11.908.172 1.484h.026c.057-.576.114-.986.17-1.484l.208-1.703H24l-.623 3.784h-.82l-.628-3.784zm-15.758.38a.796.796 0 0 0-.555-.561c-.493-.13-2.465-.13-2.465-.13s-1.973 0-2.466.13a.787.787 0 0 0-.555.56C0 10.977 0 12 0 12s0 1.028.13 1.516a.794.794 0 0 0 .56.56c.488.13 2.46.13 2.46.13s1.973 0 2.466-.13a.806.806 0 0 0 .56-.555c.13-.493.13-1.516.13-1.516s-.005-1.028-.135-1.52zm-3.649 2.46v-1.89l1.64.945-1.64.945zm6.629.867a.652.652 0 0 1-.265-.395 2.703 2.703 0 0 1-.078-.706v-.4a2.383 2.383 0 0 1 .093-.716.724.724 0 0 1 .28-.394.943.943 0 0 1 .504-.125c.203 0 .369.042.493.125.13.098.229.233.27.394.062.234.094.472.083.716v.4c.005.239-.02.478-.083.711a.7.7 0 0 1-.27.395c-.124.083-.296.124-.508.124-.218-.005-.395-.046-.52-.13zm.7-.436c.037-.089.052-.24.052-.442v-.856a1.376 1.376 0 0 0-.052-.436.189.189 0 0 0-.181-.14.183.183 0 0 0-.177.14c-.041.14-.057.29-.052.436v.861c0 .203.016.353.052.442.02.083.094.14.182.135a.183.183 0 0 0 .176-.14zm8.88-.66v.14c0 .135.006.265.016.4a.373.373 0 0 0 .068.192.2.2 0 0 0 .156.062.2.2 0 0 0 .192-.109c.036-.072.052-.192.057-.363l.534.036a.56.56 0 0 1 .006.1c0 .253-.068.445-.208.57-.14.125-.337.187-.592.187-.306 0-.519-.099-.643-.29s-.187-.489-.187-.894v-.482c0-.416.062-.717.192-.909.13-.192.348-.285.654-.285.213 0 .379.041.493.12.12.088.207.217.244.363.052.223.078.456.067.685v.472l-1.048.005zm.079-1.162a.367.367 0 0 0-.063.192 5.48 5.48 0 0 0-.015.405v.197h.457v-.197c0-.135-.006-.27-.021-.405a.373.373 0 0 0-.068-.192.174.174 0 0 0-.145-.057.169.169 0 0 0-.145.057zm-11.175 1.11l-.706-2.559h.618l.249 1.158c.062.285.109.53.14.732h.02c.022-.146.068-.384.14-.727l.26-1.163h.618l-.716 2.56v1.23H7.64v-1.23h-.005zm4.905-1.536v2.767h-.488L12 13.557h-.016c-.13.255-.332.384-.596.384-.182 0-.317-.062-.405-.181-.089-.12-.13-.307-.13-.566v-2.066h.623v2.03a.659.659 0 0 0 .041.264.137.137 0 0 0 .135.078.28.28 0 0 0 .156-.052.281.281 0 0 0 .109-.124v-2.196h.623zm3.192 0v2.767h-.488l-.052-.338h-.016c-.13.255-.332.384-.596.384-.182 0-.317-.062-.405-.181-.089-.12-.13-.307-.13-.566v-2.066h.623v2.03a.659.659 0 0 0 .041.264.137.137 0 0 0 .135.078.28.28 0 0 0 .156-.052.281.281 0 0 0 .109-.124v-2.196h.623zm-1.5-.52h-.618v3.287h-.607v-3.286h-.618v-.504h1.843v.504zm3.56.961c-.036-.171-.098-.3-.181-.379a.508.508 0 0 0-.348-.12.56.56 0 0 0-.322.1.635.635 0 0 0-.228.254h-.005V9.965h-.597v3.93h.514l.062-.26h.015a.531.531 0 0 0 .218.223.69.69 0 0 0 .322.083.502.502 0 0 0 .467-.29c.099-.192.15-.499.15-.909v-.436a4.861 4.861 0 0 0-.067-.737zm-.57 1.127c0 .155-.006.316-.026.472a.508.508 0 0 1-.084.244.195.195 0 0 1-.155.072.257.257 0 0 1-.14-.036.3.3 0 0 1-.104-.109v-1.567a.425.425 0 0 1 .109-.187.224.224 0 0 1 .166-.073c.057 0 .114.026.145.073.042.078.068.16.073.249.015.166.02.332.02.498l-.005.364z"}, "youtube": {"t": "YouTube", "p": "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"}, "appletv": {"t": "Apple TV", "p": "M20.57 17.735h-1.815l-3.34-9.203h1.633l2.02 5.987c.075.231.273.9.586 2.012l.297-.997.33-1.006 2.094-6.004H24zm-5.344-.066a5.76 5.76 0 0 1-1.55.207c-1.23 0-1.84-.693-1.84-2.087V9.646h-1.063V8.532h1.121V7.081l1.476-.602v2.062h1.707v1.113H13.38v5.805c0 .446.074.75.214.932.14.182.396.264.75.264.207 0 .495-.041.883-.115zm-7.29-5.343c.017 1.764 1.55 2.358 1.567 2.366-.017.042-.248.842-.808 1.658-.487.71-.99 1.418-1.79 1.435-.783.016-1.03-.462-1.93-.462-.89 0-1.17.445-1.913.478-.758.025-1.344-.775-1.838-1.484-.998-1.451-1.765-4.098-.734-5.88.51-.89 1.426-1.451 2.416-1.46.75-.016 1.468.512 1.93.512.461 0 1.327-.627 2.234-.536.38.016 1.452.157 2.136 1.154-.058.033-1.278.743-1.27 2.219M6.468 7.988c.404-.495.685-1.18.61-1.864-.585.025-1.294.388-1.723.883-.38.437-.71 1.138-.619 1.806.652.05 1.328-.338 1.732-.825Z"}, "netflix": {"t": "Netflix", "p": "m5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z"}, "fubo": {"t": "Fubo", "p": "M10.898 16.705H9.114v-.29c-.265.196-.656.416-1.32.416-2.158 0-2.996-1.167-2.996-3.43V9.809h1.783v3.592c-.006.616 0 1.778 1.284 1.778 1.241 0 1.248-1.1 1.248-1.765V9.809h1.783v6.896zM4.101 7.207c-1.961-.216-2.407.233-2.763.7-.316.413-.357.988-.357 1.401v.501H0v1.652h.999v5.244h1.783v-5.244h1.346V9.809h-1.31v-.465c0-.474.38-.533.571-.521l.392.018.32-1.634zM24 13.257c0-1.984-1.594-3.592-3.561-3.592-.835 0-1.603.29-2.21.775.384.44.677.965.85 1.543a1.707 1.707 0 0 1 1.337-.666c.975 0 1.765.86 1.765 1.922 0 1.061-.79 1.922-1.765 1.922-.969 0-1.757-.851-1.765-1.904 0-.913-.332-1.747-.878-2.381a3.447 3.447 0 0 0-2.617-1.211c-.651 0-1.261.183-1.783.502V7.259l-1.783.35v9.097h1.783v-.288c.522.319 1.132.432 1.783.432a3.42 3.42 0 0 0 2.176-.781 4.215 4.215 0 0 1-.876-1.537c-.321.429-.8.702-1.336.702-.965 0-1.747-.884-1.747-1.975s.782-1.975 1.747-1.975c.965 0 1.748.885 1.748 1.976 0 1.984 1.6 3.591 3.566 3.591C22.4 16.849 24 15.241 24 13.257"}, "dazn": {"t": "DAZN", "p": "M14.774 8.291l.772-2.596.79 2.596zm3.848 2.268l-2.025-6.128c-.045-.135-.097-.224-.154-.266-.059-.041-.152-.063-.28-.063h-1.12a.485.485 0 0 0-.284.068c-.06.045-.11.132-.149.261l-2.045 6.128c-.025.032-.038.096-.038.192 0 .149.09.223.27.223h.84c.076 0 .139-.003.187-.01a.207.207 0 0 0 .116-.048.326.326 0 0 0 .077-.116c.022-.051.046-.119.072-.202l.318-1.071h2.306l.327 1.051c.026.09.051.16.077.213a.395.395 0 0 0 .087.12c.031.028.07.047.114.053h.002c.045.006.103.01.173.01h.897c.18 0 .27-.074.27-.223a.59.59 0 0 0-.005-.09.878.878 0 0 0-.036-.108l.003.006zm-.994 2.467h-.646c-.168 0-.279.024-.333.072-.055.049-.082.147-.082.295v3.638l-1.91-3.647c-.076-.155-.152-.253-.226-.295-.074-.041-.204-.063-.39-.063h-.599c-.167 0-.278.025-.332.073-.055.048-.082.147-.082.294v6.138c0 .148.025.246.077.294.052.048.16.072.328.072h.656c.167 0 .278-.024.332-.072.055-.048.082-.146.082-.294v-3.648l1.91 3.657c.077.155.152.253.227.295.073.042.204.062.39.062h.598c.167 0 .278-.024.333-.072.054-.048.082-.146.082-.294v-6.138c0-.148-.028-.246-.082-.294-.055-.048-.166-.073-.333-.073zm3.203-.581l1.665 1.665v8.385H1.505V14.11l1.663-1.664a.63.63 0 0 0 0-.89L1.504 9.891V1.505h20.991v8.384l-1.665 1.666a.63.63 0 0 0 0 .89zM24 0H0v10.613L1.387 12 0 13.387V24h24V13.387L22.613 12 24 10.613zM10.67 18.469H7.96l2.855-4.014a.67.67 0 0 0 .087-.155.425.425 0 0 0 .019-.135v-.772c0-.148-.028-.246-.082-.294-.055-.048-.166-.073-.334-.073H6.382c-.149 0-.245.028-.29.082-.045.055-.068.169-.068.343v.58c0 .172.023.287.068.341.045.055.141.083.29.083h2.545L6.11 18.469a.438.438 0 0 0-.107.27v.792c0 .148.027.245.082.294.055.048.167.072.334.072h4.25c.148 0 .245-.027.29-.081.045-.055.068-.17.068-.344v-.579c0-.173-.023-.287-.068-.342-.045-.055-.142-.082-.29-.082zM9.408 8.233c0 .264-.017.484-.052.661-.036.177-.093.32-.174.43a.648.648 0 0 1-.318.231 1.523 1.523 0 0 1-.487.068h-.79v-4.17h.79c.366 0 .63.11.79.324.16.215.241.571.241 1.067v1.389zm1.38-2.789c-.225-.457-.533-.795-.921-1.013-.39-.219-.88-.328-1.47-.328H6.418c-.167 0-.278.024-.333.072-.054.049-.082.147-.082.294v6.138c0 .148.028.246.082.295.055.048.166.072.333.072h2.218c1.048 0 1.765-.447 2.15-1.342.09-.205.153-.413.188-.622a4.91 4.91 0 0 0 .054-.796V6.911c0-.367-.018-.656-.054-.868a2.2 2.2 0 0 0-.193-.612l.006.013z"}, "roku": {"t": "Roku", "p": "M16.34 9.853l-2.254 2.254v-2.26H12.13v5.744h1.957v-2.33l2.353 2.33h2.46l-2.988-2.99 2.477-2.476v3.411c0 1.133.679 2.177 2.393 2.177.815 0 1.56-.462 1.922-.88l.88.759H24v-5.74h-1.951v3.718c-.22.384-.528.627-1.002.627-.482 0-.703-.286-.703-1.198V9.853zm-4.591 2.869A3.004 3.004 0 1 1 8.738 9.73a2.997 2.997 0 0 1 3.011 2.99m-3.011-1.57c-.518 0-.956.704-.956 1.572 0 .867.438 1.57.956 1.57.528 0 .968-.702.968-1.57 0-.869-.438-1.572-.968-1.572zm-2.206 4.447H4.313L2.55 13.153h-.594v2.44H0V8.26h2.8c1.616 0 2.935 1.1 2.935 2.45 0 .826-.505 1.562-1.273 2.013l2.07 2.875m-2.75-4.888A1.226 1.226 0 0 0 2.56 9.478h-.604v2.453h.605a1.225 1.225 0 0 0 1.22-1.221Z"}, "mlb": {"t": "MLB", "p": "M22.003 5.53a1.988 1.988 0 011.99 1.827l.007.177v8.927a2.007 2.007 0 01-1.848 2.002l-.15.006H2.002a2.003 2.003 0 01-1.42-.586 1.979 1.979 0 01-.575-1.245L0 16.46V7.535a1.994 1.994 0 01.583-1.427 2.016 2.016 0 011.242-.57l.176-.007h20.002zm-7.5.703H2.001a1.312 1.312 0 00-.926.375 1.299 1.299 0 00-.374.926v8.927a1.282 1.282 0 00.374.922c.246.245.579.383.926.384h8.116a92.275 92.275 0 00-.495-.843H8.66c0-2.402.812-3.73 1.784-3.995.133-.024.07-.68-.1-.88h-.561c-.09 0-.038-.169-.038-.169l.456-.972-.062-.266H8.455l1.383-.967c.064-2.55 2.68-2.748 4.255-1.686.937.62 1.008 1.849.937 2.698-.012.054-.244.018-.244.018s-.16.937.257.937h1.838c.749-.03 1.472.478 1.472.478l.176-.643-4.026-5.244zm7.5 0h-5.59l3.207 5.36.296.038.187.245v.229l.202.041.188.255v.221l.21.037.211.23v.51c.252.228.536.418.843.563.283.108.315.562.486.803.213.352.505.493.444.69-.143.526-.682 1.414-1.184 1.456h-1.986v.85h2.488a1.3 1.3 0 001.294-1.311V7.534h-.002a1.285 1.285 0 00-1.294-1.3zM4.022 14.404a.888.888 0 01-.638 1.513.879.879 0 01-.88-.888.888.888 0 011.518-.625z"}, "nba": {"t": "NBA", "p": "M9.19 0a2.486 2.486 0 0 0-2.485 2.484v19.029A2.488 2.488 0 0 0 9.19 24h5.615a2.493 2.493 0 0 0 2.49-2.487V2.484A2.488 2.488 0 0 0 14.81 0zm0 .584h3.21c-.62.237-.707.508-.73 1.366-.105.01-.325-.087-.25.434 0 0 .043.346.18.286-.133.918.023.99-.93 1.031l-.047.067c-.95.093-1.25-.027-2.05 1.603 0 0-.207.505-.268.714-.197.415-.674 1.328-.819 1.919-.046.2-.14.264-.01.553.185.417-.124.527.95.496V9.3s-.286.247-.346.398c-.061.147-.226.89-.22 1.237.019.917.767 1.683.992 2.597l.492.07c.282.634 1.495 2.355 1.743 2.582.057.159.365.355.545.551.149.141 1.025 1.1 2.054 1.692-.007-.001.164.344.249.618-.342.275.32.777.52 1.609.012.107-.19.222.114.495-.022 1.256-.402 1.918.241 2.266H9.191a1.9 1.9 0 0 1-1.9-1.901V2.486a1.9 1.9 0 0 1 1.9-1.902zm3.804.002h1.815a1.9 1.9 0 0 1 1.897 1.898v9.193a1.653 1.653 0 0 0-.22-.397c0-.255-.272-.249-.346-.344-.07-.081.067-.128-.407-.235-.09-.05-.158-.747-.158-.747-.07-.447-.229-.754-.467-1.227-.12-.243-.177-1.001-.305-1.386.071-1.767-.493-2.28-.95-2.569-.174-.11-.262-.191-.433-.29l-.005-.082c-.133-.126-.402-.264-.623-.362-.068-.07-.037-.22.01-.276.15-.02.348-.356.513-.703.129.009.174-.118.214-.19.138-.222.288-.413.096-.542.435-.777.154-1.301-.08-1.321-.095-.195-.26-.316-.551-.42zm.551 6.338c.06.319.34 1.929.456 2.187.123.259.535 1.05.73 1.54a1.69 1.69 0 0 0-1.294 1.646 1.692 1.692 0 0 0 1.693 1.691 1.692 1.692 0 0 0 1.576-1.066v8.59a1.887 1.887 0 0 1-1.598 1.877h-.017c.833-.502.319-1.46.16-2.022-.012-.033.014-.074.026-.1.045-.08-.045-.257-.045-.257-.098-.09-.127-.561-.182-.772-.089-.358.157-.971.157-1.18 0-.206-.156-.491-.445-.858-.069-.078-.276-1.86-.462-2.313-.258-.623-.339-.526-.64-1.266-.24-.525-.055-1.295-.59-3.085.005.006.12-.113.12-.113s-.422-1.55-.561-1.975c-.14-.426-.385-.456-.385-.456s.002-.172.012-.216c.02-.07.516-1.367.558-1.407.001-.03.717-.514.731-.445Z"}, "nhl": {"t": "NHL", "p": "M5.455 0 4.61 2.314c-.262.72-.693 1.172-1.277 1.344l-1.914.565.812 1.843c.376.851.567 1.738.567 2.64 0 2.49-1.272 3.06-1.272 5.827 0 3.988 3.083 6.597 5.948 7.334 1.448.353 1.886.375 3.193.697L12 24l1.334-1.436c1.308-.322 1.744-.344 3.191-.697 2.865-.737 5.95-3.346 5.95-7.334 0-2.767-1.272-3.336-1.272-5.828 0-.9.191-1.788.567-2.639l.812-1.843-1.914-.565c-.585-.172-1.014-.624-1.277-1.344L18.545 0l-1.887 1.563c-.5.414-1.006.623-1.506.623-.668 0-1.429-.326-1.937-.829L12 .157l-1.215 1.2c-.508.503-1.269.829-1.937.829-.5 0-1.006-.21-1.506-.623L5.455 0zm.14.523 1.546 1.28c.508.42 1.09.697 1.707.697.827 0 1.646-.414 2.158-.92L12 .596l.996.984c.512.506 1.33.92 2.156.92.617 0 1.199-.276 1.707-.697l1.545-1.28.694 1.899c.298.817.796 1.335 1.48 1.537l1.572.463-.668 1.517a6.856 6.856 0 0 0-.591 2.766c0 2.591 1.271 3.108 1.271 5.828 0 3.643-2.711 6.257-5.713 7.03-1.484.375-2.177.413-3.283.722C13.022 22.436 12 23.54 12 23.54s-1.022-1.103-1.166-1.254c-1.106-.31-1.797-.347-3.281-.723-3.003-.772-5.715-3.386-5.715-7.029 0-2.72 1.271-3.237 1.271-5.828a6.87 6.87 0 0 0-.591-2.766L1.85 4.422l1.572-.463c.685-.202 1.183-.72 1.482-1.537L5.596.523zM12 1.607s-1.25 1.616-3.152 1.616c-1.475 0-2.93-1.498-2.93-1.498-.658 2.949-3.084 3.16-3.084 3.16s.988 1.746.988 3.814c0 2.654-1.27 3.406-1.27 5.834 0 2.675 1.833 5.482 5.178 6.328 1.59.402 2.687.504 3.495.795.103.097.775.826.775.826s.672-.729.775-.826c.808-.291 1.905-.393 3.495-.795 3.344-.846 5.177-3.653 5.177-6.328 0-2.428-1.267-3.18-1.267-5.834 0-2.068.986-3.814.986-3.814s-2.426-.211-3.084-3.16c0 0-1.455 1.498-2.93 1.498C13.251 3.223 12 1.607 12 1.607zm0 1.01s1.258 1.33 3.152 1.33c1.512 0 2.608-1.021 2.608-1.021.769 2.09 2.42 2.422 2.42 2.422s-.715 1.459-.715 3.351c0 2.809 1.27 3.623 1.27 5.834 0 3.091-2.41 5.058-4.643 5.625-1.769.45-2.925.5-3.701.875 0 0-.284.258-.391.377-.107-.119-.389-.377-.389-.377-.776-.375-1.934-.426-3.703-.875-2.233-.567-4.642-2.534-4.642-5.625 0-2.211 1.27-3.025 1.27-5.834 0-1.892-.716-3.351-.716-3.351s1.651-.333 2.42-2.422c0 0 1.096 1.021 2.608 1.021 1.894 0 3.152-1.33 3.152-1.33zm0 1.06c-.632.465-1.737 1.08-3.152 1.08-.934 0-1.729-.315-2.29-.628A4.515 4.515 0 0 1 4.862 5.79c.224.67.485 1.708.485 2.908 0 2.313-.79 3.396-1.123 4.705l11.582-8.697c-.209.033-.427.05-.653.05-1.414 0-2.52-.615-3.152-1.08zm5.674.805L4.08 14.69c.065 2.008 1.362 3.472 2.844 4.233l11.828-8.883c-.061-.4-.098-.84-.098-1.34 0-1.2.26-2.237.485-2.908a4.438 4.438 0 0 1-1.465-1.309zm-1.666 2.153v3.398l1.8-1.351s-.06.433 0 1.164l-2.822 2.12V8.304c0-.518-.494-.532-.494-.532l1.516-1.136zm-1.871 1.404v4.565l-.975.73v-1.668l-1.121.842v1.67l-1.023.767v-3.662c0-.518-.495-.531-.495-.531l1.518-1.139V11.3l1.121-.842V8.77l.975-.73zm4.838 3.012L7.949 19.33c.053.014.105.029.158.042 1.401.357 3.116.54 3.633.836.117.085.26.236.26.236s.143-.15.26-.236c.517-.296 2.232-.48 3.633-.836 1.941-.493 4.03-2.216 4.03-4.84 0-1.307-.573-2.168-.948-3.482zm-8.852.002v4.564l-1.053.791-1.133-1.738v2.59l-.996.746v-3.662c0-.518-.494-.531-.494-.531l1.41-1.06L9.13 14.7v-2.898l.994-.748zm10.346 9.799a.818.818 0 1 0 0 1.637.818.818 0 0 0 0-1.637zm0 .175a.643.643 0 1 1 0 1.285.643.643 0 0 1 0-1.285zm-.336.176v.934h.176v-.38h.125l.177.38h.194l-.184-.395a.276.276 0 0 0 .184-.262.277.277 0 0 0-.278-.277h-.394zm.176.176h.218a.101.101 0 1 1 0 .203h-.218v-.203z"}};
  const ALIAS = { "cbs": "cbs", "nbc": "nbc", "fox": "fox", "paramount+": "paramountplus", "paramount plus": "paramountplus", "max": "max", "hbo max": "max", "hbo": "hbo", "youtube tv": "youtubetv", "youtube": "youtube", "apple tv": "appletv", "apple tv+": "appletv", "netflix": "netflix", "fubo": "fubo", "fubo sports": "fubo", "dazn": "dazn", "roku channel": "roku", "the roku channel": "roku", "mlb.tv": "mlb", "nba league pass": "nba", "nhl.tv": "nhl" };
  const KNOWN = new Set(Object.keys(ALIAS).concat([
    "espn", "espn2", "espnu", "espnews", "espn+", "espn deportes", "abc", "cbssn", "cbs sports network", "cbs sports", "nbcsn", "nbc sports", "peacock", "fs1", "fs2", "fox sports 1", "fox sports 2", "fox deportes",
    "tnt", "tbs", "trutv", "tnt sports", "usa", "usa network", "nfl network", "nfl+", "nba tv", "mlb network", "nhl network", "prime video", "amazon prime video", "amazon", "mls season pass", "nfl sunday ticket",
    "golf channel", "golf", "sec network", "secn", "acc network", "accn", "big ten network", "btn", "pac-12 network", "longhorn network", "telemundo", "universo", "univision", "unimás", "unimas", "tudn",
    "bein sports", "the cw", "cw", "ion", "msg", "yes", "nesn", "sny", "marquee", "altitude", "monumental", "root sports", "space city home network", "chicago sports network", "espn+/hulu", "disney+", "hulu", "tennis channel", "nbc sports chicago", "kingdom"
  ]));
  const isChannel = (t) => KNOWN.has(t) || /^(bally sports|fanduel sports|fanduel sn|nbc sports |spectrum sportsnet|root sports|fox sports )/.test(t);
  const svg = (k) => `<svg viewBox="0 0 24 24" role="img" aria-label="${ICONS[k].t}"><title>${ICONS[k].t}</title><path d="${ICONS[k].p}"/></svg>`;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const render = (tokens) => tokens.map((t) => { const k = ALIAS[norm(t)]; return k && ICONS[k] ? svg(k) : `<b title="${esc(t)}">${esc(t)}</b>`; }).join("");
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "OPTION", "SELECT", "TITLE"]);
  const scan = (root) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (SKIP.has(n.parentNode?.nodeName) || n.parentNode?.closest?.(".pl-tv,[contenteditable]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const hits = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const raw = n.nodeValue; if (!raw || raw.length > 90) continue;
      const m = /^(\s*(?:·\s*)?)(.+?)\s*$/.exec(raw); if (!m) continue;
      const tokens = m[2].split(/\s*,\s*|\s*\/\s*(?=[A-Z])/).filter(Boolean);
      if (tokens.length && tokens.length <= 6 && tokens.every((t) => isChannel(norm(t)))) hits.push([n, m[1], tokens]);
    }
    for (const [n, lead, tokens] of hits) {
      const span = document.createElement("span"); span.className = "pl-tv"; span.setAttribute("aria-label", "On " + tokens.join(", "));
      span.innerHTML = render(tokens);
      if (lead.trim()) n.parentNode.insertBefore(document.createTextNode(lead), n);
      n.parentNode.replaceChild(span, n);
    }
  };
  let queued = false;
  // Screens that only fill with paid multi-sportsbook odds feeds are removed from the website, so every screen shown has data.
  // One scanner: the app's own odds screens (EV+ against a single sportsbook, odds screen, calculator, its scanner) are
  // hidden here; the Market Scanner button opens the website's scanner, which shows where every fair price comes from.
  const HIDE_LIVE = new Set(["boosts", "arbitrage", "middle bets", "keys", "ev+", "odds screen", "calculator", "advanced scanner"]);
  const hideEmpty = () => {
    if (!document.querySelector(".pv-side")) return;
    document.querySelectorAll(".pv-side button, #pl-tabs button").forEach((b) => { const t = norm(b.innerText.replace(/\s*\d+\s*$/, "")); if (HIDE_LIVE.has(t) && !b.dataset.plExt) b.style.display = "none"; });
    document.querySelectorAll(".pv-status > *").forEach((el) => { if (/no odds key/i.test(el.innerText ?? "")) el.style.display = "none"; });
  };
  // Scan only changed branches after initial render, coalescing nested updates.
  const dirty = new Set();
  const run = () => {
    queued = false;
    const roots = [...dirty].filter(el => {
      if (!el.isConnected) return false;
      for (let p = el.parentElement; p; p = p.parentElement) if (dirty.has(p)) return false;
      return true;
    });
    dirty.clear();
    try { hideEmpty(); for (const root of roots) scan(root); } catch (e) { console.warn("site add-ons", e); }
  };
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "characterData") dirty.add(record.target.parentElement || document.body);
      for (const node of record.addedNodes) {
        if (node.nodeType === 1) dirty.add(node);
        else if (node.nodeType === 3 && node.parentElement) dirty.add(node.parentElement);
      }
    }
    if (dirty.size && !queued) { queued = true; requestAnimationFrame(run); }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  document.addEventListener("DOMContentLoaded", () => { dirty.add(document.body); run(); });
  // Daily Top Picks sheets are 1080 wide; on the website they shrink to fit the screen instead of being cropped.
  if (embedded) {
    const fit = () => document.querySelectorAll(".daily-wrap").forEach((w) => { for (const c of w.children) { c.style.zoom = ""; if (window.innerWidth <= 860 && c.matches(".daily-card:not(.sheet)")) continue; const nat = c.offsetWidth; if (nat) c.style.zoom = String(Math.min(1, w.clientWidth / nat)); } });
    let q = false; const later = () => { if (!q) { q = true; setTimeout(() => { q = false; fit(); }, 150); } };
    new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener("resize", later);
  }
  // The website does not show data-provider status labels ("ESPN (public site API) · fetched 15s ago").
  {
    const RX = /ESPN\s*\(public[^)]*API\)|ESPN[^\n]{0,20}\bAPI\b/i;
    const hideApi = () => {
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; const hits = [];
      while ((n = tw.nextNode())) if (RX.test(n.nodeValue)) hits.push(n);
      // When loading failed, an empty list is not "no teams": say the list will fill in once data loads.
      if (document.querySelector(".notice.neg")) { const tw2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let m; while ((m = tw2.nextNode())) if (/^No (teams|players|games)( available)? for this league\.?$/i.test(m.nodeValue.trim())) m.nodeValue = "Nothing to show until the data loads."; }
      for (const t of hits) { const el = t.parentElement; if (!el || el.closest("script,style")) continue;
        // Inside an error box, keep the message but say it in plain words instead of hiding it (an empty red box helps nobody).
        if (el.closest(".notice.neg")) { const why = (t.nodeValue.replace(RX, "").replace(/^[\s:·-]+/, "").trim()); t.nodeValue = `Sports data didn't load${why ? ` (${why})` : ""}. Check your connection and try again in a moment.`; continue; }
        if (el.childNodes.length === 1) el.style.display = "none"; else t.nodeValue = t.nodeValue.replace(RX, "").replace(/^\s*·\s*|\s*·\s*$/g, ""); }
    };
    let q = false; const later = () => { if (!q) { q = true; setTimeout(() => { q = false; if (document.body) hideApi(); }, 200); } };
    new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }
  // Daily Top Picks: once a game is final, each saved pick shows a check (hit) or an X (missed). The grades come from the
  // engine's own pick record (picks are locked when the first game starts, then graded from the final score / box score).
  // Nothing is marked before a game is final.
  if (embedded) {
    const read = () => { for (const k of ["pl.record.main", "pl.record"]) { try { const s = JSON.parse(localStorage.getItem(k) || "null"); if (s?.days) return s; } catch {} } return null; };
    const nk = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
    const STAT = (t) => /rebound/i.test(t) ? "REB" : /playmak|assist/i.test(t) ? "AST" : /three|3/i.test(t) ? "3PM" : "PTS";
    const badge = (host, p, target) => {
      let b = host.querySelector(":scope > .pl-grade");
      const r = p?.result, live = !r && p?.live && p.live.state === "in";
      if (!r && !live) { b?.remove(); return; }
      const kind = r || "live", key = kind + "|" + (p.actual || p.live?.score || "");
      if (b?.dataset.k === key) return;
      if (!b) { b = document.createElement("div"); b.className = "pl-grade"; host.append(b); }
      b.dataset.k = key; b.className = "pl-grade " + kind;
      const word = { win: "Hit", loss: "Missed", push: "Push", void: "No action", live: "Live" }[kind];
      const mark = { win: "✓", loss: "✕", push: "=", void: "–", live: "●" }[kind];
      const detail = r ? [target, p.actual].filter(Boolean).join(" · final ") : (p.live.score || p.live.detail || "");
      b.setAttribute("role", "img"); b.setAttribute("aria-label", `${word}${detail ? ": " + detail : ""}`);
      b.innerHTML = `<span class="m" aria-hidden="true">${mark}</span><span class="t"><b>${word}</b>${detail ? `<i>${detail.replace(/</g, "&lt;")}</i>` : ""}</span>`;
    };
    const grade = () => {
      const card = document.querySelector(".daily-card"); if (!card) return;
      const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(card.querySelector(".dc-date")?.textContent || ""); if (!m) return;
      const day = read()?.days?.[m[3] + m[1] + m[2]];
      card.classList.toggle("pl-locked", !!day);
      if (!day) { card.querySelectorAll(".pl-grade").forEach((x) => x.remove()); return; }
      for (const row of card.querySelectorAll(".dc-team")) { const name = nk(row.querySelector(".dc-name")?.textContent); badge(row, (day.teams || []).find((t) => nk(t.pick) === name), "to win"); }
      const players = day.players || {};
      const find = (stat, name) => (players[stat] || []).find((x) => nk(x.name) === nk(name));
      for (const c of card.querySelectorAll(".dc-player")) { const p = find("PTS", c.querySelector(".dc-pname")?.textContent); badge(c, p, p?.hitRate ? `${p.hitRate.line}+ PTS` : ""); }
      for (const row of card.querySelectorAll(".dc-mini")) {
        const stat = STAT(row.parentElement?.querySelector(".dc-sec")?.textContent || "");
        const name = [...row.querySelectorAll("b,strong,div")].map((x) => x.firstChild?.nodeType === 3 ? x.firstChild.nodeValue.trim() : "").find(Boolean);
        const p = find(stat, name); badge(row, p, p?.hitRate ? `${p.hitRate.line}+ ${stat}` : "");
      }
    };
    window.__plGrade = grade;
    let q = false; const later = () => { if (!q) { q = true; setTimeout(() => { q = false; try { grade(); } catch (err) { console.error("PickLabs grade marks", err); } }, 250); } };
    new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
    setInterval(later, 60000);
  }
  // Faster pictures: ESPN photos and logos are requested at the size they are shown (through ESPN's own image resizer)
  // instead of full size — a logo drops from about 16 KB to 3 KB, a player photo by far more.
  {
    const RX = /^https:\/\/a\.espncdn\.com(\/i\/[^?#]+\.(?:png|jpg|jpeg))(?:[?#].*)?$/i;
    const shrink = (img) => {
      const u = img.getAttribute("src"); const m = u && RX.exec(u); if (!m) return;
      const shown = Math.max(img.width || 0, Number(img.getAttribute("width")) || 0, img.clientWidth || 0) || 96;
      const w = Math.min(600, Math.max(48, Math.ceil((shown * 2) / 40) * 40));
      const h = /\/headshots\//.test(m[1]) ? Math.round(w * 0.727) : w;
      if (!img.hasAttribute("loading")) img.loading = "lazy";
      img.decoding = "async";
      img.src = `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${w}&h=${h}`;
    };
    const walk = (n) => { if (n.nodeType !== 1) return; if (n.tagName === "IMG") shrink(n); else n.querySelectorAll?.("img").forEach(shrink); };
    new MutationObserver((ms) => { for (const m of ms) { if (m.type === "attributes") shrink(m.target); else m.addedNodes.forEach(walk); } })
      .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    document.querySelectorAll("img").forEach(shrink);
  }
  // Daily Top Picks → "Results": on the website this opens a panel with every locked day, its picks and their marks.
  if (embedded) {
    const read = () => { for (const k of ["pl.record.main", "pl.record"]) { try { const s = JSON.parse(localStorage.getItem(k) || "null"); if (s?.days) return s; } catch {} } return { days: {} }; };
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const MARK = { win: ["✓", "Hit"], loss: ["✕", "Missed"], push: ["=", "Push"], void: ["–", "No action"] };
    const show = () => {
      document.querySelector(".pl-results")?.remove();
      const days = Object.values(read().days || {}).sort((a, b) => String(b.day).localeCompare(String(a.day)));
      const wrap = document.createElement("div"); wrap.className = "pl-results"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", "Daily picks results");
      let w = 0, l = 0;
      const body = days.map((d) => {
        const picks = [...(d.teams || []).map((t) => ({ label: `${t.pick} to win`, p: t })), ...Object.entries(d.players || {}).flatMap(([stat, arr]) => (arr || []).map((p) => ({ label: `${p.name} ${p.hitRate?.line ?? ""}+ ${stat}`, p })))];
        let dw = 0, dl = 0;
        const rows = picks.map(({ label, p }) => { if (p.result === "win") dw++; if (p.result === "loss") dl++; const m = MARK[p.result]; return `<li class="${p.result || "open"}"><span class="m" aria-hidden="true">${m ? m[0] : "…"}</span><span><b>${esc(label)}</b><i>${m ? m[1] : "Not final yet"}${p.actual ? " · " + esc(p.actual) : ""}</i></span></li>`; }).join("");
        w += dw; l += dl;
        const ds = String(d.day); const date = `${ds.slice(4, 6)}/${ds.slice(6, 8)}/${ds.slice(0, 4)}`;
        return `<section><h3>${date} <em>${dw}-${dl}</em></h3><ul>${rows}</ul></section>`;
      }).join("");
      wrap.innerHTML = `<div class="box"><header><h2>Daily picks results</h2><button type="button" class="x" aria-label="Close results">Close</button></header>
        <p class="sum">${days.length ? `Record so far: <b>${w}-${l}</b> over ${days.length} day${days.length === 1 ? "" : "s"}. A day is saved when its first game starts, and each pick is marked when its game is final.` : "No results yet. A day's picks are saved when its first game starts (this page has to be open before then), and each pick gets a check or an X when its game is final."}</p>${body}</div>`;
      const close = () => wrap.remove();
      wrap.addEventListener("click", (ev) => { if (ev.target === wrap || ev.target.closest(".x")) close(); });
      wrap.addEventListener("keydown", (ev) => { if (ev.key === "Escape") close(); });
      document.body.append(wrap); wrap.querySelector(".x").focus();
    };
    document.addEventListener("click", (ev) => {
      const b = ev.target.closest?.("button"); if (!b || b.closest(".pl-results")) return;
      if (/^\s*✓?\s*results\s*$/i.test(b.textContent || "") || /^results$/i.test((b.innerText || "").trim())) { ev.preventDefault(); ev.stopImmediatePropagation(); show(); }
    }, true);
  }
  // Website on phones and tablets: no bottom tab bar; the three-line menu button sits at the top, left of the logo.
  if (location.pathname.includes("/live/")) {
    const moveMenu = () => {
      const bar = document.getElementById("pl-bar"), menu = document.getElementById("pl-menu");
      if (!bar || !menu) return false;
      if (menu.parentElement !== bar) {
        menu.setAttribute("aria-label", "Open menu");
        menu.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';
        menu.classList.add("pl-burger"); bar.prepend(menu);
      }
      return true;
    };
    if (!moveMenu()) { const t = setInterval(() => { if (moveMenu()) clearInterval(t); }, 200); setTimeout(() => clearInterval(t), 15000); }
  }
})();
