// Генератор TGS (Telegram animated stickers = gzip Lottie JSON): 512×512, 60 fps, ≤ 3 с, зациклені, ≤ 64 КБ.
// Маскот «Іскра» та ефекти серії «Майстер з нуля». Без редактора: форми з SVG-шляхів, ключові кадри в коді.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = path.join(__dirname, '..', 'public', 'tgs'); fs.mkdirSync(OUT, { recursive: true });
const FR = 60;
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const C = { acc: '#FFC21A', ink: '#15191F', white: '#F4F4F0', red: '#E5484D', green: '#2FA44A', orange: '#FF7A1A', yel: '#FFD54A', grey: '#8A939C', lgrey: '#D9DDE1', blue: '#2F7DE1', vio: '#7C5CFF' };
const EZ = n => ({ i: { x: Array(n).fill(0.4), y: Array(n).fill(1) }, o: { x: Array(n).fill(0.6), y: Array(n).fill(0) } });
// Анімоване значення: keys = [[t, value]], value — число або масив
const A = keys => ({ a: 1, k: keys.map(([t, v], idx) => { const s = Array.isArray(v) ? v : [v]; const k = { t, s }; if (idx < keys.length - 1) Object.assign(k, EZ(s.length)); return k; }) });
const S = v => ({ a: 0, k: v });
const val = v => (v && v.a !== undefined) ? v : S(v);

// ---- SVG path → Lottie bezier (M, L, H, V, C, Q, Z; абсолютні) ----
function pathToShape(d) {
  const tok = d.match(/[MLHVCQZmlhvcqz]|-?\d*\.?\d+/g); let i = 0, cmd = '', x = 0, y = 0;
  const v = [], ii = [], oo = []; let closed = false;
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { x = num(); y = num(); v.push([x, y]); ii.push([0, 0]); oo.push([0, 0]); cmd = 'L'; }
    else if (cmd === 'L') { x = num(); y = num(); v.push([x, y]); ii.push([0, 0]); oo.push([0, 0]); }
    else if (cmd === 'H') { x = num(); v.push([x, y]); ii.push([0, 0]); oo.push([0, 0]); }
    else if (cmd === 'V') { y = num(); v.push([x, y]); ii.push([0, 0]); oo.push([0, 0]); }
    else if (cmd === 'C') { const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num(); oo[oo.length - 1] = [x1 - x, y1 - y]; v.push([x3, y3]); ii.push([x2 - x3, y2 - y3]); oo.push([0, 0]); x = x3; y = y3; }
    else if (cmd === 'Q') { const qx = num(), qy = num(), x3 = num(), y3 = num(); const c1 = [x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y)], c2 = [x3 + 2 / 3 * (qx - x3), y3 + 2 / 3 * (qy - y3)]; oo[oo.length - 1] = [c1[0] - x, c1[1] - y]; v.push([x3, y3]); ii.push([c2[0] - x3, c2[1] - y3]); oo.push([0, 0]); x = x3; y = y3; }
    else if (cmd === 'Z' || cmd === 'z') { closed = true; cmd = ''; }
    else i++;
  }
  // закритий шлях, що повертається в стартову точку — злити дубль
  if (closed && v.length > 1) { const a = v[0], b = v[v.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) { ii[0] = ii[ii.length - 1]; v.pop(); ii.pop(); oo.pop(); } }
  return { i: ii, o: oo, v, c: closed };
}
// ---- примітиви ----
const sh = (d, nm = 'p') => ({ ty: 'sh', nm, ks: S(pathToShape(d)) });
const shA = (keys, nm = 'p') => ({ ty: 'sh', nm, ks: { a: 1, k: keys.map(([t, d], idx) => { const k = { t, s: [pathToShape(d)] }; if (idx < keys.length - 1) Object.assign(k, { i: { x: 0.4, y: 1 }, o: { x: 0.6, y: 0 } }); return k; }) } });
const el = (cx, cy, w, h) => ({ ty: 'el', nm: 'e', p: S([cx, cy]), s: S([w, h]) });
const rc = (cx, cy, w, h, r) => ({ ty: 'rc', nm: 'r', d: 1, p: S([cx, cy]), s: S([w, h]), r: S(r) });
const fl = (c, o = 100) => ({ ty: 'fl', nm: 'f', c: S(hex(c)), o: val(o), r: 1 });
const st = (c, w, o = 100) => ({ ty: 'st', nm: 's', c: S(hex(c)), o: val(o), w: S(w), lc: 2, lj: 2 });
const tr = (o = {}) => ({ ty: 'tr', nm: 't', p: val(o.p || [0, 0]), a: val(o.a || [0, 0]), s: val(o.s || [100, 100]), r: val(o.r || 0), o: val(o.o === undefined ? 100 : o.o), sk: S(0), sa: S(0) });
const gr = (nm, items, t) => ({ ty: 'gr', nm, it: [...items, tr(t)] });
let IND = 1;
const layer = (nm, shapes, ks, op) => ({ ddd: 0, ind: IND++, ty: 4, nm, sr: 1, ao: 0, ip: 0, op, st: 0, bm: 0, shapes,
  ks: { o: val(ks.o === undefined ? 100 : ks.o), r: val(ks.r || 0), p: val(ks.p || [256, 256, 0]), a: val(ks.a || [0, 0, 0]), s: val(ks.s || [100, 100, 100]) } });
