import Phaser from 'phaser';
import { FIGHTER_IDS, getFighter, randomRoomCode, normalizeRoomCode, type MatchStartMsg, type RoomSnapshot, type ServerMsg } from '@ak/shared';
import { sfx } from './audio/sfx';
import { music } from './audio/music';
import { setAnalyticsContext, track, uid } from './analytics';
import { Controls } from './input/controls';
import { NetSession, RoomLink } from './net';
import { DemoAI, LocalVsAI, Showcase, Training, type DummyMode } from './session';
import { StageScene, VIEW_H, VIEW_W } from './stage';
import { closingGuard, cloudLoad, cloudSave, entryParams, haptic, initTelegram, shareLinks, tg, tgUser } from './tg';
import { hud, specialNames } from './ui/hud';
import { bracketScreen } from './ui/bracket';
import { CHAR_UI, charIcon, portraitFacing } from './chars';
import type { Difficulty } from './ai';
import { avatarDataUrl, loadImage, renderAvatar, type CropState } from './avatar';

initTelegram();
const entry = entryParams();
const user = tgUser();
setAnalyticsContext({ ref: entry.ref, tgId: user?.id ?? null, initData: tg()?.initData ?? '' });
track('open', { tg: user ? 1 : 0 });

// ───────── persistent prefs ─────────
const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(`ar.${user?.id ?? 'web'}.${k}`); return v ? JSON.parse(v) as T : d; } catch { return d; } },
  set(k: string, v: unknown): void { try { localStorage.setItem(`ar.${user?.id ?? 'web'}.${k}`, JSON.stringify(v)); } catch { /* */ } },
};
const prefs = {
  name: store.get('name', user?.name ?? ''),
  char: store.get('char', 'pyro'),
  difficulty: store.get<Difficulty>('difficulty', 'normal'),
  sound: store.get('sound', true),
  voice: store.get('voice', true),
  blood: store.get('blood', true),
  gfx: store.get<'hd' | 'retro'>('gfx', 'hd'),
  audio: store.get<'hq' | 'retro'>('audio', 'hq'),
  music: store.get('music', true),
  avatar: store.get<string | null>('avatar', null),
  faceInFight: store.get('faceInFight', true),
};
const savePrefs = () => Object.entries(prefs).forEach(([k, v]) => store.set(k, v));

/** Name + avatar also go to Telegram CloudStorage, so the profile follows the player across devices. */
function saveProfile(): void {
  if (!user) return;
  void cloudSave('profile', JSON.stringify({ name: prefs.name, avatar: prefs.avatar, face: prefs.faceInFight, t: Date.now() }));
  store.set('profileT', Date.now());
}
async function loadProfile(): Promise<void> {
  if (!user) return;
  const raw = await cloudLoad('profile');
  if (!raw) { if (prefs.name || prefs.avatar) saveProfile(); return; }
  try {
    const p = JSON.parse(raw) as { name?: string; avatar?: string | null; face?: boolean; t?: number };
    if ((p.t ?? 0) <= store.get('profileT', 0)) return;
    if (typeof p.name === 'string') prefs.name = p.name.slice(0, 16);
    if (p.avatar === null || (typeof p.avatar === 'string' && p.avatar.startsWith('data:image/'))) prefs.avatar = p.avatar ?? null;
    if (typeof p.face === 'boolean') prefs.faceInFight = p.face;
    savePrefs();
    store.set('profileT', p.t ?? Date.now());
  } catch { /* corrupt cloud value: keep local */ }
}
void loadProfile();
sfx.muted = !prefs.sound;
sfx.announcer = prefs.voice;
sfx.mode = prefs.audio;
music.mode = prefs.audio;
music.enabled = prefs.music && prefs.sound;
const RETRO = prefs.gfx === 'retro';

const controls = new Controls();
if (Controls.isTouch) document.documentElement.classList.add('touch');
const screenEl = document.getElementById('screen')!;
let stage!: StageScene;
let link: RoomLink | null = null;

// ───────── Phaser ─────────
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // retro: render the same 960×540 world into a 480×270 canvas with nearest-neighbour scaling (16-bit look)
  width: RETRO ? VIEW_W / 2 : VIEW_W,
  height: RETRO ? VIEW_H / 2 : VIEW_H,
  backgroundColor: '#0b0a12',
  pixelArt: RETRO,
  antialias: !RETRO,
  roundPixels: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: 60, smoothStep: false },
  input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  scene: [StageScene],
  callbacks: { preBoot: (g) => { g.registry.set('gfx', prefs.gfx); } },
  audio: { noAudio: true },
});

game.events.once('stage-ready', (s: StageScene) => {
  stage = s;
  (window as unknown as { __stage: StageScene }).__stage = s;
  stage.fxBlood(prefs.blood);
  if (entry.room) openRoom(entry.room); else mainMenu();
});

// unlock audio on first touch (mobile autoplay policy)
const unlock = () => { sfx.unlock(); music.attach(sfx.context); music.resume(); removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

// ───────── helpers ─────────
function h(html: string): void { screenEl.innerHTML = html; }
function on(sel: string, fn: (el: HTMLElement) => void, ev = 'click'): void {
  screenEl.querySelectorAll<HTMLElement>(sel).forEach((el) => el.addEventListener(ev, () => { sfx.play('select'); haptic(); fn(el); }));
}
function esc(s: string): string { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!); }

