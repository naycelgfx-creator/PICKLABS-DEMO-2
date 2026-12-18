"use strict";
// PickLabs sheet images: draws today's card as a picture (PNG or JPEG) in the browser, from the same card the
// page is showing. Nothing here invents numbers; a sheet is only as complete as the card it is given.
// Used by the phone app (Picks tab) and by the website's Daily Top Picks page.
(function (root) {
  const C = { bg: "#07080a", card1: "#0f1215", card2: "#0c0f12", box: "#151a1e", line: "#222a30", line2: "#2e383f", txt: "#eef2ef", dim: "#9aa59e", lime: "#b8f23a", vio: "#8b5cf6", amber: "#e8c14a" };
  const DISP = '"Avenir Next Condensed","Barlow Condensed","Arial Narrow",sans-serif';
  const TEXT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const W = 1080, P = 40, GAP = 16, MAXH = 7000;
  const KINDS = [["free", "Free pick"], ["vip", "VIP full card"], ["sports", "Today by sport"], ["props", "Player projections"]];
  const LABEL = { free: "Free pick of the day", vip: "VIP · Full daily card", sports: "Today by sport", props: "VIP · Player projections" };

  const load = (src) => new Promise((res) => {
    if (!src) return res(null);
    const im = new Image(); let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    im.crossOrigin = "anonymous"; im.onload = () => fin(im.naturalWidth ? im : null); im.onerror = () => fin(null);
    setTimeout(() => fin(null), 9000); im.src = src;
  });
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  const T = (x, s, a, b, font, color, align = "left", ls = 0) => { x.font = font; x.fillStyle = color; x.textAlign = align; x.textBaseline = "alphabetic"; try { x.letterSpacing = `${ls}px`; } catch { /* older browsers draw without tracking */ } x.fillText(String(s), a, b); try { x.letterSpacing = "0px"; } catch { /* same */ } };
  const width = (x, s, font, ls = 0) => { x.font = font; try { x.letterSpacing = `${ls}px`; } catch { /* same */ } const w = x.measureText(String(s)).width; try { x.letterSpacing = "0px"; } catch { /* same */ } return w; };
  const wrap = (x, s, max, font, maxLines = 3) => {
    const words = String(s ?? "").split(/\s+/).filter(Boolean), out = []; let cur = "";
    for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (width(x, t, font) <= max || !cur) cur = t; else { out.push(cur); cur = w; } }
    if (cur) out.push(cur);
    if (out.length > maxLines) { out.length = maxLines; let l = out[maxLines - 1]; while (l.length > 1 && width(x, `${l}…`, font) > max) l = l.slice(0, -1); out[maxLines - 1] = `${l}…`; }
    return out;
  };
  /** Largest size from `sizes` at which the text fits in `lines` lines. */
  const fit = (x, s, max, sizes, mk, lines = 2) => { for (const z of sizes) { const l = wrap(x, s, max, mk(z), 9); if (l.length <= lines && l.every((q) => width(x, q, mk(z)) <= max)) return { z, l }; } const z = sizes[sizes.length - 1]; return { z, l: wrap(x, s, max, mk(z), lines) }; };
  const contain = (x, im, a, b, w, h) => { const k = Math.min(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k; x.drawImage(im, a + (w - dw) / 2, b + (h - dh) / 2, dw, dh); };
  const initials = (s) => String(s ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const panel = (x, a, b, w, h) => { const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, C.card1); g.addColorStop(1, C.card2); rr(x, a, b, w, h, 22); x.fillStyle = g; x.fill(); x.lineWidth = 1.5; x.strokeStyle = C.line; x.stroke(); };
  const tile = (x, a, b, s, im, name, round) => {
    rr(x, a, b, s, s, round ? s / 2 : 14); x.fillStyle = "rgba(255,255,255,.045)"; x.fill();
    if (im) { x.save(); rr(x, a, b, s, s, round ? s / 2 : 14); x.clip(); if (round) { const k = Math.max(s / im.naturalWidth, s / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k; x.drawImage(im, a + (s - dw) / 2, b, dw, dh); } else contain(x, im, a + 8, b + 8, s - 16, s - 16); x.restore(); }
    else T(x, initials(name), a + s / 2, b + s / 2 + s * 0.13, `800 ${Math.round(s * 0.36)}px ${TEXT}`, C.dim, "center");
  };
  const badge = (x, cx, cy, r, im) => { if (!im) return; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = C.box; x.fill(); x.lineWidth = 1.5; x.strokeStyle = C.line2; x.stroke(); x.save(); x.beginPath(); x.arc(cx, cy, r - 2, 0, Math.PI * 2); x.clip(); contain(x, im, cx - r + 5, cy - r + 5, 2 * r - 10, 2 * r - 10); x.restore(); };
  const section = (x, y, label) => { const g = x.createLinearGradient(P, 0, P + 44, 0); g.addColorStop(0, C.lime); g.addColorStop(1, C.vio); rr(x, P, y + 8, 44, 6, 3); x.fillStyle = g; x.fill(); T(x, String(label).toUpperCase(), P + 60, y + 20, `800 19px ${TEXT}`, C.dim, "left", 3.4); return y + 44; };

  function teamCard(x, y, t, im) {
    const w = W - 2 * P, pad = 28, font = `16px ${TEXT}`;
    const why = t.why ? wrap(x, t.why, w - 2 * pad, `24px ${TEXT}`, 2) : [];
    const h = pad + 104 + (why.length ? 14 + why.length * 32 : 0) + 20 + 104 + pad;
    panel(x, P, y, w, h); tile(x, P + pad, y + pad, 104, im, t.pick, false);
    const tx = P + pad + 104 + 22, right = P + w - pad, pw = width(x, t.prob, `italic 800 58px ${DISP}`) + 8;
    T(x, `${t.lg}${t.time ? ` · ${t.time}` : ""}`.toUpperCase(), tx, y + pad + 22, `800 19px ${TEXT}`, C.vio, "left", 2.6);
    const nm = fit(x, String(t.pick).toUpperCase(), right - pw - 20 - tx, [46, 40, 34, 30], (z) => `italic 800 ${z}px ${DISP}`, 1);
    T(x, nm.l[0], tx, y + pad + 66, `italic 800 ${nm.z}px ${DISP}`, C.txt);
    T(x, wrap(x, t.sub, right - pw - 20 - tx, `25px ${TEXT}`, 1)[0] ?? "", tx, y + pad + 98, `25px ${TEXT}`, C.dim);
    T(x, t.prob, right, y + pad + 56, `italic 800 58px ${DISP}`, C.lime, "right");
    T(x, "WIN PROB", right, y + pad + 82, `800 15px ${TEXT}`, C.dim, "right", 1.8);
    let yy = y + pad + 104;
    if (why.length) { yy += 14; why.forEach((l, i) => T(x, l, P + pad, yy + 24 + i * 32, `24px ${TEXT}`, C.txt)); yy += why.length * 32; }
    yy += 20; const bw = (w - 2 * pad - 2 * GAP) / 3;
    [["FAIR ML", t.ml], ["SPREAD", t.spread], ["PROJ TOTAL", t.total]].forEach(([k, v], i) => { const a = P + pad + i * (bw + GAP); rr(x, a, yy, bw, 104, 18); x.fillStyle = C.box; x.fill(); x.lineWidth = 1.5; x.strokeStyle = C.line; x.stroke(); T(x, k, a + bw / 2, yy + 36, `800 16px ${TEXT}`, C.dim, "center", 2.4); T(x, v, a + bw / 2, yy + 84, `italic 800 40px ${DISP}`, C.lime, "center"); });
    void font; return y + h + GAP;
  }
  /** Half-width card used in the two-column sheets. Returns its height; draws only when `draw` is true. */
  function miniCard(x, a, y, w, c, ims, draw, forceH) {
    const pad = 20, s = 72, tx = a + pad + s + 16, vw = Math.max(width(x, c.value, `italic 800 44px ${DISP}`), width(x, c.unit, `800 14px ${TEXT}`, 1.6)) + 6, max = a + w - pad - vw - 14 - tx;
    const lg = wrap(x, String(c.top).toUpperCase(), max - (c.low ? 96 : 0), `800 15px ${TEXT}`, 1);
    const nm = fit(x, String(c.name).toUpperCase(), max, [30, 27, 24], (z) => `italic 800 ${z}px ${DISP}`, 2);
    const sub = wrap(x, c.sub, max, `20px ${TEXT}`, 2);
    const inner = 20 + nm.l.length * (nm.z + 2) + 6 + sub.length * 26, h = forceH ?? Math.max(pad * 2 + s, pad * 2 + inner - 4);
    if (!draw) return h;
    panel(x, a, y, w, h); const cy = y + (h - s) / 2;
    tile(x, a + pad, cy, s, ims.main, c.name, !!c.round); if (c.round) badge(x, a + pad + s - 8, cy + s - 8, 17, ims.badge);
    let ty = y + (h - inner) / 2 + 15; T(x, lg[0] ?? "", tx, ty, `800 15px ${TEXT}`, C.vio, "left", 2);
    if (c.low) { const lw = width(x, lg[0] ?? "", `800 15px ${TEXT}`, 2), bx = tx + lw + 8; rr(x, bx, ty - 14, 86, 19, 6); x.lineWidth = 1.2; x.strokeStyle = "#6b5a1e"; x.stroke(); T(x, "LOW DATA", bx + 43, ty, `800 11.5px ${TEXT}`, C.amber, "center", 1); }
    ty += 5; nm.l.forEach((l) => { ty += nm.z + 2; T(x, l, tx, ty - 4, `italic 800 ${nm.z}px ${DISP}`, C.txt); });
    ty += 6; sub.forEach((l) => { ty += 26; T(x, l, tx, ty - 6, `20px ${TEXT}`, C.dim); });
    T(x, c.value, a + w - pad, y + h / 2 + 8, `italic 800 44px ${DISP}`, C.lime, "right"); T(x, c.unit, a + w - pad, y + h / 2 + 30, `800 14px ${TEXT}`, C.dim, "right", 1.6);
    return h;
  }
  function grid(x, y, cards, imgs) {
    const w = (W - 2 * P - GAP) / 2;
    for (let i = 0; i < cards.length; i += 2) {
      const pair = cards.slice(i, i + 2), h = Math.max(...pair.map((c) => miniCard(x, 0, 0, w, c, {}, false)));
      pair.forEach((c, j) => miniCard(x, P + j * (w + GAP), y, w, c, { main: imgs.get(c.img) ?? (c.round ? null : imgs.get(c.badge)), badge: imgs.get(c.badge) }, true, h));
      y += h + GAP;
    }
    return y;
  }

  /**
   * Draws one sheet. `data` = { dateLabel, sub, mark, teams[], players[{label, cards[]}], sports[{label, cards[]}] }.
   * Returns { canvas, missing } where `missing` counts pictures that could not be loaded (drawn as initials).
   */
  async function draw(kind, data, opts = {}) {
    const S = Math.max(1, Math.min(4, opts.scale ?? 2));
    const groups = kind === "props" ? data.players ?? [] : kind === "sports" ? data.sports ?? [] : [];
    const teams = kind === "free" ? (data.teams ?? []).slice(0, 1) : kind === "vip" ? data.teams ?? [] : [];
    if (!teams.length && !groups.some((g) => g.cards.length)) throw new Error(kind === "props" ? "There are no player projections on today's card." : kind === "sports" ? "There are no model picks by sport yet." : "There are no team picks on today's card.");
    const urls = new Set([data.mark, ...teams.map((t) => t.logo), ...groups.flatMap((g) => g.cards.flatMap((c) => [c.img, c.badge]))].filter(Boolean));
    const list = [...urls], got = await Promise.all(list.map(load)), imgs = new Map(list.map((u, i) => [u, got[i]]));
    if (document.fonts?.load) await Promise.all([document.fonts.load(`italic 800 40px ${DISP}`), document.fonts.load(`800 16px ${TEXT}`)]).catch(() => undefined);
    const tmp = document.createElement("canvas"); tmp.width = W * S; tmp.height = MAXH * S; const x = tmp.getContext("2d"); x.scale(S, S);
    x.fillStyle = C.bg; x.fillRect(0, 0, W, MAXH);
    let y = P; const mark = imgs.get(data.mark);
    if (mark) { x.save(); rr(x, P, y, 64, 64, 14); x.clip(); x.drawImage(mark, P, y, 64, 64); x.restore(); }
    const bx = P + (mark ? 82 : 0); T(x, "PICK", bx, y + 50, `italic 800 50px ${DISP}`, C.txt); T(x, "LABS", bx + width(x, "PICK", `italic 800 50px ${DISP}`), y + 50, `italic 800 50px ${DISP}`, C.lime);
    T(x, LABEL[kind].toUpperCase(), W - P, y + 40, `800 18px ${TEXT}`, C.vio, "right", 3); y += 64 + 34;
    const dl = fit(x, String(data.dateLabel).toUpperCase(), W - 2 * P, [60, 52, 44], (z) => `italic 800 ${z}px ${DISP}`, 1);
    T(x, dl.l[0], P, y + dl.z - 8, `italic 800 ${dl.z}px ${DISP}`, C.txt); y += dl.z + 6;
    T(x, String(data.sub).toUpperCase(), P, y + 22, `800 22px ${TEXT}`, C.lime, "left", 2.6); y += 22 + 34;
    if (teams.length) { y = section(x, y, kind === "free" ? "The formula's top play" : "Teams most likely to win"); for (const t of teams) y = teamCard(x, y, t, imgs.get(t.logo)); }
    for (const g of groups) { if (!g.cards.length) continue; y = section(x, y + 4, g.label); y = grid(x, y, g.cards, imgs); }
    y += 6; x.fillStyle = C.line; x.fillRect(P, y, W - 2 * P, 1.5); y += 36;
    T(x, "Model estimates, not a guarantee. 21+", P, y, `600 19px ${TEXT}`, C.dim); T(x, "picklabs.bet", W - P, y, `600 19px ${TEXT}`, C.dim, "right"); y += P - 8;
    if (y > MAXH) throw new Error("This sheet is too long to draw.");
    const out = document.createElement("canvas"); out.width = W * S; out.height = Math.ceil(y * S); out.getContext("2d").drawImage(tmp, 0, 0);
    return { canvas: out, missing: got.filter((g) => !g).length, width: out.width, height: out.height };
  }
  /** PNG or JPEG file for a drawn sheet. JPEG is saved at 95% quality. */
  const toFile = (canvas, name, type) => new Promise((res, rej) => { const mime = type === "jpeg" ? "image/jpeg" : "image/png"; try { canvas.toBlob((b) => (b ? res(new File([b], `${name}.${type === "jpeg" ? "jpg" : "png"}`, { type: mime })) : rej(new Error("The browser could not make the image."))), mime, 0.95); } catch (e) { rej(e); } });
  /** Saves the file: the share sheet on phones, a normal download everywhere else. */
  async function save(file, preferShare) {
    if (preferShare && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return "shared"; } catch (e) { if (e?.name === "AbortError") return "cancelled"; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return "downloaded";
  }
  const api = { KINDS, draw, toFile, save };
  root.PLSheets = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
