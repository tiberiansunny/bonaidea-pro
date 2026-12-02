(function () {
  const W = MZ.W, U = MZ.U;
  const IZ_CU = { open: { 1.5: 19, 2.5: 25, 4: 35, 6: 42, 10: 55 }, pipe: { 1.5: 15, 2.5: 21, 4: 27, 6: 34, 10: 50 } };
  const IZ_AL = { open: { 2.5: 19, 4: 27, 6: 32, 10: 42 }, pipe: { 2.5: 16, 4: 21, 6: 26, 10: 38 } };
  MZ.IZ = (mat, lay, s) => ((mat === 'al' ? IZ_AL : IZ_CU)[lay] || {})[s];
  const MAG = { B: [3, 5], C: [5, 10] };
  const RATINGS = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63];

  /* ===== 4. Мультиметр ===== */
  W.register('meter', {
    title: 'Мультиметр', desc: 'Напруга, опір, прозвонка в різних точках кола', lab: true,
    mount(el, wp, ctx) {
      let scen = wp.scenario || 'volt', mode = 'V', sw = true, probes = [], measured = null, found = false;
      el.innerHTML = `<div class="wg-ctrls"></div><svg viewBox="0 0 340 180" class="sim-svg meter-svg"></svg><div class="mm"><div class="mm-lcd" aria-live="polite">—</div></div><div class="wg-out"></div>`;
      const ctr = el.querySelector('.wg-ctrls'), svg = el.querySelector('svg'), lcd = el.querySelector('.mm-lcd'), out = el.querySelector('.wg-out');
      const sc = U.seg({ label: 'Коло', value: scen, items: [['volt', 'Батарея 12 В'], ['break', 'Кабель без напруги']], on: v => { scen = v; probes = []; draw(); } });
      const sm = U.seg({ label: 'Режим', value: mode, items: [['V', 'V ⎓'], ['O', 'Ω'], ['C', '🔊 прозвонка']], on: v => { mode = v; probes = []; draw(); } });
      if (!wp.scenario) ctr.append(sc.el); ctr.append(sm.el);
      const BRK = 3; // обрив між точками 3 і 4
      function pts() { return scen === 'volt' ? [['+', 40, 40], ['A', 200, 40], ['−', 40, 150]] : [1, 2, 3, 4, 5, 6].map((n, i) => [String(n), 30 + i * 56, 90]); }
      function draw() {
        let s = '';
        if (scen === 'volt') {
          s += `<rect x="20" y="70" width="40" height="50" rx="6" class="f-surf s-ink"/><text x="40" y="100" text-anchor="middle" class="t-xs">12 В</text>`;
          s += U.wire('M40 70 V40 H150', 'X') + `<g class="sw-tap" role="button" aria-label="Вимикач"><circle cx="150" cy="40" r="4" class="f-ink"/><line x1="150" y1="40" x2="${sw ? 196 : 186}" y2="${sw ? 40 : 18}" class="s-ink" stroke-width="4"/><rect x="140" y="10" width="64" height="44" fill="transparent"/></g>`;
          s += U.wire('M200 40 H290 V80', 'X') + `<circle cx="290" cy="100" r="20" class="f-surf s-ink" stroke-width="3"/><path d="M276 86 L304 114 M304 86 L276 114" class="s-ink" stroke-width="3"/>${sw ? '<circle cx="290" cy="100" r="28" fill="var(--acc)" opacity=".35"/>' : ''}`;
          s += U.wire('M290 120 V150 H40 V120', 'X') + `<text x="170" y="172" text-anchor="middle" class="t-xs">торкнись вимикача, щоб перемкнути</text>`;
        } else {
          s += `<text x="170" y="30" text-anchor="middle" class="t-s">Кабель знеструмлено, обидва кінці від’єднано</text>`;
          for (let i = 0; i < 5; i++) { const x1 = 30 + i * 56, x2 = x1 + 56; s += i === BRK - 1 && found ? `<path d="M${x1} 90 H${x1 + 22} M${x2 - 22} 90 H${x2}" class="wire" stroke="var(--bad)"/><text x="${x1 + 28}" y="76" text-anchor="middle" class="t-xs">обрив</text>` : U.wire(`M${x1} 90 H${x2}`, 'L'); }
        }
        pts().forEach(([n, x, y]) => { const pi = probes.indexOf(n); s += `<g class="probe-pt ${pi === 0 ? 'p-red' : pi === 1 ? 'p-blk' : ''}" data-p="${n}" role="button" aria-label="Точка ${n}"><circle cx="${x}" cy="${y}" r="16" class="pt-hit"/><circle cx="${x}" cy="${y}" r="7" class="pt-dot"/><text x="${x}" y="${y + 30}" text-anchor="middle" class="t-s">${n}</text></g>`; });
        svg.innerHTML = s;
        svg.querySelectorAll('.probe-pt').forEach(g => g.addEventListener('click', () => tap(g.dataset.p)));
        const t = svg.querySelector('.sw-tap'); if (t) t.addEventListener('click', () => { sw = !sw; probes = []; draw(); });
        read();
      }
      function tap(p) { if (probes.length >= 2 || probes[0] === p) probes = []; probes.push(p); draw(); }
      function read() {
        lcd.className = 'mm-lcd'; out.innerHTML = '';
        if (probes.length < 2) { lcd.textContent = mode === 'V' ? '— V' : mode === 'O' ? '— Ω' : '—'; out.textContent = probes.length ? 'Тепер друга точка (чорний щуп).' : 'Торкнись першої точки (червоний щуп).'; return; }
        const [a, b] = probes;
        if (scen === 'volt') {
          if (mode !== 'V') { lcd.textContent = 'СТОП'; lcd.classList.add('bad'); out.innerHTML = '<b>Коло під напругою.</b> Опір і прозвонку вимірюють тільки на знеструмленому колі.'; MZ.sfx && MZ.sfx('bad'); return; }
          const pot = { '+': 12, '−': 0, 'A': sw ? 12 : 0 };
          const v = pot[a] - pot[b];
          lcd.textContent = U.f(v, 1) + ' V';
          if ((a === '+' && b === '−') || (a === '−' && b === '+')) measured = 'V';
          out.innerHTML = Math.abs(v) > 0 ? 'Є різниця потенціалів — прилад показує напругу.' : 'Між цими точками напруги немає (однаковий потенціал).';
        } else {
          if (mode === 'V') { lcd.textContent = '0,0 V'; out.textContent = 'Напруги немає. Для пошуку обриву обери прозвонку.'; return; }
          const i = +a, j = +b, lo = Math.min(i, j), hi = Math.max(i, j);
          const cont = !(BRK >= lo && BRK < hi);
          if (mode === 'O') lcd.textContent = cont ? U.f(0.1 * (hi - lo), 1) + ' Ω' : 'OL';
          else { lcd.textContent = cont ? '🔊 ' + U.f(0.1 * (hi - lo), 1) + ' Ω' : 'OL'; if (cont) MZ.sfx && MZ.sfx('beep'); }
          if (!cont && hi - lo === 1) { found = true; out.innerHTML = '<b>Знайдено:</b> між сусідніми точками немає з’єднання — тут обрив.'; draw(); ctx.changed(); return; }
          out.textContent = cont ? 'Є з’єднання між точками.' : 'Немає з’єднання. Звужуй ділянку, щоб знайти точне місце.';
        }
        ctx.changed();
      }
      draw();
      return { check(g) {
        if (g.measured) { const ok = measured === g.measured; return { ok, msg: ok ? 'Напругу виміряно правильно: 12 В.' : 'Обери режим V і постав щупи на «+» і «−».' }; }
        if (g.found) return { ok: found, msg: found ? 'Обрив знайдено.' : 'Прозвонюй сусідні точки, доки не знайдеш ділянку без з’єднання.' };
        return { ok: true };
      } };
    }
  });

  /* ===== 5. Збирач схеми ===== */
  W.register('wire', {
    title: 'Збирач схеми', desc: 'Під’єднай лампу через вимикач; помилки підсвічуються', lab: true,
    mount(el, wp, ctx) {
      const T = { L: [30, 40, 'L'], N: [30, 95, 'N'], PE: [30, 150, 'PE'], S1: [150, 30, 'вимик. 1'], S2: [210, 30, 'вимик. 2'], LL: [290, 80, 'L'], LN: [290, 115, 'N'], LPE: [290, 150, 'PE'] };
      let wires = [], start = null, swOn = false, temp = null, errs = [];
      el.innerHTML = `<p class="wg-hint">Потягни від клеми до клеми або торкнись двох клем. Торкнись дроту, щоб прибрати.</p><svg viewBox="0 0 340 180" class="sim-svg wire-svg" style="touch-action:none"></svg>
        <div class="wg-ctrls row"><button type="button" class="btn sm sw-btn">Увімкнути вимикач</button><button type="button" class="btn sm ghost clr">Очистити</button></div><div class="wg-out" aria-live="polite"></div>`;
      const svg = el.querySelector('svg'), out = el.querySelector('.wg-out');
      el.querySelector('.clr').addEventListener('click', () => { wires = []; swOn = false; draw(); });
      el.querySelector('.sw-btn').addEventListener('click', () => { swOn = !swOn; draw(); MZ.sfx && MZ.sfx('click'); });
      function nets(closed) {
        const p = {}; Object.keys(T).forEach(k => p[k] = k); const f = k => p[k] === k ? k : (p[k] = f(p[k]));
        const u = (a, b) => { p[f(a)] = f(b); };
        wires.forEach(([a, b]) => u(a, b)); if (closed) u('S1', 'S2');
        return f;
      }
      function kindOf(k, f) { const r = f(k); if (r === f('L')) return 'L'; if (r === f('N')) return 'N'; if (r === f('PE')) return 'PE'; return 'X'; }
      function analyse() {
        errs = []; const fo = nets(false), fc = nets(true);
        const same = (f, a, b) => f(a) === f(b);
        if (same(fc, 'L', 'N')) errs.push(['short', 'Коротке замикання: фаза з’єднана з нейтраллю!']);
        if (same(fc, 'L', 'PE')) errs.push(['lpe', 'Фаза з’єднана із захисним провідником — небезпечно!']);
        if (same(fo, 'N', 'S1') || same(fo, 'N', 'S2')) errs.push(['nsw', 'Вимикач стоїть у розриві нейтралі. Лампа згасне, але патрон лишиться під фазою.']);
        if (same(fo, 'L', 'LL')) errs.push(['bypass', 'Фаза йде на лампу напряму, минаючи вимикач.']);
        if (same(fo, 'PE', 'S1') || same(fo, 'PE', 'S2') || same(fo, 'PE', 'LN')) errs.push(['peuse', 'PE не можна використовувати як робочий провідник.']);
        const lit = same(fc, 'L', 'LL') && same(fc, 'N', 'LN') && swOn || (same(fc, 'L', 'LN') && same(fc, 'N', 'LL') && swOn);
        const correct = !errs.length && (same(fo, 'L', 'S1') || same(fo, 'L', 'S2')) && same(fc, 'L', 'LL') && !same(fo, 'L', 'LL') && same(fo, 'N', 'LN') && same(fo, 'PE', 'LPE');
        return { lit: lit && !same(fc, 'L', 'N'), correct, fo };
      }
      let res = { correct: false };
      function draw() {
        res = analyse(); const f = res.fo;
        let s = `<rect x="4" y="20" width="44" height="150" rx="8" class="f-mut"/><text x="26" y="14" text-anchor="middle" class="t-xs">щиток</text>
          <rect x="136" y="8" width="88" height="46" rx="8" class="f-surf s-ink"/><line x1="150" y1="30" x2="${swOn ? 210 : 196}" y2="${swOn ? 30 : 12}" class="s-ink" stroke-width="4"/>
          <circle cx="300" cy="110" r="0" />${res.lit ? '<circle cx="305" cy="112" r="50" fill="var(--acc)" opacity=".45"/>' : ''}<rect x="274" y="58" width="62" height="110" rx="10" class="f-surf s-ink"/><text x="305" y="74" text-anchor="middle" class="t-xs">лампа</text><path d="M296 92 l18 0" class="s-mut" stroke-width="2"/>`;
        wires.forEach(([a, b], i) => {
          const k = kindOf(a, f); const [x1, y1] = T[a], [x2, y2] = T[b];
          const bad = errs.some(e => (e[0] === 'nsw' && (k === 'N') && (a[0] === 'S' || b[0] === 'S')) || (e[0] === 'short') || (e[0] === 'bypass' && k === 'L' && (a === 'LL' || b === 'LL')) || (e[0] === 'peuse' && k === 'PE'));
          const mx = (x1 + x2) / 2, d = `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
          s += `<g class="wire-g ${bad ? 'bad' : ''}" data-i="${i}">${U.wire(d, k)}<path d="${d}" class="wire-hit"/></g>`;
        });
        if (temp) s += `<line x1="${T[temp.a][0]}" y1="${T[temp.a][1]}" x2="${temp.x}" y2="${temp.y}" class="s-acc" stroke-width="4" stroke-dasharray="6 5"/>`;
        Object.entries(T).forEach(([k, [x, y, n]]) => { s += `<g class="term ${start === k ? 'on' : ''}" data-t="${k}"><circle cx="${x}" cy="${y}" r="18" class="pt-hit"/><circle cx="${x}" cy="${y}" r="8" class="term-dot t-${k}"/><text x="${x + (x > 280 ? 14 : x < 60 ? 16 : 0)}" y="${y + (k[0] === 'S' ? 38 : 4)}" text-anchor="${x < 60 || x > 280 ? 'start' : 'middle'}" class="t-xs">${n}</text></g>`; });
        svg.innerHTML = s;
        svg.querySelectorAll('.wire-g').forEach(g => g.addEventListener('click', () => { wires.splice(+g.dataset.i, 1); draw(); }));
        out.innerHTML = errs.length ? errs.map(e => `<p class="err">⚠ ${e[1]}</p>`).join('') : res.correct ? `<p class="ok">✓ Схема правильна. ${swOn ? 'Лампа світить.' : 'Увімкни вимикач.'}</p>` : `<p>З’єднано дротів: ${wires.length}. ${res.lit ? 'Лампа світить, але схема ще не повна (PE?).' : ''}</p>`;
        el.querySelector('.sw-btn').textContent = swOn ? 'Вимкнути вимикач' : 'Увімкнути вимикач';
        ctx.changed();
      }
      const ptOf = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 340, y: (e.clientY - r.top) / r.height * 180 }; };
      const termAt = p => Object.keys(T).find(k => Math.hypot(T[k][0] - p.x, T[k][1] - p.y) < 22);
      let downT = null, moved = false;
      svg.addEventListener('pointerdown', e => { const k = termAt(ptOf(e)); if (!k) return; downT = k; moved = false; try { svg.setPointerCapture(e.pointerId); } catch (_) {} });
      svg.addEventListener('pointermove', e => { if (!downT) return; const p = ptOf(e); if (Math.hypot(p.x - T[downT][0], p.y - T[downT][1]) > 14) { moved = true; temp = { a: downT, x: p.x, y: p.y }; draw(); } });
      svg.addEventListener('pointerup', e => {
        if (!downT) return; const k = termAt(ptOf(e)); const a = downT; downT = null; temp = null;
        if (moved) { if (k && k !== a) add(a, k); else draw(); return; }
        if (!start) { start = a; draw(); } else if (start === a) { start = null; draw(); } else { add(start, a); start = null; }
      });
      function add(a, b) { if (wires.some(w => (w[0] === a && w[1] === b) || (w[0] === b && w[1] === a))) { draw(); return; } wires.push([a, b]); MZ.sfx && MZ.sfx('tick'); draw(); }
      draw();
      return { check() { return { ok: res.correct, msg: res.correct ? 'Фаза через вимикач, N і PE напряму — правильно.' : (errs[0] ? errs[0][1] : 'Схема ще не завершена: L → вимикач → лампа L, N → лампа N, PE → корпус.') }; } };
    }
  });

  /* ===== 6. Прохідні й перехресний ===== */
  W.register('switches', {
    title: 'Прохідний і перехресний вимикачі', desc: 'Керування світлом з 2–3 місць', lab: true,
    mount(el, wp, ctx) {
      let mode = wp.mode || 'two', s = [0, 1, 0], on = false;
      el.innerHTML = `<div class="wg-ctrls"></div><svg viewBox="0 0 340 170" class="sim-svg"></svg><div class="wg-out"></div>`;
      const ctr = el.querySelector('.wg-ctrls'), svg = el.querySelector('svg'), out = el.querySelector('.wg-out');
      if (!wp.mode) ctr.append(U.seg({ label: 'Схема', value: mode, items: [['two', '2 місця'], ['cross', '3 місця']], on: v => { mode = v; draw(); } }).el);
      function draw() {
        const cross = mode === 'cross';
        const x1 = 70, x2 = cross ? 270 : 230, xc = 170;
        let t = s[0]; if (cross && s[2]) t = 1 - t; on = t === s[1];
        const ty = [60, 100];
        let g = `<text x="10" y="34" class="t-s">L</text>${U.wire('M24 30 H50 V80 H' + (x1 - 20), 'L')}`;
        // перемикач 1
        g += `<g class="swk" data-k="0" role="button" aria-label="Вимикач 1"><rect x="${x1 - 30}" y="44" width="60" height="72" rx="10" class="f-surf s-ink"/><line x1="${x1 - 20}" y1="80" x2="${x1 + 18}" y2="${ty[s[0]]}" class="s-ink" stroke-width="4"/><circle cx="${x1 - 20}" cy="80" r="4" class="f-ink"/></g>`;
        const hl = (i) => (i === s[0] ? 'H' : 'X');
        if (!cross) {
          g += U.wire(`M${x1 + 20} ${ty[0]} H${x2 - 20}`, s[0] === 0 && on ? 'H' : 'X') + U.wire(`M${x1 + 20} ${ty[1]} H${x2 - 20}`, s[0] === 1 && on ? 'H' : 'X');
        } else {
          const a = s[0], b = s[2] ? 1 - a : a;
          g += U.wire(`M${x1 + 20} ${ty[0]} H${xc - 26}`, a === 0 ? 'H' : 'X') + U.wire(`M${x1 + 20} ${ty[1]} H${xc - 26}`, a === 1 ? 'H' : 'X');
          g += `<g class="swk" data-k="2" role="button" aria-label="Перехресний вимикач"><rect x="${xc - 26}" y="44" width="52" height="72" rx="10" class="f-surf s-ink"/>${s[2] ? `<line x1="${xc - 20}" y1="60" x2="${xc + 20}" y2="100" class="s-ink" stroke-width="4"/><line x1="${xc - 20}" y1="100" x2="${xc + 20}" y2="60" class="s-ink" stroke-width="4"/>` : `<line x1="${xc - 20}" y1="60" x2="${xc + 20}" y2="60" class="s-ink" stroke-width="4"/><line x1="${xc - 20}" y1="100" x2="${xc + 20}" y2="100" class="s-ink" stroke-width="4"/>`}</g>`;
          g += U.wire(`M${xc + 26} ${ty[0]} H${x2 - 20}`, b === 0 && on ? 'H' : 'X') + U.wire(`M${xc + 26} ${ty[1]} H${x2 - 20}`, b === 1 && on ? 'H' : 'X');
        }
        g += `<g class="swk" data-k="1" role="button" aria-label="Вимикач 2"><rect x="${x2 - 30}" y="44" width="60" height="72" rx="10" class="f-surf s-ink"/><line x1="${x2 + 20}" y1="80" x2="${x2 - 18}" y2="${ty[s[1]]}" class="s-ink" stroke-width="4"/><circle cx="${x2 + 20}" cy="80" r="4" class="f-ink"/></g>`;
        g += U.wire(`M${x2 + 20} 80 H${cross ? 300 : 300} V120`, on ? 'H' : 'L');
        g += `${on ? '<circle cx="300" cy="140" r="30" fill="var(--acc)" opacity=".5"/>' : ''}<circle cx="300" cy="140" r="16" class="f-surf s-ink" stroke-width="3"/><path d="M289 129 L311 151 M311 129 L289 151" class="s-ink" stroke-width="3"/>`;
        g += `<text x="${x1}" y="134" text-anchor="middle" class="t-xs">прохідний</text>${cross ? `<text x="${xc}" y="134" text-anchor="middle" class="t-xs">перехресний</text>` : ''}<text x="${x2}" y="134" text-anchor="middle" class="t-xs">прохідний</text>`;
        svg.innerHTML = g;
        svg.querySelectorAll('.swk').forEach(k => k.addEventListener('click', () => { const i = +k.dataset.k; s[i] = 1 - s[i]; MZ.sfx && MZ.sfx('click'); draw(); }));
        out.innerHTML = `<div class="stat"><span>Лампа</span><b class="${on ? 'z-ok' : ''}">${on ? 'світить' : 'не світить'}</b></div>`;
        ctx.changed();
      }
      draw();
      return { check(g) { const ok = on === g.lamp; return { ok, msg: ok ? 'Лампа світить.' : 'Натисни будь-який вимикач — стан лампи зміниться.' }; } };
    }
  });

  /* ===== Щиток: блокування (знеструм → убезпеч → перевір) ===== */
  W.register('panel', {
    title: 'Щиток: знеструмлення', desc: 'Вимкни групу, перевір, заблокуй', lab: false,
    mount(el, wp, ctx) {
      const G = [['g1', 'Світло', 'B10', '3×1,5'], ['g2', 'Розетки кухня', 'C16', '3×2,5'], ['g3', 'Розетки кімнати', 'C16', '3×2,5'], ['g4', 'Бойлер', 'C16', '3×2,5']];
      const st = { g1: 1, g2: 1, g3: 1, g4: 1 }, lock = {}, ver = {};
      el.innerHTML = `<div class="din"><div class="din-rail"></div><div class="din-mods"></div></div><div class="wg-out" aria-live="polite"></div>`;
      const mods = el.querySelector('.din-mods'), out = el.querySelector('.wg-out');
      function draw() {
        mods.innerHTML = '';
        G.forEach(([id, n, r, c]) => {
          const m = U.h(`<div class="dmod ${st[id] ? 'on' : 'off'} ${lock[id] ? 'locked' : ''}"><span class="dm-r">${r}</span><button type="button" class="dm-tog" aria-pressed="${!!st[id]}" aria-label="${n}: ${st[id] ? 'увімкнено' : 'вимкнено'}"><i></i></button><span class="dm-n">${n}</span><span class="dm-c">${c}</span>
            ${wp.mode === 'lockout' ? `<div class="dm-act"><button type="button" class="chip sm v">Перевірити</button><button type="button" class="chip sm l">${lock[id] ? 'Зняти' : 'Блокувати'}</button></div>` : ''}${lock[id] ? '<em class="tag">Не вмикати!</em>' : ''}</div>`);
          m.querySelector('.dm-tog').addEventListener('click', () => { if (lock[id]) { out.innerHTML = '<p class="err">Група заблокована: спершу зняти блокування.</p>'; MZ.sfx && MZ.sfx('bad'); return; } st[id] = st[id] ? 0 : 1; ver[id] = false; MZ.sfx && MZ.sfx('click'); draw(); });
          if (wp.mode === 'lockout') {
            m.querySelector('.v').addEventListener('click', () => { ver[id] = !st[id]; out.innerHTML = st[id] ? `<p class="err">⚠ «${n}»: є напруга! Група ввімкнена.</p>` : `<p class="ok">✓ «${n}»: двополюсний покажчик — напруги немає між L–N, L–PE, N–PE.</p>`; ctx.changed(); });
            m.querySelector('.l').addEventListener('click', () => { if (st[id] && !lock[id]) { out.innerHTML = '<p class="err">Спершу вимкни групу.</p>'; return; } lock[id] = !lock[id]; draw(); });
          }
          mods.appendChild(m);
        });
        ctx.changed();
      }
      draw();
      return { check(g) {
        const id = g.lockout; const n = G.find(x => x[0] === id)[1];
        const ok = !st[id] && lock[id] && ver[id];
        return { ok, msg: ok ? `«${n}» знеструмлено, заблоковано й перевірено.` : `Для «${n}» потрібно: вимкнути, заблокувати й перевірити відсутність напруги.` + (st.g1 + st.g3 + st.g4 < 3 ? '' : '') };
      } };
    }
  });

  /* ===== 7. Конструктор щитка: автомат, кабель, навантаження, КЗ, селективність, кімната ===== */
  W.register('breaker', {
    title: 'Конструктор щитка', desc: 'Групи → автомати → перевантаження і КЗ', lab: true,
    mount(el, wp, ctx) {
      const mode = wp.room ? 'room' : wp.selectivity ? 'sel' : 'one';
      const mkLine = (n, ib, s, inn, cv, rcd) => ({ n, Ib: ib, S: s, In: inn, cv, rcd: !!rcd, trip: '' });
      let lines = mode === 'room' ? [mkLine('Світло', 1, 1.5, 16, 'C'), mkLine('Розетки', 10, 1.5, 25, 'C'), mkLine('Кондиціонер', 6, 1.5, 10, 'C')] : [mkLine('Лінія', wp.load || 10, wp.cable || 2.5, wp.selectivity ? 16 : 25, 'C')];
      let main = { In: 16, cv: 'C' }, Ik = 400;
      el.innerHTML = `<div class="brk"></div><div class="wg-out" aria-live="polite"></div>` + U.note('Допустимий струм — ПУЕ табл. 1.3.4 (мідь, трижильний провід у трубі; консервативно, для кабелів ВВГ у повітрі — табл. 1.3.6). Модель навчальна; остаточно — за проєктом і нормами.');
      const box = el.querySelector('.brk'), out = el.querySelector('.wg-out');
      function thermal(L) {
        const r = L.Ib / L.In;
        if (r <= 1) return ['ok', 'Не вимикає: струм у межах номіналу.'];
        if (r <= 1.13) return ['ok', 'До 1,13·In автомат не вимикається.'];
        if (r <= 1.45) return ['warn', 'Перевантаження між 1,13 і 1,45·In: може вимкнути, а може й ні — час не нормується. Кабель тим часом гріється.'];
        return ['bad', `Перевантаження ${U.f(r, 2)}·In: тепловий розчіплювач вимкне — тим швидше, чим більший струм.`];
      }
      function lineCard(L, i) {
        const Iz = MZ.IZ('cu', 'pipe', L.S);
        const c = U.h(`<div class="brk-line"><div class="bl-h"><b>${L.n}</b><span class="bl-iz">кабель: Iдоп = ${Iz} А</span></div><div class="bl-c"></div><div class="bl-st"></div></div>`);
        const cc = c.querySelector('.bl-c');
        const sS = U.seg({ label: 'Кабель, мм²', value: L.S, items: [[1.5, '1,5'], [2.5, '2,5'], [4, '4'], [6, '6']], on: v => { L.S = +v; render(); } });
        const sI = U.seg({ label: 'Автомат, А', value: L.In, items: [6, 10, 16, 20, 25, 32].map(x => [x, String(x)]), on: v => { L.In = +v; render(); } });
        const sC = U.seg({ label: 'Характеристика', value: L.cv, items: [['B', 'B'], ['C', 'C']], on: v => { L.cv = v; render(); } });
        if (!(wp.lockCable && mode === 'one')) cc.append(sS.el);
        cc.append(sI.el, sC.el);
        if (mode === 'room' && i === 1 || mode === 'room') { const sR = U.seg({ label: 'ПЗВ 30 мА', value: L.rcd ? 1 : 0, items: [[0, 'Ні'], [1, 'Так']], on: v => { L.rcd = v == 1; render(); } }); cc.append(sR.el); }
        if (!wp.lockLoad && mode !== 'room') { const sl = U.slider({ label: 'Навантаження Ib', min: 0, max: 50, step: 1, value: L.Ib, unit: 'А', on: v => { L.Ib = v; status(); } }); cc.append(sl.el); }
        else cc.append(U.h(`<div class="stat"><span>Навантаження Ib</span><b>${L.Ib} А</b></div>`));
        return c;
      }
      function render() {
        box.innerHTML = '';
        if (mode === 'sel') {
          const m = U.h(`<div class="brk-line main"><div class="bl-h"><b>Ввідний автомат</b></div><div class="bl-c"></div></div>`);
          m.querySelector('.bl-c').append(U.seg({ label: 'Номінал, А', value: main.In, items: [16, 25, 32, 40, 50, 63].map(x => [x, String(x)]), on: v => { main.In = +v; render(); } }).el, U.seg({ label: 'Характеристика', value: main.cv, items: [['B', 'B'], ['C', 'C']], on: v => { main.cv = v; render(); } }).el);
          box.append(m);
        }
        lines.forEach((L, i) => box.append(lineCard(L, i)));
        const act = U.h(`<div class="row gap"><button type="button" class="btn sm kz">Коротке замикання</button>${mode !== 'room' ? '<button type="button" class="btn sm ghost ov">Перевантаження ×1,6</button>' : ''}</div>`);
        if (mode === 'sel') act.prepend(U.slider({ label: 'Струм КЗ', min: 50, max: 1500, step: 10, value: Ik, unit: 'А', on: v => { Ik = v; } }).el);
        act.querySelector('.kz').addEventListener('click', () => kz());
        const ov = act.querySelector('.ov'); if (ov) ov.addEventListener('click', () => { lines[0].Ib = Math.round(lines[0].In * 1.6); render(); });
        box.append(act);
        status();
      }
      function kz() {
        MZ.sfx && MZ.sfx('zap'); MZ.vib && MZ.vib([40, 30, 80]);
        el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
        const L = lines[0]; const ik = mode === 'sel' ? Ik : 250;
        const [lo, hi] = MAG[L.cv]; const gl = ik >= hi * L.In ? 'миттєво' : ik >= lo * L.In ? 'може миттєво' : 'НЕ миттєво (лише тепловий, повільно)';
        let msg = `<p><b>КЗ ${ik} А</b> у лінії «${L.n}»: автомат ${L.cv}${L.In} (миттєво від ${lo * L.In}–${hi * L.In} А) — вимикає ${gl}.</p>`;
        if (mode === 'sel') {
          const [ml, mh] = MAG[main.cv]; const mt = ik >= mh * main.In ? 'теж вимкнеться' : ik >= ml * main.In ? 'може теж вимкнутись' : 'лишиться ввімкненим';
          const sel = ik < ml * main.In && ik >= hi * L.In;
          msg += `<p>Ввідний ${main.cv}${main.In} (миттєво від ${ml * main.In} А) ${mt}.</p><p class="${sel ? 'ok' : 'err'}">${sel ? '✓ Селективно: вимкнулась тільки група.' : '⚠ Без селективності на цьому струмі.'}</p>`;
          msg += `<p class="wg-note">Межа селективності в цій моделі: до ${ml * main.In} А. Точні значення — у таблицях виробника.</p>`;
        } else if (ik < lo * L.In) msg += '<p class="err">⚠ Струм КЗ замалий для миттєвого спрацювання — лінія довго під аварійним струмом.</p>';
        out.innerHTML = msg;
      }
      let verdict = { proper: false, roomOk: false, selective: false };
      function status() {
        let html = '', allOk = true;
        lines.forEach(L => {
          const Iz = MZ.IZ('cu', 'pipe', L.S);
          const a = L.Ib <= L.In, b = L.In <= Iz;
          const [tz, tt] = thermal(L);
          const T = 25 + 40 * Math.pow(L.Ib / Iz, 2);
          html += `<div class="bl-res"><b>${L.n}:</b> <span class="${a ? 'ok' : 'err'}">${a ? '✓' : '✗'} Ib ${L.Ib} ≤ In ${L.In}</span> · <span class="${b ? 'ok' : 'err'}">${b ? '✓' : '✗'} In ${L.In} ≤ Iz ${Iz}</span>
            <div class="t-${tz}">${tt}</div><div class="${T > 65 ? 'err' : ''}">Температура жили ≈ ${U.f(T, 0)} °C${T > 65 ? ' — вище допустимих 65 °C' : ''}</div>${!b ? '<div class="err">Кабель перегріється раніше, ніж спрацює автомат.</div>' : ''}${!a ? '<div class="err">Автомат вибиватиме від звичайного навантаження.</div>' : ''}</div>`;
          if (!(a && b)) allOk = false;
        });
        if (mode === 'room') {
          const r = lines[1].rcd; if (!r) html += '<p class="err">Розеткова група має бути під ПЗВ 30 мА.</p>';
          const light = lines[0]; if (light.S !== 1.5 && light.In > 10) {} // допускається
          verdict.roomOk = allOk && r;
        }
        verdict.proper = allOk;
        if (mode === 'sel') { const L = lines[0]; verdict.selective = main.In > L.In && MAG[main.cv][0] * main.In > MAG[L.cv][1] * L.In; html += `<p>${verdict.selective ? '✓ Ввідний помітно «грубіший» за груповий.' : 'Підбери ввідний так, щоб його поріг миттєвого спрацювання був вищим за поріг групового.'}</p>`; }
        out.innerHTML = html; ctx.changed();
      }
      render();
      return { check(g) {
        if (g.proper) return { ok: verdict.proper, msg: verdict.proper ? 'Ib ≤ In ≤ Iz виконано: лінія не перегріється і не вибиватиме.' : 'Потрібно: навантаження ≤ номінал автомата ≤ допустимий струм кабелю.' };
        if (g.roomOk) return { ok: verdict.roomOk, msg: verdict.roomOk ? 'Кімнату сплановано правильно.' : 'Перевір кожну групу: Ib ≤ In ≤ Iz, і ПЗВ 30 мА на розетках.' };
        if (g.selective) return { ok: verdict.selective, msg: verdict.selective ? 'Селективність є.' : 'Збільш номінал ввідного або зменш груповий.' };
        return { ok: true };
      } };
    }
  });

  /* ===== 8. ПЗВ ===== */
  W.register('rcd', {
    title: 'ПЗВ: струм витоку', desc: 'Витік → спрацювання при 30 мА; кнопка «Т»', lab: true,
    mount(el, wp, ctx) {
      let idn = 100, leak = 0, tripped = false, tested = false;
      const thr = () => idn * 0.75; // реальний поріг — між 0,5 і 1,0 IΔn
      el.innerHTML = `<svg viewBox="0 0 340 160" class="sim-svg rcd-svg"></svg><div class="wg-ctrls"></div><div class="row gap"><button type="button" class="btn sm tbtn">Кнопка «Т»</button><button type="button" class="btn sm ghost rbtn">Увімкнути ПЗВ</button></div><div class="wg-out" aria-live="polite"></div>`;
      const svg = el.querySelector('svg'), out = el.querySelector('.wg-out'), ctr = el.querySelector('.wg-ctrls');
      const sI = U.seg({ label: 'IΔn ПЗВ', value: idn, items: [[10, '10 мА'], [30, '30 мА'], [100, '100 мА'], [300, '300 мА']], on: v => { idn = +v; tripped = false; tested = false; upd(); } });
      const sL = U.slider({ label: 'Струм витоку (пошкоджена ізоляція)', min: 0, max: 350, step: 1, value: 0, unit: 'мА', on: v => { leak = v; upd(); } });
      ctr.append(sI.el, sL.el);
      el.querySelector('.tbtn').addEventListener('click', () => { if (tripped) { out.innerHTML = '<p>ПЗВ уже вимкнений. Увімкни його.</p>'; return; } tripped = true; tested = true; MZ.sfx && MZ.sfx('zap'); draw('Кнопка «Т» створила штучний витік — ПЗВ вимкнувся. Механізм справний.'); });
      el.querySelector('.rbtn').addEventListener('click', () => { if (leak >= thr()) { out.innerHTML = '<p class="err">Витік не усунено — ПЗВ вимкнеться знову. Спершу усунь причину.</p>'; MZ.sfx && MZ.sfx('bad'); return; } tripped = false; upd(); });
      function draw(msg) {
        const IL = 8, IN = tripped ? 0 : Math.max(0, IL - leak / 1000);
        svg.innerHTML = `<rect x="20" y="30" width="80" height="100" rx="10" class="${tripped ? 'f-mut' : 'f-ink'}"/><text x="60" y="56" text-anchor="middle" class="t-s t-inv">ПЗВ</text><text x="60" y="76" text-anchor="middle" class="t-xs t-inv">${idn} мА</text><rect x="44" y="88" width="32" height="20" rx="4" class="${tripped ? 'f-surf' : 'f-acc'}"/><text x="60" y="124" text-anchor="middle" class="t-xs t-inv">${tripped ? 'вимк.' : 'увімк.'}</text>
          ${U.wire('M100 50 H250', tripped ? 'X' : 'L')}${U.wire('M100 110 H250', 'N')}
          <text x="170" y="44" text-anchor="middle" class="t-xs">L: ${tripped ? 0 : U.f(IL, 2)} А →</text><text x="170" y="104" text-anchor="middle" class="t-xs">← N: ${tripped ? 0 : U.f(IN, 3)} А</text>
          <rect x="250" y="34" width="70" height="92" rx="8" class="f-surf s-ink"/><text x="285" y="60" text-anchor="middle" class="t-xs">пральна</text><text x="285" y="74" text-anchor="middle" class="t-xs">машина</text>
          ${leak > 0 && !tripped ? U.wire('M285 126 V150', 'PE') + `<text x="292" y="148" class="t-xs" fill="var(--bad)">витік ${leak} мА</text>` : ''}`;
        if (msg) out.innerHTML = `<p>${msg}</p>`;
      }
      function upd() {
        if (!tripped && leak >= thr()) { tripped = true; MZ.sfx && MZ.sfx('zap'); MZ.vib && MZ.vib(60);
          const r = leak / idn; const tmax = r >= 5 ? 40 : r >= 2 ? 150 : 300;
          draw(`<b>ПЗВ спрацював</b> при витоку ${leak} мА. За EN 61008 загальний тип при такому струмі має вимкнути не довше ніж за ${tmax} мс.`); }
        else draw(tripped ? 'ПЗВ вимкнений.' : leak > 0 ? `Витік ${leak} мА — менше порогу. ${leak < idn / 2 ? 'До половини IΔn ПЗВ не вимикається.' : 'Зона між 0,5 і 1,0 IΔn — може спрацювати.'}` : 'Струм у L і N однаковий — витоку немає.');
        ctx.changed();
      }
      upd();
      return { check(g) { const ok = idn === g.idn && tested; return { ok, msg: ok ? 'ПЗВ 30 мА перевірено кнопкою «Т».' : (idn !== g.idn ? 'Для захисту людей потрібен ПЗВ 30 мА.' : 'Натисни кнопку «Т», щоб перевірити механізм.') }; } };
    }
  });

  /* ===== 9. Нагрів кабелю ===== */
  W.register('heat', {
    title: 'Нагрів кабелю', desc: 'Струм × переріз × матеріал → температура', lab: true,
    mount(el, wp, ctx) {
      let I = wp.I || 16, S = 1.5, mat = 'cu', lay = 'pipe', Rc = 0.02;
      el.innerHTML = `<div class="heat-vis"><svg viewBox="0 0 340 90" class="sim-svg"><rect x="10" y="30" width="250" height="30" rx="15" class="cable-body"/><rect class="cable-core" x="20" y="38" width="230" height="14" rx="7"/>${wp.contact ? '<circle class="joint" cx="135" cy="45" r="14"/>' : ''}</svg><div class="thermo"><i></i><b></b></div></div><div class="wg-ctrls"></div><div class="wg-out" aria-live="polite"></div>` + U.note('Модель спрощена: T ≈ 25 °C + 40·(I/Iдоп)². Iдоп — ПУЕ: провід у трубі — табл. 1.3.4/1.3.5, кабель у повітрі — табл. 1.3.6/1.3.7 (мідь/алюміній); жила +65 °C, повітря +25 °C. Остаточно — за проєктом.');
      const ctr = el.querySelector('.wg-ctrls'), out = el.querySelector('.wg-out');
      const sI = U.slider({ label: 'Струм I', min: 0, max: 60, step: 1, value: I, unit: 'А', disabled: !!wp.lockI, on: v => { I = v; upd(); } });
      const sS = U.seg({ label: 'Переріз, мм²', value: S, items: [[1.5, '1,5'], [2.5, '2,5'], [4, '4'], [6, '6'], [10, '10']], on: v => { S = +v; upd(); } });
      const sM = U.seg({ label: 'Матеріал', value: mat, items: [['cu', 'Мідь'], ['al', 'Алюміній']], on: v => { mat = v; if (mat === 'al' && S === 1.5) { S = 2.5; sS.set(2.5); } sS.disable(1.5, mat === 'al'); upd(); } });
      const sL = U.seg({ label: 'Прокладка', value: lay, items: [['pipe', 'Трижильний провід у трубі'], ['open', 'Трижильний кабель у повітрі']], on: v => { lay = v; upd(); } });
      ctr.append(sI.el, sS.el, sM.el, sL.el);
      if (wp.contact) ctr.append(U.slider({ label: 'Перехідний опір контакту', min: 0, max: 0.2, step: 0.005, value: Rc, unit: 'Ом', fmt: v => U.f(v, 3), on: v => { Rc = v; upd(); } }).el);
      let T = 25;
      function upd() {
        const Iz = MZ.IZ(mat, lay, S); T = 25 + 40 * Math.pow(I / Iz, 2);
        const z = T <= 65 ? 'ok' : T <= 90 ? 'warn' : 'bad';
        const th = el.querySelector('.thermo'); th.querySelector('i').style.height = U.clamp((T - 20) / 100 * 100, 4, 100) + '%'; th.className = 'thermo z-' + z; th.querySelector('b').textContent = U.f(T, 0) + ' °C';
        el.querySelector('.cable-core').setAttribute('class', 'cable-core h-' + z);
        let html = `<div class="stats3"><div class="stat"><span>Допустимий струм</span><b>${Iz} А</b></div><div class="stat"><span>Навантаження</span><b>${U.f(I / Iz * 100, 0)} %</b></div></div><p class="${z === 'ok' ? 'ok' : 'err'}">${z === 'ok' ? '✓ У межах допустимого (до 65 °C).' : z === 'warn' ? '⚠ Перевищено допустиму температуру жили.' : '⛔ Небезпечно: ізоляція старіє і може пошкодитися.'}</p>`;
        if (wp.contact) { const P = I * I * Rc; html += `<div class="stat"><span>Нагрів у з’єднанні P = I²·R</span><b class="${P > 5 ? 'z-bad' : ''}">${U.f(P, 1)} Вт</b></div>`; const j = el.querySelector('.joint'); if (j) j.setAttribute('class', 'joint ' + (P > 10 ? 'h-bad' : P > 3 ? 'h-warn' : 'h-ok')); }
        out.innerHTML = html; ctx.changed();
      }
      upd();
      return { check(g) { const ok = T <= 65 && (!wp.lockI || mat === 'cu'); return { ok, msg: ok ? 'Кабель у нормі.' : 'Температура вища за 65 °C — збільш переріз.' }; } };
    }
  });

  /* ===== 10. Падіння напруги ===== */
  W.register('vdrop', {
    title: 'Падіння напруги', desc: 'Довжина × переріз × струм', lab: true,
    mount(el, wp, ctx) {
      let L = wp.L || 30, I = wp.I || 16, S = 1.5, mat = 'cu';
      el.innerHTML = `<svg viewBox="0 0 340 90" class="sim-svg"><rect x="8" y="24" width="56" height="44" rx="8" class="f-ink"/><text x="36" y="51" text-anchor="middle" class="t-xs t-inv">230 В</text><line class="vd-line" x1="64" y1="46" x2="280" y2="46" stroke-width="8" stroke="var(--w-l)"/><circle class="vd-glow" cx="300" cy="46" r="30" fill="var(--acc)"/><circle cx="300" cy="46" r="16" class="f-surf s-ink" stroke-width="3"/><text class="vd-end" x="300" y="86" text-anchor="middle"></text><text class="vd-len" x="170" y="18" text-anchor="middle" class="t-xs"></text></svg><div class="wg-ctrls"></div><div class="wg-out" aria-live="polite"></div>` + U.note('ΔU = 2·ρ·L·I/S; ρ для нагрітої жили (дод. G): мідь 0,0225, алюміній 0,036 Ом·мм²/м — у 1,25 раза більше, ніж при 20 °C. Орієнтир — дод. G IEC/HD 60364-5-52: ~3 % світло, ~5 % інше.');
      const ctr = el.querySelector('.wg-ctrls'), out = el.querySelector('.wg-out');
      if (!wp.lock) ctr.append(U.slider({ label: 'Довжина лінії L', min: 1, max: 120, step: 1, value: L, unit: 'м', on: v => { L = v; upd(); } }).el, U.slider({ label: 'Струм I', min: 1, max: 32, step: 1, value: I, unit: 'А', on: v => { I = v; upd(); } }).el);
      else ctr.append(U.h(`<div class="stats3"><div class="stat"><span>Довжина</span><b>${L} м</b></div><div class="stat"><span>Струм</span><b>${I} А</b></div></div>`));
      const sS = U.seg({ label: 'Переріз, мм²', value: S, items: [[1.5, '1,5'], [2.5, '2,5'], [4, '4'], [6, '6'], [10, '10']], on: v => { S = +v; upd(); } });
      ctr.append(sS.el, U.seg({ label: 'Матеріал', value: mat, items: [['cu', 'Мідь'], ['al', 'Алюміній']], on: v => { mat = v; upd(); } }).el);
      let pct = 0;
      function upd() {
        const rho = mat === 'al' ? 0.036 : 0.0225; const dU = 2 * rho * L * I / S; pct = dU / 230 * 100;
        el.querySelector('.vd-end').textContent = U.f(230 - dU, 1) + ' В'; el.querySelector('.vd-end').setAttribute('class', 'vd-end t-s');
        el.querySelector('.vd-len').textContent = L + ' м';
        el.querySelector('.vd-line').setAttribute('x2', 64 + Math.min(216, 60 + L * 1.6));
        el.querySelector('.vd-glow').setAttribute('opacity', U.clamp(0.6 - pct / 20, 0.05, 0.6));
        const z = pct <= 3 ? 'ok' : pct <= 5 ? 'warn' : 'bad';
        out.innerHTML = `<div class="stats3"><div class="stat"><span>Втрата ΔU</span><b>${U.f(dU, 1)} В</b></div><div class="stat"><span>У відсотках</span><b class="z-${z}">${U.f(pct, 1)} %</b></div></div><p>${z === 'ok' ? '✓ Підходить і для освітлення (≤ ~3 %).' : z === 'warn' ? 'Для розеток прийнятно (≤ ~5 %), для освітлення — забагато.' : '⚠ Більше ~5 % — збільш переріз або скороти лінію.'}</p>`;
        ctx.changed();
      }
      upd();
      return { check(g) { const ok = pct <= g.pctMax; return { ok, msg: ok ? `Падіння ${U.f(pct, 1)} % — в межах.` : `Зараз ${U.f(pct, 1)} %. Потрібно ≤ ${g.pctMax} %.` }; } };
    }
  });

  /* ===== 12. Знайди помилку ===== */
  const FAULTS = [
    { q: 'Лампа з вимикачем', svg: () => MZ.scenes.lampWrong(), bad: 'n', ok: { l: 'Фаза йде прямо на лампу — тут саме це і є проблемою? Ні: подивись, що розриває вимикач.', pe: 'PE під’єднано правильно.', lamp: 'Лампа в порядку.' }, why: 'Вимикач у розриві нейтралі: патрон лишається під фазою.' },
    { q: 'Щиток квартири', svg: () => `<svg viewBox="0 0 340 170" class="scene">${[['a', 'Світло', 'B10', '3×1,5'], ['b', 'Розетки', 'C25', '3×1,5'], ['c', 'Бойлер', 'C16', '3×2,5']].map((r, i) => `<g data-hot="${r[0]}" class="hot-el"><rect x="${20 + i * 106}" y="20" width="90" height="120" rx="10" class="f-surf s-ink"/><rect x="${45 + i * 106}" y="34" width="40" height="50" rx="5" class="f-ink"/><text x="${65 + i * 106}" y="64" text-anchor="middle" class="t-s t-inv">${r[2]}</text><text x="${65 + i * 106}" y="106" text-anchor="middle" class="t-xs">${r[1]}</text><text x="${65 + i * 106}" y="124" text-anchor="middle" class="t-xs">${r[3]}</text></g>`).join('')}</svg>`, bad: 'b', ok: { a: 'B10 на 1,5 мм² — типова практика.', c: 'C16 на 2,5 мм² — нормально.' }, why: 'C25 на кабелі 1,5 мм²: допустимий струм кабелю (15 А) менший за номінал автомата.' },
    { q: 'Підключення розетки', svg: () => `<svg viewBox="0 0 340 170" class="scene"><rect x="200" y="30" width="110" height="110" rx="20" class="f-surf s-ink"/><text x="255" y="160" text-anchor="middle" class="t-xs">розетка</text><g data-hot="a" class="hot-el">${U.wire('M20 50 H230', 'PE')}<text x="24" y="42" class="t-xs">до клеми L</text></g><g data-hot="b" class="hot-el">${U.wire('M20 90 H280', 'N')}<text x="24" y="82" class="t-xs">до клеми N</text></g><g data-hot="c" class="hot-el">${U.wire('M20 130 H255 V120', 'L')}<text x="24" y="122" class="t-xs">до скоби PE</text></g></svg>`, bad: 'a', ok: { b: 'Синій на N — правильно.', c: 'Тут теж помилка, але головна — жовто-зелений дріт на фазі.' }, why: 'Жовто-зелений провідник використано як фазу. Цей колір — тільки для PE.' },
    { q: 'Генератор у дачному будинку', svg: () => `<svg viewBox="0 0 340 170" class="scene"><g data-hot="a" class="hot-el"><rect x="20" y="60" width="80" height="60" rx="8" class="f-acc s-ink"/><text x="60" y="95" text-anchor="middle" class="t-xs">генератор</text></g><g data-hot="b" class="hot-el">${U.wire('M100 90 C150 90 150 120 200 120', 'X')}<rect x="150" y="96" width="34" height="16" rx="4" class="f-ink"/><text x="167" y="140" text-anchor="middle" class="t-xs">«вилка-вилка»</text></g><g data-hot="c" class="hot-el"><rect x="200" y="40" width="110" height="100" rx="10" class="f-surf s-ink"/><text x="255" y="94" text-anchor="middle" class="t-xs">розетка будинку</text></g></svg>`, bad: 'b', ok: { a: 'Генератор надворі — це правильно.', c: 'Розетка сама по собі не винна.' }, why: 'Шнур «вилка-вилка» заборонений: зворотне живлення мережі. Тільки рубильник або АВР.' },
    { q: 'Розподільча коробка', svg: () => `<svg viewBox="0 0 340 170" class="scene"><circle cx="170" cy="85" r="74" class="f-surf s-ink"/><g data-hot="a" class="hot-el"><rect x="110" y="40" width="40" height="24" rx="5" class="f-acc s-ink"/><text x="130" y="80" text-anchor="middle" class="t-xs">клемник</text></g><g data-hot="b" class="hot-el"><path d="M190 100 q10 -20 20 0 q10 -20 20 0" class="f-none" stroke="var(--w-l)" stroke-width="6"/><text x="210" y="130" text-anchor="middle" class="t-xs">скрутка</text></g><g data-hot="c" class="hot-el"><rect x="100" y="100" width="50" height="16" rx="8" class="f-ink"/><text x="125" y="135" text-anchor="middle" class="t-xs">гільза</text></g></svg>`, bad: 'b', ok: { a: 'Клемник — допустимий спосіб.', c: 'Опресована гільза — допустимий спосіб.' }, why: 'Скрутка: великий перехідний опір і нагрів. ПУЕ її не передбачає.' }
  ];
  W.register('faults', {
    title: 'Знайди помилку на схемі', desc: '5 схем, у кожній одна помилка', lab: true,
    mount(el, wp, ctx) {
      let i = 0, solved = 0;
      const order = FAULTS.slice().sort(() => Math.random() - 0.5);
      el.innerHTML = `<div class="fl-h"><b class="fl-q"></b><span class="fl-n"></span></div><div class="fl-s"></div><div class="wg-out" aria-live="polite"></div>`;
      const out = el.querySelector('.wg-out');
      function show() {
        const f = order[i % order.length];
        el.querySelector('.fl-q').textContent = f.q; el.querySelector('.fl-n').textContent = `розв’язано ${solved}`;
        el.querySelector('.fl-s').innerHTML = f.svg(); out.textContent = 'Торкнись елемента з помилкою.';
        el.querySelectorAll('.fl-s [data-hot]').forEach(g => g.addEventListener('click', () => {
          if (g.dataset.hot === f.bad) {
            g.classList.add('found'); solved++; MZ.sfx && MZ.sfx('good'); out.innerHTML = `<p class="ok">✓ ${f.why}</p><button type="button" class="btn sm nx">Наступна схема</button>`;
            out.querySelector('.nx').addEventListener('click', () => { i++; show(); }); ctx.changed();
          } else { g.classList.remove('shake'); void g.getBoundingClientRect(); g.classList.add('shake'); MZ.sfx && MZ.sfx('bad'); out.textContent = f.ok[g.dataset.hot] || 'Тут усе гаразд. Шукай далі.'; }
        }));
      }
      show();
      return { check(g) { const ok = solved >= g.solved; return { ok, msg: ok ? `Знайдено ${solved} помилок.` : `Знайдено ${solved} з ${g.solved}.` }; } };
    }
  });

  /* ===== 13. Калькулятор автономії ===== */
  const AUT = [['Роутер', 15, 0, 1], ['LED-світло', 40, 0, 1], ['Газовий котел (насос, автоматика)', 120, 1, 1], ['Холодильник', 150, 1, 0], ['Ноутбук', 60, 0, 0], ['Телевізор', 100, 0, 0], ['Насос свердловини', 750, 1, 0], ['Мікрохвильовка', 1000, 0, 0], ['Чайник', 2000, 0, 0]];
  W.register('autonomy', {
    title: 'Калькулятор автономії', desc: 'Прилади → потужність → генератор / інвертор і АКБ → години', lab: true,
    mount(el, wp, ctx) {
      const st = AUT.map(a => ({ n: a[0], w: a[1], m: !!a[2], on: !!a[3] }));
      let V = 12, Ah = 100, chem = 'lfp';
      el.innerHTML = `<div class="appl"></div><div class="wg-ctrls"></div><div class="wg-out" aria-live="polite"></div>` + U.note('Орієнтири: корисна ємність LiFePO4 ~85 %, свинцево-кислотних ~50 %; ККД інвертора ~90 %; запас потужності 25 %. Пуск двигунів умовно ×3 — дивись паспорт приладу.');
      const list = el.querySelector('.appl'), ctr = el.querySelector('.wg-ctrls'), out = el.querySelector('.wg-out');
      st.forEach(a => { const r = U.h(`<div class="appl-row"><label class="chk"><input type="checkbox" ${a.on ? 'checked' : ''}><span>${a.n}<small>${a.w} Вт${a.m ? ' · двигун' : ''}</small></span></label></div>`); r.querySelector('input').addEventListener('change', e => { a.on = e.target.checked; upd(); }); list.appendChild(r); });
      ctr.append(U.seg({ label: 'Тип АКБ', value: chem, items: [['lfp', 'LiFePO4'], ['pb', 'Свинцево-кислотна']], on: v => { chem = v; upd(); } }).el,
        U.seg({ label: 'Напруга АКБ', value: V, items: [[12, '12 В'], [24, '24 В'], [48, '48 В']], on: v => { V = +v; upd(); } }).el,
        U.slider({ label: 'Ємність', min: 50, max: 400, step: 10, value: Ah, unit: 'А·год', on: v => { Ah = v; upd(); } }).el);
      let hours = 0;
      function upd() {
        const P = st.reduce((s, a) => s + (a.on ? a.w : 0), 0);
        const surge = st.reduce((m, a) => Math.max(m, a.on && a.m ? a.w * 2 : 0), 0);
        const need = (P + surge) * 1.25;
        const wh = V * Ah, use = wh * (chem === 'lfp' ? 0.85 : 0.5) * 0.9; hours = P ? use / P : 0;
        out.innerHTML = `<div class="stats3"><div class="stat"><span>Одночасно</span><b>${U.f(P, 0)} Вт</b></div><div class="stat"><span>Генератор / інвертор від</span><b>${U.f(need / 1000, 1)} кВт</b></div><div class="stat"><span>АКБ</span><b>${U.f(wh / 1000, 2)} кВт·год</b></div><div class="stat"><span>Час роботи</span><b class="${hours >= 8 ? 'z-ok' : ''}">${P ? U.f(hours, 1) + ' год' : '—'}</b></div></div>`;
        ctx.changed();
      }
      upd();
      return { check(g) { const need = ['Роутер', 'LED-світло', 'Газовий котел (насос, автоматика)'].every(n => st.find(a => a.n === n).on); const ok = need && hours >= g.hours; return { ok, msg: !need ? 'Увімкни роутер, світло й котел.' : ok ? `${U.f(hours, 1)} год — вистачить.` : `Лише ${U.f(hours, 1)} год. Збільш ємність або напругу АКБ.` }; } };
    }
  });

  /* ===== 14. Перемикач резерву ===== */
  W.register('ats', {
    title: 'Схема перемикача резерву', desc: 'Правильне і неправильне (зворотне живлення) підключення', lab: true,
    mount(el, wp, ctx) {
      let how = 'ok', grid = false, gen = false, pos = 'grid', mainCb = true;
      el.innerHTML = `<div class="wg-ctrls"></div><svg viewBox="0 0 340 190" class="sim-svg ats-svg"></svg><div class="wg-out" aria-live="polite"></div>`;
      const ctr = el.querySelector('.wg-ctrls'), svg = el.querySelector('svg'), out = el.querySelector('.wg-out');
      const sHow = U.seg({ label: 'Підключення', value: how, items: [['ok', 'Рубильник'], ['bad', '«Вилка-вилка»']], on: v => { how = v; draw(); } });
      const sG = U.seg({ label: 'Мережа', value: grid ? 1 : 0, items: [[1, 'Є'], [0, 'Немає']], on: v => { grid = v == 1; draw(); } });
      const sGen = U.seg({ label: 'Генератор', value: 0, items: [[0, 'Вимк.'], [1, 'Увімк.']], on: v => { gen = v == 1; draw(); } });
      const sP = U.seg({ label: 'Рубильник', value: pos, items: [['grid', 'Мережа'], ['0', '0'], ['gen', 'Генератор']], on: v => { pos = v; draw(); } });
      const sM = U.seg({ label: 'Ввідний автомат', value: 1, items: [[1, 'Увімк.'], [0, 'Вимк.']], on: v => { mainCb = v == 1; draw(); } });
      ctr.append(sHow.el, sG.el, sGen.el);
      const extra = U.h('<div></div>'); ctr.append(extra);
      let backfeed = false, housePow = false;
      function draw() {
        extra.innerHTML = ''; extra.append(how === 'ok' ? sP.el : sM.el);
        if (how === 'ok') { housePow = (pos === 'grid' && grid) || (pos === 'gen' && gen); backfeed = false; }
        else { housePow = (mainCb && grid) || gen; backfeed = gen && mainCb; }
        const streetLive = grid || backfeed;
        let s = `<line x1="10" y1="40" x2="110" y2="40" stroke-width="6" class="${streetLive ? (backfeed ? 's-bad pulse' : 's-acc') : 's-mut'}"/><text x="12" y="28" class="t-xs">вулична лінія</text>
          <g transform="translate(36 52)"><circle cx="10" cy="8" r="7" class="${backfeed ? 'f-bad' : 'f-ink'}"/><rect x="3" y="16" width="14" height="22" rx="4" class="${backfeed ? 'f-bad' : 'f-ink'}"/><rect x="0" y="2" width="20" height="5" rx="2" class="f-acc"/></g><text x="12" y="108" class="t-xs">бригада</text>
          <rect x="110" y="26" width="40" height="30" rx="5" class="f-surf s-ink"/><text x="130" y="45" text-anchor="middle" class="t-xs">кВт·г</text>`;
        if (how === 'ok') {
          s += `<line x1="150" y1="40" x2="186" y2="40" stroke-width="6" class="${grid ? 's-acc' : 's-mut'}"/><rect x="186" y="24" width="56" height="70" rx="8" class="f-surf s-ink"/><text x="214" y="108" text-anchor="middle" class="t-xs">рубильник</text>
            <circle cx="200" cy="40" r="4" class="f-ink"/><circle cx="200" cy="78" r="4" class="f-ink"/><circle cx="228" cy="59" r="4" class="f-ink"/>
            ${pos !== '0' ? `<line x1="228" y1="59" x2="200" y2="${pos === 'grid' ? 40 : 78}" class="s-ink" stroke-width="5"/>` : ''}
            <line x1="242" y1="59" x2="262" y2="59" stroke-width="6" class="${housePow ? 's-acc' : 's-mut'}"/>
            <rect x="100" y="140" width="70" height="40" rx="8" class="${gen ? 'f-acc' : 'f-mut'} s-ink"/><text x="135" y="164" text-anchor="middle" class="t-xs">генератор</text>
            <path d="M170 160 H200 V78" stroke-width="6" fill="none" class="${gen ? 's-acc' : 's-mut'}"/>`;
        } else {
          s += `<line x1="150" y1="40" x2="186" y2="40" stroke-width="6" class="${streetLive ? (backfeed ? 's-bad pulse' : 's-acc') : 's-mut'}"/><rect x="186" y="26" width="30" height="30" rx="5" class="${mainCb ? 'f-ink' : 'f-mut'}"/><text x="201" y="70" text-anchor="middle" class="t-xs">ввідний</text>
            <line x1="216" y1="40" x2="262" y2="40" stroke-width="6" class="${housePow ? (backfeed ? 's-bad pulse' : 's-acc') : 's-mut'}"/>
            <rect x="100" y="140" width="70" height="40" rx="8" class="${gen ? 'f-acc' : 'f-mut'} s-ink"/><text x="135" y="164" text-anchor="middle" class="t-xs">генератор</text>
            <path d="M170 160 C220 160 230 120 280 120" stroke-width="5" fill="none" class="${gen ? 's-bad' : 's-mut'}" stroke-dasharray="7 5"/><text x="226" y="150" class="t-xs">вилка-вилка</text>`;
        }
        s += `<rect x="262" y="20" width="70" height="110" rx="10" class="f-surf s-ink"/><path d="M262 40 L297 10 L332 40" class="f-none s-ink" stroke-width="3"/><text x="297" y="80" text-anchor="middle" class="t-xs">будинок</text>${housePow ? '<circle cx="297" cy="102" r="12" fill="var(--acc)"/>' : '<circle cx="297" cy="102" r="12" class="f-mut"/>'}`;
        svg.innerHTML = s;
        let msg = '';
        if (backfeed) { msg = `<p class="err">⛔ <b>Зворотне живлення!</b> Генератор живить вуличну лінію. Через трансформатор напруга зростає до рівня високовольтної лінії — бригада в смертельній небезпеці.</p>`; MZ.vib && MZ.vib([80, 40, 80]); MZ.sfx && MZ.sfx('bad'); }
        else if (how === 'bad' && gen) msg = '<p class="err">⚠ Навіть із вимкненим ввідним це заборонено: хтось увімкне автомат — і струм піде в лінію. А на штирях вилки — напруга.</p>';
        else if (how === 'ok' && gen && pos === 'gen') msg = `<p class="ok">✓ Рубильник фізично відокремив вуличну лінію. Будинок живиться від генератора.</p>`;
        else if (how === 'ok' && pos === 'gen' && !gen) msg = '<p>Рубильник на «Генератор», але генератор не запущено.</p>';
        else msg = `<p>Будинок ${housePow ? 'живиться' : 'без живлення'}.</p>`;
        out.innerHTML = msg; ctx.changed();
      }
      draw();
      return { check(g) { const ok = how === 'ok' && !grid && gen && pos === 'gen'; return { ok, msg: ok ? 'Правильно: живлення від генератора через рубильник.' : 'Обери «Рубильник», мережа — «Немає», генератор — «Увімк.», рубильник — «Генератор».' }; } };
    }
  });
})();
