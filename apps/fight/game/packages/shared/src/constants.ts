/** All simulation values are integers. Positions/velocities use fixed point: 1 px = FP units. */
export const TICK_RATE = 60;
export const TICK_MS = 1000 / TICK_RATE;
export const FP = 100;

export const STAGE_WIDTH = 1200 * FP;
export const GROUND_Y = 0;
export const GRAVITY = 90; // FP per frame²
export const FRICTION = 60; // FP per frame, grounded knockback decay
export const MAX_SEPARATION = 640 * FP; // fighters can't walk further apart (screen width)
export const SPAWN_X: readonly [number, number] = [450 * FP, 750 * FP];

export const ROUND_SECONDS = 99;
export const ROUND_FRAMES = ROUND_SECONDS * TICK_RATE;
export const ROUNDS_TO_WIN = 2;

export const INTRO_FRAMES = 120; // "ROUND N" until 75, "FIGHT!" 75..120
export const INTRO_FIGHT_AT = 75;
export const FINISH_WINDOW = 5 * TICK_RATE;
export const FATALITY_FRAMES = 150;
export const ROUND_END_FRAMES = 150;

export const INPUT_BUFFER_FRAMES = 20; // motion history (lenient for touch screens)
export const PRESS_BUFFER_FRAMES = 4; // button press stays usable this long (hitstop / cancel leniency)
export const KNOCKDOWN_GROUND_FRAMES = 40;
export const WAKEUP_FRAMES = 20;
export const DEFAULT_HITSTOP = 5;
export const BLOCK_HITSTOP = 3;
export const AIR_HIT_LAUNCH_VY = 900;
export const WALL_MARGIN = 6 * FP; // "in corner" threshold for pushback transfer

export const PREJUMP_FRAMES = 3; // squat before take-off (readable anticipation)
export const WALK_ACCEL_DIV = 3; // walk speed eases in: vx += (target - vx) / 3 per frame