function demo(force?: [string, string]): void {
  music.play('menu');
  stage.demo = true;
  hud.show(false);
  controls.showPad(false);
  const pool = [...FIGHTER_IDS].sort(() => Math.random() - 0.5);
  const chars: [string, string] = force ?? [pool[0]!, pool[1]!];
  demoChars = chars.join();
  stage.start({ chars, skipIntro: true }, new DemoAI(), { onEnd: () => demo() });
}
let demoChars = '';

function vsSplash(chars: [string, string], names: [string, string], faces: (string | null)[] = [null, null]): void {
  const el = document.createElement('div');
  el.className = 'vs';
  const img = (id: string, side: 'l' | 'r') => {
    // left fighter must look right, right fighter must look left
    const flip = (portraitFacing(id) === 'R') !== (side === 'l');
    return `<div class="vs-img" style="background-image:url(./assets/portraits/${id}.webp);${flip ? 'transform:scaleX(-1)' : ''}"></div>`;
  };
  const badge = (i: number) => (faces[i] ? `<div class="vs-badge"><img src="${faces[i]}" alt=""></div>` : '');
  el.innerHTML = `<div class="vs-side l">${img(chars[0], 'l')}${badge(0)}<b>${esc(names[0])}</b></div>
    <div class="vs-mid">VS</div>
    <div class="vs-side r">${img(chars[1], 'r')}${badge(1)}<b>${esc(names[1])}</b></div>`;
  document.getElementById('app')!.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 400); }, 1700);
}

function playMatch(start: () => void): void {
  music.play('fight');
  goFullscreen();
  stage.demo = false;
  h('');
  hud.show(true);
  controls.showPad(true);
  closingGuard(true);
  start();
}

function leaveToMenu(): void {
  link?.close();
  link = null;
  closingGuard(false);
  history.replaceState(null, '', location.pathname);
  mainMenu();
}

// ───────── screens ─────────
function mainMenu(): void {
  demo();
  armAttract();
  h(`<div class="panel">
    <div class="title">ARENA RUMBLE</div>
    <div class="tag">16-BIT ARCADE FIGHTER · 1 НА 1</div>
    <div class="menu">
      <button class="btn gold" id="vsai">1 ГРАВЕЦЬ</button>
      <button class="btn" id="online">ГРА З ДРУЗЯМИ</button>
      <button class="btn" id="train">ТРЕНУВАННЯ</button>
      <button class="btn" id="moves">ПРИЙОМИ Й КОМБО</button>
      <button class="btn" id="ava">МІЙ АВАТАР</button>
      <button class="btn" id="opts">НАЛАШТУВАННЯ</button>
    </div>
    <div class="muted">${Controls.isTouch ? 'Ліворуч — джойстик, праворуч — удари. SP — спецприйом.' : 'Стрілки/WASD · U J I K — удари · L/Пробіл — блок · O — спец'}</div>
  </div>`);
  on('#vsai', () => charSelect('ai'));
  on('#online', () => onlineMenu());
  on('#train', () => charSelect('train'));
  on('#moves', () => movesList());
  on('#opts', () => options());
  on('#ava', () => avatarEditor());
}

const ARW: Record<string, string> = { D: '↓', U: '↑', N: '', F: '→', B: '←', DF: '↘' };
const BTN_N: Record<number, string> = { 16: 'HP', 32: 'LP', 64: 'HK', 128: 'LK' };
const motionText = (m: readonly string[], b: number) => `${m.map((t) => ARW[t] ?? '').filter(Boolean).join(' ')} + ${BTN_N[b] ?? ''}`;

// ───────── attract mode: CPU-vs-CPU auto tournament after 10 s on the main menu ─────────
let attractTimer = 0;
let attractOn = false;
const ATTRACT_IDLE_MS = 10000;

function armAttract(): void {
  clearTimeout(attractTimer);
  if (new URLSearchParams(location.search).has('noattract')) return;
  attractTimer = window.setTimeout(() => { if (screenEl.querySelector('#vsai')) startAttract(); }, ATTRACT_IDLE_MS);
}
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, () => {
  if (attractOn) { stopAttract(); return; }
  if (screenEl.querySelector('#vsai')) armAttract();
}, { capture: true }));

function stopAttract(): void {
  attractOn = false;
  clearTimeout(attractTimer);
  stage.stop();
  hud.show(false);
  document.querySelector('.attract-tag')?.remove();
  setTimeout(() => mainMenu(), 30); // after the click that woke us up
}

