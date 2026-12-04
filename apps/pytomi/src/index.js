import { withTracking, botEvents, initUser } from './track.js';
// «Питомі слова» — Telegram Mini App + бот. Cloudflare Workers + D1.
const VERSION = '2.7.0';
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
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

const tg = async (env, method, body) => (await fetch(`${env.TG_API || 'https://api.telegram.org'}/bot${env.BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const whSecret = async env => hex(await crypto.subtle.digest('SHA-256', enc.encode('pytomi-webhook:' + env.BOT_TOKEN))).slice(0, 48);

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, anon INTEGER DEFAULT 0, remind INTEGER DEFAULT 0, last_day TEXT, streak INTEGER DEFAULT 0, reminded TEXT, state TEXT, points INTEGER DEFAULT 0, week TEXT, week_points INTEGER DEFAULT 0, last_round INTEGER DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS friends (a INTEGER, b INTEGER, PRIMARY KEY (a, b))',
  'CREATE TABLE IF NOT EXISTS chats (chat TEXT, user_id INTEGER, PRIMARY KEY (chat, user_id))',
  'CREATE TABLE IF NOT EXISTS duels (id TEXT PRIMARY KEY, owner INTEGER, words TEXT, created INTEGER)',
  'CREATE TABLE IF NOT EXISTS results (duel TEXT, user_id INTEGER, correct INTEGER, ms INTEGER, PRIMARY KEY (duel, user_id))',
  'CREATE TABLE IF NOT EXISTS suggestions (id INTEGER PRIMARY KEY AUTOINCREMENT, word TEXT UNIQUE, user_id INTEGER, created INTEGER, status TEXT DEFAULT \'new\', meaning TEXT, example TEXT, level INTEGER DEFAULT 2)',
  'CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, type TEXT, word TEXT DEFAULT \'\', text TEXT, status TEXT DEFAULT \'open\', note TEXT, created INTEGER)',
  'CREATE TABLE IF NOT EXISTS wordstats (word TEXT PRIMARY KEY, n INTEGER DEFAULT 0, ok INTEGER DEFAULT 0, ms INTEGER DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS donations (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, amount INTEGER, charge TEXT UNIQUE, created INTEGER, refunded INTEGER DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS guests (duel TEXT, key TEXT, name TEXT, correct INTEGER, ms INTEGER, PRIMARY KEY (duel, key))',
  'CREATE TABLE IF NOT EXISTS blocks (a INTEGER, b INTEGER, PRIMARY KEY (a, b))',
  'CREATE TABLE IF NOT EXISTS tour (week TEXT, user_id INTEGER, correct INTEGER DEFAULT 0, ms INTEGER DEFAULT 0, done INTEGER DEFAULT 0, PRIMARY KEY (week, user_id))',
  'CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, owner INTEGER, words TEXT, start INTEGER DEFAULT 0, created INTEGER)',
  'CREATE TABLE IF NOT EXISTS players (room TEXT, user_id INTEGER, done INTEGER DEFAULT 0, correct INTEGER DEFAULT 0, ms INTEGER DEFAULT 0, PRIMARY KEY (room, user_id))',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)'
];
let ready = null;
async function setup(env) {
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  for (const m of ['ALTER TABLE users ADD COLUMN hidden INTEGER DEFAULT 0', 'ALTER TABLE users ADD COLUMN team TEXT', 'ALTER TABLE duels ADD COLUMN mode TEXT'])
    await env.DB.prepare(m).run().catch(e => { if (!/duplicate column/i.test(String(e))) throw e; });
  if (!env.BOT_TOKEN) return '';
  const key = VERSION + ':' + env.APP_URL + ':' + await whSecret(env);
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k='setup'").first();
  const saved = row ? JSON.parse(row.v) : null;
  if (saved && saved.key === key) return saved.bot;
  const me = await tg(env, 'getMe', {});
  const wh = await tg(env, 'setWebhook', { url: env.APP_URL + '/bot', secret_token: await whSecret(env), allowed_updates: ['message', 'callback_query', 'pre_checkout_query'] });
  if (!me.ok || !wh.ok) throw new Error('telegram setup failed');
  await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Грати', web_app: { url: env.APP_URL } } });
  // Хто вже грав дуель, стає другом (якщо ніхто нікого не видаляв).
  await env.DB.prepare(`INSERT OR IGNORE INTO friends(a, b) SELECT x, y FROM (SELECT d.owner x, r.user_id y FROM duels d JOIN results r ON r.duel=d.id UNION SELECT r.user_id, d.owner FROM duels d JOIN results r ON r.duel=d.id)
    WHERE x<>y AND NOT EXISTS (SELECT 1 FROM blocks WHERE (a=x AND b=y) OR (a=y AND b=x))`).run();
  await env.DB.prepare("INSERT OR REPLACE INTO meta(k, v) VALUES('setup', ?)").bind(JSON.stringify({ key, bot: me.result.username })).run();
  return me.result.username;
}
const boot = env => ready || (ready = setup(env).catch(e => { ready = null; throw e; }));
const admins = env => String(env.ADMIN_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
const kyivDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' });
const weekKey = () => String(Math.floor((Date.parse(kyivDay()) / 864e5 + 3) / 7));
const int = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;

/* ===== Тікети й щоденний аналіз =====
   Автоматично змінюються лише безпечні параметри: довжина кола, складність нових слів, приховання слова з помилкою.
   Критична маса — MASS різних людей. Текст тікета ніколи не виконується, він лише читається адміністратором. */
const MASS = 3, TYPES = { word: 'помилка в слові', long: 'кола задовгі', short: 'кола закороткі', hard: 'заскладно', easy: 'залегко', bug: 'щось не працює', idea: 'ідея' };
const STATUS = { open: 'відкритий', done: 'виконано', later: 'відкладено', rejected: 'відхилено' };
const DEFAULTS = { round: 10, shift: 0, hidden: [], changed: {} };
async function getConfig(env) { const r = await env.DB.prepare("SELECT v FROM meta WHERE k='config'").first(); return { ...DEFAULTS, ...(r ? JSON.parse(r.v) : {}) }; }
const setMeta = (env, k, v) => env.DB.prepare('INSERT OR REPLACE INTO meta(k, v) VALUES(?, ?)').bind(k, v).run();
async function setStatus(env, id, status, note) {
  const t = await env.DB.prepare('SELECT user_id, status FROM tickets WHERE id=?').bind(id).first(); if (!t) return false;
  await env.DB.prepare('UPDATE tickets SET status=?, note=? WHERE id=?').bind(status, note || null, id).run();
  if (status !== t.status && status !== 'open') await tg(env, 'sendMessage', { chat_id: t.user_id, text: `Тікет #${id}: ${STATUS[status]}.${note ? '\n' + note : ''}` }).catch(() => { });
  return true;
}
export async function analyze(env) {
  const cfg = await getConfig(env), today = Date.parse(kyivDay()) / 864e5, log = [];
  const open = (await env.DB.prepare("SELECT id, user_id, type, word FROM tickets WHERE status='open' ORDER BY id LIMIT 500").all()).results;
  const people = list => new Set(list.map(t => t.user_id)).size, of = type => open.filter(t => t.type === type);
  const close = async (list, status, note) => { for (const t of list.slice(0, 15)) await setStatus(env, t.id, status, note); };
  for (const word of new Set(of('word').map(t => t.word))) {
    const list = of('word').filter(t => t.word === word); if (people(list) < MASS) continue;
    if (cfg.hidden.length >= 20) { log.push(`«${word}»: ліміт прихованих слів, перевір вручну.`); continue; }
    if (!cfg.hidden.includes(word)) cfg.hidden.push(word);
    log.push(`Приховано слово «${word}» до перевірки.`); await close(list, 'done', 'Слово приховано до перевірки.');
  }
  for (const [key, up, down, step, min, max, label] of [['round', 'short', 'long', 2, 6, 14, 'Слів у колі'], ['shift', 'easy', 'hard', 1, -1, 1, 'Зсув складності']]) {
    const a = of(up), b = of(down), net = people(a) - people(b); if (Math.abs(net) < MASS) continue;
    if (today - (cfg.changed[key] || 0) < 7) continue; // не частіше разу на тиждень
    const next = Math.max(min, Math.min(max, cfg[key] + Math.sign(net) * step)), list = net > 0 ? a : b;
    if (next === cfg[key]) { await close(list, 'later', 'Досягнуто межі автоматичних змін.'); log.push(`${label}: межа ${next}.`); continue; }
    log.push(`${label}: ${cfg[key]} → ${next}.`); cfg[key] = next; cfg.changed[key] = today; await close(list, 'done', `${label}: тепер ${next}.`);
  }
  for (const type of ['bug', 'idea']) if (people(of(type)) >= MASS) log.push(`Зібралась критична маса: ${TYPES[type]} (${of(type).length}). Потрібне твоє рішення: /tickets`);
  await setMeta(env, 'config', JSON.stringify(cfg));
  return log;
}
async function daily(env) {
  const today = kyivDay(), r = await env.DB.prepare("SELECT v FROM meta WHERE k='analyzed'").first();
  if (r && r.v === today) return;
  await setMeta(env, 'analyzed', today);
  const log = await analyze(env), n = await env.DB.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status='open' AND created>?").bind(Date.now() - 864e5).first();
  if (!log.length && !n.n) return;
  for (const a of admins(env)) await tg(env, 'sendMessage', { chat_id: a, text: `Аналіз тікетів ${today}\nНових за добу: ${n.n}\n${log.join('\n') || 'Автоматичних змін немає.'}` });
}
async function adminTickets(env, text, say) {
  if (text === '/tickets') {
    const rows = (await env.DB.prepare("SELECT id, type, word, text FROM tickets WHERE status='open' ORDER BY id DESC LIMIT 15").all()).results;
    return say(rows.length ? rows.map(t => `#${t.id} ${TYPES[t.type]}${t.word ? ' «' + t.word + '»' : ''}: ${t.text.slice(0, 160)}`).join('\n\n') + '\n\n/done id · /later id · /reject id (можна з приміткою)' : 'Відкритих тікетів немає.');
  }
  if (text === '/words') {
    const rows = (await env.DB.prepare('SELECT word, n, ok, ms FROM wordstats ORDER BY CAST(ok AS REAL)/n, ms/n DESC LIMIT 15').all()).results;
    return say(rows.length ? 'Найважчі слова:\n' + rows.map(r => `${r.word}: ${r.ok}/${r.n}, ${(r.ms / r.n / 1000).toFixed(1)} с`).join('\n') : 'Даних ще немає.');
  }
  if (text === '/analyze') return say((await analyze(env)).join('\n') || 'Критичної маси немає.');
  if (text === '/reset') { await setMeta(env, 'config', JSON.stringify(DEFAULTS)); return say('Автоматичні зміни скасовано.'); }
  const m = /^\/(done|later|reject|open) (\d+)(?: ([\s\S]{1,300}))?$/.exec(text);
  if (m) return say(await setStatus(env, Number(m[2]), m[1] === 'reject' ? 'rejected' : m[1], m[3]) ? 'Збережено.' : 'Немає такого тікета.');
  return null;
}
const AMOUNTS = [25, 50, 100, 250];
// Дружба з посилання. Видалення поважається: чужий блок не обійти, свій знімається лише явним натисканням на посилання в боті.
const befriend = (env, me, other, explicit = false) => [
  ...(explicit ? [env.DB.prepare('DELETE FROM blocks WHERE a=?1 AND b=?2').bind(me, other)] : []),
  ...[[me, other], [other, me]].map(([x, y]) => env.DB.prepare('INSERT OR IGNORE INTO friends(a, b) SELECT ?1, ?2 WHERE ?1<>?2 AND EXISTS (SELECT 1 FROM users WHERE id=?3) AND NOT EXISTS (SELECT 1 FROM blocks WHERE (a=?1 AND b=?2) OR (a=?2 AND b=?1))').bind(x, y, other))];
// Чиї результати бачить ?1: друзі та учасники спільних чатів, крім прихованих і видалених.
const CIRCLE = `(hidden IS NOT 1 AND id NOT IN (SELECT b FROM blocks WHERE a=?1) AND id NOT IN (SELECT a FROM blocks WHERE b=?1)
  AND (id IN (SELECT b FROM friends WHERE a=?1) OR id IN (SELECT c2.user_id FROM chats c1 JOIN chats c2 ON c1.chat=c2.chat WHERE c1.user_id=?1)))`;
const MODES = ['classic', 'blitz', 'long', 'adj', 'dial'], TEAMS = ['Наддніпрянщина', 'Галичина', 'Гуцульщина', 'Закарпаття'];
const shown = r => r.anon || r.hidden ? 'Анонім' : r.name;
const approved = async env => (await env.DB.prepare("SELECT s.word, s.meaning, s.example, s.level, CASE WHEN u.anon=1 OR u.hidden=1 THEN NULL ELSE u.name END AS author FROM suggestions s LEFT JOIN users u ON u.id=s.user_id WHERE s.status='ok'").all()).results.map(w => [w.word, w.meaning, w.example, w.level, w.author || '']);
const teamRows = async env => (await env.DB.prepare('SELECT team, COUNT(*) AS n, SUM(week_points) AS p FROM users WHERE team IS NOT NULL AND week=?1 AND week_points>0 GROUP BY team ORDER BY p DESC').bind(weekKey()).all()).results;

const nameOf = async (env, id) => { const u = await env.DB.prepare('SELECT name, anon, hidden FROM users WHERE id=?').bind(id).first(); return u ? shown(u) : 'Гравець'; };

/* ===== Автопости в канал ===== */
const asset = async (env, f) => (await env.ASSETS.fetch(new Request(env.APP_URL + '/' + f))).json();
export async function channelPost(env, bot, force = false) {
  const ch = await env.DB.prepare("SELECT v FROM meta WHERE k='channel'").first(); if (!ch || !ch.v) return 'Канал не задано.';
  const today = kyivDay(), last = await env.DB.prepare("SELECT v FROM meta WHERE k='posted'").first(); if (!force && last && last.v === today) return 'Сьогодні вже було.';
  const day = Math.floor(Date.parse(today) / 864e5), wd = new Date(today).getUTCDay(), dial = wd === 2 || wd === 5;
  const list = await asset(env, dial ? 'dialects.json' : 'words.json'), w = list[(day * 131) % list.length], opts = [w[1]];
  for (let k = 1; opts.length < 4 && k < list.length; k++) { const o = list[(day * 131 + k * 97) % list.length][1]; if (!opts.includes(o)) opts.push(o); }
  const at = day % 4;[opts[0], opts[at]] = [opts[at], opts[0]];
  const r = await tg(env, 'sendPoll', { chat_id: ch.v, question: `${dial ? 'Діалектна загадка (' + w[3].toLowerCase() + ')' : 'Слово дня'}: що означає «${w[0]}»?`.slice(0, 300), options: opts.map(t => ({ text: t.slice(0, 100) })), type: 'quiz', correct_option_ids: [at], reply_markup: { inline_keyboard: [[{ text: 'Грати', url: `https://t.me/${bot}` }]] } });
  if (!r.ok) return 'Telegram відмовив: ' + (r.description || '?');
  await setMeta(env, 'posted', today);
  if (wd === 0) {
    const top = (await env.DB.prepare('SELECT name, anon, hidden, week_points AS p FROM users WHERE week=?1 AND week_points>0 AND hidden IS NOT 1 ORDER BY p DESC LIMIT 5').bind(weekKey()).all()).results, teams = await teamRows(env);
    if (top.length) await tg(env, 'sendMessage', { chat_id: ch.v, text: 'Топ тижня\n' + top.map((u, k) => `${k + 1}. ${shown(u)}: ${u.p}`).join('\n') + (teams.length ? '\n\nКоманди\n' + teams.map(t => `${t.team}: ${t.p}`).join('\n') : '') });
  }
  return 'Опубліковано.';
}

async function touch(env, user, sp, initData) {
  const id = user.id, q = [env.DB.prepare('INSERT INTO users(id, name) VALUES(?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name').bind(id, String(user.first_name || 'Гравець').slice(0, 24))];
  const m = /^ref_(\d{1,15})$/.exec(sp || '');
  if (m && Number(m[1]) !== id) q.push(...befriend(env, id, Number(m[1]), !initData));
  const chat = new URLSearchParams(initData).get('chat_instance');
  if (chat) q.push(env.DB.prepare('INSERT OR IGNORE INTO chats(chat, user_id) VALUES(?, ?)').bind(chat, id));
  await env.DB.batch(q);
}
const bad = (error, status = 400) => json({ ok: false, error }, status);
const duelRows = async (env, duel) => (await env.DB.prepare(`SELECT r.user_id, '' AS key, r.correct, r.ms, u.name, u.anon, u.hidden FROM results r JOIN users u ON u.id=r.user_id WHERE r.duel=?1
  UNION ALL SELECT 0, key, correct, ms, name || ' (гість)', 0, 0 FROM guests WHERE duel=?1 ORDER BY correct DESC, ms LIMIT 80`).bind(duel).all()).results;
/* Гості з вебпосилання: без входу, лише відповідь на наявну дуель; не більше 30 гостей на дуель. Очок і рейтингу не дають. */
async function guest(path, b, env, bot) {
  const d = await env.DB.prepare('SELECT * FROM duels WHERE id=?').bind(String(b.id || '')).first(); if (!d || d.created < Date.now() - 30 * 864e5) return bad('nf', 404);
  const words = JSON.parse(d.words), key = /^[a-z0-9]{8,32}$/.test(b.key) ? b.key : '';
  if (path === 'guest/finish') {
    const name = String(b.name || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 20);
    if (!key || name.length < 2 || !int(b.correct, 0, words.length) || !int(b.ms, 1000, 36e5)) return bad('duel');
    const r = await env.DB.prepare('INSERT OR IGNORE INTO guests(duel, key, name, correct, ms) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM guests WHERE duel=?1) < 30').bind(d.id, key, name, b.correct, b.ms).run();
    if (r.meta.changes) await tg(env, 'sendMessage', { chat_id: d.owner, text: `${name} (гість із посилання) відповів на твій виклик: ${b.correct} з ${words.length}.`, reply_markup: playKb(env.APP_URL + '?start=duel_' + d.id, 'Подивитися') });
  } else if (path !== 'guest/get') return bad('nf', 404);
  const rows = await duelRows(env, d.id);
  return json({ ok: true, bot, words, mode: d.mode || 'classic', from: await nameOf(env, d.owner), extra: await approved(env), played: !!key && rows.some(r => r.key === key), results: rows.map(r => ({ name: shown(r), correct: r.correct, ms: r.ms, me: !!key && r.key === key })) });
}
async function api(path, req, env, bot) {
  const text = await req.text(); if (text.length > 450000) return bad('size', 413);
  let b; try { b = JSON.parse(text); } catch (e) { return bad('json'); }
  if (b && path.startsWith('guest/')) return guest(path, b, env, bot);
  const v = await verifyInitData(b && b.initData, env.BOT_TOKEN); if (!v) return bad('auth', 401);
  await touch(env, v.user, v.start_param || String(b.sp || ''), b.initData);
  const id = v.user.id, now = Date.now(), db = (s, ...a) => env.DB.prepare(s).bind(...a);
  if (path === 'session') {
    const u = await db('SELECT state FROM users WHERE id=?', id).first();
    const words = await approved(env);
    return json({ ok: true, bot, config: await getConfig(env), state: u.state, words });
  }
  if (path === 'state') {
    if (typeof b.state !== 'string' || b.state.length > 400000) return bad('state');
    await db('UPDATE users SET hidden=?, team=? WHERE id=?', b.hidden ? 1 : 0, TEAMS.includes(b.team) ? b.team : null, id).run();
    await db('UPDATE users SET state=?, anon=?, remind=?, last_day=?, streak=? WHERE id=?', b.state, b.anon ? 1 : 0, b.remind ? 1 : 0, /^\d{4}-\d\d-\d\d$/.test(b.last) ? b.last : null, int(b.streak, 0, 100000) ? b.streak : 0, id).run();
    return json({ ok: true });
  }
  if (path === 'score') {
    if (!int(b.total, 1, 20) || !int(b.correct, 0, b.total)) return bad('score');
    const w = weekKey();
    const upd = await db('UPDATE users SET points=points+?1, week_points=CASE WHEN week=?2 THEN week_points+?1 ELSE ?1 END, week=?2, last_round=?3 WHERE id=?4 AND last_round<?3-5000', b.correct, w, now, id).run();
    // Загальна статистика слів (без прив'язки до людини) — лише для зарахованих кіл.
    const log = (Array.isArray(b.log) ? b.log.slice(0, 20) : []).filter(x => Array.isArray(x) && typeof x[0] === 'string' && x[0].length >= 2 && x[0].length <= 40 && int(x[1], 0, 1) && int(x[2], 0, 60000));
    if (upd.meta.changes && log.length) await env.DB.batch(log.map(x => db('INSERT INTO wordstats(word, n, ok, ms) VALUES(?1, 1, ?2, ?3) ON CONFLICT(word) DO UPDATE SET n=n+1, ok=ok+?2, ms=ms+?3', ...x)));
    return json({ ok: true });
  }
  if (path === 'leaderboard') {
    const week = b.period === 'week';
    const rows = (await db(`SELECT id, name, anon, json_extract(state, '$.title') AS title, ${week ? 'CASE WHEN week=?2 THEN week_points ELSE 0 END' : 'CASE WHEN ?2 IS NULL THEN 0 ELSE points END'} AS p FROM users WHERE id=?1 OR ${CIRCLE}
      ORDER BY p DESC, id LIMIT 50`, id, weekKey()).all()).results;
    return json({ ok: true, bot, top: rows.map(r => ({ name: r.anon ? 'Анонім' : r.name, points: r.p, title: String(r.title || '').slice(0, 20), me: r.id === id })) });
  }
  if (path === 'compare') {
    const rows = (await db(`SELECT name, anon, json_extract(state, '$.sum') AS sum FROM users WHERE id<>?1 AND state IS NOT NULL AND ${CIRCLE} LIMIT 50`, id).all()).results;
    const keys = ['known', 'fresh', 'acc', 'week', 'streak'];
    const friends = rows.map(r => { let s = null; try { s = JSON.parse(r.sum); } catch (e) { } return s && { name: r.anon ? 'Анонім' : r.name, sum: Object.fromEntries(keys.map(k => [k, Number.isFinite(s[k]) ? s[k] : null])) }; }).filter(Boolean);
    return json({ ok: true, friends });
  }
  if (path === 'ticket/create') {
    const text = String(b.text || '').trim(), word = b.type === 'word' ? String(b.word || '').trim().toLowerCase().slice(0, 30) : '';
    if (!Object.hasOwn(TYPES, b.type) || text.length > 500 || (['bug', 'idea'].includes(b.type) && text.length < 10) || (b.type === 'word' && word.length < 2)) return bad('ticket');
    const c = await db('SELECT COUNT(*) AS n FROM tickets WHERE user_id=? AND created>?', id, now - 864e5).first(); if (c.n >= 3) return bad('limit', 429);
    if (!['bug', 'idea'].includes(b.type) && await db("SELECT 1 FROM tickets WHERE user_id=? AND type=? AND word=? AND status='open'", id, b.type, word).first()) return bad('dup', 409);
    await db('INSERT INTO tickets(user_id, type, word, text, created) VALUES(?, ?, ?, ?, ?)', id, b.type, word, text, now).run();
    return json({ ok: true });
  }
  if (path === 'ticket/list') return json({ ok: true, tickets: (await db('SELECT id, type, word, text, status, note FROM tickets WHERE user_id=? ORDER BY id DESC LIMIT 20', id).all()).results });
  if (path === 'donate') {
    if (!AMOUNTS.includes(b.amount)) return bad('amount');
    const r = await tg(env, 'createInvoiceLink', { title: 'Підтримка гри', description: 'Добровільний донат на «Питомі слова».', payload: 'donate:' + b.amount, provider_token: '', currency: 'XTR', prices: [{ label: 'Донат', amount: b.amount }] });
    return r.ok ? json({ ok: true, link: r.result }) : bad('invoice', 502);
  }
  if (path.startsWith('friends/')) {
    const other = Number(b.id);
    if (path === 'friends/remove' && Number.isSafeInteger(other) && other !== id) await env.DB.batch([db('DELETE FROM friends WHERE (a=?1 AND b=?2) OR (a=?2 AND b=?1)', id, other), db('INSERT OR IGNORE INTO blocks(a, b) VALUES(?, ?)', id, other)]);
    if (path === 'friends/restore' && await db('SELECT 1 FROM blocks WHERE a=? AND b=?', id, other).first()) await env.DB.batch(befriend(env, id, other, true));
    const q = async sql => (await db(sql, id).all()).results.map(r => ({ id: r.id, name: r.anon ? 'Анонім' : r.name }));
    return json({ ok: true, bot, me: id, friends: await q('SELECT u.id, u.name, u.anon FROM friends f JOIN users u ON u.id=f.b WHERE f.a=? ORDER BY u.name LIMIT 100'), removed: await q('SELECT u.id, u.name, u.anon FROM blocks f JOIN users u ON u.id=f.b WHERE f.a=? LIMIT 100') });
  }
  if (path.startsWith('tour/')) {
    const w = weekKey();
    if (path === 'tour/start') { const r = await db('INSERT OR IGNORE INTO tour(week, user_id) VALUES(?, ?)', w, id).run(); return r.meta.changes ? json({ ok: true, week: w }) : bad('played', 409); }
    if (path === 'tour/finish') { if (!int(b.correct, 0, 10) || !int(b.ms, 1000, 36e5)) return bad('tour'); await db('UPDATE tour SET correct=?, ms=?, done=1 WHERE week=? AND user_id=? AND done=0', b.correct, b.ms, w, id).run(); }
    const top = (await db('SELECT t.user_id, t.correct, t.ms, u.name, u.anon, u.hidden FROM tour t JOIN users u ON u.id=t.user_id WHERE t.week=?1 AND t.done=1 AND (u.hidden IS NOT 1 OR u.id=?2) ORDER BY t.correct DESC, t.ms LIMIT 30', w, id).all()).results;
    return json({ ok: true, week: w, played: !!await db('SELECT 1 FROM tour WHERE week=? AND user_id=?', w, id).first(), top: top.map(r => ({ name: r.anon ? 'Анонім' : r.name, correct: r.correct, ms: r.ms, me: r.user_id === id })), teams: await teamRows(env) });
  }
  if (path === 'duel/versus') {
    const rows = (await db(`SELECT o.user_id AS other, u.name, u.anon, u.hidden, m.correct AS mc, m.ms AS mm, o.correct AS oc, o.ms AS om, d.id FROM results m JOIN results o ON o.duel=m.duel AND o.user_id<>m.user_id JOIN duels d ON d.id=m.duel JOIN users u ON u.id=o.user_id
      WHERE m.user_id=?1 AND o.user_id NOT IN (SELECT b FROM blocks WHERE a=?1) AND o.user_id NOT IN (SELECT a FROM blocks WHERE b=?1) ORDER BY d.created DESC LIMIT 500`, id).all()).results;
    const by = new Map();
    for (const r of rows) { const x = by.get(r.other) || { name: shown(r), win: 0, loss: 0, draw: 0, last: r.id }; const k = r.mc - r.oc || r.om - r.mm; x[k > 0 ? 'win' : k < 0 ? 'loss' : 'draw']++; by.set(r.other, x); }
    return json({ ok: true, list: [...by.values()].slice(0, 50) });
  }
  if (path === 'duel/mine') return json({ ok: true, duels: (await db('SELECT d.id, d.mode, d.created, d.owner=?1 AS mine, (SELECT CASE WHEN anon=1 OR hidden=1 THEN \'Анонім\' ELSE name END FROM users WHERE id=d.owner) AS who, (SELECT COUNT(*) FROM results WHERE duel=d.id)+(SELECT COUNT(*) FROM guests WHERE duel=d.id) AS n FROM duels d WHERE d.owner=?1 OR d.id IN (SELECT duel FROM results WHERE user_id=?1) ORDER BY d.created DESC LIMIT 15', id).all()).results });
  if (path.startsWith('live/')) {
    if (path === 'live/create') {
      if (!Array.isArray(b.words) || b.words.length !== 10 || !b.words.every(w => typeof w === 'string' && w.length <= 40)) return bad('live');
      const c = await db('SELECT COUNT(*) AS n FROM rooms WHERE owner=? AND created>?', id, now - 36e5).first(); if (c.n >= 20) return bad('limit', 429);
      const r = hex(crypto.getRandomValues(new Uint8Array(6)));
      await env.DB.batch([db('INSERT INTO rooms(id, owner, words, created) VALUES(?, ?, ?, ?)', r, id, JSON.stringify(b.words), now), db('INSERT INTO players(room, user_id) VALUES(?, ?)', r, id)]);
      return json({ ok: true, id: r, bot });
    }
    const r = await db('SELECT * FROM rooms WHERE id=? AND created>?', String(b.id || ''), now - 36e5).first(); if (!r) return bad('nf', 404);
    const inside = await db('SELECT 1 FROM players WHERE room=? AND user_id=?', r.id, id).first();
    if (path === 'live/join' && !inside) {
      if (r.start) return bad('started', 409);
      const x = await db('INSERT INTO players(room, user_id) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM players WHERE room=?1) < 8', r.id, id).run(); if (!x.meta.changes) return bad('full', 409);
      await env.DB.batch(befriend(env, id, r.owner));
    } else if (!inside) return bad('nf', 404);
    if (path === 'live/start' && r.owner === id && !r.start) { r.start = now + 4000; await db('UPDATE rooms SET start=? WHERE id=?', r.start, r.id).run(); }
    if (path === 'live/progress' && r.start && int(b.done, 0, 10) && int(b.correct, 0, b.done) && int(b.ms, 0, 36e5)) await db('UPDATE players SET done=?1, correct=?2, ms=?3 WHERE room=?4 AND user_id=?5 AND done<=?1', b.done, b.correct, b.ms, r.id, id).run();
    const rows = (await db('SELECT p.user_id, p.done, p.correct, p.ms, u.name, u.anon, u.hidden FROM players p JOIN users u ON u.id=p.user_id WHERE p.room=? ORDER BY p.correct DESC, p.done DESC, p.ms', r.id).all()).results;
    return json({ ok: true, bot, id: r.id, words: JSON.parse(r.words), owner: r.owner === id, from: await nameOf(env, r.owner), wait: r.start ? Math.max(0, r.start - now) : null, players: rows.map(p => ({ name: shown(p), done: p.done, correct: p.correct, ms: p.ms, me: p.user_id === id })) });
  }
  const result = d => db('INSERT OR IGNORE INTO results(duel, user_id, correct, ms) VALUES(?, ?, ?, ?)', d, id, b.correct, b.ms);
  if (path === 'duel/create') {
    if (!Array.isArray(b.words) || !int(b.words.length, 1, 20) || !b.words.every(w => typeof w === 'string' && w.length <= 40) || !int(b.correct, 0, b.words.length) || !int(b.ms, 1000, 36e5)) return bad('duel');
    const c = await db('SELECT COUNT(*) AS n FROM duels WHERE owner=? AND created>?', id, now - 864e5).first(); if (c.n >= 30) return bad('limit', 429);
    const d = hex(crypto.getRandomValues(new Uint8Array(6)));
    await env.DB.batch([db('INSERT INTO duels(id, owner, words, created, mode) VALUES(?, ?, ?, ?, ?)', d, id, JSON.stringify(b.words), now, MODES.includes(b.mode) ? b.mode : 'classic'), result(d)]);
    if (typeof b.rematch === 'string' && b.rematch) {
      const r = await db(`SELECT x.user_id FROM results x WHERE x.duel=?1 AND x.user_id<>?2 AND EXISTS (SELECT 1 FROM results WHERE duel=?1 AND user_id=?2)
        AND x.user_id NOT IN (SELECT b FROM blocks WHERE a=?2) AND x.user_id NOT IN (SELECT a FROM blocks WHERE b=?2) LIMIT 1`, b.rematch, id).first();
      if (r) await tg(env, 'sendMessage', { chat_id: r.user_id, text: `${await nameOf(env, id)} кличе на реванш.`, reply_markup: playKb(env.APP_URL + '?start=duel_' + d, 'Прийняти') });
    }
    return json({ ok: true, id: d, bot });
  }
  if (path === 'duel/get' || path === 'duel/finish') {
    const d = await db('SELECT * FROM duels WHERE id=?', String(b.id || '')).first(); if (!d) return bad('nf', 404);
    const words = JSON.parse(d.words);
    if (path === 'duel/get' && d.owner !== id) await env.DB.batch(befriend(env, id, d.owner));
    if (path === 'duel/finish') {
      if (!int(b.correct, 0, words.length) || !int(b.ms, 1000, 36e5)) return bad('duel');
      const had = await db('SELECT 1 FROM results WHERE duel=? AND user_id=?', d.id, id).first();
      await env.DB.batch([result(d.id), ...(d.owner === id ? [] : befriend(env, id, d.owner))]);
      if (!had && d.owner !== id) await tg(env, 'sendMessage', { chat_id: d.owner, text: `На твій виклик відповіли: ${b.correct} з ${words.length}.`, reply_markup: playKb(env.APP_URL + '?start=duel_' + d.id, 'Подивитися') });
      return json({ ok: true });
    }
    const rows = await duelRows(env, d.id);
    return json({ ok: true, bot, words, mode: d.mode || 'classic', from: await nameOf(env, d.owner), mine: d.owner === id, played: rows.some(r => r.user_id === id), results: rows.map(r => ({ name: shown(r), correct: r.correct, ms: r.ms, me: r.user_id === id })) });
  }
  if (path === 'suggest') {
    const word = String(b.word || '').trim().toLowerCase().replace(/[’`]/g, "'");
    if (!/^[а-щьюяєіїґ][а-щьюяєіїґ'-]{1,29}$/.test(word)) return bad('word');
    const c = await db('SELECT COUNT(*) AS n FROM suggestions WHERE user_id=? AND created>?', id, now - 864e5).first(); if (c.n >= 5) return bad('limit', 429);
    const r = await db('INSERT OR IGNORE INTO suggestions(word, user_id, created) VALUES(?, ?, ?)', word, id, now).run();
    if (r.meta.changes) for (const a of admins(env)) await tg(env, 'sendMessage', { chat_id: a, text: `Пропозиція #${r.meta.last_row_id}: ${word}\nСловник: https://slovnyk.ua/index.php?swrd=${encodeURIComponent(word)}\n\nДодати: /add ${r.meta.last_row_id} значення | приклад | рівень 1-3\nВідхилити: /no ${r.meta.last_row_id}` });
    return json({ ok: true });
  }
  return bad('nf', 404);
}
const playKb = (url, text = 'Грати') => ({ inline_keyboard: [[{ text, web_app: { url } }]] });
async function botUpdate(env, up) {
  const pq = up.pre_checkout_query;
  if (pq) { const ok = pq.currency === 'XTR' && AMOUNTS.includes(pq.total_amount) && pq.invoice_payload === 'donate:' + pq.total_amount; return tg(env, 'answerPreCheckoutQuery', { pre_checkout_query_id: pq.id, ok, ...(ok ? {} : { error_message: 'Рахунок недійсний. Створи новий у грі.' }) }); }
  const msg = up.message; if (!msg || !msg.from || !msg.chat || msg.chat.type !== 'private') return;
  const text = String(msg.text || ''), say = (t, extra = {}) => tg(env, 'sendMessage', { chat_id: msg.chat.id, text: t, ...extra });
  const pay = msg.successful_payment;
  if (pay) {
    const r = await env.DB.prepare('INSERT OR IGNORE INTO donations(user_id, amount, charge, created) VALUES(?, ?, ?, ?)').bind(msg.from.id, pay.total_amount, pay.telegram_payment_charge_id, Date.now()).run();
    if (!r.meta.changes) return;
    for (const a of admins(env)) await tg(env, 'sendMessage', { chat_id: a, text: `Донат #${r.meta.last_row_id}: ${pay.total_amount} ⭐ від ${msg.from.first_name || msg.from.id}. Повернути: /refund ${r.meta.last_row_id}` });
    return say(`Отримано ${pay.total_amount} ⭐. Дякую за підтримку.`);
  }
  if (text === '/paysupport' || text === '/terms') return say('Донат добровільний і не дає переваг у грі. Щоб повернути зірки, створи тікет «Щось не працює» в грі («Покращити гру») із датою й сумою.');
  if (admins(env).includes(String(msg.from.id))) {
    const rf = /^\/refund (\d+)$/.exec(text);
    if (rf) {
      const d = await env.DB.prepare('SELECT * FROM donations WHERE id=? AND refunded=0').bind(Number(rf[1])).first(); if (!d) return say('Немає такого донату.');
      const x = await tg(env, 'refundStarPayment', { user_id: d.user_id, telegram_payment_charge_id: d.charge });
      if (x.ok) await env.DB.prepare('UPDATE donations SET refunded=1 WHERE id=?').bind(d.id).run();
      return say(x.ok ? 'Повернено.' : 'Не вдалося повернути.');
    }
    const done = await adminTickets(env, text, say); if (done) return done;
    const ch = /^\/channel (@[A-Za-z0-9_]{4,32}|off)$/.exec(text);
    if (ch) { await setMeta(env, 'channel', ch[1] === 'off' ? '' : ch[1]); return say(ch[1] === 'off' ? 'Автопости вимкнено.' : `Канал ${ch[1]}. Перевірка: /post`); }
    if (text === '/post') return say(await channelPost(env, await boot(env), true));
    let m = /^\/add (\d+) ([^|]+)\|([^|]+?)(?:\|\s*([123]))?\s*$/s.exec(text);
    if (m) {
      const s = await env.DB.prepare('SELECT word FROM suggestions WHERE id=?').bind(Number(m[1])).first(); if (!s) return say('Немає такої пропозиції.');
      const word = s.word[0].toUpperCase() + s.word.slice(1);
      await env.DB.prepare("UPDATE suggestions SET status='ok', word=?, meaning=?, example=?, level=? WHERE id=?").bind(word, m[2].trim().slice(0, 200), m[3].trim().slice(0, 200), Number(m[4] || 2), Number(m[1])).run();
      return say(`Додано: ${word}`);
    }
    m = /^\/no (\d+)$/.exec(text);
    if (m) { await env.DB.prepare("UPDATE suggestions SET status='no' WHERE id=?").bind(Number(m[1])).run(); return say('Відхилено.'); }
  }
  const sp = /^\/start (ref_\d{1,15}|duel_[a-f0-9]{12}|live_[a-f0-9]{12})$/.exec(text);
  await touch(env, msg.from, sp ? sp[1] : '', '');
  if (sp && sp[1].startsWith('duel_')) { const d = await env.DB.prepare('SELECT owner FROM duels WHERE id=?').bind(sp[1].slice(5)).first(); if (d && d.owner !== msg.from.id) await env.DB.batch(befriend(env, msg.from.id, d.owner, true)); }
  if (text === '/word') return say(await wordOfDay(env) || 'Спробуй пізніше.', { reply_markup: playKb(env.APP_URL) });
  if (text === '/stop') { await env.DB.prepare('UPDATE users SET remind=0 WHERE id=?').bind(msg.from.id).run(); return say('Нагадування вимкнено.'); }
  const duel = sp && sp[1].startsWith('duel_');
  if (sp && sp[1].startsWith('live_')) {
    const r = await env.DB.prepare('SELECT owner FROM rooms WHERE id=?').bind(sp[1].slice(5)).first();
    return say(r ? `${await nameOf(env, r.owner)} кличе на живу дуель: граєте одночасно.` : 'Кімнати вже немає.', { reply_markup: playKb(env.APP_URL + '?start=' + sp[1], 'Увійти в лобі') });
  }
  if (sp) {
    const owner = duel ? (await env.DB.prepare('SELECT owner FROM duels WHERE id=?').bind(sp[1].slice(5)).first())?.owner : Number(sp[1].slice(4));
    if (owner === msg.from.id) return say('Це твоє власне запрошення. Перешли його другу.', { reply_markup: playKb(env.APP_URL + '?start=' + sp[1], 'Відкрити') });
    const who = owner && await nameOf(env, owner);
    if (who) return say(duel ? `${who} викликає тебе на дуель: ті самі слова, порівняємо результат. Тепер ви друзі в грі.` : `${who} запрошує тебе в «Питомі слова». Тепер ви друзі в грі. Керувати: «Результати друзів» → «Керувати друзями».`, { reply_markup: playKb(env.APP_URL + '?start=' + sp[1], duel ? 'Прийняти виклик' : 'Грати') });
  }
  return say(duel ? 'Тебе викликають на дуель: ті самі слова, порівняємо результат.' : 'Питомі українські слова: тест рівня, щоденні кола, дуелі з друзями.', { reply_markup: playKb(env.APP_URL + (sp ? '?start=' + sp[1] : ''), duel ? 'Прийняти виклик' : 'Грати') });
}
// Слово дня — те саме, що на головному екрані гри.
async function wordOfDay(env) {
  try { const W = await (await env.ASSETS.fetch(new URL('/words.json', env.APP_URL))).json(), w = W[(Math.floor(Date.parse(kyivDay()) / 864e5) * 7919) % W.length]; return `Слово дня: ${w[0]} — ${w[1]}.\n${w[2]}`; }
  catch (e) { return ''; }
}
export async function reminders(env) {
  const today = kyivDay();
  const rows = (await env.DB.prepare('SELECT id, streak, last_day FROM users WHERE remind=1 AND (last_day IS NULL OR last_day<>?1) AND (reminded IS NULL OR reminded<>?1) LIMIT 20').bind(today).all()).results;
  const word = rows.length ? await wordOfDay(env) : '';
  for (const r of rows) {
    const d = await tg(env, 'sendMessage', { chat_id: r.id, text: (r.last_day === kyivDay(Date.now() - 864e5) ? `Страйк ${r.streak} дн. чекає на сьогоднішнє коло.` : 'Час на коло питомих слів.') + (word ? '\n\n' + word : '') + '\n\nВимкнути: /stop', reply_markup: playKb(env.APP_URL) });
    await env.DB.prepare('UPDATE users SET reminded=?, remind=? WHERE id=?').bind(today, d.error_code === 403 ? 0 : 1, r.id).run();
  }
}
const handler = {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (!(path === '/health' || path === '/bot' || path.startsWith('/api/'))) return env.ASSETS.fetch(req);
    env = { ...env, APP_URL: env.APP_URL || url.origin };
    let bot = '';
    try { bot = await boot(env); } catch (e) { return json({ ok: false, version: VERSION, error: 'setup' }, 503); }
    if (path === '/health') return json({ ok: true, version: VERSION, token: !!env.BOT_TOKEN, bot });
    if (req.method !== 'POST' || !env.BOT_TOKEN) return bad('method', 405);
    if (path === '/bot') {
      if (!safeEq(req.headers.get('x-telegram-bot-api-secret-token') || '', await whSecret(env))) return new Response('forbidden', { status: 403 });
      await botUpdate(env, await req.json().catch(() => ({})));
      return json({ ok: true });
    }
    return api(path.slice(5), req, env, bot);
  },
  async scheduled(ev, env) { if (env.BOT_TOKEN && env.APP_URL) { const bot = await boot(env); await daily(env); await channelPost(env, bot); await reminders(env); } }
};

// Central analytics (bona_events). Wrapper only reads a copy of the request after the response is ready.
const mapSlova = (path, b) => {
  if (path === '/bot') return botEvents(b);
  const p = path.slice(5), u = initUser(b.initData), base = { user: u.id, platform: b.initData ? 'telegram' : 'web' };
  if (p === 'session') return [['open', { ...base, source: (u.sp || String(b.sp || '')).replace(/[0-9a-f]{6,}$/i, '').slice(0, 24) }]];
  if (p === 'score') return [['round', { ...base, value: b.correct, detail: `${b.correct}/${b.total}`, ok: b.total ? b.correct / b.total >= 0.7 : undefined }]];
  if (p === 'guest/finish') return [['guest_duel', { platform: 'web', value: b.correct }]];
  if (p === 'state') return [];
  return [[p.replace(/\//g, '_').slice(0, 32), base]];
};
export default withTracking('slova', handler, mapSlova);
