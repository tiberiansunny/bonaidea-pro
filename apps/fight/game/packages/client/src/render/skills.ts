import Phaser from 'phaser';
import { FP, getFighter, type FighterState } from '@ak/shared';
import { blend, P, type Pose } from './pose';
import type { PropKind } from './idle';

/**
 * Character-specific special-move animations (render only): a body performance (pose), a prop in the hands,
 * and a world event (lightning, falling books, a giant stamp …) timed to the move's frame data.
 */
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

interface Phase { t: number; s: number; a: number; r: number; k: number /* 0..1 of startup */ }
function phase(f: FighterState): Phase | null {
  if (f.state !== 'SPECIAL' || !f.moveId) return null;
  const m = getFighter(f.charId).moves[f.moveId];
  return { t: f.stateFrame, s: m.startupFrames, a: m.activeFrames, r: m.recoveryFrames, k: clamp01(f.stateFrame / Math.max(1, m.startupFrames)) };
}

const RAISE = (): Pose => P({ lean: -12, head: -14, fa: [170, 10], ba: [165, 15], fl: [16, -14], bl: [-20, -6] });
const SMASH = (): Pose => P({ hip: 60, lean: 38, head: 10, fa: [100, 0], ba: [95, 6], fl: [55, -70], bl: [-34, -10] });
const SUMMON = (): Pose => P({ lean: -8, head: -20, fa: [175, 5], ba: [40, 100], fl: [20, -12], bl: [-18, -6] });
const KNEEL = (): Pose => P({ hip: 42, lean: 26, head: 14, fa: [70, 10], ba: [40, 90], fl: [80, -110], bl: [10, -120] });
const SLAM2 = (): Pose => P({ hip: 66, lean: 30, head: 16, fa: [80, 10], ba: [76, 14], fl: [36, -40], bl: [-26, -10] });
const POINT = (): Pose => P({ lean: 4, fa: [92, 0], ba: [30, 100] });
const PUSHUP = (): Pose => P({ hip: 22, lean: 82, head: -10, fa: [120, 20], ba: [118, 22], fl: [10, -6], bl: [6, -4] });
const MARCH = (t: number) => { const a = Math.sin(t / 2.2); return P({ hip: 80, lean: 8, fa: [60 - a * 40, 60], ba: [40 + a * 40, 60], fl: [30 + Math.max(0, a) * 70, -20 - Math.max(0, a) * 90], bl: [-10 + Math.max(0, -a) * 70, -20 - Math.max(0, -a) * 90] }); };
const PUSH = (): Pose => P({ hip: 72, lean: 30, fa: [88, 20], ba: [84, 24], fl: [45, -40], bl: [-40, -10] });
const RIDE = (): Pose => P({ hip: 46, lean: 24, head: -6, fa: [70, 30], ba: [60, 40], fl: [70, -100], bl: [40, -110] });
const SHIELD = (): Pose => P({ hip: 74, lean: 26, fa: [95, 40], ba: [70, 40], fl: [45, -40], bl: [-40, -10] });
const HANG = (): Pose => P({ hip: 84, lean: 0, head: -18, fa: [178, 4], ba: [175, 6], fl: [10, -20], bl: [-6, -30] });

/** Pose override for a special, or null to keep the generic archetype pose. */
export function skillPose(f: FighterState): Pose | null {
  const p = phase(f);
  if (!p) return null;
  const { t, s, a, k } = p;
  const id = f.moveId, c = f.charId;
  const after = t >= s ? clamp01((t - s - a) / Math.max(1, p.r)) : 0;
  if (id === 'special3') {
    if (c === 'master') return t < s ? blend(P({}), RAISE(), easeOut(k)) : blend(SMASH(), P({}), after);
    if (c === 'librarian') return t < s ? blend(P({}), SUMMON(), easeOut(k)) : blend(SUMMON(), P({}), after);
    if (c === 'solder') return t < s ? blend(P({}), KNEEL(), easeOut(k)) : blend(KNEEL(), P({}), after);
    if (c === 'inspector') return t < s ? blend(P({}), RAISE(), easeOut(k)) : blend(SLAM2(), P({}), after);
    if (c === 'guard') return t < s ? blend(P({}), POINT(), easeOut(k)) : blend(POINT(), P({}), after);
    if (c === 'drone') return f.y > 0 ? HANG() : null;
    if (c === 'sergeant' && f.y <= 0 && t > s) return blend(PUSHUP(), P({}), clamp01((t - s - a) / 10));
  }
  if (id === 'special2') {
    if (c === 'sergeant') return MARCH(t);
    if (c === 'stacker') return PUSH();
    if (c === 'cleaner') return RIDE();
    if (c === 'cook') return SHIELD();
  }
  if (id === 'special1' && t < s) {
    // wind-up holding the object to throw
    if (['master', 'librarian', 'stacker', 'cook', 'sergeant', 'inspector', 'cleaner'].includes(c)) return blend(P({}), P({ lean: -10, fa: [-20 + k * 30, 120], ba: [40, 100], head: -6 }), easeOut(k));
  }
  return null;
}

