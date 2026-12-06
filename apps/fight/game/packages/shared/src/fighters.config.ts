import { Btn } from './input.js';
import type { Box, FighterDef, FinisherDef, MoveData, MoveId } from './types.js';
import type { MotionToken, PressButton } from './input.js';

/**
 * Frame-data-driven roster. Everything below is plain JSON-compatible data,
 * so balance tweaks never touch engine code.
 * Units: frames, damage out of maxHealth, knockback/speeds in FP per frame, boxes in px.
 */

const STAND: Box = { x: -30, y: 0, w: 60, h: 180 };
const CROUCH: Box = { x: -30, y: 0, w: 60, h: 100 };
const AIR: Box = { x: -28, y: 20, w: 56, h: 150 };
const PUSH: Box = { x: -25, y: 0, w: 50, h: 170 };

const normals = (o: Partial<Record<MoveId, Partial<MoveData>>> = {}): Record<MoveId, MoveData> => {
  const base: Record<MoveId, MoveData> = {
    lp: {
      startupFrames: 4, activeFrames: 3, recoveryFrames: 8,
      damage: 40, chipDamage: 0, hitstun: 14, blockstun: 10, knockback: 400,
      hitLevel: 'HIGH', hitbox: { x: 30, y: 130, w: 60, h: 20 },
      cancelableInto: ['lp', 'hp', 'lk', 'hk', 'uppercut', 'special1', 'special2', 'special3'],
    },
    hp: {
      startupFrames: 6, activeFrames: 3, recoveryFrames: 14,
      damage: 60, chipDamage: 0, hitstun: 18, blockstun: 12, knockback: 600,
      hitLevel: 'HIGH', hitbox: { x: 30, y: 130, w: 70, h: 24 },
      cancelableInto: ['hk', 'uppercut', 'special1', 'special2', 'special3'],
    },
    lk: {
      startupFrames: 6, activeFrames: 4, recoveryFrames: 12,
      damage: 55, chipDamage: 0, hitstun: 16, blockstun: 12, knockback: 500,
      hitLevel: 'MID', hitbox: { x: 30, y: 60, w: 75, h: 24 },
      cancelableInto: ['hp', 'hk', 'sweep', 'special1', 'special2', 'special3'],
    },
    hk: {
      startupFrames: 9, activeFrames: 4, recoveryFrames: 18,
      damage: 75, chipDamage: 0, hitstun: 20, blockstun: 14, knockback: 800,
      hitLevel: 'HIGH', hitbox: { x: 35, y: 120, w: 85, h: 28 },
      cancelableInto: ['special1', 'special2', 'special3'],
    },
    uppercut: {
      startupFrames: 7, activeFrames: 4, recoveryFrames: 18,
      damage: 130, chipDamage: 10, hitstun: 0, blockstun: 14, knockback: 300,
      hitLevel: 'MID', hitbox: { x: 20, y: 60, w: 50, h: 130 },
      cancelableInto: [], knockdown: true, launch: { vx: 200, vy: 2000 }, hitstop: 10,
    },
    sweep: {
      startupFrames: 8, activeFrames: 4, recoveryFrames: 22,
      damage: 70, chipDamage: 0, hitstun: 0, blockstun: 14, knockback: 200,
      hitLevel: 'LOW', hitbox: { x: 30, y: 0, w: 90, h: 24 },
      cancelableInto: [], knockdown: true, launch: { vx: 100, vy: 600 },
    },
    jumpKick: {
      // stays active until landing (move ends on touchdown, not on frame count)
      startupFrames: 4, activeFrames: 60, recoveryFrames: 0,
      damage: 80, chipDamage: 0, hitstun: 20, blockstun: 12, knockback: 600,
      hitLevel: 'HIGH', hitbox: { x: 15, y: 10, w: 75, h: 60 },
      cancelableInto: [],
    },
    throw: {
      startupFrames: 4, activeFrames: 2, recoveryFrames: 20,
      damage: 120, chipDamage: 0, hitstun: 0, blockstun: 0, knockback: 0,
      hitLevel: 'MID', hitbox: null, cancelableInto: [],
      unblockable: true, throwRange: 75, knockdown: true,
    },
    special1: {
      startupFrames: 14, activeFrames: 1, recoveryFrames: 20,
      damage: 90, chipDamage: 15, hitstun: 22, blockstun: 16, knockback: 500,
      hitLevel: 'HIGH', hitbox: null, cancelableInto: [],
      projectile: { speed: 900, box: { x: 50, y: 120, w: 40, h: 30 }, lifetime: 120 },
    },
    special2: {
      startupFrames: 8, activeFrames: 14, recoveryFrames: 16,
      damage: 100, chipDamage: 12, hitstun: 0, blockstun: 16, knockback: 900,
      hitLevel: 'MID', hitbox: { x: 20, y: 60, w: 60, h: 90 },
      cancelableInto: [], knockdown: true, launch: { vx: 400, vy: 1000 }, dash: { speed: 1400 },
    },
    special3: {
      // Rising Flame: reversal uppercut, invulnerable start, launches
      startupFrames: 4, activeFrames: 10, recoveryFrames: 28,
      damage: 120, chipDamage: 18, hitstun: 0, blockstun: 18, knockback: 300,
      hitLevel: 'MID', hitbox: { x: 10, y: 40, w: 70, h: 170 },
      cancelableInto: [], knockdown: true, launch: { vx: 250, vy: 2100 }, invulnFrames: 7, rise: 1500, hitstop: 9,
    },
  };
  for (const k of Object.keys(o) as MoveId[]) base[k] = { ...base[k], ...o[k] } as MoveData;
  return base;
};

