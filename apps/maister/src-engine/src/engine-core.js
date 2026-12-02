(function () {
  const U = MZ.U;
  const $ = (s, r = document) => r.querySelector(s);
  const TGU = (() => { try { return window.Telegram && Telegram.WebApp && Telegram.WebApp.initData && Telegram.WebApp.initDataUnsafe.user ? Telegram.WebApp.initDataUnsafe.user.id : null; } catch (e) { return null; } })();
  const KEY = TGU ? 'mz.v1.u' + TGU : 'mz.v1'; // у Telegram — окремий ключ на кожного користувача
  MZ.uid = TGU;
  const DAY = 864e5;
  const today = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return today(d); };
  const diffDays = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / DAY);
  MZ.today = today; MZ.addDays = addDays;

  /* ===== Стан ===== */
  const DEF = () => ({ v: 1, onb: false, name: '', course: 'elektryka', theme: 'auto', sound: true, vib: true, limitEnergy: true, goal: 30, plan: 3, planStart: today(), pro: false, proPlan: '',
    xp: 0, streak: 0, best: 0, lastDay: null, days: {}, energy: 5, eTs: Date.now(), lessons: {}, tests: {}, boxes: {}, ach: {}, labSeen: {}, reviews: 0, unlockAll: false, safetyRead: false, fullscreen: true, lb: true, updatedAt: 0 });
  let S = DEF();
  try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(DEF(), JSON.parse(raw)); } catch (e) { /* приватний режим */ }
  MZ.S = () => S;
  let syncT = null;
  MZ.hooks = { save: [] };
  MZ.save = (opts = {}) => {
    S.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
    if (!opts.local) { clearTimeout(syncT); syncT = setTimeout(MZ.pushSync, 1500); MZ.hooks.save.forEach(f => { try { f(S); } catch (e) { } }); }
  };
  // прийняти стан з іншого сховища, якщо він новіший
  MZ.adopt = (n) => { if (!n || typeof n !== 'object' || (n.updatedAt || 0) <= (S.updatedAt || 0)) return false; S = Object.assign(DEF(), n); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } applyTheme(); return true; };
  MZ.track = MZ.track || function () { };
  MZ.replaceState = (n) => { S = Object.assign(DEF(), n); MZ.save(); applyTheme(); };

  /* ===== Енергія ===== */
  const EMAX = 5, EREGEN = 30 * 60 * 1000;
  MZ.energy = () => {
    if (!S.limitEnergy || S.pro) return Infinity;
    if (S.energy < EMAX) { const n = Math.floor((Date.now() - S.eTs) / EREGEN); if (n > 0) { S.energy = Math.min(EMAX, S.energy + n); S.eTs = S.energy >= EMAX ? Date.now() : S.eTs + n * EREGEN; MZ.save({ local: true }); } }
    return S.energy;
  };
  MZ.spendEnergy = () => { if (!S.limitEnergy || S.pro) return; if (S.energy >= EMAX) S.eTs = Date.now(); S.energy = Math.max(0, S.energy - 1); MZ.save(); };
  MZ.addEnergy = (n = 1) => { S.energy = Math.min(EMAX, S.energy + n); MZ.save(); };
  MZ.nextEnergyIn = () => Math.max(0, EREGEN - (Date.now() - S.eTs));

  /* ===== Рівні, XP, серія ===== */
  const LEVELS = [['Учень', 0], ['Підмайстер', 150], ['Монтажник', 450], ['Майстер', 900]];
  MZ.level = (xp = S.xp) => { let i = 0; LEVELS.forEach((l, k) => { if (xp >= l[1]) i = k; }); const nx = LEVELS[i + 1]; return { i, name: LEVELS[i][0], next: nx ? nx[0] : null, from: LEVELS[i][1], to: nx ? nx[1] : LEVELS[i][1], pct: nx ? (xp - LEVELS[i][1]) / (nx[1] - LEVELS[i][1]) : 1 }; };
  MZ.addXP = (n) => {
    const before = MZ.level().i; const t = today();
    const prevStreak = S.streak;
    if (S.lastDay !== t) { S.streak = S.lastDay && diffDays(S.lastDay, t) === 1 ? S.streak + 1 : 1; S.lastDay = t; MZ.track('streak', { n: S.streak }); }
    S.best = Math.max(S.best, S.streak); S.xp += n; S.days[t] = (S.days[t] || 0) + n; MZ.save();
    return { levelUp: MZ.level().i > before, streakUp: S.streak !== prevStreak, streak: S.streak };
  };
  MZ.streakAlive = () => S.lastDay && diffDays(S.lastDay, today()) <= 1 ? S.streak : 0;

  /* ===== Досягнення ===== */
  const ACH = [
    ['first', 'Перший урок', 'Пройди перший урок', '⚡', s => doneCount(s) >= 1],
    ['five', 'Розігрів', 'Пройди 5 уроків', '🔧', s => doneCount(s) >= 5],
    ['perfect', 'Без жодної помилки', 'Урок на 3 зірки', '★', s => Object.values(s.lessons).some(l => l.stars === 3)],
    ['safety', 'Безпека понад усе', 'Прочитай розділ «Безпека»', '⛑', s => s.safetyRead],
    ['test1', 'Перша контрольна', 'Склади будь-яку контрольну', '✓', s => Object.values(s.tests).some(t => t.pass)],
    ['streak3', 'Три дні поспіль', 'Серія 3 дні', '🔥', s => s.best >= 3],
    ['streak7', 'Тиждень у ритмі', 'Серія 7 днів', '🔥', s => s.best >= 7],
    ['lab5', 'Дослідник', 'Відкрий 5 симуляцій у Лабораторії', '🧪', s => Object.keys(s.labSeen).length >= 5],
    ['review3', 'Повторення — мати навчання', '3 сесії Повторення', '↻', s => s.reviews >= 3],
    ['xp500', 'Півтисячі', 'Набери 500 XP', '◆', s => s.xp >= 500],
    ['half', 'Половина шляху', 'Пройди 4 глави', '½', s => Object.values(s.tests).filter(t => t.pass).length >= 4],
    ['master', 'Курс завершено', 'Склади всі 8 контрольних', '🏅', s => Object.values(s.tests).filter(t => t.pass).length >= 8]
  ];
  MZ.ACH = ACH;
  function doneCount(s) { return Object.values(s.lessons).filter(l => l.done).length; }
  MZ.checkAch = () => { const nw = []; ACH.forEach(a => { if (!S.ach[a[0]] && a[4](S)) { S.ach[a[0]] = today(); nw.push(a); MZ.track('achievement', { id: a[0] }); } }); if (nw.length) MZ.save(); return nw; };

  /* ===== Курс і розблокування ===== */
  MZ.course = () => MZ.courses[S.course] && MZ.courses[S.course].ready ? MZ.courses[S.course] : MZ.courses.elektryka;
  MZ.unitDone = (u) => u.type === 'lesson' ? !!(S.lessons[u.id] && S.lessons[u.id].done) : !!(S.tests[u.ch] && S.tests[u.ch].pass);
  MZ.unitOpen = (u) => {
    if (S.unlockAll) return true;
    const f = MZ.course().flat; const i = f.indexOf(u);
    return i === 0 || MZ.unitDone(f[i - 1]) || MZ.unitDone(u);
  };
  MZ.progress = () => { const f = MZ.course().flat; const d = f.filter(MZ.unitDone).length; return { done: d, total: f.length, pct: d / f.length }; };
  MZ.planInfo = () => {
    const p = MZ.progress(); const totalDays = S.plan * 7; const perDay = Math.ceil(p.total / totalDays);
    const left = p.total - p.done; const daysLeft = Math.ceil(left / perDay);
    const finish = addDays(today(), daysLeft);
    const planned = addDays(S.planStart, totalDays);
    return { perDay, left, finish, planned, onTrack: finish <= planned };
  };

  /* ===== Leitner ===== */
  const BOX_DAYS = [0, 0, 1, 3, 7, 14];
  MZ.leitner = (id, ok) => {
    const b = S.boxes[id] || { b: 1, due: today(), wrong: 0, seen: 0 };
    b.seen++; if (ok) { b.b = Math.min(5, b.b + 1); } else { b.b = 1; b.wrong++; }
    b.due = addDays(today(), BOX_DAYS[b.b]); S.boxes[id] = b;
  };
  MZ.reviewPool = (n = 10) => {
    const c = MZ.course(); const t = today();
    const all = Object.entries(S.boxes).filter(([id]) => c.exIndex[id]);
    let due = all.filter(([, b]) => b.due <= t).sort((a, b) => a[1].b - b[1].b || b[1].wrong - a[1].wrong);
    if (due.length < n) { const weak = all.filter(([id, b]) => !due.find(d => d[0] === id) && b.wrong > 0).sort((a, b) => b[1].wrong - a[1].wrong); due = due.concat(weak); }
    return due.slice(0, n).map(([id]) => c.exIndex[id]);
  };
  MZ.weakSpots = () => { const c = MZ.course(); return Object.entries(S.boxes).filter(([id, b]) => c.exIndex[id] && b.wrong > 0).sort((a, b) => b[1].wrong - a[1].wrong).slice(0, 6).map(([id, b]) => ({ e: c.exIndex[id], b })); };

  /* ===== Звуки (WebAudio, синтез) і вібрація ===== */
  let AC = null;
  MZ.ac = () => { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } return AC; };
  function tone(f, t0, d, type = 'sine', g = 0.15, f2) {
    const a = AC; const o = a.createOscillator(), v = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, a.currentTime + t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + t0 + d);
    v.gain.setValueAtTime(0.0001, a.currentTime + t0); v.gain.exponentialRampToValueAtTime(g, a.currentTime + t0 + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + d);
    o.connect(v); v.connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + d + 0.02);
  }
  function noise(t0, d, g = 0.2) { const a = AC; const b = a.createBuffer(1, a.sampleRate * d, a.sampleRate); const ch = b.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length); const s = a.createBufferSource(); s.buffer = b; const v = a.createGain(); v.gain.value = g; const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; s.connect(f); f.connect(v); v.connect(a.destination); s.start(a.currentTime + t0); }
  MZ.sfx = (k) => {
    if (!S.sound || !MZ.ac()) return;
    try {
      ({ good: () => { tone(660, 0, .12, 'triangle'); tone(990, .09, .18, 'triangle'); },
        bad: () => { tone(180, 0, .22, 'sawtooth', .08, 120); },
        tick: () => tone(1200, 0, .05, 'square', .05),
        click: () => { noise(0, .03, .12); tone(300, 0, .04, 'square', .05); },
        beep: () => tone(2400, 0, .12, 'sine', .08),
        zap: () => { noise(0, .18, .25); tone(90, 0, .2, 'sawtooth', .1, 40); },
        level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .22, 'triangle', .12)),
        done: () => { [392, 523, 659].forEach((f, i) => tone(f, i * .1, .25, 'triangle', .12)); tone(784, .32, .5, 'triangle', .12); },
        pop: () => tone(880, 0, .07, 'sine', .08, 1320)
      }[k] || (() => { }))();
    } catch (e) { }
  };
  MZ.vib = (p, kind) => { if (S.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { } };

  /* ===== Тема ===== */
  function applyTheme() {
    const sys = MZ.tg ? MZ.tg.colorScheme === 'dark' : (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    const dark = S.theme === 'dark' || (S.theme === 'auto' && sys);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#151A21' : '#E9ECE8';
    if (MZ.onTheme) try { MZ.onTheme(dark); } catch (e) { }
  }
  MZ.applyTheme = applyTheme;
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { }

  /* ===== Маскот «Іскра» (оригінальний персонаж серії) ===== */
  MZ.mascot = (mood = 'idle', size = 96) => `<svg class="iskra m-${mood}" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true">
    <g class="ik-body"><path d="M60 22 C86 22 100 44 100 68 C100 92 82 108 60 108 C38 108 20 92 20 68 C20 44 34 22 60 22Z" fill="var(--acc)" stroke="var(--ink-fixed)" stroke-width="4"/>
    <path d="M30 40 C36 22 84 22 90 40 L94 46 H26Z" fill="#F4F4F0" stroke="var(--ink-fixed)" stroke-width="4" stroke-linejoin="round"/>
    <path d="M63 26 L55 37 H61 L57 44 L67 33 H61 Z" fill="var(--acc)" stroke="var(--ink-fixed)" stroke-width="2" stroke-linejoin="round"/>
    <g class="ik-eyes"><ellipse cx="46" cy="66" rx="5" ry="6.5" fill="var(--ink-fixed)"/><ellipse cx="74" cy="66" rx="5" ry="6.5" fill="var(--ink-fixed)"/><circle cx="47.5" cy="63.5" r="1.8" fill="#fff"/><circle cx="75.5" cy="63.5" r="1.8" fill="#fff"/></g>
    <path class="ik-mouth" d="M48 84 Q60 94 72 84" fill="none" stroke="var(--ink-fixed)" stroke-width="4" stroke-linecap="round"/>
    <path class="ik-arm" d="M98 70 q12 -6 10 -20" fill="none" stroke="var(--ink-fixed)" stroke-width="5" stroke-linecap="round"/></g></svg>`;

  /* Жива анімація TGS (якщо вбудовано), інакше — статичний SVG */
  const MOOD2TGS = { idle: 'iskra_idle', happy: 'iskra_happy', sad: 'iskra_sad', cheer: 'iskra_cheer' };
  MZ.live = (name, size = 96, opts = {}) => {
    const key = MOOD2TGS[name] || name;
    if (!(MZ.TGS && MZ.TGS[key])) return MOOD2TGS[name] || name === 'cheer' ? MZ.mascot(name === 'cheer' ? 'happy' : name, size) : '';
    return `<span class="tgs" data-tgs="${key}" data-loop="${opts.loop === false ? 0 : 1}" style="width:${size}px;height:${size}px" aria-hidden="true"></span>`;
  };

  /* ===== Логотипи ===== */
  MZ.bonaMark = (s = 28) => `<svg width="${s}" height="${s}" viewBox="0 0 40 40" aria-hidden="true"><defs><mask id="bmh${s}"><rect width="40" height="40" fill="#fff"/><circle cx="20" cy="20" r="9" fill="#000"/></mask></defs><circle cx="20" cy="20" r="18" fill="#7C5CFF" mask="url(#bmh${s})"/><circle cx="${(20 - 9 * Math.SQRT1_2).toFixed(2)}" cy="${(20 - 9 * Math.SQRT1_2).toFixed(2)}" r="4.5" fill="#F2F0EA"/></svg>`;
  MZ.bonaCredit = () => `<a class="bona" href="https://bonaidea.pro" target="_blank" rel="noopener">${MZ.bonaMark(26)}<span>Зроблено в Bonaidea · bonaidea.pro</span></a>`;
  MZ.seriesMark = (s = 34) => `<svg width="${s}" height="${s}" viewBox="0 0 40 40" aria-hidden="true"><rect x="2" y="2" width="36" height="36" rx="9" fill="var(--ink-fixed)"/><rect x="9" y="9" width="10" height="22" rx="2.5" fill="var(--acc)"/><rect x="21" y="9" width="10" height="22" rx="2.5" fill="#F4F4F0"/><rect x="11" y="12" width="6" height="7" rx="1" fill="var(--ink-fixed)"/><rect x="23" y="21" width="6" height="7" rx="1" fill="var(--ink-fixed)"/></svg>`;

  MZ.DISCLAIMER = 'Це теоретичний курс. Він не замінює професійного навчання, допуску до електроробіт і навчання з охорони праці. Роботи в електроустановках виконують лише кваліфіковані фахівці з відповідним допуском.';
  MZ.RULE = ['Знеструм', 'Убезпеч від випадкового ввімкнення', 'Перевір відсутність напруги'];
  MZ.ruleHTML = () => `<div class="rule3" role="note" aria-label="Правило безпеки"><b class="r3-h"><span>Перед будь-якою роботою</span></b><ol>${MZ.RULE.map(r => `<li>${r}</li>`).join('')}</ol></div>`;

  /* ===== Модалки, тости ===== */
  const modals = [];
  MZ.modal = (html, opts = {}) => {
    const m = U.h(`<div class="modal ${opts.cls || ''}" role="dialog" aria-modal="true"><div class="m-card">${opts.close === false ? '' : '<button class="m-x" aria-label="Закрити">✕</button>'}${html}</div></div>`);
    document.body.appendChild(m); modals.push(m);
    requestAnimationFrame(() => m.classList.add('in'));
    const close = () => { m.classList.remove('in'); setTimeout(() => m.remove(), 200); const i = modals.indexOf(m); if (i >= 0) modals.splice(i, 1); opts.onClose && opts.onClose(); };
    const x = m.querySelector('.m-x'); if (x) x.addEventListener('click', close);
    m.addEventListener('click', e => { if (e.target === m && opts.close !== false) close(); });
    m.close = close; const f = m.querySelector('button, input, textarea, select'); if (f) setTimeout(() => f.focus(), 60);
    return m;
  };
  MZ.closeAllModals = () => modals.slice().forEach(m => m.close());
  MZ.toast = (txt) => { const t = U.h(`<div class="toast" role="status"></div>`); t.textContent = txt; document.body.appendChild(t); requestAnimationFrame(() => t.classList.add('in')); setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, 2200); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modals.length) modals[modals.length - 1].close(); });

  /* ===== Святкування: Lottie (згенерований JSON) або канвас-запасний ===== */
  MZ.celebrate = (box) => {
    try {
      if (window.lottie && MZ.LOTTIE) {
        const host = U.h('<div class="lottie-host" aria-hidden="true"></div>'); (box || document.body).appendChild(host);
        const a = lottie.loadAnimation({ container: host, renderer: 'svg', loop: false, autoplay: true, animationData: JSON.parse(JSON.stringify(MZ.LOTTIE)) });
        a.addEventListener('complete', () => { a.destroy(); host.remove(); });
        return;
      }
    } catch (e) { }
  };

  /* ===== Синхронізація з базою artifact (якщо доступна) ===== */
  let DB = null, REF = null; MZ.syncState = 'local';
  MZ.initSync = async () => {
    try {
      if (!window.claude || typeof claude.use !== 'function') return;
      const timeout = new Promise(r => setTimeout(() => r(null), 10000));
      const db = await Promise.race([claude.use('db'), timeout]); const user = await Promise.race([claude.use('user'), timeout]);
      if (!db || !user || !user.id) return;
      const id = await user.id(); if (!id) return;
      DB = db; REF = db.collection('data/users/' + id).doc('progress');
      const snap = await Promise.race([REF.get(), timeout]);
      const raw = snap && (typeof snap.data === 'function' ? snap.data() : (snap.data !== undefined ? snap.data : snap));
      if (raw && raw.json) { const remote = JSON.parse(raw.json); if ((remote.updatedAt || 0) > (S.updatedAt || 0)) { S = Object.assign(DEF(), remote); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } applyTheme(); MZ.render && MZ.render(); MZ.toast('Прогрес підтягнуто з вашого профілю'); } }
      MZ.syncState = 'db'; MZ.pushSync();
    } catch (e) { MZ.syncState = 'local'; }
  };
  let pushing = false;
  MZ.pushSync = async () => { if (!REF || pushing) return; pushing = true; try { await REF.set({ json: JSON.stringify(S), updatedAt: S.updatedAt }); MZ.syncState = 'db'; } catch (e) { MZ.syncState = 'err'; } pushing = false; };

  /* ===== Експорт / імпорт ===== */
  MZ.exportJSON = () => JSON.stringify({ app: 'maister-z-nulia', v: 1, exportedAt: new Date().toISOString(), state: S }, null, 1);
  MZ.importJSON = (txt) => {
    let o; try { o = JSON.parse(txt); } catch (e) { return 'Це не JSON. Встав увесь текст експорту.'; }
    if (!o || o.app !== 'maister-z-nulia' || !o.state) return 'Файл не схожий на експорт «Майстер з нуля».';
    MZ.replaceState(o.state); return '';
  };

  applyTheme();
})();