/** Object held in the hands during a special. */
export function skillHand(f: FighterState): { prop: PropKind; u: number; t: number } | null {
  const p = phase(f);
  if (!p) return null;
  const { t, s } = p;
  const id = f.moveId, c = f.charId;
  if (id === 'special1' && t < s) {
    const map: Record<string, PropKind> = { master: 'wrench', librarian: 'book', stacker: 'box', cook: 'ladle', inspector: 'clip', cleaner: 'mop' };
    if (map[c]) return { prop: map[c]!, u: 0.1, t };
  }
  if (id === 'special3' && c === 'master') return { prop: 'bigwrench', u: t < s ? 0 : 1, t };
  if (id === 'special3' && c === 'inspector') return { prop: 'bigstamp', u: t < s ? 0 : 1, t };
  if (id === 'special3' && c === 'drone' && f.y > 0) return { prop: 'dronecarry', u: 0, t };
  if (id === 'special2' && c === 'stacker') return { prop: 'palletjack', u: 0, t };
  if (id === 'special2' && c === 'cleaner') return { prop: 'mopride', u: 0, t };
  if (id === 'special2' && c === 'cook') return { prop: 'potlid', u: 0, t };
  return null;
}

export interface WorldCtx {
  g: Phaser.GameObjects.Graphics;
  toScreen: (x: number, y: number) => { x: number; y: number };
  tick: number;
  spark: (x: number, y: number) => void;
  dust: (x: number, y: number) => void;
  fire: (x: number, y: number) => void;
  ice: (x: number, y: number) => void;
  /** once per special activation: shake / flash / comic text */
  once: (key: string, fn: () => void) => void;
  shake: (n: number) => void;
  flash: (a: number) => void;
  text: (x: number, y: number, s: string, color?: string) => void;
}

const bolt = (g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, w = 5, col = 0xfff27a) => {
  let x = x0, y = y0;
  const n = 8;
  for (let i = 1; i <= n; i++) {
    const nx = x0 + (x1 - x0) * (i / n) + (i < n ? (Math.random() - 0.5) * 30 : 0), ny = y0 + (y1 - y0) * (i / n);
    g.lineStyle(w * 3, 0x9fd8ff, 0.18).lineBetween(x, y, nx, ny);
    g.lineStyle(w, col, 0.95).lineBetween(x, y, nx, ny);
    x = nx; y = ny;
  }
};

/**
 * World events for specials. Returns true if it drew the special3 effect (so the generic one is skipped).
 */