export const FIGHTERS: Record<string, FighterDef> = {
  pyro: {
    id: 'pyro',
    name: 'Кочегар',
    maxHealth: 1000,
    walkFwd: 360,
    walkBack: 280,
    jumpVy: 1800,
    jumpVx: 450,
    pushbox: PUSH,
    hurtbox: { stand: STAND, crouch: CROUCH, air: AIR },
    moves: normals(), // fireball + flame dash defaults
    specials: [
      { move: 'special1', motion: ['D', 'F'], button: Btn.HP }, // Fireball
      { move: 'special2', motion: ['B', 'F'], button: Btn.LK }, // Flame Dash
      { move: 'special3', motion: ['F', 'D', 'DF'], button: Btn.HP }, // Rising Flame
    ],
    finishers: [
      { motion: ['F', 'N', 'F', 'D'], button: Btn.HP, range: 140, name: 'Топка', kind: 'burn' },
      { motion: ['D', 'N', 'D', 'B'], button: Btn.LK, range: 220, name: 'Селфі на пам’ять', kind: 'selfie' },
      { motion: ['B', 'F', 'B'], button: Btn.HK, range: 120, name: 'Дзвінок здалеку', kind: 'kick' },
    ],
  },
  frost: {
    id: 'frost',
    name: 'Холодильщик',
    maxHealth: 1000,
    walkFwd: 330,
    walkBack: 300,
    jumpVy: 1750,
    jumpVx: 430,
    pushbox: PUSH,
    hurtbox: { stand: STAND, crouch: CROUCH, air: AIR },
    moves: normals({
      hp: { damage: 65, startupFrames: 7 },
      hk: { damage: 80, knockback: 900 },
      special1: {
        // Ice Orb: slow, low damage, freezes on hit
        damage: 30, chipDamage: 0, startupFrames: 16, recoveryFrames: 26, hitstun: 0, knockback: 0,
        projectile: { speed: 700, box: { x: 50, y: 115, w: 36, h: 36 }, lifetime: 150, freezeFrames: 70 },
      },
      special3: {
        // Ice Spike: spikes erupt from the floor at mid range (no projectile slot)
        startupFrames: 18, activeFrames: 6, recoveryFrames: 22, invulnFrames: 0, rise: 0,
        damage: 95, chipDamage: 12, blockstun: 16, knockback: 200, hitstop: 8,
        hitLevel: 'MID', hitbox: { x: 120, y: 0, w: 80, h: 120 },
        launch: { vx: 150, vy: 1500 },
      },
      special2: {
        // Ice Slide: low-hitting gap closer
        startupFrames: 6, activeFrames: 16, damage: 90,
        hitLevel: 'LOW', hitbox: { x: 10, y: 0, w: 80, h: 40 }, dash: { speed: 1300 },
        launch: { vx: 200, vy: 700 },
      },
    }),
    specials: [
      { move: 'special1', motion: ['D', 'F'], button: Btn.LP }, // Ice Orb
      { move: 'special2', motion: ['D', 'B'], button: Btn.LK }, // Ice Slide
      { move: 'special3', motion: ['D', 'N', 'D'], button: Btn.HK }, // Ice Spike
    ],
    finishers: [
      { motion: ['D', 'F', 'D'], button: Btn.LK, range: 140, name: 'Глибока заморозка', kind: 'shatter' },
      { motion: ['D', 'N', 'D', 'B'], button: Btn.LK, range: 220, name: 'Селфі на пам’ять', kind: 'selfie' },
      { motion: ['B', 'F', 'B'], button: Btn.HK, range: 120, name: 'Дзвінок здалеку', kind: 'kick' },
    ],
  },
  granny: {
    id: 'granny',
    name: 'Баба Галя',
    maxHealth: 1050,
    walkFwd: 290,
    walkBack: 250,
    jumpVy: 1650,
    jumpVx: 400,
    pushbox: PUSH,
    hurtbox: { stand: { x: -30, y: 0, w: 60, h: 166 }, crouch: CROUCH, air: AIR },
    moves: normals({
      // rolling pin: slower, longer, harder
      hp: { startupFrames: 8, damage: 75, hitbox: { x: 30, y: 120, w: 95, h: 30 }, knockback: 750 },
      lp: { damage: 38, hitbox: { x: 30, y: 120, w: 75, h: 22 } },
      special1: {
        // Slipper throw: fast, low arc, modest damage
        startupFrames: 12, damage: 70, chipDamage: 10, hitstun: 20, knockback: 450,
        projectile: { speed: 1050, box: { x: 45, y: 110, w: 34, h: 18 }, lifetime: 110 },
      },
      special2: {
        // Shopping-bag ram: armoured shoulder charge
        startupFrames: 10, activeFrames: 12, damage: 105, hitLevel: 'MID',
        hitbox: { x: 15, y: 70, w: 60, h: 80 }, dash: { speed: 1250 }, launch: { vx: 500, vy: 900 },
      },
      special3: {
        // Pension Plop: hop up, land bottom-first on whoever is in front
        startupFrames: 6, activeFrames: 60, recoveryFrames: 14, damage: 115, chipDamage: 14,
        hitstun: 0, blockstun: 18, knockback: 300, hitLevel: 'HIGH',
        hitbox: { x: 0, y: -10, w: 85, h: 70 }, knockdown: true, launch: { vx: 200, vy: 700 },
        rise: 1400, invulnFrames: 0, hitstop: 10, cancelableInto: [],
      },
    }),
    specials: [
      { move: 'special1', motion: ['D', 'F'], button: Btn.HP }, // Slipper
      { move: 'special2', motion: ['B', 'F'], button: Btn.HP }, // Bag ram
      { move: 'special3', motion: ['D', 'N', 'D'], button: Btn.LP }, // Pension Plop
    ],
    finishers: [
      { motion: ['F', 'B', 'F'], button: Btn.HP, range: 200, name: 'Капець-велетень', kind: 'slipper' },
      { motion: ['D', 'N', 'D', 'B'], button: Btn.LK, range: 220, name: 'Селфі на пам’ять', kind: 'selfie' },
      { motion: ['B', 'F', 'B'], button: Btn.HK, range: 120, name: 'Дзвінок здалеку', kind: 'kick' },
    ],
  },
};


