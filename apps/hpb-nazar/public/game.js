'use strict';
// Назар · Level 26 — birthday platformer. Plain canvas 2D, no libraries.
const T = 40, ROWS = 24, B = 20;            // tile size, world rows, ground top row
const VH = 440;                              // virtual height; width follows the screen
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let VW = 960, SC = 1, DPR = 1;

// ---------- assets ----------
const IMG = {};
const CAN_NAMES = ['ULTRA WATERMELON', 'ULTRA FANTASY RUBY RED', 'ULTRA STRAWBERRY DREAMS', 'JUICED VIKING BERRY', 'NITRO BLUE FLASH', 'VR46 ZERO', 'FULL THROTTLE', 'ULTRA PARADISE', 'LANDO NORRIS', 'ULTRA GOLD PINEAPPLE'];
const CAN_COL = ['#ff5a3c', '#ff6fc0', '#ffa3cf', '#d0448f', '#29a8ff', '#7f8cff', '#ffd23a', '#8cf04a', '#d8ff36', '#ffb83a'];
function load(n, src) { return new Promise(r => { const i = new Image(); i.onload = () => { IMG[n] = i; r(); }; i.onerror = r; i.src = src; }); }
const loading = Promise.all([['head', 'a/head.png'], ['print', 'a/print.png'], ['toast', 'a/toast.png'], ['mug', 'a/mug.png'],
  ...Array.from({ length: 10 }, (_, i) => ['can' + i, `a/can${i}.png`])].map(a => load(...a)));

// ---------- audio ----------
let AC = null, master = null, muted = false;
const music = new Audio('a/music.mp3'); music.loop = true; music.volume = .45;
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
  jump: () => tone(300, .14, 'square', .12, 260),
  djump: () => { tone(420, .12, 'square', .1, 380); tone(640, .1, 'triangle', .08, 300, .04); },
  can: n => { const b = 440 * Math.pow(2, (n % 13) / 12); [0, 4, 7, 12].forEach((s, i) => tone(b * Math.pow(2, s / 12), .16, 'square', .09, 0, i * .055)); },
  lvl: () => [0, 4, 7, 12, 16].forEach((s, i) => tone(523 * Math.pow(2, s / 12), .25, 'triangle', .14, 0, i * .08)),
  dice: () => { for (let i = 0; i < 5; i++) noise(.03, .25, 3000, i * .04); },
  hit: () => { noise(.08, .4, 1800); tone(160, .12, 'sawtooth', .15, -90); },
  crit: () => { noise(.15, .5, 2500); [0, 7, 12, 19].forEach((s, i) => tone(660 * Math.pow(2, s / 12), .18, 'square', .1, 0, i * .05)); },
  kill: () => { noise(.2, .35, 900); tone(330, .2, 'square', .12, -250); },
  hurt: () => { tone(220, .25, 'sawtooth', .2, -150); noise(.12, .3, 600); },
  stomp: () => { tone(180, .1, 'square', .2, -120); noise(.06, .3, 1500); },
  crumble: () => noise(.3, .25, 500),
  roar: () => { tone(90, .8, 'sawtooth', .3, -40); noise(.8, .3, 400); },
  slam: () => { noise(.4, .6, 300); tone(60, .4, 'sine', .5, -30); },
  gate: () => { noise(.6, .3, 400); [0, 5, 7, 12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), .3, 'triangle', .14, 0, i * .1)); },
  check: () => [0, 7, 12].forEach((s, i) => tone(587 * Math.pow(2, s / 12), .2, 'triangle', .12, 0, i * .07)),
  firework: () => { noise(.5, .25, 2000); },
};

// ---------- level ----------
const COLS = 252;
const map = Array.from({ length: ROWS }, () => Array(COLS).fill(' '));
const ents = { cans: [], enemies: [], torches: [], movers: [], checkpoints: [], signs: [] };
const u = n => B - n;                         // n tiles above the ground line
function fill(x0, x1, y0, y1, ch) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (map[y] && x >= 0 && x < COLS) map[y][x] = ch; }
const G = (x0, x1, top = B) => fill(x0, x1, top, ROWS - 1, '#');
const P = (x0, x1, y) => fill(x0, x1, y, y, '=');
const lava = (x0, x1) => fill(x0, x1, B + 1, ROWS - 1, 'L');
const spikes = (x0, x1, y = B - 1) => fill(x0, x1, y, y, '^');
const crumble = (x0, x1, y) => fill(x0, x1, y, y, 'C');
const can = (x, y) => ents.cans.push({ x: x * T + T / 2, y: y * T + T / 2, got: false, i: ents.cans.length });
const foe = (type, x, y) => ents.enemies.push({ type, x: x * T + T / 2, y: y * T });
const torch = (x, y) => ents.torches.push({ x: x * T + T / 2, y: y * T + T / 2 });
const mover = (x, y, w, dx, dy, sp) => ents.movers.push({ ax: x * T, ay: y * T, bx: (x + dx) * T, by: (y + dy) * T, w: w * T, h: 16, sp, t: Math.random() * 6 });
const cp = x => ents.checkpoints.push({ x: x * T + T / 2, y: B * T, on: false });
const sign = (x, y, text) => ents.signs.push({ x: x * T + T / 2, y: y * T, text });

// left wall
fill(0, 1, 0, ROWS - 1, '#');
// 1 · hall of beginnings
G(0, 44); P(14, 18, u(3)); G(22, 24, u(2)); P(30, 33, u(3));
can(8, u(2)); can(12, u(2)); can(16, u(5)); can(23, u(4)); can(31, u(5)); can(37, u(2));
foe('slime', 20, u(0)); foe('slime', 28, u(0)); foe('slime', 40, u(0));
torch(6, u(4)); torch(18, u(6)); torch(30, u(7)); torch(42, u(4));
sign(4, u(0), 'Збери 26 банок = 26 рівнів!');
sign(26, u(0), 'Кнопка D20 — кидок кубика. Урон = що випаде');
// 2 · lava hall
lava(45, 71); G(55, 57, u(2)); G(69, 71, u(1)); G(72, 120);
mover(46, u(2), 3, 6, 0, .55); mover(58, u(2), 3, 7, 0, .5);
can(50, u(4)); can(56, u(4)); can(63, u(5)); can(70, u(3));
foe('bat', 62, u(6));
torch(50, u(8)); torch(63, u(8)); torch(56, u(5));
cp(75); sign(77, u(0), 'LVL 8 → подвійний стрибок');
// 3 · tower climb (needs double jump)
P(84, 87, u(4)); P(89, 92, u(8)); P(84, 87, u(12)); P(89, 92, u(16)); P(95, 110, u(16));
G(93, 94, u(16)); fill(93, 94, u(16), u(16), '#');
can(85, u(5)); can(90, u(9)); can(85, u(13)); can(90, u(17)); can(102, u(17));
foe('bat', 88, u(10)); foe('bat', 96, u(13)); foe('bat', 106, u(19)); foe('skel', 100, u(0)); foe('skel', 112, u(0));
torch(83, u(7)); torch(93, u(11)); torch(83, u(15)); torch(100, u(19)); torch(108, u(4));
// 4 · spike gauntlet with crumbling bridges
G(118, 166); spikes(121, 158);
cp(118);
crumble(123, 125, u(3)); crumble(128, 130, u(3)); crumble(133, 135, u(4)); crumble(138, 140, u(3)); crumble(143, 145, u(4));
G(148, 150, u(3)); fill(148, 150, u(3), u(1), '#'); crumble(153, 155, u(3));
can(124, u(5)); can(134, u(6)); can(139, u(6)); can(144, u(6)); can(154, u(5));
foe('bat', 131, u(7)); foe('bat', 141, u(8)); foe('skel', 163, u(0));
torch(126, u(6)); torch(136, u(7)); torch(146, u(7)); torch(156, u(6));
sign(120, u(0), 'Обережно: місток кришиться!');
// 5 · rising platforms over lava
lava(167, 205); G(174, 176, u(5)); G(188, 190, u(3)); G(197, 199, u(6));
mover(168, u(1), 3, 0, -6, .45); mover(178, u(5), 3, 6, 0, .55); mover(192, u(2), 3, 0, -6, .5); mover(201, u(6), 2, 2, 0, .6);
can(169, u(8)); can(175, u(7)); can(189, u(5)); can(193, u(9)); can(198, u(8)); can(203, u(7));
foe('bat', 183, u(9)); foe('bat', 195, u(11));
torch(172, u(9)); torch(182, u(10)); torch(190, u(8)); torch(199, u(10));
cp(162);
// 6 · gate, boss arena, cage
G(204, COLS - 1); cp(208);
const GATE_X = 212; fill(GATE_X, GATE_X, 0, B - 1, 'D');
fill(COLS - 3, COLS - 1, 0, ROWS - 1, '#');
torch(216, u(6)); torch(228, u(7)); torch(240, u(6));
const CAGE = { x: 245 * T, y: B * T, open: 0 };
const PEDESTAL = { x: 236 * T, y: B * T, show: 0, taken: false };