function startAttract(): void {
  attractOn = true;
  track('attract');
  const pool = [...FIGHTER_IDS].sort(() => Math.random() - 0.5).slice(0, 4);
  const members = pool.map((c, i) => ({ id: `cpu${i}`, name: getFighter(c).name, char: c, host: false, online: true, wins: 0 }));
  const r: RoomSnapshot = {
    code: 'DEMO', phase: 'intermission', mode: 'tournament', members, queue: [], champion: null, matchNo: 0, current: null,
    bracket: [[{ a: 'cpu0', b: 'cpu1', winner: null }, { a: 'cpu2', b: 'cpu3', winner: null }], [{ a: null, b: null, winner: null }]],
  };
  const tag = document.createElement('div');
  tag.className = 'attract-tag';
  tag.textContent = 'ДЕМО-ТУРНІР · ТОРКНИСЬ, ЩОБ ГРАТИ';
  document.getElementById('app')?.appendChild(tag) ?? document.body.appendChild(tag);
  const order: [number, number][] = [[0, 0], [0, 1], [1, 0]];
  let step = 0;
  const showBracket = (then: () => void, ms: number) => {
    if (!attractOn) return;
    hud.show(false);
    stage.demo = true;
    h(`<div class="panel attract"><div class="title" style="font-size:18px">🏆 АВТОТУРНІР</div>${bracketScreen(r, null, () => null)}</div>`);
    setTimeout(() => { if (attractOn) then(); }, ms);
  };
  const next = () => {
    if (!attractOn) return;
    if (step >= order.length) {
      showBracket(() => { if (attractOn) startAttract(); }, 6000);
      return;
    }
    const [ri, mi] = order[step]!;
    const bm = r.bracket![ri]![mi]!;
    r.current = { p1: bm.a!, p2: bm.b! };
    const ch = (id: string) => members.find((m) => m.id === id)!.char;
    const nm = (id: string) => members.find((m) => m.id === id)!.name;
    showBracket(() => {
      const chars: [string, string] = [ch(bm.a!), ch(bm.b!)];
      vsSplash(chars, [nm(bm.a!), nm(bm.b!)]);
      h('');
      stage.demo = false;
      music.play('fight');
      hud.show(true);
      controls.showPad(false);
      stage.start({ chars }, new DemoAI('hard', 11 + step * 7), {
        names: [nm(bm.a!), nm(bm.b!)],
        onEnd: (st) => {
          if (!attractOn) return;
          const w = st.winner === 1 ? bm.b! : bm.a!;
          bm.winner = w;
          members.find((m) => m.id === w)!.wins++;
          if (ri === 0) { const fin = r.bracket![1]![0]!; if (mi === 0) fin.a = w; else fin.b = w; }
          else { r.champion = w; r.phase = 'results'; r.current = null; }
          r.matchNo++;
          step++;
          next();
        },
      });
    }, 3200);
  };
  next();
}

function charTiles(selected: string, attr = 'data-id'): string {
  return `<div class="tiles">${FIGHTER_IDS.map((id) =>
    `<div class="tile ${id === selected ? 'sel' : ''}" ${attr}="${id}" title="${esc(getFighter(id).name)}" style="background-image:url(./assets/portraits/${id}.webp)"><span>${esc(getFighter(id).name)}</span></div>`).join('')}</div>`;
}

function charInfo(id: string): string {
  const f = getFighter(id);
  const ui = CHAR_UI[id];
  const names = specialNames(id);
  return `<div class="cinfo">
    <div class="cportrait" style="background-image:url(./assets/portraits/${id}.webp)"></div>
    <div class="ctext">
      <div class="cn" style="color:${ui?.color ?? '#fff'}">${charIcon(id)} ${esc(f.name.toUpperCase())}</div>
      ${ui?.bio ? `<div class="bio">${esc(ui.bio)}</div>` : ''}
      <div class="cmoves">${f.specials.map((sp, i) => `<div><span>${esc(names[i] ?? '')}</span><b>${motionText(sp.motion, sp.button)}</b></div>`).join('')}
      <div><span>☠ ${esc(f.finishers[0]!.name)}</span><b>${motionText(f.finishers[0]!.motion, f.finishers[0]!.button)}</b></div></div>
    </div></div>`;
}

let showcaseChar = '';
function startShowcase(id: string): void {
  if (showcaseChar === id && stage.state) return;
  showcaseChar = id;
  demoChars = '';
  stage.demo = true;
  const partner = id === 'stacker' ? 'master' : 'stacker';
  stage.start({ chars: [id, partner], skipIntro: true, stage: stage.stageId === 'temple' ? undefined : stage.stageId }, new Showcase(), {});
  const st = stage.state!;
  st.fighters[0].x = 120 * 100; st.fighters[1].x = 270 * 100;
}

function charSelect(mode: 'ai' | 'train'): void {
  let pick = FIGHTER_IDS.includes(prefs.char) ? prefs.char : 'pyro';
  let diff = prefs.difficulty;
  showcaseChar = '';
  const render = () => {
    startShowcase(pick);
    h(`<div class="panel csel">
      <div class="title" style="font-size:18px;margin-bottom:6px">ОБЕРИ БІЙЦЯ</div>
      <div class="cgrid">${charInfo(pick)}${charTiles(pick)}</div>
      <div class="row2 csel-bar">${mode === 'ai' ? (['easy', 'normal', 'hard'] as Difficulty[]).map((d) => `<button class="btn small ${d === diff ? 'sel' : ''}" data-d="${d}">${{ easy: 'ЛЕГКО', normal: 'НОРМА', hard: 'ВАЖКО' }[d]}</button>`).join('') : ''}
      <button class="btn small" id="back">НАЗАД</button><button class="btn small" id="rnd">🎲</button><button class="btn small gold" id="go">БІЙ!</button></div>
    </div>`);
    on('.tile', (el) => { pick = el.dataset.id!; sfx.play('whiff'); render(); });
    on('[data-d]', (el) => { diff = el.dataset.d as Difficulty; render(); });
    on('#rnd', () => { pick = FIGHTER_IDS[Math.floor(Math.random() * FIGHTER_IDS.length)]!; render(); });
    on('#back', () => mainMenu());
    on('#go', () => {
      prefs.char = pick; prefs.difficulty = diff; savePrefs();
      const others = FIGHTER_IDS.filter((x) => x !== pick);
      const cpu = others[Math.floor(Math.random() * others.length)] ?? pick;
      if (mode === 'ai') startVsAI(pick, cpu, diff);
      else startTraining(pick, cpu);
    });
  };
  render();
}