// ───────────────────────── blue-collar roster ─────────────────────────
// Archetype templates keep 12 extra fighters data-only and balanced against the original three.

type Arch = 'zoner' | 'rush' | 'grappler' | 'tricky';
interface WorkerSpec {
  id: string; name: string; arch: Arch; hp?: number; speed?: number;
  /** special motions: projectile, dash, third special */
  m?: [MotionToken[], number, MotionToken[], number, MotionToken[], number];
  s3: 'rise' | 'spike' | 'plop';
  fin: FinisherDef;
  over?: Partial<Record<MoveId, Partial<MoveData>>>;
}

const ARCH: Record<Arch, Partial<Record<MoveId, Partial<MoveData>>>> = {
  zoner: {
    special1: { startupFrames: 12, damage: 80, projectile: { speed: 1000, box: { x: 50, y: 118, w: 38, h: 28 }, lifetime: 120 } },
    hp: { damage: 55 },
  },
  rush: {
    special2: { startupFrames: 6, activeFrames: 16, damage: 95, dash: { speed: 1500 } },
    lp: { recoveryFrames: 7 }, special1: { startupFrames: 16, damage: 75, projectile: { speed: 850, box: { x: 50, y: 118, w: 34, h: 26 }, lifetime: 110 } },
  },
  grappler: {
    throw: { damage: 150, throwRange: 90 },
    hp: { startupFrames: 8, damage: 72, knockback: 750, hitbox: { x: 30, y: 120, w: 90, h: 30 } },
    special1: { startupFrames: 18, damage: 85, projectile: { speed: 750, box: { x: 50, y: 100, w: 46, h: 40 }, lifetime: 120 } },
    special2: { startupFrames: 10, activeFrames: 12, damage: 115, hitbox: { x: 15, y: 60, w: 65, h: 100 }, dash: { speed: 1200 }, launch: { vx: 550, vy: 900 } },
  },
  tricky: {
    special1: { startupFrames: 14, damage: 40, chipDamage: 0, hitstun: 0, knockback: 0, projectile: { speed: 750, box: { x: 50, y: 115, w: 36, h: 36 }, lifetime: 140, freezeFrames: 55 } },
    special2: { startupFrames: 6, activeFrames: 16, damage: 85, hitLevel: 'LOW', hitbox: { x: 10, y: 0, w: 80, h: 40 }, dash: { speed: 1300 }, launch: { vx: 200, vy: 700 } },
  },
};

