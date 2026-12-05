import { FP, INTRO_FRAMES } from '../src/constants.js';
import { Btn, type InputBits } from '../src/input.js';
import { createMatch, step } from '../src/sim.js';
import type { MatchState } from '../src/types.js';

export { Btn, FP };

export function fightState(chars: [string, string] = ['pyro', 'frost']): MatchState {
  return createMatch({ chars, skipIntro: true });
}

/** p1 at 550px facing right, p2 at `gap` px to the right. */
export function closeRange(s: MatchState, gap = 70): MatchState {
  s.fighters[0].x = 550 * FP;
  s.fighters[1].x = (550 + gap) * FP;
  return s;
}

export function run(s: MatchState, frames: number, p1: InputBits = 0, p2: InputBits = 0): MatchState {
  for (let i = 0; i < frames; i++) step(s, [p1, p2]);
  return s;
}

/** Feed a sequence of per-frame inputs for p1 (p2 constant). */
export function seq(s: MatchState, p1Frames: InputBits[], p2: InputBits = 0): MatchState {
  for (const b of p1Frames) step(s, [b, p2]);
  return s;
}

/** Press a button for 1 frame then release, run until `frames` total. */
export function tap(s: MatchState, btn: InputBits, frames = 40, p2: InputBits = 0): MatchState {
  step(s, [btn, p2]);
  return run(s, frames - 1, 0, p2);
}

export function skipIntro(s: MatchState): MatchState {
  return run(s, INTRO_FRAMES);
}

/** Deterministic pseudo-random input stream for fuzzing. */
export function lcgInputs(seed: number, n: number): InputBits[] {
  let x = seed >>> 0;
  const out: InputBits[] = [];
  let hold = 0;
  for (let i = 0; i < n; i++) {
    if (i % 6 === 0) {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      hold = (x >>> 16) & 0x3ff;
      // avoid holding BLK constantly
      if ((x & 7) !== 0) hold &= ~Btn.BLK;
    }
    out.push(hold);
  }
  return out;
}