const anim = (nm, op, layers) => { IND = 1; return { tgs: 1, v: '5.5.2', fr: FR, ip: 0, op, w: 512, h: 512, nm, ddd: 0, assets: [], layers }; };

// ---- Іскра (у системі координат 120×120, як у застосунку) ----
const MOUTH = { happy: 'M48 84 C52 90 68 90 72 84', sad: 'M48 90 C52 82 68 82 72 90', o: 'M54 86 C54 80 66 80 66 86' };
function iskra(o = {}) {
  const T = o.T, mouth = o.mouthKeys ? shA(o.mouthKeys) : sh(MOUTH[o.mouth || 'happy']);
  const eyes = gr('eyes', [el(46, 66, 10, 13), el(74, 66, 10, 13), fl(C.ink),], { a: [60, 66], p: [60, 66], s: o.blink || [100, 100] });
  const shine = gr('shine', [el(47.5, 63.5, 3.6, 3.6), el(75.5, 63.5, 3.6, 3.6), fl('#FFFFFF')], {});
  const mouthG = gr('mouth', [mouth, st(C.ink, 4)], {});
  const arm = gr('arm', [sh('M98 70 C110 64 110 56 108 50'), st(C.ink, 5)], { a: [98, 70], p: [98, 70], r: o.armR || 0, o: o.arm === false ? 0 : 100 });
  const bolt = gr('bolt', [sh('M63 26 L55 37 L61 37 L57 44 L67 33 L61 33 Z'), st(C.ink, 2), fl(C.acc)], {});
  const helmet = gr('helmet', [sh('M30 40 C36 22 84 22 90 40 L94 46 L26 46 Z'), st(C.ink, 4), fl(C.white)], {});
  const body = gr('body', [sh('M60 22 C86 22 100 44 100 68 C100 92 82 108 60 108 C38 108 20 92 20 68 C20 44 34 22 60 22 Z'), st(C.ink, 4), fl(C.acc)], { a: [60, 108], p: [60, 108], s: o.bodyS || [100, 100] });
  const all = gr('iskra', [shine, eyes, mouthG, bolt, helmet, arm, body], { a: [60, 108], p: o.pos || [60, 108], r: o.rot || 0 });
  return all;
}
const SC = 3.3; // масштаб 120 → ~400 px
const iskraLayer = (op, o, extra = {}) => layer('iskra', [iskra(o)], { a: [60, 108, 0], p: extra.p || [256, 256 + 48 * SC, 0], s: [SC * 100, SC * 100, 100] }, op);

// конфеті в межах полотна
function confetti(op, t0, t1, seed = 3) {
  let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const cols = [C.acc, C.blue, C.green, C.orange, C.vio, C.red];
  const L = [];
  for (let k = 0; k < 18; k++) {
    const ang = (k / 18) * Math.PI * 2 + rnd() * 0.3, dist = 150 + rnd() * 70;
    const x = 256 + Math.cos(ang) * dist, y = 230 + Math.sin(ang) * dist * 0.9;
    const shp = k % 3 === 0 ? el(0, 0, 14, 14) : rc(0, 0, 18, 10, 2);
    L.push(layer('c' + k, [gr('g', [shp, fl(cols[k % cols.length])], {})], {
      p: A([[0, [256, 240, 0]], [t0, [256, 240, 0]], [t0 + 28, [x, y, 0]], [t1, [x, Math.min(490, y + 40), 0]], [op, [256, 240, 0]]]),
      o: A([[0, 0], [t0, 0], [t0 + 4, 100], [t1 - 12, 100], [t1, 0], [op, 0]]),
      r: A([[0, 0], [t1, (rnd() > .5 ? 1 : -1) * 360], [op, 0]]), s: S([100, 100, 100])
    }, op));
  }
  return L;
}

