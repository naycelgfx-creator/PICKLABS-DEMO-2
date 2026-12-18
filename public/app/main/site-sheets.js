"use strict";
// "Download today's sheet" on the website's Daily Top Picks page (picklabs.bet).
// Draws the free pick, the VIP card, today by sport and the player projections as a PNG or JPEG in this browser,
// from the same daily card the page shows. Needs sheets.js (window.PLSheets). Nothing is uploaded anywhere.
(() => {
  const Sh = window.PLSheets; if (!Sh) return;
  const NAME = { nba: "NBA", wnba: "WNBA", nhl: "NHL", nfl: "NFL", mlb: "MLB", ncaaf: "NCAA Football", ncaamb: "NCAA Men's Basketball", ncaawb: "NCAA Women's Basketball", epl: "Premier League", ucl: "Champions League", laliga: "LaLiga", bundesliga: "Bundesliga", seriea: "Serie A", ligue1: "Ligue 1", mls: "MLS", ligamx: "Liga MX" };
  const SHORT = { ncaaf: "NCAAF", ncaamb: "NCAAM", ncaawb: "NCAAW" };
  const STAT = { PTS: "Points", REB: "Rebounds", AST: "Assists", "3PM": "3-pointers" };
  const short = (id) => SHORT[id] ?? String(NAME[id] ?? id).toUpperCase();
  const pct = (p) => `${Math.round(p * 100)}%`;
  const ml = (n) => (n === undefined || n === null || !Number.isFinite(Number(n)) ? "–" : `${n > 0 ? "+" : ""}${Math.round(n)}`);
  const clock = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? "" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
  const niceDay = (d) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  const why = (f) => String(typeof f === "string" ? f : f?.text ?? f?.label ?? "").replace(/^PickLabs engine [^:]+:\s*/, "").split(/;\s+/)[0].replace(/\s*\[[^\]]+\]\s*\.?$/, "");
  const unwrap = (r) => (r && typeof r === "object" && "ok" in r ? (r.ok ? r.data : null) : r);
  let kind = "free", fmt = "png", note = () => undefined;
  const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timed out")), ms))]);

  async function sports(day, card) {
    const out = [];
    await Promise.all(Object.keys(NAME).map(async (id) => {
      try {
        const games = await within(window.edgeline.scores.get(id, day).then(unwrap), 15000);
        if (!(games ?? []).some((g) => g.state === "pre" || g.state === "in")) return;
        note(`Getting ${NAME[id]} picks…`);
        const preds = await within(window.edgeline.model.predictions(id, day).then(unwrap), 45000);
        const byId = new Map((games ?? []).map((g) => [g.id, g])), rows = [];
        for (let p of preds ?? []) {
          const g = byId.get(p.gameId), me = g?.competitors?.find((c) => c.name === p.pick), other = g?.competitors?.find((c) => c !== me);
          if (!me || !other || !Number.isFinite(p.pickProb)) continue;
          // A game that is on today's card shows the card's own number, so two sheets never disagree about one pick.
          const onCard = card.get(`${id}:${p.gameId}:${p.pick}`); if (Number.isFinite(onCard)) p = { ...p, pickProb: onCard };
          rows.push({ prob: p.pickProb, low: String(p.dataConfidence ?? "").toLowerCase() === "low", top: `${short(id)} · ${clock(g.startTime)}`, name: p.pick, sub: `${me.homeAway === "home" ? "vs" : "@"} ${other.name}${me.record ? ` · ${me.record}` : ""}`, value: pct(p.pickProb), unit: "WIN PROB", img: me.logo });
        }
        const good = rows.filter((x) => !x.low);
        if (rows.length) out.push({ id, label: `${NAME[id]} · top model picks`, cards: (good.length ? good : rows).sort((a, b) => b.prob - a.prob).slice(0, 4) });
      } catch { /* a league that does not answer is left off the sheet */ }
    }));
    const order = Object.keys(NAME); return out.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }
  async function data() {
    const r = await window.edgeline.center.daily(); const c = unwrap(r);
    if (!c || !Array.isArray(c.teams)) throw new Error(r?.error || "Today's card has not loaded yet.");
    const teams = c.teams.map((t) => ({ lg: short(t.leagueId), time: clock(t.start), pick: t.pick, sub: `${t.atHome ? "vs" : "@"} ${t.opp}${t.record ? ` · ${t.record}` : ""}`, prob: pct(t.prob), why: t.factors?.[0] ? why(t.factors[0]) : "", ml: ml(t.fairML), spread: t.fairSpread === undefined ? "–" : t.fairSpread === 0 ? "PK" : `${t.fairSpread > 0 ? "+" : ""}${t.fairSpread}`, total: String(t.projTotal ?? "–"), logo: t.pickLogo }));
    const players = Object.keys(STAT).filter((k) => (c.players?.[k] ?? []).length).map((k) => ({ label: `${STAT[k]} · NBA`, cards: c.players[k].map((p) => ({ top: p.team, name: p.name, sub: `${p.hitRate.line}+ in ${p.hitRate.hits} of ${p.hitRate.games} games · ${p.home ? "vs" : "@"} ${String(p.opp).split(" ").pop()}`, value: p.projection.toFixed(1), unit: `PROJ ${k}`, img: p.headshot, badge: p.teamLogo, round: true })) }));
    return { date: c.date, sheet: { dateLabel: niceDay(c.date), sub: c.locked ? "Picks locked · results as games end" : "Today's card · locks at first game", mark: "../icons/mark-192.png", teams, players, sports: kind === "sports" ? await sports(c.date, new Map(c.teams.map((t) => [`${t.leagueId}:${t.gameId}:${t.pick}`, t.prob]))) : [] } };
  }
  function panel() {
    const el = document.createElement("section"); el.className = "pl-sheets"; el.setAttribute("aria-label", "Download today's sheet");
    el.innerHTML = `<h2>Download today's sheet</h2><p>A picture of today's card for Discord or anywhere else. High quality: 2160 pixels wide.</p>
      <div class="pl-sheets-row"><label>Sheet <select data-k>${Sh.KINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
      <label>File type <select data-f><option value="png">PNG</option><option value="jpeg">JPEG</option></select></label>
      <button type="button" data-go>Download sheet</button></div><p class="pl-sheets-msg" role="status" aria-live="polite"></p>`;
    const msg = el.querySelector(".pl-sheets-msg"), go = el.querySelector("[data-go]");
    el.querySelector("[data-k]").addEventListener("change", (e) => { kind = e.target.value; });
    el.querySelector("[data-f]").addEventListener("change", (e) => { fmt = e.target.value; });
    go.addEventListener("click", async () => {
      go.disabled = true; msg.textContent = kind === "sports" ? "Making the sheet. Collecting every sport can take up to a minute…" : "Making the sheet…"; note = (t) => { msg.textContent = t; };
      try {
        const d = await data(), { canvas, missing, width, height } = await Sh.draw(kind, d.sheet, { scale: 2 });
        const file = await Sh.toFile(canvas, `picklabs-${kind}-${d.date}`, fmt), how = await Sh.save(file, false);
        msg.textContent = `${how === "shared" ? "Shared" : "Downloaded"} ${file.name}, ${width} by ${height} pixels.${missing ? ` ${missing} picture${missing === 1 ? "" : "s"} could not be loaded and show initials instead.` : ""}`;
      } catch (e) { msg.textContent = `Couldn't make the sheet: ${e.message}`; }
      finally { go.disabled = false; }
    });
    return el;
  }
  const css = document.createElement("style");
  css.textContent = `.pl-sheets{max-width:1080px;margin:0 auto 18px;padding:16px 18px;background:#0f1215;border:1px solid #222a30;border-radius:14px;color:#eef2ef;font:14px/1.4 Barlow,-apple-system,system-ui,sans-serif}
.pl-sheets h2{margin:0 0 4px;font:800 20px/1.1 "Barlow Condensed",sans-serif;text-transform:uppercase;letter-spacing:.04em}.pl-sheets p{margin:0 0 12px;color:#9aa59e}
.pl-sheets-row{display:flex;flex-wrap:wrap;gap:12px;align-items:end}.pl-sheets label{display:grid;gap:4px;font-size:12px;font-weight:700;color:#9aa59e;text-transform:uppercase;letter-spacing:.08em}
.pl-sheets select{min-height:40px;min-width:190px;padding:0 10px;background:#151a1e;color:#eef2ef;border:1px solid #2e383f;border-radius:10px;font:600 15px Barlow,system-ui,sans-serif}
.pl-sheets button{min-height:40px;padding:0 18px;background:#b8f23a;color:#07080a;border:0;border-radius:10px;font:800 15px Barlow,system-ui,sans-serif;cursor:pointer}.pl-sheets button[disabled]{opacity:.5}
.pl-sheets select:focus-visible,.pl-sheets button:focus-visible{outline:3px solid #fff;outline-offset:2px}.pl-sheets-msg{margin:12px 0 0!important;min-height:20px}`;
  document.head.append(css);
  const mount = () => { const wrap = document.querySelector(".daily-wrap"); if (!wrap) return; if (!wrap.parentElement.querySelector(":scope > .pl-sheets")) wrap.before(panel()); };
  setInterval(mount, 1500);
})();