export function skillWorld(f: FighterState, w: WorldCtx): boolean {
  const p = phase(f);
  if (!p) return false;
  const { t, s, a } = p;
  const g = w.g, c = f.charId, id = f.moveId;
  const key = `${f.slot}:${id}:${c}`;
  const tx = (f.x + f.facing * 160 * FP) / FP;
  const T = w.toScreen(tx, 0), Me = w.toScreen(f.x / FP, 0);
  const active = t >= s && t < s + a + 6;
  if (id === 'special3') {
    switch (c) {
      case 'master': {
        // Thor: lightning charges the raised wrench, then the smash splits the floor
        if (t < s && t > s * 0.4 && w.tick % 3 !== 0) bolt(g, Me.x + f.facing * 10 + (Math.random() - 0.5) * 60, -10, Me.x - f.facing * 6, Me.y - 205, 4);
        if (t === s - 4) w.once(key + 'charge', () => w.flash(0.25));
        if (active) {
          w.once(key + 'smash', () => { w.shake(16); w.flash(0.5); w.text(T.x, T.y - 150, 'БАБАХ!', '#ffe04a'); for (let i = 0; i < 6; i++) w.dust(T.x + (i - 3) * 22, T.y); });
          const k = clamp01((t - s) / (a + 6));
          for (let i = 0; i < 3; i++) bolt(g, T.x + (i - 1) * 40 + (Math.random() - 0.5) * 20, -10, T.x + (i - 1) * 24, T.y - 4, 5);
          g.lineStyle(4, 0xfff6c8, 1 - k).strokeEllipse(T.x, T.y, 60 + k * 260, 14 + k * 30);
          g.lineStyle(3, 0x2a1a10, 0.9);
          for (let i = -3; i <= 3; i++) g.lineBetween(T.x, T.y, T.x + i * 28 * (0.4 + k), T.y + (Math.abs(i) % 2 ? 6 : -2));
        }
        return true;
      }
      case 'librarian': {
        // a tower of books drops on the target
        const drop = clamp01((t - (s - 10)) / 12);
        if (t >= s - 10 && t < s + a + 30) {
          const yb = -40 + (T.y + 40) * drop * drop;
          const cols = [0xa83232, 0x2f6a8a, 0xd8b04a, 0x3a7a3a, 0x7a3a8a, 0xb06a30];
          for (let i = 0; i < 6; i++) {
            const bx = T.x + Math.sin(i * 2.1) * 6, by = yb - i * 13;
            const tilt = t > s ? Math.sin(i + t / 6) * 0.15 * clamp01((t - s) / 10) : 0;
            g.fillStyle(0x140c0a, 1).fillRect(bx - 32, by - 13, 64, 13);
            g.fillStyle(cols[i]!, 1).fillRect(bx - 30 + tilt * 40, by - 12, 60, 11);
            g.fillStyle(0xf4ead4, 1).fillRect(bx + 22 + tilt * 40, by - 10, 6, 7);
          }
          if (t === s) w.once(key + 'books', () => { w.shake(10); w.text(T.x, T.y - 120, 'ТИША!', '#f4e2b0'); w.dust(T.x - 30, T.y); w.dust(T.x + 30, T.y); });
          if (t > s && w.tick % 4 === 0) w.dust(T.x + (Math.random() - 0.5) * 80, T.y - Math.random() * 60);
        }
        return true;
      }
      case 'solder': {
        // glowing PCB traces run along the floor, then pins and sparks erupt under the target
        const k = clamp01(t / s);
        g.lineStyle(3, 0x4fd48a, 0.85);
        for (let lane = -1; lane <= 1; lane++) {
          const y = T.y - 3 + lane * 5;
          const x1 = Me.x + (T.x - Me.x) * k;
          g.lineBetween(Me.x + f.facing * 20, y, x1, y);
          g.fillStyle(0xd8f0a0, 1).fillCircle(x1, y, 3);
        }
        if (active) {
          w.once(key + 'pcb', () => { w.shake(8); w.text(T.x, T.y - 110, 'КЗ!', '#7af0a0'); });
          for (let i = -2; i <= 2; i++) { g.fillStyle(0x2a2a2a, 1).fillRect(T.x + i * 16 - 3, T.y - 46 - Math.abs(i) * -6, 6, 46); g.fillStyle(0xd8d8d8, 1).fillRect(T.x + i * 16 - 2, T.y - 54, 4, 10); }
          for (let i = 0; i < 3; i++) w.spark(T.x + (Math.random() - 0.5) * 60, T.y - Math.random() * 60);
        }
        return true;
      }
      case 'inspector': {
        // a giant БРАК stamp comes down from the sky
        const drop = clamp01((t - (s - 8)) / 8);
        if (t >= s - 8 && t < s + a + 26) {
          const y = -160 + (T.y + 160) * drop * drop;
          g.fillStyle(0x140c0a, 1).fillRoundedRect(T.x - 23, y - 170, 46, 110, 14);
          g.fillStyle(0x5a3a24, 1).fillRoundedRect(T.x - 20, y - 168, 40, 106, 12);
          g.fillStyle(0x140c0a, 1).fillRect(T.x - 64, y - 62, 128, 62);
          g.fillStyle(0x8a5a3a, 1).fillRect(T.x - 61, y - 60, 122, 44);
          g.fillStyle(0xd02020, 1).fillRect(T.x - 61, y - 16, 122, 14);
          if (t >= s) g.fillStyle(0xd02020, 0.8).fillRect(T.x - 80, T.y - 4, 160, 5);
          if (t === s) w.once(key + 'stamp', () => { w.shake(14); w.flash(0.3); w.text(T.x, T.y - 190, 'БРАК!', '#ff4040'); w.dust(T.x - 60, T.y); w.dust(T.x + 60, T.y); });
        }
        return true;
      }
      case 'guard': {
        // a turnstile pops out of the floor and swings its arm up
        if (t >= s - 4 && t < s + a + 20) {
          const up = clamp01((t - (s - 4)) / 6);
          const h = 120 * up;
          g.fillStyle(0x140c0a, 1).fillRect(T.x - 12, T.y - h - 2, 24, h + 2);
          g.fillStyle(0x8a929a, 1).fillRect(T.x - 10, T.y - h, 20, h);
          const ang = -Math.PI / 2 * clamp01((t - s) / 5) * f.facing;
          const ax = T.x + Math.cos(ang) * 70 * f.facing, ay = T.y - h + 30 + Math.sin(ang) * 70;
          g.lineStyle(10, 0x140c0a, 1).lineBetween(T.x, T.y - h + 30, ax, ay);
          g.lineStyle(7, 0xc8ced4, 1).lineBetween(T.x, T.y - h + 30, ax, ay);
          g.fillStyle(t % 10 < 5 ? 0xff3030 : 0x30d050, 1).fillCircle(T.x, T.y - h + 10, 5);
          if (t === s) w.once(key + 'gate', () => { w.shake(8); w.text(T.x, T.y - 170, 'СТІЙ!', '#ff5050'); w.dust(T.x, T.y); });
        }
        return true;
      }
      case 'sparky': {
        // 380 V: a lightning cage around him
        const B = w.toScreen(f.x / FP, f.y / FP);
        if (t < s + a + 8) for (let i = 0; i < 3; i++) bolt(g, B.x + (Math.random() - 0.5) * 70, B.y - 220, B.x + (Math.random() - 0.5) * 40, B.y, 4);
        if (t === s) w.once(key + 'zap', () => { w.flash(0.45); w.text(B.x, B.y - 240, '380 В!', '#fff27a'); });
        return true;
      }
      case 'welder': {
        const B = w.toScreen(f.x / FP, f.y / FP);
        for (let i = 0; i < 4; i++) w.spark(B.x + (Math.random() - 0.5) * 40, B.y - Math.random() * 180);
        g.fillStyle(0xbfe8ff, 0.25).fillCircle(B.x + f.facing * 20, B.y - 150, 30 + Math.random() * 10);
        return true;
      }
      case 'drone':
        return f.y > 0;
      case 'sergeant':
        if (f.y <= 0 && t > s) w.once(key + 'push', () => { w.text(Me.x, Me.y - 150, 'УПОР ЛЕЖАЧИ!', '#c8e070'); w.shake(8); w.dust(Me.x - 30, Me.y); w.dust(Me.x + 30, Me.y); });
        return false;
      case 'stacker':
        if (f.y <= 0 && t > s) w.once(key + 'press', () => { w.text(Me.x, Me.y - 150, 'СПИСАНО!', '#ffd080'); w.shake(12); for (let i = 0; i < 4; i++) w.dust(Me.x + (i - 2) * 30, Me.y); });
        return false;
      case 'cleaner':
      case 'cook':
        if (f.y <= 0 && t > s) w.once(key + 'splash', () => {
          w.text(Me.x, Me.y - 150, c === 'cook' ? 'БОРЩ!' : 'МОКРО!', c === 'cook' ? '#ff6a4b' : '#9fd8ff');
          w.shake(10);
          for (let i = 0; i < 10; i++) w.ice(Me.x + (Math.random() - 0.5) * 160, Me.y - Math.random() * 30);
        });
        if (f.y <= 0 && t > s && t < s + a + 30) {
          const k = clamp01((t - s - a) / 30);
          const col = c === 'cook' ? 0xa83232 : 0x7fc8ff;
          g.fillStyle(col, 0.55 * (1 - k)).fillEllipse(Me.x, Me.y - 2, 80 + k * 220, 12 + k * 6);
          for (let i = -2; i <= 2; i++) g.fillStyle(col, 0.8 * (1 - k)).fillCircle(Me.x + i * 30 * (1 + k * 2), Me.y - 20 - Math.sin((k + i) * 3) * 30 * (1 - k), 6);
        }
        return false;
    }
  }
  if (id === 'special2' && t >= s && t < s + a) {
    if (c === 'cleaner') { g.fillStyle(0x7fc8ff, 0.35).fillEllipse(Me.x - f.facing * 40, Me.y, 140, 10); if (w.tick % 2 === 0) w.ice(Me.x - f.facing * 50, Me.y - 4); }
    if (c === 'sergeant' && w.tick % 6 === 0) w.dust(Me.x, Me.y);
    if (c === 'stacker' && w.tick % 4 === 0) w.dust(Me.x - f.facing * 20, Me.y);
  }
  return false;
}
