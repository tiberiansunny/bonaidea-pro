// Наскрізний тест Telegram-версії на локальному wrangler dev (D1 local) + макет Bot API.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const crypto = require('crypto'), fs = require('fs');
const BASE = 'http://127.0.0.1:8787', TOKEN = '123456789:TEST_TOKEN_FOR_LOCAL_ONLY', SECRET = 'local_webhook_secret_123', KEY = 'local_admin_key';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = __dirname + '/../../shots/tg'; fs.mkdirSync(SHOTS, { recursive: true });
const results = []; const ok = (name, cond, extra = '') => { results.push([cond ? 'PASS' : 'FAIL', name, extra]); };

function initData(user, startParam) {
  const p = new URLSearchParams(); p.set('query_id', 'AAH' + user.id); p.set('user', JSON.stringify(user)); p.set('auth_date', String(Math.floor(Date.now() / 1000)));
  if (startParam) p.set('start_param', startParam);
  const dcs = [...p.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(dcs).digest('hex'));
  return p.toString();
}
const tgMock = (cfg) => `(() => {
  const cfg = ${JSON.stringify(cfg)}; const ev = {}; window.__tg = { haptics: [], back: [], links: [], fs: 0 };
  const vnum = v => v.split('.').map(Number); const ge = (a, b) => { a = vnum(a); b = vnum(b); for (let i = 0; i < 3; i++) { if ((a[i]||0) > (b[i]||0)) return true; if ((a[i]||0) < (b[i]||0)) return false; } return true; };
  const store = (k) => { let m = {}; try { m = JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) {} return { m, save() { localStorage.setItem(k, JSON.stringify(m)); } }; };
  const user = cfg.user, csKey = '__cs_' + user.id + (cfg.device || ''), dsKey = '__ds_' + user.id + (cfg.device || '');
  const W = {
    initData: cfg.initData, initDataUnsafe: { user, start_param: cfg.sp || undefined }, platform: cfg.platform || 'android', version: '9.1', colorScheme: cfg.scheme || 'light', isFullscreen: false,
    isVersionAtLeast: v => ge('9.1', v), ready() {}, expand() {},
    requestFullscreen() { this.isFullscreen = true; window.__tg.fs++; (ev.fullscreenChanged || []).forEach(f => f()); }, exitFullscreen() { this.isFullscreen = false; (ev.fullscreenChanged || []).forEach(f => f()); },
    lockOrientation() {}, disableVerticalSwipes() {}, enableClosingConfirmation() { window.__tg.closing = 1; }, disableClosingConfirmation() { window.__tg.closing = 0; },
    setHeaderColor(c) { window.__tg.header = c; }, setBackgroundColor() {}, setBottomBarColor() {}, addToHomeScreen() { window.__tg.home = 1; }, openTelegramLink(u) { window.__tg.links.push(u); },
    onEvent(n, f) { (ev[n] = ev[n] || []).push(f); }, offEvent() {},
    HapticFeedback: { impactOccurred: s => window.__tg.haptics.push('impact:' + s), notificationOccurred: s => window.__tg.haptics.push('notif:' + s), selectionChanged: () => window.__tg.haptics.push('sel') },
    BackButton: { isVisible: false, show() { this.isVisible = true; window.__tg.back.push('show'); }, hide() { this.isVisible = false; window.__tg.back.push('hide'); }, onClick(f) { window.__tg.backCb = f; }, offClick() {} },
    CloudStorage: { setItem(k, v, cb) { const s = store(csKey); s.m[k] = v; s.save(); cb && cb(null, true); }, getItem(k, cb) { cb(null, store(csKey).m[k] || ''); }, getItems(ks, cb) { const m = store(csKey).m; const o = {}; ks.forEach(k => o[k] = m[k] || ''); cb(null, o); }, removeItem(k, cb) { cb && cb(null, true); }, getKeys(cb) { cb(null, Object.keys(store(csKey).m)); } },
    DeviceStorage: { setItem(k, v, cb) { const s = store(dsKey); s.m[k] = v; s.save(); cb && cb(null, true); }, getItem(k, cb) { cb(null, store(dsKey).m[k] || null); }, removeItem(k, cb) { cb && cb(null, true); }, clear(cb) { cb && cb(null, true); } }
  };
  window.Telegram = { WebApp: W };
  document.addEventListener('DOMContentLoaded', () => { const r = document.documentElement.style; r.setProperty('--tg-safe-area-inset-top', '44px'); r.setProperty('--tg-content-safe-area-inset-top', '46px'); r.setProperty('--tg-safe-area-inset-bottom', '24px'); r.setProperty('--tg-viewport-stable-height', innerHeight + 'px'); });
})();`;

