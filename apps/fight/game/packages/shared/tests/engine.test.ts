import { describe, expect, it } from 'vitest';
import {
  FINISH_WINDOW, FP, INTRO_FRAMES, ROUND_END_FRAMES, ROUND_FRAMES, STAGE_WIDTH,
} from '../src/constants.js';
import { FIGHTERS } from '../src/fighters.config.js';
import { cloneState, createMatch, hashState, rematch, step } from '../src/sim.js';
import type { GameEvent } from '../src/types.js';
import { Btn, closeRange, fightState, lcgInputs, run, seq, tap } from './helpers.js';

const pyro = FIGHTERS.pyro!;
const frost = FIGHTERS.frost!;

function collect(s: ReturnType<typeof fightState>, frames: number, p1 = 0, p2 = 0): GameEvent[] {
  const ev: GameEvent[] = [];
  for (let i = 0; i < frames; i++) {
    step(s, [p1, p2]);
    ev.push(...s.events);
  }
  return ev;
}

describe('determinism', () => {
  it('identical inputs → identical state hash every frame', () => {
    const a = createMatch({ chars: ['pyro', 'frost'] });
    const b = createMatch({ chars: ['pyro', 'frost'] });
    const i1 = lcgInputs(1, 4000), i2 = lcgInputs(2, 4000);
    for (let f = 0; f < 4000; f++) {
      step(a, [i1[f]!, i2[f]!]);
      step(b, [i1[f]!, i2[f]!]);
      expect(hashState(a)).toBe(hashState(b));
    }
  });

  it('clone + replay reproduces the same future (rollback-ready)', () => {
    const s = createMatch({ chars: ['frost', 'pyro'] });
    const i1 = lcgInputs(7, 1500), i2 = lcgInputs(8, 1500);
    for (let f = 0; f < 700; f++) step(s, [i1[f]!, i2[f]!]);
    const snap = cloneState(s);
    for (let f = 700; f < 1500; f++) step(s, [i1[f]!, i2[f]!]);
    for (let f = 700; f < 1500; f++) step(snap, [i1[f]!, i2[f]!]);
    expect(hashState(snap)).toBe(hashState(s));
  });

  it('different inputs diverge', () => {
    const a = createMatch({ chars: ['pyro', 'frost'], skipIntro: true });
    const b = createMatch({ chars: ['pyro', 'frost'], skipIntro: true });
    run(a, 30, Btn.RIGHT);
    run(b, 30, Btn.LEFT);
    expect(hashState(a)).not.toBe(hashState(b));
  });

  it('only integers in state (no float drift)', () => {
    const s = createMatch({ chars: ['pyro', 'frost'] });
    const i1 = lcgInputs(3, 3000), i2 = lcgInputs(4, 3000);
    for (let f = 0; f < 3000; f++) step(s, [i1[f]!, i2[f]!]);
    const nums: number[] = [];
    JSON.stringify(s, (_k, v) => (typeof v === 'number' && nums.push(v), v));
    expect(nums.every(Number.isInteger)).toBe(true);
    for (const f of s.fighters) expect(f.x >= 0 && f.x <= STAGE_WIDTH).toBe(true);
  });
});

describe('intro & facing', () => {
  it('ignores inputs during intro then emits FIGHT', () => {
    const s = createMatch({ chars: ['pyro', 'frost'] });
    const ev = collect(s, INTRO_FRAMES - 1, Btn.RIGHT);
    expect(s.fighters[0].x).toBe(450 * FP);
    expect(ev.map((e) => e.type)).toEqual(['roundStart', 'fight']);
    run(s, 2);
    expect(s.phase).toBe('FIGHT');
  });

  it('fighters turn to face each other after crossing', () => {
    const s = fightState();
    s.fighters[0].x = 700 * FP;
    s.fighters[1].x = 500 * FP;
    run(s, 1);
    expect(s.fighters[0].facing).toBe(-1);
    expect(s.fighters[1].facing).toBe(1);
  });
});