// ---------- textures ----------
function mk(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function rnd(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const stone = [0, 1, 2, 3].map(k => mk(T, T, (g) => {
  const r = rnd(97 + k * 31);
  const gr = g.createLinearGradient(0, 0, T, T); gr.addColorStop(0, '#3d3352'); gr.addColorStop(1, '#2a2238'); g.fillStyle = gr; g.fillRect(0, 0, T, T);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${r() > .5 ? 255 : 0},${r() > .5 ? 230 : 0},255,${r() * .06})`; g.fillRect(r() * T, r() * T, 2, 2); }
  g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, 0, T, 2); g.fillRect(0, 0, 2, T);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, T - 3, T, 3); g.fillRect(T - 3, 0, 3, T);
  if (k % 2) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(r() * T, 4); g.lineTo(r() * T, T / 2); g.lineTo(r() * T, T - 6); g.stroke(); }
}));
const topTile = mk(T, 12, g => {
  g.fillStyle = '#4e7a3a'; g.fillRect(0, 0, T, 6); g.fillStyle = '#6fa64a'; g.fillRect(0, 0, T, 2);
  const r = rnd(5); for (let i = 0; i < 9; i++) { g.fillStyle = '#5c9040'; const x = r() * T; g.fillRect(x, 4, 3, 4 + r() * 5); }
});
const plank = mk(T, 14, g => {
  const gr = g.createLinearGradient(0, 0, 0, 14); gr.addColorStop(0, '#9a6a3c'); gr.addColorStop(1, '#5a3a1e'); g.fillStyle = gr; g.fillRect(0, 0, T, 14);
  g.fillStyle = 'rgba(255,220,160,.25)'; g.fillRect(0, 0, T, 2); g.fillStyle = '#3a2412'; g.fillRect(T - 2, 0, 2, 14);
  g.fillStyle = '#c9c0b0'; g.fillRect(6, 5, 3, 3); g.fillRect(T - 10, 5, 3, 3);
});
const spikeTile = mk(T, T, g => {
  for (let i = 0; i < 4; i++) {
    const x = i * 10; const gr = g.createLinearGradient(x, 0, x + 10, 0); gr.addColorStop(0, '#d8dbe6'); gr.addColorStop(1, '#6a6f82');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, T); g.lineTo(x + 5, 10); g.lineTo(x + 10, T); g.fill();
    g.fillStyle = '#b02a2a'; g.beginPath(); g.moveTo(x + 4, 14); g.lineTo(x + 5, 10); g.lineTo(x + 6, 14); g.fill();
  }
});
const glowCache = {};
function glowSprite(col) {
  if (glowCache[col]) return glowCache[col];
  return glowCache[col] = mk(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, col); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
}
const holeSprite = mk(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(.45, 'rgba(0,0,0,.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
let farBg, midBg;
function makeBg() {
  farBg = mk(1400, VH, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#120a2a'); gr.addColorStop(.6, '#2a1442'); gr.addColorStop(1, '#3d1a3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rnd(11); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,240,220,${.2 + r() * .7})`; const s = r() < .1 ? 2 : 1; g.fillRect(r() * w, r() * h * .6, s, s); }
    g.fillStyle = 'rgba(255,230,190,.9)'; g.beginPath(); g.arc(1100, 90, 34, 0, 7); g.fill();
    const mg = g.createRadialGradient(1100, 90, 30, 1100, 90, 160); mg.addColorStop(0, 'rgba(255,200,150,.25)'); mg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = mg; g.fillRect(900, 0, 400, 300);
    g.fillStyle = '#1a0f2a'; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) g.lineTo(x, h * .62 + Math.sin(x * .007) * 40 + Math.sin(x * .023) * 18);
    g.lineTo(w, h); g.fill();
    // castle silhouette
    g.fillStyle = '#150b22';
    [[200, 260, 60], [420, 230, 46], [760, 250, 70], [1240, 270, 50]].forEach(([x, y, s]) => {
      g.fillRect(x, y, s, h - y); g.fillRect(x - s * .6, y + 50, s * .5, h - y); g.fillRect(x + s * 1.1, y + 40, s * .5, h - y);
      g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + s / 2, y - s * .9); g.lineTo(x + s + 6, y); g.fill();
      g.fillStyle = 'rgba(255,180,80,.55)'; g.fillRect(x + s / 2 - 4, y + 30, 8, 12); g.fillStyle = '#150b22';
    });
  });
  midBg = mk(1200, VH, (g, w, h) => {
    g.fillStyle = '#1c1430';
    for (let i = 0; i < 4; i++) {
      const x = i * 300 + 40;
      g.fillRect(x, 120, 56, h); g.fillRect(x - 10, 110, 76, 18);
      g.beginPath(); g.moveTo(x + 56, 160); g.quadraticCurveTo(x + 150, 60, x + 244, 160); g.lineTo(x + 244, 180); g.quadraticCurveTo(x + 150, 90, x + 56, 180); g.fill();
    }
    g.fillStyle = 'rgba(120,90,180,.08)'; for (let i = 0; i < 4; i++) g.fillRect(i * 300 + 48, 130, 8, h);
  });
}

// ---------- state ----------
let state = 'title', time = 0, shake = 0, flash = 0;
let cam = { x: 0, y: 0 };
let pl, enemies, cans, parts, dice, pops, boss, rocks, waves, toasts, lvl, deaths, startTime, endTime, gateOpen, fw;
const keys = { left: 0, right: 0, jump: 0, dice: 0 }, pressed = {};
function reset() {
  pl = { x: 4 * T, y: (B - 2) * T, w: 26, h: 58, vx: 0, vy: 0, ground: false, face: 1, hp: 5, inv: 0, coy: 0, jb: 0, jumps: 0, cd: 0, run: 0, plat: null, sq: 1, cp: { x: 4 * T, y: (B - 2) * T } };
  enemies = ents.enemies.map(e => newFoe(e));
  cans = ents.cans.map(c => ({ ...c }));
  ents.checkpoints.forEach(c => c.on = false);
  crumbles = {};
  parts = []; dice = []; pops = []; rocks = []; waves = []; toasts = []; fw = [];
  lvl = 0; deaths = 0; startTime = performance.now(); endTime = 0; gateOpen = 0;
  boss = null; CAGE.open = 0; PEDESTAL.show = 0; PEDESTAL.taken = false;
  fill(GATE_X, GATE_X, 0, B - 1, 'D');
  cam.x = 0; cam.y = (B + 3) * T - VH;
}
function newFoe(e) {
  const d = { slime: [34, 26, 9, 70], bat: [34, 22, 6, 0], skel: [28, 56, 18, 85], golem: [96, 120, 150, 0] }[e.type];
  return { type: e.type, x: e.x - d[0] / 2, y: e.y - d[1], w: d[0], h: d[1], hp: d[2], max: d[2], vx: d[3] ? -d[3] : 0, vy: 0, hx: e.x, hy: e.y - 60, t: Math.random() * 9, hurt: 0, dead: 0, say: 0 };
}
let crumbles = {};

// ---------- physics helpers ----------
function tileAt(cx, cy) { if (cx < 0 || cx >= COLS) return '#'; if (cy < 0) return ' '; if (cy >= ROWS) return ' '; return map[cy][cx]; }
function isSolid(cx, cy) {
  const t = tileAt(cx, cy);
  if (t === '#') return true;
  if (t === 'D') return gateOpen < 1;
  if (t === 'C') { const k = cx + ',' + cy, s = crumbles[k]; return !s || s.state < 2; }
  return false;
}
function isOneWay(cx, cy) { return tileAt(cx, cy) === '='; }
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
    for (let x = x0; x <= x1; x++) {
      if (isSolid(x, yb) || (ow && isOneWay(x, yb) && prevBottom <= yb * T + 1)) { o.y = yb * T - o.h; o.vy = 0; o.ground = true; o.groundTile = [x, yb]; break; }
    }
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
function toast(text, sub = '', col = '#ffd38a', life = 2.6, can = false) { if (can) toasts = toasts.filter(t => !t.can); toasts.push({ text, sub, col, life, max: life, can }); if (toasts.length > 3) toasts.splice(0, toasts.length - 3); }