function startVsAI(p: string, cpu: string, diff: Difficulty): void {
  track('match_ai', { char: p, diff });
  vsSplash([p, cpu], [prefs.name || getFighter(p).name, getFighter(cpu).name], [myFace(), null]);
  playMatch(() => stage.start({ chars: [p, cpu] }, new LocalVsAI(controls, diff), {
    names: [prefs.name || getFighter(p).name, `CPU ${getFighter(cpu).name}`],
    faces: [myFace(), null],
    onEnd: (s) => {
      track('match_ai_end', { win: s.winner === 0 ? 1 : 0, finisher: s.fatality ? 1 : 0 });
      afterLocal(() => startVsAI(p, cpu, diff), s.winner === 0);
    },
  }));
}

function afterLocal(again: () => void, won: boolean): void {
  controls.showPad(false);
  h(`<div class="panel"><div class="title" style="font-size:22px">${won ? 'ПЕРЕМОГА!' : 'ПОРАЗКА'}</div>
    <div class="menu"><button class="btn gold" id="again">РЕВАНШ</button><button class="btn" id="chars">ІНШИЙ БОЄЦЬ</button><button class="btn" id="menu">МЕНЮ</button></div></div>`);
  on('#again', again);
  on('#chars', () => charSelect('ai'));
  on('#menu', () => { hud.show(false); mainMenu(); });
}

function startTraining(p: string, cpu: string): void {
  const src = new Training(controls);
  let boxes = true;
  playMatch(() => stage.start({ chars: [p, cpu], skipIntro: true }, src, { names: ['ТИ', 'МАНЕКЕН'], showHitboxes: boxes, faces: [myFace(), null] }));
  const bar = document.createElement('div');
  bar.className = 'panel';
  bar.style.cssText = 'position:absolute;top:70px;left:50%;transform:translateX(-50%);padding:6px 8px;display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:96vw';
  const modes: [DummyMode, string][] = [['stand', 'СТОЇТЬ'], ['crouch', 'ПРИСІД'], ['block', 'БЛОК'], ['blockLow', 'НИЗ.БЛОК'], ['jump', 'СТРИБКИ'], ['cpu', 'CPU']];
  bar.innerHTML = modes.map(([m, l]) => `<button class="btn small" data-m="${m}" style="padding:7px">${l}</button>`).join('') +
    `<button class="btn small" id="hb" style="padding:7px">ХІТБОКСИ</button><button class="btn small" id="ex" style="padding:7px">ВИХІД</button>`;
  screenEl.appendChild(bar);
  const mark = () => bar.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.classList.toggle('sel', b.dataset.m === src.dummy));
  mark();
  bar.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.addEventListener('click', () => { src.dummy = b.dataset.m as DummyMode; mark(); }));
  bar.querySelector('#hb')!.addEventListener('click', () => { boxes = !boxes; (stage as unknown as { hooks: { showHitboxes: boolean } }).hooks.showHitboxes = boxes; });
  bar.querySelector('#ex')!.addEventListener('click', () => { hud.show(false); closingGuard(false); mainMenu(); });
}

function movesList(): void {
  const row = (a: string, b: string) => `<div style="display:flex;justify-content:space-between;gap:14px;padding:3px 0;border-bottom:1px dashed #333"><span>${a}</span><span style="color:var(--gold);white-space:nowrap">${b}</span></div>`;
  const per = FIGHTER_IDS.map((id) => {
    const f = getFighter(id), n = specialNames(id), ui = CHAR_UI[id];
    return `<div style="color:${ui?.color ?? '#9fe3ff'};margin:10px 0 6px">${charIcon(id)} ${esc(f.name.toUpperCase())}</div>` +
      f.specials.map((sp, i) => row(esc(n[i] ?? ''), motionText(sp.motion, sp.button))).join('') +
      row(`☠ «${esc(f.finishers[0]!.name)}»`, motionText(f.finishers[0]!.motion, f.finishers[0]!.button));
  }).join('');
  h(`<div class="panel" style="text-align:left;max-width:min(94vw,620px)">
    <div class="title" style="font-size:18px;text-align:center">ПРИЙОМИ</div>
    <div class="small" style="line-height:1.9">
      <div style="color:#9fe3ff;margin:6px 0">ЗАГАЛЬНІ</div>
      ${row('Апперкот (підкидає)', '↓ + HP')}${row('Підсічка (низ)', '↓ + LK')}${row('Кидок (впритул)', '→ + LP')}${row('Удар у стрибку', '↑ + будь-який удар')}${row('Блок / низький блок', 'BLK / ↓ + BLK')}
      <div style="color:#9fe3ff;margin:10px 0 6px">КОМБО-ЛАНЦЮЖКИ (на влучанні)</div>
      ${row('Класика', 'LP → LP → HP → HK')}${row('Під дих', 'LK → HP → ↓+HP')}${row('Завершення спецом', '… → будь-який спецприйом')}${row('Жонглювання', 'після підкидання — спец або удар у стрибку')}
      <div style="color:#9fe3ff;margin:10px 0 6px">ПЕРЕЗАРЯДКА</div>
      ${row('Спецприйоми', '1,5 / 2 / 2,5 с')}${row('HK · апперкот · підсічка', '0,7–1 с')}${row('LP · LK · HP', 'без обмежень')}
      ${per}
      <div style="color:#ff5a5a;margin:10px 0 6px">ДОБИВАННЯ ДЛЯ ВСІХ (коли суперник хитається)</div>
      ${row('«Селфі на пам’ять» (здалеку)', '↓ ↓ ← + LK')}${row('«Дзвінок здалеку»', '← → ← + HK')}
      <div class="muted">На телефоні: SP — спец 1, SP + → — спец 2, SP + ↓ — спец 3. Підказки зверху екрана заповнюються, поки ти вводиш комбінацію.</div>
    </div>
    <div class="row2"><button class="btn gold" id="back">НАЗАД</button></div></div>`);
  on('#back', () => mainMenu());
}