const SET = {};
// 1. Іскра — спокій (2 с): дихання + кліпання
SET.iskra_idle = anim('iskra_idle', 120, [iskraLayer(120, {
  arm: false, bodyS: A([[0, [100, 100]], [60, [100, 103]], [120, [100, 100]]]),
  blink: A([[0, [100, 100]], [84, [100, 100]], [90, [100, 10]], [96, [100, 100]], [120, [100, 100]]])
})]);
// 2. Іскра — радість (2 с): два стрибки + махання
SET.iskra_happy = anim('iskra_happy', 120, [iskraLayer(120, {
  pos: A([[0, [60, 108]], [18, [60, 92]], [36, [60, 108]], [54, [60, 92]], [72, [60, 108]], [120, [60, 108]]]),
  bodyS: A([[0, [100, 100]], [36, [104, 96]], [44, [100, 100]], [72, [104, 96]], [80, [100, 100]], [120, [100, 100]]]),
  armR: A([[0, 0], [15, -22], [30, 0], [45, -22], [60, 0], [75, -22], [90, 0], [120, 0]])
})]);
// 3. Іскра — засмучена (2 с): сумний рот, похитування
SET.iskra_sad = anim('iskra_sad', 120, [iskraLayer(120, {
  arm: false, mouth: 'sad', rot: A([[0, -3], [60, 3], [120, -3]]),
  bodyS: A([[0, [100, 96]], [60, [101, 94]], [120, [100, 96]]]),
  blink: A([[0, [100, 80]], [70, [100, 80]], [76, [100, 10]], [82, [100, 80]], [120, [100, 80]]])
})]);
// 4. Іскра — святкування (3 с): стрибок, конфеті, здивований → радісний рот
SET.iskra_cheer = anim('iskra_cheer', 180, [
  iskraLayer(180, {
    pos: A([[0, [60, 108]], [20, [60, 84]], [40, [60, 108]], [180, [60, 108]]]),
    mouthKeys: [[0, MOUTH.happy], [16, MOUTH.o], [40, MOUTH.happy], [180, MOUTH.happy]],
    armR: A([[0, 0], [40, 0], [55, -24], [70, 0], [85, -24], [100, 0], [180, 0]])
  }, { p: [256, 300 + 40 * SC, 0] }),
  ...confetti(180, 16, 150)
]);
// 5. Новий рівень (3 с): автомат «0 → I», хвилі світла, зірки
function star(cx, cy, r) { const p = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } return 'M' + p.map(q => q.map(n => n.toFixed(1)).join(' ')).join(' L') + ' Z'; }
SET.levelup = anim('levelup', 180, [
  layer('lever', [gr('lv', [rc(0, 0, 76, 70, 12), st(C.ink, 8), fl(C.acc)], { p: A([[0, [0, 60]], [30, [0, 60]], [44, [0, -40]], [168, [0, -40]], [180, [0, 60]]]) })], { p: [256, 270, 0] }, 180),
  layer('slot', [gr('sl', [rc(0, 10, 104, 210, 16), st(C.ink, 8), fl(C.lgrey)], {})], { p: [256, 270, 0] }, 180),
  layer('case', [gr('cs', [rc(0, 0, 220, 380, 28), st(C.ink, 10), fl(C.white)], {})], { p: [256, 256, 0] }, 180),
  ...[0, 1, 2].map(k => layer('ring' + k, [gr('rg', [el(0, 0, 240, 240), st(C.acc, 12)], {})], {
    p: [256, 256, 0], s: A([[0, [60, 60, 100]], [44 + k * 14, [60, 60, 100]], [104 + k * 14, [190, 190, 100]], [180, [190, 190, 100]]]),
    o: A([[0, 0], [44 + k * 14, 0], [48 + k * 14, 90], [104 + k * 14, 0], [180, 0]])
  }, 180)),
  ...[[110, 110, 34], [410, 140, 26], [400, 400, 30], [100, 390, 24]].map(([x, y, r], k) => layer('st' + k, [gr('s', [sh(star(0, 0, r)), st(C.ink, 3), fl(C.acc)], {})], {
    p: [x, y, 0], s: A([[0, [0, 0, 100]], [48 + k * 6, [0, 0, 100]], [62 + k * 6, [120, 120, 100]], [72 + k * 6, [100, 100, 100]], [150, [100, 100, 100]], [166, [0, 0, 100]], [180, [0, 0, 100]]]),
    r: A([[0, 0], [180, 90]])
  }, 180))
]);
// 6. Серія — полум’я (2 с), мерехтіння форми
const F1 = ['M256 96 C300 170 380 210 380 320 C380 400 324 452 256 452 C188 452 132 400 132 320 C132 250 180 220 196 168 C214 210 236 222 250 228 C246 180 240 140 256 96 Z',
  'M262 92 C310 172 384 216 378 322 C374 404 322 452 256 452 C190 452 136 402 134 318 C132 246 184 214 200 160 C220 206 240 218 254 224 C248 176 246 136 262 92 Z',
  'M250 100 C292 168 376 204 382 318 C386 398 326 452 256 452 C186 452 128 398 130 322 C132 254 176 226 192 174 C210 214 232 226 246 232 C244 184 236 144 250 100 Z'];
