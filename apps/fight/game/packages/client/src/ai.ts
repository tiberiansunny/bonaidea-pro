import { traits } from './chars';
import { Btn, FP, getFighter, type InputBits, type MatchState, type Slot } from '@ak/shared';

export type Difficulty = 'easy' | 'normal' | 'hard';

interface Profile { reaction: number; blockChance: number; aggression: number; antiAir: number; special: number }
const PROFILES: Record<Difficulty, Profile> = {
  easy: { reaction: 22, blockChance: 0.15, aggression: 0.35, antiAir: 0.05, special: 0.15 },
  normal: { reaction: 12, blockChance: 0.45, aggression: 0.55, antiAir: 0.35, special: 0.35 },
  hard: { reaction: 6, blockChance: 0.75, aggression: 0.7, antiAir: 0.75, special: 0.5 },
};

/** Client-side CPU opponent. Uses its own RNG (never touches sim state) so the sim stays deterministic. */
export class AIController {
  private p: Profile;
  private rng: number;
  private plan: InputBits[] = [];
  private hold: InputBits = 0;
  private holdFrames = 0;
  private cooldown = 0;
  private history: { opState: string; opMove: string | null; opAir: boolean; dist: number; opX: number }[] = [];

  constructor(public slot: Slot, public difficulty: Difficulty, seed = 99) {
    this.p = PROFILES[difficulty];
    this.rng = seed;
  }

  private rand(): number {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  next(s: MatchState): InputBits {
    const me = s.fighters[this.slot];
    const op = s.fighters[this.slot === 0 ? 1 : 0];
    const fwd = me.facing === 1 ? Btn.RIGHT : Btn.LEFT;
    const back = me.facing === 1 ? Btn.LEFT : Btn.RIGHT;

    // perception delay: react to the world as it was `reaction` frames ago
    this.history.push({ opState: op.state, opMove: op.moveId, opAir: op.y > 0, dist: Math.abs(op.x - me.x) / FP, opX: op.x });
    if (this.history.length > this.p.reaction) this.history.shift();
    const seen = this.history[0]!;

    if (s.phase !== 'FIGHT' && s.phase !== 'FINISH') { this.plan = []; return 0; }
    if (this.plan.length) return this.plan.shift()!;
    if (this.holdFrames > 0) { this.holdFrames--; return this.hold; }
    if (this.cooldown > 0) this.cooldown--;

    const dist = Math.abs(op.x - me.x) / FP;
    const def = getFighter(me.charId);

    // finish the dizzy opponent
    if (s.phase === 'FINISH' && op.state === 'DIZZY') {
      const fin = def.finishers[Math.floor(this.rand() * def.finishers.length)]!;
      if (dist > fin.range - 30) return fwd;
      if (this.difficulty !== 'easy' && this.rand() < 0.6) {
        this.plan = fin.motion.map((t) => (t === 'F' ? fwd : t === 'B' ? back : t === 'D' ? Btn.DOWN : t === 'DF' ? Btn.DOWN | fwd : t === 'U' ? Btn.UP : 0));
        this.plan.push((this.plan[this.plan.length - 1] ?? 0) | fin.button, 0, 0);
        return this.plan.shift()!;
      }
      return Btn.LP;
    }

    // defend against what we "saw"
    const threat = (seen.opState === 'ATTACK' || seen.opState === 'SPECIAL') && seen.dist < 170;
    const projectileIncoming = s.projectiles.some((pr) => pr.owner !== me.slot && Math.abs(pr.x - me.x) / FP < 220);
    if ((threat || projectileIncoming) && this.rand() < this.p.blockChance) {
      const low = seen.opMove === 'sweep' || (seen.opMove === 'special2' && traits(op.charId).lowS2);
      const projHigh = projectileIncoming && !threat;
      if (projHigh && this.rand() < 0.5) return this.holdFor(Btn.DOWN, 18); // duck fireballs
      return this.holdFor(Btn.BLK | (low ? Btn.DOWN : 0), 14);
    }

    // anti-air: uppercut, or the Rising Flame reversal
    if (seen.opAir && seen.dist < 130 && this.rand() < this.p.antiAir) {
      this.plan = traits(me.charId).s3 === 'rise' && this.rand() < 0.5 ? [Btn.DOWN | Btn.SP, 0] : [Btn.DOWN, Btn.DOWN | Btn.HP, 0];
      return this.plan.shift()!;
    }

    if (this.cooldown > 0) return dist > 140 ? fwd : 0;

    const r = this.rand();
    if (dist > 280) {
      if (r < this.p.special && !me.projectileOut) { this.cooldown = 30; return this.press(Btn.SP); }
      if (r < this.p.special + 0.1) { this.cooldown = 20; return Btn.UP | fwd; }
      return this.holdFor(fwd, 10);
    }
    if (dist > 110) {
      if (r < this.p.special * 0.5) { this.cooldown = 40; return this.press(Btn.SP | fwd); } // dash
      if (traits(me.charId).s3 === 'spike' && dist > 130 && dist < 200 && r < this.p.special) { this.cooldown = 45; return this.press(Btn.SP | Btn.DOWN); } // ice spike
      if (r < this.p.aggression) return this.holdFor(fwd, 8);
      if (r < this.p.aggression + 0.1) { this.cooldown = 25; return Btn.UP | fwd; }
      return this.holdFor(back, 6);
    }
    // close range
    this.cooldown = this.difficulty === 'hard' ? 6 : this.difficulty === 'normal' ? 12 : 24;
    if (r < this.p.aggression) {
      const opts: InputBits[] = [Btn.LP, Btn.LK, Btn.HP, Btn.HK, Btn.DOWN | Btn.LK, Btn.DOWN | Btn.HP];
      if (dist < 70) opts.push(fwd | Btn.LP); // throw
      const pick = opts[Math.floor(this.rand() * opts.length)]!;
      if (this.difficulty !== 'easy' && this.rand() < (this.difficulty === 'hard' ? 0.5 : 0.25)) {
        // chain combo: LP → HP → HK (→ special on hard)
        this.plan = [Btn.LP, 0, 0, 0, 0, Btn.HP, 0, 0, 0, 0, 0, 0, 0, 0, Btn.HK, 0];
        if (this.difficulty === 'hard') this.plan.push(0, 0, 0, 0, 0, 0, 0, 0, 0, Btn.SP, 0);
        return this.plan.shift()!;
      }
      return this.press(pick);
    }
    if (r < this.p.aggression + 0.15) return this.holdFor(Btn.BLK, 12);
    return this.holdFor(back, 10);
  }

  private press(bits: InputBits): InputBits {
    this.plan = [0];
    return bits;
  }

  private holdFor(bits: InputBits, frames: number): InputBits {
    this.hold = bits;
    this.holdFrames = frames;
    return bits;
  }
}
