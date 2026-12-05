import Phaser from 'phaser';
import {
  activeHitboxOf, createMatch, FP, getFighter, hurtboxOf, INTRO_FIGHT_AT, STAGE_WIDTH, step,
  TICK_MS, worldBox, type GameEvent, type MatchConfig, type MatchState,
} from '@ak/shared';
import { sfx } from './audio/sfx';
import { Arena } from './render/arena';
import { Effects } from './render/effects';
import { FighterView, type AtlasInfo } from './render/fighterView';
import type { InputSource } from './session';
import { hud } from './ui/hud';

export const VIEW_W = 480;
export const VIEW_H = 270;
const SCALE = 0.5; // world px → screen px
const GROUND = 236;

export interface MatchHooks {
  onEnd?(s: MatchState): void;
  names?: [string, string];
  showHitboxes?: boolean;
}

/** One persistent Phaser scene: renders whatever match is running (demo, local, online, spectate). */
export class StageScene extends Phaser.Scene {
  state: MatchState | null = null;
  private source: InputSource | null = null;
  private hooks: MatchHooks = {};
  private views: FighterView[] = [];
  private arena!: Arena;
  private fx!: Effects;
  private projG!: Phaser.GameObjects.Graphics;
  private debugG!: Phaser.GameObjects.Graphics;
  private acc = 0;
  private camX = 0;
  private shake = 0;
  private tick = 0;
  private ended = false;
  paused = false;
  atlases: Record<string, AtlasInfo> = {};
  demo = false;
  private catchingUp = false;

  constructor() { super('stage'); }

  preload(): void {
    // optional sprite atlases (see ASSETS_GUIDE.md)
    this.load.json('fighterManifest', './assets/fighters/manifest.json');
  }

  create(): void {
    const man = this.cache.json.get('fighterManifest') as { fighters?: Record<string, Omit<AtlasInfo, 'key'>> } | undefined;
    const entries = Object.entries(man?.fighters ?? {});
    if (entries.length) {
      for (const [id] of entries) this.load.atlas(`atlas_${id}`, `./assets/fighters/${id}/atlas.png`, `./assets/fighters/${id}/atlas.json`);
      this.load.once('complete', () => {
        for (const [id, info] of entries) if (this.textures.exists(`atlas_${id}`)) this.atlases[id] = { ...info, key: `atlas_${id}` };
      });
      this.load.start();
    }
    this.arena = new Arena(this, VIEW_W, VIEW_H, GROUND, STAGE_WIDTH / FP * SCALE);
    this.fx = new Effects(this);
    this.projG = this.add.graphics().setDepth(15);
    this.debugG = this.add.graphics().setDepth(30);
    this.game.events.emit('stage-ready', this);
  }

  start(config: MatchConfig, source: InputSource, hooks: MatchHooks = {}, initial?: MatchState): void {
    this.source?.dispose?.();
    this.state = initial ?? createMatch(config);
    this.source = source;
    this.hooks = hooks;
    this.acc = 0;
    this.ended = false;
    this.paused = false;
    for (const v of this.views) v.destroy();
    this.views = this.state.fighters.map((f, i) => new FighterView(this, f.charId, this.atlases[f.charId] ?? null, 10 + i));
    hud.setNames(hooks.names ?? [getFighter(config.chars[0]).name, getFighter(config.chars[1]).name]);
  }

  fxBlood(on: boolean): void { if (this.fx) this.fx.blood = on; }

  stop(): void {
    this.source?.dispose?.();
    this.source = null;
  }

  override update(_t: number, delta: number): void {
    this.tick++;
    const s = this.state;
    if (s && this.source && !this.paused) {
      this.acc += Math.min(delta, 100);
      let steps = 0;
      // catch-up (late spectator / reconnect): replay buffered frames fast and silently
      const buffered = this.source.framesBuffered?.(s.frame + 1) ?? 0;
      this.catchingUp = buffered > 20;
      if (this.catchingUp) this.acc = Math.max(this.acc, TICK_MS * Math.min(buffered - 4, 90));
      const maxSteps = this.catchingUp ? 90 : 5;
      while (this.acc >= TICK_MS && steps < maxSteps) {
        if (!this.source.ready(s.frame + 1)) { this.acc = Math.min(this.acc, TICK_MS * 2); break; }
        const inputs = this.source.get(s.frame + 1, s);
        step(s, inputs);
        this.source.afterStep?.(s);
        this.handleEvents(s.events, s);
        this.acc -= TICK_MS;
        steps++;
      }
      if (s.phase === 'MATCH_END' && !this.ended) {
        this.ended = true;
        this.time.delayedCall(this.demo ? 1500 : 2200, () => this.hooks.onEnd?.(s));
      }
    }
    this.render();
  }