function options(): void {
  const t = (b: boolean) => (b ? 'УВІМК' : 'ВИМК');
  h(`<div class="panel"><div class="title" style="font-size:20px">НАЛАШТУВАННЯ</div>
    <div class="menu">
      <div class="profile">
        <div class="pava" id="pava">${prefs.avatar ? `<img src="${prefs.avatar}" alt="">` : '🙂'}</div>
        <div style="flex:1;min-width:0;text-align:left">
          <label class="small">ПРОФІЛЬ · ІМ'Я<br><input class="code-in" id="nm" maxlength="16" style="width:100%;font-size:14px;letter-spacing:1px;margin-top:6px" value="${esc(prefs.name)}" placeholder="${esc(myName())}"></label>
          <button class="btn small" id="pedit" style="margin-top:8px;width:100%">${prefs.avatar ? 'ЗМІНИТИ АВАТАР' : 'СТВОРИТИ АВАТАР З ФОТО'}</button>
          <button class="btn small" id="pface" style="margin-top:6px;width:100%">ОБЛИЧЧЯ В БОЮ: ${prefs.faceInFight ? 'УВІМК' : 'ВИМК'}</button>
        </div>
      </div>
      ${user ? '<div class="small" style="opacity:.6">Профіль зберігається у твоєму Telegram і підтягнеться на іншому пристрої.</div>' : ''}
      <button class="btn" id="snd">ЗВУК: ${t(prefs.sound)}</button>
      <button class="btn" id="vc">ДИКТОР: ${t(prefs.voice)}</button>
      <button class="btn" id="bl">КРОВ: ${t(prefs.blood)}</button>
      <button class="btn" id="mu">МУЗИКА: ${t(prefs.music)}</button>
      <button class="btn" id="gfx">ГРАФІКА: ${prefs.gfx === 'hd' ? 'ПОКРАЩЕНА' : 'РЕТРО 16-БІТ'}</button>
      <button class="btn" id="aud">ЗВУК: ${prefs.audio === 'hq' ? 'ПОКРАЩЕНИЙ' : 'РЕТРО 16-БІТ'}</button>
      <button class="btn" id="fs">НА ВЕСЬ ЕКРАН</button>
      <button class="btn gold" id="ok">ГОТОВО</button>
    </div></div>`);
  on('#snd', () => { prefs.sound = !prefs.sound; sfx.muted = !prefs.sound; music.setEnabled(prefs.music && prefs.sound); savePrefs(); options(); });
  on('#vc', () => { prefs.voice = !prefs.voice; sfx.announcer = prefs.voice; savePrefs(); options(); });
  on('#bl', () => { prefs.blood = !prefs.blood; stage.fxBlood(prefs.blood); savePrefs(); options(); });
  on('#mu', () => { prefs.music = !prefs.music; music.setEnabled(prefs.music && prefs.sound); savePrefs(); options(); });
  on('#gfx', () => { prefs.gfx = prefs.gfx === 'hd' ? 'retro' : 'hd'; savePrefs(); location.reload(); });
  on('#aud', () => { prefs.audio = prefs.audio === 'hq' ? 'retro' : 'hq'; sfx.mode = prefs.audio; music.mode = prefs.audio; savePrefs(); music.setEnabled(prefs.music && prefs.sound); options(); });
  on('#fs', () => goFullscreen(true));
  const keepName = () => { prefs.name = (screenEl.querySelector<HTMLInputElement>('#nm')!.value || '').trim().slice(0, 16); savePrefs(); saveProfile(); };
  on('#pedit', () => { keepName(); avatarEditor(options); });
  on('#pface', () => { keepName(); prefs.faceInFight = !prefs.faceInFight; savePrefs(); options(); });
  on('#ok', () => { keepName(); link?.send({ t: 'name', name: myName() }); mainMenu(); });
}

// ───────── online ─────────
function onlineMenu(): void {
  h(`<div class="panel"><div class="title" style="font-size:20px">ГРА З ДРУЗЯМИ</div>
    <div class="tag">Кімната до 8 людей · бої 1 на 1 · турнір або «переможець лишається»</div>
    <div class="menu">
      <button class="btn gold" id="create">СТВОРИТИ КІМНАТУ</button>
      <div class="row2"><input class="code-in" id="code" maxlength="4" placeholder="КОД" autocomplete="off"><button class="btn" id="join">УВІЙТИ</button></div>
      <button class="btn" id="back">НАЗАД</button>
    </div><div class="status" id="st"></div></div>`);
  on('#create', () => openRoom(randomRoomCode()));
  on('#join', () => {
    const c = normalizeRoomCode(screenEl.querySelector<HTMLInputElement>('#code')!.value);
    if (c) openRoom(c); else screenEl.querySelector('#st')!.textContent = 'Код — 4 символи';
  });
  on('#back', () => mainMenu());
}

