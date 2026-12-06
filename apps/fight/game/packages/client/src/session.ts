import type { InputBits, MatchState, Slot } from '@ak/shared';
import { AIController, type Difficulty } from './ai';
import { Btn as Btn_, getFighter as getFighter_ } from '@ak/shared';
import type { Controls } from './input/controls';
import { Btn } from '@ak/shared';

/** Supplies both players' inputs for each simulated frame. */
export interface InputSource {
  /** Which slot this device controls (null = spectator / demo). */
  localSlot: Slot | null;
  /** Can frame `frame` be simulated yet? (net sessions wait for remote input). */
  ready(frame: number): boolean;
  /** Inputs for frame `frame`. Called exactly once per simulated frame, in order. */
  get(frame: number, s: MatchState): [InputBits, InputBits];
  /** Optional per-frame hook after step (hash reporting, etc.). */
  afterStep?(s: MatchState): void;
  dispose?(): void;
  pingMs?(): number | null;
  waiting?(): string | null;
  framesBuffered?(frame: number): number;
}

export class LocalVsAI implements InputSource {
  localSlot: Slot = 0;
  private ai: AIController;
  constructor(private controls: Controls, difficulty: Difficulty) {
    this.ai = new AIController(1, difficulty, (Date.now() & 0xffff) | 1);
  }
  ready(): boolean { return true; }
  get(_f: number, s: MatchState): [InputBits, InputBits] {
    return [this.controls.sample(), this.ai.next(s)];
  }
}

export class DemoAI implements InputSource {
  localSlot = null;
  private a: AIController;
  private b: AIController;
  constructor(diff: Difficulty = 'normal', seed = 7) {
    this.a = new AIController(0, diff, seed);
    this.b = new AIController(1, diff, seed * 3 + 1);
  }
  ready(): boolean { return true; }
  get(_f: number, s: MatchState): [InputBits, InputBits] { return [this.a.next(s), this.b.next(s)]; }
}

export type DummyMode = 'stand' | 'crouch' | 'block' | 'blockLow' | 'jump' | 'cpu';

export class Training implements InputSource {
  localSlot: Slot = 0;
  dummy: DummyMode = 'stand';
  private ai = new AIController(1, 'normal', 5);
  constructor(private controls: Controls) {}
  ready(): boolean { return true; }
  get(f: number, s: MatchState): [InputBits, InputBits] {
    // infinite health & timer for practice
    for (const fi of s.fighters) if (fi.health < 250 && fi.state !== 'HITSTUN' && fi.state !== 'KNOCKDOWN') fi.health = 1000;
    s.timer = 99 * 60;
    let d: InputBits = 0;
    switch (this.dummy) {
      case 'crouch': d = Btn.DOWN; break;
      case 'block': d = Btn.BLK; break;
      case 'blockLow': d = Btn.BLK | Btn.DOWN; break;
      case 'jump': d = f % 60 < 2 ? Btn.UP : 0; break;
      case 'cpu': d = this.ai.next(s); break;
    }
    return [this.controls.sample(), d];
  }
}

/** Character-select showcase: slot 0 performs random specials and combos on a passive dummy. */
export class Showcase implements InputSource {
  localSlot = null;
  private queue: InputBits[] = [];
  private seed: number;
  constructor(seed = Date.now()) { this.seed = seed >>> 0; }
  private rnd(): number { this.seed = (this.seed * 1103515245 + 12345) >>> 0; return this.seed / 4294967296; }
  ready(): boolean { return true; }
  get(_f: number, s: MatchState): [InputBits, InputBits] {
    const me = s.fighters[0], dummy = s.fighters[1];
    const maxHp = getFighter_(dummy.charId).maxHealth;
    if (dummy.health < maxHp * 0.5) dummy.health = maxHp;
    if (me.health < maxHp * 0.5) me.health = getFighter_(me.charId).maxHealth;
    s.timer = Math.max(s.timer, 60 * 60);
    if (!this.queue.length && me.state === 'IDLE') this.plan(me.charId, me.facing, Math.abs(dummy.x - me.x) / 100);
    const b = this.queue.shift() ?? 0;
    return [b, 0];
  }
  private plan(char: string, facing: number, dist: number): void {
    const def = getFighter_(char);
    const F = facing > 0 ? Btn_.RIGHT : Btn_.LEFT, B = facing > 0 ? Btn_.LEFT : Btn_.RIGHT;
    const tok: Record<string, InputBits> = { D: Btn_.DOWN, F, B, N: 0, U: Btn_.UP, DF: Btn_.DOWN | F };
    const q: InputBits[] = [];
    const hold = (b: InputBits, n: number) => { for (let i = 0; i < n; i++) q.push(b); };
    const r = this.rnd();
    if (dist > 200) { hold(F, 18); }
    else if (dist < 90 && r < 0.3) { hold(B, 16); }
    else if (r < 0.62) {
      const sp = def.specials[Math.floor(this.rnd() * def.specials.length)]!;
      for (const t of sp.motion) hold(tok[t] ?? 0, 3);
      const last = tok[sp.motion[sp.motion.length - 1]!] ?? 0;
      hold(last | sp.button, 2);
    } else {
      const combos: InputBits[][] = [[Btn_.LP, Btn_.LP, Btn_.HP, Btn_.HK], [Btn_.LK, Btn_.HP, Btn_.DOWN | Btn_.HP], [Btn_.UP], [Btn_.DOWN | Btn_.LK]];
      const c = combos[Math.floor(this.rnd() * combos.length)]!;
      if (c[0] === Btn_.UP) { hold(Btn_.UP | F, 4); hold(0, 10); hold(Btn_.HK, 2); }
      else { if (dist > 110) hold(F, 12); for (const b of c) { hold(b, 2); hold(0, 9); } }
    }
    hold(0, 50 + Math.floor(this.rnd() * 30));
    this.queue = q;
  }
}
