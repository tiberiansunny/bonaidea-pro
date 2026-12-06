import type { MotionToken, PressButton } from './input.js';

export type Slot = 0 | 1;
export type Facing = 1 | -1;
export type HitLevel = 'HIGH' | 'MID' | 'LOW';

/** Box in pixels. x is relative to fighter centre while facing right, y from feet upward. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type MoveId =
  | 'hp'
  | 'lp'
  | 'hk'
  | 'lk'
  | 'uppercut'
  | 'sweep'
  | 'jumpKick'
  | 'throw'
  | 'special1'
  | 'special2'
  | 'special3';

export interface ProjectileData {
  speed: number; // FP per frame
  box: Box; // spawn offset + size
  lifetime: number;
  freezeFrames?: number; // stun instead of normal hitstun
}

/** Every field is plain JSON — config can be loaded from a .json file unchanged. */
export interface MoveData {
  startupFrames: number;
  activeFrames: number;
  recoveryFrames: number;
  damage: number;
  chipDamage: number;
  hitstun: number;
  blockstun: number;
  knockback: number; // FP per frame initial push
  hitLevel: HitLevel;
  hitbox: Box | null;
  cancelableInto: MoveId[];
  /** frames after the move starts before it can be used again */
  cooldown?: number;
  hitstop?: number;
  knockdown?: boolean;
  launch?: { vx: number; vy: number };
  unblockable?: boolean;
  throwRange?: number; // px, makes the move a throw
  projectile?: ProjectileData;
  dash?: { speed: number }; // FP per frame during active frames
  invulnFrames?: number; // no hurtbox for the first N frames (reversal)
  rise?: number; // vertical launch of the attacker at startup end (FP/frame)
}

export interface SpecialInput {
  move: 'special1' | 'special2' | 'special3';
  motion: MotionToken[];
  button: PressButton;
}

export interface FighterDef {
  id: string;
  name: string;
  maxHealth: number;
  walkFwd: number;
  walkBack: number;
  jumpVy: number;
  jumpVx: number;
  pushbox: Box;
  hurtbox: { stand: Box; crouch: Box; air: Box };
  moves: Record<MoveId, MoveData>;
  specials: SpecialInput[];
  finishers: FinisherDef[];
}

export type FinisherKind = 'burn' | 'shatter' | 'selfie' | 'kick' | 'slipper' | 'drop' | 'zap';
export interface FinisherDef { motion: MotionToken[]; button: PressButton; range: number; name: string; kind: FinisherKind; object?: string }

export type FighterStateId =
  | 'IDLE'
  | 'WALK_FWD'
  | 'WALK_BACK'
  | 'CROUCH'
  | 'JUMP'
  | 'BLOCK_HIGH'
  | 'BLOCK_LOW'
  | 'ATTACK'
  | 'SPECIAL'
  | 'HITSTUN'
  | 'BLOCKSTUN'
  | 'KNOCKDOWN'
  | 'WAKEUP'
  | 'DIZZY'
  | 'FATALITY'
  | 'VICTORY'
  | 'KO';

export interface FighterState {
  slot: Slot;
  charId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Facing;
  state: FighterStateId;
  stateFrame: number; // frames since entering state (drives animation)
  stateTimer: number; // countdown for stun/knockdown states
  moveId: MoveId | null;
  moveHasHit: boolean; // active hitbox already connected this move
  hitConnected: boolean; // hit or blocked — enables cancels
  blockLow: boolean; // block type carried through BLOCKSTUN
  frozen: boolean; // ice stun (renderer tint)
  health: number;
  roundWins: number;
  history: number[]; // relative numpad dirs, oldest → newest
  pressAge: number[]; // frames since press for each PRESS_BUTTONS entry (99 = none)
  prevBits: number;
  projectileOut: boolean;
  comboHits: number; // consecutive hits taken without recovering
  comboDamage: number;
  juggle: number; // air re-hits during this knockdown
  jumpDir: number; // -1 back, 0 up, 1 forward (set during the pre-jump squat)
  cd: number[]; // remaining cooldown frames, indexed by CD_MOVES
}

export interface ProjectileState {
  owner: Slot;
  moveId: MoveId;
  x: number;
  y: number;
  vx: number;
  facing: Facing;
  framesLeft: number;
}

export type MatchPhase = 'INTRO' | 'FIGHT' | 'FINISH' | 'FATALITY' | 'ROUND_END' | 'MATCH_END';

export type GameEvent =
  | { type: 'roundStart'; round: number }
  | { type: 'fight' }
  | { type: 'hit'; attacker: Slot; damage: number; x: number; y: number; level: HitLevel; heavy: boolean }
  | { type: 'block'; attacker: Slot; x: number; y: number }
  | { type: 'throw'; attacker: Slot }
  | { type: 'whiff'; slot: Slot; moveId: MoveId }
  | { type: 'jump'; slot: Slot }
  | { type: 'projectile'; slot: Slot; moveId: MoveId }
  | { type: 'projectileClash'; x: number; y: number }
  | { type: 'ko'; loser: Slot | 'both' }
  | { type: 'timeUp' }
  | { type: 'finishHim'; loser: Slot }
  | { type: 'fatality'; slot: Slot; name: string; kind: FinisherKind; object?: string }
  | { type: 'combo'; attacker: Slot; hits: number; damage: number }
  | { type: 'juggle'; attacker: Slot }
  | { type: 'roundEnd'; winner: Slot | 'draw' }
  | { type: 'matchEnd'; winner: Slot | 'draw'; fatality: boolean };

export interface MatchConfig {
  chars: [string, string];
  stage?: string;
  skipIntro?: boolean;
  seed?: number;
}

export interface MatchState {
  frame: number;
  phase: MatchPhase;
  phaseFrame: number;
  round: number;
  timer: number; // frames remaining in round
  hitstop: number;
  fighters: [FighterState, FighterState];
  projectiles: ProjectileState[];
  roundWinner: Slot | 'draw' | null;
  winner: Slot | 'draw' | null;
  fatality: boolean;
  finisher: { slot: Slot; kind: FinisherKind; name: string; object?: string } | null;
  rng: number; // deterministic LCG state (AI / cosmetics)
  config: MatchConfig;
  events: GameEvent[]; // emitted this tick only, excluded from hash
}