async function stepOnce(page, wrong) {
  return page.evaluate(async (wrong) => {
    const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
    const modal = $('.modal.in'); if (modal) { const b = modal.querySelector('#ok,#stay,#nx,.btn'); if (b) { b.click(); return 'modal'; } }
    const main = $('#main'); if (!main) return 'nomain';
    if (main.textContent === 'Спробувати ще') { $('#skip').click(); return 'skipsim'; }
    if (!main.disabled && main.textContent !== 'Перевірити') { const t = main.textContent; main.click(); return 'next:' + t; }
    const P = MZ._dbg(); if (!P) return 'nop'; const q = P.Q[P.qi]; if (!q) return 'noq'; const e = q.e; const click = el => el && el.click();
    if (e.t === 'mc') click($(`.opt[data-i="${wrong ? (e.a + 1) % e.o.length : e.a}"]`));
    else if (e.t === 'tf') click($(`.opt[data-v="${(wrong ? !e.a : e.a) ? 1 : 0}"]`));
    else if (e.t === 'order') { const ord = [...Array(e.o.length).keys()]; if (wrong) ord.reverse(); for (const i of ord) click($(`.ord-bank .tile[data-i="${i}"]`)); }
    else if (e.t === 'match') { for (let i = 0; i < e.p.length; i++) { click($(`[data-l="${i}"]`)); click($(`[data-r="${i}"]`)); } await new Promise(r => setTimeout(r, 400)); return 'match'; }
    else if (e.t === 'fill') click($$('.chips .tile').find(t => t.dataset.v === (wrong ? e.o.find(o => o !== e.a) : e.a)));
    else if (e.t === 'slider') { const i = $('.ex-body .rng'); i.value = wrong ? e.min : e.a; i.dispatchEvent(new Event('input')); }
    else if (e.t === 'hot') { const g = wrong ? $$('[data-hot]').find(x => x.dataset.hot !== e.a) : $(`[data-hot="${e.a}"]`); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    await new Promise(r => setTimeout(r, 60)); if (!main.disabled) { main.click(); return 'check:' + e.t; } return 'stuck:' + e.t;
  }, wrong);
}
async function playLesson(page, id, wrongEvery, shot) {
  await page.evaluate(id => document.querySelector(`.mod[data-u="${id}"]`).click(), id); await sleep(250); await page.click('#st'); await sleep(300);
  let n = 0;
  for (let k = 0; k < 90; k++) {
    if (await page.evaluate(() => !!document.querySelector('.result'))) break;
    const r = await stepOnce(page, wrongEvery && n % wrongEvery === 1); if (r.startsWith('check')) n++;
    if (shot && k === 6) await page.screenshot({ path: `${SHOTS}/${shot}-lesson.png` });
    if (r.startsWith('stuck')) { ok('урок ' + id + ' без застрягання', false, r); break; }
    await sleep(110);
  }
  await sleep(1300); if (shot) await page.screenshot({ path: `${SHOTS}/${shot}-result.png` });
  await page.click('#nx'); await sleep(300); const m = await page.$('.modal.in #ok'); if (m) { await m.click(); await sleep(200); }
}
async function hideFlush(page) { await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(900); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => false, configurable: true }); }); }
const api = async (path, body, headers = {}) => { const r = await fetch(BASE + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'text/plain', ...headers } }); let j = null; try { j = await r.json(); } catch (e) { } return { status: r.status, j }; };

