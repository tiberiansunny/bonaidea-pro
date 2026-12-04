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

// ───────────── Telegram: @statsbonaidea_bot ─────────────
// /tg/* is excluded from Cloudflare Access (path bypass). Every /tg route has its own check:
// /tg/bot → Telegram secret header; /tg/api → signed initData of a user in ADMIN_IDS; /tg/health → setup only, no data.
import AVATAR from './avatar.bin';
const PANEL = 'https://stats.bonaidea.pro';
const tgApi = (env, m, body) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${m}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ ok: false }));
const isAdmin = (env, id) => String(env.ADMIN_IDS || '').split(',').map((x) => x.trim()).filter(Boolean).includes(String(id));
async function whSecret(env) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode('bona-stats-webhook:' + env.BOT_TOKEN));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
}
function safeEq(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function verifyInitData(initData, token) {
  if (!initData || initData.length > 4096 || !token) return null;
  const p = new URLSearchParams(initData), hash = p.get('hash'); if (!hash) return null; p.delete('hash');
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const k1 = await crypto.subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sec = await crypto.subtle.sign('HMAC', k1, enc.encode(token));
  const k2 = await crypto.subtle.importKey('raw', sec, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', k2, enc.encode(dcs)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!safeEq(sig, hash) || Date.now() / 1000 - Number(p.get('auth_date')) > 86400) return null;
  try { return JSON.parse(p.get('user') || 'null'); } catch (e) { return null; }
}

let SETUP = '';
async function setup(env) {
  if (!env.BOT_TOKEN) return { ok: false, error: 'no BOT_TOKEN secret' };
  const key = (await whSecret(env)).slice(0, 10);
  if (SETUP === key) return { ok: true, cached: true };
  const out = {};
  out.webhook = (await tgApi(env, 'setWebhook', { url: `${PANEL}/tg/bot`, secret_token: await whSecret(env), allowed_updates: ['message'], drop_pending_updates: true })).ok;
  out.commands = (await tgApi(env, 'setMyCommands', { commands: [
    { command: 'today', description: 'Зведення за 24 години' }, { command: 'week', description: 'Зведення за 7 днів' },
    { command: 'month', description: 'Зведення за 30 днів' }, { command: 'panel', description: 'Відкрити панель статистики' }] })).ok;
  out.menu = (await tgApi(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Панель', web_app: { url: `${PANEL}/tg/app` } } })).ok;
  out.name = (await tgApi(env, 'setMyName', { name: 'Bonaidea Stats' })).ok;
  out.short = (await tgApi(env, 'setMyShortDescription', { short_description: 'Приватна статистика проєктів Bonaidea: сайти, ігри, боти.' })).ok;
  out.desc = (await tgApi(env, 'setMyDescription', { description: 'Службовий бот Bonaidea. Щодня о 21:00 надсилає зведення відвідувань і подій усіх проєктів, а кнопка «Панель» відкриває повну статистику. Доступ лише для власника.' })).ok;
  try { // profile photo, if this Bot API version supports it
    const fd = new FormData(); fd.append('photo', JSON.stringify({ type: 'static', photo: 'attach://p' })); fd.append('p', new Blob([AVATAR], { type: 'image/jpeg' }), 'avatar.jpg');
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/setMyProfilePhoto`, { method: 'POST', body: fd }).then((x) => x.json());
    out.photo = r.ok ? true : (r.description || false);
  } catch (e) { out.photo = false; }
  if (out.webhook) SETUP = key;
  return { ok: !!out.webhook, ...out };
}

const NAMES = { slova: 'Питомі слова', maister: 'Майстер з нуля', site: 'bonaidea.pro' };
const HOSTS = { 'www.bonaidea.pro': 'сайт', 'bonaidea.pro': 'сайт', 'slova.bonaidea.pro': 'slova', 'maister.bonaidea.pro': 'maister', 'gyro.bonaidea.pro': 'gyro' };
async function windowStats(env, fromMs, toMs) {
  const p = { s: new Date(fromMs).toISOString(), e: new Date(toMs).toISOString() }, W = 'timestamp >= $s AND timestamp < $e';
  const run = async (query) => { try { const r = await env.SQL.query({ query, params: p }); return r.data || r.rows || []; } catch (e) { return []; } };
  const [views, users, evs] = await Promise.all([
    run(`SELECT requestHost AS host, COUNT(*) AS n FROM ${RUM} WHERE ${W} GROUP BY requestHost ORDER BY n DESC LIMIT 20`),
    run(`SELECT blob1 AS app, COUNT(DISTINCT blob3) AS u FROM ${EV} WHERE ${W} AND blob3 != '' GROUP BY blob1`),
    run(`SELECT blob1 AS app, blob2 AS ev, COUNT(*) AS n FROM ${EV} WHERE ${W} GROUP BY blob1, blob2`),
  ]);
  return { views, users, evs };
}
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('uk-UA');
const delta = (a, b) => { if (!b) return a ? ' ↑' : ''; const d = Math.round((a - b) / b * 100); return d === 0 ? ' =' : d > 0 ? ` ↑${d}%` : ` ↓${-d}%`; };
async function digest(env, days) {
  const now = Date.now(), span = days * 864e5;
  const [cur, prev] = await Promise.all([windowStats(env, now - span, now), windowStats(env, now - 2 * span, now - span)]);
  const sum = (L, k = 'n') => L.reduce((a, r) => a + (+r[k] || 0), 0);
  const ev = (L, app, name) => sum(L.evs.filter((r) => r.app === app && r.ev === name));
  const u = (L, app) => sum(L.users.filter((r) => r.app === app), 'u');
  const label = days === 1 ? '24 години' : days === 7 ? '7 днів' : `${days} днів`;
  const lines = [`<b>📊 Bonaidea · ${label}</b>`, ''];
  const v = sum(cur.views), vp = sum(prev.views);
  const byHost = {}; cur.views.forEach((r) => { const h = HOSTS[r.host] || r.host; byHost[h] = (byHost[h] || 0) + (+r.n || 0); });
  lines.push(`🌐 <b>Перегляди: ${fmt(v)}</b>${delta(v, vp)}`);
  if (v) lines.push('   ' + Object.entries(byHost).sort((a, b) => b[1] - a[1]).map(([h, n]) => `${h} ${fmt(n)}`).join(' · '));
  const apps = [...new Set([...cur.evs, ...prev.evs].map((r) => r.app))].filter((a) => a !== 'site');
  for (const a of apps) {
    const parts = [`${fmt(u(cur, a))} користувачів${delta(u(cur, a), u(prev, a))}`];
    const add = (name, txt) => { const n = ev(cur, a, name); if (n) parts.push(`${fmt(n)} ${txt}`); };
    add('open', 'відкриттів'); add('round', 'раундів'); add('lesson_done', 'уроків'); add('test_done', 'контрольних'); add('duel_finish', 'дуелей'); add('bot_start', 'нових у боті'); add('donate', '⭐ донатів'); add('js_error', '⚠️ помилок JS');
    lines.push('', `🎮 <b>${NAMES[a] || a}</b>`, '   ' + parts.join(' · '));
  }
  const briefs = ev(cur, 'site', 'brief_sent');
  lines.push('', `✉️ Брифи з сайту: <b>${fmt(briefs)}</b>`);
  if (!v && !apps.length) lines.push('', 'Даних за період поки немає.');
  return lines.join('\n');
}

async function telegram(req, env, url, ctx) {
  const h = { 'cache-control': 'no-store' };
  if (url.pathname === '/tg/health') return new Response(JSON.stringify(await setup(env)), { headers: { 'content-type': 'application/json', ...h } });
  if (url.pathname === '/tg/app') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer', ...h } });
  if (url.pathname === '/tg/api/summary' && req.method === 'POST') {
    const b = await req.json().catch(() => ({})); const user = await verifyInitData(b.initData, env.BOT_TOKEN);
    if (!user || !isAdmin(env, user.id)) return new Response('Forbidden', { status: 403, headers: h });
    const days = [1, 7, 30, 90].includes(Number(b.days)) ? Number(b.days) : 7;
    return new Response(JSON.stringify(await summary(env, days)), { headers: { 'content-type': 'application/json; charset=utf-8', ...h } });
  }
  if (url.pathname === '/tg/bot' && req.method === 'POST') {
    if (!env.BOT_TOKEN || !safeEq(req.headers.get('x-telegram-bot-api-secret-token') || '', await whSecret(env))) return new Response('Forbidden', { status: 403, headers: h });
    const up = await req.json().catch(() => ({})); const m = up.message;
    if (m && m.chat && m.chat.type === 'private') ctx.waitUntil((async () => {
      const say = (text, extra = {}) => tgApi(env, 'sendMessage', { chat_id: m.chat.id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
      if (!isAdmin(env, m.from && m.from.id)) return say('Це приватний бот статистики Bonaidea. Доступ лише для власника.');
      const cmd = String(m.text || '').split(/[\s@]/)[0];
      const kb = { reply_markup: { inline_keyboard: [[{ text: 'Відкрити панель', web_app: { url: `${PANEL}/tg/app` } }]] } };
      if (cmd === '/week') return say(await digest(env, 7), kb);
      if (cmd === '/month') return say(await digest(env, 30), kb);
      if (cmd === '/panel') return say('Повна статистика всіх проєктів:', kb);
      if (cmd === '/start') await say('Привіт! Тут зведення по всіх проєктах Bonaidea. Щодня о 21:00 надсилатиму підсумок за добу.\n\n/today — 24 години · /week — 7 днів · /month — 30 днів', kb);
      return say(await digest(env, 1), kb);
    })());
    return new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
  }
  return new Response('Not found', { status: 404, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    const u0 = new URL(req.url);
    if (u0.pathname.startsWith('/tg/')) return telegram(req, env, u0, ctx);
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
  // Daily digest at 21:00 Kyiv (cron is UTC: 19:00 in winter, 18:00 in summer; the other run exits).
  async scheduled(ev, env, ctx) {
    if (!env.BOT_TOKEN) return;
    const kyivHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hour12: false }).format(new Date()));
    if (kyivHour !== 21) return;
    ctx.waitUntil((async () => {
      await setup(env);
      const text = await digest(env, 1);
      for (const id of String(env.ADMIN_IDS || '').split(',').map((x) => x.trim()).filter(Boolean))
        await tgApi(env, 'sendMessage', { chat_id: id, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'Відкрити панель', web_app: { url: `${PANEL}/tg/app` } }]] } });
    })());
  },
};
