/* Реєстр віджетів-симуляцій. Єдиний API:
   MZ.W.register(id, {title, desc, lab:boolean, mount(el, wp, ctx) -> {check(goal)->{ok,msg}, state()}})
   ctx.changed() — повідомити рушій про зміну стану. */
(function () {
  const W = MZ.W = {
    reg: {},
    register(id, def) { def.id = id; this.reg[id] = def; },
    mount(id, el, wp, onChange) {
      const def = this.reg[id];
      if (!def) { el.textContent = 'Симуляцію не знайдено: ' + id; return { check: () => ({ ok: false, msg: '' }) }; }
      el.classList.add('wg', 'wg-' + id);
      const inst = def.mount(el, wp || {}, { changed: onChange || function () {} }) || {};
      inst.check = inst.check || (() => ({ ok: true, msg: '' }));
      return inst;
    }
  };
  const U = MZ.U = {};
  U.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.f = (n, d = 1) => Number(n).toLocaleString('uk-UA', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  U.alive = el => el.isConnected;
  /* Повзунок з великою зоною торкання */
  U.slider = (o) => {
    const id = 'r' + Math.random().toString(36).slice(2, 8);
    const box = U.h(`<div class="rng-row"><label for="${id}"><span>${o.label}</span><b class="rng-val"></b></label>
      <input id="${id}" class="rng" type="range" min="${o.min}" max="${o.max}" step="${o.step}" value="${o.value}" ${o.disabled ? 'disabled' : ''}></div>`);
    const inp = box.querySelector('input'), out = box.querySelector('.rng-val');
    const show = () => { out.textContent = (o.fmt ? o.fmt(+inp.value) : U.f(+inp.value)) + (o.unit ? ' ' + o.unit : ''); inp.style.setProperty('--p', ((inp.value - o.min) / (o.max - o.min) * 100) + '%'); };
    inp.addEventListener('input', () => { show(); o.on && o.on(+inp.value); });
    show();
    return { el: box, get: () => +inp.value, set: v => { inp.value = v; show(); }, inp };
  };
  /* Сегментований перемикач */
  U.seg = (o) => {
    const box = U.h(`<div class="seg-row"><span class="seg-lbl">${o.label || ''}</span><div class="seg" role="radiogroup"></div></div>`);
    const g = box.querySelector('.seg');
    let val = o.value;
    o.items.forEach(([v, t, dis]) => {
      const b = U.h(`<button type="button" role="radio" class="seg-b">${t}</button>`);
      if (dis) b.disabled = true;
      b.addEventListener('click', () => { val = v; paint(); o.on && o.on(v); });
      b.dataset.v = v; g.appendChild(b);
    });
    function paint() { g.querySelectorAll('.seg-b').forEach(b => { const on = String(b.dataset.v) === String(val); b.setAttribute('aria-checked', on); b.classList.toggle('on', on); }); }
    paint();
    return { el: box, get: () => val, set: v => { val = v; paint(); }, disable(v, d) { g.querySelectorAll('.seg-b').forEach(b => { if (String(b.dataset.v) === String(v)) b.disabled = d; }); } };
  };
  /* Провідник SVG: kind L|N|PE|PEN|L2|L3|X */
  U.wire = (d, kind, extra = '') => {
    const c = { L: 'var(--w-l)', L2: 'var(--w-l2)', L3: 'var(--w-l3)', N: 'var(--w-n)', PE: 'var(--w-pe1)', PEN: 'var(--w-pe1)', X: 'var(--ink)', H: 'var(--acc)' }[kind] || 'var(--ink)';
    let s = `<path d="${d}" class="wire" stroke="${c}" ${extra}/>`;
    if (kind === 'PE' || kind === 'PEN') s += `<path d="${d}" class="wire wire-dash" stroke="var(--w-pe2)" ${extra}/>`;
    if (kind === 'PEN') s += `<path d="${d}" class="wire wire-pen" stroke="var(--w-n)" ${extra}/>`;
    return s;
  };
  U.note = (txt) => `<p class="wg-note">${txt}</p>`;
  U.anim = (el, fn) => { let last = performance.now(); const loop = t => { if (!U.alive(el)) return; fn((t - last) / 1000, t); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); };

  /* ===== Сцени для вправ «торкнись місця на схемі» ===== */
  MZ.scenes = {
    house: () => `<svg viewBox="0 0 340 200" class="scene" role="img" aria-label="Шлях від мережі до будинку">
      <g data-hot="osr" class="hot-zone"><rect x="4" y="18" width="150" height="176" rx="10" class="zone-a"/>
        <text x="14" y="38" class="t-s">Зона ОСР</text>
        <line x1="30" y1="50" x2="30" y2="180" class="s-ink" stroke-width="5"/><path d="M14 58h32M18 70h24" class="s-ink" stroke-width="3"/>
        <text x="16" y="194" class="t-xs">опора</text>
        ${U.wire('M30 80 C70 80 70 110 100 110', 'X')}
        <rect x="98" y="88" width="46" height="56" rx="6" class="f-surf s-ink"/><text x="121" y="110" text-anchor="middle" class="t-xs">кВт·год</text><rect x="106" y="116" width="30" height="12" rx="2" class="f-mut"/><circle cx="121" cy="137" r="3.5" class="f-acc"/><text x="121" y="160" text-anchor="middle" class="t-xs">лічильник</text><text x="121" y="172" text-anchor="middle" class="t-xs">+ пломба</text></g>
      <g data-hot="user" class="hot-zone"><rect x="162" y="18" width="174" height="176" rx="10" class="zone-b"/>
        <text x="172" y="38" class="t-s">Твоя зона</text>
        ${U.wire('M144 116 H180', 'X')}
        <rect x="180" y="60" width="66" height="110" rx="6" class="f-surf s-ink"/><text x="213" y="182" text-anchor="middle" class="t-xs">щиток</text>
        ${[0, 1, 2, 3].map(i => `<rect x="${188 + i * 14}" y="76" width="10" height="30" rx="2" class="f-ink"/><rect x="${190 + i * 14}" y="80" width="6" height="10" rx="1" class="f-acc"/>`).join('')}
        ${U.wire('M246 90 H300', 'L')}${U.wire('M246 112 H300', 'L')}${U.wire('M246 134 H300', 'L')}
        <text x="304" y="94" class="t-xs">світло</text><text x="304" y="116" class="t-xs">розетки</text><text x="304" y="138" class="t-xs">бойлер</text></g></svg>`,
    panel: () => `<svg viewBox="0 0 340 210" class="scene" role="img" aria-label="Щиток">
      <rect x="6" y="6" width="328" height="198" rx="12" class="f-surf s-ink"/>
      <line x1="20" y1="60" x2="320" y2="60" class="s-mut" stroke-width="8"/><line x1="20" y1="140" x2="320" y2="140" class="s-mut" stroke-width="8"/>
      <g data-hot="main" class="hot-el"><rect x="24" y="30" width="44" height="60" rx="5" class="f-ink"/><rect x="36" y="38" width="20" height="16" rx="2" class="f-acc"/><text x="46" y="82" text-anchor="middle" class="t-xs t-inv">C40</text><text x="46" y="104" text-anchor="middle" class="t-xs">ввідний</text></g>
      <g data-hot="relay" class="hot-el"><rect x="74" y="30" width="34" height="60" rx="5" class="f-ink"/><rect x="80" y="40" width="22" height="12" rx="2" class="f-mut"/><text x="91" y="104" text-anchor="middle" class="t-xs">реле U</text></g>
      <g data-hot="rcd" class="hot-el"><rect x="114" y="30" width="44" height="60" rx="5" class="f-ink"/><rect x="126" y="38" width="20" height="16" rx="2" class="f-acc"/><circle cx="136" cy="72" r="6" class="f-surf"/><text x="136" y="76" text-anchor="middle" class="t-xs">Т</text><text x="136" y="104" text-anchor="middle" class="t-xs">ПЗВ 30 мА</text></g>
      ${[0, 1, 2, 3].map(i => `<g data-hot="g${i + 1}" class="hot-el"><rect x="${170 + i * 36}" y="30" width="30" height="60" rx="5" class="f-ink"/><rect x="${177 + i * 36}" y="38" width="16" height="16" rx="2" class="f-acc"/><text x="${185 + i * 36}" y="82" text-anchor="middle" class="t-xs t-inv">${['B10', 'C16', 'C16', 'C16'][i]}</text></g>`).join('')}
      <text x="230" y="104" text-anchor="middle" class="t-xs">автомати груп</text>
      <g data-hot="nbar" class="hot-el"><rect x="30" y="126" width="120" height="16" rx="3" fill="var(--w-n)"/><text x="90" y="164" text-anchor="middle" class="t-xs">шина N</text></g>
      <g data-hot="pebar" class="hot-el"><rect x="180" y="126" width="120" height="16" rx="3" fill="var(--w-pe1)"/><rect x="180" y="126" width="120" height="16" rx="3" fill="url(#peStripe)"/><text x="240" y="164" text-anchor="middle" class="t-xs">шина PE</text></g>
      <defs><pattern id="peStripe" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="12" fill="var(--w-pe2)"/></pattern></defs></svg>`,
    socket: () => `<svg viewBox="0 0 340 200" class="scene" role="img" aria-label="Розетка із заземлювальним контактом">
      <rect x="70" y="10" width="200" height="180" rx="28" class="f-surf s-ink"/><circle cx="170" cy="100" r="70" class="f-mut"/>
      <g data-hot="l" class="hot-el"><circle cx="135" cy="100" r="12" class="f-ink"/><text x="135" y="140" text-anchor="middle" class="t-xs">гніздо</text></g>
      <g data-hot="n" class="hot-el"><circle cx="205" cy="100" r="12" class="f-ink"/><text x="205" y="140" text-anchor="middle" class="t-xs">гніздо</text></g>
      <g data-hot="pe" class="hot-el"><rect x="160" y="28" width="20" height="18" rx="3" class="f-acc s-ink"/><rect x="160" y="154" width="20" height="18" rx="3" class="f-acc s-ink"/><text x="170" y="22" text-anchor="middle" class="t-xs">скоба</text></g>
      <g data-hot="screw" class="hot-el"><circle cx="170" cy="100" r="6" class="f-surf s-ink"/></g></svg>`,
    symbols: () => `<svg viewBox="0 0 340 170" class="scene" role="img" aria-label="Умовні позначення">
      <g data-hot="sw" class="hot-el"><line x1="20" y1="50" x2="50" y2="50" class="s-ink" stroke-width="3"/><line x1="50" y1="50" x2="78" y2="32" class="s-ink" stroke-width="3"/><line x1="80" y1="50" x2="100" y2="50" class="s-ink" stroke-width="3"/><text x="60" y="80" text-anchor="middle" class="t-xs">?</text></g>
      <g data-hot="lamp" class="hot-el"><circle cx="170" cy="50" r="22" class="f-none s-ink" stroke-width="3"/><path d="M155 35 L185 65 M185 35 L155 65" class="s-ink" stroke-width="3"/><text x="170" y="92" text-anchor="middle" class="t-xs">?</text></g>
      <g data-hot="sock" class="hot-el"><path d="M240 60 A22 22 0 0 1 284 60" class="f-none s-ink" stroke-width="3"/><line x1="262" y1="38" x2="262" y2="24" class="s-ink" stroke-width="3"/><text x="262" y="92" text-anchor="middle" class="t-xs">?</text></g>
      <g data-hot="cb" class="hot-el"><line x1="40" y1="120" x2="60" y2="120" class="s-ink" stroke-width="3"/><line x1="60" y1="120" x2="88" y2="104" class="s-ink" stroke-width="3"/><rect x="66" y="128" width="12" height="12" class="f-none s-ink" stroke-width="2"/><line x1="90" y1="120" x2="110" y2="120" class="s-ink" stroke-width="3"/><text x="75" y="160" text-anchor="middle" class="t-xs">?</text></g>
      <g data-hot="rcd" class="hot-el"><line x1="200" y1="120" x2="220" y2="120" class="s-ink" stroke-width="3"/><line x1="220" y1="120" x2="248" y2="104" class="s-ink" stroke-width="3"/><ellipse cx="234" cy="138" rx="14" ry="7" class="f-none s-ink" stroke-width="2"/><line x1="250" y1="120" x2="270" y2="120" class="s-ink" stroke-width="3"/><text x="235" y="162" text-anchor="middle" class="t-xs">?</text></g></svg>`,
    lampWrong: () => `<svg viewBox="0 0 340 170" class="scene" role="img" aria-label="Схема лампи з вимикачем">
      <text x="10" y="40" class="t-s">L</text><text x="10" y="90" class="t-s">N</text><text x="10" y="140" class="t-s">PE</text>
      <g data-hot="l" class="hot-el">${U.wire('M30 35 H250 V70', 'L')}</g>
      <g data-hot="n" class="hot-el">${U.wire('M30 85 H110', 'N')}<line x1="110" y1="85" x2="140" y2="68" class="s-ink" stroke-width="3"/>${U.wire('M142 85 H230 V95', 'N')}<circle cx="110" cy="85" r="4" class="f-ink"/><circle cx="142" cy="85" r="4" class="f-ink"/><text x="126" y="110" text-anchor="middle" class="t-xs">вимикач</text></g>
      <g data-hot="pe" class="hot-el">${U.wire('M30 135 H270 V100', 'PE')}</g>
      <g data-hot="lamp" class="hot-el"><circle cx="250" cy="90" r="20" class="f-surf s-ink" stroke-width="3"/><path d="M236 76 L264 104 M264 76 L236 104" class="s-ink" stroke-width="3"/></g></svg>`
  };
  /* Віджет-обгортка для сцени з довідкою по торканню */
  function sceneInfo(sceneId, info, title, desc) {
    W.register(sceneId === 'house' ? 'house' : 'symbols', {
      title, desc, lab: true,
      mount(el) {
        el.innerHTML = MZ.scenes[sceneId]() + `<div class="wg-out info-out" aria-live="polite">Торкнись елемента на схемі.</div>`;
        const out = el.querySelector('.info-out');
        el.querySelectorAll('[data-hot]').forEach(g => g.addEventListener('click', () => {
          el.querySelectorAll('[data-hot]').forEach(x => x.classList.remove('sel')); g.classList.add('sel');
          out.innerHTML = info[g.dataset.hot] || '';
        }));
        return {};
      }
    });
  }
  sceneInfo('house', { osr: '<b>Зона оператора системи розподілу (ОСР):</b> опора, ввідний кабель, лічильник із пломбою. Сюди не втручаються.', user: '<b>Твоя зона:</b> щиток після лічильника, групи, розетки, світло. Але роботи тут теж виконує фахівець з допуском.' }, 'Ввід → лічильник → щиток', 'Чия це зона відповідальності');
  sceneInfo('symbols', { sw: '<b>Вимикач</b>: розімкнений контакт.', lamp: '<b>Лампа</b>: коло з хрестиком.', sock: '<b>Розетка</b>: півколо; риска — захисний контакт.', cb: '<b>Автоматичний вимикач</b>: контакт із квадратиком розчіплювача.', rcd: '<b>ПЗВ</b>: контакт з овалом — датчик струму витоку.' }, 'Умовні позначення', 'Торкнись знака');

  /* ===== 1. Водна аналогія ===== */
  W.register('water', {
    title: 'Водна аналогія кола', desc: 'Тиск ↔ напруга, потік ↔ струм, звуження ↔ опір', lab: true,
    mount(el, wp, ctx) {
      el.innerHTML = `<svg viewBox="0 0 340 170" class="sim-svg" aria-label="Насос і труба">
        <rect x="40" y="30" width="260" height="110" rx="40" class="pipe" />
        <rect x="52" y="42" width="236" height="86" rx="30" class="pipe-in" />
        <g class="pump"><circle cx="40" cy="85" r="26" class="f-acc s-ink" stroke-width="3"/><path class="pump-r" d="M40 67 L52 85 L40 103 L28 85Z" fill="var(--ink)"/></g>
        <rect class="neck" x="190" y="18" width="40" height="20" rx="3" fill="var(--ink)"/>
        <rect class="neck2" x="190" y="132" width="40" height="20" rx="3" fill="var(--ink)"/>
        <g class="drops"></g>
        <text x="8" y="164" class="t-xs">насос = джерело</text><text x="210" y="14" text-anchor="middle" class="t-xs">звуження = опір</text></svg>
        <div class="wg-ctrls"></div><div class="wg-out"></div>`;
      const svg = el.querySelector('svg'), drops = el.querySelector('.drops');
      let P = 50, R = 4, flow = 0, t = 0;
      const N = 26; const pts = [];
      for (let i = 0; i < N; i++) { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 4); c.setAttribute('class', 'drop'); drops.appendChild(c); pts.push(i / N); }
      const ctr = el.querySelector('.wg-ctrls');
      const sP = U.slider({ label: 'Тиск (≈ напруга U)', min: 0, max: 100, step: 1, value: P, unit: '%', on: v => { P = v; upd(); } });
      const sR = U.slider({ label: 'Звуження (≈ опір R)', min: 1, max: 10, step: 0.5, value: R, on: v => { R = v; upd(); } });
      ctr.append(sP.el, sR.el);
      const out = el.querySelector('.wg-out');
      function upd() {
        flow = U.clamp(P / R * 4, 0, 100);
        const g = 8 + R * 3.2; // висота перешкоди
        el.querySelector('.neck').setAttribute('height', g); el.querySelector('.neck2').setAttribute('y', 152 - g); el.querySelector('.neck2').setAttribute('height', g);
        const zone = flow >= 40 && flow <= 70 ? 'ok' : (flow < 40 ? 'low' : 'high');
        out.innerHTML = `<div class="stat"><span>Потік (≈ струм I)</span><b class="z-${zone}">${U.f(flow, 0)} %</b></div><div class="meter-bar"><i style="width:${flow}%"></i><em style="left:40%;width:30%"></em></div>`;
        ctx.changed();
      }
      function pos(u) { // точка по периметру прямокутника з радіусом (спрощено)
        const x0 = 70, y0 = 56, w = 200, hgt = 58; const L = 2 * (w + hgt); let d = u * L;
        if (d < w) return [x0 + d, y0]; d -= w; if (d < hgt) return [x0 + w, y0 + d]; d -= hgt; if (d < w) return [x0 + w - d, y0 + hgt]; d -= w; return [x0, y0 + hgt - d];
      }
      U.anim(el, dt => {
        t += dt; const sp = flow / 100 * 0.25;
        pts.forEach((u, i) => { pts[i] = (u + sp * dt + 1) % 1; const [x, y] = pos(pts[i]); drops.children[i].setAttribute('cx', x); drops.children[i].setAttribute('cy', y); });
        el.querySelector('.pump-r').setAttribute('transform', `rotate(${(t * P * 3) % 360} 40 85)`);
      });
      upd();
      return { check(g) { const ok = flow >= g.flow[0] && flow <= g.flow[1]; return { ok, msg: ok ? 'Потік у зеленій зоні.' : (flow < g.flow[0] ? 'Замалий потік: додай тиску або розшир трубу.' : 'Завеликий потік: зменш тиск або звузь трубу.') }; }, state: () => ({ P, R, flow }) };
    }
  });

  /* ===== 2. Закон Ома ===== */
  W.register('ohm', {
    title: 'Закон Ома і потужність', desc: 'Повзунки U і R, струм, потужність, трикутник', lab: true,
    mount(el, wp, ctx) {
      let Uv = wp.lockU || 230, R = 100;
      el.innerHTML = `<div class="ohm-top"><svg viewBox="0 0 120 104" class="tri" aria-label="Трикутник Ома"><path d="M60 4 L116 100 H4Z" class="f-surf s-ink" stroke-width="3"/><line x1="30" y1="56" x2="90" y2="56" class="s-ink" stroke-width="3"/><line x1="60" y1="56" x2="60" y2="100" class="s-ink" stroke-width="3"/>
        <text x="60" y="44" text-anchor="middle" class="t-big tri-u">U</text><text x="36" y="88" text-anchor="middle" class="t-big tri-i">I</text><text x="84" y="88" text-anchor="middle" class="t-big tri-r">R</text></svg>
        <svg viewBox="0 0 80 104" class="bulb" aria-label="Лампа"><circle class="glow" cx="40" cy="40" r="34" fill="var(--acc)" opacity="0"/><circle cx="40" cy="40" r="22" class="f-surf s-ink" stroke-width="3"/><path d="M30 46 q5 -14 10 0 q5 -14 10 0" class="f-none s-ink" stroke-width="2.5"/><rect x="30" y="62" width="20" height="16" rx="3" class="f-ink"/></svg></div>
        <div class="wg-ctrls"></div><div class="wg-out"></div>`;
      const ctr = el.querySelector('.wg-ctrls');
      const sU = U.slider({ label: 'Напруга U', min: 0, max: 250, step: 1, value: Uv, unit: 'В', disabled: !!wp.lockU, on: v => { Uv = v; upd(); } });
      const sR = U.slider({ label: 'Опір R', min: 5, max: 500, step: 1, value: R, unit: 'Ом', on: v => { R = v; upd(); } });
      ctr.append(sU.el, sR.el);
      const out = el.querySelector('.wg-out');
      let I = 0;
      function upd() {
        I = Uv / R; const P = Uv * I;
        out.innerHTML = `<div class="stats3"><div class="stat"><span>Струм I = U / R</span><b>${U.f(I, 2)} А</b></div><div class="stat"><span>Потужність P = U · I</span><b>${U.f(P, 0)} Вт</b></div></div>`;
        el.querySelector('.glow').setAttribute('opacity', U.clamp(P / 1500, 0, 0.9));
        ctx.changed();
      }
      upd();
      return { check(g) { const ok = I >= g.I[0] && I <= g.I[1]; return { ok, msg: ok ? `Струм ${U.f(I, 2)} А — у межах.` : `Зараз ${U.f(I, 2)} А. Згадай: R = U / I.` }; } };
    }
  });
  W.register('ohmTri', {
    title: 'Трикутник Ома', desc: 'Закрий величину — побач формулу', lab: false,
    mount(el) {
      el.innerHTML = `<div class="tri-play">${['U', 'I', 'R'].map(k => `<button class="chip big" data-k="${k}">Шукаю ${k}</button>`).join('')}</div><div class="wg-out formula">Обери, що шукаєш.</div>`;
      const F = { U: 'U = I · R', I: 'I = U / R', R: 'R = U / I' };
      el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); el.querySelector('.formula').textContent = F[b.dataset.k]; }));
      return {};
    }
  });

  /* ===== 3. Калькулятор рахунку ===== */
  const APPL = [['Холодильник', 150, 8, 1, 'компресор працює частину доби'], ['LED-освітлення', 60, 5, 1], ['Телевізор', 100, 4, 1], ['Ноутбук', 60, 6, 1], ['Роутер', 10, 24, 1], ['Чайник', 2000, 0.3, 1], ['Пральна машина', 2000, 0.5, 0], ['Мікрохвильовка', 1000, 0.2, 1], ['Бойлер', 1500, 3, 0], ['Обігрівач', 2000, 4, 0]];
  W.register('bill', {
    title: 'Калькулятор рахунку', desc: 'Прилади × години → кВт·год → гривні', lab: true,
    mount(el, wp, ctx) {
      const st = APPL.map(a => ({ n: a[0], w: a[1], h: a[2], on: !!a[3], tip: a[4] }));
      let tariff = 4.32;
      el.innerHTML = `<div class="appl"></div><div class="tariff-row"><label>Тариф, грн за кВт·год <input type="number" inputmode="decimal" step="0.01" min="0" value="4.32" class="num"></label></div><div class="wg-out"></div>`;
      const list = el.querySelector('.appl'), out = el.querySelector('.wg-out');
      el.querySelector('.num').addEventListener('input', e => { tariff = Math.max(0, parseFloat(String(e.target.value).replace(',', '.')) || 0); upd(); });
      st.forEach((a, i) => {
        const row = U.h(`<div class="appl-row"><label class="chk"><input type="checkbox" ${a.on ? 'checked' : ''}><span>${a.n}<small>${U.f(a.w, 0)} Вт${a.tip ? ' · ' + a.tip : ''}</small></span></label>
          <div class="step"><button type="button" class="st-b" aria-label="Менше годин">−</button><b class="hrs"></b><button type="button" class="st-b" aria-label="Більше годин">+</button></div></div>`);
        const hrs = row.querySelector('.hrs');
        const sh = () => { hrs.textContent = U.f(a.h, 1) + ' год'; };
        row.querySelector('input').addEventListener('change', e => { a.on = e.target.checked; upd(); });
        const [mi, pl] = row.querySelectorAll('.st-b');
        const stepv = () => a.h < 1 ? 0.1 : (a.h < 4 ? 0.5 : 1);
        mi.addEventListener('click', () => { a.h = Math.max(0, +(a.h - stepv()).toFixed(1)); sh(); upd(); });
        pl.addEventListener('click', () => { a.h = Math.min(24, +(a.h + (a.h < 1 ? 0.1 : (a.h < 4 ? 0.5 : 1))).toFixed(1)); sh(); upd(); });
        sh(); list.appendChild(row);
      });
      let month = 0;
      function upd() {
        const day = st.reduce((s, a) => s + (a.on ? a.w * a.h / 1000 : 0), 0); month = day * 30;
        out.innerHTML = `<div class="stats3"><div class="stat"><span>За добу</span><b>${U.f(day, 2)} кВт·год</b></div><div class="stat"><span>За 30 днів</span><b>${U.f(month, 0)} кВт·год</b></div><div class="stat"><span>До сплати</span><b>${U.f(month * tariff, 0)} грн</b></div></div>` + U.note('Тариф для населення: 4,32 грн/кВт·год (ПСО продовжено до 30.04.2027). Перевір актуальний на сайті постачальника.');
        ctx.changed();
      }
      upd();
      return { check(g) { const ok = month >= g.kwh[0] && month <= g.kwh[1]; return { ok, msg: ok ? `Вийшло ${U.f(month, 0)} кВт·год — у межах.` : `Зараз ${U.f(month, 0)} кВт·год. Потрібно ${g.kwh[0]}–${g.kwh[1]}.` }; } };
    }
  });

  /* ===== Синусоїда (AC, три фази, імпульс) ===== */
  W.register('sine', {
    title: 'Змінний струм 230 В / 50 Гц', desc: 'Синусоїда, три фази, імпульс перенапруги', lab: true,
    mount(el, wp) {
      let three = !!wp.three, surge = !!wp.surge;
      el.innerHTML = `<canvas class="sine-cv" width="680" height="300" aria-label="Графік напруги"></canvas><div class="wg-ctrls"></div>` + U.note('Показано 40 мс — два періоди. Пікове значення ≈ 325 В; «230 В» — діюче значення.');
      const cv = el.querySelector('canvas'), c = cv.getContext('2d');
      const ctr = el.querySelector('.wg-ctrls');
      const s1 = U.seg({ label: 'Фази', value: three ? 3 : 1, items: [[1, 'Одна'], [3, 'Три']], on: v => { three = v == 3; } });
      const s2 = U.seg({ label: 'Імпульс', value: surge ? 1 : 0, items: [[0, 'Ні'], [1, 'Так']], on: v => { surge = v == 1; } });
      ctr.append(s1.el, s2.el);
      U.anim(el, (dt, t) => {
        const st = getComputedStyle(el); const ink = st.getPropertyValue('--ink').trim() || '#111', mut = st.getPropertyValue('--mut').trim() || '#888';
        const cols = [st.getPropertyValue('--w-l').trim(), st.getPropertyValue('--w-l2').trim(), st.getPropertyValue('--w-l3').trim()];
        const Wd = cv.width, H = cv.height, mid = H / 2, amp = H * 0.36;
        c.clearRect(0, 0, Wd, H); c.lineWidth = 2; c.strokeStyle = mut; c.beginPath(); c.moveTo(40, mid); c.lineTo(Wd - 10, mid); c.moveTo(40, 10); c.lineTo(40, H - 10); c.stroke();
        c.fillStyle = ink; c.font = '600 20px Manrope, sans-serif'; c.fillText('+325 В', 44, mid - amp - 4); c.fillText('−325 В', 44, mid + amp + 20); c.fillText('0', 20, mid + 6); c.fillText('40 мс', Wd - 70, mid + 26);
        const n = three ? 3 : 1;
        for (let k = 0; k < n; k++) {
          c.strokeStyle = cols[k]; c.lineWidth = 5; c.beginPath();
          for (let x = 40; x < Wd - 10; x += 2) { const ph = (x - 40) / (Wd - 50) * 4 * Math.PI - k * 2 * Math.PI / 3; let y = Math.sin(ph); if (surge && k === 0 && Math.abs(x - Wd * 0.62) < 8) y += 1.1 * (1 - Math.abs(x - Wd * 0.62) / 8); const Y = mid - y * amp; x === 40 ? c.moveTo(x, Y) : c.lineTo(x, Y); }
          c.stroke();
        }
        const cx = 40 + ((t / 4000) % 1) * (Wd - 50); c.strokeStyle = ink; c.lineWidth = 1.5; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(cx, 10); c.lineTo(cx, H - 10); c.stroke(); c.setLineDash([]);
      });
      return {};
    }
  });

  /* ===== Системи заземлення ===== */
  W.register('earthing', {
    title: 'Системи заземлення', desc: 'TN-C, TN-S, TN-C-S, TT', lab: true,
    mount(el) {
      let sys = 'TN-C-S';
      el.innerHTML = `<div class="wg-ctrls"></div><svg viewBox="0 0 340 190" class="sim-svg earth-svg"></svg><div class="wg-out"></div>`;
      const ctr = el.querySelector('.wg-ctrls'), svg = el.querySelector('svg'), out = el.querySelector('.wg-out');
      const s = U.seg({ value: sys, items: [['TN-C', 'TN-C'], ['TN-S', 'TN-S'], ['TN-C-S', 'TN-C-S'], ['TT', 'TT']], on: v => { sys = v; draw(); } });
      ctr.append(s.el);
      const D = { 'TN-C': 'PEN іде аж до розетки. Окремого PE немає — так у багатьох старих будинках.', 'TN-S': 'N і PE окремі від джерела до приладу.', 'TN-C-S': 'До будинку йде PEN, на вводі його ділять на PE і N. Далі — тільки окремо.', 'TT': 'Корпуси заземлені на власний заземлювач будинку. Захист — через ПЗВ.' };
      function draw() {
        const g = (x) => `<path d="M${x} 150 v14 M${x - 12} 164 h24 M${x - 8} 170 h16 M${x - 4} 176 h8" class="s-ink" stroke-width="2.5"/>`;
        let s = `<rect x="8" y="30" width="56" height="70" rx="8" class="f-surf s-ink"/><text x="36" y="70" text-anchor="middle" class="t-xs">ТП</text>${U.wire('M36 100 V150', 'X')}${g(36)}
          <rect x="230" y="20" width="104" height="134" rx="8" class="f-surf s-ink"/><text x="282" y="40" text-anchor="middle" class="t-xs">будинок</text><rect x="290" y="96" width="34" height="34" rx="4" class="f-mut"/><text x="307" y="146" text-anchor="middle" class="t-xs">прилад</text>`;
        s += U.wire('M64 50 H290', 'L');
        if (sys === 'TN-C') { s += U.wire('M64 80 H290', 'PEN') + U.wire('M300 80 V96', 'PEN'); }
        if (sys === 'TN-S') { s += U.wire('M64 70 H296', 'N') + U.wire('M36 100 V120 H312 V130', 'PE'); }
        if (sys === 'TN-C-S') { s += U.wire('M64 80 H244', 'PEN') + U.wire('M244 80 H296', 'N') + U.wire('M244 80 V120 H312 V130', 'PE') + `<circle cx="244" cy="80" r="5" class="f-acc s-ink"/><text x="244" y="72" text-anchor="middle" class="t-xs">розділення</text>`; }
        if (sys === 'TT') { s += U.wire('M64 70 H296', 'N') + U.wire('M312 130 V150 H262', 'PE') + g(262); }
        s += `<text x="140" y="44" class="t-xs">L</text>`;
        svg.innerHTML = s; out.innerHTML = `<b>${sys}.</b> ${D[sys]}`;
      }
      draw(); return {};
    }
  });

  /* ===== 11. Кольори провідників ===== */
  W.register('colors', {
    title: 'Кольори провідників', desc: 'Гра на відповідність L1/L2/L3/N/PE', lab: true,
    mount(el, wp, ctx) {
      const wires = [['br', 'коричневий', 'L1', 'var(--w-l)'], ['bk', 'чорний', 'L2', 'var(--w-l2)'], ['gr', 'сірий', 'L3', 'var(--w-l3)'], ['bl', 'синій', 'N', 'var(--w-n)'], ['pe', 'жовто-зелений', 'PE', 'pe']];
      const order = wires.slice().sort(() => Math.random() - 0.5);
      const slots = ['L1', 'L2', 'L3', 'N', 'PE'];
      const placed = {}; let pick = null;
      el.innerHTML = `<p class="wg-hint">Торкнись дроту, потім — клеми.</p><div class="cw-wires"></div><div class="cw-slots"></div><div class="wg-out" aria-live="polite"></div>`;
      const wl = el.querySelector('.cw-wires'), sl = el.querySelector('.cw-slots'), out = el.querySelector('.wg-out');
      order.forEach(w => { const b = U.h(`<button type="button" class="cw-wire" data-id="${w[0]}"><i class="sw ${w[3] === 'pe' ? 'sw-pe' : ''}" style="${w[3] === 'pe' ? '' : 'background:' + w[3]}"></i>${w[1]}</button>`); b.addEventListener('click', () => { pick = w; wl.querySelectorAll('.cw-wire').forEach(x => x.classList.toggle('on', x === b)); }); wl.appendChild(b); });
      slots.forEach(s => { const b = U.h(`<button type="button" class="cw-slot" data-s="${s}"><b>${s}</b><span class="cw-in">—</span></button>`); b.addEventListener('click', () => {
        if (!pick) { out.textContent = 'Спочатку обери дріт.'; return; }
        const ok = pick[2] === s;
        if (ok) { placed[s] = pick; b.classList.add('done'); b.querySelector('.cw-in').textContent = pick[1]; wl.querySelector(`[data-id="${pick[0]}"]`).disabled = true; out.innerHTML = `✓ ${pick[1]} — ${s}.`; MZ.sfx && MZ.sfx('tick'); }
        else { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); out.innerHTML = `Ні: ${pick[1]} — це не ${s}.`; MZ.sfx && MZ.sfx('bad'); }
        pick = null; wl.querySelectorAll('.cw-wire').forEach(x => x.classList.remove('on')); ctx.changed();
        if (Object.keys(placed).length === 5) out.innerHTML = 'Усі дроти на місцях. Пам’ятай: колір — підказка, перевіряй приладом.';
      }); sl.appendChild(b); });
      return { check() { const ok = Object.keys(placed).length === 5; return { ok, msg: ok ? 'Усі кольори правильно.' : `Розкладено ${Object.keys(placed).length} з 5.` }; } };
    }
  });
})();