// ---------- update ----------
function hurtPlayer(src) {
  if (pl.inv > 0 || state !== 'play') return;
  pl.hp--; pl.inv = 1.4; shake = 10; SFX.hurt(); flash = .3;
  pl.vy = -520; pl.vx = (pl.x + pl.w / 2 < src ? -1 : 1) * 340;
  burst(pl.x + pl.w / 2, pl.y + 20, '#ff5050', 16);
  if (pl.hp <= 0) die();
}
function die() {
  deaths++; pl.hp = 5; pl.inv = 2; pl.x = pl.cp.x; pl.y = pl.cp.y; pl.vx = pl.vy = 0;
  toast('Назар падає, але DM не здається!', 'Повертаємось до чекпоінта', '#ff9a7a', 2);
  if (boss && boss.hp > 0) { boss.x = 232 * T; boss.y = B * T - boss.h; boss.vx = 0; }
  rocks = []; waves = [];
}
function hitFoe(e, dmg, crit, fromX) {
  if (e.dead) return;
  e.hp -= dmg; e.hurt = .25;
  pop(e.x + e.w / 2, e.y - 10, (crit ? 'КРИТ! ' : '') + dmg, crit ? '#ff4040' : (dmg === 1 ? '#9aa' : '#fff'), crit ? 34 : 26);
  if (e.type !== 'golem') e.vx = (e.x + e.w / 2 > fromX ? 1 : -1) * Math.abs(e.vx || 60);
  if (e.hp <= 0) {
    e.dead = 1; SFX.kill(); shake = Math.max(shake, 6);
    burst(e.x + e.w / 2, e.y + e.h / 2, e.type === 'slime' ? '#7cff7a' : e.type === 'bat' ? '#c48aff' : '#e8e0d0', 26, 320);
    if (e.type === 'golem') bossDefeated();
  } else SFX.hit();
}
function bossDefeated() {
  shake = 24; flash = .8; SFX.roar();
  for (let i = 0; i < 6; i++) setTimeout(() => { burst(boss.x + Math.random() * boss.w, boss.y + Math.random() * boss.h, '#ffb050', 40, 420, 1.2); SFX.slam(); }, i * 180);
  toast('Голем Енергетиків переможений!', 'Клітка відчинилась', '#ffd38a', 3);
  rocks = []; waves = [];
}
function throwDice() {
  if (pl.cd > 0) return;
  pl.cd = .38; SFX.dice();
  dice.push({ x: pl.x + pl.w / 2 + pl.face * 14, y: pl.y + 18, vx: pl.face * 640 + pl.vx * .3, vy: -330, r: 0, life: 1.4, face: Math.ceil(Math.random() * 20) });
}
function levelUp(c) {
  lvl++; SFX.can(lvl);
  const name = CAN_NAMES[c.i % 10];
  pop(c.x, c.y - 30, 'LVL ' + lvl, CAN_COL[c.i % 10], 28, 1.4);
  burst(c.x, c.y, CAN_COL[c.i % 10], 22, 280);
  toast('LVL ' + lvl + ' / 26', name, CAN_COL[c.i % 10], 1.6, true);
  if (lvl === 8) { setTimeout(SFX.lvl, 250); toast('Новий навик: ПОДВІЙНИЙ СТРИБОК!', 'Стрибни ще раз у повітрі', '#9fe0ff', 3.2); }
  if (lvl === 26) { setTimeout(SFX.lvl, 250); toast('LVL 26 ДОСЯГНУТО!', 'Ворота до Голема відчиняються', '#ffd38a', 3.4); }
}
function update(dt) {
  time += dt;
  for (const m of ents.movers) { const a = moverPos(m); m.t += dt; const b = moverPos(m); m.dx = b.x - a.x; m.dy = b.y - a.y; m.x = b.x; m.y = b.y; }
  for (const k in crumbles) {
    const s = crumbles[k]; s.t += dt;
    if (s.state === 0 && s.t > .45) { s.state = 1; }
    if (s.state === 1 && s.t > .7) { s.state = 2; s.t = 0; SFX.crumble(); const [cx, cy] = k.split(',').map(Number); burst(cx * T + 20, cy * T + 10, '#6a5a80', 10, 120, .8); }
    if (s.state === 2 && s.t > 3.2) delete crumbles[k];
  }
  if (lvl >= 26 && gateOpen < 1) { if (gateOpen === 0) SFX.gate(); gateOpen = Math.min(1, gateOpen + dt * .7); if (gateOpen >= 1) shake = 8; }
  if (state === 'play') updatePlayer(dt);
  updateFoes(dt);
  // dice
  for (const d of dice) {
    d.vy += 1500 * dt; d.r += dt * 18 * Math.sign(d.vx); d.life -= dt;
    const o = { x: d.x - 9, y: d.y - 9, w: 18, h: 18, vx: d.vx, vy: d.vy }; moveBody(o, dt, false);
    if (o.vx === 0) d.vx *= -.4; else d.vx = o.vx;
    if (o.ground) { d.vy = -Math.abs(d.vy) * .35 - 120; d.vx *= .7; } else d.vy = o.vy;
    d.x = o.x + 9; d.y = o.y + 9;
    for (const e of enemies) if (!e.dead && overlap(o, e)) {
      const roll = Math.ceil(Math.random() * 20), crit = roll === 20;
      hitFoe(e, crit ? 40 : roll, crit, d.x); if (crit) { SFX.crit(); shake = 10; toast('НАТУРАЛЬНА 20!', 'Майстер завжди кидає кубики правильно', '#ff6060', 1.6); }
      burst(d.x, d.y, '#fff2c0', 12, 240, .5); d.life = 0; break;
    }
  }
  dice = dice.filter(d => d.life > 0);
  for (const p of parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  parts = parts.filter(p => p.life > 0);
  for (const p of pops) { p.y -= 40 * dt; p.life -= dt; } pops = pops.filter(p => p.life > 0);
  if (toasts.length) { toasts[0].life -= dt; if (toasts[0].life <= 0) toasts.shift(); }
  for (const c of cans) if (!c.got && pl && Math.hypot(c.x - (pl.x + pl.w / 2), c.y - (pl.y + pl.h / 2)) < 40 && state === 'play') { c.got = true; levelUp(c); }
  for (const c of ents.checkpoints) if (!c.on && pl.x > c.x - 30 && Math.abs(pl.y + pl.h - c.y) < 200) {
    ents.checkpoints.forEach(o => { if (o.x < c.x) o.on = true; }); c.on = true; pl.cp = { x: c.x - 13, y: c.y - pl.h }; SFX.check(); burst(c.x, c.y - 60, '#7cf', 18); pop(c.x, c.y - 90, 'ЧЕКПОІНТ', '#9fe0ff');
  }
  // boss trigger
  if (!boss && gateOpen >= 1 && pl.x > 216 * T) {
    boss = newFoe({ type: 'golem', x: 234 * T, y: B * T }); boss.vx = 0; boss.state = 'intro'; boss.st = 0; enemies.push(boss);
    SFX.roar(); shake = 16; toast('ГОЛЕМ ЕНЕРГЕТИКІВ', 'Він випив усі банки світу… крім твоїх', '#ff7a5a', 3);
  }
  if (boss && boss.dead) { CAGE.open = Math.min(1, CAGE.open + dt * .6); PEDESTAL.show = Math.min(1, PEDESTAL.show + dt * .8); }
  if (PEDESTAL.show >= 1 && !PEDESTAL.taken && Math.abs(pl.x + pl.w / 2 - PEDESTAL.x) < 40 && state === 'play') startEnding();
  // rocks & shockwaves
  for (const r of rocks) { r.vy += 1200 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.r += dt * 6; if (r.y > B * T - 14) { r.dead = 1; burst(r.x, r.y, '#8a7a6a', 10, 200); } if (overlap({ x: r.x - 14, y: r.y - 14, w: 28, h: 28 }, pl)) { r.dead = 1; hurtPlayer(r.x); } }
  rocks = rocks.filter(r => !r.dead);
  for (const w of waves) { w.x += w.vx * dt; w.life -= dt; if (pl.y + pl.h > B * T - 30 && Math.abs(pl.x + pl.w / 2 - w.x) < 24) hurtPlayer(w.x); if (Math.random() < .5) parts.push({ x: w.x, y: B * T, vx: (Math.random() - .5) * 80, vy: -200 - Math.random() * 200, life: .4, max: .4, col: '#ff9a40', g: 900, r: 3 }); }
  waves = waves.filter(w => w.life > 0 && w.x > 213 * T && w.x < 248 * T);
  if (state === 'end') updateEnding(dt);
  // camera
  const tx = pl.x + pl.w / 2 - VW / 2 + pl.face * 90, ty = pl.y + pl.h / 2 - VH * .58;
  cam.x += (tx - cam.x) * Math.min(1, dt * 5); cam.y += (ty - cam.y) * Math.min(1, dt * 4);
  cam.x = Math.max(0, Math.min(COLS * T - VW, cam.x)); cam.y = Math.max(-200, Math.min(ROWS * T - VH + 20, cam.y));
  shake = Math.max(0, shake - dt * 30); flash = Math.max(0, flash - dt * 1.5);
}
function updatePlayer(dt) {
  const p = pl, dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const acc = p.ground ? 3200 : 2000, max = 290;
  if (dir) { p.vx += dir * acc * dt; p.face = dir; } else { p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx), (p.ground ? 2600 : 900) * dt); }
  p.vx = Math.max(-max, Math.min(max, p.vx));
  if (pressed.jump) p.jb = .13;
  p.jb -= dt; p.coy -= dt; p.cd -= dt; p.inv -= dt;
  if (p.jb > 0) {
    if (p.coy > 0) { p.vy = -800; p.coy = 0; p.jb = 0; p.jumps = 1; p.plat = null; SFX.jump(); p.sq = .7; burst(p.x + 13, p.y + p.h, '#bba', 6, 90, .35, 200); }
    else if (lvl >= 8 && p.jumps < 2) { p.vy = -720; p.jb = 0; p.jumps = 2; SFX.djump(); burst(p.x + 13, p.y + p.h, '#9fe0ff', 14, 160, .4, 0); }
  }
  if (!keys.jump && p.vy < -300) p.vy += 2600 * dt;      // short hop
  p.vy = Math.min(p.vy + 2200 * dt, 1100);
  if (pressed.dice) throwDice();
  // ride a mover
  if (p.plat) { p.x += p.plat.dx; p.y = p.plat.y - p.h; }
  const wasGround = p.ground; moveBody(p, dt);
  if (p.plat) { p.ground = true; p.vy = Math.max(0, p.vy); }
  // land on movers
  let on = null;
  for (const m of ents.movers) {
    if (p.vy >= 0 && p.x + p.w > m.x + 2 && p.x < m.x + m.w - 2 && p.y + p.h >= m.y - 2 && p.y + p.h <= m.y + 18 + Math.max(0, m.dy)) { p.y = m.y - p.h; p.vy = 0; p.ground = true; on = m; }
  }
  if (p.plat && !on) p.plat = null; else if (on) p.plat = on;
  if (p.ground) { p.coy = .1; p.jumps = 0; if (!wasGround) { p.sq = 1.25; burst(p.x + 13, p.y + p.h, '#998', 5, 80, .3, 200); } }
  p.sq += (1 - p.sq) * Math.min(1, dt * 12);
  p.run += Math.abs(p.vx) * dt * .045;
  // crumbling tiles under feet
  if (p.ground && p.groundTile && tileAt(...p.groundTile) === 'C') {
    const k = p.groundTile.join(','); if (!crumbles[k]) { crumbles[k] = { state: 0, t: 0 }; }
    for (const dx of [-1, 1]) { const k2 = (p.groundTile[0] + dx) + ',' + p.groundTile[1]; if (tileAt(p.groundTile[0] + dx, p.groundTile[1]) === 'C' && !crumbles[k2]) crumbles[k2] = { state: 0, t: -.15 }; }
  }
  // hazards
  const cx0 = Math.floor((p.x + 4) / T), cx1 = Math.floor((p.x + p.w - 4) / T), cyb = Math.floor((p.y + p.h - 4) / T);
  for (let x = cx0; x <= cx1; x++) {
    if (tileAt(x, cyb) === '^' && p.y + p.h > cyb * T + 16) { hurtPlayer(x * T + 20); p.vy = -700; }
    if (tileAt(x, cyb) === 'L') { burst(p.x + 13, p.y + p.h, '#ff8030', 30, 300); SFX.hurt(); pl.hp = Math.max(1, pl.hp - 1); p.x = p.cp.x; p.y = p.cp.y; p.vx = p.vy = 0; p.inv = 1.5; deaths++; toast('Ой, лава гаряча!', 'Мінус одне серце', '#ff9a50', 1.6); return; }
  }
  if (p.y > ROWS * T + 100) die();
}
function updateFoes(dt) {
  for (const e of enemies) {
    if (e.dead) { e.dead += dt; continue; }
    e.t += dt; e.hurt -= dt;
    const pcx = pl.x + pl.w / 2, ecx = e.x + e.w / 2, dist = Math.abs(pcx - ecx);
    if (e.type === 'slime' || e.type === 'skel') {
      e.vy = Math.min(e.vy + 2200 * dt, 1000);
      if (e.type === 'slime' && e.t % 1.6 < dt && e.ground) e.vy = -260;
      if (e.type === 'skel' && dist < 300) e.vx = Math.sign(pcx - ecx) * 110;
      const ahead = Math.floor((e.vx > 0 ? e.x + e.w + 2 : e.x - 2) / T), below = Math.floor((e.y + e.h + 2) / T);
      if (e.ground && !isSolid(ahead, below) && !isOneWay(ahead, below)) e.vx = -e.vx;
      e.hitWall = 0; moveBody(e, dt); if (e.hitWall) e.vx = -e.hitWall * Math.abs(e.vx || 70) || 70;
      if (e.vx === 0) e.vx = 70;
      if (e.type === 'skel' && dist < 260 && e.say <= 0) { e.say = 5; pop(ecx, e.y - 20, ['Справжній DM?!', 'Покажи свій D20!', 'Це моя банка!'][Math.random() * 3 | 0], '#e8e0d0', 16, 1.8); }
      e.say -= dt;
    } else if (e.type === 'bat') {
      const chase = dist < 320 && Math.abs(pl.y - e.y) < 280;
      const tx = chase ? pcx : e.hx + Math.sin(e.t * .8) * 80, ty = chase ? pl.y + 10 : e.hy + Math.sin(e.t * 2) * 30;
      e.vx += (tx - ecx) * dt * 3; e.vy = (e.vy || 0) + (ty - e.y) * dt * 3; e.vx *= .97; e.vy *= .97;
      e.vx = Math.max(-170, Math.min(170, e.vx)); e.vy = Math.max(-170, Math.min(170, e.vy));
      e.x += e.vx * dt; e.y += e.vy * dt;
    } else if (e.type === 'golem') updateBoss(e, dt, pcx, ecx);
    // contact
    if (state === 'play' && overlap(pl, e)) {
      if (pl.vy > 120 && pl.y + pl.h - e.y < 26 && e.type !== 'golem') { hitFoe(e, 12, false, pcx); pl.vy = -560; SFX.stomp(); pl.jumps = 1; }
      else if (e.type === 'golem' && pl.vy > 120 && pl.y + pl.h - e.y < 30) { hitFoe(e, 12, false, pcx); pl.vy = -700; SFX.stomp(); }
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
    e.vx = Math.sign(pcx - ecx) * (e.hp < 70 ? 120 : 80);
    if (e.st > 2.2) { e.state = Math.random() < .5 ? 'jump' : 'throw'; e.st = 0; if (e.state === 'jump') { e.vy = -900; e.vx = Math.sign(pcx - ecx) * 220; } }
  } else if (e.state === 'throw') {
    e.vx = 0;
    if (e.st > .5 && !e.thrown) { e.thrown = 1; SFX.roar(); for (let i = 0; i < (e.hp < 70 ? 3 : 2); i++) rocks.push({ x: ecx, y: e.y + 10, vx: (pcx - ecx) * (.9 + i * .25) + (Math.random() - .5) * 60, vy: -620 - i * 80, r: 0 }); }
    if (e.st > 1.2) { e.state = 'walk'; e.st = 0; e.thrown = 0; }
  }
  e.hitWall = 0; moveBody(e, dt);
  if (e.state === 'jump' && e.ground && !wasG && e.st > .2) {
    SFX.slam(); shake = 14; waves.push({ x: ecx - 50, vx: -360, life: 2.5 }, { x: ecx + 50, vx: 360, life: 2.5 });
    burst(ecx, e.y + e.h, '#b09070', 30, 300); e.state = 'walk'; e.st = 0;
  }
  e.x = Math.max(214 * T, Math.min(246 * T - e.w, e.x));
}

// ---------- ending ----------
let endT = 0;
function startEnding() {
  PEDESTAL.taken = true; state = 'end'; document.querySelectorAll('.pad').forEach(p => p.style.display = 'none'); endT = 0; endTime = performance.now();
  music.pause(); if (!muted) { winMusic.currentTime = 0; winMusic.play().catch(() => { }); }
  SFX.lvl(); flash = 1;
}
function updateEnding(dt) {
  endT += dt; pl.vx = 0;
  if (endT > 1.5 && Math.random() < dt * 2.2) {
    const x = cam.x + 100 + Math.random() * (VW - 200), y = cam.y + 60 + Math.random() * 200, col = CAN_COL[Math.random() * 10 | 0];
    burst(x, y, col, 40, 340, 1.6, 180); SFX.firework();
  }
}

// ---------- drawing ----------
function drawTiles() {
  const x0 = Math.max(0, Math.floor(cam.x / T) - 1), x1 = Math.min(COLS - 1, Math.ceil((cam.x + VW) / T) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / T) - 1), y1 = Math.min(ROWS - 1, Math.ceil((cam.y + VH) / T) + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = map[y][x], X = x * T, Y = y * T;
    if (t === '#') {
      ctx.drawImage(stone[(x * 7 + y * 13) % 4], X, Y);
      if (!isSolid(x, y - 1) && tileAt(x, y - 1) !== 'D') ctx.drawImage(topTile, X, Y - 2);
    } else if (t === '=') ctx.drawImage(plank, X, Y);
    else if (t === '^') ctx.drawImage(spikeTile, X, Y);
    else if (t === 'C') {
      const s = crumbles[x + ',' + y];
      if (s && s.state === 2) continue;
      const j = s ? (Math.random() - .5) * (s.state ? 5 : 2) : 0;
      ctx.globalAlpha = s && s.state === 1 ? .6 : 1;
      ctx.drawImage(stone[2], X + j, Y, T, 22); ctx.fillStyle = 'rgba(200,120,255,.35)'; ctx.fillRect(X + j, Y, T, 3);
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.moveTo(X + 8 + j, Y); ctx.lineTo(X + 18 + j, Y + 22); ctx.moveTo(X + 30 + j, Y); ctx.lineTo(X + 24 + j, Y + 22); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (t === 'D') {
      const off = gateOpen * (B * T);
      if (Y - off + T < 0 || y > B - 1) continue;
      ctx.fillStyle = '#4a3420'; ctx.fillRect(X + 4, Y - off, T - 8, T);
      ctx.fillStyle = '#8a8fa0'; ctx.fillRect(X + 4, Y - off + 4, T - 8, 4); ctx.fillRect(X + 4, Y - off + 30, T - 8, 4);
    }
  }
  // lava
  for (let x = x0; x <= x1; x++) if (tileAt(x, B + 1) === 'L') {
    const X = x * T, Y = (B + 1) * T;
    const gr = ctx.createLinearGradient(0, Y, 0, Y + 3 * T); gr.addColorStop(0, '#ffb030'); gr.addColorStop(.2, '#ff5a10'); gr.addColorStop(1, '#7a1000');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(X, Y + 3 * T);
    for (let i = 0; i <= 4; i++) { const xx = X + i * 10; ctx.lineTo(xx, Y + 6 + Math.sin(time * 3 + xx * .05) * 4); }
    ctx.lineTo(X + T, Y + 3 * T); ctx.fill();
    if (Math.random() < .02) parts.push({ x: X + Math.random() * T, y: Y + 4, vx: 0, vy: -120 - Math.random() * 160, life: .9, max: .9, col: '#ffcf50', g: 300, r: 2.5 });
  }
}
function drawGateSign() {
  const X = GATE_X * T + T / 2, Y = (B - 4) * T;
  if (gateOpen >= 1 || X < cam.x - 200 || X > cam.x + VW + 200) return;
  ctx.save(); ctx.translate(X, Y - gateOpen * 300);
  ctx.fillStyle = 'rgba(20,10,30,.85)'; ctx.strokeStyle = '#ffd38a'; ctx.lineWidth = 3; rr(-70, -40, 140, 80, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd38a'; ctx.font = '700 30px Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText(lvl + ' / 26', 0, 4);
  ctx.font = '700 11px Georgia,serif'; ctx.fillText('Лише для DM 26 рівня', 0, 26); ctx.restore();
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawTorch(t) {
  ctx.fillStyle = '#3a2a1a'; ctx.fillRect(t.x - 4, t.y, 8, 26); ctx.fillStyle = '#6a5030'; ctx.fillRect(t.x - 8, t.y - 2, 16, 6);
  const f = 1 + Math.sin(time * 14 + t.x) * .12;
  ctx.fillStyle = '#ff7a20'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 12 * f, 8, 16 * f, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe080'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 8 * f, 4, 9 * f, 0, 0, 7); ctx.fill();
  if (Math.random() < .05) parts.push({ x: t.x, y: t.y - 20, vx: (Math.random() - .5) * 30, vy: -60, life: 1.2, max: 1.2, col: '#ffa040', g: -20, r: 1.5 });
}
function drawCan(c) {
  const img = IMG['can' + (c.i % 10)]; if (!img) return;
  const b = Math.sin(time * 3 + c.i) * 5, s = .62;
  ctx.save(); ctx.translate(c.x, c.y + b); ctx.rotate(Math.sin(time * 2 + c.i) * .12);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .55 + Math.sin(time * 5 + c.i) * .2;
  ctx.drawImage(glowSprite(CAN_COL[c.i % 10]), -45, -45, 90, 90); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
  ctx.restore();
}
function drawPlayer(p, ox = 0, oy = 0, scale = 1) {
  if (p.inv > 0 && state === 'play' && Math.floor(p.inv * 14) % 2) return;
  const x = p.x + p.w / 2 + ox, y = p.y + p.h + oy;
  const run = p.ground && Math.abs(p.vx) > 20 ? Math.sin(p.run * 2.2) : 0, air = !p.ground;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale / Math.sqrt(p.sq), scale * p.sq);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 0, 18, 4, 0, 0, 7); ctx.fill();
  // legs
  const leg = (s, k) => { ctx.save(); ctx.translate(s * 6, -26); ctx.rotate(air ? s * .35 : run * .6 * k); ctx.fillStyle = '#2b3a5e'; ctx.fillRect(-5, 0, 10, 22); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-6 + p.face * 2, 20, 13, 6); ctx.restore(); };
  leg(-1, 1); leg(1, -1);
  // body (black tee)
  ctx.fillStyle = '#121216'; rr(-15, -56, 30, 32, 7); ctx.fill();
  if (IMG.print) ctx.drawImage(IMG.print, -12, -53, 24, 24 * IMG.print.height / IMG.print.width);
  // arms
  const arm = (s, k) => {
    ctx.save(); ctx.translate(s * 14, -52); ctx.rotate(air ? -s * 2.2 : (p.cd > .2 && s === p.face ? -p.face * 1.9 : run * .7 * k * s + s * .15));
    ctx.fillStyle = '#121216'; ctx.fillRect(-5, 0, 10, 8); ctx.fillStyle = '#e8b190'; ctx.fillRect(-4, 7, 8, 14); ctx.beginPath(); ctx.arc(0, 22, 5, 0, 7); ctx.fill(); ctx.restore();
  };
  arm(-1, 1); arm(1, -1);
  // head (photo)
  if (IMG.head) { const hw = 50, hh = hw * IMG.head.height / IMG.head.width; ctx.save(); ctx.translate(0, -54 + Math.sin(time * 8) * (Math.abs(p.vx) > 20 ? 1 : 0)); ctx.rotate(p.vx / 2400); ctx.drawImage(IMG.head, -hw / 2, -hh + 6, hw, hh); ctx.restore(); }
  ctx.restore();
}
function drawFoe(e) {
  const a = e.dead ? Math.max(0, 1 - e.dead) : 1; ctx.globalAlpha = a;
  const cx = e.x + e.w / 2, by = e.y + e.h, hurt = e.hurt > 0;
  if (e.type === 'slime') {
    const s = 1 + Math.sin(e.t * 8) * .08;
    const g = ctx.createRadialGradient(cx - 6, e.y + 6, 2, cx, e.y + 14, 24); g.addColorStop(0, hurt ? '#fff' : '#b8ff9a'); g.addColorStop(1, hurt ? '#f88' : '#2e9a3a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, by - 13 * s, 18 / s, 14 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#123'; ctx.beginPath(); ctx.arc(cx - 6 + Math.sign(e.vx) * 3, by - 16, 3, 0, 7); ctx.arc(cx + 6 + Math.sign(e.vx) * 3, by - 16, 3, 0, 7); ctx.fill();
  } else if (e.type === 'bat') {
    const f = Math.sin(e.t * 22);
    ctx.fillStyle = hurt ? '#fff' : '#3a2050';
    ctx.beginPath(); ctx.moveTo(cx, e.y + 11); ctx.quadraticCurveTo(cx - 14, e.y - 6 * f, cx - 26, e.y + 4 + 8 * f); ctx.lineTo(cx - 10, e.y + 16); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, e.y + 11); ctx.quadraticCurveTo(cx + 14, e.y - 6 * f, cx + 26, e.y + 4 + 8 * f); ctx.lineTo(cx + 10, e.y + 16); ctx.fill();
    ctx.fillStyle = hurt ? '#fff' : '#5a3278'; ctx.beginPath(); ctx.arc(cx, e.y + 12, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff4060'; ctx.fillRect(cx - 5, e.y + 9, 3, 3); ctx.fillRect(cx + 2, e.y + 9, 3, 3);
  } else if (e.type === 'skel') {
    const st = Math.sin(e.t * 10) * (Math.abs(e.vx) > 0 ? 1 : 0), c = hurt ? '#ff9a9a' : '#e8e2d0';
    ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, by - 22); ctx.lineTo(cx - 6 + st * 5, by); ctx.moveTo(cx, by - 22); ctx.lineTo(cx + 6 - st * 5, by);
    ctx.moveTo(cx, by - 22); ctx.lineTo(cx, by - 44); ctx.moveTo(cx - 10, by - 40); ctx.lineTo(cx + 10, by - 40); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - 7, by - 36 + i * 5); ctx.lineTo(cx + 7, by - 36 + i * 5); ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx, by - 51, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#200'; ctx.fillRect(cx - 5, by - 54, 3, 4); ctx.fillRect(cx + 2, by - 54, 3, 4);
    ctx.fillStyle = '#b8b0a0'; ctx.fillRect(cx + Math.sign(e.vx) * 12 - 2, by - 52, 4, 24);
  } else if (e.type === 'golem') drawGolem(e, hurt);
  if (!e.dead && e.hp < e.max && e.type !== 'golem') { ctx.fillStyle = '#000a'; ctx.fillRect(cx - 18, e.y - 12, 36, 5); ctx.fillStyle = '#ff5050'; ctx.fillRect(cx - 18, e.y - 12, 36 * e.hp / e.max, 5); }
  ctx.globalAlpha = 1;
}
function drawGolem(e, hurt) {
  const cx = e.x + e.w / 2, by = e.y + e.h, t = e.t, w = e.w;
  const body = hurt ? '#c8a0a0' : '#5a5060', dark = '#3a3442';
  ctx.fillStyle = dark; ctx.fillRect(cx - 34, by - 40, 24, 40); ctx.fillRect(cx + 10, by - 40, 24, 40);
  ctx.fillStyle = body; rr(cx - w / 2, by - 112, w, 78, 16); ctx.fill();
  // cans embedded as armour plates
  for (let i = 0; i < 3; i++) { const img = IMG['can' + ((i * 3 + 1) % 10)]; if (img) ctx.drawImage(img, cx - 34 + i * 24, by - 100, 20, 38); }
  ctx.fillStyle = body; rr(cx - 26, by - 140, 52, 36, 10); ctx.fill();
  const sw = Math.sin(t * 4) * .3;
  ctx.save(); ctx.translate(cx - w / 2 - 6, by - 104); ctx.rotate(.3 + sw); ctx.fillStyle = dark; rr(-12, 0, 24, 62, 10); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(cx + w / 2 + 6, by - 104); ctx.rotate(-.3 - sw); ctx.fillStyle = dark; rr(-12, 0, 24, 62, 10); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#7cff4a'; ctx.shadowColor = '#7cff4a'; ctx.shadowBlur = 16; ctx.fillRect(cx - 16, by - 128, 10, 6); ctx.fillRect(cx + 6, by - 128, 10, 6); ctx.shadowBlur = 0;
  ctx.fillStyle = '#1a1a1a'; ctx.fillRect(cx - 12, by - 115, 24, 4);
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
  const g = ctx.createLinearGradient(0, -40, 0, 0); g.addColorStop(0, '#ff8ad0'); g.addColorStop(1, '#c03a8a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-8, -40); ctx.lineTo(8, -40); ctx.lineTo(20, 0); ctx.lineTo(-20, 0); ctx.fill();
  ctx.fillStyle = '#f4c7a8'; ctx.fillRect(-12, -38, 4, 14); ctx.fillRect(8, -38, 4, 14);
  if (happy) { ctx.fillRect(-16, -54, 4, 16); ctx.fillRect(12, -54, 4, 16); }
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
  ctx.strokeStyle = '#a0a6b8'; ctx.lineWidth = 4;
  ctx.fillStyle = '#4a4a5a'; ctx.fillRect(x - 40, y - 6, 80, 6);
  const lift = CAGE.open * 140;
  ctx.save(); ctx.translate(0, -lift);
  ctx.fillRect(x - 40, y - 100, 80, 8);
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x - 36 + i * 14.4, y - 92); ctx.lineTo(x - 36 + i * 14.4, y - 6); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(x, y - 100); ctx.lineTo(x, y - 400); ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  if (!boss || !boss.dead) {
    if (Math.abs(pl.x - x) < 520) bubble(x, y - 120, 'Назаре, рятуй!');
  } else if (CAGE.open >= 1) bubble(x, y - 92, PEDESTAL.taken ? 'З днем народження!' : 'Мій герой! Візьми свій кухоль!');
}
function bubble(x, y, text) {
  ctx.font = '700 14px Georgia,serif'; const w = ctx.measureText(text).width + 20;
  ctx.fillStyle = 'rgba(255,250,240,.95)'; rr(x - w / 2, y - 26, w, 28, 10); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 6, y + 2); ctx.lineTo(x, y + 10); ctx.lineTo(x + 6, y + 2); ctx.fill();
  ctx.fillStyle = '#5a2040'; ctx.textAlign = 'center'; ctx.fillText(text, x, y - 7);
}
function drawPedestal() {
  if (PEDESTAL.show <= 0) return;
  const x = PEDESTAL.x, y = PEDESTAL.y, a = PEDESTAL.show;
  ctx.globalAlpha = a;
  ctx.fillStyle = '#5a4a6a'; ctx.fillRect(x - 22, y - 44, 44, 44); ctx.fillStyle = '#7a6a8a'; ctx.fillRect(x - 28, y - 50, 56, 8);
  if (!PEDESTAL.taken && IMG.mug) {
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glowSprite('#ffc060'), x - 70, y - 160, 140, 140); ctx.globalCompositeOperation = 'source-over';
    const m = IMG.mug, s = .55, b = Math.sin(time * 3) * 4; ctx.drawImage(m, x - m.width * s / 2, y - 50 - m.height * s + b, m.width * s, m.height * s);
    if (Math.abs(pl.x - x) < 300) bubble(x, y - 130 + b, 'Кухоль-тримач');
  }
  ctx.globalAlpha = 1;
}
function drawSign(s) {
  ctx.font = '700 13px Georgia,serif'; const w = Math.max(120, ctx.measureText(s.text).width + 22);
  ctx.fillStyle = '#4a3020'; ctx.fillRect(s.x - 3, s.y - 40, 6, 40);
  ctx.fillStyle = '#8a6038'; rr(s.x - w / 2, s.y - 74, w, 36, 6); ctx.fill(); ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff1d0'; ctx.textAlign = 'center'; ctx.fillText(s.text, s.x, s.y - 51);
}
function drawCheckpoint(c) {
  ctx.fillStyle = '#6a6a7a'; ctx.fillRect(c.x - 3, c.y - 80, 6, 80);
  ctx.fillStyle = c.on ? '#5ad0ff' : '#5a4a6a';
  ctx.beginPath(); ctx.moveTo(c.x + 3, c.y - 80); ctx.lineTo(c.x + 36 + Math.sin(time * 6) * 4, c.y - 70); ctx.lineTo(c.x + 3, c.y - 58); ctx.fill();
}
function lights() {
  // darkness with holes, drawn into a half-res canvas
  const L = lightCv, lc = lightCtx, k = .5;
  lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, L.width, L.height);
  lc.fillStyle = state === 'end' ? 'rgba(10,5,25,.35)' : 'rgba(8,4,22,.72)'; lc.fillRect(0, 0, L.width, L.height);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => { x = (x - cam.x) * k; y = (y - cam.y) * k; r *= k; if (x < -r || x > L.width + r || y < -r || y > L.height + r) return; lc.drawImage(holeSprite, x - r, y - r, r * 2, r * 2); };
  const glow = [];
  for (const t of ents.torches) { const r = 230 + Math.sin(time * 9 + t.x) * 12; hole(t.x, t.y - 10, r); glow.push([t.x, t.y - 10, 170, '#ff8a30', .35]); }
  hole(pl.x + 13, pl.y + 25, 190);
  for (const c of cans) if (!c.got) { hole(c.x, c.y, 90); glow.push([c.x, c.y, 70, CAN_COL[c.i % 10], .25]); }
  for (let x = Math.floor(cam.x / T); x < (cam.x + VW) / T; x += 2) if (tileAt(x, B + 1) === 'L') { hole(x * T + T, (B + 1) * T, 150); glow.push([x * T + T, (B + 1) * T, 120, '#ff5a10', .3]); }
  for (const d of dice) { hole(d.x, d.y, 70); glow.push([d.x, d.y, 50, '#fff0b0', .4]); }
  for (const c of ents.checkpoints) if (c.on) { hole(c.x, c.y - 60, 110); glow.push([c.x, c.y - 60, 70, '#5ad0ff', .3]); }
  if (boss && !boss.dead) { hole(boss.x + boss.w / 2, boss.y + 30, 260); glow.push([boss.x + boss.w / 2, boss.y + 20, 90, '#7cff4a', .3]); }
  hole(CAGE.x, CAGE.y - 40, 170); glow.push([CAGE.x, CAGE.y - 40, 110, '#ff7ad0', .25]);
  if (PEDESTAL.show) hole(PEDESTAL.x, PEDESTAL.y - 70, 220);
  if (gateOpen < 1) glow.push([GATE_X * T + 20, (B - 4) * T, 120, '#ffd38a', .2]);
  for (const p of parts) if (p.r > 2.5) hole(p.x, p.y, 30);
  ctx.drawImage(L, cam.x, cam.y, VW, VH);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, c, a] of glow) { if (x < cam.x - r || x > cam.x + VW + r) continue; ctx.globalAlpha = a; ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
let lightCv, lightCtx;
function draw() {
  ctx.setTransform(SC * DPR, 0, 0, SC * DPR, 0, 0);
  // parallax
  const fx = -(cam.x * .1) % 1400; ctx.drawImage(farBg, fx, 0); ctx.drawImage(farBg, fx + 1400, 0); if (fx + 2800 < VW) ctx.drawImage(farBg, fx + 2800, 0);
  const mx = -(cam.x * .35) % 1200, my = -(cam.y - (B * T - VH)) * .3;
  for (let i = 0; i < 3; i++) ctx.drawImage(midBg, mx + i * 1200, my);
  const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake;
  ctx.save(); ctx.translate(-cam.x + sx, -cam.y + sy);
  for (const t of ents.torches) drawTorch(t);
  for (const s of ents.signs) drawSign(s);
  for (const c of ents.checkpoints) drawCheckpoint(c);
  drawTiles(); drawGateSign();
  for (const m of ents.movers) { for (let i = 0; i < m.w / T; i++) ctx.drawImage(plank, m.x + i * T, m.y); ctx.fillStyle = 'rgba(160,120,255,.5)'; ctx.fillRect(m.x, m.y + 14, m.w, 3); }
  drawPedestal(); drawCage();
  for (const c of cans) if (!c.got) drawCan(c);
  for (const e of enemies) drawFoe(e);
  for (const r of rocks) { ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.r); ctx.fillStyle = '#7a6a5a'; rr(-14, -12, 28, 24, 8); ctx.fill(); ctx.fillStyle = '#9a8a7a'; ctx.fillRect(-8, -8, 8, 6); ctx.restore(); }
  for (const w of waves) { ctx.fillStyle = 'rgba(255,140,50,.8)'; ctx.beginPath(); ctx.moveTo(w.x - 20, B * T); ctx.lineTo(w.x, B * T - 30); ctx.lineTo(w.x + 20, B * T); ctx.fill(); }
  if (state !== 'title') { if (state === 'end') drawEndHero(); else drawPlayer(pl); }
  for (const d of dice) drawDie(d);
  for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.col; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
  ctx.globalAlpha = 1;
  lights();
  for (const p of pops) { ctx.globalAlpha = Math.min(1, p.life / p.max * 2); ctx.font = `700 ${p.size}px Georgia,serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#1a0a10'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * .6})`; ctx.fillRect(0, 0, VW, VH); }
  if (state === 'play') hud();
  if (state === 'title') titleScreen();
  if (state === 'end') endScreen();
}
function drawEndHero() {
  // Nazar raises the mug: the can drops into it
  const t = endT, x = pl.x + pl.w / 2, y = pl.y + pl.h;
  drawPlayer({ ...pl, vx: 0, ground: true, inv: 0, sq: 1 });
  if (!IMG.mug) return;
  const m = IMG.mug, s = .42, mx = x + 30, my = y - 70 - Math.min(1, t / .8) * 40;
  const cimg = IMG.can4, cs = .52, drop = Math.min(1, Math.max(0, (t - .9) / .6));
  if (t > .7 && drop < 1) ctx.drawImage(cimg, mx - cimg.width * cs / 2, my - 140 + drop * 100 - cimg.height * cs / 2, cimg.width * cs, cimg.height * cs);
  if (drop >= 1) { ctx.save(); ctx.beginPath(); ctx.rect(mx - 60, my - 200, 120, 180); ctx.clip(); ctx.drawImage(cimg, mx - cimg.width * cs / 2, my - 52 - cimg.height * cs / 2, cimg.width * cs, cimg.height * cs); ctx.restore(); }
  ctx.drawImage(m, mx - m.width * s / 2, my - m.height * s / 2, m.width * s, m.height * s);
  if (drop >= 1 && !pl.cheered) { pl.cheered = 1; SFX.crit(); burst(mx, my - 40, '#ffd38a', 50, 380, 1.4, 300); shake = 10; }
}
function hud() {
  ctx.save();
  ctx.fillStyle = 'rgba(15,8,26,.7)'; rr(10, 10, 290, 62, 14); ctx.fill(); ctx.strokeStyle = 'rgba(255,200,100,.6)'; ctx.lineWidth = 2; ctx.stroke();
  if (IMG.head) ctx.drawImage(IMG.head, 16, 12, 40, 40 * IMG.head.height / IMG.head.width > 58 ? 58 : 40 * IMG.head.height / IMG.head.width);
  ctx.fillStyle = '#ffd38a'; ctx.font = '700 16px Georgia,serif'; ctx.textAlign = 'left'; ctx.fillText('НАЗАР · LVL ' + lvl, 64, 32);
  ctx.fillStyle = '#000'; rr(64, 42, 150, 10, 5); ctx.fill();
  const g = ctx.createLinearGradient(64, 0, 214, 0); g.addColorStop(0, '#ff5a8a'); g.addColorStop(1, '#ffd23a'); ctx.fillStyle = g; rr(64, 42, Math.max(10, 150 * lvl / 26), 10, 5); ctx.fill();
  ctx.fillStyle = '#ccb'; ctx.font = '700 11px Georgia,serif'; ctx.fillText(lvl + '/26', 220, 51);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i < pl.hp ? '#ff4a6a' : '#3a2a3a'; heart(258 + (i % 3) * 14, 26 + (i > 2 ? 18 : 0) - (i > 2 ? 0 : 0), 6); }
  ctx.restore();
  if (toasts.length) {
    const t = toasts[0], a = Math.min(1, (t.max - t.life) * 5, t.life * 3);
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.font = '700 28px Georgia,serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#120818'; ctx.strokeText(t.text, VW / 2, 110); ctx.fillStyle = t.col; ctx.fillText(t.text, VW / 2, 110);
    if (t.sub) { ctx.font = '700 16px Georgia,serif'; ctx.lineWidth = 4; ctx.strokeText(t.sub, VW / 2, 136); ctx.fillStyle = '#f4e6d0'; ctx.fillText(t.sub, VW / 2, 136); }
    ctx.globalAlpha = 1;
  }
  if (boss && !boss.dead) {
    ctx.fillStyle = 'rgba(15,8,26,.75)'; rr(VW / 2 - 200, VH - 46, 400, 30, 10); ctx.fill();
    ctx.fillStyle = '#5a1a1a'; ctx.fillRect(VW / 2 - 190, VH - 36, 380, 12); ctx.fillStyle = '#7cff4a'; ctx.fillRect(VW / 2 - 190, VH - 36, 380 * boss.hp / boss.max, 12);
    ctx.fillStyle = '#ffd38a'; ctx.font = '700 12px Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText('ГОЛЕМ ЕНЕРГЕТИКІВ', VW / 2, VH - 50);
  }
}
function this_VW() { return VW; }
function heart(x, y, s) { ctx.beginPath(); ctx.moveTo(x, y + s * .9); ctx.bezierCurveTo(x - s * 1.6, y - s * .2, x - s * .6, y - s * 1.3, x, y - s * .3); ctx.bezierCurveTo(x + s * .6, y - s * 1.3, x + s * 1.6, y - s * .2, x, y + s * .9); ctx.fill(); }
function titleScreen() {
  ctx.fillStyle = 'rgba(8,4,18,.55)'; ctx.fillRect(0, 0, VW, VH);
  ctx.save(); const k = VH / 540; ctx.scale(k, k); const W2 = Math.round(VW / k), H2 = 540;
  const cx = W2 / 2;
  if (IMG.toast) { const h = 330, w = h * IMG.toast.width / IMG.toast.height; ctx.drawImage(glowSprite('#7a4aff'), cx - 330 - 120, 70, 360, 360); ctx.drawImage(IMG.toast, cx - 330 - w / 2 + 60, H2 - h, w, h); }
  ctx.textAlign = 'center';
  const tx = cx + 140;
  ctx.font = '700 22px Georgia,serif'; ctx.fillStyle = '#f4e6d0'; ctx.fillText('З ДНЕМ НАРОДЖЕННЯ!', tx, 88);
  ctx.font = '700 64px Georgia,serif'; ctx.lineWidth = 8; ctx.strokeStyle = '#120818'; ctx.strokeText('НАЗАР', tx, 156); ctx.fillStyle = '#ffd38a'; ctx.fillText('НАЗАР', tx, 156);
  ctx.font = '700 30px Georgia,serif'; ctx.fillStyle = '#ff7ab0'; ctx.fillText('LEVEL 26', tx, 196);
  ctx.font = '15px Georgia,serif'; ctx.fillStyle = '#e0d0c0';
  ['Dungeon Master потрапив у власне підземелля.', 'Кожна банка Monster = +1 рівень. Збери 26,', 'переможи Голема Енергетиків і забери свій кухоль.'].forEach((l, i) => ctx.fillText(l, tx, 236 + i * 22));
  for (let i = 0; i < 10; i++) { const img = IMG['can' + i]; if (img) { const s = .42, b = Math.sin(time * 3 + i) * 4; ctx.drawImage(img, tx - 190 + i * 38 - img.width * s / 2, 322 + b, img.width * s, img.height * s); } }
  const pulse = 1 + Math.sin(time * 4) * .04;
  ctx.save(); ctx.translate(tx, 430); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffb840'; rr(-110, -28, 220, 56, 28); ctx.fill(); ctx.fillStyle = '#2a1408'; ctx.font = '700 26px Georgia,serif'; ctx.fillText(loaded ? '▶ ГРАТИ' : 'Завантаження…', 0, 9); ctx.restore();
  ctx.font = '12px Georgia,serif'; ctx.fillStyle = '#a090a0'; ctx.fillText(touch ? 'Кнопки на екрані: ◀ ▶ рух · ▲ стрибок · D20 кидок' : '← → рух · Пробіл стрибок · X кидок D20 · M звук', tx, 486);
  ctx.fillText('Музика: Epidemic Sound', tx, 506);
  ctx.restore();
}
function endScreen() {
  const a = Math.min(1, Math.max(0, (endT - 2.2) / .8)); if (a <= 0) return;
  ctx.globalAlpha = a; ctx.fillStyle = 'rgba(8,4,18,.6)'; ctx.fillRect(0, 0, VW, VH);
  ctx.save(); const k = VH / 540; ctx.scale(k, k); const W2 = Math.round(VW / k), H2 = 540;
  const cx = W2 / 2;
  if (IMG.toast) { const h = 300, w = h * IMG.toast.width / IMG.toast.height; ctx.drawImage(glowSprite('#ffb040'), cx - 420, 60, 380, 380); ctx.drawImage(IMG.toast, cx - 230 - w / 2, H2 - h, w, h); }
  ctx.save(); ctx.translate(cx - 30, H2 - 20); ctx.scale(1.4, 1.4); drawPrincess(0, 0, true); ctx.restore();
  ctx.textAlign = 'center'; const tx = cx + 200;
  ctx.font = '700 52px Georgia,serif'; ctx.lineWidth = 8; ctx.strokeStyle = '#120818'; ctx.strokeText('LVL 26!', tx, 110); ctx.fillStyle = '#ffd38a'; ctx.fillText('LVL 26!', tx, 110);
  ctx.font = '700 26px Georgia,serif'; ctx.fillStyle = '#ff7ab0'; ctx.fillText('З днем народження, Назаре!', tx, 156);
  ctx.font = '16px Georgia,serif'; ctx.fillStyle = '#f0e0d0';
  ['Справжній Dungeon Master: усі 26 банок,', 'Голем переможений, принцеса врятована,', 'кухоль-тримач на місці. Будьмо!'].forEach((l, i) => ctx.fillText(l, tx, 200 + i * 24));
  const sec = ((endTime - startTime) / 1000) | 0;
  ctx.font = '700 15px Georgia,serif'; ctx.fillStyle = '#9fe0ff'; ctx.fillText(`Час: ${(sec / 60) | 0}:${String(sec % 60).padStart(2, '0')} · Падінь: ${deaths}`, tx, 290);
  if (endT > 4) { ctx.fillStyle = '#ffb840'; rr(tx - 100, 330, 200, 50, 25); ctx.fill(); ctx.fillStyle = '#2a1408'; ctx.font = '700 22px Georgia,serif'; ctx.fillText('↻ Ще раз', tx, 362); }
  ctx.restore(); ctx.globalAlpha = 1;
}

