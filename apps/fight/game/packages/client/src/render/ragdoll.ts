import { blend, P, type Pose } from './pose';

/**
 * Render-only "soft ragdoll": hand-tuned damped responses instead of a physics solver, so every client
 * draws the same body from the same (deterministic) engine state.
 *  - airTumble: thrown/launched body arches, limbs trail and flail, rotates toward horizontal as it falls
 *  - impact:    back hits the floor → small bounce, legs and arms whip up then settle, torso folds, head snaps
 *  - crumple:   standing victim (finishers) buckles at the knees, tips over backwards and hits the floor
 */
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeIn = (t: number) => t * t;

/** t = frames airborne, vy = vertical velocity (FP/frame, + up). */
export function airTumble(t: number, vy: number, rise = 1600): Pose {
  const fall = clamp01((rise - vy) / (rise * 2)); // 0 rising fast → 1 falling fast
  const fl = Math.sin(t / 3.2), fl2 = Math.cos(t / 4.1);
  return P({
    hip: 78,
    lean: -24 * (1 - fall), // arched back while rising, straightens as it falls flat
    head: -22 + fl2 * 6,
    fa: [125 + fl * 30, 35 + fl2 * 25],
    ba: [150 + fl2 * 25, 25 + fl * 20],
    fl: [45 + fl * 18, -55 - fall * 25],
    bl: [12 + fl2 * 14, -35 - fall * 30],
    body: 15 + 70 * easeIn(fall),
  });
}

/** g = frames since the back touched the floor. lift (px) is the bounce. */
export function impact(g: number): Pose & { lift: number } {
  const k = Math.exp(-g / 7);
  const osc = Math.cos(g * 0.85) * k;
  const lift = Math.max(0, Math.sin(g * 0.5)) * 13 * Math.exp(-g / 5);
  return {
    ...P({
      hip: 80, body: 90 - osc * 6,
      lean: 22 * osc, // torso folds on impact (sit-up whip) and settles
      head: 6 - 26 * osc,
      fa: [25 + 70 * Math.max(0, osc), 25 + 50 * k],
      ba: [-15 + 60 * Math.max(0, osc), 30 + 30 * k],
      fl: [6 + 55 * Math.abs(osc), -8 - 45 * k],
      bl: [-4 + 40 * Math.abs(osc), -14 - 40 * k],
    }),
    lift,
  };
}

/** Standing → knees buckle (0–10) → tip over backwards (10–22) → impact (22+). */
export const CRUMPLE_HIT = 22;
export function crumple(t: number): Pose & { lift?: number } {
  if (t < 10) {
    const k = t / 10;
    return P({ hip: 78 - 26 * k, lean: 18 * k, head: 20 * k, fa: [40 - 20 * k, 60], ba: [30, 50], fl: [18 + 50 * k, -18 - 80 * k], bl: [-14 + 30 * k, -10 - 70 * k] });
  }
  if (t < CRUMPLE_HIT) {
    const k = easeIn((t - 10) / (CRUMPLE_HIT - 10));
    return blend(P({ hip: 52, lean: 18, head: 20, fa: [20, 60], ba: [30, 50], fl: [68, -98], bl: [16, -80] }), P({ hip: 70, lean: -20, head: -20, fa: [140, 30], ba: [150, 20], fl: [50, -40], bl: [20, -30], body: 85 }), k);
  }
  return impact(t - CRUMPLE_HIT);
}

/** Over-the-shoulder throw carry: k 0→1 while the engine has already placed the victim behind the thrower. */
export function thrownCarry(k: number): Pose {
  return P({ hip: 78, lean: -30, head: -20, body: 10 + 150 * k, fa: [150, 30], ba: [160, 20], fl: [60, -60], bl: [30, -40] });
}

/** Writhing in place (burning). */
export function writhe(t: number): Pose {
  const a = Math.sin(t / 2.5), b = Math.cos(t / 3.1);
  return P({ hip: 74 + a * 3, lean: 10 + b * 14, head: 14 + a * 14, fa: [120 + a * 50, 40 + b * 40], ba: [140 + b * 40, 30 + a * 30], fl: [24 + b * 10, -24], bl: [-16, -14 + a * 8] });
}

/** Electrocution: rigid spread-eagle with jitter. */
export function convulse(t: number): Pose {
  const j = (t * 7919) % 13 / 13 - 0.5;
  return P({ hip: 80, lean: -8 + j * 10, head: -18 + j * 20, fa: [100 + j * 30, 10], ba: [110 - j * 30, 10], fl: [28 + j * 10, -4], bl: [-26 - j * 10, -4] });
}

/** Flying away (Long Distance Call): flailing limbs. */
export function flail(t: number): Pose {
  const a = Math.sin(t / 2), b = Math.cos(t / 2.6);
  return P({ hip: 78, lean: -20, head: -20, fa: [140 + a * 35, 30 + b * 30], ba: [160 + b * 20, 20 + a * 30], fl: [50 + a * 30, -50 - b * 30], bl: [10 + b * 30, -40 - a * 30] });
}