  private toScreen = (x: number, y: number) => ({ x: x * SCALE - this.camX, y: GROUND - y * SCALE });

  private render(): void {
    const s = this.state;
    if (!s) { this.arena.update(this.camX); return; }
    const [a, b] = s.fighters;
    const mid = (a.x + b.x) / 2 / FP * SCALE;
    const target = Phaser.Math.Clamp(mid - VIEW_W / 2, 0, STAGE_WIDTH / FP * SCALE - VIEW_W);
    this.camX += (target - this.camX) * 0.2;
    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake *= 0.85; if (this.shake < 0.5) this.shake = 0; }
    this.cameras.main.setScroll(-sx, -sy);
    this.arena.update(this.camX);

    // draw back-to-front: the attacker on top
    const order = a.state === 'ATTACK' || a.state === 'SPECIAL' ? [1, 0] : [0, 1];
    order.forEach((i, d) => { this.views[i]!.g.setDepth(10 + d); this.views[i]!.draw(s.fighters[i]!, this.toScreen, SCALE, this.tick); });

    // projectiles
    const g = this.projG;
    g.clear();
    for (const p of s.projectiles) {
      const owner = s.fighters[p.owner];
      const P = this.toScreen(p.x / FP, p.y / FP + 15);
      if (owner.charId === 'frost') {
        const r = 8 + Math.sin(this.tick / 2) * 1.5;
        g.fillStyle(0x6fd3ff, 0.35).fillCircle(P.x, P.y, r + 5);
        g.fillStyle(0xdff6ff, 1).fillPoints([
          new Phaser.Math.Vector2(P.x, P.y - r), new Phaser.Math.Vector2(P.x + r, P.y),
          new Phaser.Math.Vector2(P.x, P.y + r), new Phaser.Math.Vector2(P.x - r, P.y),
        ], true);
        if (this.tick % 3 === 0) this.fx.ice(P.x - p.facing * 6, P.y);
      } else {
        g.fillStyle(0xff5a10, 0.45).fillCircle(P.x, P.y, 12);
        g.fillStyle(0xffb030, 1).fillCircle(P.x, P.y, 8);
        g.fillStyle(0xfff2b0, 1).fillCircle(P.x + p.facing * 2, P.y, 4);
        this.fx.fire(P.x - p.facing * 8, P.y, 3);
      }
    }
    this.fx.update();

    // training hitbox overlay
    this.debugG.clear();
    if (this.hooks.showHitboxes) {
      for (const f of s.fighters) {
        const def = getFighter(f.charId);
        this.box(worldBox(f, def.pushbox), 0xffff00);
        const hb = hurtboxOf(f);
        if (hb) this.box(worldBox(f, hb), 0x3fa9ff);
        const at = activeHitboxOf(f);
        if (at) this.box(worldBox(f, at), 0xff3030, true);
      }
    }