function myName(): string {
  return prefs.name || user?.name || `Гравець ${uid().slice(0, 3).toUpperCase()}`;
}

function openRoom(code: string): void {
  link?.close();
  const pid = `${user ? `tg${user.id}` : uid()}`;
  link = new RoomLink(code, () => ({ t: 'hello', pid, name: myName(), char: prefs.char, avatar: prefs.faceInFight ? prefs.avatar ?? undefined : undefined }));
  history.replaceState(null, '', `${location.pathname}?room=${code}`);
  track('room_join', { code });
  const l = link;
  l.onStatus = () => { if (!stage.state || stage.demo) lobby(l); };
  l.on((m: ServerMsg) => onServer(l, m));
  if (stage.demo || !stage.state) demo();
  lobby(l);
}

let currentMatchId = 0;

function onServer(l: RoomLink, m: ServerMsg): void {
  if (l !== link) return;
  switch (m.t) {
    case 'welcome':
    case 'room':
      if (stage.demo || !stage.state || m.room.phase !== 'match' || currentMatchId === 0) {
        if (m.room.phase !== 'match' || !inMatchView) lobby(l);
      }
      break;
    case 'matchStart': startNetMatch(l, m); break;
    case 'matchEnd':
      track('match_net_end', { forfeit: m.forfeit ? 1 : 0 });
      if (m.forfeit) hud.banner('СУПЕРНИК ВИЙШОВ', '', 2000);
      setTimeout(() => { inMatchView = false; currentMatchId = 0; stage.stop(); lobby(l); }, m.forfeit ? 2000 : 2600);
      break;
    case 'desync': console.warn('desync at frame', m.f); break;
    case 'avatar':
      if (m.avatar) roomFaces.set(m.id, m.avatar); else roomFaces.delete(m.id);
      if (inMatchView && l.room?.current) {
        const cur = l.room.current;
        if (m.id === cur.p1) stage.setFace(0, m.avatar);
        if (m.id === cur.p2) stage.setFace(1, m.avatar);
      }
      break;
    case 'error': h(`<div class="panel"><div class="status">${esc(m.msg)}</div><button class="btn" id="back">МЕНЮ</button></div>`); on('#back', leaveToMenu); break;
  }
}

let inMatchView = false;
const roomFaces = new Map<string, string>();

function startNetMatch(l: RoomLink, m: MatchStartMsg): void {
  currentMatchId = m.matchId;
  inMatchView = true;
  const room = l.room;
  const nameOf = (id: string) => room?.members.find((x) => x.id === id)?.name ?? '?';
  const session = new NetSession(l, m, controls);
  const playing = session.localSlot !== null;
  track('match_net', { role: playing ? 'player' : 'spectator' });
  vsSplash(m.chars, [nameOf(m.p1), nameOf(m.p2)], [faceOf(l, m.p1), faceOf(l, m.p2)]);
  playMatch(() => {
    stage.start({ chars: m.chars, seed: m.seed }, session, {
      names: [nameOf(m.p1), nameOf(m.p2)],
      faces: [faceOf(l, m.p1), faceOf(l, m.p2)],
      onEnd: (s) => {
        if (playing) l.send({ t: 'result', matchId: m.matchId, winner: s.winner ?? 'draw' });
      },
    });
  });
  controls.showPad(playing);
  if (!playing) hud.banner('ГЛЯДАЧ', `${nameOf(m.p1)} vs ${nameOf(m.p2)}`, 2500);
}

function faceOf(l: RoomLink, id: string): string | null {
  if (id === l.you) return myFace();
  return roomFaces.get(id) ?? null;
}

function memberAva(face: string | null, char: string): string {
  return face ? `<span class="mava"><img src="${face}" alt=""></span>` : `<span class="mava" style="background-image:url(./assets/portraits/${char}.webp)"></span>`;
}

function myFace(): string | null {
  return prefs.faceInFight ? prefs.avatar : null;
}