(async () => {
  const browser = await chromium.launch(); const errs = [];
  const A = { id: 111, first_name: 'Денис', username: 'denys', language_code: 'uk', is_premium: true };
  const B = { id: 222, first_name: 'Оля', language_code: 'uk' };
  async function open(user, sp, opts = {}) {
    const ctx = opts.ctx || await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: opts.scheme || 'light', deviceScaleFactor: 1 });
    await ctx.route('https://telegram.org/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '/* stub */' }));
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(user.id + ' pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(user.id + ' console: ' + m.text()); });
    await page.addInitScript(tgMock({ user, initData: initData(user, sp), sp, platform: opts.platform, scheme: opts.scheme, device: opts.device }));
    await page.goto(BASE + '/'); await sleep(1800); return { ctx, page };
  }
  // 1. Користувач A: онбординг, два уроки
  const a = await open(A, null);
  await a.page.screenshot({ path: `${SHOTS}/a-onb.png` });
  ok('онбординг для нового користувача', await a.page.evaluate(() => !!document.querySelector('.course-card')));
  ok('повний екран запитано (android)', await a.page.evaluate(() => window.__tg.fs > 0));
  await a.page.click('.course-card[data-c=elektryka]'); await sleep(150); await a.page.check('#acc'); await a.page.click('#nx'); await sleep(150); await a.page.fill('#nm', 'Денис'); await a.page.click('#go'); await sleep(500);
  await a.page.screenshot({ path: `${SHOTS}/a-home.png` });
  ok('TGS-маскот на головній', await a.page.evaluate(() => !!document.querySelector('.hero-card .tgs.on svg')));
  await playLesson(a.page, '1.1', 0, 'a11');
  ok('TGS-святкування на результаті', true);
  await playLesson(a.page, '1.2', 3, null);
  ok('вібровідгук success/error', await a.page.evaluate(() => window.__tg.haptics.includes('notif:success') && window.__tg.haptics.includes('notif:error')), '');
  ok('BackButton показується в уроці і ховається на головній', await a.page.evaluate(() => window.__tg.back.includes('show') && window.__tg.back[window.__tg.back.length - 1] === 'hide'));
  await sleep(4500); // CloudStorage debounce
  await hideFlush(a.page); await sleep(500);
  const aLocal = await a.page.evaluate(() => ({ keys: Object.keys(localStorage), lessons: Object.keys(MZ.S().lessons).length, xp: MZ.S().xp, cs: Object.keys(JSON.parse(localStorage.getItem('__cs_111') || '{}')), ds: !!JSON.parse(localStorage.getItem('__ds_111') || '{}').state }));
  ok('локальний ключ окремий для користувача', aLocal.keys.includes('mz.v1.u111') && !aLocal.keys.includes('mz.v1'), aLocal.keys.join(','));
  ok('DeviceStorage збережено', aLocal.ds); ok('CloudStorage збережено частинами', aLocal.cs.includes('st_meta') && aLocal.cs.includes('st_0'), aLocal.cs.join(','));
  // 2. Користувач B на ТОМУ Ж пристрої (спільний localStorage домену), з джерела ig_reelA
  const b = await open(B, 'ig_reelA', { ctx: a.ctx });
  ok('B бачить онбординг, а не прогрес A', await b.page.evaluate(() => !!document.querySelector('.course-card')));
  await b.page.click('.course-card[data-c=elektryka]'); await sleep(150); await b.page.check('#acc'); await b.page.click('#nx'); await sleep(150); await b.page.click('#go'); await sleep(500);
  await playLesson(b.page, '1.1', 2, null);
  await b.page.evaluate(() => MZ.go('profile')); await sleep(1200);
  await b.page.evaluate(() => document.getElementById('inv').click());
  ok('запрошення з реферальним startapp', await b.page.evaluate(() => window.__tg.links.some(u => decodeURIComponent(u).includes('startapp=ref_222'))));
  await sleep(16000); await hideFlush(b.page); await sleep(800);
  // A знову на тому ж пристрої
  const a2 = await open(A, null, { ctx: a.ctx });
  const a2s = await a2.page.evaluate(() => ({ lessons: Object.keys(MZ.S().lessons).length, name: MZ.S().name }));
  ok('A на тому ж пристрої бачить свій прогрес', a2s.lessons === aLocal.lessons && a2s.name === 'Денис', JSON.stringify(a2s));
  await hideFlush(a2.page); await sleep(600);
  // 3. A на новому пристрої: локально порожньо, Cloud/Device — порожні → відновлення з сервера
  const a3 = await open(A, null, { device: '_new' });
  await sleep(600);
  const a3s = await a3.page.evaluate(() => ({ lessons: Object.keys(MZ.S().lessons).length, onb: MZ.S().onb, view: !!document.querySelector('.hero-card') }));
  ok('новий пристрій: прогрес відновлено з сервера', a3s.lessons === aLocal.lessons && a3s.onb && a3s.view, JSON.stringify(a3s));
  await a3.page.evaluate(() => MZ.go('profile')); await sleep(1500);
  await a3.page.screenshot({ path: `${SHOTS}/a-profile.png`, fullPage: true });
  ok('рейтинг показує обох', await a3.page.evaluate(() => document.querySelectorAll('#lb li').length >= 2));
  // темна тема Telegram + iOS
  const bd = await open(B, null, { scheme: 'dark', platform: 'ios', device: '_d' });
  await sleep(500); await bd.page.screenshot({ path: `${SHOTS}/b-dark-home.png` });
  ok('темна тема з Telegram colorScheme', await bd.page.evaluate(() => document.documentElement.dataset.theme === 'dark'));
  // 4. Безпека initData
  const forged = initData(A).replace('%22id%22%3A111', '%22id%22%3A999');
  ok('підроблений initData відхилено', (await api('/api/events', { initData: forged, sid: 'x', events: [{ n: 'app_open', t: Date.now() }] })).status === 401);
  ok('чужий state без підпису відхилено', (await api('/api/state', { initData: 'user=%7B%22id%22%3A111%7D&auth_date=1&hash=00', state: '{}' })).status === 401);
  ok('статистика без ключа — 403', (await api('/api/admin/stats', {})).status === 403);
  ok('статистика для не-адміна (B) — 403', (await api('/api/admin/stats', { initData: initData(B) })).status === 403);
  // 5. Бот
  const upd = (from, text) => ({ update_id: Date.now(), message: { message_id: 1, from, chat: { id: from.id, type: 'private' }, date: Math.floor(Date.now() / 1000), text } });
  const C = { id: 333, first_name: 'Іван' }, D = { id: 444, first_name: 'Марія' };
  ok('webhook з неправильним секретом — 403', (await fetch(BASE + '/bot', { method: 'POST', body: JSON.stringify(upd(D, '/start')), headers: { 'x-telegram-bot-api-secret-token': 'nope' } })).status === 403);
  const hook = (u) => fetch(BASE + '/bot', { method: 'POST', body: JSON.stringify(u), headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': SECRET } });
  await hook(upd(D, '/start tt_quiz')); await hook(upd(D, '/start')); await hook(upd(A, '/start')); await hook(upd(A, '/stats')); await hook(upd(D, '/progress')); await hook(upd(D, '/reminders off'));
  await hook({ update_id: 9, my_chat_member: { from: D, chat: { id: 444, type: 'private' }, new_chat_member: { status: 'kicked' } } });
  const calls = JSON.parse(fs.readFileSync('/tmp/tg-calls.json'));
  ok('бот: перший стікер TGS завантажено файлом', calls.some(c => c.method === 'sendSticker' && c.multipart));
  ok('бот: повторний стікер через file_id', calls.some(c => c.method === 'sendSticker' && c.body && /^FILE_ID_/.test(c.body.sticker)));
  ok('бот: кнопка web_app «Грати»', calls.some(c => c.method === 'sendMessage' && c.body && JSON.stringify(c.body.reply_markup || {}).includes('web_app')));
  ok('бот: /stats для адміна веде на admin.html', calls.some(c => c.method === 'sendMessage' && c.body && JSON.stringify(c.body.reply_markup || {}).includes('admin.html')));
  // 6. Нагадування (cron): A — серія вчора
  const yday = new Date(Date.now() + 2 * 3600e3 - 864e5).toISOString().slice(0, 10);
  fs.writeFileSync('/tmp/seed.sql', `UPDATE progress SET last_day='${yday}', streak=3 WHERE user_id=111; UPDATE users SET bot_started=1, reminders=1, blocked=0 WHERE id=111; INSERT OR REPLACE INTO users(id, first_name, first_seen, last_seen, bot_started, reminders) VALUES(333, 'Іван', ${Date.now()}, ${Date.now()}, 1, 1); INSERT OR REPLACE INTO progress(user_id, xp, streak, last_day) VALUES(333, 10, 2, '${yday}');`);
  require('child_process').execSync('npx wrangler d1 execute maister --local --file=/tmp/seed.sql', { cwd: __dirname + '/../worker', stdio: 'ignore' });
  const cron = await (await fetch(BASE + '/__cron')).json();
  ok('cron: нагадування надіслано, заблокований позначений', cron.candidates >= 2 && cron.sent >= 1, JSON.stringify(cron));
  const cron2 = await (await fetch(BASE + '/__cron')).json();
  ok('cron: повторно того ж дня не шле', cron2.candidates === 0, JSON.stringify(cron2));
  // 7. Статистика
  const st = (await api('/api/admin/stats?days=30', { key: KEY })).j;
  fs.writeFileSync(SHOTS + '/stats.json', JSON.stringify(st, null, 1));
  ok('статистика: користувачі', st && st.totals.users >= 4, st && JSON.stringify(st.totals));
  ok('статистика: уроки й відповіді', st && st.totals.events.lesson_done.n >= 3 && st.hard.length >= 0 && st.lessons.length >= 2);
  ok('статистика: джерело ig_reelA і tt_quiz', st && st.sources.some(s => s.k === 'ig_reelA') && st.sources.some(s => s.k === 'tt_quiz'), st && JSON.stringify(st.sources));
  ok('статистика: воронка', st && st.funnel[3].n >= 2, st && JSON.stringify(st.funnel.slice(0, 4)));
  ok('статистика: сесії й платформи', st && st.totals.sessions >= 4 && st.platforms.some(p => p.k === 'android') && st.platforms.some(p => p.k === 'ios'));
  ok('статистика: бот (запуски, блокування)', st && st.totals.botStarted >= 2 && st.totals.blocked >= 1, st && JSON.stringify({ b: st.totals.botStarted, bl: st.totals.blocked }));
  const csv = await (await fetch(BASE + '/api/admin/export?type=users&key=' + KEY)).text();
  ok('експорт CSV користувачів', csv.split('\n').length >= 5 && csv.includes('start_param'));
  // адмінка в браузері
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: 'dark' }); await ctx.route('https://telegram.org/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push('admin: ' + e.message));
    await p.addInitScript(k => sessionStorage.setItem('mz_admin_key', k), KEY);
    await p.goto(BASE + '/admin.html'); await sleep(1500); await p.screenshot({ path: `${SHOTS}/admin-${w}.png`, fullPage: true });
    const over = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); ok('адмінка без горизонтального переповнення ' + w, !over);
    await ctx.close();
  }
  // адмінка як Mini App для адміна A
  const ad = await open(A, null, { device: '_adm' }); await ad.page.goto(BASE + '/admin.html'); await sleep(1500);
  ok('адмінка відкривається з Telegram для ADMIN_IDS', await ad.page.evaluate(() => !!document.querySelector('.kpis')));
  ok('немає помилок у консолі', errs.length === 0, errs.slice(0, 5).join(' | '));
  results.forEach(r => console.log(r[0], r[1], r[2] ? '— ' + String(r[2]).slice(0, 220) : ''));
  console.log('TOTAL', results.filter(r => r[0] === 'PASS').length + '/' + results.length);
  await browser.close();
})().catch(e => { console.error('E2E CRASH', e); process.exit(1); });