    hud.update(s, this.source?.pingMs?.() ?? null, this.source?.waiting?.() ?? null);
  }

  private box(b: { l: number; r: number; b: number; t: number }, c: number, fill = false): void {
    const p1 = this.toScreen(b.l / FP, b.t / FP), p2 = this.toScreen(b.r / FP, b.b / FP);
    if (fill) this.debugG.fillStyle(c, 0.3).fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
    this.debugG.lineStyle(1, c, 1).strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
  }

  private handleEvents(events: GameEvent[], s: MatchState): void {
    const quiet = this.demo || this.catchingUp;
    for (const e of events) {
      switch (e.type) {
        case 'roundStart':
          if (!quiet) { hud.banner(`ROUND ${e.round}`, '', INTRO_FIGHT_AT * 16); sfx.play('roundStart', { text: `Round ${e.round}` }); }
          break;
        case 'fight':
          if (!quiet) { hud.banner('FIGHT!', '', 700); sfx.play('fight', { text: 'Fight!' }); }
          break;
        case 'hit': {
          const P = this.toScreen(s.fighters[e.attacker === 0 ? 1 : 0].x / FP, e.y / FP);
          const dir = s.fighters[e.attacker].facing;
          this.fx.spark(P.x, P.y, e.heavy);
          this.fx.bloodBurst(P.x, P.y, dir, e.heavy ? 14 : 5);
          this.views[e.attacker === 0 ? 1 : 0]!.hitFlash();
          this.shake = Math.max(this.shake, e.heavy ? 7 : 3);
          if (!quiet) sfx.play(e.heavy ? 'heavy' : 'hit');
          const def = s.fighters[e.attacker === 0 ? 1 : 0];
          if (def.frozen) { this.fx.ice(P.x, P.y); if (!quiet) sfx.play('ice'); }
          break;
        }
        case 'block': {
          const P = this.toScreen(e.x / FP, e.y / FP);
          this.fx.block(P.x, P.y);
          if (!quiet) sfx.play('block');
          break;
        }
        case 'throw': this.shake = 8; if (!quiet) sfx.play('throw'); break;
        case 'whiff': if (!quiet) sfx.play('whiff'); break;
        case 'jump': if (!quiet) sfx.play('jump'); break;
        case 'projectile':
          if (!quiet) sfx.play(s.fighters[e.slot].charId === 'frost' ? 'ice' : 'fire');
          break;
        case 'projectileClash': {
          const P = this.toScreen(e.x / FP, e.y / FP + 15);
          this.fx.spark(P.x, P.y, true);
          if (!quiet) sfx.play('clash');
          break;
        }
        case 'ko':
          this.shake = 10;
          if (!quiet) { hud.banner('K.O.', '', 1400, true); sfx.play('ko', { text: 'K.O.' }); }
          break;
        case 'timeUp': if (!quiet) hud.banner('TIME', '', 1200); break;
        case 'finishHim':
          if (!quiet) { hud.banner('FINISH IT!', '', 2500, true); sfx.play('finish', { text: 'Finish it!' }); }
          break;
        case 'fatality': {
          const f = s.fighters[e.slot];
          const o = s.fighters[e.slot === 0 ? 1 : 0];
          const P = this.toScreen(o.x / FP, 90);
          this.shake = 14;
          if (f.charId === 'frost') for (let i = 0; i < 4; i++) this.fx.ice(P.x, P.y - i * 10);
          else for (let i = 0; i < 30; i++) this.fx.fire(P.x + (Math.random() - 0.5) * 40, P.y + 40 - Math.random() * 80, 2);
          this.fx.bloodBurst(P.x, P.y, f.facing, 40);
          if (!quiet) { hud.banner(e.name.toUpperCase() + '!', 'FINISHER', 2600, true); sfx.play('finisher', { text: e.name + '!' }); }
          break;
        }
        case 'roundEnd':
          if (!quiet && e.winner !== 'draw' && s.phase !== 'MATCH_END') {
            const n = (this.hooks.names ?? s.fighters.map((x) => getFighter(x.charId).name))[e.winner];
            this.time.delayedCall(900, () => hud.banner(`${n} WINS`, '', 1400));
          }
          break;
        case 'matchEnd': {
          if (quiet) break;
          const names = this.hooks.names ?? s.fighters.map((x) => getFighter(x.charId).name);
          const w = e.winner === 'draw' ? 'DRAW' : `${names[e.winner]} WINS`;
          this.time.delayedCall(e.fatality ? 200 : 600, () => { hud.banner(w, e.fatality ? 'FLAWLESS STYLE' : '', 2000); sfx.play('win'); });
          break;
        }
      }
    }
    // landing dust after knockdown
    for (const f of s.fighters) if (f.state === 'KNOCKDOWN' && f.y === 0 && f.stateTimer === 39) {
      const P = this.toScreen(f.x / FP, 0);
      this.fx.dust(P.x, P.y);
    }
  }
}