function avatarEditor(back: () => void = mainMenu): void {
  let st: CropState | null = null;
  const preview = document.createElement('canvas');
  preview.width = preview.height = 220;
  const draw = () => {
    const g = preview.getContext('2d')!;
    g.clearRect(0, 0, 220, 220);
    if (st) g.drawImage(renderAvatar(st, 220), 0, 0);
    else if (prefs.avatar) { const im = new Image(); im.onload = () => g.drawImage(im, 0, 0, 220, 220); im.src = prefs.avatar; }
    else { g.fillStyle = '#241f36'; g.beginPath(); g.arc(110, 110, 104, 0, Math.PI * 2); g.fill(); g.fillStyle = '#888'; g.font = '60px sans-serif'; g.textAlign = 'center'; g.fillText('🙂', 110, 132); }
  };
  h(`<div class="panel" style="max-width:min(94vw,520px)">
    <div class="title" style="font-size:18px">МІЙ АВАТАР</div>
    <div class="row2" style="align-items:center;gap:16px">
      <div id="pv" style="touch-action:none;cursor:grab"></div>
      <div class="menu" style="min-width:170px">
        <label class="btn gold" style="display:block">ФОТО / СЕЛФІ<input id="file" type="file" accept="image/*" capture="user" hidden></label>
        <label class="btn" style="display:block">З ГАЛЕРЕЇ<input id="file2" type="file" accept="image/*" hidden></label>
        <label class="small" style="text-align:left">МАСШТАБ<input id="zoom" type="range" min="1" max="3" step="0.02" value="1.3" style="width:100%"></label>
        <button class="btn small" id="comic">МУЛЬТ-ФІЛЬТР: УВІМК</button>
        <button class="btn small" id="fight">ОБЛИЧЧЯ В БОЮ: ${prefs.faceInFight ? 'УВІМК' : 'ВИМК'}</button>
      </div>
    </div>
    <div class="muted">Перетягни фото пальцем, щоб обличчя було в колі. Фото обробляється на телефоні; у кімнаті з друзями передається лише маленька мультяшна аватарка.</div>
    <div class="row2"><button class="btn" id="del">ВИДАЛИТИ</button><button class="btn" id="back">НАЗАД</button><button class="btn gold" id="save">ЗБЕРЕГТИ</button></div>
  </div>`);
  screenEl.querySelector('#pv')!.appendChild(preview);
  preview.style.cssText = 'width:200px;height:200px;border-radius:50%;background:#000';
  draw();
  const pick = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    if (!f) return;
    st = { img: await loadImage(f), zoom: Number((screenEl.querySelector('#zoom') as HTMLInputElement).value), ox: 0, oy: -0.04, comic: st?.comic ?? true };
    draw();
  };
  (screenEl.querySelector('#file') as HTMLInputElement).addEventListener('change', (e) => void pick(e.target as HTMLInputElement));
  (screenEl.querySelector('#file2') as HTMLInputElement).addEventListener('change', (e) => void pick(e.target as HTMLInputElement));
  screenEl.querySelector('#zoom')!.addEventListener('input', (e) => { if (st) { st.zoom = Number((e.target as HTMLInputElement).value); draw(); } });
  // drag to pan
  let drag: { x: number; y: number; ox: number; oy: number } | null = null;
  preview.addEventListener('pointerdown', (e) => { if (!st) return; drag = { x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy }; preview.setPointerCapture(e.pointerId); });
  preview.addEventListener('pointermove', (e) => { if (!st || !drag) return; st.ox = drag.ox + (e.clientX - drag.x) / 200; st.oy = drag.oy + (e.clientY - drag.y) / 200; draw(); });
  preview.addEventListener('pointerup', () => { drag = null; });
  on('#comic', (el) => { if (!st) return; st.comic = !st.comic; el.textContent = `МУЛЬТ-ФІЛЬТР: ${st.comic ? 'УВІМК' : 'ВИМК'}`; draw(); });
  on('#fight', (el) => { prefs.faceInFight = !prefs.faceInFight; savePrefs(); el.textContent = `ОБЛИЧЧЯ В БОЮ: ${prefs.faceInFight ? 'УВІМК' : 'ВИМК'}`; });
  on('#del', () => { prefs.avatar = null; st = null; savePrefs(); saveProfile(); link?.send({ t: 'avatar', avatar: null }); draw(); });
  on('#back', () => back());
  on('#save', () => {
    if (st) { prefs.avatar = avatarDataUrl(st); savePrefs(); saveProfile(); track('avatar_set'); link?.send({ t: 'avatar', avatar: myFace() }); }
    back();
  });
}