const F2 = ['M256 236 C286 284 320 310 320 362 C320 404 292 430 256 430 C220 430 192 404 192 362 C192 322 222 300 236 262 C244 282 250 292 256 296 C252 276 250 256 256 236 Z',
  'M260 230 C292 282 324 312 318 364 C314 406 290 430 256 430 C222 430 196 406 194 360 C192 318 226 296 240 258 C248 280 254 290 260 294 C256 272 254 252 260 230 Z',
  'M252 240 C282 286 318 306 322 360 C326 402 294 430 256 430 C218 430 190 402 190 364 C190 326 220 304 232 266 C240 284 246 294 252 298 C250 278 246 258 252 240 Z'];
SET.streak = anim('streak', 120, [
  layer('inner', [gr('i', [shA([[0, F2[0]], [30, F2[1]], [60, F2[2]], [90, F2[1]], [120, F2[0]]]), fl(C.yel)], {})], { p: [0, 0, 0] }, 120),
  layer('outer', [gr('o', [shA([[0, F1[0]], [40, F1[1]], [80, F1[2]], [120, F1[0]]]), st(C.ink, 10), fl(C.orange)], {})], { p: [0, 0, 0] }, 120)
]);
// 7. Правильно (1,5 с)
SET.correct = anim('correct', 90, [
  layer('check', [gr('c', [sh('M170 262 L230 322 L346 200'), st('#FFFFFF', 34)], {})], { p: [0, 0, 0], a: [0, 0, 0], s: S([100, 100, 100]) }, 90),
  layer('disk', [gr('d', [el(256, 256, 300, 300), st(C.ink, 10), fl(C.green)], {})], {
    a: [256, 256, 0], p: [256, 256, 0], s: A([[0, [0, 0, 100]], [14, [112, 112, 100]], [22, [100, 100, 100]], [70, [100, 100, 100]], [86, [0, 0, 100]], [90, [0, 0, 100]]])
  }, 90)
]);
// чек має масштабуватися разом із диском
SET.correct.layers[0].ks = SET.correct.layers[1].ks;
// 8. Помилка (1,5 с): хрестик, тремтіння
SET.wrong = anim('wrong', 90, [
  layer('x', [gr('x', [sh('M190 190 L322 322'), sh('M322 190 L190 322'), st('#FFFFFF', 32)], {}), gr('d', [el(256, 256, 300, 300), st(C.ink, 10), fl(C.red)], {})], {
    a: [256, 256, 0], p: A([[0, [256, 256, 0]], [10, [236, 256, 0]], [20, [276, 256, 0]], [30, [244, 256, 0]], [40, [266, 256, 0]], [50, [256, 256, 0]], [90, [256, 256, 0]]]),
    s: A([[0, [0, 0, 100]], [8, [100, 100, 100]], [74, [100, 100, 100]], [88, [0, 0, 100]], [90, [0, 0, 100]]])
  }, 90)
]);

// ---- запис + перевірка вимог ----
const report = [], embed = {};
for (const [k, a] of Object.entries(SET)) {
  if (a.op > 180) throw new Error(k + ': > 3 c');
  const json = JSON.stringify(a);
  const gz = zlib.gzipSync(Buffer.from(json), { level: 9 });
  if (gz.length > 64 * 1024) throw new Error(k + ': > 64 KB');
  fs.writeFileSync(path.join(OUT, k + '.tgs'), gz);
  embed[k] = gz.toString('base64');
  report.push(`${k}.tgs ${(gz.length / 1024).toFixed(1)} KB, ${a.op / FR} c`);
}
fs.writeFileSync(path.join(__dirname, '..', 'build-tgs.json'), JSON.stringify(embed));
console.log(report.join('\n'));
