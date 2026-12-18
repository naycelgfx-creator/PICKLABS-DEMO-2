"use strict";
// Quick downloads on the website's Daily Top Picks page (picklabs.bet).
// Every picture here is made by the page's own sheet exporter, so it has the original Daily Top Picks layout and
// theme. This file only presses the exporter's buttons for you, and for two extra sheets (the free pick and the
// player projections) it shows just that part of the Top picks sheet while the exporter takes its picture.
(() => {
  const css = document.createElement("style");
  css.textContent = `
html.pl-v-free .daily-card>.dc-team~.dc-team,html.pl-v-free .daily-card>.dc-team~.dc-sec,html.pl-v-free .daily-card>.dc-grid3,html.pl-v-free .daily-card>.dc-two{display:none!important}
html.pl-v-free .daily-card>.dc-head+.dc-sec{visibility:hidden!important;position:relative}html.pl-v-free .daily-card>.dc-head+.dc-sec .bar{visibility:visible!important}html.pl-v-free .daily-card>.dc-head+.dc-sec::after{content:"FREE PICK OF THE DAY";visibility:visible;position:absolute;left:46px;top:0;white-space:nowrap}
html.pl-v-props .daily-card>.dc-team,html.pl-v-props .daily-card>.dc-head+.dc-sec{display:none!important}
html.pl-embed .dp-export.pl-quick{display:flex!important}
.pl-quick h3{margin:0;font-size:12px;letter-spacing:.14em;font-weight:800;text-transform:uppercase;opacity:.75}
.pl-quick .pl-q-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pl-quick .pl-q-msg{margin:0;min-height:18px;font-size:13px;opacity:.85}
.pl-quick button[aria-pressed="true"]{outline:2px solid #a3fe00;outline-offset:-2px}`;
  document.head.append(css);

  const KNOWN = ["This page", "All Top picks", "Choose sports", "Everything", "PDF", "PNG", "JPEG"];
  const box = () => document.querySelector(".dp-export:not(.pl-quick)");
  const btn = (t) => [...(box()?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim() === t);
  const saveBtn = () => box()?.querySelector("button.primary");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const building = () => /building/i.test(document.querySelector(".dp-sports")?.textContent ?? "");
  let fmt = "PNG", busy = false, note = () => undefined;

  /** Runs the page's own exporter once. `variant` shows only part of the Top picks sheet; `rename` renames the files. */
  async function run(scope, { variant, rename, pick } = {}) {
    const P = HTMLAnchorElement.prototype, orig = P.click; let saved = 0;
    const was = [...box().querySelectorAll("button.on")].map((b) => b.textContent.trim()).filter((t) => KNOWN.includes(t));
    try {
      if (variant) { [...(document.querySelector(".dp-sports")?.querySelectorAll("button") ?? [])].find((b) => /^top picks/i.test(b.textContent.trim()))?.click(); await sleep(350); document.querySelector(".dp-pages button")?.click(); await sleep(350); document.documentElement.classList.add(`pl-v-${variant}`); }
      btn(scope)?.click(); await sleep(250); btn(fmt)?.click(); await sleep(250);
      if (pick) { await pick(); await sleep(250); }
      const s = saveBtn(), n = Number((s?.textContent.match(/Save (\d+)/) ?? [])[1] ?? 0);
      if (!s || !n) throw new Error(scope === "Choose sports" ? "there are no sport sheets to save yet" : "there is nothing to save yet");
      P.click = function (...a) { if (this.download) { saved++; if (rename) this.download = rename(this.download, saved); } return orig.apply(this, a); };
      s.click(); await sleep(400);
      for (let i = 0; i < 1500; i++) { const b = saveBtn(); if (b && !b.disabled && !/saving/i.test(b.textContent)) break; await sleep(400); }
      await sleep(300); return saved;
    } finally {
      P.click = orig; if (variant) document.documentElement.classList.remove(`pl-v-${variant}`);
      for (const t of was) btn(t)?.click();
    }
  }
  const named = (label) => (old) => old.replace(/Daily-Top-Picks/i, label).replace(/-top(\.\w+)$/i, "$1");
  const free = () => run("This page", { variant: "free", rename: named("Free-Pick") });
  const props = () => run("This page", { variant: "props", rename: named("Player-Projections") });
  const vip = () => run("All Top picks", { rename: (old) => old.replace(/Daily-Top-Picks/i, "VIP-Full-Card") });
  const tabs = () => [...(document.querySelector(".dp-sports")?.querySelectorAll("button") ?? [])];
  /** One sheet per sport: each sport's first page (its team picks), saved with the page's own exporter. */
  async function sports() {
    const labels = tabs().map((b) => b.textContent.trim()).filter((t) => !/^top picks/i.test(t));
    if (!labels.length) throw new Error("there are no sport sheets to save yet");
    let n = 0;
    try {
      for (const [i, label] of labels.entries()) {
        const b = tabs().find((x) => x.textContent.trim() === label); if (!b) continue;
        note(`Saving ${label.replace(/\d+$/, "")} (${i + 1} of ${labels.length})…`);
        b.click(); await sleep(600); document.querySelector(".dp-pages button")?.click(); await sleep(600);
        n += await run("This page").catch(() => 0);
      }
    } finally { tabs().find((x) => /^top picks/i.test(x.textContent.trim()))?.click(); await sleep(400); }
    return n;
  }
  const everything = async () => { note("Saving the free pick…"); let n = await free(); note("Saving the VIP full card…"); n += await vip(); note("Saving the player projections…"); n += await props(); return n + await sports(); };

  function panel() {
    const el = document.createElement("section"); el.className = "dp-export pl-quick"; el.setAttribute("aria-label", "Quick downloads");
    el.innerHTML = `<h3>Quick downloads</h3>
      <div class="pl-q-row" role="group" aria-label="File type"><button type="button" class="btn sm" data-f="PNG" aria-pressed="true">PNG</button><button type="button" class="btn sm" data-f="JPEG" aria-pressed="false">JPEG</button></div>
      <div class="pl-q-row"><button type="button" class="btn primary" data-a="all">Download all picks</button><button type="button" class="btn sm" data-a="free">Free pick</button><button type="button" class="btn sm" data-a="vip">VIP full card</button><button type="button" class="btn sm" data-a="sports">Today by sport</button><button type="button" class="btn sm" data-a="props">Player projections</button></div>
      <p class="pl-q-msg" role="status" aria-live="polite">Saves pictures of today's sheets in the Daily Top Picks design, one file per sheet, at 3× resolution. Download all picks saves the free pick, the VIP full card, the player projections and one sheet for every sport.</p>`;
    const msg = el.querySelector(".pl-q-msg");
    el.addEventListener("click", async (e) => {
      const f = e.target.closest("[data-f]"); if (f) { fmt = f.dataset.f; el.querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", String(b === f))); return; }
      const a = e.target.closest("[data-a]"); if (!a || busy) return;
      const act = a.dataset.a, wait = building() && (act === "all" || act === "sports");
      busy = true; el.querySelectorAll("[data-a]").forEach((b) => { b.disabled = true; });
      msg.textContent = `Making the ${fmt} files. Your browser may ask to allow several downloads; choose Allow.`;
      note = (t) => { msg.textContent = `${t} Your browser may ask to allow several downloads; choose Allow.`; };
      try {
        const n = await ({ all: everything, free, vip, sports, props })[act]();
        msg.textContent = `Saved ${n} ${fmt} file${n === 1 ? "" : "s"} to your Downloads folder.${wait ? " The sport sheets were still being built, so some sports may be missing. Press it again in a minute to get the rest." : ""}`;
      } catch (err) { msg.textContent = `Couldn't save: ${err.message}.${building() ? " The sport sheets are still being built; try again in a minute." : ""}`; }
      finally { busy = false; el.querySelectorAll("[data-a]").forEach((b) => { b.disabled = false; }); }
    });
    return el;
  }
  setInterval(() => { const ex = box(); if (ex && !ex.parentElement.querySelector(":scope > .pl-quick")) ex.after(panel()); }, 1500);
})();