function lobby(l: RoomLink): void {
  if (inMatchView) return;
  stage.demo || demo();
  hud.show(false);
  controls.showPad(false);
  closingGuard(false);
  const r = l.room;
  const links = shareLinks(l.code);
  if (!r) {
    h(`<div class="panel"><div class="tag">КІМНАТА</div><div class="code">${l.code}</div><div class="status">${l.status === 'closed' ? 'Немає з’єднання, пробуємо ще…' : 'Підключення…'}</div><button class="btn" id="leave">НАЗАД</button></div>`);
    on('#leave', leaveToMenu);
    return;
  }
  const me = r.members.find((m) => m.id === l.you);
  const host = !!me?.host;
  // background shows the upcoming pair already sparring
  if (r.current && stage.demo) {
    const ch = (id: string) => r.members.find((m) => m.id === id)?.char ?? 'pyro';
    const pair: [string, string] = [ch(r.current.p1), ch(r.current.p2)];
    if (demoChars !== pair.join()) demo(pair);
  }
  const players = r.members.filter((m) => m.online);
  const phaseText: Record<RoomSnapshot['phase'], string> = {
    lobby: host ? (players.length < 2 ? 'Чекаємо хоча б одного суперника…' : 'Можна починати!') : 'Хост запустить гру',
    intermission: r.current ? '' : 'Наступний бій зараз почнеться…',
    match: 'Йде бій…',
    results: r.champion ? `🏆 ЧЕМПІОН: ${esc(r.members.find((m) => m.id === r.champion)?.name ?? '')}` : 'Завершено',
  };
  h(`<div class="panel" style="min-width:min(92vw,520px)">
    <div class="tag" style="margin-bottom:4px">КІМНАТА · ${players.length}/8</div>
    <div class="code" ${r.phase !== 'lobby' ? 'style="font-size:22px;margin:4px 0"' : ''}>${l.code}</div>
    <div class="row2" style="margin-top:0">
      <button class="btn small" id="share">ЗАПРОСИТИ</button>
      <button class="btn small" id="copy">КОПІЮВАТИ ПОСИЛАННЯ</button>
    </div>
    ${r.phase !== 'lobby' ? bracketScreen(r, l.you, (id) => (id === l.you ? myFace() : roomFaces.get(id) ?? null)) : ''}
    ${r.phase === 'lobby' || r.phase === 'results' ? `<div style="margin:10px 0 4px">${charTiles(me?.char ?? prefs.char, 'data-c')}</div>` : ''}
    <div style="text-align:left;margin:8px 0;font-size:9px;line-height:2.1">${r.members.map((m) =>
      `<div style="display:flex;justify-content:space-between;gap:8px;${m.online ? '' : 'opacity:.4'}"><span>${memberAva(m.id === l.you ? myFace() : roomFaces.get(m.id) ?? null, m.char)}${m.host ? '★ ' : ''}${esc(m.name)}${m.id === l.you ? ' (ти)' : ''}</span><span>${charIcon(m.char)} ${m.wins ? `🏅${m.wins}` : ''}</span></div>`).join('')}
    </div>
    ${host && (r.phase === 'lobby' || r.phase === 'results') ? `
      <div class="menu row"><button class="btn small ${r.mode === 'tournament' ? 'sel' : ''}" data-mode="tournament">ТУРНІР</button><button class="btn small ${r.mode === 'koth' ? 'sel' : ''}" data-mode="koth">ПЕРЕМОЖЕЦЬ ЛИШАЄТЬСЯ</button></div>
      <button class="btn gold" id="start" style="margin-top:10px;width:100%" ${players.length < 2 ? 'disabled' : ''}>${r.phase === 'results' ? 'НОВИЙ РАУНД' : 'ПОЧАТИ'}</button>` :
      `<div class="small" style="opacity:.7">Режим: ${r.mode === 'tournament' ? 'ТУРНІР' : 'ПЕРЕМОЖЕЦЬ ЛИШАЄТЬСЯ'}</div>`}
    <div class="status">${phaseText[r.phase]}</div>
    <button class="btn small" id="leave">ВИЙТИ</button>
  </div>`);
  on('[data-c]', (el) => { prefs.char = el.dataset.c!; savePrefs(); l.send({ t: 'pick', char: prefs.char }); });
  on('[data-mode]', (el) => l.send({ t: 'mode', mode: el.dataset.mode as 'tournament' | 'koth' }));
  on('#start', () => l.send({ t: 'start' }));
  on('#leave', leaveToMenu);
  on('#copy', async (el) => {
    try { await navigator.clipboard.writeText(tg() ? links.tg : links.web); el.textContent = 'СКОПІЙОВАНО ✓'; } catch { prompt('Посилання', links.web); }
  });
  on('#share', () => {
    const text = `Битва в Arena Rumble! Кімната ${l.code}`;
    const w = tg();
    if (w?.openTelegramLink) w.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(links.tg)}&text=${encodeURIComponent(text)}`);
    else if (navigator.share) void navigator.share({ title: 'Arena Rumble', text, url: links.web }).catch(() => {});
    else void navigator.clipboard?.writeText(links.web);
  });
}

// pause button (local modes) / leave (online)
document.getElementById('pauseBtn')!.addEventListener('click', () => {
  if (!stage?.state || stage.demo) return;
  const online = !!link && inMatchView;
  stage.paused = !online;
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.innerHTML = `<div class="title" style="font-size:18px">${online ? 'МЕНЮ' : 'ПАУЗА'}</div><div class="menu">
    <button class="btn gold" id="res">ПРОДОВЖИТИ</button><button class="btn" id="quit">${online ? 'ВИЙТИ З КІМНАТИ' : 'В МЕНЮ'}</button></div>`;
  screenEl.innerHTML = '';
  screenEl.appendChild(panel);
  panel.querySelector('#res')!.addEventListener('click', () => { stage.paused = false; screenEl.innerHTML = ''; });
  panel.querySelector('#quit')!.addEventListener('click', () => { stage.paused = false; inMatchView = false; currentMatchId = 0; stage.stop(); hud.show(false); leaveToMenu(); });
});

// ───────── fullscreen (mobile web) ─────────
// Browsers only allow fullscreen from a user gesture, and drop it on app switch / rotation / some taps.
// So: request on every gesture while a match is running (cheap no-op when already fullscreen),
// lock landscape where supported, and on iOS (no element fullscreen) suggest "Add to Home Screen".
const isIOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
function goFullscreen(force = false): void {
  if (tg() || standalone) return;
  if (!Controls.isTouch && !force) return;
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  const d = document as Document & { webkitFullscreenElement?: Element };
  if (!document.fullscreenElement && !d.webkitFullscreenElement) {
    try {
      const p = el.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions);
      if (p) p.catch(() => {}); else el.webkitRequestFullscreen?.();
    } catch { /* not allowed */ }
  }
  void (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => {});
  window.scrollTo(0, 1);
}
if (!tg() && Controls.isTouch) {
  addEventListener('pointerup', () => { if (stage && !stage.demo) goFullscreen(); });
  addEventListener('resize', () => window.scrollTo(0, 1));
  if (isIOS && !standalone) {
    const shown = store.get('iosHint', 0);
    if (shown < 2) setTimeout(() => { hud.quip('Порада: «Поділитися» → «На початковий екран» — і гра відкриватиметься на весь екран без адресного рядка.', true); store.set('iosHint', shown + 1); }, 4000);
  }
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