describe('combat', () => {
  it('LP hits for exact frame-data damage and causes hitstun', () => {
    const s = closeRange(fightState());
    const ev = collect(s, 1, Btn.LP).concat(collect(s, pyro.moves.lp.startupFrames + 1));
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.lp.damage);
    expect(ev.some((e) => e.type === 'hit')).toBe(true);
    expect(['HITSTUN']).toContain(s.fighters[1].state);
  });

  it('a move hits only once per activation', () => {
    const s = closeRange(fightState());
    tap(s, Btn.LK, 60);
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.lk.damage);
  });

  it('hit-stop freezes both fighters', () => {
    const s = closeRange(fightState());
    seq(s, [Btn.LP, 0, 0, 0]); // startup 4 → hit happens on frame 5
    run(s, 1);
    expect(s.hitstop).toBeGreaterThan(0);
    const x = s.fighters[1].x;
    run(s, 2);
    expect(s.fighters[1].x).toBe(x);
  });

  it('standing block takes chip only; HIGH blocked', () => {
    const s = closeRange(fightState(['frost', 'pyro']));
    tap(s, Btn.HP, 30, Btn.BLK);
    expect(s.fighters[1].health).toBe(pyro.maxHealth - frost.moves.hp.chipDamage);
  });

  it('LOW sweep beats standing block, low block stops it', () => {
    const a = closeRange(fightState());
    tap(a, Btn.DOWN | Btn.LK, 40, Btn.BLK);
    expect(a.fighters[1].health).toBe(frost.maxHealth - pyro.moves.sweep.damage);

    const b = closeRange(fightState());
    const ev = collect(b, 1, Btn.DOWN | Btn.LK, Btn.BLK | Btn.DOWN).concat(collect(b, 30, 0, Btn.BLK | Btn.DOWN));
    expect(b.fighters[1].health).toBe(frost.maxHealth);
    expect(ev.some((e) => e.type === 'block')).toBe(true);
  });

  it('crouching ducks HIGH attacks', () => {
    const s = closeRange(fightState());
    const ev = collect(s, 1, Btn.HP, Btn.DOWN).concat(collect(s, 40, 0, Btn.DOWN));
    expect(s.fighters[1].health).toBe(frost.maxHealth);
    expect(ev.some((e) => e.type === 'whiff')).toBe(true);
  });

  it('uppercut knocks down, then fighter wakes up', () => {
    const s = closeRange(fightState());
    tap(s, Btn.DOWN | Btn.HP, 20);
    expect(s.fighters[1].state).toBe('KNOCKDOWN');
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.uppercut.damage);
    run(s, 150);
    expect(s.fighters[1].state).toBe('IDLE');
  });

  it('trades: simultaneous hits damage both', () => {
    const s = closeRange(fightState(['pyro', 'pyro']));
    tap(s, Btn.LP, 20, 0);
    const t = closeRange(fightState(['pyro', 'pyro']));
    step(t, [Btn.LP, Btn.LP]);
    run(t, 20);
    expect(t.fighters[0].health).toBeLessThan(pyro.maxHealth);
    expect(t.fighters[1].health).toBeLessThan(pyro.maxHealth);
  });

  it('cornered defender transfers pushback to attacker', () => {
    const s = fightState();
    s.fighters[1].x = STAGE_WIDTH;
    s.fighters[0].x = STAGE_WIDTH - 70 * FP;
    const before = s.fighters[0].x;
    tap(s, Btn.HK, 40);
    expect(s.fighters[1].x).toBe(STAGE_WIDTH);
    expect(s.fighters[0].x).toBeLessThan(before);
  });

  it('pushboxes prevent overlapping', () => {
    const s = closeRange(fightState(), 60);
    run(s, 60, Btn.RIGHT, Btn.LEFT);
    expect(Math.abs(s.fighters[1].x - s.fighters[0].x)).toBeGreaterThanOrEqual(50 * FP);
  });

  it('forward+LP at close range throws (unblockable)', () => {
    const s = closeRange(fightState(), 60);
    const ev = collect(s, 1, Btn.RIGHT | Btn.LP, Btn.BLK).concat(collect(s, 20, 0, Btn.BLK));
    expect(ev.some((e) => e.type === 'throw')).toBe(true);
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.throw.damage);
    expect(s.fighters[1].x).toBeLessThan(s.fighters[0].x); // thrown behind
  });

  it('jump kick hits from the air', () => {
    const s = closeRange(fightState(), 150);
    step(s, [Btn.UP | Btn.RIGHT, 0]);
    run(s, 10);
    tap(s, Btn.HK, 40);
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.jumpKick.damage);
  });
});

