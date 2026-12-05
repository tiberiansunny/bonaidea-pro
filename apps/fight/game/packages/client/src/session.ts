import type { InputBits, MatchState, Slot } from '@ak/shared';
import { AIController, type Difficulty } from './ai';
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
  private a = new AIController(0, 'normal', 7);
  private b = new AIController(1, 'normal', 13);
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
