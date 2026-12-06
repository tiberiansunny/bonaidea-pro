import { blend, P, type Pose } from './pose';

/**
 * Render-only character life: an idle "fidget" when nothing happens for a while, and a warm-up during the round intro.
 * Pure function of (char, frames) so every client shows the same thing without touching the deterministic engine.
 */
export type PropKind =
  | 'fireball' | 'crystal' | 'wrench' | 'iron' | 'book' | 'weld' | 'whistle' | 'arc' | 'box' | 'clip' | 'mop' | 'drone' | 'ladle' | 'thermos' | 'none'
  | 'bigwrench' | 'bigstamp' | 'dronecarry' | 'palletjack' | 'mopride' | 'potlid';

export interface IdleAct { pose: Pose; w: number; prop: PropKind; u: number; t: number }

export const IDLE_DELAY = 150; // frames standing still before the first fidget
const PERIOD = 270;
const DUR = 160;

const S = Math.sin, C = Math.cos;
const tri = (u: number, a: number, b: number) => (u < a || u > b ? 0 : Math.sin(((u - a) / (b - a)) * Math.PI));
const env = (t: number, d: number) => Math.min(1, t / 14, (d - t) / 14);

const ACT: Record<string, (u: number, t: number) => [Pose, PropKind]> = {
  pyro: (u, t) => { const b = Math.abs(S(t / 9)); return [P({ fa: [70 + b * 12, 70 - b * 30], head: -8 - b * 8, ba: [30, 100] }), 'fireball']; },
  frost: (u, t) => [P({ fa: [72, 75], ba: [40, 105], head: 12, lean: 8 + S(t / 12) * 2 }), 'crystal'],
  granny: (u, t) => { const k = Math.max(0, S(t / 6)); return [P({ fa: [80 - k * 30, 70 + k * 20], ba: [65, 85], head: 6, lean: 6 }), 'none']; },
  master: (u) => { const up = tri(u, 0.12, 0.3), air = u > 0.25 && u < 0.72; return [P({ fa: [70 + up * 60, 80 - up * 50], ba: [30, 100], head: air ? -22 : 0, lean: air ? -4 : 4 }), 'wrench']; },
  solder: (u, t) => [P({ fa: [45, 135], ba: [35, 100], head: 6 + S(t / 10) * 3, lean: 8 }), 'iron'],
  librarian: (u, t) => [P({ fa: [38, 112], ba: [44, 108], head: 16 + S(t / 30) * 2, lean: 10 }), 'book'],
  welder: (u, t) => [P({ fa: [68, 45], ba: [64, 52], head: 18, lean: 18, hip: 70, fl: [40, -50], bl: [-6, -30] }), 'weld'],
  sergeant: (u) => { const point = u > 0.55 ? 1 : 0; return [P({ fa: [35, 140], ba: point ? [95, 0] : [30, 100], head: -6, lean: -2 }), 'whistle']; },
  sparky: (u, t) => [P({ fa: [78 + S(t / 5) * 4, 42], ba: [80, 60], head: 4, lean: 6 }), 'arc'],
  stacker: (u, t) => { const k = tri(u, 0.05, 0.95); return [P({ fa: [60 + k * 112, 95 - k * 85], ba: [40 + k * 125, 100 - k * 85], lean: -k * 10, hip: 78 - Math.abs(S(t / 10)) * 5 * k }), 'box']; },
  inspector: (u, t) => [P({ ba: [58, 96], fa: [56, 112 + S(t / 3) * 6], head: 14, lean: 6 }), 'clip'],
  cleaner: (u, t) => { const k = S(t / 9); return [P({ fa: [62 + k * 16, 34], ba: [52 + k * 16, 44], lean: 16 + k * 6, hip: 74, fl: [26, -24], bl: [-18, -14] }), 'mop']; },
  drone: (u, t) => [P({ fa: [40, 112], ba: [46, 106], head: -16 + S(t / 20) * 6, lean: -2 }), 'drone'],
  cook: (u) => { const taste = tri(u, 0.2, 0.75); return [P({ fa: [55 - taste * 18, 80 + taste * 60], ba: [40, 105], head: taste * -4, lean: 4 }), 'ladle']; },
  guard: (u) => { const sip = tri(u, 0.25, 0.7); return [P({ ba: [50, 105], fa: [50 - sip * 12, 95 + sip * 45], head: -sip * 10, lean: -sip * 4 }), 'thermos']; },
};

/** Warm-ups during the round intro (one of four, picked per character). */
const WARM: ((t: number) => Pose)[] = [
  (t) => { const j = Math.max(0, S(t / 4)), k = Math.max(0, -S(t / 4)); return P({ fa: [55 + j * 40, 95 - j * 90], ba: [35 + k * 50, 105 - k * 90], lean: 8 + (j + k) * 4, hip: 76 + Math.abs(S(t / 4)) * 3 }); }, // shadow boxing
  (t) => P({ head: S(t / 10) * 24, lean: 2, fa: [30, 120], ba: [25, 125] }), // neck stretch
  (t) => { const a = ((t * 9) % 360); const sh = a < 220 ? a - 40 : 400 - a; return P({ fa: [sh, 10], ba: [sh * 0.8, 15], lean: 2 }); }, // arm circles
  (t) => { const b = Math.abs(S(t / 6)); return P({ hip: 70 + b * 10, fl: [20 + (1 - b) * 20, -18 - (1 - b) * 40], bl: [-14, -10 - (1 - b) * 36], fa: [60, 90], ba: [40, 100] }); }, // bouncing on toes
];
const WARM_OF: Record<string, number> = { pyro: 0, frost: 1, granny: 1, master: 2, solder: 3, librarian: 1, welder: 2, sergeant: 3, sparky: 3, stacker: 2, inspector: 1, cleaner: 3, drone: 0, cook: 2, guard: 1 };

export function idleAct(charId: string, idleFrames: number, introFrame: number): IdleAct | null {
  if (introFrame >= 0) {
    const w = Math.min(1, introFrame / 10);
    return { pose: WARM[WARM_OF[charId] ?? 0]!(introFrame), w, prop: 'none', u: 0, t: introFrame };
  }
  if (idleFrames < IDLE_DELAY) return null;
  const t = (idleFrames - IDLE_DELAY) % PERIOD;
  if (t >= DUR) return null;
  const fn = ACT[charId];
  if (!fn) return null;
  const [pose, prop] = fn(t / DUR, t);
  return { pose, w: env(t, DUR), prop, u: t / DUR, t };
}

export function applyIdle(base: Pose, a: IdleAct): Pose {
  return blend(base, a.pose, a.w);
}

export { C as _cos };
