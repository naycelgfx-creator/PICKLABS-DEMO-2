// Same-site relay for public sports data. ESPN's servers sometimes answer a browser without the
// cross-site permission header, and the browser then throws the data away. The app falls back to
// this relay only when that happens. Only these read-only public addresses can be fetched.
const ALLOWED = [
  { host: 'site.api.espn.com', path: /^\/apis\/(site\/v2|v2)\/sports\/[a-z0-9.\-/]+$/i },
  { host: 'site.web.api.espn.com', path: /^\/apis\/(site\/v2|v2|common\/v3)\/sports\/[a-z0-9.\-/]+$/i },
  { host: 'sports.core.api.espn.com', path: /^\/v2\/sports\/[a-z0-9.\-/]+$/i },
  { host: 'fantasy.premierleague.com', path: /^\/api\/bootstrap-static\/?$/ },
];
const MAX_BYTES = 6 * 1024 * 1024;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const raw = typeof req.query.u === 'string' ? req.query.u : '';
  let url;
  try { url = new URL(raw); } catch { return res.status(400).json({ error: 'Invalid address' }); }
  const rule = ALLOWED.find((r) => r.host === url.hostname);
  if (url.protocol !== 'https:' || !rule || !rule.path.test(url.pathname) || url.username || url.password || url.port) {
    return res.status(400).json({ error: 'Address not allowed' });
  }
  if ([...url.searchParams.keys()].some((k) => !/^[a-z0-9_]{1,24}$/i.test(k))) return res.status(400).json({ error: 'Address not allowed' });
  try {
    const r = await fetch(url.href, { redirect: 'error', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    const body = Buffer.from(await r.arrayBuffer());
    if (body.length > MAX_BYTES) return res.status(502).json({ error: 'Response too large' });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', r.ok ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' : 'no-store');
    return res.status(r.ok ? 200 : r.status === 404 ? 404 : 502).send(body);
  } catch {
    return res.status(502).json({ error: 'Source unavailable' });
  }
}
