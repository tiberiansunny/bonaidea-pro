// bona-stats: one page with traffic (Web Analytics) and product events (bona_events) for every project.
// Security: only requests carrying a valid Cloudflare Access JWT for ACCESS_AUD are served. Anything else → 403.
import PAGE from './page.html';

const enc = new TextEncoder();
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
let JWKS = { at: 0, keys: [] };

async function accessOk(req, env) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return false;
  const token = req.headers.get('cf-access-jwt-assertion');
  if (!token) return false;
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return false;
  try {
    const head = JSON.parse(new TextDecoder().decode(b64u(h)));
    const body = JSON.parse(new TextDecoder().decode(b64u(p)));
    const iss = `https://${env.ACCESS_TEAM}.cloudflareaccess.com`;
    const aud = Array.isArray(body.aud) ? body.aud : [body.aud];
    if (body.iss !== iss || !aud.includes(env.ACCESS_AUD) || !(body.exp * 1000 > Date.now())) return false;
    if (Date.now() - JWKS.at > 3600e3 || !JWKS.keys.some((k) => k.kid === head.kid)) {
      const r = await fetch(`${iss}/cdn-cgi/access/certs`);
      JWKS = { at: Date.now(), keys: (await r.json()).keys || [] };
    }
    const jwk = JWKS.keys.find((k) => k.kid === head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s), enc.encode(`${h}.${p}`));
  } catch (e) { return false; }
}

const EV = 'events.analyticsEngine.bona_events';
const RUM = 'events.rumPageloadEvents';
async function q(env, query, since) {
  try { const r = await env.SQL.query({ query, params: { s: since } }); return r.data || r.rows || []; }
  catch (e) { return { error: String(e && e.message || e).slice(0, 200) }; }
}

async function summary(env, days) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const W = `timestamp >= $s`;
  const [views, viewsDay, refs, pages, devices, apps, appEvents, appDay, sources, countries, platforms] = await Promise.all([
    q(env, `SELECT requestHost AS host, COUNT(*) AS n FROM ${RUM} WHERE ${W} GROUP BY requestHost ORDER BY n DESC LIMIT 20`, since),
    q(env, `SELECT toDate(timestamp) AS d, requestHost AS host, COUNT(*) AS n FROM ${RUM} WHERE ${W} GROUP BY d, host ORDER BY d LIMIT 500`, since),
    q(env, `SELECT refererHost AS k, COUNT(*) AS n FROM ${RUM} WHERE ${W} GROUP BY refererHost ORDER BY n DESC LIMIT 12`, since),
    q(env, `SELECT requestHost AS host, requestPath AS path, COUNT(*) AS n FROM ${RUM} WHERE ${W} GROUP BY host, path ORDER BY n DESC LIMIT 15`, since),
    q(env, `SELECT deviceType AS k, COUNT(*) AS n FROM ${RUM} WHERE ${W} GROUP BY deviceType ORDER BY n DESC LIMIT 6`, since),
    q(env, `SELECT blob1 AS app, COUNT(*) AS n, COUNT(DISTINCT blob3) AS users FROM ${EV} WHERE ${W} AND blob3 != '' GROUP BY blob1 ORDER BY n DESC LIMIT 20`, since),
    q(env, `SELECT blob1 AS app, blob2 AS ev, COUNT(*) AS n, COUNT(DISTINCT blob3) AS users, AVG(double1) AS avg FROM ${EV} WHERE ${W} GROUP BY blob1, blob2 ORDER BY n DESC LIMIT 200`, since),
    q(env, `SELECT toDate(timestamp) AS d, blob1 AS app, COUNT(DISTINCT blob3) AS users FROM ${EV} WHERE ${W} AND blob3 != '' GROUP BY d, blob1 ORDER BY d LIMIT 500`, since),
    q(env, `SELECT blob1 AS app, blob6 AS k, COUNT(*) AS n FROM ${EV} WHERE ${W} AND blob2 IN ('open', 'bot_start') GROUP BY blob1, blob6 ORDER BY n DESC LIMIT 30`, since),
    q(env, `SELECT blob5 AS k, COUNT(DISTINCT blob3) AS n FROM ${EV} WHERE ${W} AND blob5 != '' GROUP BY blob5 ORDER BY n DESC LIMIT 12`, since),
    q(env, `SELECT blob4 AS k, COUNT(*) AS n FROM ${EV} WHERE ${W} GROUP BY blob4 ORDER BY n DESC LIMIT 10`, since),
  ]);
  return { days, generated: Date.now(), views, viewsDay, refs, pages, devices, apps, appEvents, appDay, sources, countries, platforms };
}

export default {
  async fetch(req, env, ctx) {
    if (!(await accessOk(req, env))) return new Response('Forbidden', { status: 403, headers: { 'cache-control': 'no-store' } });
    const url = new URL(req.url);
    const sec = { 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' };
    if (url.pathname === '/api/summary') {
      const days = [1, 7, 30, 90].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 7;
      return new Response(JSON.stringify(await summary(env, days)), { headers: { 'content-type': 'application/json; charset=utf-8', ...sec } });
    }
    if (url.pathname === '/') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', ...sec } });
    return new Response('Not found', { status: 404, headers: sec });
  },
};
