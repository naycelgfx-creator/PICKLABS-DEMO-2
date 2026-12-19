"use strict";
// Ticket view for PickLabs LIVE's My Picks page on picklabs.bet.
// Every ticket is one of your saved picks (from LIVE's own pick list). Scores, box scores, team logos and player
// photos come from ESPN while the game is live; nothing on a ticket is made up. Tickets can be downloaded as an
// image or shared by WhatsApp, email or the device's share sheet.
(() => {
  if (!location.pathname.includes("/live/")) return;
  const PATHS = { nfl: "football/nfl", nba: "basketball/nba", wnba: "basketball/wnba", mlb: "baseball/mlb", nhl: "hockey/nhl", ncaaf: "football/college-football", ncaamb: "basketball/mens-college-basketball", ncaawb: "basketball/womens-college-basketball", epl: "soccer/eng.1", ucl: "soccer/uefa.champions", laliga: "soccer/esp.1", bundesliga: "soccer/ger.1", seriea: "soccer/ita.1", ligue1: "soccer/fra.1", mls: "soccer/usa.1", ligamx: "soccer/mex.1", worldcup: "soccer/fifa.world", ufc: "mma/ufc", atp: "tennis/atp", wta: "tennis/wta" };
  const BOOKS = { "draftkings (via espn)": "DraftKings (via ESPN)", draftkings: "DraftKings", fanduel: "FanDuel", betmgm: "BetMGM", caesars: "Caesars", espnbet: "ESPN BET", bet365: "bet365", pinnacle: "Pinnacle", betrivers: "BetRivers", fanatics: "Fanatics", hardrock: "Hard Rock Bet", espn: "DraftKings (via ESPN)" };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (n) => (Number.isFinite(n) ? `$${n.toFixed(2)}` : "—");
  const am = (a) => (Number.isFinite(+a) && a !== null ? (+a > 0 ? `+${+a}` : `${+a}`) : "—");
  const dec = (p) => (Number.isFinite(+p.decimal) && +p.decimal > 1 ? +p.decimal : Number.isFinite(+p.american) && p.american !== null ? (+p.american > 0 ? 1 + +p.american / 100 : 1 + 100 / -p.american) : NaN);
  const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const initials = (s) => String(s ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "PL";
  const cache = new Map();
  async function summary(league, gameId) {
    const path = PATHS[league]; const id = (String(gameId ?? "").match(/(\d{5,})\s*$/) || [])[1];
    if (!path || !id) return null;
    const key = `${path}/${id}`, hit = cache.get(key);
    if (hit && Date.now() - hit.at < 30000) return hit.data;
    try {
      let r = await fetch(`https://site.web.api.espn.com/apis/site/v2/sports/${path}/summary?event=${id}`).catch(() => null);
      if (!r?.ok) r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/summary?event=${id}`);
      const data = r.ok ? await r.json() : null; cache.set(key, { at: Date.now(), data }); return data;
    } catch { return hit?.data ?? null; }
  }
  // Everything a ticket needs from one ESPN summary
  function gameFrom(s) {
    const comp = s?.header?.competitions?.[0]; if (!comp) return null;
    const teams = (comp.competitors ?? []).map((c) => ({ side: c.homeAway, name: c.team?.displayName ?? c.team?.name, short: c.team?.abbreviation, logo: c.team?.logos?.[0]?.href ?? c.team?.logo, score: Number(c.score ?? NaN), lines: (c.linescores ?? []).map((l) => l.displayValue ?? l.value) }));
    const st = comp.status?.type ?? {};
    return { teams, state: st.state ?? "pre", detail: st.shortDetail ?? st.detail ?? "", players: s?.boxscore?.players ?? [] };
  }
  const teamOf = (g, sel) => { const n = norm(sel); return g?.teams.find((t) => n.includes(norm(t.name)) || norm(t.name).includes(n) || (t.short && n.split(" ").includes(norm(t.short)))); };
  const STAT = [[/three|3pt|3 pointers|threes/, ["3PT", "3PM"]], [/rebound/, ["REB"]], [/assist/, ["AST"]], [/point|pts/, ["PTS"]], [/block/, ["BLK"]], [/steal/, ["STL"]], [/passing yard|pass yd/, ["YDS"], "passing"], [/rushing yard|rush yd/, ["YDS"], "rushing"], [/receiving yard|rec yd/, ["YDS"], "receiving"], [/reception/, ["REC"], "receiving"], [/strikeout/, ["K"], "pitching"], [/hit/, ["H"], "batting"], [/goal/, ["G"]], [/shot/, ["S", "SOG"]]];
  function propValue(g, p) {
    const text = norm(`${p.market} ${p.selection}`); const rule = STAT.find(([re]) => re.test(text)); if (!rule || !g) return null;
    for (const team of g.players) for (const grp of team.statistics ?? []) {
      if (rule[2] && !norm(grp.name).includes(rule[2])) continue;
      const labels = (grp.labels ?? []).map((l) => String(l).toUpperCase()); const col = labels.findIndex((l) => rule[1].includes(l)); if (col < 0) continue;
      for (const a of grp.athletes ?? []) {
        const nm = norm(a.athlete?.displayName); if (!nm || !text.includes(nm)) continue;
        const raw = String(a.stats?.[col] ?? ""); const v = Number(raw.split("-")[0]);
        return { value: Number.isFinite(v) ? v : null, photo: a.athlete?.headshot?.href, name: a.athlete?.displayName };
      }
    }
    return null;
  }
  // Leg state from the live score; a result you set in LIVE always wins over the live read.
  function leg(p, g) {
    const m = norm(p.market), sel = String(p.selection ?? ""), line = p.line === null || p.line === undefined || p.line === "" ? NaN : Number(p.line);
    const out = { title: `${sel}${/h2h|money/.test(m) ? " ML" : ""}${Number.isFinite(line) && !/money|ml/.test(m) ? ` ${line > 0 && /spread/.test(m) ? "+" : ""}${line}` : ""}`, type: typeName(p.market) || "Pick", avatar: null, initials: initials(sel), cur: null, line: Number.isFinite(line) ? Math.abs(line) : null, status: "open", table: null };
    if (p.result) out.status = /^win|^won/.test(p.result) ? "won" : /^loss|^lost/.test(p.result) ? "lost" : p.result === "push" ? "push" : "open";
    if (!g) return out;
    const team = teamOf(g, sel), other = team && g.teams.find((t) => t !== team), started = g.state !== "pre";
    if (/total|over|under/.test(m) && !/player|prop/.test(m) && g.teams.length === 2) {
      const over = /over/i.test(sel) || !/under/i.test(sel);
      if (started) { out.cur = g.teams.reduce((a, t) => a + (t.score || 0), 0); if (!p.result) out.status = (over ? out.cur > Math.abs(line) : out.cur < Math.abs(line)) ? (g.state === "post" ? "won" : "winning") : g.state === "post" ? "lost" : "losing"; }
      out.avatar = g.teams[0].logo;
    } else if (team && /spread|line|handicap/.test(m)) {
      out.avatar = team.logo;
      if (started && other) { const adj = team.score + line - other.score; out.cur = team.score - other.score; out.line = Math.abs(line); if (!p.result) out.status = adj > 0 ? (g.state === "post" ? "won" : "winning") : adj === 0 ? "push" : g.state === "post" ? "lost" : "losing"; }
    } else if (team && /money|ml|h2h|winner/.test(m)) {
      out.avatar = team.logo; out.line = null;
      if (started && other) { out.table = [other, team].map((t) => ({ name: t.name, lines: t.lines, score: t.score })); if (!p.result) out.status = team.score > other.score ? (g.state === "post" ? "won" : "winning") : team.score === other.score ? "open" : g.state === "post" ? "lost" : "losing"; }
    } else {
      const pv = propValue(g, p);
      if (pv) { out.avatar = pv.photo; out.cur = pv.value; const over = !/under/i.test(sel); if (started && pv.value !== null && Number.isFinite(line) && !p.result) out.status = (over ? pv.value > line : pv.value < line) ? (g.state === "post" ? "won" : "winning") : g.state === "post" ? "lost" : "losing"; }
      out.type = "Prop";
    }
    if (!out.avatar && team) out.avatar = team.logo;
    return out;
  }
  const ICON = { won: "✓", winning: "✓", lost: "✕", losing: "✕", push: "–", open: "", void: "–" };
  // A stable 10-digit number for each pick, so every ticket has a readable bet ID.
  const betId = (id) => { let h = 2166136261; for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return String(1000000000 + (h % 9000000000)).slice(0, 10); };
  const typeName = (m) => ({ h2h: "Moneyline", spreads: "Spread", totals: "Total" }[String(m).toLowerCase()] ?? m);
  const good = (s) => s === "won" || s === "winning", bad = (s) => s === "lost" || s === "losing";
  function ticketHTML(p, L, g) {
    const d = dec(p), stake = Number(p.hypothetical_stake), win = Number.isFinite(d) && Number.isFinite(stake) ? stake * (d - 1) : NaN;
    const hitting = good(L.status) ? 100 : bad(L.status) ? 0 : null;
    const pct = L.cur !== null && L.line ? Math.max(2, Math.min(100, (L.cur / L.line) * 100)) : null;
    const when = new Date(p.created_at), book = BOOKS[String(p.book_key ?? "").toLowerCase()] ?? (p.book_key || "Sportsbook");
    const table = L.table ? `<table class="plt-ls">${L.table.map((r) => `<tr><td>${esc(r.name)}</td>${r.lines.map((x) => `<td>${esc(x)}</td>`).join("")}<th>${Number.isFinite(r.score) ? r.score : ""}</th></tr>`).join("")}</table>` : "";
    const bar = pct !== null ? `<div class="plt-bar ${bad(L.status) ? "is-bad" : ""}"><i style="width:${pct}%"></i><b style="left:${pct}%">${esc(L.cur)}</b><span>${esc(L.line)}</span></div>` : "";
    return `<article class="plt" data-id="${esc(p.id)}">
      <header class="plt-top"><span class="plt-brand">PICKLABS</span><span class="plt-book">${esc(book)}</span></header>
      <div class="plt-hit"><span class="plt-dot ${hitting === 100 ? "is-good" : hitting === 0 ? "is-bad" : ""}"></span><strong>Picks hitting <em class="${hitting === 0 ? "is-bad" : ""}">${hitting === null ? "—" : hitting + "%"}</em></strong><span class="plt-n">1 pick</span>
        <div class="plt-meter"><i style="width:${hitting ?? 0}%"></i></div></div>
      <div class="plt-leg">
        <span class="plt-st is-${L.status}" aria-label="${esc(L.status)}">${ICON[L.status] ?? ""}</span>
        <span class="plt-av">${L.avatar ? `<img src="${esc(L.avatar)}" alt="" crossorigin="anonymous">` : esc(L.initials)}</span>
        <div class="plt-body"><div class="plt-row"><strong>${esc(L.title)}</strong><span>${am(p.american)}</span></div><div class="plt-type">${esc(L.type)}${g?.detail ? ` · ${esc(g.detail)}` : ""}</div>${bar}${table}</div>
      </div>
      <div class="plt-money"><div><span>Odds</span><b>${am(p.american)}</b></div><div><span>Risk</span><b>${money(stake)}</b></div><div><span>To win</span><b class="is-good">${money(win)}</b></div></div>
      <footer class="plt-foot"><span>Bet ID: ${betId(p.id)}</span><span>${when.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}, ${when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></footer>
      <div class="plt-actions"><button type="button" data-act="png">Download</button><button type="button" data-act="wa">WhatsApp</button><button type="button" data-act="mail">Email</button><button type="button" data-act="share">Share</button></div>
    </article>`;
  }
  function shareText(p, L) {
    const d = dec(p), stake = Number(p.hypothetical_stake), win = Number.isFinite(d) && Number.isFinite(stake) ? stake * (d - 1) : NaN;
    return `My PickLabs ticket: ${L.title} (${L.type}) at ${am(p.american)}. Risk ${money(stake)} to win ${money(win)}. ${p.event_label ?? ""}`.trim();
  }
  // Draws the ticket on a canvas so it can be saved or attached as an image.
  async function ticketPNG(el) {
    const W = 360, s = 2, rect = el.getBoundingClientRect(), H = Math.round(rect.height - (el.querySelector(".plt-actions")?.offsetHeight ?? 0));
    const c = document.createElement("canvas"); c.width = W * s; c.height = H * s; const x = c.getContext("2d"); x.scale(s, s);
    x.fillStyle = "#0b0d10"; x.fillRect(0, 0, W, H); x.strokeStyle = "#2b343b"; x.strokeRect(.5, .5, W - 1, H - 1);
    const t = (str, X, Y, font, col, align = "left") => { x.font = font; x.fillStyle = col; x.textAlign = align; x.fillText(String(str), X, Y); };
    t("PICKLABS", 16, 30, "italic 800 22px 'Barlow Condensed', sans-serif", "#b8f23a"); t(el.querySelector(".plt-book").textContent.toUpperCase(), W - 16, 28, "700 11px Barlow, sans-serif", "#eef2ef", "right");
    x.fillStyle = "#2b343b"; x.fillRect(0, 44, W, 1);
    t(el.querySelector(".plt-hit strong").textContent.toUpperCase(), 16, 74, "800 15px Barlow, sans-serif", "#eef2ef"); t("1 PICK", W - 16, 74, "700 11px Barlow, sans-serif", "#8a948e", "right");
    const hw = parseFloat(el.querySelector(".plt-meter i").style.width) || 0; x.fillStyle = "#1f262c"; x.fillRect(16, 86, 200, 5); x.fillStyle = "#b8f23a"; x.fillRect(16, 86, 200 * hw / 100, 5);
    x.fillStyle = "#2b343b"; x.fillRect(0, 104, W, 1);
    const img = el.querySelector(".plt-av img");
    if (img) { try { const im = new Image(); im.crossOrigin = "anonymous"; im.src = img.src; await im.decode(); x.drawImage(im, 44, 120, 30, 30); } catch {} } else t(el.querySelector(".plt-av").textContent, 59, 140, "700 12px Barlow, sans-serif", "#eef2ef", "center");
    const st = el.querySelector(".plt-st"); t(st.textContent || "•", 24, 140, "700 15px Barlow, sans-serif", st.className.includes("won") || st.className.includes("winning") ? "#b8f23a" : st.className.includes("lost") || st.className.includes("losing") ? "#ff4d5e" : "#8a948e", "center");
    t(el.querySelector(".plt-row strong").textContent, 84, 134, "700 15px Barlow, sans-serif", "#eef2ef"); t(el.querySelector(".plt-row span").textContent, W - 16, 134, "700 15px Barlow, sans-serif", "#eef2ef", "right");
    t(el.querySelector(".plt-type").textContent.toUpperCase(), 84, 152, "700 10px Barlow, sans-serif", "#8a948e");
    const bar = el.querySelector(".plt-bar"); let y = 176;
    if (bar) { const w = parseFloat(bar.querySelector("i").style.width) || 0; x.fillStyle = "#1f262c"; x.fillRect(84, y, W - 120, 3); x.fillStyle = bar.classList.contains("is-bad") ? "#ff4d5e" : "#b8f23a"; x.fillRect(84, y, (W - 120) * w / 100, 3); t(bar.querySelector("b").textContent, 84 + (W - 120) * w / 100, y - 6, "700 10px Barlow, sans-serif", "#eef2ef", "center"); t(bar.querySelector("span").textContent, W - 16, y + 4, "700 11px Barlow, sans-serif", "#eef2ef", "right"); y += 24; }
    el.querySelectorAll(".plt-ls tr").forEach((tr) => { const cells = [...tr.children].map((c) => c.textContent); t(cells[0], 84, y, "12px ui-monospace, monospace", "#cdd4cf"); t(cells.slice(1).join("  "), W - 16, y, "12px ui-monospace, monospace", "#eef2ef", "right"); y += 18; });
    const my = H - 86; x.fillStyle = "#2b343b"; x.fillRect(0, my, W, 1);
    const cols = [...el.querySelectorAll(".plt-money > div")]; cols.forEach((d, i) => { const X = [16, W / 2, W - 16][i], al = ["left", "center", "right"][i]; t(d.querySelector("span").textContent.toUpperCase(), X, my + 22, "700 10px Barlow, sans-serif", "#8a948e", al); t(d.querySelector("b").textContent, X, my + 44, "800 18px Barlow, sans-serif", i === 2 ? "#b8f23a" : "#eef2ef", al); });
    x.fillStyle = "#2b343b"; x.fillRect(0, H - 30, W, 1);
    const f = el.querySelectorAll(".plt-foot span"); t(f[0].textContent.toUpperCase(), 16, H - 11, "11px ui-monospace, monospace", "#8a948e"); t(f[1].textContent.toUpperCase(), W - 16, H - 11, "11px ui-monospace, monospace", "#8a948e", "right");
    return await new Promise((res) => { try { c.toBlob((b) => res(b), "image/png"); } catch { res(null); } });
  }
  const api = () => window.edgeline?.picks;
  let picks = [], rendering = false;
  async function render(host) {
    if (rendering) return; rendering = true;
    try {
      // LIVE's My Picks list (kept in this browser) first, then any picks saved in the app database.
      let local = []; try { local = JSON.parse(localStorage.getItem("plive.bets") || "[]"); } catch { local = []; }
      const fromLive = (Array.isArray(local) ? local : []).filter((b) => b && b.id).map((b) => ({
        id: b.id, league_id: b.league, game_id: b.eventId ?? b.gameId, event_label: b.game, market: b.market, selection: b.bet ?? b.outcome,
        line: b.point ?? b.line ?? null, american: b.american, decimal: b.decimal, hypothetical_stake: b.stake, created_at: b.at ?? b.start, book_key: b.book, result: b.result ?? b.status ?? null
      }));
      let db = []; try { const r = await api()?.list?.(); db = (Array.isArray(r) ? r : r?.data ?? []).filter((p) => p && p.id); } catch { db = []; }
      picks = [...fromLive, ...db.filter((d) => !fromLive.some((l) => l.id === d.id))];
      if (!picks.length) { host.innerHTML = `<p class="plt-empty">Save a pick from EV+, Props or Games and its ticket shows up here with the live score.</p>`; return; }
      const games = await Promise.all(picks.map((p) => summary(p.league_id, p.game_id).then(gameFrom)));
      host.innerHTML = `<div class="plt-head"><h2>Tickets</h2><span>${picks.length} ${picks.length === 1 ? "pick" : "picks"} · live from ESPN</span></div><div class="plt-row-list">${picks.map((p, i) => ticketHTML(p, leg(p, games[i]), games[i])).join("")}</div>`;
      host.__legs = picks.map((p, i) => leg(p, games[i]));
    } finally { rendering = false; }
  }
  function mount() {
    const main = document.querySelector(".pv-main"); if (!main || document.documentElement.classList.contains("pl-ext-open")) return;
    const h = [...main.querySelectorAll("h1")].find((x) => x.textContent.trim() === "Live Tracker");
    let host = main.querySelector(".plt-host");
    if (!h) { return; }
    if (!host) {
      host = document.createElement("section"); host.className = "plt-host"; host.setAttribute("aria-label", "Tickets");
      const block = h.closest(".pv-body") ?? main; const first = [...block.children].find((c) => c.contains(h)) ?? block.firstElementChild;
      first.after(host);
      host.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-act]"); if (!b) return; const el = b.closest(".plt"), i = picks.findIndex((p) => String(p.id) === el.dataset.id), p = picks[i], L = host.__legs?.[i]; if (!p || !L) return;
        const text = shareText(p, L);
        if (b.dataset.act === "wa") window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
        else if (b.dataset.act === "mail") window.open(`mailto:?subject=${encodeURIComponent("My PickLabs ticket")}&body=${encodeURIComponent(text)}`, "_blank");
        else {
          b.disabled = true; const label = b.textContent; b.textContent = "Preparing…";
          try {
            const blob = await ticketPNG(el), file = blob && new File([blob], `picklabs-ticket-${el.dataset.id}.png`, { type: "image/png" });
            if (b.dataset.act === "share" && file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
            else if (b.dataset.act === "share" && navigator.share) await navigator.share({ text });
            else if (blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
          } catch { /* share sheet closed */ } finally { b.disabled = false; b.textContent = label; }
        }
      });
      render(host);
    }
  }
  setInterval(() => { mount(); const host = document.querySelector(".plt-host"); if (host && document.visibilityState === "visible" && !host.matches(":hover")) { host.__n = (host.__n ?? 0) + 1; if (host.__n % 20 === 0) render(host); } }, 1500);
})();