const S3: Record<WorkerSpec['s3'], Partial<MoveData>> = {
  rise: {},
  spike: {
    startupFrames: 18, activeFrames: 6, recoveryFrames: 22, invulnFrames: 0, rise: 0,
    damage: 95, chipDamage: 12, blockstun: 16, knockback: 200, hitstop: 8,
    hitLevel: 'MID', hitbox: { x: 120, y: 0, w: 80, h: 120 }, launch: { vx: 150, vy: 1500 },
  },
  plop: {
    startupFrames: 6, activeFrames: 60, recoveryFrames: 14, damage: 115, chipDamage: 14,
    hitstun: 0, blockstun: 18, knockback: 300, hitLevel: 'HIGH',
    hitbox: { x: 0, y: -10, w: 85, h: 70 }, knockdown: true, launch: { vx: 200, vy: 700 },
    rise: 1400, invulnFrames: 0, hitstop: 10,
  },
};

const STD_M: WorkerSpec['m'] = [['D', 'F'], Btn.HP, ['B', 'F'], Btn.LK, ['F', 'D', 'DF'], Btn.HP];
const SELFIE: FinisherDef = { motion: ['D', 'N', 'D', 'B'], button: Btn.LK, range: 220, name: 'Селфі на пам’ять', kind: 'selfie' };
const CALL: FinisherDef = { motion: ['B', 'F', 'B'], button: Btn.HK, range: 120, name: 'Дзвінок здалеку', kind: 'kick' };

function worker(w: WorkerSpec): FighterDef {
  const sp = w.speed ?? 0;
  const merged: Partial<Record<MoveId, Partial<MoveData>>> = { ...ARCH[w.arch] };
  merged.special3 = { ...S3[w.s3] };
  for (const k of Object.keys(w.over ?? {}) as MoveId[]) merged[k] = { ...(merged[k] ?? {}), ...w.over![k] };
  const m = (w.m ?? STD_M)!;
  return {
    id: w.id, name: w.name,
    maxHealth: w.hp ?? (w.arch === 'grappler' ? 1080 : 1000),
    walkFwd: 330 + sp * 30, walkBack: 270 + sp * 25,
    jumpVy: 1750 + sp * 30, jumpVx: 430 + sp * 20,
    pushbox: PUSH,
    hurtbox: { stand: STAND, crouch: CROUCH, air: AIR },
    moves: normals(merged),
    specials: [
      { move: 'special1', motion: m[0], button: m[1] as PressButton },
      { move: 'special2', motion: m[2], button: m[3] as PressButton },
      { move: 'special3', motion: m[4], button: m[5] as PressButton },
    ],
    finishers: [w.fin, SELFIE, CALL],
  };
}

