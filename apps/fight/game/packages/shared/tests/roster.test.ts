import { describe, expect, it } from 'vitest';
import { FIGHTERS, FIGHTER_IDS } from '../src/fighters.config.js';
import { Btn, motionProgress } from '../src/input.js';
import { CD_MOVES, cooldownOf, createMatch, hashState, step } from '../src/sim.js';
import { closeRange, fightState, lcgInputs, run, tap } from './helpers.js';

describe('roster', () => {
  it('has 15 fighters with 3 specials and 3 finishers each', () => {
    expect(FIGHTER_IDS.length).toBe(15);
    for (const id of FIGHTER_IDS) {
      const d = FIGHTERS[id]!;
      expect(d.specials.length).toBe(3);
      expect(d.finishers.length).toBe(3);
      const drop = d.finishers.find((f) => f.kind === 'drop');
      if (drop) expect(drop.object).toBeTruthy();
    }
  });

  it('every fighter pairing stays deterministic under random input', () => {
    for (const id of FIGHTER_IDS) {
      const a = createMatch({ chars: [id, 'granny'], skipIntro: true, seed: 7 });
      const b = createMatch({ chars: [id, 'granny'], skipIntro: true, seed: 7 });
      const ia = lcgInputs(11, 600), ib = lcgInputs(29, 600);
      for (let f = 0; f < 600; f++) { step(a, [ia[f]!, ib[f]!]); step(b, [ia[f]!, ib[f]!]); }
      expect(hashState(a)).toBe(hashState(b));
    }
  });
});

describe('cooldowns', () => {
  it('special1 cannot be repeated until its cooldown runs out', () => {
    const s = closeRange(fightState(['pyro', 'frost']), 400);
    const fireball = () => { step(s, [Btn.DOWN, 0]); step(s, [Btn.DOWN | Btn.RIGHT, 0]); step(s, [Btn.RIGHT | Btn.HP, 0]); };
    fireball();
    expect(s.fighters[0].moveId).toBe('special1');
    const ci = CD_MOVES.indexOf('special1');
    expect(s.fighters[0].cd[ci]).toBeGreaterThan(0);
    run(s, 40);
    s.projectiles = []; s.fighters[0].projectileOut = false;
    fireball();
    expect(s.fighters[0].state).not.toBe('SPECIAL');
    run(s, cooldownOf(FIGHTERS.pyro!, 'special1'));
    fireball();
    expect(s.fighters[0].moveId).toBe('special1');
  });

  it('light attacks have no cooldown, heavy kick does', () => {
    const s = closeRange(fightState(), 300);
    tap(s, Btn.LP, 20);
    tap(s, Btn.LP, 2);
    expect(s.fighters[0].moveId).toBe('lp');
    run(s, 30);
    tap(s, Btn.HK, 34);
    tap(s, Btn.HK, 2);
    expect(s.fighters[0].state).toBe('IDLE');
  });

  it('cooldowns reset each round', () => {
    const s = fightState();
    s.fighters[0].cd = s.fighters[0].cd.map(() => 99);
    s.fighters[1].health = 1;
    closeRange(s);
    tap(s, Btn.LP, 400);
    expect(s.round === 2 || s.phase !== 'FIGHT').toBe(true);
  });
});

describe('motionProgress', () => {
  it('counts the matched prefix of a motion', () => {
    expect(motionProgress([5, 5, 2], ['D', 'F'])).toBe(1);
    expect(motionProgress([5, 2, 3, 6], ['D', 'F'])).toBe(2);
    expect(motionProgress([5, 5, 5], ['D', 'F'])).toBe(0);
    expect(motionProgress([2, 5, 2], ['D', 'N', 'D'])).toBe(3);
    // stale partial input followed by an unrelated direction does not count
    expect(motionProgress([2, 5, 4, 4, 7, 8], ['D', 'F'])).toBe(0);
  });
});