// ---------- input ----------
const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const KM = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', KeyX: 'dice', KeyJ: 'dice', KeyK: 'dice' };
addEventListener('keydown', e => { const k = KM[e.code]; if (k) { if (!keys[k]) pressed[k] = 1; keys[k] = 1; e.preventDefault(); } if (e.code === 'KeyM') toggleMute(); if ((e.code === 'Enter' || e.code === 'Space') && state !== 'play') tapScreen(); });
addEventListener('keyup', e => { const k = KM[e.code]; if (k) keys[k] = 0; });
document.querySelectorAll('.b').forEach(b => {
  const k = b.dataset.k;
  const on = e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); if (!keys[k]) pressed[k] = 1; keys[k] = 1; b.classList.add('on'); };
  const off = e => { e.preventDefault(); keys[k] = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
});
cv.addEventListener('pointerdown', e => { if (state !== 'play') tapScreen(); });
function toggleMute() { muted = !muted; document.getElementById('mute').textContent = muted ? '✕' : '♪'; if (muted) { music.pause(); winMusic.pause(); } else if (state === 'play') music.play().catch(() => { }); else if (state === 'end') winMusic.play().catch(() => { }); }
document.getElementById('mute').addEventListener('pointerdown', e => { e.stopPropagation(); toggleMute(); });
document.getElementById('fs').addEventListener('pointerdown', e => { e.stopPropagation(); goFull(); });
function goFull() {
  const d = document.documentElement;
  try { (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d, { navigationUI: 'hide' })?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch (e) { }
}
let loaded = false;
function tapScreen() {
  if (!loaded) return;
  audioInit(); if (AC && AC.state === 'suspended') AC.resume();
  if (state === 'title') { if (touch) goFull(); start(); }
  else if (state === 'end' && endT > 4) { winMusic.pause(); start(); }
}
function start() {
  reset(); state = 'play'; pl.cheered = 0;
  if (!muted) { music.currentTime = 0; music.play().catch(() => { }); }
  document.querySelectorAll('.pad').forEach(p => p.style.display = touch ? 'flex' : 'none');
  toast('Збери 26 банок Monster!', 'Кожна банка = +1 рівень', '#ffd38a', 3);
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
reset(); state = 'title'; cam.x = 0;
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; acc += dt;
  while (acc >= 1 / 120) {
    if (state === 'title') { time += 1 / 120; cam.x = (Math.sin(time * .08) * .5 + .5) * 1400; cam.y = (B + 3) * T - VH; for (const p of parts) { p.life -= 1 / 120; } }
    else update(1 / 120);
    for (const k in pressed) delete pressed[k];
    acc -= 1 / 120;
  }
  draw();
  requestAnimationFrame(frame);
}
loading.then(() => { loaded = true; });
requestAnimationFrame(frame);
// test hooks
window.__g = { get state() { return state; }, get lvl() { return lvl; }, set lvl(v) { lvl = v; }, get pl() { return pl; }, get boss() { return boss; }, cans: () => cans, tp: (x, y) => { pl.x = x * T; pl.y = y * T; pl.vx = pl.vy = 0; }, keys, pressed, start };
