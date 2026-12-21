'use strict';
// LEVEL 26 — birthday platformer (surprise for Nazar). Plain canvas 2D, no libraries.
const T = 40, ROWS = 24, B = 20, VH = 440;
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let VW = 960, SC = 1, DPR = 1;
const $ = id => document.getElementById(id);

// ---------- assets ----------
const IMG = {};
const CAN_NAMES = ['Ultra Watermelon', 'Ultra Fantasy Ruby Red', 'Ultra Strawberry Dreams', 'Juiced Viking Berry', 'Nitro Blue Flash', 'VR46 Zero', 'Full Throttle', 'Ultra Paradise', 'Lando Norris', 'Ultra Gold Pineapple'];
const CAN_COL = ['#ff5a3c', '#ff6fc0', '#ffa3cf', '#d0448f', '#29a8ff', '#7f8cff', '#ffd23a', '#8cf04a', '#d8ff36', '#ffb83a'];
// every flavour gives its own boost (Mario power-ups, D&D flavour)
const BUFFS = [
  { n: 'Зілля лікування', d: '+1 серце', t: 0 },
  { n: 'Лють варвара', d: 'урон ×2', t: 10 },
  { n: 'Пір’їнка', d: 'легкі високі стрибки', t: 10 },
  { n: 'Щит вікінга', d: 'блокує один удар', t: 0 },
  { n: 'Нітро', d: 'швидкість ×1.5', t: 8 },
  { n: 'Магніт закупівельника', d: 'банки летять до тебе', t: 12 },
  { n: 'Зірка-таран', d: 'невразливість, таран ворогів', t: 7 },
  { n: 'Благословення клірика', d: 'повне здоров’я', t: 0 },
  { n: 'Мульти-кидок', d: '3 кубики за раз', t: 10 },
  { n: 'Перевага', d: 'кидаєш 2d20, береш більше', t: 12 },
];
function load(n, src) { return new Promise(r => { const i = new Image(); i.onload = () => { IMG[n] = i; r(); }; i.onerror = r; i.src = src; }); }
const fontsReady = Promise.all([['DMT', 'a/CormorantSC-Bold.woff2', '700'], ['DMB', 'a/Kurale-Regular.woff2', '400']].map(([n, u, w]) => { try { const f = new FontFace(n, `url(${u})`, { weight: w }); document.fonts.add(f); return f.load().catch(() => { }); } catch (e) { return null; } }));
const loading = Promise.all([fontsReady, ...[['head', 'a/head_t.png'], ['print', 'a/print_t.png'], ['toast', 'a/toast_t.png'], ['mug', 'a/mug.png'],
  ...Array.from({ length: 10 }, (_, i) => ['can' + i, `a/can${i}.png`])].map(a => load(...a))]);

// ---------- audio ----------
let AC = null, master = null, muted = false;
const music = new Audio('a/music.mp3'); music.loop = true; music.volume = .42;
const winMusic = new Audio('a/win.mp3'); winMusic.volume = .7;
function audioInit() {
  if (AC) return;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = .5; master.connect(AC.destination); } catch (e) { }
}
function tone(f, d, type = 'square', v = .2, slide = 0, delay = 0) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .02);
}
function noise(d, v = .3, f = 1200, delay = 0) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay, n = AC.sampleRate * d | 0, b = AC.createBuffer(1, n, AC.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
  fl.type = 'lowpass'; fl.frequency.value = f; g.gain.value = v; s.buffer = b; s.connect(fl); fl.connect(g); g.connect(master); s.start(t);
}
const SFX = {
  jump: () => tone(300, .14, 'square', .1, 260),
  djump: () => { tone(420, .12, 'square', .09, 380); tone(640, .1, 'triangle', .08, 300, .04); },
  can: n => { const b = 440 * Math.pow(2, (n % 13) / 12); [0, 4, 7, 12].forEach((s, i) => tone(b * Math.pow(2, s / 12), .16, 'square', .08, 0, i * .05)); },
  buff: () => [0, 7, 12, 16, 19].forEach((s, i) => tone(392 * Math.pow(2, s / 12), .2, 'triangle', .1, 0, .2 + i * .06)),
  lvl: () => [0, 4, 7, 12, 16].forEach((s, i) => tone(523 * Math.pow(2, s / 12), .25, 'triangle', .14, 0, i * .08)),
  dice: () => { for (let i = 0; i < 5; i++) noise(.03, .25, 3000, i * .04); },
  hit: () => { noise(.08, .4, 1800); tone(160, .12, 'sawtooth', .15, -90); },
  crit: () => { noise(.15, .5, 2500); [0, 7, 12, 19].forEach((s, i) => tone(660 * Math.pow(2, s / 12), .18, 'square', .1, 0, i * .05)); },
  kill: () => { noise(.2, .35, 900); tone(330, .2, 'square', .12, -250); },
  hurt: () => { tone(220, .25, 'sawtooth', .2, -150); noise(.12, .3, 600); },
  block: () => { tone(880, .2, 'triangle', .2, -400); noise(.1, .3, 4000); },
  stomp: () => { tone(180, .1, 'square', .2, -120); noise(.06, .3, 1500); },
  crumble: () => noise(.3, .25, 500),
  roar: () => { tone(90, .8, 'sawtooth', .3, -40); noise(.8, .3, 400); },
  slam: () => { noise(.4, .6, 300); tone(60, .4, 'sine', .5, -30); },
  gate: () => { noise(.6, .3, 400); [0, 5, 7, 12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), .3, 'triangle', .14, 0, i * .1)); },
  check: () => [0, 7, 12].forEach((s, i) => tone(587 * Math.pow(2, s / 12), .2, 'triangle', .12, 0, i * .07)),
  card: () => { noise(.5, .2, 600); tone(110, 1.2, 'sine', .25, -20, .05); tone(220, 1, 'triangle', .08, 0, .05); },
  firework: () => noise(.5, .25, 2000),
};

// ---------- level ----------
const COLS = 252;
const map = Array.from({ length: ROWS }, () => Array(COLS).fill(' '));
const ents = { cans: [], enemies: [], torches: [], movers: [], checkpoints: [], signs: [] };
const u = n => B - n;
function fill(x0, x1, y0, y1, ch) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (map[y] && x >= 0 && x < COLS) map[y][x] = ch; }
const G = (x0, x1, top = B) => fill(x0, x1, top, ROWS - 1, '#');
const P = (x0, x1, y) => fill(x0, x1, y, y, '=');
const lava = (x0, x1) => fill(x0, x1, B + 1, ROWS - 1, 'L');
const spikes = (x0, x1, y = B - 1) => fill(x0, x1, y, y, '^');
const crumble = (x0, x1, y) => fill(x0, x1, y, y, 'C');
const canSeq = [0, 4, 9, 1, 2, 7, 5, 3, 6, 8];
const can = (x, y) => { const n = ents.cans.length; ents.cans.push({ x: x * T + T / 2, y: y * T + T / 2, got: false, i: canSeq[n % 10] }); };
const foe = (type, x, y) => ents.enemies.push({ type, x: x * T + T / 2, y: y * T });
const torch = (x, y) => ents.torches.push({ x: x * T + T / 2, y: y * T + T / 2 });
const mover = (x, y, w, dx, dy, sp) => ents.movers.push({ ax: x * T, ay: y * T, bx: (x + dx) * T, by: (y + dy) * T, w: w * T, h: 16, sp, t: 0, x: x * T, y: y * T });
const cp = x => ents.checkpoints.push({ x: x * T + T / 2, y: B * T, on: false });
const sign = (x, y, text) => ents.signs.push({ x: x * T + T / 2, y: y * T, text });

const ZONES = [
  { x0: 0, style: 'ware', kicker: 'Локація 1 / 6', name: 'СКЛАД №26', sub: '08:00. Залишки знову не сходяться' },
  { x0: 45, style: 'office', kicker: 'Локація 2 / 6', name: 'БУХГАЛТЕРІЯ', sub: 'Не стань на червоні клітинки. Вони пекуть.' },
  { x0: 80, style: 'tower', kicker: 'Локація 3 / 6', name: 'ВЕЖА ЗВІТІВ', sub: 'Квартальні, річні і «треба на вчора»' },
  { x0: 118, style: 'market', kicker: 'Локація 4 / 6', name: 'ВІДДІЛ ЗАКУПІВЕЛЬ', sub: 'Ціни ростуть. Буквально. Знижки зникають.' },
  { x0: 167, style: 'dungeon', kicker: 'Локація 5 / 6', name: 'ПІДЗЕМЕЛЛЯ DM', sub: 'Тут правила пише Майстер' },
  { x0: 208, style: 'vault', kicker: 'Фінальна локація', name: 'РЕВІЗІЯ', sub: 'Хтось рахує кожну банку…' },
];
const zoneAt = x => { let z = 0; for (let i = 0; i < ZONES.length; i++) if (x >= ZONES[i].x0 * T) z = i; return z; };

fill(0, 1, 0, ROWS - 1, '#');
// 1 · warehouse
G(0, 44); P(14, 18, u(3)); G(22, 24, u(2)); P(30, 33, u(3));
can(11, u(2)); can(14, u(2)); can(16, u(5)); can(23, u(4)); can(31, u(5)); can(41, u(2));
foe('slime', 20, u(0)); foe('slime', 28, u(0)); foe('slime', 40, u(0));
torch(6, u(6)); torch(18, u(7)); torch(30, u(7)); torch(42, u(6));
sign(7, u(0), 'План: оприбуткувати 26 банок');
sign(35, u(0), 'D20: урон = що випаде');
// 2 · accounting, red cells
lava(45, 71); G(55, 57, u(2)); G(69, 71, u(1)); G(72, 120);
mover(46, u(2), 3, 6, 0, .55); mover(58, u(2), 3, 7, 0, .5);
can(50, u(4)); can(56, u(4)); can(63, u(5)); can(70, u(3));
foe('bat', 62, u(6));
torch(50, u(8)); torch(63, u(8)); torch(56, u(6));
cp(74); sign(79, u(0), 'LVL 8 → «Подвійний запис»');
// 3 · tower of reports
P(84, 87, u(4)); P(89, 92, u(8)); P(84, 87, u(12)); P(89, 92, u(16)); P(95, 110, u(16)); G(93, 94, u(16));
can(85, u(5)); can(90, u(9)); can(85, u(13)); can(90, u(17)); can(102, u(17));
foe('bat', 88, u(10)); foe('bat', 97, u(13)); foe('bat', 106, u(19)); foe('skel', 100, u(0)); foe('skel', 113, u(0));
torch(83, u(7)); torch(93, u(11)); torch(83, u(15)); torch(100, u(19)); torch(108, u(5));
// 4 · procurement: price spikes and vanishing discounts
G(118, 166); spikes(121, 158); cp(118);
crumble(123, 125, u(3)); crumble(128, 130, u(3)); crumble(133, 135, u(4)); crumble(138, 140, u(3)); crumble(143, 145, u(4));
G(148, 150, u(3)); crumble(153, 155, u(3));
can(124, u(5)); can(134, u(6)); can(139, u(6)); can(144, u(6)); can(154, u(5));
foe('bat', 131, u(7)); foe('bat', 141, u(8)); foe('skel', 163, u(0));
torch(126, u(7)); torch(136, u(8)); torch(146, u(8)); torch(156, u(7));
// 5 · dungeon of the DM
lava(167, 205); G(174, 176, u(5)); G(188, 190, u(3)); G(197, 199, u(6));
mover(168, u(1), 3, 0, -6, .45); mover(178, u(5), 3, 6, 0, .55); mover(192, u(2), 3, 0, -6, .5); mover(201, u(6), 2, 2, 0, .6);
can(169, u(8)); can(175, u(7)); can(189, u(5)); can(193, u(9)); can(198, u(8)); can(203, u(7));
foe('bat', 183, u(9)); foe('bat', 195, u(11));
torch(172, u(10)); torch(182, u(11)); torch(190, u(8)); torch(199, u(10));
cp(162);
// 6 · audit arena
G(204, COLS - 1); cp(207);
const GATE_X = 212; fill(GATE_X, GATE_X, 0, B - 1, 'D');
fill(COLS - 3, COLS - 1, 0, ROWS - 1, '#');
torch(216, u(7)); torch(228, u(8)); torch(240, u(7));
const CAGE = { x: 245 * T, y: B * T, open: 0 };
const PEDESTAL = { x: 236 * T, y: B * T, show: 0, taken: false };

