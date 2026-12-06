import {
  AIR_HIT_LAUNCH_VY, BLOCK_HITSTOP, DEFAULT_HITSTOP, FATALITY_FRAMES, FINISH_WINDOW, FP, FRICTION,
  GRAVITY, GROUND_Y, INPUT_BUFFER_FRAMES, INTRO_FIGHT_AT, INTRO_FRAMES, KNOCKDOWN_GROUND_FRAMES,
  MAX_SEPARATION, PREJUMP_FRAMES, WALK_ACCEL_DIV, PRESS_BUFFER_FRAMES, ROUND_END_FRAMES, ROUND_FRAMES, ROUNDS_TO_WIN, SPAWN_X,
  STAGE_WIDTH, WAKEUP_FRAMES, WALL_MARGIN,
} from './constants.js';
import { getFighter } from './fighters.config.js';
import {
  Btn, isBack, isDown, isFwd, isUp, matchMotion, PRESS_BUTTONS, relativeDir,
  type InputBits, type PressButton,
} from './input.js';
import type {
  Box, FighterDef, FighterState, FighterStateId, MatchConfig, MatchState, MoveData, MoveId,
  ProjectileState, Slot,
} from './types.js';

// ───────────────────────── creation ─────────────────────────

function createFighter(slot: Slot, charId: string): FighterState {
  const def = getFighter(charId);
  return {
    slot, charId,
    x: SPAWN_X[slot], y: GROUND_Y, vx: 0, vy: 0,
    facing: slot === 0 ? 1 : -1,
    state: 'IDLE', stateFrame: 0, stateTimer: 0,
    moveId: null, moveHasHit: false, hitConnected: false, blockLow: false, frozen: false,
    health: def.maxHealth, roundWins: 0,
    history: new Array(INPUT_BUFFER_FRAMES).fill(5),
    pressAge: PRESS_BUTTONS.map(() => 99),
    prevBits: 0,
    projectileOut: false,
    comboHits: 0,
    comboDamage: 0,
    juggle: 0,
    jumpDir: 0,
    cd: CD_MOVES.map(() => 0),
  };
}

export function createMatch(config: MatchConfig): MatchState {
  const s: MatchState = {
    frame: 0, phase: 'INTRO', phaseFrame: 0, round: 1, timer: ROUND_FRAMES, hitstop: 0,
    fighters: [createFighter(0, config.chars[0]), createFighter(1, config.chars[1])],
    projectiles: [], roundWinner: null, winner: null, fatality: false, finisher: null,
    rng: (config.seed ?? 12345) >>> 0, config: { ...config }, events: [],
  };
  if (config.skipIntro) s.phase = 'FIGHT';
  return s;
}

export function rematch(s: MatchState): MatchState {
  return createMatch({ ...s.config, skipIntro: false });
}

function resetRound(s: MatchState): void {
  for (const f of s.fighters) {
    const wins = f.roundWins;
    Object.assign(f, createFighter(f.slot, f.charId), { roundWins: wins });
  }
  s.projectiles = [];
  s.round++;
  s.timer = ROUND_FRAMES;
  s.hitstop = 0;
  s.roundWinner = null;
  setPhase(s, 'INTRO');
}

export function cloneState(s: MatchState): MatchState {
  return JSON.parse(JSON.stringify(s)) as MatchState; // state is pure JSON by design
}

