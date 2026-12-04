import { withTracking, botEvents, initUser } from './track.js';
// «Майстер з нуля» — сервер Telegram Mini App на Cloudflare Workers + D1.
// Роздає гру (static assets), приймає події й прогрес з перевіркою initData, обслуговує бота,
// надсилає нагадування про серію (cron) і віддає статистику для розробника.
const DAY = 864e5;
const APP_VERSION = '1.1.1';
const EVENT_NAMES = new Set(['app_open', 'app_hide', 'onb', 'onb_done', 'course', 'lesson_start', 'lesson_done', 'lesson_quit', 'answer', 'test_start', 'test_done', 'review_start', 'review_done', 'energy_out', 'sim_open', 'achievement', 'level_up', 'streak', 'pro_view', 'pro_checkout', 'pro_activated', 'pro_cancel', 'org_lead', 'export', 'import', 'setting', 'safety_view', 'fullscreen', 'fullscreen_failed', 'home_screen_prompt', 'home_screen_added', 'invite', 'js_error']);

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function whSecret(env) {
  if (env.WEBHOOK_SECRET) return env.WEBHOOK_SECRET;
  if (!env.BOT_TOKEN) return '';
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('maister-webhook:' + env.BOT_TOKEN));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
}
function safeEq(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

/* ===== Перевірка initData (HMAC-SHA-256, як описано в документації Telegram Mini Apps) ===== */
let secretCache = { token: '', key: null };
async function secretKey(botToken) {
  if (secretCache.token === botToken && secretCache.key) return secretCache.key;
  const k1 = await crypto.subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const secret = await crypto.subtle.sign('HMAC', k1, enc.encode(botToken));
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  secretCache = { token: botToken, key }; return key;
}
export async function verifyInitData(initData, botToken, maxAgeSec = 7 * 86400) {
  if (!initData || typeof initData !== 'string' || initData.length > 4096 || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash'); if (!hash) return null;
  params.delete('hash');
  const dcs = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const sig = hex(await crypto.subtle.sign('HMAC', await secretKey(botToken), enc.encode(dcs)));
  if (!safeEq(sig, hash)) return null;
  const auth = Number(params.get('auth_date')); if (!auth || Date.now() / 1000 - auth > maxAgeSec) return null;
  let user = null; try { user = JSON.parse(params.get('user') || 'null'); } catch (e) { }
  if (!user || !user.id) return null;
  return { user, start_param: params.get('start_param') || '', auth_date: auth };
}

/* ===== Telegram Bot API ===== */
const tgBase = (env) => `${env.TG_API || 'https://api.telegram.org'}/bot${env.BOT_TOKEN}`;
async function tg(env, method, body) {
  const r = await fetch(`${tgBase(env)}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let d = null; try { d = await r.json(); } catch (e) { }
  return d || { ok: false, error_code: r.status };
}
async function sendSticker(env, origin, chatId, name) {
  const row = await env.DB.prepare('SELECT file_id FROM stickers WHERE name=?').bind(name).first();
  if (row && row.file_id) return tg(env, 'sendSticker', { chat_id: chatId, sticker: row.file_id });
  const asset = await env.ASSETS.fetch(new Request(`${origin}/tgs/${name}.tgs`));
  if (!asset.ok) return null;
  const fd = new FormData(); fd.append('chat_id', String(chatId)); fd.append('sticker', new File([await asset.arrayBuffer()], `${name}.tgs`, { type: 'application/x-tgsticker' }));
  const r = await fetch(`${tgBase(env)}/sendSticker`, { method: 'POST', body: fd }); let d = null; try { d = await r.json(); } catch (e) { }
  const fid = d && d.ok && d.result && d.result.sticker && d.result.sticker.file_id;
  if (fid) await env.DB.prepare('INSERT OR REPLACE INTO stickers(name, file_id) VALUES(?, ?)').bind(name, fid).run();
  return d;
}
const playKb = (url, text = 'Грати') => ({ inline_keyboard: [[{ text, web_app: { url } }]] });
const isAdmin = (env, id) => String(env.ADMIN_IDS || '').split(',').map(s => s.trim()).filter(Boolean).includes(String(id));

/* ===== Користувачі ===== */
async function upsertUser(env, u, extra = {}) {
  const now = Date.now();
  const existing = await env.DB.prepare('SELECT id, start_param FROM users WHERE id=?').bind(u.id).first();
  const sp = (extra.start_param || '').slice(0, 64);
  let ref = null; const m = /^ref_(\d{1,20})$/.exec(sp); if (m && m[1] !== String(u.id)) ref = Number(m[1]);
  if (!existing) {
    await env.DB.prepare(`INSERT INTO users(id, first_name, username, lang, is_premium, platform, tg_version, app_version, start_param, ref_by, first_seen, last_seen, sessions, bot_started)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(u.id, (u.first_name || '').slice(0, 64), (u.username || '').slice(0, 64), (u.language_code || '').slice(0, 8), u.is_premium ? 1 : 0,
      (extra.platform || '').slice(0, 16), (extra.tg || '').slice(0, 8), (extra.app || '').slice(0, 12), sp || null, ref, now, now, extra.session ? 1 : 0, extra.bot ? 1 : 0).run();
    return { isNew: true };
  }
  await env.DB.prepare(`UPDATE users SET first_name=?, username=?, lang=?, is_premium=?, last_seen=?,
      platform=COALESCE(NULLIF(?, ''), platform), tg_version=COALESCE(NULLIF(?, ''), tg_version), app_version=COALESCE(NULLIF(?, ''), app_version),
      sessions=sessions+?, bot_started=MAX(bot_started, ?), blocked=CASE WHEN ?=1 THEN 0 ELSE blocked END,
      start_param=COALESCE(start_param, NULLIF(?, '')) WHERE id=?`)
    .bind((u.first_name || '').slice(0, 64), (u.username || '').slice(0, 64), (u.language_code || '').slice(0, 8), u.is_premium ? 1 : 0, now,
      extra.platform || '', extra.tg || '', extra.app || '', extra.session ? 1 : 0, extra.bot ? 1 : 0, extra.bot ? 1 : 0, sp, u.id).run();
  return { isNew: false };
}

/* ===== API гри ===== */
async function readBody(req, limit = 262144) {
  const t = await req.text(); if (t.length > limit) throw new Error('too large');
  return JSON.parse(t);
}
async function apiSession(req, env) {
  const b = await readBody(req, 8192); const v = await verifyInitData(b.initData, env.BOT_TOKEN);
  if (!v) return json({ ok: false, error: 'bad initData' }, 401);
  const c = b.client || {};
  await upsertUser(env, v.user, { start_param: v.start_param || c.sp, platform: c.platform, tg: c.tg, app: c.app, session: true });
  const sid = String(b.sid || '').slice(0, 32) || crypto.randomUUID();
  await env.DB.prepare('INSERT OR IGNORE INTO sessions(id, user_id, started, platform, tg_version, app_version, start_param, scheme, fs, vw, vh) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .bind(sid, v.user.id, Date.now(), String(c.platform || '').slice(0, 16), String(c.tg || '').slice(0, 8), String(c.app || '').slice(0, 12), String(v.start_param || '').slice(0, 64), c.scheme === 'dark' ? 'dark' : 'light', c.fs ? 1 : 0, Number(c.vw) | 0, Number(c.vh) | 0).run();
  const p = await env.DB.prepare('SELECT state FROM progress WHERE user_id=?').bind(v.user.id).first();
  return json({ ok: true, state: p ? p.state : null, serverTime: Date.now() });
}
function eventRow(uid, sid, e) {
  const p = e.p && typeof e.p === 'object' ? e.p : {};
  const unit = p.l ?? p.ch ?? p.src ?? p.w ?? p.id ?? p.plan ?? p.k ?? p.step ?? p.level ?? null;
  const ok = p.ok ?? p.pass ?? null;
  const val = p.acc ?? p.score ?? p.secs ?? p.n ?? p.v ?? null;
  let props = JSON.stringify(p); if (props.length > 600) props = props.slice(0, 600);
  return [uid, sid, e.n, unit === null ? null : String(unit).slice(0, 40), p.q ? String(p.q).slice(0, 60) : null, ok === null ? null : (ok ? 1 : 0), typeof val === 'number' && isFinite(val) ? val : null, props, Number(e.t)];
}
async function apiEvents(req, env) {
  const b = await readBody(req, 65536); const v = await verifyInitData(b.initData, env.BOT_TOKEN);
  if (!v) return json({ ok: false }, 401);
  const now = Date.now(), sid = String(b.sid || '').slice(0, 32);
  const evs = (Array.isArray(b.events) ? b.events : []).slice(0, 50).filter(e => e && EVENT_NAMES.has(e.n) && Number(e.t) > now - 3 * DAY && Number(e.t) < now + 60000);
  if (evs.length) {
    const st = env.DB.prepare('INSERT INTO events(user_id, sid, name, unit, q, ok, val, props, ts) VALUES(?,?,?,?,?,?,?,?,?)');
    await env.DB.batch([...evs.map(e => st.bind(...eventRow(v.user.id, sid, e))), env.DB.prepare('UPDATE users SET last_seen=? WHERE id=?').bind(now, v.user.id)]);
  }
  return json({ ok: true, n: evs.length });
}
async function apiState(req, env) {
  const b = await readBody(req, 262144); const v = await verifyInitData(b.initData, env.BOT_TOKEN);
  if (!v) return json({ ok: false }, 401);
  if (typeof b.state !== 'string' || b.state.length > 200000) return json({ ok: false, error: 'state' }, 400);
  try { JSON.parse(b.state); } catch (e) { return json({ ok: false, error: 'state json' }, 400); }
  const s = b.sum || {}; const n = (x, max = 1e9) => Math.max(0, Math.min(max, Number(x) | 0));
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO progress(user_id, state, xp, level, lessons, tests, streak, best, last_day, pro, updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET state=excluded.state, xp=excluded.xp, level=excluded.level, lessons=excluded.lessons, tests=excluded.tests, streak=excluded.streak, best=excluded.best, last_day=excluded.last_day, pro=excluded.pro, updated=excluded.updated`)
      .bind(v.user.id, b.state, n(s.xp), n(s.level, 10), n(s.lessons, 999), n(s.tests, 99), n(s.streak, 9999), n(s.best, 9999), /^\d{4}-\d\d-\d\d$/.test(s.lastDay || '') ? s.lastDay : null, s.pro ? 1 : 0, Date.now()),
    env.DB.prepare('UPDATE users SET lb=?, app_name=?, last_seen=? WHERE id=?').bind(s.lb === 0 ? 0 : 1, String(s.name || '').slice(0, 24), Date.now(), v.user.id)
  ]);
  return json({ ok: true });
}
async function apiLeaderboard(req, env) {
  const b = await readBody(req, 8192); const v = await verifyInitData(b.initData, env.BOT_TOKEN);
  if (!v) return json({ ok: false }, 401);
  const top = (await env.DB.prepare(`SELECT u.id, COALESCE(NULLIF(u.app_name, ''), u.first_name) AS name, p.xp FROM progress p JOIN users u ON u.id = p.user_id
    WHERE u.lb = 1 AND p.xp > 0 ORDER BY p.xp DESC LIMIT 20`).all()).results || [];
  const mine = await env.DB.prepare('SELECT xp FROM progress WHERE user_id=?').bind(v.user.id).first();
  let me = null;
  if (mine) { const r = await env.DB.prepare('SELECT COUNT(*) AS c FROM progress p JOIN users u ON u.id=p.user_id WHERE u.lb=1 AND p.xp > ?').bind(mine.xp).first(); me = { rank: (r ? r.c : 0) + 1, xp: mine.xp }; }
  return json({ ok: true, top: top.map(t => ({ name: String(t.name || 'Учень').slice(0, 24), xp: t.xp, me: t.id === v.user.id })), me });
}

/* ===== Статистика для розробника ===== */
async function adminAuth(req, env, b) {
  const url = new URL(req.url);
  const key = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('key') || (b && b.key) || '';
  if (env.ADMIN_KEY && key && safeEq(key, env.ADMIN_KEY)) return true;
  if (b && b.initData) { const v = await verifyInitData(b.initData, env.BOT_TOKEN, 86400); if (v && isAdmin(env, v.user.id)) return true; }
  return false;
}
function kyivOffsetMin(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Kyiv', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).reduce((a, x) => (a[x.type] = x.value, a), {});
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute); return Math.round((asUTC - d.getTime()) / 60000);
}
async function apiStats(req, env) {
  let b = {}; if (req.method === 'POST') { try { b = await readBody(req, 8192); } catch (e) { } }
  if (!(await adminAuth(req, env, b))) return json({ ok: false, error: 'forbidden' }, 403);
  const days = Math.max(7, Math.min(180, Number(new URL(req.url).searchParams.get('days') || b.days || 30)));
  const now = Date.now(), off = kyivOffsetMin(), since = now - days * DAY;
  const dayStart = (() => { const k = new Date(now + off * 60000); k.setUTCHours(0, 0, 0, 0); return k.getTime() - off * 60000; })();
  const D = `date((%s/1000) + ${off * 60}, 'unixepoch')`;
  // Усі запити — одним пакетом D1 (на безкоштовному тарифі ліміт 50 підзапитів на виклик)
  const S = {}; const add = (k, sql, ...a) => { S[k] = env.DB.prepare(sql).bind(...a); };
  add('tot', 'SELECT COUNT(*) AS users, SUM(ref_by IS NOT NULL) AS referred FROM users');
  add('today', 'SELECT COUNT(*) AS n FROM users WHERE first_seen>=?', dayStart);
  add('act', `SELECT (SELECT COUNT(DISTINCT user_id) FROM sessions WHERE started>=?) AS dau, (SELECT COUNT(DISTINCT user_id) FROM sessions WHERE started>=?) AS wau, (SELECT COUNT(DISTINCT user_id) FROM sessions WHERE started>=?) AS mau`, dayStart, now - 7 * DAY, now - 30 * DAY);
  add('sess', 'SELECT COUNT(*) AS total, SUM(started>=?) AS today FROM sessions', dayStart);
  add('bot', 'SELECT SUM(bot_started) AS started, SUM(blocked) AS blocked, SUM(bot_started=1 AND blocked=0 AND reminders=1) AS reminders FROM users');
  add('avgS', `SELECT AVG(val) AS secs FROM events WHERE name='app_hide' AND ts>=? AND val>0 AND val<7200`, since);
  add('evc', `SELECT name, COUNT(*) AS n, COUNT(DISTINCT user_id) AS u FROM events WHERE ts>=? AND name IN ('lesson_done','test_done','review_done','pro_activated','org_lead','invite','energy_out','js_error','home_screen_added') GROUP BY name`, since);
  add('passed', `SELECT COUNT(*) AS n FROM events WHERE name='test_done' AND ok=1 AND ts>=?`, since);
  add('s0', `SELECT ${D.replace('%s', 'first_seen')} AS d, COUNT(*) AS n FROM users WHERE first_seen>=? GROUP BY d`, since);
  add('s1', `SELECT ${D.replace('%s', 'started')} AS d, COUNT(DISTINCT user_id) AS n, COUNT(*) AS s FROM sessions WHERE started>=? GROUP BY d`, since);
  add('s2', `SELECT ${D.replace('%s', 'ts')} AS d, COUNT(*) AS n FROM events WHERE name='lesson_done' AND ts>=? GROUP BY d`, since);
  add('s3', `SELECT ${D.replace('%s', 'ts')} AS d, COUNT(*) AS n, AVG(ok) AS acc FROM events WHERE name='answer' AND ts>=? GROUP BY d`, since);
  const fsteps = [['Відкрили гру', null, null, null], ['Онбординг', 'onb_done', null, null], ['Почали урок 1.1', 'lesson_start', '1.1', null], ['Завершили 1.1', 'lesson_done', '1.1', null]];
  for (let c = 1; c <= 8; c++) fsteps.push([`Контрольна гл. ${c} ✓`, 'test_done', 'c' + c, 1]);
  fsteps.forEach(([label, name, unit, ok], i) => {
    if (!name) add('f' + i, 'SELECT COUNT(*) AS n FROM users WHERE first_seen>=?', since);
    else add('f' + i, `SELECT COUNT(DISTINCT e.user_id) AS n FROM events e JOIN users u ON u.id=e.user_id WHERE u.first_seen>=? AND e.name=? ${unit ? 'AND e.unit=?' : ''} ${ok ? 'AND e.ok=1' : ''}`, ...[since, name].concat(unit ? [unit] : []));
  });
  add('ls', `SELECT unit, COUNT(*) AS n, COUNT(DISTINCT user_id) AS u FROM events WHERE name='lesson_start' AND ts>=? GROUP BY unit`, since);
  add('ld', `SELECT unit, COUNT(*) AS n, COUNT(DISTINCT user_id) AS u, AVG(val) AS acc, AVG(json_extract(props,'$.secs')) AS secs, AVG(json_extract(props,'$.stars')) AS stars FROM events WHERE name='lesson_done' AND ts>=? GROUP BY unit`, since);
  add('lq', `SELECT unit, COUNT(*) AS n FROM events WHERE name='lesson_quit' AND ts>=? GROUP BY unit`, since);
  const minN = Number(new URL(req.url).searchParams.get('minN') || 3);
  add('hard', `SELECT q, unit, COUNT(*) AS n, 1.0 - AVG(ok) AS wrong FROM events WHERE name='answer' AND ts>=? AND q IS NOT NULL GROUP BY q HAVING n>=? ORDER BY wrong DESC, n DESC LIMIT 15`, since, minN);
  add('tests', `SELECT unit, COUNT(*) AS n, AVG(val) AS score, AVG(ok) AS pass FROM events WHERE name='test_done' AND ts>=? GROUP BY unit ORDER BY unit`, since);
  add('plat', `SELECT COALESCE(NULLIF(platform,''),'лише бот') AS k, COUNT(*) AS n FROM users GROUP BY k ORDER BY n DESC`);
  add('tgv', `SELECT COALESCE(NULLIF(tg_version,''),'лише бот') AS k, COUNT(*) AS n FROM users GROUP BY k ORDER BY n DESC LIMIT 8`);
  add('appv', `SELECT COALESCE(NULLIF(app_version,''),'лише бот') AS k, COUNT(*) AS n FROM users GROUP BY k ORDER BY n DESC LIMIT 8`);
  add('lang', `SELECT COALESCE(NULLIF(lang,''),'невідомо') AS k, COUNT(*) AS n FROM users GROUP BY k ORDER BY n DESC LIMIT 8`);
  add('src', `SELECT CASE WHEN start_param IS NULL OR start_param='' THEN '(прямий вхід)' WHEN start_param LIKE 'ref\\_%' ESCAPE '\\' THEN 'ref_* (запрошення друзів)' ELSE start_param END AS k,
      COUNT(*) AS n, SUM(EXISTS(SELECT 1 FROM events e WHERE e.user_id=u.id AND e.name='lesson_done')) AS activated FROM users u GROUP BY k ORDER BY n DESC LIMIT 20`);
  add('sims', `SELECT unit AS k, COUNT(*) AS n, COUNT(DISTINCT user_id) AS u FROM events WHERE name='sim_open' AND ts>=? GROUP BY unit ORDER BY n DESC`, since);
  add('levels', `SELECT level AS k, COUNT(*) AS n, AVG(xp) AS xp FROM progress GROUP BY level ORDER BY level`);
  add('errs', `SELECT json_extract(props,'$.m') AS k, json_extract(props,'$.at') AS at, COUNT(*) AS n FROM events WHERE name='js_error' AND ts>=? GROUP BY k ORDER BY n DESC LIMIT 10`, since);
  add('names', `SELECT name AS k, COUNT(*) AS n, COUNT(DISTINCT user_id) AS u FROM events WHERE ts>=? GROUP BY name ORDER BY n DESC`, since);
  add('recent', `SELECT user_id, name, unit, ok, val, ts FROM events ORDER BY id DESC LIMIT 40`);
  add('scheme', `SELECT scheme AS k, COUNT(*) AS n, AVG(fs) AS fs FROM sessions WHERE started>=? GROUP BY scheme`, since);
  [1, 7, 30].forEach(N => add('r' + N, `SELECT COUNT(*) AS total, SUM(EXISTS(SELECT 1 FROM sessions s WHERE s.user_id=u.id AND s.started>=u.first_seen+? AND s.started<u.first_seen+?)) AS kept FROM users u WHERE u.first_seen<=? AND u.first_seen>=?`, N * DAY, (N + 1) * DAY, now - (N + 1) * DAY, now - (N + 91) * DAY));
  const keys = Object.keys(S), res = await env.DB.batch(keys.map(k => S[k]));
  const R = {}; keys.forEach((k, i) => { R[k] = (res[i] && res[i].results) || []; });
  const one = k => R[k][0] || {}, all = k => R[k];
  const tot = one('tot'), today = one('today'), act = one('act'), sess = one('sess'), bot = one('bot'), avgS = one('avgS'), passed = one('passed');
  const names = ['lesson_done', 'test_done', 'review_done', 'pro_activated', 'org_lead', 'invite', 'energy_out', 'js_error', 'home_screen_added'];
  const evc = Object.fromEntries(names.map(n => { const r = all('evc').find(x => x.name === n); return [n, { n: r ? r.n : 0, u: r ? r.u : 0 }]; }));
  const series = ['s0', 's1', 's2', 's3'].map(all);
  const daily = []; for (let i = days - 1; i >= 0; i--) { const d = new Date(now + off * 60000 - i * DAY).toISOString().slice(0, 10); const f = (arr, k = 'n') => { const r = arr.find(x => x.d === d); return r ? r[k] : 0; }; const a3 = series[3].find(x => x.d === d); daily.push({ d, newUsers: f(series[0]), active: f(series[1]), sessions: f(series[1], 's'), lessons: f(series[2]), answers: f(series[3]), acc: a3 ? Math.round(a3.acc * 100) : null }); }
  const funnel = fsteps.map(([label], i) => ({ label, n: one('f' + i).n || 0 }));
  const ls = all('ls'), ld = all('ld'), lq = all('lq');
  const units = [...new Set([...ls, ...ld].map(r => r.unit))].filter(Boolean);
  const lessons = units.map(u => { const s = ls.find(r => r.unit === u) || {}, d = ld.find(r => r.unit === u) || {}, qq = lq.find(r => r.unit === u) || {}; return { unit: u, starts: s.u || 0, done: d.u || 0, completions: d.n || 0, acc: d.acc == null ? null : Math.round(d.acc), secs: d.secs == null ? null : Math.round(d.secs), stars: d.stars == null ? null : +d.stars.toFixed(2), quits: qq.n || 0 }; });
  const hard = all('hard'), tests = all('tests'), plat = all('plat'), tgv = all('tgv'), appv = all('appv'), lang = all('lang'), src = all('src'), sims = all('sims'), levels = all('levels'), errs = all('errs'), names2 = all('names'), recent = all('recent'), scheme = all('scheme');
  const ret = [1, 7, 30].map(N => { const r = one('r' + N); return { day: N, total: r.total || 0, kept: r.kept || 0 }; });
  return json({ ok: true, generated: now, days, tzOffsetMin: off,
    totals: { users: tot.users || 0, referred: tot.referred || 0, newToday: today.n || 0, dau: act.dau || 0, wau: act.wau || 0, mau: act.mau || 0, sessions: sess.total || 0, sessionsToday: sess.today || 0,
      botStarted: bot.started || 0, blocked: bot.blocked || 0, remindersOn: bot.reminders || 0, avgSessionSecs: avgS.secs ? Math.round(avgS.secs) : null, testsPassed: passed.n || 0, events: evc },
    daily, funnel, lessons, hard, tests, retention: ret,
    platforms: plat, tgVersions: tgv, appVersions: appv, languages: lang, sources: src, sims, levels, errors: errs, eventNames: names2, scheme,
    recent: recent.map(r => ({ ...r, user: '…' + String(r.user_id).slice(-4) })).map(({ user_id, ...r }) => r) });
}
async function apiExport(req, env) {
  if (!(await adminAuth(req, env, null))) return new Response('forbidden', { status: 403 });
  const url = new URL(req.url), type = url.searchParams.get('type') || 'users';
  const days = Math.max(1, Math.min(180, Number(url.searchParams.get('days') || 30)));
  const rows = type === 'events'
    ? (await env.DB.prepare('SELECT id, user_id, sid, name, unit, q, ok, val, props, ts FROM events WHERE ts>=? ORDER BY id LIMIT 50000').bind(Date.now() - days * DAY).all()).results
    : (await env.DB.prepare(`SELECT u.id, u.first_name, u.username, u.lang, u.platform, u.tg_version, u.app_version, u.start_param, u.ref_by, u.first_seen, u.last_seen, u.sessions, u.bot_started, u.blocked, u.reminders,
        p.xp, p.level, p.lessons, p.tests, p.streak, p.best, p.last_day, p.pro FROM users u LEFT JOIN progress p ON p.user_id=u.id ORDER BY u.first_seen`).all()).results;
  const cols = rows.length ? Object.keys(rows[0]) : ['empty'];
  const cell = v => v == null ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const csv = '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\n');
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="maister-${type}-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' } });
}

/* ===== Бот (webhook) ===== */
async function bot(req, env, origin) {
  const whs = await whSecret(env);
  if (!whs || !safeEq(req.headers.get('x-telegram-bot-api-secret-token') || '', whs)) return new Response('forbidden', { status: 403 });
  const up = await req.json().catch(() => ({}));
  const appUrl = env.APP_URL || origin;
  if (up.my_chat_member) {
    const st = up.my_chat_member.new_chat_member && up.my_chat_member.new_chat_member.status, uid = up.my_chat_member.from && up.my_chat_member.from.id;
    if (uid) await env.DB.prepare('UPDATE users SET blocked=? WHERE id=?').bind(st === 'kicked' ? 1 : 0, uid).run();
    return json({ ok: true });
  }
  const msg = up.message; if (!msg || !msg.from || msg.chat.type !== 'private') return json({ ok: true });
  const text = (msg.text || '').trim(), [cmd, ...rest] = text.split(/\s+/), arg = rest.join(' ');
  const u = msg.from, chat = msg.chat.id;
  const say = (t, extra = {}) => tg(env, 'sendMessage', { chat_id: chat, text: t, parse_mode: 'HTML', ...extra });
  if (cmd === '/start') {
    const sp = /^[A-Za-z0-9_-]{1,64}$/.test(arg) ? arg : '';
    const r = await upsertUser(env, u, { start_param: sp, bot: true });
    if (r.isNew) await env.DB.prepare(`INSERT INTO events(user_id, sid, name, unit, props, ts) VALUES(?, 'bot', 'app_open', 'bot_start', ?, ?)`).bind(u.id, JSON.stringify({ sp }), Date.now()).run();
    await sendSticker(env, origin, chat, 'iskra_happy');
    const url = appUrl + (sp ? `?startapp=${encodeURIComponent(sp)}` : '');
    await say(`Привіт${u.first_name ? ', ' + escapeHtml(u.first_name) : ''}! Я Іскра.\n\n<b>«Майстер з нуля: Електрика»</b> — гра-курс українською: уроки по 3–5 хвилин, живі схеми й симуляції, серія днів і рейтинг.\n\nЦе теоретичний курс. Він не замінює професійного навчання, допуску до електроробіт і навчання з охорони праці.`, { reply_markup: playKb(url, 'Грати') });
    return json({ ok: true });
  }
  if (cmd === '/progress') {
    const p = await env.DB.prepare('SELECT xp, level, lessons, tests, streak, best FROM progress WHERE user_id=?').bind(u.id).first();
    const L = ['Учень', 'Підмайстер', 'Монтажник', 'Майстер'];
    await say(p ? `Твій прогрес:\n• рівень: <b>${L[p.level] || L[0]}</b>, ${p.xp} XP\n• уроків: ${p.lessons}/31, контрольних: ${p.tests}/8\n• серія: ${p.streak} (найкраща ${p.best})` : 'Прогресу ще немає. Почни перший урок — це 4 хвилини.', { reply_markup: playKb(appUrl) });
    return json({ ok: true });
  }
  if (cmd === '/reminders') {
    const row = await env.DB.prepare('SELECT reminders FROM users WHERE id=?').bind(u.id).first();
    const on = arg === 'on' ? 1 : arg === 'off' ? 0 : row && row.reminders ? 0 : 1;
    await upsertUser(env, u, { bot: true }); await env.DB.prepare('UPDATE users SET reminders=? WHERE id=?').bind(on, u.id).run();
    await say(on ? 'Нагадування про серію увімкнено. Напишу ввечері, якщо серія під загрозою.' : 'Нагадування вимкнено. Увімкнути знову: /reminders');
    return json({ ok: true });
  }
  if (cmd === '/stats' && isAdmin(env, u.id)) {
    await say('Статистика для розробника:', { reply_markup: playKb(appUrl.replace(/\/$/, '') + '/admin.html', 'Відкрити статистику') });
    return json({ ok: true });
  }
  if (cmd === '/stats' && !String(env.ADMIN_IDS || '').trim()) {
    await say(`Адміністратора ще не задано. Твій Telegram id: ${u.id}. Додай його в ADMIN_IDS (wrangler.jsonc) і перевидай воркер.`);
    return json({ ok: true });
  }
  await say('Команди:\n/start — почати гру\n/progress — мій прогрес\n/reminders — нагадування про серію (увімк./вимк.)', { reply_markup: playKb(appUrl) });
  return json({ ok: true });
}
const escapeHtml = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/* ===== Нагадування про серію (cron) ===== */
export async function reminders(env, origin) {
  const off = kyivOffsetMin(); const now = Date.now();
  const today = new Date(now + off * 60000).toISOString().slice(0, 10), yday = new Date(now + off * 60000 - DAY).toISOString().slice(0, 10);
  const rows = (await env.DB.prepare(`SELECT u.id, u.first_name, p.streak FROM users u JOIN progress p ON p.user_id=u.id
    WHERE u.bot_started=1 AND u.blocked=0 AND u.reminders=1 AND p.last_day=? AND p.streak>=1 AND (u.reminded_day IS NULL OR u.reminded_day<>?) LIMIT 20`).bind(yday, today).all()).results || [];
  let sent = 0;
  for (const r of rows) {
    const d = await tg(env, 'sendMessage', { chat_id: r.id, text: `🔥 Серія ${r.streak} ${r.streak === 1 ? 'день' : r.streak < 5 ? 'дні' : 'днів'} згорить опівночі.\n5 хвилин уроку — і вона збережеться.`, reply_markup: playKb(env.APP_URL || origin, 'Зберегти серію') });
    if (d && d.ok) sent++;
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET reminded_day=?, blocked=? WHERE id=?').bind(today, d && d.error_code === 403 ? 1 : 0, r.id),
      env.DB.prepare(`INSERT INTO events(user_id, sid, name, unit, ok, ts) VALUES(?, 'cron', 'streak', 'reminder', ?, ?)`).bind(r.id, d && d.ok ? 1 : 0, now)
    ]);
  }
  return { candidates: rows.length, sent };
}

/* ===== Самоналаштування: таблиці + вебхук + команди при першому запиті (без ключів і консолі) ===== */
const SCHEMA = ["CREATE TABLE IF NOT EXISTS users (\n  id INTEGER PRIMARY KEY,            \n  first_name TEXT, username TEXT, app_name TEXT,\n  lang TEXT, is_premium INTEGER DEFAULT 0,\n  platform TEXT, tg_version TEXT, app_version TEXT,\n  start_param TEXT,                  \n  ref_by INTEGER,                    \n  first_seen INTEGER, last_seen INTEGER,\n  sessions INTEGER DEFAULT 0,\n  bot_started INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0,\n  reminders INTEGER DEFAULT 1, reminded_day TEXT,\n  lb INTEGER DEFAULT 1\n)", "CREATE INDEX IF NOT EXISTS ix_users_first ON users(first_seen)", "CREATE INDEX IF NOT EXISTS ix_users_last ON users(last_seen)", "CREATE TABLE IF NOT EXISTS progress (\n  user_id INTEGER PRIMARY KEY,\n  state TEXT,                        \n  xp INTEGER DEFAULT 0, level INTEGER DEFAULT 0, lessons INTEGER DEFAULT 0, tests INTEGER DEFAULT 0,\n  streak INTEGER DEFAULT 0, best INTEGER DEFAULT 0, last_day TEXT, pro INTEGER DEFAULT 0,\n  updated INTEGER\n)", "CREATE INDEX IF NOT EXISTS ix_progress_xp ON progress(xp)", "CREATE TABLE IF NOT EXISTS sessions (\n  id TEXT PRIMARY KEY, user_id INTEGER, started INTEGER,\n  platform TEXT, tg_version TEXT, app_version TEXT, start_param TEXT, scheme TEXT, fs INTEGER, vw INTEGER, vh INTEGER\n)", "CREATE INDEX IF NOT EXISTS ix_sessions_started ON sessions(started)", "CREATE INDEX IF NOT EXISTS ix_sessions_user ON sessions(user_id, started)", "CREATE TABLE IF NOT EXISTS events (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  user_id INTEGER, sid TEXT, name TEXT, unit TEXT, q TEXT, ok INTEGER, val REAL, props TEXT, ts INTEGER\n)", "CREATE INDEX IF NOT EXISTS ix_events_name_ts ON events(name, ts)", "CREATE INDEX IF NOT EXISTS ix_events_user_ts ON events(user_id, ts)", "CREATE INDEX IF NOT EXISTS ix_events_unit ON events(name, unit)", "CREATE INDEX IF NOT EXISTS ix_events_q ON events(q)", "CREATE TABLE IF NOT EXISTS stickers (name TEXT PRIMARY KEY, file_id TEXT)", "CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)"];
let SELF = null; // кеш на ізолят: { tok, bot }
async function selfSetup(env, origin) {
  if (!env.BOT_TOKEN || !env.DB) return null;
  const tok = (await whSecret(env)).slice(0, 12);
  if (SELF && SELF.tok === tok) return SELF;
  let row = null;
  try { row = await env.DB.prepare("SELECT v FROM meta WHERE k='setup'").first(); } catch (e) { row = null; }
  if (row && row.v) { try { const v = JSON.parse(row.v); if (v.tok === tok) return (SELF = v); } catch (e) { } }
  await env.DB.batch(SCHEMA.map(q => env.DB.prepare(q)));
  const appUrl = (env.APP_URL || origin).replace(/\/$/, '');
  const whs = await whSecret(env);
  const me = await tg(env, 'getMe', {});
  const bot = (me && me.result && me.result.username) || '';
  const hook = await tg(env, 'setWebhook', { url: appUrl + '/bot', secret_token: whs, allowed_updates: ['message', 'my_chat_member'], drop_pending_updates: true });
  await tg(env, 'setMyCommands', { commands: [{ command: 'start', description: 'Почати гру' }, { command: 'progress', description: 'Мій прогрес' }, { command: 'reminders', description: 'Нагадування про серію' }] });
  await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Грати', web_app: { url: appUrl } } });
  await tg(env, 'setMyShortDescription', { short_description: 'Гра-курс «Електрика з нуля»: 5 хвилин на день, симуляції, серія і рейтинг.' });
  if (!hook || !hook.ok) return null; // спробуємо знову з наступним запитом
  const v = { tok, bot, at: Date.now() };
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('setup', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(v)).run();
  return (SELF = v);
}

/* ===== Налаштування бота одним запитом ===== */
async function setup(req, env, origin) {
  const url = new URL(req.url);
  const whs = await whSecret(env);
  if (!whs || !safeEq(url.searchParams.get('key') || '', whs)) return new Response('forbidden', { status: 403 });
  const appUrl = env.APP_URL || origin;
  const out = {};
  out.webhook = await tg(env, 'setWebhook', { url: origin + '/bot', secret_token: whs, allowed_updates: ['message', 'my_chat_member'], drop_pending_updates: true });
  out.commands = await tg(env, 'setMyCommands', { commands: [{ command: 'start', description: 'Почати гру' }, { command: 'progress', description: 'Мій прогрес' }, { command: 'reminders', description: 'Нагадування про серію' }] });
  out.menu = await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Грати', web_app: { url: appUrl } } });
  out.desc = await tg(env, 'setMyShortDescription', { short_description: 'Гра-курс «Електрика з нуля»: 5 хвилин на день, симуляції, серія і рейтинг.' });
  return json(out);
}

const handler = {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = url.origin, p = url.pathname;
    try {
      if (p === '/config.js') { let st = null; try { st = await selfSetup(env, origin); } catch (e) { } return new Response(`window.MZ_CFG=${JSON.stringify({ api: '', bot: env.BOT_USERNAME || (st && st.bot) || '', ver: APP_VERSION })};`, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } }); }
      if (req.method === 'POST' && p === '/api/session') return await apiSession(req, env);
      if (req.method === 'POST' && p === '/api/events') return await apiEvents(req, env);
      if (req.method === 'POST' && p === '/api/state') return await apiState(req, env);
      if (req.method === 'POST' && p === '/api/leaderboard') return await apiLeaderboard(req, env);
      if (p === '/api/admin/stats') return await apiStats(req, env);
      if (p === '/api/admin/export') return await apiExport(req, env);
      if (req.method === 'POST' && p === '/bot') return await bot(req, env, origin);
      if (p === '/setup') return await setup(req, env, origin);
      if (p === '/health') { let st = null, err = null; try { st = await selfSetup(env, origin); } catch (e) { err = String(e && e.message || e).slice(0, 200); } return json({ ok: true, version: APP_VERSION, bot: st ? '@' + st.bot : null, telegram: st ? 'connected' : (env.BOT_TOKEN ? 'not yet' : 'no BOT_TOKEN secret'), err }); }
      if (p === '/__cron' && env.DEV === '1') return json(await reminders(env, origin)); // лише для локального тесту
    } catch (e) { return json({ ok: false, error: 'server' }, 500); }
    return env.ASSETS.fetch(req);
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(reminders(env, env.APP_URL || '')); }
};

// Central analytics (bona_events). Wrapper only reads a copy of the request after the response is ready.
const KEEP = new Set(['onb_done', 'lesson_done', 'test_done', 'review_done', 'sim_open', 'achievement', 'level_up', 'pro_view', 'invite', 'org_lead', 'js_error', 'home_screen_added']);
const mapMaister = (path, b) => {
  if (path === '/bot') return botEvents(b);
  const p = path.slice(5), u = initUser(b.initData), c = b.client || {}, base = { user: u.id, platform: c.platform ? 'telegram:' + String(c.platform).slice(0, 12) : (b.initData ? 'telegram' : 'web') };
  if (p === 'session') return [['open', { ...base, source: (u.sp || String(c.sp || '')).replace(/\d{5,}$/, '').slice(0, 24) }]];
  if (p === 'events') return (Array.isArray(b.events) ? b.events : []).filter((e) => e && KEEP.has(e.n)).slice(0, 30).map((e) => {
    const q = (e.p && typeof e.p === 'object') ? e.p : {};
    const unit = q.l ?? q.ch ?? q.src ?? q.id ?? q.k ?? q.level ?? '';
    const ok = q.ok ?? q.pass; const val = q.acc ?? q.score ?? q.secs ?? q.n ?? 0;
    return [e.n, { ...base, detail: String(unit).slice(0, 40), value: typeof val === 'number' ? val : 0, ok: ok === undefined || ok === null ? undefined : !!ok }];
  });
  return [];
};
export default withTracking('maister', handler, mapMaister);
