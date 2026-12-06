import { traits } from '../chars';
import { skillPose } from './skills';
import { getFighter, type FighterState } from '@ak/shared';

/**
 * Procedural articulated pose. Angles in degrees, 0 = pointing down,
 * positive = rotating toward the facing direction (forward).
 */
export interface Pose {
  hip: number; // hip height above feet (px)
  lean: number; // torso tilt, + forward
  head: number;
  fa: [number, number]; // front arm: shoulder, elbow (relative)
  ba: [number, number]; // back arm
  fl: [number, number]; // front leg: hip, knee (relative)
  bl: [number, number]; // back leg
  body: number; // whole-figure rotation (knockdown)
  glow?: number; // 0..1 special charge
  spin?: number; // airborne somersault around the pelvis (deg, + = forward)
  lift?: number; // render-only vertical offset (px), e.g. impact bounce
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

const BASE: Pose = { hip: 78, lean: 4, head: 0, fa: [55, 95], ba: [35, 105], fl: [18, -18], bl: [-14, -10], body: 0 };

export function blend(a: Pose, b: Pose, t: number): Pose {
  return {
    hip: lerp(a.hip, b.hip, t), lean: lerp(a.lean, b.lean, t), head: lerp(a.head, b.head, t),
    fa: [lerp(a.fa[0], b.fa[0], t), lerp(a.fa[1], b.fa[1], t)],
    ba: [lerp(a.ba[0], b.ba[0], t), lerp(a.ba[1], b.ba[1], t)],
    fl: [lerp(a.fl[0], b.fl[0], t), lerp(a.fl[1], b.fl[1], t)],
    bl: [lerp(a.bl[0], b.bl[0], t), lerp(a.bl[1], b.bl[1], t)],
    body: lerp(a.body, b.body, t), glow: lerp(a.glow ?? 0, b.glow ?? 0, t), spin: lerp(a.spin ?? 0, b.spin ?? 0, t),
  };
}
export const P = (o: Partial<Pose>): Pose => ({ ...BASE, ...o });

const POSES = {
  crouch: P({ hip: 46, lean: 14, fl: [75, -105], bl: [20, -95], fa: [70, 85], ba: [50, 95] }),
  jump: P({ hip: 70, lean: 8, fl: [70, -110], bl: [30, -100], fa: [80, 70], ba: [-20, 60] }),
  blockHigh: P({ lean: -4, fa: [150, 40], ba: [140, 50], head: -6 }),
  blockLow: P({ hip: 46, lean: 10, fl: [75, -105], bl: [20, -95], fa: [120, 50], ba: [110, 55] }),
  lp: P({ lean: 10, fa: [92, 2], ba: [40, 110], fl: [24, -14] }),
  hp: P({ lean: 16, fa: [100, 0], ba: [-10, 90], fl: [30, -10], bl: [-24, 0] }),
  lk: P({ lean: -6, fl: [80, -10], bl: [-8, -4], fa: [60, 90], ba: [10, 100] }),
  hk: P({ hip: 82, lean: -18, fl: [125, -4], bl: [-14, 0], fa: [70, 80], ba: [-30, 80] }),
  uppercut: P({ hip: 84, lean: 6, fa: [170, 5], ba: [10, 90], fl: [10, -6], bl: [-30, -2] }),
  sweep: P({ hip: 36, lean: 30, fl: [95, -5], bl: [40, -120], fa: [10, 40], ba: [-30, 60] }),
  jumpKick: P({ hip: 70, lean: -14, fl: [75, -2], bl: [20, -110], fa: [100, 60], ba: [-40, 60] }),
  throw: P({ lean: 14, fa: [95, 20], ba: [85, 30] }),
  cast: P({ lean: 12, fa: [92, 0], ba: [88, 6], fl: [30, -14], bl: [-26, -4] }),
  windup: P({ lean: -10, fa: [-30, 120], ba: [-40, 110], fl: [12, -16], bl: [-20, -8] }),
  dash: P({ hip: 70, lean: 38, fa: [95, 0], ba: [-40, 30], fl: [55, -60], bl: [-50, -20] }),
  slide: P({ hip: 22, lean: -40, fl: [95, 0], bl: [80, -60], fa: [-50, 20], ba: [-70, 20] }),
  hit: P({ lean: -22, head: -18, fa: [20, 60], ba: [-20, 50], fl: [10, -20], bl: [-28, -10] }),
  rising: P({ hip: 80, lean: 4, fa: [178, 4], ba: [20, 80], fl: [60, -90], bl: [-10, -20], glow: 0.8 }),
  stomp: P({ hip: 70, lean: 18, fa: [60, 30], ba: [70, 30], fl: [40, -70], bl: [-20, -10], glow: 0.6 }),
  plop: P({ hip: 60, lean: -20, fl: [80, -40], bl: [70, -50], fa: [150, 30], ba: [140, 40] }),
  ram: P({ hip: 72, lean: 30, fa: [40, 60], ba: [20, 70], fl: [45, -40], bl: [-40, -10] }),
  squat: P({ hip: 56, lean: 12, fl: [55, -90], bl: [25, -75], fa: [20, 80], ba: [-10, 70] }),
  launch: P({ hip: 82, lean: 2, fl: [10, -4], bl: [-12, -8], fa: [150, 30], ba: [130, 40] }),
  frozen: P({ lean: -10, head: -10, fa: [40, 70], ba: [20, 70] }),
  // lying on the back: straight body, rotated +90° (head away from the opponent)
  down: P({ hip: 80, lean: 0, head: 6, fa: [25, 25], ba: [-15, 30], fl: [6, -8], bl: [-4, -14], body: 90 }),
  dizzy: P({ lean: 6, head: 14, fa: [12, 20], ba: [6, 20], fl: [10, -8], bl: [-10, -8] }),
  victory: P({ lean: -4, head: -8, fa: [175, 10], ba: [40, 110] }),
  finisher: P({ lean: -14, head: -12, fa: [160, 20], ba: [150, 20], fl: [24, -6], bl: [-24, -6], glow: 1 }),
};

/** Phase progress for an attack: wind-up → strike → recover. */
function strike(f: FighterState, target: Pose): Pose {
  const def = getFighter(f.charId);
  const m = def.moves[f.moveId!];
  const s = m.startupFrames, a = m.activeFrames, total = s + a + m.recoveryFrames;
  const t = f.stateFrame;
  if (t < s) return blend(BASE, target, clamp01((t + 1) / s));
  if (t < s + a) return target;
  return blend(target, BASE, clamp01((t - s - a) / Math.max(1, total - s - a)));
}

/** Anatomical joint limits: knees only bend backward, elbows only forward, no over-rotation. */
export function sanitize(p: Pose): Pose {
  const c = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  return {
    ...p,
    fa: [c(p.fa[0], -60, 180), c(p.fa[1], 0, 150)],
    ba: [c(p.ba[0], -70, 180), c(p.ba[1], 0, 150)],
    fl: [c(p.fl[0], -50, 130), c(p.fl[1], -150, 0)],
    bl: [c(p.bl[0], -60, 130), c(p.bl[1], -150, 0)],
    head: c(p.head, -30, 30),
  };
}

export function poseFor(f: FighterState): Pose {
  return sanitize(rawPose(f));
}

function rawPose(f: FighterState): Pose {
  const t = f.stateFrame;
  switch (f.state) {
    case 'IDLE': {
      const b = Math.sin(t / 9);
      return P({ hip: 78 + b * 2, fa: [55 + b * 4, 95], ba: [35 + b * 3, 105] });
    }
    case 'WALK_FWD':
    case 'WALK_BACK': {
      const ph = Math.sin(t / 5) * (f.state === 'WALK_FWD' ? 1 : -1);
      const bob = Math.abs(Math.cos(t / 5));
      return P({
        fl: [18 + ph * 24, -14 - Math.max(0, ph) * 26], bl: [-14 - ph * 24, -10 - Math.max(0, -ph) * 26],
        fa: [55 - ph * 10, 95], ba: [35 + ph * 12, 105], hip: 76 + bob * 4, lean: 6 + bob * 2,
      });
    }
    case 'CROUCH': return POSES.crouch;
    case 'JUMP': {
      if (f.y === 0 && f.stateTimer > 0) return blend(BASE, POSES.squat, clamp01((t + 1) / 3)); // anticipation
      const def = getFighter(f.charId);
      const prog = clamp01((def.jumpVy - f.vy) / (2 * def.jumpVy)); // 0 take-off → 1 landing
      // rising: legs push then tuck; apex: full tuck; falling: legs open for the landing
      const tuck = prog < 0.5 ? clamp01(prog / 0.35) : clamp01((1 - prog) / 0.3);
      const p = blend(POSES.launch, POSES.jump, tuck);
      if (f.jumpDir !== 0) {
        p.spin = f.jumpDir * 360 * easeInOut(clamp01((prog - 0.12) / 0.7)); // somersault on diagonal jumps
        if (prog > 0.15 && prog < 0.85) { p.fl = [95, -135]; p.bl = [80, -130]; p.fa = [110, 90]; p.ba = [90, 100]; }
      }
      return p;
    }
    case 'BLOCK_HIGH': return POSES.blockHigh;
    case 'BLOCK_LOW': return POSES.blockLow;
    case 'BLOCKSTUN': return f.blockLow ? POSES.blockLow : { ...POSES.blockHigh, lean: -10 };
    case 'ATTACK':
    case 'SPECIAL': {
      const sk = skillPose(f);
      if (sk) return sk;
      const id = f.moveId!;
      if (id === 'jumpKick') return t < 4 ? blend(POSES.jump, POSES.jumpKick, t / 4) : POSES.jumpKick;
      if (id === 'special1') {
        const s = getFighter(f.charId).moves.special1.startupFrames;
        return t < s ? { ...blend(BASE, POSES.windup, clamp01(t / (s * 0.6))), glow: t / s } : blend(POSES.cast, BASE, clamp01((t - s) / 20));
      }
      const tr = traits(f.charId);
      if (id === 'special2') return strike(f, tr.s2 === 'ram' ? POSES.ram : tr.s2 === 'slide' ? POSES.slide : POSES.dash);
      if (id === 'special3' && tr.s3 === 'plop') return f.y > 0 ? POSES.plop : strike(f, POSES.crouch);
      if (id === 'special3') return tr.s3 === 'spike' ? strike(f, POSES.stomp) : (f.y > 0 ? POSES.rising : strike(f, POSES.crouch));
      return strike(f, POSES[id as keyof typeof POSES] as Pose ?? BASE);
    }
    case 'HITSTUN': return f.frozen ? POSES.frozen : blend(POSES.hit, BASE, clamp01(t / 18));
    case 'KNOCKDOWN': {
      if (f.y > 0) return blend(POSES.hit, POSES.down, clamp01(t / 14)); // tumbling backwards in the air
      return POSES.down;
    }
    case 'KO': return POSES.down;
    case 'WAKEUP': return blend(POSES.down, POSES.crouch, clamp01(t / 14));
    case 'DIZZY': return { ...POSES.dizzy, lean: 6 + Math.sin(t / 8) * 10, head: 14 + Math.sin(t / 5) * 10 };
    case 'VICTORY': return blend(BASE, POSES.victory, clamp01(t / 15));
    case 'FATALITY': return blend(BASE, POSES.finisher, clamp01(t / 25));
    default: return BASE;
  }
}