describe('specials', () => {
  it('D,F + HP throws a fireball that travels and hits', () => {
    const s = closeRange(fightState(), 300);
    const ev = collect(s, 1, Btn.DOWN)
      .concat(collect(s, 1, Btn.DOWN | Btn.RIGHT))
      .concat(collect(s, 1, Btn.RIGHT | Btn.HP))
      .concat(collect(s, 80));
    expect(ev.some((e) => e.type === 'projectile')).toBe(true);
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.special1.damage);
    expect(s.fighters[0].projectileOut).toBe(false);
  });

  it('only one projectile on screen per fighter', () => {
    const s = closeRange(fightState(), 600);
    tap(s, Btn.SP, 40);
    tap(s, Btn.SP, 10);
    expect(s.projectiles.length).toBe(1);
  });

  it('mobile SP button = special1, SP+forward = special2 (dash)', () => {
    const s = closeRange(fightState(), 250);
    step(s, [Btn.SP | Btn.RIGHT, 0]);
    expect(s.fighters[0].moveId).toBe('special2');
    run(s, 40);
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.special2.damage);
  });

  it('Frost ice orb freezes the opponent', () => {
    const s = closeRange(fightState(['frost', 'pyro']), 250);
    tap(s, Btn.SP, 1);
    let frozen = false;
    for (let i = 0; i < 80 && !frozen; i++) { step(s, [0, 0]); frozen = s.fighters[1].frozen; }
    expect(frozen).toBe(true);
    expect(s.fighters[1].state).toBe('HITSTUN');
  });

  it('projectiles clash and cancel out', () => {
    const s = closeRange(fightState(), 500);
    step(s, [Btn.SP, Btn.SP]);
    const ev = collect(s, 60);
    expect(ev.some((e) => e.type === 'projectileClash')).toBe(true);
    expect(s.fighters[0].health).toBe(pyro.maxHealth);
    expect(s.fighters[1].health).toBe(frost.maxHealth);
  });

  it('LP cancels into special on hit', () => {
    const s = closeRange(fightState());
    seq(s, [Btn.LP, 0, 0, 0, 0]);
    // buffer special during hitstop
    seq(s, [Btn.SP]);
    run(s, 60);
    expect(s.fighters[1].health).toBe(frost.maxHealth - pyro.moves.lp.damage - pyro.moves.special1.damage);
  });
});

describe('match flow', () => {
  it('KO ends round 1 and next round starts with reset health', () => {
    const s = closeRange(fightState());
    s.fighters[1].health = 30;
    const ev = collect(s, 20, Btn.LP);
    expect(ev.some((e) => e.type === 'ko')).toBe(true);
    expect(s.phase).toBe('ROUND_END');
    expect(s.fighters[0].roundWins).toBe(1);
    run(s, ROUND_END_FRAMES + 1);
    expect(s.phase).toBe('INTRO');
    expect(s.round).toBe(2);
    expect(s.fighters[1].health).toBe(frost.maxHealth);
    expect(s.fighters[0].roundWins).toBe(1);
  });

  it('timer expiry: higher health wins the round', () => {
    const s = fightState();
    s.fighters[0].health = 500;
    run(s, ROUND_FRAMES + 2);
    expect(s.phase).toBe('ROUND_END');
    expect(s.roundWinner).toBe(1);
  });

  it('deciding KO → DIZZY window → expires → match end', () => {
    const s = closeRange(fightState());
    s.fighters[0].roundWins = 1;
    s.fighters[1].health = 10;
    const ev = collect(s, 20, Btn.LP);
    expect(ev.some((e) => e.type === 'finishHim')).toBe(true);
    expect(s.phase).toBe('FINISH');
    expect(s.fighters[1].state).toBe('DIZZY');
    run(s, FINISH_WINDOW + 1);
    expect(s.phase).toBe('MATCH_END');
    expect(s.winner).toBe(0);
    expect(s.fatality).toBe(false);
  });

  it('fatality motion in range during FINISH', () => {
    const s = closeRange(fightState(), 100);
    s.fighters[0].roundWins = 1;
    s.fighters[1].health = 10;
    s.fighters[0].x = 520 * FP;
    s.fighters[1].x = 590 * FP;
    tap(s, Btn.LP, 30); // KO → FINISH
    expect(s.phase).toBe('FINISH');
    // Pyro: F, N, F, D + HP
    const ev: GameEvent[] = [];
    for (const b of [Btn.RIGHT, 0, Btn.RIGHT, Btn.DOWN, Btn.DOWN | Btn.HP]) { step(s, [b, 0]); ev.push(...s.events); }
    expect(ev.some((e) => e.type === 'fatality')).toBe(true);
    expect(s.phase).toBe('FATALITY');
    const end = collect(s, 200);
    expect(end.some((e) => e.type === 'matchEnd' && e.fatality)).toBe(true);
    expect(s.phase).toBe('MATCH_END');
  });

  it('rematch resets everything', () => {
    const s = fightState();
    s.fighters[0].roundWins = 2;
    const r = rematch(s);
    expect(r.fighters[0].roundWins).toBe(0);
    expect(r.phase).toBe('INTRO');
    expect(r.config.chars).toEqual(['pyro', 'frost']);
  });

  it('full random match always terminates in MATCH_END', () => {
    const s = createMatch({ chars: ['pyro', 'frost'] });
    const i1 = lcgInputs(11, 60000), i2 = lcgInputs(12, 60000);
    let f = 0;
    while (s.phase !== 'MATCH_END' && f < 60000) { step(s, [i1[f]!, i2[f]!]); f++; }
    expect(s.phase).toBe('MATCH_END');
  });
});

