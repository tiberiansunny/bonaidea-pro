/* Адаптер Telegram Mini App: повноекранний режим, safe area, тема, вібровідгук, BackButton,
   пам’ять окремо для кожного користувача (DeviceStorage + CloudStorage + сервер), аналітика подій. */
(function () {
  const W = window.Telegram && Telegram.WebApp;
  if (!W || !W.initData) return; // відкрито не з Telegram — працює як звичайний веб-застосунок
  const CFG = window.MZ_CFG || {}, API = CFG.api || '';
  const ver = v => { try { return W.isVersionAtLeast(v); } catch (e) { return false; } };
  const uid = W.initDataUnsafe && W.initDataUnsafe.user ? W.initDataUnsafe.user.id : 0;
  const mobile = ['android', 'ios'].includes(W.platform);
  const sid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const t0 = Date.now();
  MZ.tg = W;
  document.documentElement.classList.add('in-tg');
  try { W.ready(); W.expand(); } catch (e) { }

  /* ---- повноекранний режим (Bot API 8.0+) ---- */
  if (ver('8.0')) {
    MZ.tgFullscreen = (on) => { try { on ? W.requestFullscreen() : W.exitFullscreen(); } catch (e) { } };
    W.onEvent('fullscreenChanged', () => { document.documentElement.classList.toggle('tg-fs', !!W.isFullscreen); MZ.track('fullscreen', { on: W.isFullscreen ? 1 : 0 }); });
    W.onEvent('fullscreenFailed', (e) => MZ.track('fullscreen_failed', { err: e && e.error ? String(e.error).slice(0, 40) : '' }));
    if (mobile && MZ.S().fullscreen !== false) MZ.tgFullscreen(true);
    try { if (mobile) W.lockOrientation(); } catch (e) { }
    MZ.tgHome = () => { try { W.addToHomeScreen(); MZ.track('home_screen_prompt'); } catch (e) { } };
    W.onEvent('homeScreenAdded', () => MZ.track('home_screen_added'));
  }
  if (ver('7.7')) try { W.disableVerticalSwipes(); } catch (e) { } // свайп униз не закриває гру посеред уроку

  /* ---- тема і кольори панелей ---- */
  MZ.onTheme = (dark) => {
    const bg = dark ? '#12171D' : '#E6E9E4';
    try { if (ver('6.9')) { W.setHeaderColor(bg); W.setBackgroundColor(bg); } } catch (e) { }
    try { if (ver('7.10')) W.setBottomBarColor(dark ? '#1C232C' : '#FFFFFF'); } catch (e) { }
  };
  W.onEvent('themeChanged', () => MZ.applyTheme());
  MZ.applyTheme();

  /* ---- вібровідгук ---- */
  const HF = W.HapticFeedback;
  MZ.vib = (p, kind) => {
    if (!MZ.S().vib || !HF || !ver('6.1')) return;
    try {
      if (kind === 'good' || kind === 'done') HF.notificationOccurred('success');
      else if (kind === 'bad') HF.notificationOccurred('error');
      else if (kind === 'warn') HF.notificationOccurred('warning');
      else if (kind === 'tap') HF.selectionChanged();
      else HF.impactOccurred(Array.isArray(p) || p >= 50 ? 'heavy' : 'light');
    } catch (e) { }
  };

  /* ---- кнопка «Назад» ---- */
  if (ver('6.1') && W.BackButton) {
    W.BackButton.onClick(() => MZ.back && MZ.back());
    MZ.onRoute = (name) => { try { name === 'home' ? W.BackButton.hide() : W.BackButton.show(); if (ver('6.2')) name === 'lesson' ? W.enableClosingConfirmation() : W.disableClosingConfirmation(); } catch (e) { } };
  }

  /* ---- аналітика: події батчами з initData ---- */
  const Q = []; let errCount = 0;
  const post = (path, body, beacon) => {
    const s = JSON.stringify(body);
    if (beacon && navigator.sendBeacon) { try { if (navigator.sendBeacon(API + path, new Blob([s], { type: 'text/plain' }))) return Promise.resolve(null); } catch (e) { } }
    return fetch(API + path, { method: 'POST', body: s, headers: { 'content-type': 'text/plain' }, keepalive: s.length < 60000 }).then(r => r.ok ? r.json() : null).catch(() => null);
  };
  MZ.track = (n, p = {}) => { Q.push({ n, p, t: Date.now() }); if (Q.length >= 20) flush(); };
  function flush(beacon) { if (!Q.length) return; post('/api/events', { initData: W.initData, sid, events: Q.splice(0, 50) }, beacon); }
  setInterval(flush, 8000);
  window.addEventListener('error', (e) => { if (errCount++ < 5) MZ.track('js_error', { m: String(e.message || '').slice(0, 120), at: String(e.filename || '').split('/').pop() + ':' + e.lineno }); });

  /* ---- пам’ять користувача: локально (ключ на uid), DeviceStorage, CloudStorage, сервер ---- */
  const DS = ver('9.0') && W.DeviceStorage, CS = ver('6.9') && W.CloudStorage;
  const cb2p = (fn) => new Promise(res => { try { fn((err, v) => res(err ? null : v)); } catch (e) { res(null); } });
  const timeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  const parse = (t) => { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } };
  async function loadDevice() { if (!DS) return null; return parse(await cb2p(cb => DS.getItem('state', cb))); }
  async function loadCloud() {
    if (!CS) return null;
    const meta = parse(await cb2p(cb => CS.getItem('st_meta', cb))); if (!meta || !meta.n) return null;
    const keys = Array.from({ length: meta.n }, (_, i) => 'st_' + i);
    const items = await cb2p(cb => CS.getItems(keys, cb)); if (!items) return null;
    return parse(keys.map(k => items[k] || '').join(''));
  }
  let lastCloud = '', lastServer = '';
  function saveDevice(json) { if (DS) try { DS.setItem('state', json); } catch (e) { } }
  function saveCloud(json) {
    if (!CS || json === lastCloud) return; lastCloud = json;
    const n = Math.ceil(json.length / 4000); if (n > 60) return; // ліміт: 1024 ключі, 4096 символів на значення
    try { for (let i = 0; i < n; i++) CS.setItem('st_' + i, json.slice(i * 4000, (i + 1) * 4000)); CS.setItem('st_meta', JSON.stringify({ n, u: MZ.S().updatedAt })); } catch (e) { }
  }
  const summary = (s) => ({ xp: s.xp, level: MZ.level(s.xp).i, lessons: Object.values(s.lessons).filter(l => l.done).length, tests: Object.values(s.tests).filter(t => t.pass).length, streak: MZ.streakAlive(), best: s.best, lastDay: s.lastDay, pro: s.pro ? 1 : 0, lb: s.lb === false ? 0 : 1, name: s.name || '' });
  function saveServer(beacon) {
    const s = MZ.S(), json = JSON.stringify(s); if (json === lastServer) return; lastServer = json;
    post('/api/state', { initData: W.initData, state: json, sum: summary(s) }, beacon);
  }
  let tD, tC, tS;
  MZ.hooks.save.push((s) => {
    const json = JSON.stringify(s);
    clearTimeout(tD); tD = setTimeout(() => saveDevice(json), 800);
    clearTimeout(tC); tC = setTimeout(() => saveCloud(JSON.stringify(MZ.S())), 4000);
    clearTimeout(tS); tS = setTimeout(() => saveServer(), 15000);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { MZ.track('app_hide', { secs: Math.round((Date.now() - t0) / 1000) }); flush(true); saveServer(true); saveCloud(JSON.stringify(MZ.S())); }
  });

  /* ---- старт: показати сплеш, зібрати стан з усіх джерел, узяти найновіший ---- */
  MZ.tgBoot = async () => {
    const app = document.getElementById('app');
    if (app) app.innerHTML = `<div class="splash">${MZ.live('idle', 140)}<b>Майстер з нуля</b><span>Завантаження прогресу…</span></div>`;
    const client = { platform: W.platform, tg: W.version, scheme: W.colorScheme, fs: W.isFullscreen ? 1 : 0, vw: innerWidth, vh: innerHeight, app: MZ.version, sp: (W.initDataUnsafe && W.initDataUnsafe.start_param) || '' };
    const [dev, cloud, sess] = await Promise.all([timeout(loadDevice(), 1500), timeout(loadCloud(), 2500), timeout(post('/api/session', { initData: W.initData, sid, client }), 4000)]);
    const server = sess && sess.state ? parse(sess.state) : null;
    [dev, cloud, server].forEach(st => st && MZ.adopt(st));
    MZ.tgSession = sess;
    // вирівняти всі сховища до найновішого стану
    const json = JSON.stringify(MZ.S()); saveDevice(json); setTimeout(() => saveCloud(json), 1500); setTimeout(() => saveServer(), 3000);
  };

  /* ---- рейтинг і запрошення ---- */
  MZ.tgLeaderboard = async (el) => {
    if (!el) return;
    const r = await post('/api/leaderboard', { initData: W.initData });
    if (!r || !r.top) { el.innerHTML = '<p class="muted">Рейтинг зараз недоступний.</p>'; return; }
    if (!r.top.length) { el.innerHTML = '<p class="muted">Поки порожньо. Пройди урок — і ти тут.</p>'; return; }
    el.innerHTML = '<ol class="lb-l">' + r.top.map(u => `<li class="${u.me ? 'me' : ''}"><span class="lb-n"></span><b>${u.xp} XP</b></li>`).join('') + '</ol>' + (r.me && r.me.rank > r.top.length ? `<p class="muted">Твоє місце: ${r.me.rank} · ${r.me.xp} XP</p>` : '');
    el.querySelectorAll('.lb-n').forEach((s, i) => { s.textContent = r.top[i].name || 'Учень'; });
  };
  MZ.tgInvite = () => {
    const link = `https://t.me/${CFG.bot || ''}?startapp=ref_${uid}`;
    const text = 'Вчуся на електрика по 5 хвилин на день у «Майстер з нуля». Приєднуйся:';
    try { W.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text)); } catch (e) { }
    MZ.track('invite');
  };
})();