// ---------- textures ----------
function mk(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function rnd(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function speck(g, r, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() > .5 ? '255,255,255' : '0,0,0'},${r() * a})`; g.fillRect(r() * T, r() * T, 2, 2); } }
function bevel(g) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, T, 2); g.fillRect(0, 0, 2, T); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, T - 3, T, 3); g.fillRect(T - 3, 0, 3, T); }
const STY = {};
function makeStyles() {
  const S = (name, body, top, plank) => STY[name] = { body: [0, 1, 2, 3].map(k => mk(T, T, (g) => body(g, rnd(31 + k * 17), k))), top: mk(T, 12, top), plank: mk(T, 14, plank) };
  const woodPlank = g => { const gr = g.createLinearGradient(0, 0, 0, 14); gr.addColorStop(0, '#b07a44'); gr.addColorStop(1, '#5a3a1e'); g.fillStyle = gr; g.fillRect(0, 0, T, 14); g.fillStyle = 'rgba(255,220,160,.3)'; g.fillRect(0, 0, T, 2); g.fillStyle = '#3a2412'; g.fillRect(T - 2, 0, 2, 14); g.fillRect(0, 6, T, 1); };
  S('ware', (g, r, k) => {
    if (k === 3) { g.fillStyle = '#9a6a38'; g.fillRect(0, 0, T, T); g.strokeStyle = '#5a3a1a'; g.lineWidth = 3; g.strokeRect(2, 2, T - 4, T - 4); g.beginPath(); g.moveTo(4, 4); g.lineTo(T - 4, T - 4); g.stroke(); g.fillStyle = '#d8c090'; g.fillRect(8, 15, 16, 8); }
    else { g.fillStyle = '#4a4e5a'; g.fillRect(0, 0, T, T); speck(g, r, 60, .12); g.fillStyle = '#3e424c'; g.fillRect(0, 19, T, 2); }
    bevel(g);
  }, g => { for (let i = -1; i < 5; i++) { g.fillStyle = i % 2 ? '#f0c020' : '#1a1a1a'; g.beginPath(); g.moveTo(i * 10, 6); g.lineTo(i * 10 + 10, 0); g.lineTo(i * 10 + 20, 0); g.lineTo(i * 10 + 10, 6); g.fill(); } g.fillStyle = '#f0c020'; g.fillRect(0, 0, T, 1); }, woodPlank);
  S('office', (g, r, k) => {
    g.fillStyle = '#dfe6e3'; g.fillRect(0, 0, T, T); g.strokeStyle = '#a9b6b0'; g.lineWidth = 1;
    g.strokeRect(.5, .5, 20, 13); g.strokeRect(20.5, .5, 19, 13); g.strokeRect(.5, 13.5, 20, 13); g.strokeRect(20.5, 13.5, 19, 13); g.strokeRect(.5, 26.5, 20, 13); g.strokeRect(20.5, 26.5, 19, 13);
    g.fillStyle = '#7a8a84'; g.font = '8px monospace'; g.fillText(String((k * 7 + 3) % 10), 4, 10); if (k === 2) { g.fillStyle = '#c8f0d4'; g.fillRect(21, 14, 19, 12); }
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, T - 2, T, 2);
  }, g => { g.fillStyle = '#1d6f42'; g.fillRect(0, 0, T, 8); g.fillStyle = '#2f9a5e'; g.fillRect(0, 0, T, 2); g.fillStyle = '#e8fff0'; g.font = '700 7px sans-serif'; g.fillText('A', 16, 7); },
    g => { g.fillStyle = '#1d6f42'; g.fillRect(0, 0, T, 14); g.fillStyle = '#e8fff0'; g.fillRect(2, 3, T - 4, 8); g.fillStyle = '#1d6f42'; g.font = '700 7px monospace'; g.fillText('=SUM', 6, 10); });
  S('tower', (g, r, k) => {
    const cols = ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60', '#8e44ad', '#e67e22'];
    for (let i = 0; i < 5; i++) { g.fillStyle = cols[(i + k * 2) % 6]; g.fillRect(i * 8, 0, 8, T); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(i * 8 + 2, 12, 4, 8); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(i * 8 + 7, 0, 1, T); }
    bevel(g);
  }, g => { g.fillStyle = '#f4f0e6'; g.fillRect(0, 0, T, 6); g.fillStyle = '#d8d0c0'; g.fillRect(0, 5, T, 2); },
    g => { g.fillStyle = '#e8c070'; g.fillRect(0, 0, T, 14); g.fillStyle = '#c89a40'; g.fillRect(0, 10, T, 4); g.fillStyle = '#fff6e0'; g.fillRect(0, 0, T, 2); g.fillRect(14, 4, 12, 4); });
  S('market', (g, r, k) => {
    g.fillStyle = '#3a3f4a'; g.fillRect(0, 0, T, T); g.fillStyle = '#2a2e36'; g.fillRect(0, 0, 4, T); g.fillRect(T - 4, 0, 4, T);
    g.fillStyle = ['#c08a50', '#d8b070', '#a0704a', '#e0a040'][k]; g.fillRect(6, 10, 28, 26); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(6, 20, 28, 2);
    g.fillStyle = '#fff'; g.fillRect(12, 26, 14, 6); g.fillStyle = '#222'; for (let i = 0; i < 6; i++) g.fillRect(13 + i * 2, 27, 1, 4);
    bevel(g);
  }, g => { g.fillStyle = '#e06a20'; g.fillRect(0, 0, T, 7); g.fillStyle = '#ff9a50'; g.fillRect(0, 0, T, 2); g.fillStyle = '#7a3a10'; g.fillRect(8, 2, 3, 3); g.fillRect(28, 2, 3, 3); },
    g => { g.fillStyle = '#e06a20'; g.fillRect(0, 0, T, 14); g.fillStyle = '#ff9a50'; g.fillRect(0, 0, T, 2); g.fillStyle = '#7a3a10'; g.fillRect(0, 12, T, 2); });
  S('dungeon', (g, r, k) => {
    const gr = g.createLinearGradient(0, 0, T, T); gr.addColorStop(0, '#3d3352'); gr.addColorStop(1, '#2a2238'); g.fillStyle = gr; g.fillRect(0, 0, T, T);
    speck(g, r, 70, .07); bevel(g);
    if (k % 2) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(r() * T, 4); g.lineTo(r() * T, T / 2); g.lineTo(r() * T, T - 6); g.stroke(); }
  }, g => { g.fillStyle = '#4e7a3a'; g.fillRect(0, 0, T, 6); g.fillStyle = '#6fa64a'; g.fillRect(0, 0, T, 2); const r = rnd(5); for (let i = 0; i < 9; i++) { g.fillStyle = '#5c9040'; g.fillRect(r() * T, 4, 3, 4 + r() * 5); } }, woodPlank);
  S('vault', (g, r, k) => {
    g.fillStyle = '#20182a'; g.fillRect(0, 0, T, T); g.strokeStyle = 'rgba(200,160,90,.35)'; g.strokeRect(3.5, 3.5, T - 7, T - 7); speck(g, r, 40, .08); bevel(g);
  }, g => { g.fillStyle = '#c8a050'; g.fillRect(0, 0, T, 5); g.fillStyle = '#ffe0a0'; g.fillRect(0, 0, T, 1); },
    g => { g.fillStyle = '#c8a050'; g.fillRect(0, 0, T, 14); g.fillStyle = '#ffe0a0'; g.fillRect(0, 0, T, 2); g.fillStyle = '#7a5a20'; g.fillRect(0, 12, T, 2); });
}
makeStyles();
const tileStyle = cx => STY[ZONES[zoneAt(cx * T)].style];
const glowCache = {};
function glowSprite(col) {
  if (glowCache[col]) return glowCache[col];
  return glowCache[col] = mk(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, col); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
}
const holeSprite = mk(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(.45, 'rgba(0,0,0,.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

// backgrounds: one far and one mid layer per look
const BG = {};
function makeBg() {
  const H = VH;
  const sky = (g, w, a, b, c) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(.6, b); gr.addColorStop(1, c); g.fillStyle = gr; g.fillRect(0, 0, w, H); };
  BG.ware = [mk(1400, H, (g, w) => {
    sky(g, w, '#14161e', '#1c1f2a', '#262a36');
    g.fillStyle = '#0e1016'; g.fillRect(0, 0, w, 40); for (let x = 0; x < w; x += 70) g.fillRect(x, 0, 6, 70);
    const r = rnd(3);
    for (let x = 30; x < w; x += 230) {
      g.fillStyle = '#1a1d26'; g.fillRect(x, 120, 180, H);
      for (let s = 0; s < 4; s++) { g.fillStyle = '#2a3040'; g.fillRect(x, 140 + s * 80, 180, 6); for (let b = 0; b < 4; b++) if (r() > .25) { g.fillStyle = ['#5a4430', '#6a5038', '#4a3a2a'][b % 3]; g.fillRect(x + 8 + b * 43, 146 + s * 80 - 44, 36, 38); } }
      g.fillStyle = '#e06a20'; g.fillRect(x - 4, 120, 6, H); g.fillRect(x + 178, 120, 6, H);
    }
  }), mk(1200, H, (g, w) => {
    for (let x = 60; x < w; x += 400) {
      g.fillStyle = '#13151c'; g.fillRect(x, H - 150, 120, 60); g.fillRect(x + 10, H - 210, 100, 60);
      g.fillStyle = '#0f1117'; g.fillRect(x + 200, H - 120, 90, 30); g.fillRect(x + 220, H - 170, 30, 50); g.fillRect(x + 250, H - 200, 6, 110); g.fillRect(x + 256, H - 120, 50, 8);
      g.beginPath(); g.arc(x + 215, H - 88, 14, 0, 7); g.arc(x + 275, H - 88, 14, 0, 7); g.fill();
    }
  })];
  BG.office = [mk(1400, H, (g, w) => {
    sky(g, w, '#0a0e1c', '#121a2e', '#1a2238');
    const r = rnd(9);
    for (let x = 40; x < w; x += 260) {
      g.fillStyle = '#0a0c14'; g.fillRect(x, 50, 220, 210);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${200 + r() * 55 | 0},120,${.3 + r() * .5})`; g.fillRect(x + 10 + r() * 200, 150 + r() * 100, 3, 4); }
      g.strokeStyle = '#2a3046'; g.lineWidth = 6; g.strokeRect(x, 50, 220, 210); g.beginPath(); g.moveTo(x + 110, 50); g.lineTo(x + 110, 260); g.moveTo(x, 155); g.lineTo(x + 220, 155); g.stroke();
    }
  }), mk(1200, H, (g, w) => {
    for (let x = 30; x < w; x += 300) {
      g.fillStyle = '#141a28'; g.fillRect(x, H - 130, 160, 12); g.fillRect(x + 10, H - 118, 8, 60); g.fillRect(x + 142, H - 118, 8, 60);
      g.fillStyle = '#0c1018'; g.fillRect(x + 40, H - 200, 80, 60); g.fillStyle = '#1d6f42'; g.fillRect(x + 44, H - 196, 72, 52);
      g.fillStyle = 'rgba(220,255,230,.6)'; for (let i = 0; i < 5; i++) g.fillRect(x + 48, H - 190 + i * 10, 30 + (i * 13) % 34, 4);
      g.fillStyle = '#141a28'; g.fillRect(x + 74, H - 140, 12, 10);
      g.fillStyle = '#10141e'; g.fillRect(x + 200, H - 190, 70, 130); g.fillStyle = '#1e2638'; for (let i = 0; i < 3; i++) g.fillRect(x + 206, H - 184 + i * 42, 58, 36);
    }
  })];
  BG.tower = [BG.office[0], mk(1200, H, (g, w) => {
    const r = rnd(4);
    for (let x = 20; x < w; x += 170) { let y = H; const top = 80 + r() * 120; while (y > top) { const h = 10 + r() * 14; g.fillStyle = ['#2a2440', '#30284a', '#241e36'][(y | 0) % 3]; g.fillRect(x + r() * 8, y - h, 110, h - 2); y -= h; } }
  })];
  BG.market = [mk(1400, H, (g, w) => {
    sky(g, w, '#1a0e1e', '#2a1428', '#3a1a2a');
    for (let x = 40; x < w; x += 280) {
      g.fillStyle = '#140a16'; g.fillRect(x, 150, 220, H);
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#a02a3a' : '#e8e0d0'; g.beginPath(); g.moveTo(x + i * 37, 150); g.lineTo(x + i * 37 + 37, 150); g.lineTo(x + i * 37 + 37, 175); g.quadraticCurveTo(x + i * 37 + 18, 190, x + i * 37, 175); g.fill(); }
      g.fillStyle = '#ffd23a'; g.font = '700 34px Georgia'; g.fillText(['-50%', 'SALE', '₴₴₴', '+300%'][(x / 280 | 0) % 4], x + 50, 250);
    }
  }), mk(1200, H, (g, w) => {
    for (let x = 50; x < w; x += 360) {
      g.strokeStyle = '#1a0e1c'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, H - 160); g.lineTo(x + 20, H - 160); g.lineTo(x + 40, H - 80); g.lineTo(x + 140, H - 80); g.lineTo(x + 155, H - 140); g.lineTo(x + 25, H - 140); g.stroke();
      g.fillStyle = '#1a0e1c'; g.beginPath(); g.arc(x + 55, H - 62, 10, 0, 7); g.arc(x + 125, H - 62, 10, 0, 7); g.fill();
      g.fillRect(x + 200, H - 130, 100, 70); g.fillStyle = '#2a1828'; g.fillRect(x + 210, H - 120, 80, 20);
    }
  })];
  BG.dungeon = [mk(1400, H, (g, w) => {
    sky(g, w, '#120a2a', '#2a1442', '#3d1a3a');
    const r = rnd(11); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,240,220,${.2 + r() * .7})`; const s = r() < .1 ? 2 : 1; g.fillRect(r() * w, r() * H * .6, s, s); }
    g.fillStyle = 'rgba(255,230,190,.9)'; g.beginPath(); g.arc(1100, 80, 30, 0, 7); g.fill();
    g.fillStyle = '#1a0f2a'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= w; x += 20) g.lineTo(x, H * .62 + Math.sin(x * .007) * 36 + Math.sin(x * .023) * 16); g.lineTo(w, H); g.fill();
    g.fillStyle = '#150b22';
    [[200, 220, 56], [420, 200, 44], [760, 215, 64], [1240, 230, 48]].forEach(([x, y, s]) => {
      g.fillRect(x, y, s, H - y); g.fillRect(x - s * .6, y + 45, s * .5, H - y); g.fillRect(x + s * 1.1, y + 35, s * .5, H - y);
      g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + s / 2, y - s * .9); g.lineTo(x + s + 6, y); g.fill();
      g.fillStyle = 'rgba(255,180,80,.55)'; g.fillRect(x + s / 2 - 4, y + 28, 8, 12); g.fillStyle = '#150b22';
    });
  }), mk(1200, H, (g, w) => {
    g.fillStyle = '#1c1430';
    for (let i = 0; i < 4; i++) {
      const x = i * 300 + 40; g.fillRect(x, 100, 56, H); g.fillRect(x - 10, 92, 76, 16);
      g.beginPath(); g.moveTo(x + 56, 140); g.quadraticCurveTo(x + 150, 50, x + 244, 140); g.lineTo(x + 244, 158); g.quadraticCurveTo(x + 150, 76, x + 56, 158); g.fill();
    }
  })];
  BG.vault = [BG.dungeon[0], mk(1200, H, (g, w) => {
    for (let x = 40; x < w; x += 300) {
      g.fillStyle = '#1a1222'; g.beginPath(); g.arc(x + 100, H - 140, 90, 0, 7); g.fill();
      g.strokeStyle = '#4a3a20'; g.lineWidth = 8; g.beginPath(); g.arc(x + 100, H - 140, 70, 0, 7); g.stroke();
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; g.beginPath(); g.moveTo(x + 100, H - 140); g.lineTo(x + 100 + Math.cos(a) * 60, H - 140 + Math.sin(a) * 60); g.lineWidth = 4; g.stroke(); }
    }
  })];
}

// ---------- state ----------
let state = 'title', time = 0, shake = 0, flash = 0;
const cam = { x: 0, y: 0 };
let pl, enemies, cans, parts, dice, pops, boss, rocks, waves, toasts, cards, lvl, deaths, kills, startTime, endTime, gateOpen, zoneSeen, crumbles = {}, endT = 0, endPanelShown = false;
const keys = { left: 0, right: 0, jump: 0, dice: 0 }, pressed = {};
function reset() {
  pl = { x: 3 * T, y: -4 * T, w: 26, h: 58, vx: 0, vy: 0, ground: false, face: 1, hp: 5, maxhp: 5, inv: 0, coy: 0, jb: 0, jumps: 0, cd: 0, run: 0, plat: null, sq: 1, cp: { x: 3 * T, y: (B - 2) * T }, buf: Array(10).fill(0), shield: 0, cheered: 0, frozen: 1.1 };
  enemies = ents.enemies.map(e => newFoe(e));
  cans = ents.cans.map(c => ({ ...c }));
  ents.checkpoints.forEach(c => c.on = false);
  crumbles = {}; parts = []; dice = []; pops = []; rocks = []; waves = []; toasts = []; cards = [];
  lvl = 0; deaths = 0; kills = 0; startTime = performance.now(); endTime = 0; gateOpen = 0; zoneSeen = 0;
  boss = null; CAGE.open = 0; PEDESTAL.show = 0; PEDESTAL.taken = false;
  fill(GATE_X, GATE_X, 0, B - 1, 'D');
  cam.x = 0; cam.y = (B + 3) * T - VH;
}
function newFoe(e) {
  const d = { slime: [34, 26, 9, 75], bat: [34, 22, 6, 0], skel: [28, 56, 18, 90], golem: [96, 120, 160, 0] }[e.type];
  return { type: e.type, x: e.x - d[0] / 2, y: e.y - d[1], w: d[0], h: d[1], hp: d[2], max: d[2], vx: d[3] ? -d[3] : 0, vy: 0, hx: e.x, hy: e.y - 60, t: Math.random() * 9, hurt: 0, dead: 0, say: 0 };
}

// ---------- physics ----------
function tileAt(cx, cy) { if (cx < 0 || cx >= COLS) return '#'; if (cy < 0 || cy >= ROWS) return ' '; return map[cy][cx]; }
function isSolid(cx, cy) {
  const t = tileAt(cx, cy);
  if (t === '#') return true;
  if (t === 'D') return gateOpen < 1;
  if (t === 'C') { const s = crumbles[cx + ',' + cy]; return !s || s.state < 2; }
  return false;
}
const isOneWay = (cx, cy) => tileAt(cx, cy) === '=';
function moveBody(o, dt, ow = true) {
  o.x += o.vx * dt;
  let x0 = Math.floor(o.x / T), x1 = Math.floor((o.x + o.w - 1) / T), y0 = Math.floor(o.y / T), y1 = Math.floor((o.y + o.h - 1) / T);
  for (let y = y0; y <= y1; y++) {
    if (o.vx > 0 && isSolid(x1, y)) { o.x = x1 * T - o.w; o.vx = 0; o.hitWall = 1; break; }
    if (o.vx < 0 && isSolid(x0, y)) { o.x = (x0 + 1) * T; o.vx = 0; o.hitWall = -1; break; }
  }
  const prevBottom = o.y + o.h;
  o.y += o.vy * dt; o.ground = false;
  x0 = Math.floor((o.x + 1) / T); x1 = Math.floor((o.x + o.w - 2) / T);
  if (o.vy > 0) {
    const yb = Math.floor((o.y + o.h) / T);
    for (let x = x0; x <= x1; x++) if (isSolid(x, yb) || (ow && isOneWay(x, yb) && prevBottom <= yb * T + 1)) { o.y = yb * T - o.h; o.vy = 0; o.ground = true; o.groundTile = [x, yb]; break; }
  } else if (o.vy < 0) {
    const yt = Math.floor(o.y / T);
    for (let x = x0; x <= x1; x++) if (isSolid(x, yt)) { o.y = (yt + 1) * T; o.vy = 0; break; }
  }
}
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function moverPos(m) { const k = (1 - Math.cos(m.t * m.sp * 2)) / 2; return { x: m.ax + (m.bx - m.ax) * k, y: m.ay + (m.by - m.ay) * k }; }

// ---------- effects ----------
function burst(x, y, col, n = 14, sp = 260, life = .7, g = 600) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = sp * (.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - sp * .3, life, max: life, col, g, r: 2 + Math.random() * 3 }); }
}
function pop(x, y, text, col = '#ffd38a', size = 22, life = 1.1) { pops.push({ x, y, text, col, size, life, max: life }); }
function toast(text, sub = '', col = '#ffd38a', life = 2.6, tag = '') { if (tag) toasts = toasts.filter(t => t.tag !== tag); toasts.push({ text, sub, col, life, max: life, tag }); if (toasts.length > 3) toasts.splice(0, toasts.length - 3); }
function card(kicker, title, sub, dur = 2.8, col = '#ffd38a') { cards.push({ kicker, title, sub, dur, t: 0, col }); }
const pick = a => a[Math.random() * a.length | 0];

// ---------- update ----------
function hurtPlayer(src) {
  if (pl.inv > 0 || pl.buf[6] > 0 || state !== 'play') return;
  if (pl.shield) { pl.shield = 0; pl.inv = 1; SFX.block(); burst(pl.x + 13, pl.y + 25, '#8fd0ff', 24, 300); pop(pl.x + 13, pl.y - 30, 'ЩИТ!', '#8fd0ff', 26); return; }
  pl.hp--; pl.inv = 1.4; shake = 10; SFX.hurt(); flash = .3;
  pl.vy = -520; pl.vx = (pl.x + pl.w / 2 < src ? -1 : 1) * 340;
  burst(pl.x + pl.w / 2, pl.y + 20, '#ff5050', 16);
  if (pl.hp <= 0) die();
}
const DEATH = [['Помилка у формулі', 'Ctrl+Z… Ctrl+Z… відновлено'], ['#DIV/0!', 'Ділення на нуль сердець'], ['Списано як брак', 'Але відновлено з автозбереження'], ['Недостача сердець', 'Акт складено, граємо далі']];
function die() {
  deaths++; pl.hp = pl.maxhp; pl.inv = 2; pl.x = pl.cp.x; pl.y = pl.cp.y; pl.vx = pl.vy = 0; pl.buf.fill(0);
  const d = pick(DEATH); toast(d[0], d[1], '#ff9a7a', 2.2, 'death');
  if (boss && boss.hp > 0) { boss.x = 232 * T; boss.y = B * T - boss.h; boss.vx = 0; }
  rocks = []; waves = [];
}
const KILLED = { slime: ['Пересорт усунено!', 'Залишки виправлено'], bat: ['Дедлайн перенесено!', 'Дедлайн закрито'], skel: ['Постачальника заблоковано', 'Передоплату повернуто'] };
function hitFoe(e, dmg, crit, fromX) {
  if (e.dead) return;
  e.hp -= dmg; e.hurt = .25;
  pop(e.x + e.w / 2, e.y - 10, (crit ? 'КРИТ! ' : '') + dmg, crit ? '#ff4040' : (dmg <= 2 ? '#9aa' : '#fff'), crit ? 34 : 26);
  if (e.type !== 'golem') e.vx = (e.x + e.w / 2 > fromX ? 1 : -1) * Math.abs(e.vx || 60);
  if (e.hp <= 0) {
    e.dead = 1; kills++; SFX.kill(); shake = Math.max(shake, 6);
    burst(e.x + e.w / 2, e.y + e.h / 2, e.type === 'slime' ? '#c8a0ff' : e.type === 'bat' ? '#f4f0e6' : '#e8e0d0', 26, 320);
    if (e.type === 'golem') bossDefeated(); else pop(e.x + e.w / 2, e.y - 40, pick(KILLED[e.type]), '#c8ffd0', 17, 1.4);
  } else SFX.hit();
}
function bossDefeated() {
  shake = 24; flash = .8; SFX.roar();
  for (let i = 0; i < 6; i++) setTimeout(() => { burst(boss.x + Math.random() * boss.w, boss.y + Math.random() * boss.h, '#ffb050', 40, 420, 1.2); SFX.slam(); }, i * 180);
  card('Звіт ревізора', 'РОЗБІЖНОСТЕЙ: 0', 'Ревізію пройдено. Клітка відчиняється', 3.2, '#8cf04a');
  rocks = []; waves = [];
}
function roll() { let r = Math.ceil(Math.random() * 20); if (pl.buf[9] > 0) r = Math.max(r, Math.ceil(Math.random() * 20)); return r; }
function throwDice() {
  if (pl.cd > 0) return;
  pl.cd = .34; SFX.dice();
  const n = pl.buf[8] > 0 ? 3 : 1;
  for (let i = 0; i < n; i++) dice.push({ x: pl.x + pl.w / 2 + pl.face * 14, y: pl.y + 18, vx: pl.face * (640 + i * 60) + pl.vx * .3, vy: -330 - (n > 1 ? (i - 1) * 140 : 0), r: 0, life: 1.4, face: Math.ceil(Math.random() * 20) });
}
const MILE = { 1: ['Прихід: 1 шт.', 'Оприбутковано. Залишилось 25'], 13: ['Половина плану!', 'Таблиця вже зеленіє'], 20: ['Закупівельник року', 'За версією самого себе'] };
function levelUp(c) {
  lvl++; SFX.can(lvl); const b = BUFFS[c.i];
  pop(c.x, c.y - 30, 'LVL ' + lvl, CAN_COL[c.i], 28, 1.4);
  burst(c.x, c.y, CAN_COL[c.i], 26, 300);
  if (c.i === 0) pl.hp = Math.min(pl.maxhp, pl.hp + 1);
  else if (c.i === 3) pl.shield = 1;
  else if (c.i === 7) pl.hp = pl.maxhp;
  else pl.buf[c.i] = b.t;
  SFX.buff();
  toast(`LVL ${lvl}/26 · ${b.n}`, `${CAN_NAMES[c.i]}: ${b.d}`, CAN_COL[c.i], 2.2, 'can');
  if (MILE[lvl]) toast(MILE[lvl][0], MILE[lvl][1], '#ffd38a', 2.4);
  if (lvl === 8) { setTimeout(SFX.lvl, 250); card('Новий навик', '«ПОДВІЙНИЙ ЗАПИС»', 'Дебет + кредит = подвійний стрибок', 2.8, '#9fe0ff'); }
  if (lvl === 26) { setTimeout(SFX.lvl, 250); card('LVL 26 досягнуто', 'БАЛАНС ЗІЙШОВСЯ!', 'Ворота ревізії відчиняються', 3, '#ffd38a'); }
}
function update(dt) {
  time += dt;
  for (const m of ents.movers) { const a = moverPos(m); m.t += dt; const b = moverPos(m); m.dx = b.x - a.x; m.dy = b.y - a.y; m.x = b.x; m.y = b.y; }
  for (const k in crumbles) {
    const s = crumbles[k]; s.t += dt;
    if (s.state === 0 && s.t > .45) s.state = 1;
    if (s.state === 1 && s.t > .7) { s.state = 2; s.t = 0; SFX.crumble(); const [cx, cy] = k.split(',').map(Number); burst(cx * T + 20, cy * T + 10, '#ffd23a', 10, 120, .8); }
    if (s.state === 2 && s.t > 3.2) delete crumbles[k];
  }
  if (lvl >= 26 && gateOpen < 1) { if (gateOpen === 0) SFX.gate(); gateOpen = Math.min(1, gateOpen + dt * .7); if (gateOpen >= 1) shake = 8; }
  if (state === 'play') updatePlayer(dt);
  updateFoes(dt);
  for (const d of dice) {
    d.vy += 1500 * dt; d.r += dt * 18 * Math.sign(d.vx); d.life -= dt;
    const o = { x: d.x - 9, y: d.y - 9, w: 18, h: 18, vx: d.vx, vy: d.vy }; moveBody(o, dt, false);
    if (o.vx === 0) d.vx *= -.4; else d.vx = o.vx;
    if (o.ground) { d.vy = -Math.abs(d.vy) * .35 - 120; d.vx *= .7; } else d.vy = o.vy;
    d.x = o.x + 9; d.y = o.y + 9;
    for (const e of enemies) if (!e.dead && overlap(o, e)) {
      const r = roll(), crit = r === 20; let dmg = crit ? 40 : r; if (pl.buf[1] > 0) dmg *= 2;
      hitFoe(e, dmg, crit, d.x);
      if (crit) { SFX.crit(); shake = 10; toast('НАТУРАЛЬНА 20!', 'Майстер завжди кидає правильно', '#ff6060', 1.6, 'crit'); }
      if (r === 1) pop(e.x + e.w / 2, e.y - 40, 'Критичний провал :)', '#9aa', 16);
      burst(d.x, d.y, '#fff2c0', 12, 240, .5); d.life = 0; break;
    }
  }
  dice = dice.filter(d => d.life > 0);
  for (const p of parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  parts = parts.filter(p => p.life > 0);
  if (parts.length > 900) parts.splice(0, parts.length - 900);
  for (const p of pops) { p.y -= 40 * dt; p.life -= dt; } pops = pops.filter(p => p.life > 0);
  if (toasts.length) { toasts[0].life -= dt; if (toasts[0].life <= 0) toasts.shift(); }
  if (cards.length) { if (cards[0].t === 0) SFX.card(); cards[0].t += dt; if (cards[0].t >= cards[0].dur) cards.shift(); }
  const pcx = pl.x + pl.w / 2, pcy = pl.y + pl.h / 2;
  for (const c of cans) if (!c.got && state === 'play') {
    const d = Math.hypot(c.x - pcx, c.y - pcy);
    if (pl.buf[5] > 0 && d < 280) { c.x += (pcx - c.x) * Math.min(1, dt * 5); c.y += (pcy - c.y) * Math.min(1, dt * 5); }
    if (d < 40) { c.got = true; levelUp(c); }
  }
  for (const c of ents.checkpoints) if (!c.on && pl.x > c.x - 30 && Math.abs(pl.y + pl.h - c.y) < 200) {
    ents.checkpoints.forEach(o => { if (o.x < c.x) o.on = true; }); c.on = true; pl.cp = { x: c.x - 13, y: c.y - pl.h }; SFX.check(); burst(c.x, c.y - 60, '#7cf', 18); pop(c.x, c.y - 110, 'ЗБЕРЕЖЕНО (Ctrl+S)', '#9fe0ff', 18, 1.6);
  }
  const z = zoneAt(pl.x + 60);
  if (state === 'play' && z > zoneSeen) { zoneSeen = z; const Z = ZONES[z]; card(Z.kicker, Z.name, Z.sub); }
  if (!boss && gateOpen >= 1 && pl.x > 216 * T) {
    boss = newFoe({ type: 'golem', x: 234 * T, y: B * T }); boss.vx = 0; boss.state = 'intro'; boss.st = 0; enemies.push(boss);
    SFX.roar(); shake = 16; card('Фінальний бос', 'ГОЛЕМ РЕВІЗІЇ', 'Він перерахує кожну банку. Двічі.', 3, '#ff7a5a');
  }
  if (boss && boss.dead) { CAGE.open = Math.min(1, CAGE.open + dt * .6); PEDESTAL.show = Math.min(1, PEDESTAL.show + dt * .8); }
  if (PEDESTAL.show >= 1 && !PEDESTAL.taken && Math.abs(pcx - PEDESTAL.x) < 40 && state === 'play') startEnding();
  for (const r of rocks) { r.vy += 1200 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.r += dt * 6; if (r.y > B * T - 14) { r.dead = 1; burst(r.x, r.y, '#c8a070', 10, 200); } if (overlap({ x: r.x - 14, y: r.y - 14, w: 28, h: 28 }, pl)) { r.dead = 1; hurtPlayer(r.x); } }
  rocks = rocks.filter(r => !r.dead);
  for (const w of waves) { w.x += w.vx * dt; w.life -= dt; if (pl.y + pl.h > B * T - 30 && Math.abs(pcx - w.x) < 24) hurtPlayer(w.x); if (Math.random() < .5) parts.push({ x: w.x, y: B * T, vx: (Math.random() - .5) * 80, vy: -200 - Math.random() * 200, life: .4, max: .4, col: '#ff9a40', g: 900, r: 3 }); }
  waves = waves.filter(w => w.life > 0 && w.x > 213 * T && w.x < 248 * T);
  if (state === 'end') updateEnding(dt);
  const tx = pcx - VW / 2 + pl.face * 110 + pl.vx * .15, ty = pl.y + pl.h / 2 - VH * .58;
  cam.x += (tx - cam.x) * Math.min(1, dt * 5); cam.y += (ty - cam.y) * Math.min(1, dt * 4);
  cam.x = Math.max(0, Math.min(COLS * T - VW, cam.x)); cam.y = Math.max(-200, Math.min(ROWS * T - VH + 20, cam.y));
  shake = Math.max(0, shake - dt * 30); flash = Math.max(0, flash - dt * 1.5);
}
function updatePlayer(dt) {
  const p = pl;
  for (let i = 0; i < 10; i++) if (p.buf[i] > 0) { p.buf[i] -= dt; if (p.buf[i] <= 0) pop(p.x + 13, p.y - 30, BUFFS[i].n + ': кінець', '#aab', 14); }
  p.frozen -= dt;
  const dir = p.frozen > 0 ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const fast = p.buf[4] > 0 ? 1.5 : 1, light = p.buf[2] > 0;
  const acc = (p.ground ? 3600 : 2300) * fast, max = 330 * fast;
  if (dir) { p.vx += dir * acc * dt; p.face = dir; } else p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx), (p.ground ? 2800 : 1000) * dt);
  p.vx = Math.max(-max, Math.min(max, p.vx));
  if (pressed.jump && p.frozen <= 0) p.jb = .13;
  p.jb -= dt; p.coy -= dt; p.cd -= dt; p.inv -= dt;
  if (p.jb > 0) {
    if (p.coy > 0) { p.vy = light ? -900 : -830; p.coy = 0; p.jb = 0; p.jumps = 1; p.plat = null; SFX.jump(); p.sq = .7; burst(p.x + 13, p.y + p.h, '#bba', 6, 90, .35, 200); }
    else if (lvl >= 8 && p.jumps < 2) { p.vy = light ? -800 : -740; p.jb = 0; p.jumps = 2; SFX.djump(); burst(p.x + 13, p.y + p.h, '#9fe0ff', 14, 160, .4, 0); }
  }
  if (!keys.jump && p.vy < -300) p.vy += 2600 * dt;
  p.vy = Math.min(p.vy + (light ? 1500 : 2300) * dt, light ? 600 : 1100);
  if (pressed.dice && p.frozen <= 0) throwDice();
  if (p.plat) { p.x += p.plat.dx; p.y = p.plat.y - p.h; }
  const wasGround = p.ground; moveBody(p, dt);
  if (p.plat) { p.ground = true; p.vy = Math.max(0, p.vy); }
  let on = null;
  for (const m of ents.movers) if (p.vy >= 0 && p.x + p.w > m.x + 2 && p.x < m.x + m.w - 2 && p.y + p.h >= m.y - 2 && p.y + p.h <= m.y + 18 + Math.max(0, m.dy)) { p.y = m.y - p.h; p.vy = 0; p.ground = true; on = m; }
  p.plat = on;
  if (p.ground) { p.coy = .1; p.jumps = 0; if (!wasGround) { p.sq = 1.25; burst(p.x + 13, p.y + p.h, '#998', 6, 90, .3, 200); } }
  p.sq += (1 - p.sq) * Math.min(1, dt * 12);
  p.run += Math.abs(p.vx) * dt * .045;
  if (Math.abs(p.vx) > 360 && Math.random() < .5) parts.push({ x: p.x + 13 - p.face * 20, y: p.y + 10 + Math.random() * 40, vx: -p.face * 200, vy: 0, life: .25, max: .25, col: '#9fe0ff', g: 0, r: 2 });
  if (p.buf[6] > 0 && Math.random() < .6) parts.push({ x: p.x + Math.random() * 26, y: p.y + Math.random() * 58, vx: 0, vy: -40, life: .5, max: .5, col: `hsl(${time * 600 % 360},100%,65%)`, g: 0, r: 3 });
  if (p.ground && p.groundTile && tileAt(...p.groundTile) === 'C') {
    const [gx, gy] = p.groundTile;
    for (const dx of [0, -1, 1]) { const k = (gx + dx) + ',' + gy; if (tileAt(gx + dx, gy) === 'C' && !crumbles[k]) crumbles[k] = { state: 0, t: dx ? -.15 : 0 }; }
  }
  const cx0 = Math.floor((p.x + 4) / T), cx1 = Math.floor((p.x + p.w - 4) / T), cyb = Math.floor((p.y + p.h - 4) / T);
  for (let x = cx0; x <= cx1; x++) {
    if (tileAt(x, cyb) === '^' && p.y + p.h > cyb * T + 16) { hurtPlayer(x * T + 20); p.vy = -700; }
    if (tileAt(x, cyb) === 'L') {
      burst(p.x + 13, p.y + p.h, '#ff5030', 30, 300); SFX.hurt(); p.hp = Math.max(1, p.hp - 1); p.x = p.cp.x; p.y = p.cp.y; p.vx = p.vy = 0; p.inv = 1.5; deaths++;
      toast(ZONES[zoneAt(x * T)].style === 'office' ? '#REF! Червона клітинка' : 'Ой, лава гаряча!', 'Мінус одне серце', '#ff9a50', 1.6, 'death'); return;
    }
  }
  if (p.y > ROWS * T + 100) die();
}
const SKEL_SAYS = ['Передоплата 100%!', 'Накладна буде завтра', 'Ціни виросли!', 'Справжній DM?!', 'А де акт звірки?'];
function updateFoes(dt) {
  const pcx = pl.x + pl.w / 2;
  for (const e of enemies) {
    if (e.dead) { e.dead += dt; continue; }
    e.t += dt; e.hurt -= dt;
    const ecx = e.x + e.w / 2, dist = Math.abs(pcx - ecx);
    if (e.type === 'slime' || e.type === 'skel') {
      e.vy = Math.min(e.vy + 2200 * dt, 1000);
      if (e.type === 'slime' && e.t % 1.6 < dt && e.ground) e.vy = -280;
      if (e.type === 'skel' && dist < 300) e.vx = Math.sign(pcx - ecx) * 120;
      const ahead = Math.floor((e.vx > 0 ? e.x + e.w + 2 : e.x - 2) / T), below = Math.floor((e.y + e.h + 2) / T);
      if (e.ground && !isSolid(ahead, below) && !isOneWay(ahead, below)) e.vx = -e.vx;
      e.hitWall = 0; moveBody(e, dt); if (e.hitWall) e.vx = -e.hitWall * 75;
      if (e.vx === 0) e.vx = 75;
      if (e.type === 'skel' && dist < 260 && e.say <= 0) { e.say = 5; pop(ecx, e.y - 24, pick(SKEL_SAYS), '#e8e0d0', 15, 1.8); }
      e.say -= dt;
    } else if (e.type === 'bat') {
      const chase = dist < 320 && Math.abs(pl.y - e.y) < 280;
      const tx = chase ? pcx : e.hx + Math.sin(e.t * .8) * 80, ty = chase ? pl.y + 10 : e.hy + Math.sin(e.t * 2) * 30;
      e.vx += (tx - ecx) * dt * 3; e.vy += (ty - e.y) * dt * 3; e.vx *= .97; e.vy *= .97;
      e.vx = Math.max(-180, Math.min(180, e.vx)); e.vy = Math.max(-180, Math.min(180, e.vy));
      e.x += e.vx * dt; e.y += e.vy * dt;
    } else if (e.type === 'golem') updateBoss(e, dt, pcx, ecx);
    if (state === 'play' && overlap(pl, e)) {
      if (pl.buf[6] > 0) { hitFoe(e, e.type === 'golem' ? 8 : 99, false, pcx); if (e.type === 'golem') { pl.vx = -pl.face * 400; pl.vy = -500; } }
      else if (pl.vy > 120 && pl.y + pl.h - e.y < (e.type === 'golem' ? 30 : 26)) { hitFoe(e, 12 * (pl.buf[1] > 0 ? 2 : 1), false, pcx); pl.vy = e.type === 'golem' ? -720 : -580; SFX.stomp(); pl.jumps = 1; }
      else hurtPlayer(ecx);
    }
  }
  enemies = enemies.filter(e => !e.dead || e.dead < 1);
}
function updateBoss(e, dt, pcx, ecx) {
  e.vy = Math.min(e.vy + 2200 * dt, 1200); e.st += dt;
  const wasG = e.ground;
  if (e.state === 'intro') { e.vx = 0; if (e.st > 1.6) { e.state = 'walk'; e.st = 0; } }
  else if (e.state === 'walk') {
    e.vx = Math.sign(pcx - ecx) * (e.hp < 70 ? 130 : 85);
    if (e.st > 2) { e.state = Math.random() < .5 ? 'jump' : 'throw'; e.st = 0; if (e.state === 'jump') { e.vy = -900; e.vx = Math.sign(pcx - ecx) * 230; } }
  } else if (e.state === 'throw') {
    e.vx = 0;
    if (e.st > .5 && !e.thrown) { e.thrown = 1; SFX.roar(); pop(ecx, e.y - 30, pick(['Де накладна?!', 'Перерахунок!', 'Акт списання!']), '#ffb0a0', 18); for (let i = 0; i < (e.hp < 70 ? 3 : 2); i++) rocks.push({ x: ecx, y: e.y + 10, vx: (pcx - ecx) * (.9 + i * .25) + (Math.random() - .5) * 60, vy: -620 - i * 80, r: 0 }); }
    if (e.st > 1.2) { e.state = 'walk'; e.st = 0; e.thrown = 0; }
  }
  e.hitWall = 0; moveBody(e, dt);
  if (e.state === 'jump' && e.ground && !wasG && e.st > .2) {
    SFX.slam(); shake = 14; waves.push({ x: ecx - 50, vx: -380, life: 2.5 }, { x: ecx + 50, vx: 380, life: 2.5 });
    burst(ecx, e.y + e.h, '#c8a070', 30, 300); e.state = 'walk'; e.st = 0;
  }
  e.x = Math.max(214 * T, Math.min(246 * T - e.w, e.x));
}

// ---------- ending ----------
function startEnding() {
  PEDESTAL.taken = true; state = 'end'; endT = 0; endTime = performance.now();
  document.querySelectorAll('.pad').forEach(p => p.style.display = 'none');
  music.pause(); if (!muted) { winMusic.currentTime = 0; winMusic.play().catch(() => { }); }
  SFX.lvl(); flash = 1;
}
function updateEnding(dt) {
  endT += dt; pl.vx = 0;
  if (endT > 1.5 && Math.random() < dt * 2.2) { const x = cam.x + 100 + Math.random() * (VW - 200), y = cam.y + 60 + Math.random() * 160; burst(x, y, CAN_COL[Math.random() * 10 | 0], 40, 340, 1.6, 180); SFX.firework(); }
  if (endT > 7 && !endPanelShown) { endPanelShown = true; showFinishPanel(); }
}

// ---------- drawing ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawTiles() {
  const x0 = Math.max(0, Math.floor(cam.x / T) - 1), x1 = Math.min(COLS - 1, Math.ceil((cam.x + VW) / T) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / T) - 1), y1 = Math.min(ROWS - 1, Math.ceil((cam.y + VH) / T) + 1);
  for (let x = x0; x <= x1; x++) {
    const S = tileStyle(x);
    for (let y = y0; y <= y1; y++) {
      const t = map[y][x], X = x * T, Y = y * T;
      if (t === '#') { ctx.drawImage(S.body[(x * 7 + y * 13) % 4], X, Y); if (!isSolid(x, y - 1) && tileAt(x, y - 1) !== 'D') ctx.drawImage(S.top, X, Y - 2); }
      else if (t === '=') ctx.drawImage(S.plank, X, Y);
      else if (t === '^') drawSpike(X, Y);
      else if (t === 'C') {
        const s = crumbles[x + ',' + y]; if (s && s.state === 2) continue;
        const j = s ? (Math.random() - .5) * (s.state ? 5 : 2) : 0;
        ctx.globalAlpha = s && s.state === 1 ? .6 : 1;
        ctx.fillStyle = OUT; rr(X + j, Y - 1, T, 24, 5); ctx.fill();
        ctx.fillStyle = '#ffd23a'; rr(X + j + 1, Y, T - 2, 22, 4); ctx.fill(); ctx.fillStyle = '#e83a3a'; ctx.font = '700 12px Georgia'; ctx.textAlign = 'center'; ctx.fillText(['-10%', '-25%', '-50%'][(x + y) % 3], X + 20 + j, Y + 16);
        ctx.globalAlpha = 1;
      } else if (t === 'D') {
        const off = gateOpen * (B * T); if (Y - off + T < 0) continue;
        ctx.fillStyle = '#4a3420'; ctx.fillRect(X + 4, Y - off, T - 8, T); ctx.fillStyle = '#c8a050'; ctx.fillRect(X + 4, Y - off + 4, T - 8, 4); ctx.fillRect(X + 4, Y - off + 30, T - 8, 4);
      }
    }
  }
  for (let x = x0; x <= x1; x++) if (tileAt(x, B + 1) === 'L') {
    const X = x * T, Y = (B + 1) * T;
    if (ZONES[zoneAt(X)].style === 'office') {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) { const p = .5 + .5 * Math.sin(time * 4 + x + r * 2 + c); ctx.fillStyle = `rgb(${200 + 55 * p | 0},${40 + 30 * p | 0},${40 + 20 * p | 0})`; ctx.fillRect(X + c * 20 + 1, Y + r * 14 + 6, 18, 12); }
      if (x % 3 === 0) { ctx.fillStyle = '#fff0f0'; ctx.font = '700 9px monospace'; ctx.textAlign = 'left'; ctx.fillText('#REF!', X + 2, Y + 15); }
    } else {
      const gr = ctx.createLinearGradient(0, Y, 0, Y + 3 * T); gr.addColorStop(0, '#ffb030'); gr.addColorStop(.2, '#ff5a10'); gr.addColorStop(1, '#7a1000');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(X, Y + 3 * T); for (let i = 0; i <= 4; i++) { const xx = X + i * 10; ctx.lineTo(xx, Y + 6 + Math.sin(time * 3 + xx * .05) * 4); } ctx.lineTo(X + T, Y + 3 * T); ctx.fill();
      if (Math.random() < .02) parts.push({ x: X + Math.random() * T, y: Y + 4, vx: 0, vy: -120 - Math.random() * 160, life: .9, max: .9, col: '#ffcf50', g: 300, r: 2.5 });
    }
  }
}
function drawSpike(X, Y) {
  // procurement: rising prices as red arrows
  for (let i = 0; i < 2; i++) {
    const x = X + 4 + i * 18, h = 26 + Math.sin(time * 6 + X * .1 + i) * 3;
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(x - 2, Y + T - h + 11); ctx.lineTo(x + 7, Y + T - h - 2); ctx.lineTo(x + 16, Y + T - h + 11); ctx.fill();
    ctx.fillStyle = '#d82a2a'; ctx.beginPath(); ctx.moveTo(x, Y + T - h + 10); ctx.lineTo(x + 7, Y + T - h); ctx.lineTo(x + 14, Y + T - h + 10); ctx.fill(); ctx.fillRect(x + 4, Y + T - h + 9, 6, h - 9);
  }
  if ((X / T) % 4 === 0) { ctx.fillStyle = '#ffd0d0'; ctx.font = '700 9px Georgia'; ctx.textAlign = 'center'; ctx.fillText('₴↑', X + 20, Y + 6); }
}
function drawGateSign() {
  const X = GATE_X * T + T / 2, Y = (B - 4) * T;
  if (gateOpen >= 1 || X < cam.x - 200 || X > cam.x + VW + 200) return;
  ctx.save(); ctx.translate(X, Y - gateOpen * 300);
  ctx.fillStyle = 'rgba(20,10,30,.9)'; ctx.strokeStyle = '#ffd38a'; ctx.lineWidth = 3; rr(-80, -40, 160, 80, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd38a'; ctx.font = '700 30px DMT,Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText(lvl + ' / 26', 0, 4);
  ctx.font = '700 11px DMB,Georgia,serif'; ctx.fillText('Вхід лише з балансом 26', 0, 26); ctx.restore();
}
function drawLight(t) {
  const st = ZONES[zoneAt(t.x)].style;
  if (st === 'ware' || st === 'market') {
    ctx.strokeStyle = '#2a2a30'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(t.x, t.y - 400); ctx.lineTo(t.x, t.y - 14); ctx.stroke();
    ctx.fillStyle = st === 'ware' ? '#3a4050' : '#a02a3a'; ctx.beginPath(); ctx.moveTo(t.x - 18, t.y + 4); ctx.lineTo(t.x - 8, t.y - 14); ctx.lineTo(t.x + 8, t.y - 14); ctx.lineTo(t.x + 18, t.y + 4); ctx.fill();
    ctx.fillStyle = '#fff4d0'; ctx.beginPath(); ctx.ellipse(t.x, t.y + 4, 10, 4, 0, 0, 7); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .12; ctx.fillStyle = '#ffe8b0'; ctx.beginPath(); ctx.moveTo(t.x - 12, t.y + 4); ctx.lineTo(t.x - 110, t.y + 260); ctx.lineTo(t.x + 110, t.y + 260); ctx.lineTo(t.x + 12, t.y + 4); ctx.fill();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  } else if (st === 'office' || st === 'tower') {
    ctx.fillStyle = '#20283a'; ctx.fillRect(t.x - 22, t.y - 16, 44, 30); ctx.fillStyle = '#1d6f42'; ctx.fillRect(t.x - 19, t.y - 13, 38, 24);
    ctx.fillStyle = 'rgba(220,255,230,.8)'; for (let i = 0; i < 4; i++) ctx.fillRect(t.x - 16, t.y - 10 + i * 6, 12 + ((i * 7 + t.x) % 20), 2);
    ctx.fillStyle = '#20283a'; ctx.fillRect(t.x - 3, t.y + 14, 6, 8);
  } else {
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(t.x - 4, t.y, 8, 26); ctx.fillStyle = '#6a5030'; ctx.fillRect(t.x - 8, t.y - 2, 16, 6);
    const f = 1 + Math.sin(time * 14 + t.x) * .12;
    ctx.fillStyle = '#ff7a20'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 12 * f, 8, 16 * f, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe080'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 8 * f, 4, 9 * f, 0, 0, 7); ctx.fill();
    if (Math.random() < .05) parts.push({ x: t.x, y: t.y - 20, vx: (Math.random() - .5) * 30, vy: -60, life: 1.2, max: 1.2, col: '#ffa040', g: -20, r: 1.5 });
  }
}
const lightCol = t => ({ ware: '#ffe0a0', market: '#ff8aa0', office: '#5aff9a', tower: '#5aff9a' })[ZONES[zoneAt(t.x)].style] || '#ff8a30';
function drawCan(c) {
  const img = IMG['can' + c.i]; if (!img) return;
  const b = Math.sin(time * 3 + c.x) * 5, s = .62;
  ctx.save(); ctx.translate(c.x, c.y + b); ctx.rotate(Math.sin(time * 2 + c.x) * .12);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .55 + Math.sin(time * 5 + c.x) * .2;
  ctx.drawImage(glowSprite(CAN_COL[c.i]), -45, -45, 90, 90); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
  ctx.restore();
}
// stylised hero: comic-outlined body in the same palette as the toon head
const OUT = '#140a12', SKIN = '#d9a184', SKIN2 = '#b47a60', JEANS = '#34507e', TEE = '#18151d';
function limb(x, y, ang, len, w, col, end) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = OUT; rr(-w / 2 - 2, -2, w + 4, len + 4, w / 2 + 2); ctx.fill();
  ctx.fillStyle = col; rr(-w / 2, 0, w, len, w / 2); ctx.fill();
  if (end) end(len);
  ctx.restore();
}
function drawPlayer(p, scale = 1) {
  if (p.inv > 0 && state === 'play' && Math.floor(p.inv * 14) % 2) return;
  const x = p.x + p.w / 2, y = p.y + p.h;
  const moving = p.ground && Math.abs(p.vx) > 20, run = moving ? Math.sin(p.run * 2.2) : 0, air = !p.ground, f = p.face;
  const bob = moving ? Math.abs(Math.sin(p.run * 2.2)) * 2.5 : Math.sin(time * 3) * .8;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale / Math.sqrt(p.sq), scale * p.sq);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 0, 18, 4, 0, 0, 7); ctx.fill();
  if (p.buf[1] > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .5; ctx.drawImage(glowSprite('#ff3030'), -50, -100, 100, 110); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  ctx.translate(0, -bob);
  const shoe = len => { ctx.fillStyle = OUT; rr(-7 + f * 2, len - 3, 16, 8, 3); ctx.fill(); ctx.fillStyle = '#e8e8ec'; rr(-6 + f * 2, len - 2, 14, 5, 2); ctx.fill(); };
  const hand = len => { ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, len, 6, 0, 7); ctx.fill(); ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(0, len, 4.3, 0, 7); ctx.fill(); };
  const armAng = k => air ? -f * 2.4 * (k > 0 ? 1 : .7) : (p.cd > .2 && k > 0 ? -f * 1.9 : run * .8 * k);
  limb(-f * 11, -46, armAng(-1), 18, 9, SKIN2, hand);
  limb(-4, -22, air ? .3 * f : -run * .7, 20, 11, '#2a4268', shoe);
  limb(5, -22, air ? -.4 * f : run * .7, 20, 11, JEANS, shoe);
  ctx.fillStyle = OUT; rr(-18, -52, 36, 34, 10); ctx.fill();
  ctx.fillStyle = TEE; rr(-16, -50, 32, 30, 9); ctx.fill();
  if (IMG.print) { const pw = 24, ph = pw * IMG.print.height / IMG.print.width; ctx.save(); rr(-16, -50, 32, 30, 9); ctx.clip(); ctx.drawImage(IMG.print, -pw / 2, -46, pw, ph); ctx.restore(); }
  limb(f * 12, -47, armAng(1), 19, 10, SKIN, len => { ctx.fillStyle = OUT; rr(-7, -3, 14, 10, 4); ctx.fill(); ctx.fillStyle = TEE; rr(-5.5, -1.5, 11, 7.5, 3); ctx.fill(); hand(len); });
  if (IMG.head) {
    const hw = 46, hh = hw * IMG.head.height / IMG.head.width;
    ctx.save(); ctx.translate(0, -44); ctx.rotate(p.vx / 2600 + (air ? -f * .06 : 0));
    if (f < 0) ctx.scale(-1, 1);
    ctx.drawImage(IMG.head, -hw / 2, -hh + 4, hw, hh); ctx.restore();
  }
  if (p.shield) { ctx.strokeStyle = `rgba(140,210,255,${.5 + .3 * Math.sin(time * 6)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -48, 34, 56, 0, 0, 7); ctx.stroke(); }
  if (p.buf[6] > 0) { ctx.strokeStyle = `hsl(${time * 600 % 360},100%,65%)`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(0, -48, 36, 58, 0, 0, 7); ctx.stroke(); }
  ctx.restore();
}
function drawFoe(e) {
  ctx.globalAlpha = e.dead ? Math.max(0, 1 - e.dead) : 1;
  const cx = e.x + e.w / 2, by = e.y + e.h, hurt = e.hurt > 0, st = ZONES[zoneAt(e.x)].style;
  if (e.type === 'slime') {
    const s = 1 + Math.sin(e.t * 8) * .08, d = Math.sign(e.vx);
    const g = ctx.createRadialGradient(cx - 6, e.y + 6, 2, cx, e.y + 14, 24); g.addColorStop(0, hurt ? '#fff' : '#c8a0ff'); g.addColorStop(1, hurt ? '#f88' : '#6a3aa0');
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(cx, by - 13 * s, 20 / s, 16 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, by - 13 * s, 18 / s, 14 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - 6 + d * 3, by - 17, 4, 0, 7); ctx.arc(cx + 6 + d * 3, by - 17, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#123'; ctx.beginPath(); ctx.arc(cx - 5 + d * 4, by - 17, 2, 0, 7); ctx.arc(cx + 7 + d * 4, by - 17, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd23a'; ctx.font = '700 12px Georgia'; ctx.textAlign = 'center'; ctx.fillText('?', cx, by - 30 * s);
  } else if (e.type === 'bat' && st !== 'dungeon' && st !== 'vault') {
    const f = Math.sin(e.t * 18);
    ctx.fillStyle = '#f4f0e6'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 4, e.y + 8); ctx.lineTo(cx - 24, e.y + 2 + 10 * f); ctx.lineTo(cx - 8, e.y + 16); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 4, e.y + 8); ctx.lineTo(cx + 24, e.y + 2 + 10 * f); ctx.lineTo(cx + 8, e.y + 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = hurt ? '#fbb' : '#fff'; ctx.fillRect(cx - 10, e.y - 2, 20, 26); ctx.strokeRect(cx - 10, e.y - 2, 20, 26);
    ctx.fillStyle = '#d82a2a'; ctx.font = '700 15px Georgia'; ctx.textAlign = 'center'; ctx.fillText('!', cx, e.y + 17);
    ctx.fillStyle = '#9aa'; ctx.fillRect(cx - 7, e.y + 2, 14, 2);
  } else if (e.type === 'bat') {
    const f = Math.sin(e.t * 22);
    ctx.fillStyle = hurt ? '#fff' : '#3a2050';
    ctx.beginPath(); ctx.moveTo(cx, e.y + 11); ctx.quadraticCurveTo(cx - 14, e.y - 6 * f, cx - 26, e.y + 4 + 8 * f); ctx.lineTo(cx - 10, e.y + 16); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, e.y + 11); ctx.quadraticCurveTo(cx + 14, e.y - 6 * f, cx + 26, e.y + 4 + 8 * f); ctx.lineTo(cx + 10, e.y + 16); ctx.fill();
    ctx.fillStyle = hurt ? '#fff' : '#5a3278'; ctx.beginPath(); ctx.arc(cx, e.y + 12, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff4060'; ctx.fillRect(cx - 5, e.y + 9, 3, 3); ctx.fillRect(cx + 2, e.y + 9, 3, 3);
  } else if (e.type === 'skel') {
    const s = Math.sin(e.t * 10) * (Math.abs(e.vx) > 0 ? 1 : 0), c = hurt ? '#ff9a9a' : '#e8e2d0', d = Math.sign(e.vx) || 1;
    ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, by - 22); ctx.lineTo(cx - 6 + s * 5, by); ctx.moveTo(cx, by - 22); ctx.lineTo(cx + 6 - s * 5, by); ctx.moveTo(cx, by - 22); ctx.lineTo(cx, by - 44); ctx.stroke();
    ctx.fillStyle = '#2a3046'; ctx.fillRect(cx - 11, by - 44, 22, 22); ctx.fillStyle = '#d82a2a'; ctx.beginPath(); ctx.moveTo(cx - 3, by - 44); ctx.lineTo(cx + 3, by - 44); ctx.lineTo(cx, by - 28); ctx.fill();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx, by - 51, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#200'; ctx.fillRect(cx - 5, by - 54, 3, 4); ctx.fillRect(cx + 2, by - 54, 3, 4);
    ctx.fillStyle = '#8a6038'; ctx.fillRect(cx + d * 12 - 7, by - 46, 14, 18); ctx.fillStyle = '#fff'; ctx.fillRect(cx + d * 12 - 5, by - 42, 10, 12); ctx.fillStyle = '#888'; ctx.fillRect(cx + d * 12 - 4, by - 39, 8, 1); ctx.fillRect(cx + d * 12 - 4, by - 35, 8, 1);
  } else if (e.type === 'golem') drawGolem(e, hurt);
  if (!e.dead && e.hp < e.max && e.type !== 'golem') { ctx.fillStyle = '#000a'; ctx.fillRect(cx - 18, e.y - 12, 36, 5); ctx.fillStyle = '#ff5050'; ctx.fillRect(cx - 18, e.y - 12, 36 * e.hp / e.max, 5); }
  ctx.globalAlpha = 1;
}
function drawGolem(e, hurt) {
  const cx = e.x + e.w / 2, by = e.y + e.h, w = e.w, sw = Math.sin(e.t * 4) * .3;
  const box = (x, y, bw, bh) => { ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 2, bw + 4, bh + 4); ctx.fillStyle = hurt ? '#e8b0a0' : '#b8864a'; ctx.fillRect(x, y, bw, bh); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, y + bh / 2 - 2, bw, 4); ctx.fillStyle = '#e0c080'; ctx.fillRect(x + bw / 2 - 4, y, 8, bh); };
  box(cx - 36, by - 40, 26, 40); box(cx + 10, by - 40, 26, 40);
  box(cx - w / 2, by - 112, w, 74);
  for (let i = 0; i < 3; i++) { const img = IMG['can' + (i * 3 + 1) % 10]; if (img) ctx.drawImage(img, cx - 34 + i * 24, by - 102, 20, 38); }
  box(cx - 26, by - 146, 52, 38);
  ctx.save(); ctx.translate(cx - w / 2 - 6, by - 104); ctx.rotate(.3 + sw); box(-12, 0, 24, 60); ctx.restore();
  ctx.save(); ctx.translate(cx + w / 2 + 6, by - 104); ctx.rotate(-.3 - sw); box(-12, 0, 24, 60); ctx.restore();
  ctx.fillStyle = '#7cff4a'; ctx.shadowColor = '#7cff4a'; ctx.shadowBlur = 16; ctx.fillRect(cx - 16, by - 132, 10, 6); ctx.fillRect(cx + 6, by - 132, 10, 6); ctx.shadowBlur = 0;
  ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.strokeRect(cx - 19, by - 135, 16, 12); ctx.strokeRect(cx + 3, by - 135, 16, 12); ctx.beginPath(); ctx.moveTo(cx - 3, by - 130); ctx.lineTo(cx + 3, by - 130); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillRect(cx - 30, by - 60, 60, 14); ctx.fillStyle = '#d82a2a'; ctx.font = '700 10px Georgia'; ctx.textAlign = 'center'; ctx.fillText('РЕВІЗІЯ', cx, by - 50);
}
function drawDie(d) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.r);
  ctx.fillStyle = '#fff6e0'; ctx.strokeStyle = '#8a5a20'; ctx.lineWidth = 2;
  ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 - 1.57; ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); } ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(-9.5, 5.5); ctx.lineTo(9.5, 5.5); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#5a3010'; ctx.font = '700 8px Georgia'; ctx.textAlign = 'center'; ctx.fillText(d.face, 0, 3);
  ctx.restore();
}
function drawPrincess(x, y, happy) {
  const bob = Math.sin(time * (happy ? 8 : 2)) * (happy ? 4 : 1);
  ctx.save(); ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, -bob, 18, 4, 0, 0, 7); ctx.fill();
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(-10, -42); ctx.lineTo(10, -42); ctx.lineTo(23, 1); ctx.lineTo(-23, 1); ctx.fill();
  const g = ctx.createLinearGradient(0, -40, 0, 0); g.addColorStop(0, '#ff8ad0'); g.addColorStop(1, '#c03a8a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-8, -40); ctx.lineTo(8, -40); ctx.lineTo(20, -1); ctx.lineTo(-20, -1); ctx.fill();
  ctx.fillStyle = SKIN; ctx.fillRect(-12, -38, 4, 14); ctx.fillRect(8, -38, 4, 14);
  if (happy) { ctx.fillRect(-16, -54, 4, 16); ctx.fillRect(12, -54, 4, 16); }
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, -52, 15, 17, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e9b23a'; ctx.beginPath(); ctx.ellipse(0, -52, 13, 15, 0, 0, 7); ctx.fill(); ctx.fillRect(-13, -52, 26, 20);
  ctx.fillStyle = '#f4c7a8'; ctx.beginPath(); ctx.arc(0, -50, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#222'; ctx.fillRect(-4, -52, 2, 3); ctx.fillRect(2, -52, 2, 3);
  ctx.strokeStyle = '#b04060'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -47, 3, .2, 2.9); ctx.stroke();
  ctx.fillStyle = '#ffd040'; ctx.beginPath(); ctx.moveTo(-8, -63); ctx.lineTo(-8, -70); ctx.lineTo(-4, -66); ctx.lineTo(0, -72); ctx.lineTo(4, -66); ctx.lineTo(8, -70); ctx.lineTo(8, -63); ctx.fill();
  ctx.restore();
}
function drawCage() {
  const x = CAGE.x, y = CAGE.y;
  drawPrincess(x, y, CAGE.open > 0);
  ctx.strokeStyle = '#a0a6b8'; ctx.lineWidth = 4; ctx.fillStyle = '#4a4a5a'; ctx.fillRect(x - 40, y - 6, 80, 6);
  ctx.save(); ctx.translate(0, -CAGE.open * 140);
  ctx.fillRect(x - 40, y - 100, 80, 8);
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x - 36 + i * 14.4, y - 92); ctx.lineTo(x - 36 + i * 14.4, y - 6); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(x, y - 100); ctx.lineTo(x, y - 400); ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  if (state === 'end' && endT > 2) return;
  if (!boss || !boss.dead) { if (Math.abs(pl.x - x) < 520) bubble(x - 60, y - 120, 'Рятуй! Мене рахують як залишок!'); }
  else if (CAGE.open >= 1) bubble(x - 50, y - 92, PEDESTAL.taken ? 'З днем народження!' : 'Мій герой! Візьми кухоль!');
}
function bubble(x, y, text) {
  ctx.font = '700 14px DMB,Georgia,serif'; const w = ctx.measureText(text).width + 20;
  ctx.fillStyle = 'rgba(255,250,240,.95)'; rr(x - w / 2, y - 26, w, 28, 10); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 6, y + 2); ctx.lineTo(x, y + 10); ctx.lineTo(x + 6, y + 2); ctx.fill();
  ctx.fillStyle = '#5a2040'; ctx.textAlign = 'center'; ctx.fillText(text, x, y - 7);
}
function drawPedestal() {
  if (PEDESTAL.show <= 0) return;
  const x = PEDESTAL.x, y = PEDESTAL.y;
  ctx.globalAlpha = PEDESTAL.show;
  ctx.fillStyle = '#5a4a6a'; ctx.fillRect(x - 22, y - 44, 44, 44); ctx.fillStyle = '#c8a050'; ctx.fillRect(x - 28, y - 50, 56, 8);
  if (!PEDESTAL.taken && IMG.mug) {
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glowSprite('#ffc060'), x - 70, y - 160, 140, 140); ctx.globalCompositeOperation = 'source-over';
    const m = IMG.mug, s = .55, b = Math.sin(time * 3) * 4; ctx.drawImage(m, x - m.width * s / 2, y - 50 - m.height * s + b, m.width * s, m.height * s);
    if (Math.abs(pl.x - x) < 300) bubble(x, y - 130 + b, 'Легендарний кухоль-тримач');
  }
  ctx.globalAlpha = 1;
}
function signBox(s) { ctx.font = '700 13px DMB,Georgia,serif'; const w = Math.max(120, ctx.measureText(s.text).width + 22); return { x: s.x - w / 2, y: s.y - 76, w, h: 76 }; }
function drawSign(s) {
  const b = signBox(s);
  ctx.fillStyle = '#4a3020'; ctx.fillRect(s.x - 3, s.y - 40, 6, 40);
  ctx.fillStyle = OUT; rr(b.x - 2, s.y - 76, b.w + 4, 40, 7); ctx.fill();
  ctx.fillStyle = '#9a6a3c'; rr(b.x, s.y - 74, b.w, 36, 6); ctx.fill();
  ctx.fillStyle = '#fff1d0'; ctx.textAlign = 'center'; ctx.fillText(s.text, s.x, s.y - 51);
}
function drawCheckpoint(c) {
  ctx.fillStyle = '#6a6a7a'; ctx.fillRect(c.x - 3, c.y - 70, 6, 70);
  ctx.save(); ctx.translate(c.x, c.y - 86 + Math.sin(time * 3) * 3);
  ctx.fillStyle = OUT; ctx.fillRect(-15, -15, 30, 30); ctx.fillStyle = c.on ? '#2e86c1' : '#4a4a5a'; ctx.fillRect(-13, -13, 26, 26);
  ctx.fillStyle = '#dfe6e3'; ctx.fillRect(-8, -13, 16, 9); ctx.fillStyle = c.on ? '#2e86c1' : '#4a4a5a'; ctx.fillRect(2, -11, 4, 6);
  ctx.fillStyle = '#fff'; ctx.fillRect(-9, 2, 18, 11); ctx.restore();
}
let lightCv, lightCtx;
function lights() {
  const L = lightCv, lc = lightCtx, k = .5;
  lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, L.width, L.height);
  const st = ZONES[zoneAt(cam.x + VW / 2)].style;
  lc.fillStyle = state === 'end' ? 'rgba(10,5,25,.3)' : (st === 'dungeon' || st === 'vault' ? 'rgba(8,4,22,.72)' : 'rgba(6,6,16,.6)'); lc.fillRect(0, 0, L.width, L.height);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => { x = (x - cam.x) * k; y = (y - cam.y) * k; r *= k; if (x < -r || x > L.width + r || y < -r || y > L.height + r) return; lc.drawImage(holeSprite, x - r, y - r, r * 2, r * 2); };
  const glow = [];
  for (const t of ents.torches) { const s = ZONES[zoneAt(t.x)].style, hang = s === 'ware' || s === 'market'; hole(t.x, t.y + (hang ? 90 : -10), (hang ? 280 : 230) + Math.sin(time * 9 + t.x) * (hang ? 2 : 12)); glow.push([t.x, t.y - 10, 150, lightCol(t), .3]); }
  hole(pl.x + 13, pl.y + 25, 200);
  for (const c of cans) if (!c.got) { hole(c.x, c.y, 90); glow.push([c.x, c.y, 70, CAN_COL[c.i], .25]); }
  for (let x = Math.floor(cam.x / T); x < (cam.x + VW) / T; x += 2) if (tileAt(x, B + 1) === 'L') { hole(x * T + T, (B + 1) * T, 150); glow.push([x * T + T, (B + 1) * T, 120, '#ff3a10', .3]); }
  for (const s of ents.signs) hole(s.x, s.y - 56, 130);
  for (const d of dice) { hole(d.x, d.y, 70); glow.push([d.x, d.y, 50, '#fff0b0', .4]); }
  for (const c of ents.checkpoints) if (c.on) { hole(c.x, c.y - 80, 110); glow.push([c.x, c.y - 80, 70, '#5ad0ff', .3]); }
  if (boss && !boss.dead) { hole(boss.x + boss.w / 2, boss.y + 30, 260); glow.push([boss.x + boss.w / 2, boss.y + 20, 90, '#7cff4a', .3]); }
  hole(CAGE.x, CAGE.y - 40, 170); glow.push([CAGE.x, CAGE.y - 40, 110, '#ff7ad0', .25]);
  if (PEDESTAL.show) hole(PEDESTAL.x, PEDESTAL.y - 70, 220);
  if (gateOpen < 1) { hole(GATE_X * T + 20, (B - 4) * T, 140); glow.push([GATE_X * T + 20, (B - 4) * T, 120, '#ffd38a', .2]); }
  for (const p of parts) if (p.r > 2.5) hole(p.x, p.y, 30);
  ctx.drawImage(L, cam.x, cam.y, VW, VH);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, c, a] of glow) { if (x < cam.x - r || x > cam.x + VW + r) continue; ctx.globalAlpha = a; ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function drawBg() {
  const cx = cam.x + VW / 2, z = zoneAt(cx), Z = ZONES[z], N = ZONES[z + 1];
  const mix = N ? Math.max(0, Math.min(1, (cx - (N.x0 * T - 300)) / 600)) : 0;
  const layer = (style, a) => {
    if (a <= 0) return; const [far, mid] = BG[style]; ctx.globalAlpha = a;
    const fx = -(cam.x * .1) % far.width; for (let i = 0; fx + i * far.width < VW; i++) ctx.drawImage(far, fx + i * far.width, 0);
    const mx = -(cam.x * .35) % mid.width, my = -(cam.y - (B * T - VH)) * .3; for (let i = 0; mx + i * mid.width < VW; i++) ctx.drawImage(mid, mx + i * mid.width, my);
  };
  layer(Z.style, 1); if (N && mix > 0) layer(N.style, mix);
  ctx.globalAlpha = 1;
}
function draw() {
  ctx.setTransform(SC * DPR, 0, 0, SC * DPR, 0, 0);
  ctx.fillStyle = '#0b0714'; ctx.fillRect(0, 0, VW, VH);
  if (state === 'title') { titleScreen(); return; }
  drawBg();
  const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake;
  ctx.save(); ctx.translate(-cam.x + sx, -cam.y + sy);
  for (const t of ents.torches) drawLight(t);
  for (const c of ents.checkpoints) drawCheckpoint(c);
  drawTiles();
  for (const s of ents.signs) drawSign(s);
  drawGateSign();
  for (const m of ents.movers) { const S = tileStyle(Math.floor(m.x / T)); for (let i = 0; i < m.w / T; i++) ctx.drawImage(S.plank, m.x + i * T, m.y); ctx.fillStyle = 'rgba(160,120,255,.5)'; ctx.fillRect(m.x, m.y + 14, m.w, 3); }
  drawPedestal(); drawCage();
  for (const c of cans) if (!c.got) drawCan(c);
  for (const e of enemies) drawFoe(e);
  for (const r of rocks) { ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.r); ctx.fillStyle = OUT; ctx.fillRect(-15, -13, 30, 26); ctx.fillStyle = '#c8945a'; ctx.fillRect(-13, -11, 26, 22); ctx.fillStyle = '#e0c080'; ctx.fillRect(-3, -11, 6, 22); ctx.restore(); }
  for (const w of waves) { ctx.fillStyle = 'rgba(255,140,50,.85)'; ctx.beginPath(); ctx.moveTo(w.x - 20, B * T); ctx.lineTo(w.x, B * T - 30); ctx.lineTo(w.x + 20, B * T); ctx.fill(); }
  if (state === 'end') drawEndHero(); else drawPlayer(pl);
  for (const d of dice) drawDie(d);
  for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.col; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
  ctx.globalAlpha = 1;
  lights();
  for (const p of pops) { ctx.globalAlpha = Math.min(1, p.life / p.max * 2); ctx.font = `700 ${p.size}px DMB,Georgia,serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#1a0a10'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * .6})`; ctx.fillRect(0, 0, VW, VH); }
  drawCard();
  if (state === 'play') hud();
  if (state === 'end') endScreen();
}
function drawEndHero() {
  const t = endT, x = pl.x + pl.w / 2, y = pl.y + pl.h;
  drawPlayer({ ...pl, vx: 0, ground: true, inv: 0, sq: 1 });
  if (!IMG.mug) return;
  const m = IMG.mug, s = .42, mx = x + 30, my = y - 70 - Math.min(1, t / .8) * 40;
  const ci = IMG.can4, cs = .52, drop = Math.min(1, Math.max(0, (t - .9) / .6));
  if (t > .7 && drop < 1) ctx.drawImage(ci, mx - ci.width * cs / 2, my - 140 + drop * 100 - ci.height * cs / 2, ci.width * cs, ci.height * cs);
  if (drop >= 1) ctx.drawImage(ci, mx - ci.width * cs / 2, my - 52 - ci.height * cs / 2, ci.width * cs, ci.height * cs);
  ctx.drawImage(m, mx - m.width * s / 2, my - m.height * s / 2, m.width * s, m.height * s);
  if (drop >= 1 && !pl.cheered) { pl.cheered = 1; SFX.crit(); burst(mx, my - 40, '#ffd38a', 50, 380, 1.4, 300); shake = 10; }
}
// cinematic title cards: letterbox bars, kicker, big gold title, joke line
function drawCard() {
  if (!cards.length) return;
  const c = cards[0], t = c.t, d = c.dur, inA = Math.min(1, t / .35), outA = Math.min(1, (d - t) / .4), a = Math.max(0, Math.min(inA, outA));
  const bar = 46 * a;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, bar); ctx.fillRect(0, VH - bar, VW, bar);
  const cy = VH * .42, k = 1 + (1 - inA) * .25;
  ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, cy - 80, 0, cy + 80); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(8,4,18,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, cy - 80, VW, 160);
  ctx.textAlign = 'center';
  ctx.font = '700 13px DMT,Georgia,serif'; ctx.fillStyle = '#c8b8d8'; spaced(c.kicker.toUpperCase(), VW / 2, cy - 42, 4);
  ctx.translate(VW / 2, cy + 10); ctx.scale(k, k);
  const fs = Math.min(56, VW * .9 / (c.title.length * .62));
  ctx.font = `700 ${fs}px DMT,Georgia,serif`;
  const tg = ctx.createLinearGradient(0, -fs * .8, 0, fs * .2); tg.addColorStop(0, '#fff6d8'); tg.addColorStop(.5, c.col); tg.addColorStop(1, '#a86a20');
  ctx.lineWidth = 8; ctx.strokeStyle = '#120818'; ctx.strokeText(c.title, 0, 0);
  ctx.shadowColor = c.col; ctx.shadowBlur = 18; ctx.fillStyle = tg; ctx.fillText(c.title, 0, 0); ctx.shadowBlur = 0;
  ctx.restore();
  ctx.save(); ctx.globalAlpha = a;
  const lw = Math.min(1, t / .8) * 220; ctx.fillStyle = c.col; ctx.fillRect(VW / 2 - lw, cy + 24, lw * 2, 2);
  ctx.globalAlpha = a * Math.min(1, Math.max(0, (t - .4) / .4));
  ctx.font = 'italic 17px DMB,Georgia,serif'; ctx.fillStyle = '#f4e6d0'; ctx.textAlign = 'center'; ctx.fillText(c.sub, VW / 2, cy + 50);
  ctx.restore();
}
function spaced(s, x, y, sp) { const w = ctx.measureText(s).width + sp * (s.length - 1); let cx = x - w / 2; ctx.textAlign = 'left'; for (const ch of s) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + sp; } ctx.textAlign = 'center'; }
function hud() {
  ctx.save();
  ctx.fillStyle = 'rgba(15,8,26,.72)'; rr(10, 10, 300, 62, 14); ctx.fill(); ctx.strokeStyle = 'rgba(255,200,100,.6)'; ctx.lineWidth = 2; ctx.stroke();
  if (IMG.head) { ctx.save(); rr(16, 14, 42, 54, 10); ctx.clip(); ctx.drawImage(IMG.head, 14, 12, 46, 46 * IMG.head.height / IMG.head.width); ctx.restore(); }
  ctx.fillStyle = '#ffd38a'; ctx.font = '700 15px DMT,Georgia,serif'; ctx.textAlign = 'left'; ctx.fillText('НАЗАР · LVL ' + lvl, 66, 30);
  ctx.fillStyle = '#9aa'; ctx.font = '10px DMB,Georgia,serif'; ctx.fillText('ОБЛІК БАНОК', 66, 43);
  ctx.fillStyle = '#000'; rr(66, 48, 150, 10, 5); ctx.fill();
  const g = ctx.createLinearGradient(66, 0, 216, 0); g.addColorStop(0, '#1d6f42'); g.addColorStop(1, '#8cf04a'); ctx.fillStyle = g; rr(66, 48, Math.max(10, 150 * lvl / 26), 10, 5); ctx.fill();
  ctx.fillStyle = '#ccb'; ctx.font = '700 11px DMB,Georgia,serif'; ctx.fillText(lvl + '/26', 222, 57);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i < pl.hp ? '#ff4a6a' : '#3a2a3a'; heart(262 + (i % 3) * 15, 28 + (i > 2 ? 20 : 0), 6); }
  if (pl.shield) { ctx.fillStyle = '#8fd0ff'; ctx.beginPath(); ctx.arc(300, 48, 6, 0, 7); ctx.fill(); }
  let bx = 14;
  for (let i = 0; i < 10; i++) if (pl.buf[i] > 0) {
    const img = IMG['can' + i], k = pl.buf[i] / BUFFS[i].t;
    ctx.fillStyle = 'rgba(15,8,26,.72)'; rr(bx, 78, 34, 46, 8); ctx.fill();
    if (img) ctx.drawImage(img, bx + 9, 81, 16, 31);
    ctx.fillStyle = CAN_COL[i]; ctx.fillRect(bx + 4, 116, 26 * k, 4);
    bx += 38;
  }
  ctx.restore();
  if (toasts.length && !cards.length) {
    const t = toasts[0], a = Math.min(1, (t.max - t.life) * 5, t.life * 3);
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.font = '700 24px DMT,Georgia,serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#120818'; ctx.strokeText(t.text, VW / 2, 104); ctx.fillStyle = t.col; ctx.fillText(t.text, VW / 2, 104);
    if (t.sub) { ctx.font = '700 15px DMB,Georgia,serif'; ctx.lineWidth = 4; ctx.strokeText(t.sub, VW / 2, 128); ctx.fillStyle = '#f4e6d0'; ctx.fillText(t.sub, VW / 2, 128); }
    ctx.globalAlpha = 1;
  }
  if (boss && !boss.dead) {
    ctx.fillStyle = 'rgba(15,8,26,.75)'; rr(VW / 2 - 200, 14, 400, 34, 10); ctx.fill();
    ctx.fillStyle = '#5a1a1a'; ctx.fillRect(VW / 2 - 190, 32, 380, 10); ctx.fillStyle = '#7cff4a'; ctx.fillRect(VW / 2 - 190, 32, 380 * boss.hp / boss.max, 10);
    ctx.fillStyle = '#ffd38a'; ctx.font = '700 11px DMB,Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText('ГОЛЕМ РЕВІЗІЇ', VW / 2, 27);
  }
}
function heart(x, y, s) { ctx.beginPath(); ctx.moveTo(x, y + s * .9); ctx.bezierCurveTo(x - s * 1.6, y - s * .2, x - s * .6, y - s * 1.3, x, y - s * .3); ctx.bezierCurveTo(x + s * .6, y - s * 1.3, x + s * 1.6, y - s * .2, x, y + s * .9); ctx.fill(); }
// title: a surprise — no name, no face, just a mystery gift
function titleScreen() {
  const k = VH / 540, W2 = VW / k; ctx.save(); ctx.scale(k, k);
  const g = ctx.createRadialGradient(W2 / 2, 260, 40, W2 / 2, 260, 600); g.addColorStop(0, '#3a1a5a'); g.addColorStop(1, '#0b0714'); ctx.fillStyle = g; ctx.fillRect(0, 0, W2, 540);
  for (let i = 0; i < 70; i++) { const x = (i * 137.5 + time * 8 * (i % 3 + 1)) % W2, y = (i * 61.3) % 540; ctx.fillStyle = `rgba(255,220,150,${.2 + .3 * Math.sin(time * 2 + i)})`; ctx.fillRect(x, y, 2, 2); }
  const cx = W2 / 2;
  ctx.textAlign = 'center';
  ctx.font = '700 22px DMT,Georgia,serif'; ctx.fillStyle = '#f4e6d0'; spaced('З ДНЕМ НАРОДЖЕННЯ!', cx, 64, 3);
  ctx.font = 'italic 17px DMB,Georgia,serif'; ctx.fillStyle = '#c8b8d8'; ctx.fillText('Сьогодні хтось отримує', cx, 98);
  ctx.font = '700 72px DMT,Georgia,serif'; ctx.lineWidth = 10; ctx.strokeStyle = '#120818'; ctx.strokeText('LEVEL 26', cx, 168);
  const tg = ctx.createLinearGradient(0, 110, 0, 170); tg.addColorStop(0, '#fff6d8'); tg.addColorStop(.5, '#ffd38a'); tg.addColorStop(1, '#a86a20'); ctx.fillStyle = tg; ctx.shadowColor = '#ffb040'; ctx.shadowBlur = 24; ctx.fillText('LEVEL 26', cx, 168); ctx.shadowBlur = 0;
  const by = 300 + Math.sin(time * 3) * 6, sh = Math.sin(time * 9) * (Math.sin(time * 1.3) > .7 ? .08 : 0);
  ctx.drawImage(glowSprite('#b060ff'), cx - 130, by - 130, 260, 260);
  ctx.save(); ctx.translate(cx, by); ctx.rotate(sh);
  ctx.fillStyle = OUT; ctx.fillRect(-56, -36, 112, 86); ctx.fillStyle = '#7a3ad0'; ctx.fillRect(-52, -32, 104, 78);
  ctx.fillStyle = OUT; ctx.fillRect(-62, -58, 124, 30); ctx.fillStyle = '#9a5af0'; ctx.fillRect(-58, -54, 116, 22);
  ctx.fillStyle = '#ffd23a'; ctx.fillRect(-9, -54, 18, 100); ctx.beginPath(); ctx.ellipse(-20, -66, 20, 12, -.4, 0, 7); ctx.ellipse(20, -66, 20, 12, .4, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '700 40px Georgia'; ctx.fillText('?', -32, 24); ctx.fillText('?', 32, 24);
  ctx.restore();
  ctx.font = '15px DMB,Georgia,serif'; ctx.fillStyle = '#e0d0c0';
  ctx.fillText('26 рівнів. 10 смаків зілля. 1 ревізор. Один іменинник.', cx, 398);
  for (let i = 0; i < 10; i++) { const img = IMG['can' + i]; if (img) { const s = .3, b = Math.sin(time * 3 + i) * 3; ctx.drawImage(img, cx - 180 + i * 40 - img.width * s / 2, 410 + b, img.width * s, img.height * s); } }
  const pulse = 1 + Math.sin(time * 4) * .04;
  ctx.save(); ctx.translate(cx, 484); ctx.scale(pulse, pulse);
  ctx.fillStyle = OUT; rr(-148, -30, 296, 60, 30); ctx.fill(); ctx.fillStyle = '#ffb840'; rr(-144, -26, 288, 52, 26); ctx.fill();
  ctx.fillStyle = '#2a1408'; ctx.font = '700 22px DMB,Georgia,serif'; ctx.fillText(loaded ? '▶ ВІДКРИТИ СЮРПРИЗ' : 'Завантаження…', 0, 8); ctx.restore();
  ctx.font = '11px DMB,Georgia,serif'; ctx.fillStyle = '#8a7a90'; ctx.fillText(touch ? '◀ ▶ рух · ▲ стрибок · D20 кидок кубика' : '← → рух · Пробіл стрибок · X кидок D20 · M звук', cx, 528);
  ctx.restore();
}
function endScreen() {
  const a = Math.min(1, Math.max(0, (endT - 2.2) / .8)); if (a <= 0) return;
  const k = VH / 540, W2 = VW / k;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(8,4,18,.65)'; ctx.fillRect(0, 0, VW, VH); ctx.scale(k, k);
  const cx = W2 / 2;
  if (IMG.toast) { const h = 330, w = h * IMG.toast.width / IMG.toast.height; ctx.drawImage(glowSprite('#ffb040'), cx - 440, 60, 400, 400); ctx.drawImage(IMG.toast, cx - 250 - w / 2, 540 - h, w, h); }
  ctx.save(); ctx.translate(cx - 30, 520); ctx.scale(1.5, 1.5); drawPrincess(0, 0, true); ctx.restore();
  ctx.textAlign = 'center'; const tx = cx + 210;
  ctx.font = '700 54px DMT,Georgia,serif'; ctx.lineWidth = 8; ctx.strokeStyle = '#120818'; ctx.strokeText('LVL 26!', tx, 110); ctx.fillStyle = '#ffd38a'; ctx.fillText('LVL 26!', tx, 110);
  ctx.font = '700 26px DMT,Georgia,serif'; ctx.fillStyle = '#ff7ab0'; ctx.fillText('З днем народження, Назаре!', tx, 156);
  ctx.font = '16px DMB,Georgia,serif'; ctx.fillStyle = '#f0e0d0';
  ['Річний звіт: 26 банок оприбутковано,', 'недостач 0, ревізію пройдено,', 'принцесу врятовано. Будьмо!'].forEach((l, i) => ctx.fillText(l, tx, 200 + i * 24));
  ctx.font = '700 15px DMB,Georgia,serif'; ctx.fillStyle = '#9fe0ff'; ctx.fillText(`Час ${fmt(endTime - startTime)} · Падінь ${deaths} · Ворогів ${kills}`, tx, 290);
  ctx.restore();
}
const fmt = ms => { const s = ms / 1000 | 0; return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

// ---------- leaderboard & wishes (HTML panel) ----------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function api(path, body) {
  const r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (!r.ok) throw new Error(await r.text()); return r.json();
}
function panel(html) { const p = $('panel'); p.innerHTML = '<div class="card">' + html + '</div>'; p.style.display = 'flex'; return p; }
function closePanel() { $('panel').style.display = 'none'; }
async function scoresHtml(mine) {
  try {
    const { scores } = await api('scores');
    if (!scores.length) return '<p class="mut">Поки порожньо. Будь першим!</p>';
    return '<table><tr><th>#</th><th>Гравець</th><th>Час</th><th>Падінь</th></tr>' + scores.map((s, i) => `<tr class="${s.id === mine ? 'me' : ''}"><td>${i + 1}</td><td>${esc(s.name)}</td><td>${fmt(s.ms)}</td><td>${s.deaths}</td></tr>`).join('') + '</table>';
  } catch (e) { return '<p class="mut">Таблиця тимчасово недоступна</p>'; }
}
async function showBoard() {
  panel('<h2>🏆 Турнірна таблиця</h2><div id="sc"><p class="mut">Завантаження…</p></div><div class="row"><button class="btn" id="cl">Закрити</button></div>');
  $('cl').onclick = closePanel; $('sc').innerHTML = await scoresHtml();
}
function showFinishPanel() {
  const name = localStorage.getItem('l26name') || '';
  panel(`<h2>Пройдено за ${fmt(endTime - startTime)}!</h2>
    <label>Твоє ім’я для турнірної таблиці</label><input id="nm" maxlength="24" value="${esc(name)}" placeholder="Наприклад, Оля">
    <label>Побажання Назару <span class="mut">(необов’язково)</span></label><textarea id="ws" maxlength="400" rows="3" placeholder="Бажаю, щоб залишки завжди сходились…"></textarea>
    <div class="row"><button class="btn" id="sv">Записатись</button><button class="btn ghost" id="sk">Пропустити</button></div><p class="mut" id="er"></p>`);
  $('sk').onclick = () => afterSubmit(null);
  $('sv').onclick = async () => {
    const nm = $('nm').value.trim(), ws = $('ws').value.trim();
    if (!nm) { $('er').textContent = 'Введи ім’я'; return; }
    $('sv').disabled = true; try { localStorage.setItem('l26name', nm); } catch (e) { }
    try {
      const r = await api('score', { name: nm, ms: Math.round(endTime - startTime), deaths, kills, lvl });
      if (ws) await api('wish', { name: nm, text: ws });
      afterSubmit(r.id);
    } catch (e) { const m = String(e.message); $('er').textContent = m.includes('rate') ? 'Забагато спроб, зачекай 10 хвилин' : m.includes('run') ? 'Цей забіг не зараховано' : 'Не вдалося зберегти, спробуй ще раз'; $('sv').disabled = false; }
  };
}
async function afterSubmit(id) {
  panel('<h2>🏆 Турнірна таблиця</h2><div id="sc"><p class="mut">Завантаження…</p></div><h2>💌 Побажання Назару</h2><div id="wl" class="wl"><p class="mut">Завантаження…</p></div><div class="row"><button class="btn" id="ag">↻ Ще раз</button></div>');
  $('ag').onclick = () => { closePanel(); winMusic.pause(); start(); };
  $('sc').innerHTML = await scoresHtml(id);
  try { const { wishes } = await api('wishes'); $('wl').innerHTML = wishes.length ? wishes.map(w => `<div class="w"><b>${esc(w.name)}</b>${esc(w.text)}</div>`).join('') : '<p class="mut">Ще немає побажань</p>'; } catch (e) { $('wl').innerHTML = '<p class="mut">Недоступно</p>'; }
}

// ---------- input ----------
const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const KM = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', KeyX: 'dice', KeyJ: 'dice', KeyK: 'dice' };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const k = KM[e.code]; if (k) { if (!keys[k]) pressed[k] = 1; keys[k] = 1; e.preventDefault(); }
  if (e.code === 'KeyM') toggleMute(); if ((e.code === 'Enter' || e.code === 'Space') && state === 'title') tapScreen();
});
addEventListener('keyup', e => { const k = KM[e.code]; if (k) keys[k] = 0; });
document.querySelectorAll('.b').forEach(b => {
  const k = b.dataset.k;
  const on = e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); if (!keys[k]) pressed[k] = 1; keys[k] = 1; b.classList.add('on'); };
  const off = e => { e.preventDefault(); keys[k] = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
});
cv.addEventListener('pointerdown', () => { if (state === 'title') tapScreen(); });
function toggleMute() { muted = !muted; $('mute').textContent = muted ? '✕' : '♪'; if (muted) { music.pause(); winMusic.pause(); } else if (state === 'play') music.play().catch(() => { }); else if (state === 'end') winMusic.play().catch(() => { }); }
$('mute').addEventListener('pointerdown', e => { e.stopPropagation(); toggleMute(); });
$('fs').addEventListener('pointerdown', e => { e.stopPropagation(); goFull(); });
$('lb').addEventListener('pointerdown', e => { e.stopPropagation(); showBoard(); });
function goFull() {
  const d = document.documentElement;
  try { (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d, { navigationUI: 'hide' })?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch (e) { }
}
let loaded = false;
function tapScreen() {
  if (!loaded || $('panel').style.display === 'flex') return;
  audioInit(); if (AC && AC.state === 'suspended') AC.resume();
  if (touch) goFull(); start();
}
function start() {
  reset(); state = 'play'; endPanelShown = false;
  if (!muted) { music.currentTime = 0; music.play().catch(() => { }); }
  document.querySelectorAll('.pad').forEach(p => p.style.display = touch ? 'flex' : 'none');
  card(ZONES[0].kicker, ZONES[0].name, ZONES[0].sub, 2.4);
  card('Головний по обліку, закупівлях і таблицях', 'НАЗАР', 'Dungeon Master · LVL 25 (поки що)', 2.8, '#ff9ad0');
  setTimeout(() => { if (state === 'play') toast('Збери 26 банок', 'Кожен смак дає свій буст', '#ffd38a', 2.6); }, 5400);
}

// ---------- loop ----------
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1);
  const w = innerWidth, h = innerHeight;
  SC = h / VH; VW = Math.max(640, Math.round(w / SC));
  cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR);
  lightCv = mk(Math.ceil(VW / 2), VH / 2, () => { }); lightCtx = lightCv.getContext('2d');
  makeBg();
}
addEventListener('resize', resize); resize();
reset();
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; acc += dt;
  while (acc >= 1 / 120) {
    if (state === 'title') time += 1 / 120; else update(1 / 120);
    for (const k in pressed) delete pressed[k];
    acc -= 1 / 120;
  }
  draw();
  requestAnimationFrame(frame);
}
loading.then(() => { loaded = true; });
requestAnimationFrame(frame);
window.__g = { get state() { return state; }, get lvl() { return lvl; }, set lvl(v) { lvl = v; }, get pl() { return pl; }, get boss() { return boss; }, get cards() { return cards; }, cans: () => cans, ents, map, T, B, COLS, isSolid, signBox: s => signBox(s), tp: (x, y) => { pl.x = x * T; pl.y = y * T; pl.vx = pl.vy = 0; pl.frozen = 0; }, keys, pressed, start, buf: (i, v) => { pl.buf[i] = v; } };