const DROP = (name: string, object: string, motion: MotionToken[] = ['F', 'N', 'F', 'D'], button: number = Btn.HP): FinisherDef =>
  ({ motion, button: button as PressButton, range: 180, name, kind: 'drop', object });

const WORKERS: WorkerSpec[] = [
  { id: 'master', name: 'Майстер', arch: 'grappler', s3: 'spike', fin: DROP('Ящик з інструментом', 'toolbox') },
  { id: 'solder', name: 'Паяльник', arch: 'zoner', speed: 1, s3: 'spike',
    m: [['D', 'F'], Btn.LP, ['B', 'F'], Btn.LK, ['D', 'N', 'D'], Btn.HK],
    fin: { motion: ['F', 'N', 'F', 'D'], button: Btn.HP as PressButton, range: 150, name: 'Коротке замикання', kind: 'zap' } },
  { id: 'librarian', name: 'Бібліотекарка', arch: 'tricky', s3: 'spike',
    m: [['D', 'F'], Btn.LP, ['D', 'B'], Btn.LK, ['D', 'N', 'D'], Btn.HK], fin: DROP('Шафа енциклопедій', 'bookcase') },
  { id: 'welder', name: 'Зварник', arch: 'zoner', s3: 'rise',
    fin: { motion: ['F', 'N', 'F', 'D'], button: Btn.HP as PressButton, range: 140, name: 'Шов назавжди', kind: 'burn' } },
  { id: 'sergeant', name: 'Старшина', arch: 'rush', hp: 1050, s3: 'plop',
    m: [['D', 'F'], Btn.HP, ['B', 'F'], Btn.HP, ['D', 'N', 'D'], Btn.LP], fin: DROP('Наряд поза чергою', 'crate') },
  { id: 'sparky', name: 'Електрик', arch: 'zoner', speed: 1, s3: 'rise',
    fin: { motion: ['D', 'F', 'D'], button: Btn.LK as PressButton, range: 160, name: 'Фаза-нуль', kind: 'zap' } },
  { id: 'stacker', name: 'Комірник', arch: 'grappler', hp: 1120, speed: -1, s3: 'plop',
    m: [['D', 'F'], Btn.HP, ['B', 'F'], Btn.HP, ['D', 'N', 'D'], Btn.LP], fin: DROP('Палета цукру', 'pallet') },
  { id: 'inspector', name: 'ОТК', arch: 'tricky', speed: 1, s3: 'spike',
    m: [['D', 'F'], Btn.LP, ['D', 'B'], Btn.LK, ['D', 'N', 'D'], Btn.HK], fin: DROP('Штамп «БРАК»', 'stamp', ['D', 'F', 'D'], Btn.LK) },
  { id: 'cleaner', name: 'Прибиральниця', arch: 'tricky', s3: 'plop',
    m: [['D', 'F'], Btn.HP, ['D', 'B'], Btn.LK, ['D', 'N', 'D'], Btn.LP], fin: DROP('Відро з ганчіркою', 'bucket', ['F', 'B', 'F'], Btn.HP) },
  { id: 'drone', name: 'Дронщик', arch: 'zoner', speed: 1, s3: 'rise',
    over: { special1: { startupFrames: 10, projectile: { speed: 1150, box: { x: 50, y: 150, w: 40, h: 26 }, lifetime: 110 } } },
    fin: DROP('Скид з дрона', 'grenade', ['B', 'F', 'D'], Btn.HP) },
  { id: 'cook', name: 'Кухарка', arch: 'grappler', s3: 'plop',
    m: [['D', 'F'], Btn.HP, ['B', 'F'], Btn.HP, ['D', 'N', 'D'], Btn.LP], fin: DROP('Каструля борщу', 'pot') },
  { id: 'guard', name: 'Вахтер', arch: 'rush', hp: 1040, speed: -1, s3: 'spike',
    m: [['D', 'F'], Btn.HP, ['B', 'F'], Btn.LK, ['D', 'N', 'D'], Btn.HK], fin: DROP('Турнікет', 'turnstile') },
];
for (const w of WORKERS) FIGHTERS[w.id] = worker(w);

export const FIGHTER_IDS = Object.keys(FIGHTERS);

export function getFighter(id: string): FighterDef {
  const def = FIGHTERS[id];
  if (!def) throw new Error(`Unknown fighter "${id}"`);
  return def;
}
