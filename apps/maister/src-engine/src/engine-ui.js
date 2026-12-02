(function () {
  const U = MZ.U, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = U.esc, S = () => MZ.S();
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let V = { name: 'home' };
  const view = () => $('#view');
  const ICON = {
    home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>', review: '<path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5"/>', lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/>', profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>', energy: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z"/>', gem: '<path d="M6 3h12l4 6-10 12L2 9z"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.5"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'
  };
  const ic = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ''}</svg>`;
  MZ.ic = ic;

  /* ===== Каркас і навігація ===== */
  const TABS = [['home', 'Навчання', 'home'], ['review', 'Повторення', 'review'], ['lab', 'Лабораторія', 'lab'], ['profile', 'Профіль', 'profile']];
  function shell() {
    const app = $('#app');
    app.innerHTML = `<aside class="side"><div class="brand">${MZ.seriesMark(38)}<div><b>Майстер з нуля</b><span>серія курсів відбудови</span></div></div><nav class="side-nav" aria-label="Розділи">${TABS.map(t => `<button class="nv" data-go="${t[0]}">${ic(t[2])}<span>${t[1]}</span></button>`).join('')}</nav><div class="side-foot"><button class="nv sm" data-go="safety">${ic('shield')}<span>Безпека</span></button><button class="nv sm" data-go="about">${ic('info')}<span>Про курс</span></button></div></aside>
      <main id="view" tabindex="-1"></main>
      <nav class="tabs" aria-label="Розділи">${TABS.map(t => `<button class="tb" data-go="${t[0]}">${ic(t[2])}<span>${t[1]}</span></button>`).join('')}</nav>`;
    $$('[data-go]', app).forEach(b => b.addEventListener('click', () => MZ.go(b.dataset.go)));
  }
  MZ.go = (name, p = {}) => { V = Object.assign({ name }, p); MZ.closeAllModals(); render(); try { view().scrollTop = 0; window.scrollTo(0, 0); } catch (e) { } };
  MZ.view = () => V.name;
  // кнопка «Назад» (Telegram BackButton, Escape)
  MZ.back = () => {
    const m = document.querySelectorAll('.modal.in'); if (m.length) { const x = m[m.length - 1].querySelector('.m-x'); if (x) x.click(); return; }
    if (V.name === 'lesson') { const q = $('#quit'); if (q) q.click(); return; }
    if (V.name === 'result') { const n = $('#nx'); if (n) n.click(); return; }
    if (V.name === 'sim') return MZ.go('lab');
    if (V.name === 'cert') return MZ.go('profile');
    if (V.name !== 'home') return MZ.go('home');
  };
  function render() {
    const s = S();
    if (!s.onb) { document.body.classList.add('no-nav'); return onboarding(); }
    if (!$('#view')) shell();
    const full = ['lesson', 'result'].includes(V.name);
    document.body.classList.toggle('no-nav', full);
    $$('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === V.name || (V.name === 'sim' && b.dataset.go === 'lab')));
    ({ home, review, lab, profile, sim: simView, about, safety, pro, cert, lesson: () => { }, result: () => { } }[V.name] || home)();
    if (MZ.onRoute) try { MZ.onRoute(V.name); } catch (e) { }
    try { view().focus({ preventScroll: true }); } catch (e) { }
  }
  MZ.render = render;

  /* ===== Онбординг ===== */
  function onboarding(step = 0) {
    const app = $('#app'); const s = S();
    const steps = [
      () => `<div class="onb"><div class="onb-logo">${MZ.seriesMark(56)}<b>Майстер з нуля</b></div><div class="onb-m">${MZ.live('happy', 132)}</div><h1>Професії відбудови — з телефона, по 5 хвилин</h1><p class="lead">Привіт, я Іскра. Обери курс, з якого почнемо.</p>
        <div class="courses">${MZ.order.map(id => { const c = MZ.courses[id]; return `<button class="course-card ${c.ready ? '' : 'soon'}" data-c="${id}" ${c.ready ? '' : 'disabled'} style="--cc:${c.accent}"><i></i><b>${esc(c.title)}</b><span>${esc(c.tagline)}</span>${c.ready ? '' : '<em>Скоро</em>'}</button>`; }).join('')}</div></div>`,
      () => `<div class="onb"><div class="onb-m">${MZ.live('idle', 110)}</div><h1>Спершу — про безпеку</h1><div class="disc">${MZ.DISCLAIMER}</div>${MZ.ruleHTML()}<label class="chk big"><input type="checkbox" id="acc"><span>Я розумію: це теорія, а не допуск до робіт.</span></label><button class="btn wide" id="nx" disabled>Далі</button></div>`,
      () => `<div class="onb"><h1>Налаштуймо план</h1><label class="fld"><span>Як до тебе звертатися? (необов’язково)</span><input id="nm" maxlength="40" autocomplete="given-name" value="${esc(s.name)}"></label>
        <div class="fld"><span>Пройти курс за</span><div class="seg big" id="pl">${[2, 3, 4].map(w => `<button class="seg-b ${s.plan === w ? 'on' : ''}" data-w="${w}">${w} тижні</button>`).join('')}</div></div>
        <div class="fld"><span>Ціль на день</span><div class="seg big" id="gl">${[[20, 'Легко · 20 XP'], [30, 'Норм · 30 XP'], [50, 'Інтенсив · 50 XP']].map(g => `<button class="seg-b ${s.goal === g[0] ? 'on' : ''}" data-g="${g[0]}">${g[1]}</button>`).join('')}</div></div>
        <p class="muted">Один урок — 3–5 хвилин. 31 урок і 8 контрольних.</p><button class="btn wide" id="go">Почати навчання</button></div>`
    ];
    app.innerHTML = `<main id="view" class="onb-wrap">${steps[step]()}</main>`;
    MZ.track('onb', { step }); if (MZ.onRoute) try { MZ.onRoute(step ? 'onb' : 'home'); } catch (e) { }
    if (step === 0) $$('.course-card').forEach(b => b.addEventListener('click', () => { MZ.ac(); s.course = b.dataset.c; MZ.sfx('pop'); onboarding(1); }));
    if (step === 1) { const c = $('#acc'), n = $('#nx'); c.addEventListener('change', () => n.disabled = !c.checked); n.addEventListener('click', () => onboarding(2)); }
    if (step === 2) {
      $$('#pl .seg-b').forEach(b => b.addEventListener('click', () => { s.plan = +b.dataset.w; $$('#pl .seg-b').forEach(x => x.classList.toggle('on', x === b)); }));
      $$('#gl .seg-b').forEach(b => b.addEventListener('click', () => { s.goal = +b.dataset.g; $$('#gl .seg-b').forEach(x => x.classList.toggle('on', x === b)); }));
      $('#go').addEventListener('click', () => { s.name = $('#nm').value.trim().slice(0, 40); s.onb = true; s.planStart = MZ.today(); MZ.save(); MZ.track('onb_done', { plan: s.plan, goal: s.goal, course: s.course }); MZ.sfx('done'); app.innerHTML = ''; V = { name: 'home' }; render(); });
    }
  }

  /* ===== Верхня панель ===== */
  function topbar() {
    const s = S(), c = MZ.course(), e = MZ.energy();
    return `<header class="top"><button class="crs" id="crs" style="--cc:${c.accent}" aria-label="Змінити курс"><i></i><span>${esc(c.short)}</span></button>
      <div class="pills"><span class="pill" title="Серія днів">${ic('flame', 'fl')}<b>${MZ.streakAlive()}</b></span><span class="pill" title="Енергія">${ic('energy', 'en')}<b>${e === Infinity ? '∞' : e}</b></span><span class="pill" title="Досвід">${ic('gem', 'xp')}<b>${s.xp}</b></span>
      <button class="pill pro ${s.pro ? 'on' : ''}" id="pro">${s.pro ? 'Pro' : 'Pro'}</button></div></header>`;
  }
  function bindTop() {
    $('#crs').addEventListener('click', courseSwitch); $('#pro').addEventListener('click', () => MZ.go('pro'));
  }
  function courseSwitch() {
    const m = MZ.modal(`<h2>Курси серії</h2><div class="courses">${MZ.order.map(id => { const c = MZ.courses[id]; return `<button class="course-card ${c.ready ? '' : 'soon'} ${S().course === id ? 'cur' : ''}" data-c="${id}" ${c.ready ? '' : 'disabled'} style="--cc:${c.accent}"><i></i><b>${esc(c.title)}</b><span>${esc(c.tagline)}</span>${c.ready ? '' : '<em>Скоро</em>'}</button>`; }).join('')}</div><p class="muted">Нові курси — новий контент-пакет і нові симуляції на тому ж рушії. У Pro відкриваються одразу після виходу.</p>`);
    $$('.course-card', m).forEach(b => b.addEventListener('click', () => { S().course = b.dataset.c; MZ.save(); MZ.track('course', { id: b.dataset.c }); m.close(); render(); }));
  }

  /* ===== Головна: шлях-щиток ===== */
  function home() {
    const s = S(), c = MZ.course(), t = MZ.today(), todayXP = s.days[t] || 0, pl = MZ.planInfo(), pr = MZ.progress();
    let cur = c.flat.find(u => !MZ.unitDone(u) && MZ.unitOpen(u));
    const html = `${topbar()}<div class="page">
      <section class="hero-card"><div class="hc-m">${MZ.live(todayXP >= s.goal ? 'happy' : 'idle', 84)}</div><div class="hc-t"><h1>${s.name ? 'Привіт, ' + esc(s.name) + '!' : 'Привіт!'}</h1>
        <div class="goal"><div class="goal-bar"><i style="width:${Math.min(100, todayXP / s.goal * 100)}%"></i></div><span>Ціль дня: <b>${Math.min(todayXP, s.goal)} / ${s.goal} XP</b></span></div>
        <p class="muted">${pr.done}/${pr.total} пройдено · за планом ${pl.perDay} на день · фініш ${fmtDate(pl.finish)}</p></div>
        ${cur ? `<button class="btn" id="cont">${MZ.unitDone(c.flat[0]) ? 'Продовжити' : 'Почати перший урок'}</button>` : ''}</section>
      <button class="safety-strip" id="saf">${ic('shield')}<span><b>Безпека:</b> ${MZ.RULE.join(' → ')}</span></button>
      ${c.chapters.map((ch, ci) => chapterHTML(c, ch, ci)).join('')}
      <p class="disc small">${MZ.DISCLAIMER}</p></div>`;
    view().innerHTML = html; bindTop();
    $('#saf').addEventListener('click', () => MZ.go('safety'));
    const cb = $('#cont'); if (cb) cb.addEventListener('click', () => openUnit(cur));
    $$('.mod').forEach(b => b.addEventListener('click', () => unitSheet(c.flat.find(u => u.id === b.dataset.u))));
    const curEl = $('.mod.cur'); if (curEl && V.scrollCur) curEl.scrollIntoView({ block: 'center' });
  }
  function fmtDate(iso) { const d = new Date(iso + 'T12:00:00'); return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }); }
  function chapterHTML(c, ch, ci) {
    const units = c.flat.filter(u => u.ch === ch.id); const done = units.filter(MZ.unitDone).length;
    const firstOpen = units.find(u => !MZ.unitDone(u) && MZ.unitOpen(u));
    return `<section class="chapter ${done === units.length ? 'complete' : ''}"><header><span class="ch-n">Глава ${ci + 1}</span><h2>${esc(ch.title)}</h2><span class="ch-p">${done}/${units.length}</span></header>
      <div class="rail"><div class="rail-bar" aria-hidden="true"></div><div class="mods">${units.map(u => {
        const d = MZ.unitDone(u), o = MZ.unitOpen(u), isT = u.type === 'test';
        const st = u.type === 'lesson' && S().lessons[u.id] ? S().lessons[u.id].stars || 0 : 0;
        const label = isT ? 'Тест' : u.id;
        return `<button class="mod ${isT ? 'test' : ''} ${d ? 'done' : ''} ${o ? '' : 'locked'} ${u === firstOpen ? 'cur' : ''}" data-u="${u.id}" aria-label="${isT ? 'Контрольна глави ' + (ci + 1) : 'Урок ' + u.id + ': ' + esc(u.ref.title)}${d ? ', пройдено' : o ? '' : ', закрито'}">
          <span class="m-top">${isT ? 'ПЗВ' : ''}</span><span class="m-lever"><i></i></span><span class="m-lab">${label}</span>${!isT && st ? `<span class="m-st">${'★'.repeat(st)}</span>` : ''}${!o ? `<span class="m-lock">${ic('lock')}</span>` : ''}</button>`;
      }).join('')}</div></div></section>`;
  }
  function unitSheet(u) {
    if (!MZ.unitOpen(u)) { const m = MZ.modal(`<div class="sheet-lock">${MZ.live('idle', 72)}<h2>Поки закрито</h2><p>Пройди попередній урок, щоб відкрити цей. Або увімкни «Відкрити все» в профілі (для огляду).</p><button class="btn wide" id="ok">Зрозуміло</button></div>`, { cls: 'sheet' }); $('#ok', m).addEventListener('click', m.close); return; }
    const isT = u.type === 'test', l = u.ref; const rec = isT ? S().tests[u.ch] : S().lessons[u.id];
    const m = MZ.modal(`<div class="u-sheet"><span class="u-kind">${isT ? 'Контрольна · 10–12 питань · поріг 80 %' : 'Урок ' + u.id + ' · 3–5 хв'}</span><h2>${esc(isT ? 'Контрольна: ' + l.title : l.title)}</h2>${!isT ? `<p>${esc(l.sub)}</p>` : ''}
      ${rec ? `<p class="muted">${isT ? 'Найкращий результат: ' + rec.best + ' %' : 'Зірки: ' + '★'.repeat(rec.stars || 0) + '☆'.repeat(3 - (rec.stars || 0))}</p>` : ''}
      ${!isT && l.safety ? MZ.ruleHTML() : ''}<button class="btn wide" id="st">${rec ? 'Пройти ще раз' : 'Почати'}</button></div>`, { cls: 'sheet' });
    $('#st', m).addEventListener('click', () => { m.close(); openUnit(u); });
  }
  function openUnit(u) { if (u.type === 'test') startTest(u.ref); else startLesson(u.ref); }

  /* ===== Енергія ===== */
  function noEnergy(back) {
    const mins = Math.ceil(MZ.nextEnergyIn() / 60000);
    MZ.track('energy_out');
    const m = MZ.modal(`<div class="center">${MZ.live('sad', 90)}<h2>Енергія скінчилась</h2><p>+1 енергії через ${mins} хв. Або відновлюй її в Повторенні — це ще й закріпить знання.</p>
      <button class="btn wide" id="rv">Повторення (+1 енергії)</button><button class="btn wide alt" id="pr">Pro — без обмежень (демо)</button><button class="btn wide ghost" id="ex">${back ? 'Вийти з уроку' : 'Закрити'}</button><p class="muted small">Обмеження можна вимкнути в Профілі → Налаштування.</p></div>`, { close: !back });
    $('#rv', m).addEventListener('click', () => { m.close(); MZ.go('review'); });
    $('#pr', m).addEventListener('click', () => { m.close(); MZ.go('pro'); });
    $('#ex', m).addEventListener('click', () => { m.close(); if (back) MZ.go('home'); });
  }

  /* ===== Програвач уроку / контрольної / повторення ===== */
  let P = null; // поточна сесія
  function startLesson(l) {
    if (MZ.energy() <= 0) return noEnergy(false);
    MZ.ac();
    const info = [];
    if (l.safety) info.push({ k: 'rule' });
    info.push({ k: 'hook' }); l.theory.forEach(t => info.push({ k: 'theory', t })); if (l.explore) info.push({ k: 'explore' });
    MZ.track('lesson_start', { l: l.id });
    P = { mode: 'lesson', l, info, ii: 0, Q: l.ex.map(e => ({ e, retry: false })), qi: 0, total: l.ex.length, okFirst: 0, mistakes: 0, t0: Date.now(), answered: 0, phase: 'info' };
    V = { name: 'lesson' }; render(); playerShell(); step();
  }
  function startTest(ch) {
    MZ.ac();
    const c = MZ.course(); const pool = ch.lessons.flatMap(l => l.ex.filter(e => e.t !== 'sim'));
    const pick = shuffle(ch.test.extra).concat(shuffle(pool)).slice(0, Math.min(12, Math.max(10, ch.test.extra.length + 9)));
    MZ.track('test_start', { ch: ch.id });
    P = { mode: 'test', ch, info: [], ii: 0, Q: shuffle(pick).map(e => ({ e })), qi: 0, total: pick.length, okFirst: 0, mistakes: 0, t0: Date.now(), answered: 0, phase: 'ex' };
    V = { name: 'lesson' }; render(); playerShell(); step();
  }
  function startReview() {
    const pool = MZ.reviewPool(10); if (!pool.length) return;
    MZ.ac();
    MZ.track('review_start', { n: pool.length });
    P = { mode: 'review', info: [], ii: 0, Q: pool.map(e => ({ e })), qi: 0, total: pool.length, okFirst: 0, mistakes: 0, t0: Date.now(), answered: 0, phase: 'ex' };
    V = { name: 'lesson' }; render(); playerShell(); step();
  }
  function playerShell() {
    const title = P.mode === 'lesson' ? P.l.title : P.mode === 'test' ? 'Контрольна: ' + P.ch.title : 'Повторення';
    view().innerHTML = `<div class="player"><header class="ph"><button class="ic-btn" id="quit" aria-label="Вийти">${ic('x')}</button><div class="pbar" role="progressbar" aria-label="Прогрес"><i></i></div><span class="pill">${ic('energy', 'en')}<b id="pe"></b></span></header>
      <div class="pt"><span>${esc(title)}</span></div><div class="pbody" id="pb"></div>
      <footer class="pf" id="pf"><div class="fb" id="fb" aria-live="assertive"></div><div class="pf-row"><button class="btn ghost" id="skip">Пропустити</button><button class="btn" id="main" disabled>Перевірити</button></div></footer></div>`;
    $('#quit').addEventListener('click', () => {
      const m = MZ.modal(`<div class="center">${MZ.live('sad', 80)}<h2>Вийти?</h2><p>Прогрес цього ${P.mode === 'test' ? 'тесту' : 'уроку'} не збережеться.</p><button class="btn wide" id="stay">Залишитись</button><button class="btn wide ghost" id="lv">Вийти</button></div>`);
      $('#stay', m).addEventListener('click', m.close); $('#lv', m).addEventListener('click', () => { MZ.track('lesson_quit', { mode: P.mode, l: P.l ? P.l.id : P.ch ? P.ch.id : 'review', at: P.answered, info: P.phase === 'info' ? P.ii : -1 }); m.close(); P = null; MZ.go('home'); });
    });
    document.onkeydown = (e) => { if (!P || V.name !== 'lesson') return; if (e.key === 'Enter' && !$('#main').disabled && !$('.modal')) { e.preventDefault(); $('#main').click(); } if (/^[1-6]$/.test(e.key) && P.cur && P.cur.keys) P.cur.keys(+e.key - 1); };
  }
  function bar() {
    const infoN = P.info.length, exDone = P.answered;
    const tot = infoN + P.total + (P.mode === 'lesson' ? 1 : 0);
    const done = (P.phase === 'info' ? P.ii : infoN) + Math.min(exDone, P.total);
    $('.pbar i').style.width = Math.min(100, done / tot * 100) + '%';
    const e = MZ.energy(); $('#pe').textContent = (P.mode === 'lesson' ? (e === Infinity ? '∞' : e) : '—');
  }
  function setMain(txt, on, fn) { const b = $('#main'); b.textContent = txt; b.disabled = !on; b.onclick = fn; }
  function step() {
    bar(); const pb = $('#pb'); const fb = $('#fb'); fb.className = 'fb'; fb.innerHTML = ''; $('#pf').classList.remove('ok', 'bad');
    $('#skip').style.visibility = 'hidden';
    if (P.phase === 'info') {
      const it = P.info[P.ii]; const l = P.l;
      if (it.k === 'rule') pb.innerHTML = `<div class="card info rule-card">${MZ.live('idle', 72)}<h2>Спершу безпека</h2>${MZ.ruleHTML()}<p>Жодних робіт під напругою. Практичні дії в курсі — лише на знеструмленому обладнанні та під наглядом фахівця.</p></div>`;
      if (it.k === 'hook') pb.innerHTML = `<div class="card info hook"><div class="bubble-row">${MZ.live('happy', 84)}<div class="bubble">${esc(l.hook)}</div></div><span class="kind">Урок ${l.id}</span><h1>${esc(l.title)}</h1><p class="lead">${esc(l.sub)}</p></div>`;
      if (it.k === 'theory') { pb.innerHTML = `<div class="card info theory"><h2>${esc(it.t.h)}</h2><p>${it.t.p}</p>${it.t.w ? '<div class="mini-w"></div>' : ''}</div>`; if (it.t.w) MZ.W.mount(it.t.w, $('.mini-w', pb), it.t.wp); }
      if (it.k === 'explore') { pb.innerHTML = `<div class="card info explore"><span class="kind">Досліди</span><h2>${esc(l.explore.task)}</h2><div class="ex-w"></div></div>`; MZ.W.mount(l.explore.w, $('.ex-w', pb), l.explore.wp); }
      setMain(it.k === 'explore' ? 'До вправ' : 'Далі', true, () => { MZ.sfx('tick'); P.ii++; if (P.ii >= P.info.length) P.phase = 'ex'; step(); });
      return;
    }
    if (P.phase === 'ex') {
      if (P.qi >= P.Q.length) return P.mode === 'lesson' ? summary() : finish();
      const q = P.Q[P.qi]; const e = q.e;
      pb.innerHTML = `<div class="card ex">${q.retry ? '<span class="kind retry">Ще раз — помилка з цього уроку</span>' : `<span class="kind">${KIND[e.t]}</span>`}<h2 class="q">${esc(e.q)}</h2><div class="ex-body"></div></div>`;
      $('#skip').style.visibility = 'visible';
      $('#skip').onclick = () => resolve(false, true);
      setMain('Перевірити', false, () => { const r = P.cur.check(); resolve(r.ok, false, r); });
      P.cur = R[e.t](e, $('.ex-body', pb), { ready: on => { $('#main').disabled = !on; }, auto: ok => resolve(ok) });
      if (e.t === 'sim') $('#main').disabled = false;
      return;
    }
  }
  const KIND = { mc: 'Обери відповідь', tf: 'Правда чи ні?', order: 'Упорядкуй кроки', match: 'З’єднай пари', fill: 'Встав слово', slider: 'Оціни повзунком', hot: 'Торкнись на схемі', sim: 'Завдання в симуляції' };
  function resolve(ok, skipped = false, r = {}) {
    const q = P.Q[P.qi], e = q.e;
    if (P.locked) return; P.locked = true;
    const first = !q.retry && !q.tried;
    if (first) { if (ok) P.okFirst++; MZ.leitner(e.id, ok); MZ.track('answer', { q: e.id, src: e.src, t: e.t, ok: ok ? 1 : 0, mode: P.mode, skip: skipped ? 1 : 0 }); }
    if (!ok) { P.mistakes++; if (P.mode === 'lesson') MZ.spendEnergy(); MZ.sfx('bad'); MZ.vib(80, 'bad'); $('.card.ex') && $('.card.ex').classList.add('shake'); }
    else { MZ.sfx('good'); MZ.vib(20, 'good'); }
    const pf = $('#pf'), fb = $('#fb'); pf.classList.add(ok ? 'ok' : 'bad');
    const ans = !ok && P.cur && P.cur.answer ? P.cur.answer() : '';
    fb.innerHTML = `<div class="fb-in">${MZ.live(ok ? 'correct' : 'wrong', 44, { loop: false })}<b class="fb-h">${ok ? pick(['Правильно!', 'Саме так.', 'Точно.', 'Чудово!']) : skipped ? 'Пропущено' : 'Не зовсім.'}</b>${!ok && r.msg ? `<p>${esc(r.msg)}</p>` : ''}${ans ? `<p>Правильно: <b>${esc(ans)}</b></p>` : ''}${e.ex ? `<p class="fb-ex">${esc(e.ex)}</p>` : ''}</div>`;
    fb.classList.add('in'); $('#skip').style.visibility = 'hidden';
    // сим: можна спробувати ще раз, не втрачаючи стану
    if (!ok && e.t === 'sim' && !skipped) {
      $('#skip').style.visibility = 'visible'; $('#skip').textContent = 'Пропустити'; $('#skip').onclick = () => { q.tried = true; P.locked = false; advance(false, q); };
      setMain('Спробувати ще', true, () => { q.tried = true; P.locked = false; pf.classList.remove('bad'); fb.className = 'fb'; fb.innerHTML = ''; setMain('Перевірити', true, () => { const r2 = P.cur.check(); resolve(r2.ok, false, r2); }); $('#skip').onclick = () => resolve(false, true); });
      bar(); afterEnergy(); return;
    }
    setMain('Далі', true, () => { P.locked = false; $('#skip').textContent = 'Пропустити'; advance(ok, q); });
    bar(); afterEnergy();
  }
  function afterEnergy() { if (P.mode === 'lesson' && MZ.energy() <= 0) setTimeout(() => noEnergy(true), 500); }
  function advance(ok, q) {
    P.answered++;
    if (!ok && P.mode === 'lesson' && !q.retry) { P.Q.push({ e: q.e, retry: true }); P.total++; }
    P.qi++; step();
  }
  const pick = a => a[Math.floor(Math.random() * a.length)];

  function summary() {
    const l = P.l; bar(); $('.pbar i').style.width = '100%'; $('#skip').style.visibility = 'hidden';
    $('#pb').innerHTML = `<div class="card info sum"><span class="kind">Підсумок</span><h2>${esc(l.title)}: головне</h2><ul class="sum-l">${l.sum.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`;
    setMain('Завершити урок', true, finish);
  }
  function finish() {
    const s = S(); const secs = Math.round((Date.now() - P.t0) / 1000);
    const base = P.mode === 'lesson' ? P.l.ex.length : P.total;
    const acc = Math.round(P.okFirst / base * 100);
    let xp = 0, title = '', sub = '', stars = 0, pass = true, newBest = false;
    if (P.mode === 'lesson') {
      stars = P.mistakes === 0 ? 3 : P.mistakes <= 2 ? 2 : 1; xp = 10 + (P.mistakes === 0 ? 5 : 0);
      const rec = s.lessons[P.l.id] || {}; s.lessons[P.l.id] = { done: true, stars: Math.max(stars, rec.stars || 0), at: MZ.today() };
      title = 'Урок пройдено!'; sub = P.l.title;
    } else if (P.mode === 'test') {
      pass = acc >= 80; xp = pass ? 20 + (acc === 100 ? 5 : 0) : 5;
      const rec = s.tests[P.ch.id] || { best: 0 }; newBest = acc > rec.best; s.tests[P.ch.id] = { best: Math.max(acc, rec.best), pass: rec.pass || pass };
      title = pass ? 'Контрольну складено!' : 'Майже. Потрібно 80 %'; sub = P.ch.title;
    } else { xp = 8; s.reviews++; MZ.addEnergy(1); title = 'Повторення завершено'; sub = '+1 енергії'; }
    const r = MZ.addXP(xp); const ach = MZ.checkAch(); MZ.save();
    if (P.mode === 'lesson') MZ.track('lesson_done', { l: P.l.id, stars, acc, secs, mistakes: P.mistakes, xp });
    else if (P.mode === 'test') MZ.track('test_done', { ch: P.ch.id, score: acc, pass: pass ? 1 : 0, secs });
    else MZ.track('review_done', { n: P.total, acc, secs });
    const mode = P.mode; P = null; document.onkeydown = null;
    V = { name: 'result' }; render();
    view().innerHTML = `<div class="result ${pass ? '' : 'fail'}"><div class="res-m">${MZ.live(pass ? 'cheer' : 'sad', 160)}</div><h1>${esc(title)}</h1><p class="lead">${esc(sub)}</p>
      ${mode === 'lesson' ? `<div class="stars" aria-label="${stars} з 3 зірок">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="--d:${i * 0.18}s">${ic('star')}</span>`).join('')}</div>` : ''}
      <div class="res-stats"><div><span>Досвід</span><b class="cnt" data-to="${xp}">0</b><small>XP</small></div><div><span>${mode === 'test' ? 'Результат' : 'Точність'}</span><b class="cnt" data-to="${acc}">0</b><small>%</small></div><div><span>Час</span><b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</b><small>хв</small></div></div>
      ${r.streakUp ? `<div class="streak-card">${MZ.live('streak', 64) || ic('flame', 'fl big')}<b>Серія: ${r.streak} ${r.streak === 1 ? 'день' : r.streak < 5 ? 'дні' : 'днів'}</b><span>Повертайся завтра, щоб не перервати.</span></div>` : ''}
      ${ach.length ? `<div class="ach-new">${ach.map(a => `<div class="ach on"><i>${a[3]}</i><b>${esc(a[1])}</b></div>`).join('')}</div>` : ''}
      ${mode === 'test' && !pass ? '<p>Повтори уроки глави або пройди Повторення — і спробуй ще раз.</p>' : ''}
      <button class="btn wide" id="nx">Продовжити</button></div>`;
    if (pass) { MZ.sfx('done'); MZ.vib([30, 40, 30], 'done'); if (!MZ.TGS) MZ.celebrate(view()); } else { MZ.sfx('bad'); MZ.vib(60, 'warn'); }
    $$('.cnt').forEach(el => { const to = +el.dataset.to; const t0 = performance.now(); const f = t => { const k = Math.min(1, (t - t0) / 900); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && el.isConnected) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    $('#nx').addEventListener('click', () => { MZ.go(mode === 'review' ? 'review' : 'home', { scrollCur: true }); if (r.levelUp) levelUp(); });
  }
  function levelUp() {
    const lv = MZ.level(); MZ.sfx('level'); MZ.track('level_up', { level: lv.i }); MZ.vib(40, 'done');
    const m = MZ.modal(`<div class="center lvl">${MZ.live('levelup', 150) || MZ.mascot('happy', 110)}<span class="kind">Новий рівень</span><h2>${esc(lv.name)}</h2><p>${lv.next ? 'Наступний — ' + esc(lv.next) + '.' : 'Найвищий рівень курсу!'}</p><button class="btn wide" id="ok">Далі</button></div>`);
    if (!MZ.TGS) MZ.celebrate(m.querySelector('.m-card')); $('#ok', m).addEventListener('click', m.close);
  }

  /* ===== Рендерери вправ ===== */
  const R = {
    mc(e, box, api) {
      const opts = shuffle(e.o.map((t, i) => ({ t, i }))); let sel = null;
      box.innerHTML = `<div class="opts">${opts.map((o, k) => `<button class="opt" data-i="${o.i}"><kbd>${k + 1}</kbd><span>${esc(o.t)}</span></button>`).join('')}</div>`;
      const bs = $$('.opt', box); const choose = b => { bs.forEach(x => x.classList.toggle('on', x === b)); sel = +b.dataset.i; api.ready(true); MZ.sfx('tick'); };
      bs.forEach(b => b.addEventListener('click', () => choose(b)));
      return { check: () => { bs.forEach(b => b.disabled = true); return { ok: sel === e.a }; }, answer: () => e.o[e.a], keys: k => bs[k] && choose(bs[k]) };
    },
    tf(e, box, api) {
      let sel = null; box.innerHTML = `<div class="opts tf"><button class="opt" data-v="1"><kbd>1</kbd><span>Правда</span></button><button class="opt" data-v="0"><kbd>2</kbd><span>Неправда</span></button></div>`;
      const bs = $$('.opt', box); const choose = b => { bs.forEach(x => x.classList.toggle('on', x === b)); sel = b.dataset.v === '1'; api.ready(true); MZ.sfx('tick'); };
      bs.forEach(b => b.addEventListener('click', () => choose(b)));
      return { check: () => ({ ok: sel === e.a }), answer: () => e.a ? 'Правда' : 'Неправда', keys: k => bs[k] && choose(bs[k]) };
    },
    order(e, box, api) {
      const items = shuffle(e.o.map((t, i) => ({ t, i }))); const seq = [];
      box.innerHTML = `<ol class="ord-ans" aria-label="Твій порядок"></ol><div class="ord-bank"></div>`;
      const ans = $('.ord-ans', box), bank = $('.ord-bank', box);
      function draw() {
        ans.innerHTML = seq.length ? seq.map((o, k) => `<li><button class="tile on" data-k="${k}">${esc(o.t)}</button></li>`).join('') : '<li class="ph-t">Торкайся кроків нижче по черзі</li>';
        bank.innerHTML = items.map(o => `<button class="tile ${seq.includes(o) ? 'used' : ''}" data-i="${o.i}" ${seq.includes(o) ? 'disabled' : ''}>${esc(o.t)}</button>`).join('');
        $$('.tile[data-k]', ans).forEach(b => b.addEventListener('click', () => { seq.splice(+b.dataset.k, 1); draw(); }));
        $$('.tile[data-i]', bank).forEach(b => b.addEventListener('click', () => { seq.push(items.find(o => o.i === +b.dataset.i)); MZ.sfx('tick'); draw(); }));
        api.ready(seq.length === items.length);
      }
      draw();
      return { check: () => ({ ok: seq.every((o, k) => o.i === k) }), answer: () => e.o.map((t, k) => (k + 1) + '. ' + t).join('  ') };
    },
    match(e, box, api) {
      const L = shuffle(e.p.map((p, i) => ({ t: p[0], i }))), Rr = shuffle(e.p.map((p, i) => ({ t: p[1], i })));
      let selL = null, errs = 0, done = 0;
      box.innerHTML = `<div class="match"><div class="mcol">${L.map(o => `<button class="tile" data-l="${o.i}">${esc(o.t)}</button>`).join('')}</div><div class="mcol">${Rr.map(o => `<button class="tile" data-r="${o.i}">${esc(o.t)}</button>`).join('')}</div></div>`;
      $$('[data-l]', box).forEach(b => b.addEventListener('click', () => { if (b.classList.contains('ok')) return; $$('[data-l]', box).forEach(x => x.classList.toggle('on', x === b)); selL = +b.dataset.l; MZ.sfx('tick'); }));
      $$('[data-r]', box).forEach(b => b.addEventListener('click', () => {
        if (selL === null || b.classList.contains('ok')) return;
        const lb = $(`[data-l="${selL}"]`, box); const ri = +b.dataset.r;
        const ok = ri === selL || e.p[ri][1].trim() === e.p[selL][1].trim();
        if (ok) { lb.classList.add('ok'); b.classList.add('ok'); lb.classList.remove('on'); lb.disabled = b.disabled = true; done++; MZ.sfx('pop'); }
        else { errs++; [lb, b].forEach(x => { x.classList.remove('shake', 'on'); void x.offsetWidth; x.classList.add('shake', 'no'); setTimeout(() => x.classList.remove('no'), 500); }); MZ.sfx('bad'); MZ.vib(40); }
        selL = null;
        if (done === e.p.length) setTimeout(() => api.auto(errs === 0), 250);
      }));
      return { check: () => ({ ok: errs === 0 && done === e.p.length }), answer: () => e.p.map(p => p[0] + ' — ' + p[1].trim()).join('; ') };
    },
    fill(e, box, api) {
      let sel = null; const parts = e.q.split('___');
      box.innerHTML = `<p class="fill-s">${esc(parts[0])}<span class="blank">…</span>${esc(parts[1] || '')}</p><div class="chips">${shuffle(e.o).map(o => `<button class="tile" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
      $('.card.ex .q').style.display = 'none';
      $$('.tile', box).forEach(b => b.addEventListener('click', () => { sel = b.dataset.v; $('.blank', box).textContent = sel; $('.blank', box).classList.add('filled'); $$('.tile', box).forEach(x => x.classList.toggle('on', x === b)); api.ready(true); MZ.sfx('tick'); }));
      return { check: () => ({ ok: sel === e.a }), answer: () => e.a };
    },
    slider(e, box, api) {
      const s = U.slider({ label: 'Твоя оцінка', min: e.min, max: e.max, step: e.step, value: e.min + (e.max - e.min) * 0.5, unit: e.unit, on: () => api.ready(true) });
      box.append(s.el); box.append(U.h(`<p class="muted small">Допуск: ±${U.f(e.tol, 2)} ${e.unit}</p>`)); api.ready(true);
      return { check: () => { s.inp.disabled = true; return { ok: Math.abs(s.get() - e.a) <= e.tol + 1e-9 }; }, answer: () => U.f(e.a, 2) + ' ' + e.unit };
    },
    hot(e, box, api) {
      let sel = null; box.innerHTML = MZ.scenes[e.scene]();
      $$('[data-hot]', box).forEach(g => { g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); const f = () => { $$('[data-hot]', box).forEach(x => x.classList.remove('sel')); g.classList.add('sel'); sel = g.dataset.hot; api.ready(true); MZ.sfx('tick'); }; g.addEventListener('click', f); g.addEventListener('keydown', ev => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); f(); } }); });
      return { check: () => { const g = $(`[data-hot="${e.a}"]`, box); if (g) g.classList.add('found'); return { ok: sel === e.a }; }, answer: () => 'підсвічено на схемі' };
    },
    sim(e, box) {
      const inst = MZ.W.mount(e.w, box, e.wp, () => { });
      return { check: () => inst.check(e.goal) };
    }
  };
  MZ.R = R;
  MZ._dbg = () => P;

  /* ===== Повторення ===== */
  function review() {
    const s = S(), c = MZ.course(); const t = MZ.today();
    const boxes = [1, 2, 3, 4, 5].map(b => Object.entries(s.boxes).filter(([id, x]) => c.exIndex[id] && x.b === b).length);
    const due = Object.entries(s.boxes).filter(([id, x]) => c.exIndex[id] && x.due <= t).length;
    const weak = MZ.weakSpots(); const pool = MZ.reviewPool(10);
    view().innerHTML = `${topbar()}<div class="page"><h1 class="pg-h">Повторення</h1><p class="lead">Інтервальне повторення: правильна відповідь переносить питання в наступну коробку, помилка — назад у першу.</p>
      <div class="leit">${boxes.map((n, i) => `<div class="lb"><b>${n}</b><span>Коробка ${i + 1}</span><small>${['щодня', 'через 1 день', 'через 3 дні', 'через 7 днів', 'через 14 днів'][i]}</small></div>`).join('')}</div>
      <div class="card"><h2>Сьогодні до повторення: ${due}</h2><p class="muted">Сесія — до 10 питань, енергію не витрачає і повертає +1.</p><button class="btn wide" id="rv" ${pool.length ? '' : 'disabled'}>${pool.length ? 'Почати повторення' : 'Пройди кілька уроків — і тут з’являться питання'}</button></div>
      <h2 class="sec-h">Слабкі місця</h2>${weak.length ? `<ul class="weak">${weak.map(w => `<li><span>${esc(w.e.q)}</span><em>помилок: ${w.b.wrong}</em></li>`).join('')}</ul>` : '<p class="muted">Поки чисто. Так тримати.</p>'}</div>`;
    bindTop(); const b = $('#rv'); if (b) b.addEventListener('click', startReview);
  }

  /* ===== Лабораторія ===== */
  function lab() {
    const ORD = ['water', 'ohm', 'bill', 'meter', 'wire', 'switches', 'breaker', 'rcd', 'heat', 'vdrop', 'colors', 'faults', 'autonomy', 'ats', 'sine', 'earthing', 'house', 'symbols'];
    const list = Object.values(MZ.W.reg).filter(w => w.lab).sort((a, b) => ORD.indexOf(a.id) - ORD.indexOf(b.id));
    view().innerHTML = `${topbar()}<div class="page"><h1 class="pg-h">Лабораторія</h1><p class="lead">Усі симуляції курсу для вільних експериментів. Тут нічого не можна зламати.</p>
      <div class="lab-grid">${list.map(w => `<button class="lab-card ${S().labSeen[w.id] ? 'seen' : ''}" data-w="${w.id}"><b>${esc(w.title)}</b><span>${esc(w.desc)}</span></button>`).join('')}</div></div>`;
    bindTop(); $$('.lab-card').forEach(b => b.addEventListener('click', () => MZ.go('sim', { w: b.dataset.w })));
  }
  function simView() {
    const w = MZ.W.reg[V.w]; if (!w) return MZ.go('lab');
    S().labSeen[w.id] = 1; MZ.save(); MZ.track('sim_open', { w: w.id }); const nw = MZ.checkAch(); nw.forEach(a => MZ.toast('Досягнення: ' + a[1]));
    view().innerHTML = `<div class="page"><button class="back" id="bk">${ic('back')}<span>Лабораторія</span></button><h1 class="pg-h">${esc(w.title)}</h1><p class="lead">${esc(w.desc)}</p><div class="card sim-host"></div></div>`;
    $('#bk').addEventListener('click', () => MZ.go('lab')); MZ.W.mount(w.id, $('.sim-host'), {});
  }

  /* ===== Профіль ===== */
  function profile() {
    const s = S(), lv = MZ.level(), pl = MZ.planInfo(), pr = MZ.progress();
    const lessonsDone = Object.values(s.lessons).filter(l => l.done).length;
    // календар активності: 12 тижнів
    const cells = []; const end = MZ.today(); const start = MZ.addDays(end, -83);
    for (let i = 0; i < 84; i++) { const d = MZ.addDays(start, i); const x = s.days[d] || 0; cells.push(`<i class="cal-c l${x === 0 ? 0 : x < 15 ? 1 : x < 30 ? 2 : 3}" title="${d}: ${x} XP"></i>`); }
    const complete = pr.done === pr.total;
    view().innerHTML = `${topbar()}<div class="page">
      <section class="prof-h">${MZ.live(s.pro ? 'happy' : 'idle', 84)}<div><label class="fld inline"><span class="sr">Ім’я</span><input id="nm" maxlength="40" value="${esc(s.name)}" placeholder="Твоє ім’я"></label><p class="lvl"><b>${esc(lv.name)}</b>${lv.next ? ` · до рівня «${esc(lv.next)}» ${lv.to - s.xp} XP` : ''}</p><div class="goal-bar"><i style="width:${lv.pct * 100}%"></i></div></div></section>
      <div class="tiles"><div><b>${s.xp}</b><span>XP</span></div><div><b>${MZ.streakAlive()}</b><span>серія, днів</span></div><div><b>${s.best}</b><span>найкраща серія</span></div><div><b>${lessonsDone}/31</b><span>уроків</span></div></div>
      <div class="card"><h2>План навчання</h2><div class="seg" id="pl">${[2, 3, 4].map(w => `<button class="seg-b ${s.plan === w ? 'on' : ''}" data-w="${w}">${w} тижні</button>`).join('')}</div><p>Темп: <b>${pl.perDay}</b> уроки/контрольні на день. Прогноз завершення: <b>${fmtDate(pl.finish)}</b>${pl.onTrack ? ' — встигаєш за планом.' : ' — трохи відстаєш від плану (' + fmtDate(pl.planned) + ').'}</p>
        <h3>Активність за 12 тижнів</h3><div class="cal" aria-label="Календар активності">${cells.join('')}</div></div>
      ${MZ.tg ? '<div class="card" id="tgc"><h2>Рейтинг</h2><div id="lb" class="lb"><p class="muted">Завантаження…</p></div><div class="row gap wrap"><button class="btn sm" id="inv">Запросити друга</button>' + (MZ.tgHome ? '<button class="btn sm ghost" id="hs">Додати на головний екран</button>' : '') + '</div></div>' : ''}
      <div class="card"><h2>Досягнення</h2><div class="achs">${MZ.ACH.map(a => `<div class="ach ${s.ach[a[0]] ? 'on' : ''}" title="${esc(a[2])}"><i>${a[3]}</i><b>${esc(a[1])}</b><small>${esc(a[2])}</small></div>`).join('')}</div></div>
      <div class="card cert-card"><h2>Сертифікат</h2>${!s.pro ? '<p>Сертифікат про проходження курсу доступний у Pro.</p><button class="btn" id="gpro">Відкрити Pro (демо)</button>' : complete ? '<p>Курс пройдено. Сертифікат готовий.</p><button class="btn" id="gcert">Відкрити сертифікат</button>' : `<p>Склади всі 8 контрольних (зараз: ${Object.values(s.tests).filter(t => t.pass).length}/8).</p><button class="btn ghost" id="gcert">Переглянути зразок</button>`}</div>
      <div class="card"><h2>Налаштування</h2>
        <div class="seg-row"><span class="seg-lbl">Тема</span><div class="seg" id="th">${[['auto', 'Авто'], ['light', 'Світла'], ['dark', 'Темна']].map(t => `<button class="seg-b ${s.theme === t[0] ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div></div>
        <div class="seg-row"><span class="seg-lbl">Ціль дня</span><div class="seg" id="gl">${[20, 30, 50].map(g => `<button class="seg-b ${s.goal === g ? 'on' : ''}" data-g="${g}">${g} XP</button>`).join('')}</div></div>
        ${toggle('sound', 'Звуки', s.sound)}${toggle('vib', MZ.tg ? 'Вібровідгук' : 'Вібрація', s.vib)}${MZ.tgFullscreen ? toggle('fullscreen', 'Повноекранний режим', s.fullscreen !== false) : ''}${MZ.tg ? toggle('lb', 'Показувати мене в рейтингу', s.lb !== false) : ''}${toggle('limitEnergy', 'Обмеження енергії', s.limitEnergy)}${toggle('unlockAll', 'Відкрити все (для огляду)', s.unlockAll)}
        ${s.pro ? '<button class="btn ghost" id="cpro">Скасувати Pro (демо)</button>' : ''}</div>
      <div class="card"><h2>Прогрес: збереження і перенесення</h2><p class="muted">${MZ.syncState === 'db' ? 'Синхронізується з вашим профілем Claude і зберігається на цьому пристрої.' : 'Зберігається на цьому пристрої. Щоб перенести на інший — експортуй.'}</p>
        <div class="row gap wrap"><button class="btn sm" id="cp">Копіювати JSON</button><button class="btn sm" id="dl">Завантажити файл</button><button class="btn sm ghost" id="im">Імпортувати</button></div></div>
      <div class="card"><div class="disc">${MZ.DISCLAIMER}</div><div class="row gap wrap"><button class="btn sm ghost" data-g2="safety">Розділ «Безпека»</button><button class="btn sm ghost" data-g2="about">Про курс і джерела</button></div></div>
      <footer class="credit">${MZ.bonaCredit()}</footer></div>`;
    bindTop();
    $('#nm').addEventListener('change', e => { s.name = e.target.value.trim().slice(0, 40); MZ.save(); });
    $$('#pl .seg-b').forEach(b => b.addEventListener('click', () => { s.plan = +b.dataset.w; MZ.save(); profile(); }));
    $$('#th .seg-b').forEach(b => b.addEventListener('click', () => { s.theme = b.dataset.t; MZ.save(); MZ.applyTheme(); profile(); }));
    $$('#gl .seg-b').forEach(b => b.addEventListener('click', () => { s.goal = +b.dataset.g; MZ.save(); profile(); }));
    $$('.tgl input').forEach(i => i.addEventListener('change', () => { s[i.dataset.k] = i.checked; MZ.save(); MZ.track('setting', { k: i.dataset.k, v: i.checked ? 1 : 0 }); if (i.dataset.k === 'fullscreen' && MZ.tgFullscreen) MZ.tgFullscreen(i.checked); if (i.dataset.k === 'sound' && i.checked) { MZ.ac(); MZ.sfx('pop'); } }));
    $$('[data-g2]').forEach(b => b.addEventListener('click', () => MZ.go(b.dataset.g2)));
    const gp = $('#gpro'); if (gp) gp.addEventListener('click', () => MZ.go('pro'));
    const gc = $('#gcert'); if (gc) gc.addEventListener('click', () => MZ.go('cert'));
    const cpb = $('#cpro'); if (cpb) cpb.addEventListener('click', () => { s.pro = false; s.proPlan = ''; MZ.save(); MZ.track('pro_cancel'); MZ.toast('Pro скасовано (демо)'); profile(); });
    $('#cp').addEventListener('click', async () => { const t = MZ.exportJSON(); try { await navigator.clipboard.writeText(t); MZ.toast('Скопійовано'); } catch (e) { const m = MZ.modal(`<h2>Скопіюй вручну</h2><textarea class="ta" readonly>${esc(t)}</textarea>`); const ta = $('.ta', m); ta.focus(); ta.select(); } });
    $('#dl').addEventListener('click', async () => {
      const name = 'maister-progress-' + MZ.today() + '.json', data = MZ.exportJSON(); MZ.track('export', { via: 'file' });
      try { if (window.claude && typeof claude.use === 'function') { const dls = await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 1500))]); if (dls) { await dls.save({ filename: name, data }); MZ.toast('Файл збережено'); return; } } } catch (e) { MZ.toast('Збереження скасовано. Скористайся «Копіювати JSON».'); return; }
      const b = new Blob([data], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); MZ.toast('Файл збережено');
    });
    $('#im').addEventListener('click', importDlg);
    if (MZ.tg) { const inv = $('#inv'); if (inv) inv.addEventListener('click', () => MZ.tgInvite && MZ.tgInvite()); const hs = $('#hs'); if (hs) hs.addEventListener('click', () => MZ.tgHome && MZ.tgHome()); if (MZ.tgLeaderboard) MZ.tgLeaderboard($('#lb')); }
  }
  const toggle = (k, t, v) => `<label class="tgl"><span>${t}</span><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
  function importDlg() {
    const m = MZ.modal(`<h2>Імпорт прогресу</h2><p class="muted">Встав JSON або обери файл. Поточний прогрес на цьому пристрої буде замінено.</p><textarea class="ta" id="ta" placeholder="{ &quot;app&quot;: &quot;maister-z-nulia&quot;, … }"></textarea><label class="btn sm ghost file"><input type="file" accept="application/json,.json" id="fi">Обрати файл</label><p class="err" id="er"></p><button class="btn wide" id="do">Імпортувати</button>`);
    $('#fi', m).addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('#ta', m).value = r.result; }; r.readAsText(f); });
    $('#do', m).addEventListener('click', () => { const err = MZ.importJSON($('#ta', m).value); if (err) { $('#er', m).textContent = err; return; } m.close(); MZ.track('import'); MZ.toast('Прогрес відновлено'); MZ.go('profile'); });
  }

  /* ===== Безпека ===== */
  function safety() {
    S().safetyRead = true; MZ.save(); const nw = MZ.checkAch(); nw.forEach(a => MZ.toast('Досягнення: ' + a[1]));
    MZ.track('safety_view');
    view().innerHTML = `${topbar()}<div class="page"><h1 class="pg-h">Безпека</h1><div class="disc">${MZ.DISCLAIMER}</div>${MZ.ruleHTML()}
      <div class="card"><h2>5 правил безпеки (EN 50110-1)</h2><ol class="num-l"><li>Повністю вимкнути.</li><li>Заблокувати від повторного ввімкнення: замок, табличка «Не вмикати! Працюють люди».</li><li>Перевірити відсутність напруги двополюсним покажчиком (перевірка покажчика до і після).</li><li>Заземлити й закоротити — там, де цього вимагають правила.</li><li>Огородити сусідні частини під напругою.</li></ol></div>
      <div class="card"><h2>Червоні прапорці — зупинись і клич фахівця</h2><ul class="flags"><li>Запах гару, потемніння, оплавлення</li><li>Іскріння, тріск у розетці чи щитку</li><li>Гаряча розетка, вилка, автомат</li><li>ПЗВ або автомат вибиває знову й знову</li><li>Вода чи волога в щитку</li><li>Старі алюмінієві скрутки</li><li>Будь-що опломбоване: ввід, лічильник — зона ОСР</li></ul></div>
      <div class="card"><h2>Засоби захисту</h2><p>Захисні окуляри, діелектричні рукавички, взуття на ізолювальній підошві, інструмент з ізоляцією на 1000 В (IEC 60900).</p></div>
      <div class="card"><h2>Генератор</h2><p>Тільки надворі (чадний газ). До мережі будинку — тільки через перекидний рубильник або АВР після лічильника й ввідного автомата. «Вилка-вилка» — заборонено.</p></div></div>`;
    bindTop();
  }

  /* ===== Про курс ===== */
  function about() {
    const c = MZ.course();
    view().innerHTML = `${topbar()}<div class="page"><h1 class="pg-h">Про курс</h1><p class="lead">${esc(c.title)} — ${esc(c.tagline)}. 31 урок, 8 контрольних (поріг 80 %), 14 основних інтерактивних симуляцій і 4 допоміжні схеми. Розрахований на 2–4 тижні по 3–5 хвилин на урок.</p>
      <div class="disc">${MZ.DISCLAIMER}</div>
      <div class="card"><h2>Програма</h2>${c.chapters.map((ch, i) => `<details class="prog"><summary><b>${i + 1}. ${esc(ch.title)}</b><span>${ch.lessons.length} уроків + контрольна</span></summary><ol>${ch.lessons.map(l => `<li>${esc(l.id)} ${esc(l.title)} — <span class="muted">${esc(l.sub)}</span></li>`).join('')}</ol></details>`).join('')}</div>
      <div class="card"><h2>Джерела</h2><p class="muted small">Цифри й вимоги звірено з джерелами нижче (грудень 2026). Де значення — лише орієнтир, у курсі так і сказано: «типова практика; остаточно — за проєктом і нормами».</p><ol class="src">${c.sources.map(s => `<li>${esc(s[0])}<br><a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[1].replace(/^https:\/\//, '').slice(0, 60))}</a></li>`).join('')}</ol></div>
      <div class="card"><h2>Серія «Майстер з нуля»</h2><p>Електрика — зараз. Сантехніка і Плитка — скоро, на тому самому рушії: новий курс — це новий контент-пакет і нові симуляції.</p><p class="muted small">Версія ${MZ.version}. Застосунок працює офлайн; прогрес — у цьому браузері.</p></div>
      <footer class="credit">${MZ.bonaCredit()}</footer></div>`;
    bindTop();
  }

  /* ===== Pro (імітація) ===== */
  const PLANS = [['month', 'Місяць', '149 грн', 'на місяць', 'Спробувати весь курс'], ['life', 'Весь курс назавжди', '599 грн', 'одноразово', 'Найвигідніше'], ['org', 'Для організацій', 'за домовленістю', 'від 10 слухачів', 'Центри зайнятості, ПТУ, ветеранські програми, будівельні компанії']];
  function pro() {
    const s = S(); MZ.track('pro_view');
    view().innerHTML = `${topbar()}<div class="page"><h1 class="pg-h">Майстер Pro</h1><div class="demo-tag">Демо — кошти не списуються. Ціни умовні.</div>
      ${s.pro ? `<div class="card ok-card"><h2>Pro активовано</h2><p>План: ${esc((PLANS.find(p => p[0] === s.proPlan) || PLANS[0])[1])}. Скасувати можна в Профілі → Налаштування.</p></div>` : ''}
      <ul class="benefits"><li>${ic('energy', 'en')}<span><b>Необмежена енергія</b> — вчись без пауз</span></li><li>${ic('star')}<span><b>Сертифікат</b> про проходження курсу</span></li><li>${ic('gem', 'xp')}<span><b>Майбутні курси</b> серії: Сантехніка, Плитка</span></li></ul>
      <div class="plans">${PLANS.map(p => `<button class="plan ${p[0] === 'life' ? 'best' : ''}" data-p="${p[0]}">${p[0] === 'life' ? '<em>Найвигідніше</em>' : ''}<b>${p[1]}</b><span class="pr">${p[2]}</span><small>${p[3]}</small><span class="pd">${esc(p[4])}</span></button>`).join('')}</div></div>`;
    bindTop();
    $$('.plan').forEach(b => b.addEventListener('click', () => b.dataset.p === 'org' ? orgForm() : checkout(b.dataset.p)));
  }
  function checkout(pid) {
    const p = PLANS.find(x => x[0] === pid); MZ.track('pro_checkout', { plan: pid });
    const m = MZ.modal(`<div class="co"><h2>Оформлення</h2><div class="co-sum"><span>${esc(p[1])}</span><b>${esc(p[2])}</b></div><div class="demo-tag">Демо — кошти не списуються. Дані картки не запитуються.</div><button class="btn wide" id="pay">Оплатити (демо)</button></div>`);
    $('#pay', m).addEventListener('click', () => {
      const c = $('.co', m); c.innerHTML = `<div class="proc"><div class="spin" aria-hidden="true"></div><p id="ps">Обробка…</p></div>`;
      setTimeout(() => { const ps = $('#ps', m); if (ps) ps.textContent = 'Підтвердження…'; }, 900);
      setTimeout(() => { const s = S(); s.pro = true; s.proPlan = pid; MZ.save(); MZ.track('pro_activated', { plan: pid }); MZ.sfx('level'); MZ.vib(40, 'done'); c.innerHTML = `<div class="center">${MZ.live('cheer', 120)}<h2>Pro активовано</h2><p>Енергія — без обмежень. Сертифікат відкрито.</p><button class="btn wide" id="ok">Чудово</button></div>`; if (!MZ.TGS) MZ.celebrate(m.querySelector('.m-card')); $('#ok', m).addEventListener('click', () => { m.close(); MZ.go('pro'); }); }, 1900);
    });
  }
  function orgForm() {
    const m = MZ.modal(`<form class="org" novalidate><h2>Заявка для організації</h2><div class="demo-tag">Макет: заявка нікуди не надсилається.</div>
      <label class="fld"><span>Організація</span><input name="o" required maxlength="80"></label>
      <label class="fld"><span>Тип</span><select name="t"><option>Центр зайнятості</option><option>Профтехучилище</option><option>Ветеранська програма</option><option>Будівельна компанія</option><option>Інше</option></select></label>
      <label class="fld"><span>Контактна особа</span><input name="n" required maxlength="60" autocomplete="name"></label>
      <label class="fld"><span>Телефон або e-mail</span><input name="c" required maxlength="80"></label>
      <label class="fld"><span>Скільки слухачів</span><input name="q" type="number" min="1" max="100000" value="20" inputmode="numeric"></label>
      <p class="err" id="er"></p><button class="btn wide" type="submit">Надіслати заявку (демо)</button></form>`);
    $('form', m).addEventListener('submit', e => {
      e.preventDefault(); const f = e.target; if (!f.o.value.trim() || !f.n.value.trim() || !f.c.value.trim()) { $('#er', m).textContent = 'Заповни організацію, контактну особу і контакт.'; return; }
      MZ.track('org_lead', { type: f.t.value, qty: Math.min(100000, +f.q.value || 0) });
      $('.m-card', m).innerHTML = `<div class="center">${MZ.live('happy', 90)}<h2>Заявку отримано</h2><p>Це макет: дані нікуди не надіслано й не збережено. У робочій версії менеджер зв’язався б протягом дня.</p><button class="btn wide" id="ok">Закрити</button></div>`;
      $('#ok', m).addEventListener('click', m.close);
    });
  }

  /* ===== Сертифікат ===== */
  function cert() {
    const s = S(), c = MZ.course(), pr = MZ.progress(), done = pr.done === pr.total;
    if (!s.pro) return MZ.go('pro');
    const name = s.name || 'Слухач курсу';
    view().innerHTML = `<div class="page"><button class="back" id="bk">${ic('back')}<span>Профіль</span></button>
      <div class="cert ${done ? '' : 'sample'}"><svg viewBox="0 0 600 420" role="img" aria-label="Сертифікат"><rect x="8" y="8" width="584" height="404" rx="18" fill="#FBFBF8" stroke="#15191F" stroke-width="4"/><rect x="8" y="8" width="584" height="22" rx="0" fill="#FFC21A"/><g transform="translate(40 60)">${MZ.seriesMark(48)}</g>
        <text x="100" y="92" font-family="Unbounded, sans-serif" font-size="20" font-weight="700" fill="#15191F">Майстер з нуля</text><text x="300" y="160" text-anchor="middle" font-family="Manrope, sans-serif" font-size="16" fill="#46505C">Сертифікат про проходження курсу</text>
        <text x="300" y="208" text-anchor="middle" font-family="Unbounded, sans-serif" font-size="26" font-weight="700" fill="#15191F">${esc(c.title)}</text><text x="300" y="262" text-anchor="middle" font-family="Manrope, sans-serif" font-size="24" font-weight="800" fill="#15191F">${esc(name)}</text>
        <text x="300" y="296" text-anchor="middle" font-family="Manrope, sans-serif" font-size="14" fill="#46505C">31 урок · 8 контрольних · ${new Date().toLocaleDateString('uk-UA')}</text>
        <text x="300" y="352" text-anchor="middle" font-family="Manrope, sans-serif" font-size="12" fill="#46505C">Демо-сертифікат теоретичного курсу. Не є документом про освіту і не дає допуску до робіт.</text>${done ? '' : '<text x="300" y="230" text-anchor="middle" font-family="Unbounded, sans-serif" font-size="64" font-weight="700" fill="#D62828" opacity=".14" transform="rotate(-14 300 230)">ЗРАЗОК</text>'}</svg></div>
      <p class="muted center">${done ? 'Збережи скриншот або роздрукуй сторінку.' : 'Це зразок. Склади всі контрольні, щоб отримати сертифікат.'}</p></div>`;
    $('#bk').addEventListener('click', () => MZ.go('profile'));
  }

  /* ===== Старт ===== */
  window.addEventListener('DOMContentLoaded', async () => {
    MZ.applyTheme();
    if (MZ.tgBoot) { try { await MZ.tgBoot(); } catch (e) { } }
    render(); MZ.initSync(); MZ.track('app_open', { onb: S().onb ? 1 : 0 });
    setInterval(() => { if (V.name === 'home' && !$('.modal')) { const e = $('.pills .pill:nth-child(2) b'); if (e) { const v = MZ.energy(); e.textContent = v === Infinity ? '∞' : v; } } }, 30000);
  });
})();