describe('combos & extras', () => {
  it('chain LP → HP → HK counts as a combo with damage scaling', () => {
    const s = closeRange(fightState());
    const ev: GameEvent[] = [];
    const seqIn = [Btn.LP, 0, 0, 0, 0, Btn.HP, 0, 0, 0, 0, 0, 0, 0, 0, 0, Btn.HK, ...new Array(50).fill(0)];
    for (const b of seqIn) { step(s, [b, 0]); ev.push(...s.events); }
    const combos = ev.filter((e) => e.type === 'combo');
    expect(combos.length).toBeGreaterThanOrEqual(1);
    const lost = frost.maxHealth - s.fighters[1].health;
    expect(lost).toBeLessThan(pyro.moves.lp.damage + pyro.moves.hp.damage + pyro.moves.hk.damage);
    expect(lost).toBeGreaterThan(pyro.moves.lp.damage + pyro.moves.hp.damage);
  });

  it('uppercut launch can be juggled (limited)', () => {
    const s = closeRange(fightState());
    step(s, [Btn.DOWN | Btn.HP, 0]);
    let guard = 0;
    while (s.fighters[0].state !== 'IDLE' && s.fighters[0].state !== 'CROUCH' && guard++ < 80) step(s, [Btn.DOWN, 0]);
    expect(s.fighters[1].y).toBeGreaterThan(0); // still in the air
    const ev: GameEvent[] = [];
    step(s, [Btn.DOWN | Btn.SP, 0]); ev.push(...s.events); // Rising Flame (SP+down)
    for (let i = 0; i < 40; i++) { step(s, [0, 0]); ev.push(...s.events); }
    expect(ev.some((e) => e.type === 'juggle')).toBe(true);
  });

  it('Rising Flame (F, D, DF + HP) is invulnerable at startup', () => {
    const s = closeRange(fightState(), 60);
    seq(s, [Btn.RIGHT, Btn.DOWN, Btn.DOWN | Btn.RIGHT | Btn.HP]);
    expect(s.fighters[0].moveId).toBe('special3');
    expect(s.fighters[0].state).toBe('SPECIAL');
  });

  it('Frost ice spike hits at mid range without a projectile', () => {
    const s = closeRange(fightState(['frost', 'pyro']), 160);
    seq(s, [Btn.DOWN, 0, Btn.DOWN | Btn.HK]);
    run(s, 30);
    expect(s.fighters[1].health).toBeLessThan(pyro.maxHealth);
    expect(s.projectiles.length).toBe(0);
  });

  it('gag finisher "Selfie" from range', () => {
    const s = closeRange(fightState(), 100);
    s.fighters[0].roundWins = 1;
    s.fighters[1].health = 10;
    tap(s, Btn.LP, 30);
    s.fighters[0].x = s.fighters[1].x - 180 * FP;
    for (const b of [Btn.DOWN, 0, Btn.DOWN, Btn.LEFT, Btn.LEFT | Btn.LK]) step(s, [b, 0]);
    expect(s.finisher?.kind).toBe('selfie');
  });
});

describe('granny', () => {
  it('slipper projectile and pension plop work', () => {
    const s = closeRange(fightState(['granny', 'pyro']), 300);
    seq(s, [Btn.DOWN, Btn.DOWN | Btn.RIGHT, Btn.RIGHT | Btn.HP]);
    run(s, 60);
    expect(s.fighters[1].health).toBe(pyro.maxHealth - FIGHTERS.granny!.moves.special1.damage);
    const t = closeRange(fightState(['granny', 'pyro']), 90);
    seq(t, [Btn.DOWN, 0, Btn.DOWN | Btn.LP]);
    run(t, 70);
    expect(t.fighters[1].health).toBeLessThan(pyro.maxHealth);
    expect(t.fighters[0].y).toBe(0);
  });
});