/** FNV-1a over the canonical JSON of the state (events excluded). For desync detection. */
export function hashState(s: MatchState): number {
  const { events: _e, ...rest } = s;
  const str = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic LCG; the only randomness source allowed in the simulation. */
export function nextRandom(s: MatchState): number {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng;
}

// ───────────────────────── helpers ─────────────────────────

const ACTIONABLE: ReadonlySet<FighterStateId> = new Set(['IDLE', 'WALK_FWD', 'WALK_BACK', 'CROUCH', 'BLOCK_HIGH', 'BLOCK_LOW']);
const UNHITTABLE: ReadonlySet<FighterStateId> = new Set(['KNOCKDOWN', 'WAKEUP', 'KO', 'FATALITY', 'VICTORY']);
export const MAX_JUGGLE = 2;
const UNTHROWABLE: ReadonlySet<FighterStateId> = new Set(['HITSTUN', 'BLOCKSTUN', 'KNOCKDOWN', 'WAKEUP', 'JUMP', 'KO', 'DIZZY', 'FATALITY', 'VICTORY']);

function setState(f: FighterState, st: FighterStateId, timer = 0): void {
  if (f.state !== st) f.stateFrame = 0;
  if (st === 'IDLE' || st === 'WAKEUP' || ACTIONABLE.has(st)) { f.comboHits = 0; f.comboDamage = 0; }
  if (st !== 'KNOCKDOWN') f.juggle = 0;
  f.state = st;
  f.stateTimer = timer;
  if (st !== 'ATTACK' && st !== 'SPECIAL') {
    f.moveId = null;
    f.moveHasHit = false;
    f.hitConnected = false;
  }
  if (st !== 'HITSTUN') f.frozen = false;
}

function setPhase(s: MatchState, p: MatchState['phase']): void {
  s.phase = p;
  s.phaseFrame = 0;
}

const airborne = (f: FighterState) => f.y > GROUND_Y;
const moveOf = (f: FighterState): MoveData | null => (f.moveId ? getFighter(f.charId).moves[f.moveId] : null);
const moveTotal = (m: MoveData) => m.startupFrames + m.activeFrames + m.recoveryFrames;
function isActive(f: FighterState, m: MoveData): boolean {
  return f.stateFrame >= m.startupFrames && f.stateFrame < m.startupFrames + m.activeFrames;
}

interface AABB { l: number; r: number; b: number; t: number }
/** Box (px, facing-right) → world AABB in FP. */
export function worldBox(f: { x: number; y: number; facing: 1 | -1 }, b: Box): AABB {
  const x1 = f.facing === 1 ? b.x : -(b.x + b.w);
  return { l: f.x + x1 * FP, r: f.x + (x1 + b.w) * FP, b: f.y + b.y * FP, t: f.y + (b.y + b.h) * FP };
}
const overlap = (a: AABB, b: AABB) => a.l < b.r && a.r > b.l && a.b < b.t && a.t > b.b;

export function hurtboxOf(f: FighterState): Box | null {
  const def = getFighter(f.charId);
  // juggle: a launched fighter can be re-hit in the air a limited number of times
  if (f.state === 'KNOCKDOWN' && airborne(f) && f.vy < 900 && f.juggle < MAX_JUGGLE) return def.hurtbox.air;
  if (UNHITTABLE.has(f.state)) return null;
  const mv = moveOf(f);
  if (mv?.invulnFrames && (f.state === 'ATTACK' || f.state === 'SPECIAL') && f.stateFrame < mv.invulnFrames) return null;
  if (airborne(f)) return def.hurtbox.air;
  if (f.state === 'CROUCH' || f.state === 'BLOCK_LOW' || (f.state === 'BLOCKSTUN' && f.blockLow)) return def.hurtbox.crouch;
  if (f.state === 'ATTACK' && f.moveId === 'sweep') return def.hurtbox.crouch;
  return def.hurtbox.stand;
}

export function activeHitboxOf(f: FighterState): Box | null {
  const m = moveOf(f);
  if (!m || !m.hitbox || f.moveHasHit || !isActive(f, m)) return null;
  return m.hitbox;
}

function consumePress(f: FighterState, btn: PressButton): boolean {
  const i = PRESS_BUTTONS.indexOf(btn);
  if (f.pressAge[i]! <= PRESS_BUFFER_FRAMES) {
    f.pressAge[i] = 99;
    return true;
  }
  return false;
}
const hasPress = (f: FighterState, btn: PressButton) => f.pressAge[PRESS_BUTTONS.indexOf(btn)]! <= PRESS_BUFFER_FRAMES;
const curDir = (f: FighterState) => f.history[f.history.length - 1]!;

export const CD_MOVES: MoveId[] = ['hp', 'hk', 'uppercut', 'sweep', 'special1', 'special2', 'special3'];
export const DEFAULT_COOLDOWN: Partial<Record<MoveId, number>> = { hk: 40, uppercut: 60, sweep: 45, special1: 90, special2: 120, special3: 150 };
export function cooldownOf(def: FighterDef, id: MoveId): number {
  return def.moves[id].cooldown ?? DEFAULT_COOLDOWN[id] ?? 0;
}
function ready(f: FighterState, id: MoveId): boolean {
  const i = CD_MOVES.indexOf(id);
  return i < 0 || f.cd[i]! <= 0;
}

function startMove(s: MatchState, f: FighterState, id: MoveId): void {
  const ci = CD_MOVES.indexOf(id);
  if (ci >= 0) f.cd[ci] = cooldownOf(getFighter(f.charId), id);
  const isSpecial = id === 'special1' || id === 'special2' || id === 'special3';
  setState(f, isSpecial ? 'SPECIAL' : 'ATTACK');
  f.stateFrame = 0;
  f.moveId = id;
  f.moveHasHit = false;
  f.hitConnected = false;
  if (!airborne(f)) f.vx = 0;
}

function canStartSpecial(f: FighterState, id: MoveId, def: FighterDef): boolean {
  const m = def.moves[id];
  return !(m.projectile && f.projectileOut) && ready(f, id);
}

/** Returns the special/fatality move requested this frame, consuming the button press. */
function readSpecial(f: FighterState, def: FighterDef): MoveId | null {
  // classic motions first, longest motion wins
  const sorted = [...def.specials].sort((a, b) => b.motion.length - a.motion.length);
  for (const sp of sorted) {
    if (hasPress(f, sp.button) && matchMotion(f.history, sp.motion) && canStartSpecial(f, sp.move, def)) {
      consumePress(f, sp.button);
      return sp.move;
    }
  }
  // mobile 1-button special: SP = special1, SP + forward = special2
  if (hasPress(f, Btn.SP)) {
    const d = curDir(f);
    const id: MoveId = isDown(d) ? 'special3' : isFwd(d) ? 'special2' : 'special1';
    if (canStartSpecial(f, id, def)) {
      consumePress(f, Btn.SP);
      return id;
    }
  }
  return null;
}

// ───────────────────────── per-fighter update ─────────────────────────

function recordInput(f: FighterState, bits: InputBits, age: boolean): void {
  f.history.push(relativeDir(bits, f.facing));
  if (f.history.length > INPUT_BUFFER_FRAMES) f.history.shift();
  const edges = bits & ~f.prevBits;
  for (let i = 0; i < PRESS_BUTTONS.length; i++) {
    if (edges & PRESS_BUTTONS[i]!) f.pressAge[i] = 0;
    else if (age && f.pressAge[i]! < 99) f.pressAge[i]!++;
  }
  f.prevBits = bits;
}

function updateFacing(f: FighterState, o: FighterState): void {
  if (airborne(f)) return;
  if (!ACTIONABLE.has(f.state) && f.state !== 'DIZZY' && f.state !== 'VICTORY') return;
  if (o.x !== f.x) f.facing = o.x > f.x ? 1 : -1;
}

function tryFatality(s: MatchState, f: FighterState, o: FighterState, def: FighterDef): boolean {
  if (s.phase !== 'FINISH' || o.state !== 'DIZZY' || airborne(f)) return false;
  const dist = Math.abs(o.x - f.x);
  const fat = [...def.finishers].sort((a, b) => b.motion.length - a.motion.length)
    .find((x) => hasPress(f, x.button) && matchMotion(f.history, x.motion) && dist <= x.range * FP);
  if (!fat) return false;
  consumePress(f, fat.button);
  setState(f, 'FATALITY');
  f.vx = 0;
  setState(o, 'KO');
  s.fatality = true;
  s.finisher = { slot: f.slot, kind: fat.kind, name: fat.name, ...(fat.object ? { object: fat.object } : {}) };
  f.roundWins++;
  s.winner = f.slot;
  s.projectiles = [];
  setPhase(s, 'FATALITY');
  s.events.push({ type: 'fatality', slot: f.slot, name: fat.name, kind: fat.kind, ...(fat.object ? { object: fat.object } : {}) });
  return true;
}

function actionable(s: MatchState, f: FighterState, o: FighterState, bits: InputBits): void {
  const def = getFighter(f.charId);
  const d = curDir(f);

  if (tryFatality(s, f, o, def)) return;

  const sp = readSpecial(f, def);
  if (sp) return startMove(s, f, sp);

  // throw: forward + LP at close range (resolved on active frame)
  if (isFwd(d) && hasPress(f, Btn.LP) && Math.abs(o.x - f.x) <= def.moves.throw.throwRange! * FP) {
    consumePress(f, Btn.LP);
    return startMove(s, f, 'throw');
  }

  if (isUp(d)) {
    // pre-jump squat: direction is decided now, take-off happens after PREJUMP_FRAMES
    setState(f, 'JUMP', PREJUMP_FRAMES);
    f.jumpDir = isFwd(d) ? 1 : isBack(d) ? -1 : 0;
    f.vx = 0;
    return;
  }

  const normal: [PressButton, MoveId][] = [[Btn.HP, isDown(d) ? 'uppercut' : 'hp'], [Btn.LK, isDown(d) ? 'sweep' : 'lk'], [Btn.LP, 'lp'], [Btn.HK, 'hk']];
  for (const [btn, id] of normal) {
    if (hasPress(f, btn) && ready(f, id)) { consumePress(f, btn); return startMove(s, f, id); }
  }

  if (bits & Btn.BLK) {
    f.blockLow = isDown(d);
    setState(f, f.blockLow ? 'BLOCK_LOW' : 'BLOCK_HIGH');
    f.vx = 0;
    return;
  }
  if (isDown(d)) { setState(f, 'CROUCH'); f.vx = 0; return; }
  if (isFwd(d)) { setState(f, 'WALK_FWD'); f.vx += Math.trunc((def.walkFwd * f.facing - f.vx) / WALK_ACCEL_DIV); return; }
  if (isBack(d)) { setState(f, 'WALK_BACK'); f.vx += Math.trunc((-def.walkBack * f.facing - f.vx) / WALK_ACCEL_DIV); return; }
  setState(f, 'IDLE');
}

function updateFighter(s: MatchState, f: FighterState, o: FighterState, bits: InputBits, controllable: boolean): void {
  const def = getFighter(f.charId);
  for (let i = 0; i < f.cd.length; i++) if (f.cd[i]! > 0) f.cd[i]!--;
  const st = f.state;

  if (ACTIONABLE.has(st)) {
    if (controllable) actionable(s, f, o, bits);
    else if (st !== 'IDLE') setState(f, 'IDLE');
  } else if (st === 'JUMP' && f.stateTimer > 0) {
    // squat → take-off
    if (--f.stateTimer === 0) {
      f.vy = def.jumpVy;
      f.vx = f.jumpDir * def.jumpVx * f.facing;
      f.y += f.vy;
      s.events.push({ type: 'jump', slot: f.slot });
    }
  } else if (st === 'JUMP') {
    if (controllable && (consumePress(f, Btn.HK) || consumePress(f, Btn.LK) || consumePress(f, Btn.HP) || consumePress(f, Btn.LP))) {
      startMove(s, f, 'jumpKick');
    }
  } else if (st === 'ATTACK' || st === 'SPECIAL') {
    const m = moveOf(f)!;
    // cancels on hit/block confirm
    if (controllable && f.hitConnected && m.cancelableInto.length) {
      const sp = readSpecial(f, def);
      if (sp && m.cancelableInto.includes(sp)) { startMove(s, f, sp); return finishUpdate(s, f, def); }
      const down = isDown(curDir(f));
      const chain: [PressButton, MoveId][] = [[Btn.HP, down ? 'uppercut' : 'hp'], [Btn.LK, down ? 'sweep' : 'lk'], [Btn.LP, 'lp'], [Btn.HK, 'hk']];
      for (const [btn, id] of chain) {
        if (m.cancelableInto.includes(id) && hasPress(f, btn) && ready(f, id)) { consumePress(f, btn); startMove(s, f, id); return finishUpdate(s, f, def); }
      }
    }
    if (m.dash) f.vx = isActive(f, m) ? m.dash.speed * f.facing : 0;
    if (m.projectile && f.stateFrame === m.startupFrames) spawnProjectile(s, f, m);
    if (m.throwRange && f.stateFrame === m.startupFrames) resolveThrow(s, f, o, m);
    if (m.rise && f.stateFrame === m.startupFrames) { f.vy = m.rise; f.y = Math.max(f.y, GROUND_Y + 1); f.vx = 450 * f.facing; }
    if (f.state === 'ATTACK' || f.state === 'SPECIAL') {
      if (f.moveId === 'jumpKick' || (m.rise && airborne(f))) {
        // stays in the move until landing
      } else if (f.stateFrame + 1 >= moveTotal(m)) {
        if (!f.moveHasHit && m.hitbox) s.events.push({ type: 'whiff', slot: f.slot, moveId: f.moveId! });
        setState(f, 'IDLE');
      }
    }
  } else if (st === 'HITSTUN' || st === 'BLOCKSTUN') {
    if (--f.stateTimer <= 0) setState(f, 'IDLE');
  } else if (st === 'KNOCKDOWN') {
    if (!airborne(f) && f.vy === 0 && --f.stateTimer <= 0) setState(f, 'WAKEUP', WAKEUP_FRAMES);
  } else if (st === 'WAKEUP') {
    if (--f.stateTimer <= 0) setState(f, 'IDLE');
  }

  finishUpdate(s, f, def);
}

function finishUpdate(s: MatchState, f: FighterState, def: FighterDef): void {
  // physics
  f.x += f.vx;
  if (airborne(f) || f.vy > 0) {
    f.y += f.vy;
    f.vy -= GRAVITY;
    if (f.y <= GROUND_Y) land(s, f, def);
  }
  const walking = f.state === 'WALK_FWD' || f.state === 'WALK_BACK';
  const dashing = (f.state === 'ATTACK' || f.state === 'SPECIAL') && !!moveOf(f)?.dash;
  if (!airborne(f) && !walking && !dashing && f.vx !== 0) {
    f.vx = Math.abs(f.vx) <= FRICTION ? 0 : f.vx - Math.sign(f.vx) * FRICTION;
  }
  f.x = Math.max(0, Math.min(STAGE_WIDTH, f.x));
  f.stateFrame++;
}

function land(s: MatchState, f: FighterState, _def: FighterDef): void {
  f.y = GROUND_Y;
  f.vy = 0;
  if (f.state === 'KNOCKDOWN') {
    f.vx = 0;
    f.stateTimer = KNOCKDOWN_GROUND_FRAMES;
  } else if (f.state === 'JUMP' || (f.state === 'ATTACK' && f.moveId === 'jumpKick') || ((f.state === 'SPECIAL') && moveOf(f)?.rise)) {
    setState(f, 'IDLE');
    f.vx = 0;
  } else if (f.state === 'HITSTUN') {
    f.vx = 0;
  }
}

// ───────────────────────── projectiles / throws ─────────────────────────

function spawnProjectile(s: MatchState, f: FighterState, m: MoveData): void {
  const p = m.projectile!;
  const bx = f.facing === 1 ? p.box.x : -p.box.x;
  s.projectiles.push({
    owner: f.slot, moveId: f.moveId!, facing: f.facing,
    x: f.x + bx * FP, y: f.y + p.box.y * FP, vx: p.speed * f.facing, framesLeft: p.lifetime,
  });
  f.projectileOut = true;
  s.events.push({ type: 'projectile', slot: f.slot, moveId: f.moveId! });
}

function projectileBox(s: MatchState, p: ProjectileState): AABB {
  const m = getFighter(s.fighters[p.owner].charId).moves[p.moveId];
  const b = m.projectile!.box;
  return { l: p.x - (b.w / 2) * FP, r: p.x + (b.w / 2) * FP, b: p.y, t: p.y + b.h * FP };
}

function resolveThrow(s: MatchState, f: FighterState, o: FighterState, m: MoveData): void {
  const inRange = Math.abs(o.x - f.x) <= m.throwRange! * FP;
  if (!inRange || airborne(o) || UNTHROWABLE.has(o.state)) {
    s.events.push({ type: 'whiff', slot: f.slot, moveId: 'throw' });
    return;
  }
  f.moveHasHit = true;
  f.hitConnected = true;
  o.health = Math.max(0, o.health - m.damage);
  setState(o, 'KNOCKDOWN');
  // toss over the shoulder
  o.x = Math.max(0, Math.min(STAGE_WIDTH, f.x - f.facing * 80 * FP));
  o.vx = -f.facing * 200;
  o.vy = 1000;
  o.y = GROUND_Y + 1;
  s.hitstop = Math.max(s.hitstop, 8);
  s.events.push({ type: 'throw', attacker: f.slot });
}

// ───────────────────────── hit resolution ─────────────────────────

interface PendingHit { attacker: Slot; move: MoveData; fromX: number; projectile: boolean; hy: number }

function applyHit(s: MatchState, h: PendingHit): void {
  const a = s.fighters[h.attacker];
  const d = s.fighters[h.attacker === 0 ? 1 : 0];
  const m = h.move;
  const dir: 1 | -1 = d.x >= h.fromX ? 1 : -1;
  const blocking = d.state === 'BLOCK_HIGH' || d.state === 'BLOCK_LOW' || d.state === 'BLOCKSTUN';
  const low = d.state === 'BLOCK_LOW' || (d.state === 'BLOCKSTUN' && d.blockLow);
  const levelOk = m.hitLevel === 'MID' || (m.hitLevel === 'HIGH' && !low) || (m.hitLevel === 'LOW' && low);
  if (!h.projectile) a.hitConnected = true;

  if (blocking && levelOk && !m.unblockable && !airborne(d)) {
    d.health = Math.max(0, d.health - m.chipDamage);
    d.blockLow = low;
    setState(d, 'BLOCKSTUN', m.blockstun);
    d.blockLow = low;
    pushback(a, d, dir, (m.knockback * 2) / 3, h.projectile);
    s.hitstop = Math.max(s.hitstop, BLOCK_HITSTOP);
    s.events.push({ type: 'block', attacker: h.attacker, x: d.x, y: h.hy });
    return;
  }

  // combo: hits landed while the defender is still reeling
  const reeling = d.state === 'HITSTUN' || (d.state === 'KNOCKDOWN' && airborne(d));
  d.comboHits = reeling ? d.comboHits + 1 : 1;
  const juggled = d.state === 'KNOCKDOWN' && airborne(d);
  const scale = Math.max(50, 100 - (d.comboHits - 1) * 10) * (juggled ? 0.7 : 1);
  const dmg = Math.max(1, Math.round((m.damage * scale) / 100));
  d.comboDamage = reeling ? d.comboDamage + dmg : dmg;
  d.health = Math.max(0, d.health - dmg);
  if (d.comboHits >= 2) s.events.push({ type: 'combo', attacker: h.attacker, hits: d.comboHits, damage: d.comboDamage });
  if (juggled) {
    d.juggle++;
    d.vy = Math.max(d.vy, 1100);
    d.vx = 250 * dir;
    s.hitstop = Math.max(s.hitstop, m.hitstop ?? DEFAULT_HITSTOP);
    s.events.push({ type: 'juggle', attacker: h.attacker });
    s.events.push({ type: 'hit', attacker: h.attacker, damage: dmg, x: d.x, y: h.hy, level: m.hitLevel, heavy: true });
    return;
  }
  if (d.moveId && moveOf(d)?.projectile && d.stateFrame < (moveOf(d)?.startupFrames ?? 0)) d.projectileOut = false; // interrupted before spawn
  const freeze = m.projectile?.freezeFrames;
  if (m.knockdown || airborne(d)) {
    setState(d, 'KNOCKDOWN');
    const l = m.launch ?? { vx: 300, vy: AIR_HIT_LAUNCH_VY };
    d.vx = l.vx * dir;
    d.vy = l.vy;
    d.y = Math.max(d.y, GROUND_Y + 1);
  } else if (freeze) {
    setState(d, 'HITSTUN', freeze);
    d.frozen = true;
    d.vx = 0;
  } else {
    setState(d, 'HITSTUN', m.hitstun);
    pushback(a, d, dir, m.knockback, h.projectile);
  }
  s.hitstop = Math.max(s.hitstop, m.hitstop ?? DEFAULT_HITSTOP);
  s.events.push({ type: 'hit', attacker: h.attacker, damage: dmg, x: d.x, y: h.hy, level: m.hitLevel, heavy: m.damage >= 90 });
}

/** Knockback on defender; if defender is cornered, the attacker gets pushed instead. */
function pushback(a: FighterState, d: FighterState, dir: 1 | -1, kb: number, projectile: boolean): void {
  const cornered = (dir === 1 && d.x >= STAGE_WIDTH - WALL_MARGIN) || (dir === -1 && d.x <= WALL_MARGIN);
  if (cornered && !projectile) {
    d.vx = 0;
    if (!airborne(a)) a.vx = -dir * kb;
  } else {
    d.vx = dir * kb;
  }
}

function collectHits(s: MatchState): PendingHit[] {
  const hits: PendingHit[] = [];
  const [f0, f1] = s.fighters;
  for (const [a, d] of [[f0, f1], [f1, f0]] as const) {
    const hb = activeHitboxOf(a);
    const hurt = hurtboxOf(d);
    if (!hb || !hurt) continue;
    const A = worldBox(a, hb);
    if (overlap(A, worldBox(d, hurt))) {
      a.moveHasHit = true;
      hits.push({ attacker: a.slot, move: moveOf(a)!, fromX: a.x, projectile: false, hy: Math.max(A.b, d.y) });
    }
  }
  return hits;
}

function updateProjectiles(s: MatchState, hits: PendingHit[]): void {
  const alive: ProjectileState[] = [];
  for (const p of s.projectiles) {
    p.x += p.vx;
    p.framesLeft--;
  }
  // clash
  const dead = new Set<ProjectileState>();
  for (let i = 0; i < s.projectiles.length; i++) {
    for (let j = i + 1; j < s.projectiles.length; j++) {
      const p = s.projectiles[i]!, q = s.projectiles[j]!;
      if (p.owner !== q.owner && overlap(projectileBox(s, p), projectileBox(s, q))) {
        dead.add(p); dead.add(q);
        s.events.push({ type: 'projectileClash', x: (p.x + q.x) >> 1, y: p.y });
      }
    }
  }
  for (const p of s.projectiles) {
    if (dead.has(p)) continue;
    if (p.framesLeft <= 0 || p.x < 0 || p.x > STAGE_WIDTH) { dead.add(p); continue; }
    const d = s.fighters[p.owner === 0 ? 1 : 0];
    const hurt = hurtboxOf(d);
    if (hurt && overlap(projectileBox(s, p), worldBox(d, hurt))) {
      dead.add(p);
      const m = getFighter(s.fighters[p.owner].charId).moves[p.moveId];
      hits.push({ attacker: p.owner, move: m, fromX: p.x - p.vx, projectile: true, hy: p.y });
    }
  }
  for (const p of s.projectiles) {
    if (dead.has(p)) s.fighters[p.owner].projectileOut = false;
    else alive.push(p);
  }
  s.projectiles = alive;
}

// ───────────────────────── spacing ─────────────────────────

function resolveSpacing(s: MatchState, prevX: [number, number]): void {
  const [a, b] = s.fighters;
  // max separation: undo the outward movement of whoever moved away
  const sep = Math.abs(a.x - b.x);
  if (sep > MAX_SEPARATION) {
    const excess = sep - MAX_SEPARATION;
    const left = a.x < b.x ? a : b, right = left === a ? b : a;
    const lOut = Math.max(0, prevX[left.slot] - left.x);
    const rOut = Math.max(0, right.x - prevX[right.slot]);
    const tot = lOut + rOut || 1;
    left.x += Math.round((excess * lOut) / tot);
    right.x -= excess - Math.round((excess * lOut) / tot);
  }
  // pushboxes
  const pa = worldBox(a, getFighter(a.charId).pushbox);
  const pb = worldBox(b, getFighter(b.charId).pushbox);
  if (overlap(pa, pb) && !UNHITTABLE.has(a.state) && !UNHITTABLE.has(b.state)) {
    const pen = Math.min(pa.r - pb.l, pb.r - pa.l);
    const aLeft = a.x < b.x || (a.x === b.x && a.slot === 0);
    let push = pen >> 1;
    const l = aLeft ? a : b, r = aLeft ? b : a;
    l.x -= push;
    r.x += pen - push;
    // wall: shift the remainder onto the other fighter
    if (l.x < 0) { r.x -= l.x; l.x = 0; }
    if (r.x > STAGE_WIDTH) { l.x -= r.x - STAGE_WIDTH; r.x = STAGE_WIDTH; }
    push = 0;
  }
}

// ───────────────────────── match flow ─────────────────────────

function onKO(s: MatchState, hits: PendingHit[]): void {
  const [a, b] = s.fighters;
  if (s.phase === 'FINISH') {
    // any fresh hit on the dizzy loser ends it without fatality
    const h = hits[0];
    if (h) finishMatch(s, s.fighters[h.attacker], s.fighters[h.attacker === 0 ? 1 : 0]);
    return;
  }
  const aDead = a.health <= 0, bDead = b.health <= 0;
  if (!aDead && !bDead) return;
  if (s.phase !== 'FIGHT') return;

  if (aDead && bDead) {
    a.roundWins++; b.roundWins++;
    setState(a, 'KO'); setState(b, 'KO');
    s.events.push({ type: 'ko', loser: 'both' });
    endRound(s, 'draw');
    return;
  }
  const loser = aDead ? a : b, winner = loser === a ? b : a;
  s.events.push({ type: 'ko', loser: loser.slot });
  if (winner.roundWins + 1 >= ROUNDS_TO_WIN) {
    setState(loser, 'DIZZY');
    loser.health = 0;
    s.projectiles = [];
    for (const f of s.fighters) f.projectileOut = false;
    setPhase(s, 'FINISH');
    s.events.push({ type: 'finishHim', loser: loser.slot });
  } else {
    winner.roundWins++;
    setState(loser, 'KO');
    setState(winner, 'VICTORY');
    endRound(s, winner.slot);
  }
}

function finishMatch(s: MatchState, winner: FighterState, loser: FighterState): void {
  setState(loser, 'KO');
  setState(winner, 'VICTORY');
  winner.roundWins++;
  s.winner = winner.slot;
  s.roundWinner = winner.slot;
  setPhase(s, 'MATCH_END');
  s.events.push({ type: 'roundEnd', winner: winner.slot });
  s.events.push({ type: 'matchEnd', winner: winner.slot, fatality: false });
}

function endRound(s: MatchState, winner: Slot | 'draw'): void {
  s.roundWinner = winner;
  s.projectiles = [];
  setPhase(s, 'ROUND_END');
  s.events.push({ type: 'roundEnd', winner });
}

function onTimeUp(s: MatchState): void {
  const [a, b] = s.fighters;
  s.events.push({ type: 'timeUp' });
  if (a.health === b.health) {
    a.roundWins++; b.roundWins++;
    endRound(s, 'draw');
  } else {
    const winner = a.health > b.health ? a : b, loser = winner === a ? b : a;
    winner.roundWins++;
    setState(winner, 'VICTORY');
    setState(loser, 'IDLE');
    endRound(s, winner.slot);
  }
}

function afterRoundEnd(s: MatchState): void {
  const [a, b] = s.fighters;
  const aWon = a.roundWins >= ROUNDS_TO_WIN, bWon = b.roundWins >= ROUNDS_TO_WIN;
  if (aWon || bWon) {
    s.winner = aWon && bWon ? 'draw' : aWon ? 0 : 1;
    setPhase(s, 'MATCH_END');
    s.events.push({ type: 'matchEnd', winner: s.winner, fatality: false });
  } else {
    resetRound(s);
  }
}

// ───────────────────────── main tick ─────────────────────────

/** Advances the simulation exactly one 60 Hz frame. Mutates `s`. */
export function step(s: MatchState, inputs: readonly [InputBits, InputBits]): MatchState {
  s.frame++;
  s.events = [];
  const [f0, f1] = s.fighters;

  // inputs are always recorded so motions/presses buffer through hitstop
  // presses don't age during hitstop, so cancels input during freeze frames still come out
  recordInput(f0, inputs[0], s.hitstop === 0);
  recordInput(f1, inputs[1], s.hitstop === 0);

  if (s.phase === 'INTRO') {
    if (s.phaseFrame === 0) s.events.push({ type: 'roundStart', round: s.round });
    if (s.phaseFrame === INTRO_FIGHT_AT) s.events.push({ type: 'fight' });
  }

  if (s.hitstop > 0) {
    s.hitstop--;
    return s;
  }

  const fighting = s.phase === 'FIGHT' || s.phase === 'FINISH';
  const prevX: [number, number] = [f0.x, f1.x];
  updateFacing(f0, f1);
  updateFacing(f1, f0);
  const control0 = fighting && f0.state !== 'DIZZY';
  const control1 = fighting && f1.state !== 'DIZZY';
  updateFighter(s, f0, f1, inputs[0], control0);
  updateFighter(s, f1, f0, inputs[1], control1);

  const sp: MatchState['phase'] = s.phase;
  if (sp === 'FIGHT' || sp === 'FINISH') {
    const hits = collectHits(s);
    updateProjectiles(s, hits);
    for (const h of hits) applyHit(s, h); // simultaneous → trades
    resolveSpacing(s, prevX);
    onKO(s, hits);
  } else {
    updateProjectiles(s, []);
    resolveSpacing(s, prevX);
  }

  s.phaseFrame++;
  switch (s.phase) {
    case 'INTRO':
      if (s.phaseFrame >= INTRO_FRAMES) setPhase(s, 'FIGHT');
      break;
    case 'FIGHT':
      if (s.phaseFrame > 0 && --s.timer <= 0) { s.timer = 0; onTimeUp(s); }
      break;
    case 'FINISH':
      if (s.phaseFrame >= FINISH_WINDOW) {
        const loser = f0.state === 'DIZZY' ? f0 : f1;
        finishMatch(s, loser === f0 ? f1 : f0, loser);
      }
      break;
    case 'FATALITY':
      if (s.phaseFrame >= FATALITY_FRAMES) {
        setPhase(s, 'MATCH_END');
        s.roundWinner = s.winner;
        s.events.push({ type: 'matchEnd', winner: s.winner!, fatality: true });
      }
      break;
    case 'ROUND_END':
      if (s.phaseFrame >= ROUND_END_FRAMES) afterRoundEnd(s);
      break;
    case 'MATCH_END':
      break;
  }
  return s;
}
