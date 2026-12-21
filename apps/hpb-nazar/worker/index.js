// LEVEL 26: static game + tiny API for the leaderboard and birthday wishes (D1).
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
let ready = false;
async function init(db) {
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, ms INTEGER NOT NULL, deaths INTEGER NOT NULL, kills INTEGER NOT NULL, ip TEXT, at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS wishes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, text TEXT NOT NULL, ip TEXT, at INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS scores_ms ON scores(ms)'),
  ]);
  ready = true;
}
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
async function ipKey(req) {
  const ip = req.headers.get('cf-connecting-ip') || '';
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('l26:' + ip));
  return [...new Uint8Array(h)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function tooMany(db, table, ip) {
  const r = await db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE ip = ? AND at > ?`).bind(ip, Date.now() - 10 * 60 * 1000).first();
  return r.n >= 5;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      await init(env.DB);
      if (p === '/api/health') return J({ ok: true, app: 'hpb-nazar' });
      if (p === '/api/scores' && req.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT id, name, ms, deaths, kills FROM scores ORDER BY ms ASC, deaths ASC LIMIT 20').all();
        return J({ scores: results });
      }
      if (p === '/api/wishes' && req.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT name, text, at FROM wishes ORDER BY id DESC LIMIT 100').all();
        return J({ wishes: results });
      }
      if (req.method === 'POST' && (p === '/api/score' || p === '/api/wish')) {
        const b = await req.json().catch(() => ({})), ip = await ipKey(req), name = clean(b.name, 24);
        if (!name) return J({ error: 'name' }, 400);
        if (p === '/api/score') {
          const ms = Math.round(+b.ms), deaths = Math.max(0, Math.min(999, +b.deaths | 0)), kills = Math.max(0, Math.min(999, +b.kills | 0));
          if (!(ms >= 45000 && ms <= 6 * 3600e3) || +b.lvl !== 26) return J({ error: 'run' }, 400);
          if (await tooMany(env.DB, 'scores', ip)) return J({ error: 'rate' }, 429);
          const r = await env.DB.prepare('INSERT INTO scores (name, ms, deaths, kills, ip, at) VALUES (?,?,?,?,?,?) RETURNING id').bind(name, ms, deaths, kills, ip, Date.now()).first();
          return J({ id: r.id });
        }
        const text = clean(b.text, 400);
        if (!text) return J({ error: 'text' }, 400);
        if (await tooMany(env.DB, 'wishes', ip)) return J({ error: 'rate' }, 429);
        await env.DB.prepare('INSERT INTO wishes (name, text, ip, at) VALUES (?,?,?,?)').bind(name, text, ip, Date.now()).run();
        return J({ ok: true });
      }
      return J({ error: 'not found' }, 404);
    } catch (e) { return J({ error: 'server' }, 500); }
  },
};
