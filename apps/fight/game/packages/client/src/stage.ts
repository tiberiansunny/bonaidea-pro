import Phaser from 'phaser';
import {
  activeHitboxOf, createMatch, FP, getFighter, hurtboxOf, INTRO_FIGHT_AT, STAGE_WIDTH, step,
  TICK_MS, worldBox, type GameEvent, type MatchConfig, type MatchState,
} from '@ak/shared';
import { sfx } from './audio/sfx';
import { Arena } from './render/arena';
import { Effects } from './render/effects';
import { CUT_RIGS, FighterView, type AtlasInfo } from './render/fighterView';
import { traits, type ProjStyle } from './chars';
import { skillWorld } from './render/skills';
import type { InputSource } from './session';
import { hud } from './ui/hud';
import { quip, type QuipKey } from './ui/quips';
const QUIP_OBJ = { toolbox: 1, bookcase: 1, crate: 1, pallet: 1, stamp: 1, bucket: 1, grenade: 1, pot: 1, turnstile: 1 };

export const VIEW_W = 960;
export const VIEW_H = 540;
const SCALE = 1; // world px → screen px
const GROUND = 470;

export interface MatchHooks {
  onEnd?(s: MatchState): void;
  names?: [string, string];
  showHitboxes?: boolean;
  faces?: [string | null, string | null]; // data URLs of players' stylised faces
}

/** One persistent Phaser scene: renders whatever match is running (demo, local, online, spectate). */
export const STAGES = ['temple', 'atb', 'shop', 'library', 'outpost', 'tcc', 'factory'];
export const STAGE_NAMES: Record<string, string> = { temple: 'Храм', atb: 'АТБ', shop: 'Продукти', library: 'Бібліотека', outpost: 'Форпост', tcc: 'ТЦК', factory: 'Цех' };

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
  private flashG!: Phaser.GameObjects.Graphics;
  private flashA = 0;
  private slowmo = 0;
  private baseZoom = 1;
  private zoom = 1; // cinematic boost (KO / finisher / heavy hits)
  private zoomTarget = 1;
  private zoomHold = 0;
  private focus = { x: VIEW_W / 2, y: VIEW_H / 2 };
  private firstHit = false;
  private whiffRun = [0, 0];
  private lowSaid = [false, false];
  private finFx = -1;
  private backdrop: Phaser.GameObjects.Image | null = null;
  private skillG!: Phaser.GameObjects.Graphics;
  private skillOnce = new Map<string, { run: string; keys: Set<string> }>();
  stageId = 'temple';

  constructor() { super('stage'); }

  preload(): void {
    // optional sprite atlases (see ASSETS_GUIDE.md)
    this.load.json('fighterManifest', './assets/fighters/manifest.json');
    // cut-out atlases and stage backdrops are loaded on demand per match (see prepare)
  }

  /** Load whatever this match needs (fighter atlases, stage backdrop). Resolves immediately when cached. */
  prepare(chars: readonly string[], stageId: string): Promise<boolean> {
    const hd = this.registry.get('gfx') !== 'retro';
    let n = 0;
    if (hd) for (const id of new Set(chars)) {
      const key = `cut_${id}`;
      if (!this.textures.exists(key) && CUT_RIGS[id]) { this.load.atlas(key, `./assets/cut/${key}.png`, `./assets/cut/${key}.json`); n++; }
    }
    if (stageId !== 'temple' && !this.textures.exists(`stage_${stageId}`)) { this.load.image(`stage_${stageId}`, `./assets/stages/${stageId}.webp`); n++; }
    if (!n) return Promise.resolve(false);
    return new Promise((res) => { this.load.once('complete', () => res(true)); this.load.start(); });
  }

  pickStage(config: MatchConfig): string {
    if (config.stage && STAGES.includes(config.stage)) return config.stage;
    if (config.seed != null) return STAGES[(config.seed >>> 0) % STAGES.length]!;
    let id = this.stageId;
    while (id === this.stageId) id = STAGES[Math.floor(Math.random() * STAGES.length)]!;
    return id;
  }

  private applyStage(id: string): void {
    this.stageId = id;
    const img = id !== 'temple' && this.textures.exists(`stage_${id}`);
    this.arena.setVisible(!img);
    if (!img) { this.backdrop?.setVisible(false); return; }
    if (!this.backdrop) this.backdrop = this.add.image(0, 0, `stage_${id}`).setOrigin(0, 0).setDepth(1).setScrollFactor(0);
    this.backdrop.setTexture(`stage_${id}`).setVisible(true);
    this.backdrop.setScale(VIEW_H / this.backdrop.height);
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
    this.baseZoom = this.registry.get('gfx') === 'retro' ? 0.5 : 1;
    this.cameras.main.setZoom(this.baseZoom);
    this.arena = new Arena(this, VIEW_W, VIEW_H, GROUND, STAGE_WIDTH / FP * SCALE);
    this.fx = new Effects(this);
    this.projG = this.add.graphics().setDepth(15).setBlendMode(Phaser.BlendModes.ADD);
    this.skillG = this.add.graphics().setDepth(14.5);
    this.flashG = this.add.graphics().setDepth(40).setScrollFactor(0);
    this.vignette();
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
    this.firstHit = false;
    this.whiffRun = [0, 0];
    this.lowSaid = [false, false];
    this.finFx = -1;
    const stageId = this.pickStage(this.state.config);
    this.state.config.stage = stageId;
    this.buildViews(stageId);
    hud.setNames(hooks.names ?? [getFighter(config.chars[0]).name, getFighter(config.chars[1]).name]);
    hud.setLocal(this.demo ? null : source.localSlot, this.state);
    hud.setAvatars(hooks.faces ?? [null, null], this.state.fighters.map((f) => f.charId));
    const st = this.state;
    const chars = st.fighters.map((f) => f.charId);
    void this.prepare(chars, stageId).then((loaded) => { if (loaded && this.state === st) this.buildViews(stageId); });
  }

  private buildViews(stageId: string): void {
    for (const v of this.views) v.destroy();
    this.views = this.state!.fighters.map((f, i) => new FighterView(this, f.charId, this.atlases[f.charId] ?? null, 10 + i, this.registry.get('gfx') !== 'retro'));
    this.hooks.faces?.forEach((url, i) => { if (url) this.setFace(i, url); });
    this.applyStage(stageId);
  }

  /** Comic-book onomatopoeia that pops and floats away. */
  private comic(x: number, y: number, str: string, color = '#ffe04a'): void {
    const t = this.add.text(x, y, str, { fontFamily: 'Impact, "Arial Black", system-ui, sans-serif', fontSize: '34px', color, stroke: '#000', strokeThickness: 7 })
      .setOrigin(0.5).setDepth(30).setScale(0.2).setAngle((Math.random() - 0.5) * 16);
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.Out' });
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 650, duration: 450, onComplete: () => t.destroy() });
  }

  private drawProjectile(style: ProjStyle, P: { x: number; y: number }, facing: number): void {
    const g = this.projG, t = this.tick, V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
    const spinPts = (pts: number[][], k: number) => {
      const a = t * k * facing, c = Math.cos(a), sn = Math.sin(a);
      return pts.map(([x, y]) => V(P.x + x! * c - y! * sn, P.y + x! * sn + y! * c));
    };
    const solid = (pts: Phaser.Math.Vector2[], col: number) => {
      g.fillStyle(0x140c0a, 1).fillPoints(pts.map((v) => V(v.x + 1.5, v.y + 1.5)), true);
      g.fillStyle(col, 1).fillPoints(pts, true);
    };
    g.setBlendMode(style === 'fire' || style === 'ice' || style === 'spark' || style === 'bolt' || style === 'beam' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    switch (style) {
      case 'book': {
        // an open book flapping its covers like wings
        const flap = Math.sin(t / 2.2) * 0.9;
        const W2 = 22, Hh = 15;
        const L1 = V(P.x - W2 * Math.cos(flap), P.y - W2 * Math.sin(flap) * 0.8), R1 = V(P.x + W2 * Math.cos(flap), P.y - W2 * Math.sin(flap) * 0.8);
        g.setBlendMode(Phaser.BlendModes.NORMAL);
        for (const [Q, c] of [[L1, 0x7a2a2a], [R1, 0x8a3232]] as const) {
          g.fillStyle(0x140c0a, 1).fillPoints([V(P.x, P.y - Hh / 2 - 1), V(Q.x, Q.y - Hh / 2 - 1), V(Q.x, Q.y + Hh / 2 + 1), V(P.x, P.y + Hh / 2 + 1)], true);
          g.fillStyle(c, 1).fillPoints([V(P.x, P.y - Hh / 2), V(Q.x, Q.y - Hh / 2), V(Q.x, Q.y + Hh / 2), V(P.x, P.y + Hh / 2)], true);
        }
        g.fillStyle(0xf4ead4, 1).fillRect(P.x - 3, P.y - Hh / 2, 6, Hh);
        if (t % 5 === 0) this.fx.dust(P.x - facing * 16, P.y);
        break;
      }
      case 'slipper': {
        const pts = spinPts([[-18, -7], [16, -9], [20, 0], [16, 9], [-18, 7]], 0.5);
        solid(pts, 0x8a4a2a); g.fillStyle(0xd36ad0, 1).fillCircle((pts[1]!.x + pts[3]!.x) / 2, (pts[1]!.y + pts[3]!.y) / 2, 4); break;
      }
      case 'ice': case 'soap': {
        const r = 16 + Math.sin(t / 2) * 2, c = style === 'ice' ? 0x6fd3ff : 0xbfe6ff;
        for (let i = 3; i >= 1; i--) g.fillStyle(c, 0.12 * i).fillCircle(P.x, P.y, r + i * 8);
        if (style === 'ice') g.fillStyle(0xdff6ff, 1).fillPoints([V(P.x, P.y - r), V(P.x + r, P.y), V(P.x, P.y + r), V(P.x - r, P.y)], true);
        else { g.fillStyle(0xf4fbff, 0.9).fillEllipse(P.x, P.y, 34, 20); for (let k = 0; k < 4; k++) g.fillStyle(0xffffff, 0.7).fillCircle(P.x - facing * (18 + k * 9), P.y + Math.sin(t / 3 + k) * 8, 4 - k * 0.7); }
        if (t % 3 === 0) this.fx.ice(P.x - facing * 6, P.y); break;
      }
      case 'wrench': {
        const pts = spinPts([[-22, -4], [12, -4], [14, -11], [24, -9], [20, 0], [24, 9], [14, 11], [12, 4], [-22, 4]], 0.45);
        solid(pts, 0xb8c2cc); break;
      }
      case 'box': {
        const pts = spinPts([[-17, -15], [17, -15], [17, 15], [-17, 15]], 0.12);
        solid(pts, 0xc08850); g.lineStyle(3, 0xe8d090, 1).lineBetween((pts[0]!.x + pts[1]!.x) / 2, (pts[0]!.y + pts[1]!.y) / 2, (pts[2]!.x + pts[3]!.x) / 2, (pts[2]!.y + pts[3]!.y) / 2); break;
      }
      case 'boot': solid(spinPts([[-10, -16], [4, -16], [4, 4], [20, 6], [20, 14], [-10, 14]], 0.3), 0x2a2a20); break;
      case 'stamp': {
        const pts = spinPts([[-14, -16], [14, -16], [14, 2], [20, 2], [20, 14], [-20, 14], [-20, 2], [-14, 2]], 0.25);
        solid(pts, 0x8a5a3a); g.fillStyle(0xe03030, 1).fillRect(P.x - 18, P.y + 10, 36, 4);
        if (t % 4 === 0) this.fx.spark(P.x, P.y, false); break;
      }
      case 'dumpling': {
        const pts = spinPts([[-16, 4], [-12, -6], [-4, -11], [4, -11], [12, -6], [16, 4], [0, 8]], 0.35);
        solid(pts, 0xf4e6c8); g.fillStyle(0xffffff, 0.5).fillCircle(P.x - 3, P.y - 4, 4);
        if (t % 4 === 0) this.fx.dust(P.x - facing * 10, P.y + 10); break;
      }
      case 'drone': {
        const bob = Math.sin(t / 3) * 3;
        g.fillStyle(0x140c0a, 1).fillRect(P.x - 15, P.y - 5 + bob, 30, 11);
        g.fillStyle(0x4a5a3a, 1).fillRect(P.x - 14, P.y - 4 + bob, 28, 9);
        for (const sx of [-18, 18]) { g.lineStyle(2, 0x222222, 1).lineBetween(P.x + sx * 0.7, P.y - 4 + bob, P.x + sx, P.y - 9 + bob); g.fillStyle(0xcccccc, 0.5).fillEllipse(P.x + sx, P.y - 10 + bob, 18 + Math.sin(t) * 6, 4); }
        g.fillStyle(0xff3030, t % 10 < 5 ? 1 : 0.3).fillCircle(P.x, P.y + 7 + bob, 3); break;
      }
      case 'shush': {
        for (let k = 0; k < 3; k++) { const r = 10 + k * 9 + ((t * 0.8) % 9); g.lineStyle(3, 0xf4e2b0, 0.8 - k * 0.22).beginPath(); g.arc(P.x - facing * 12, P.y, r, facing > 0 ? -0.7 : Math.PI - 0.7, facing > 0 ? 0.7 : Math.PI + 0.7); g.strokePath(); }
        g.fillStyle(0xf4e2b0, 1).fillCircle(P.x - facing * 14, P.y, 5);
        if (t % 4 === 0) this.fx.dust(P.x, P.y); break;
      }
      case 'spark': {
        for (let i = 3; i >= 1; i--) g.fillStyle(0xffc060, 0.12 * i).fillCircle(P.x, P.y, 10 + i * 7);
        g.fillStyle(0xfff4d0, 1).fillCircle(P.x, P.y, 7 + Math.sin(t) * 2);
        this.fx.spark(P.x - facing * 10, P.y, false); break;
      }
      case 'bolt': case 'beam': {
        const col = style === 'bolt' ? 0xfff27a : 0xfff6c8;
        if (style === 'beam') { g.fillStyle(col, 0.18).fillTriangle(P.x - facing * 40, P.y, P.x + facing * 20, P.y - 26, P.x + facing * 20, P.y + 26); g.fillStyle(col, 0.9).fillCircle(P.x + facing * 14, P.y, 8); break; }
        let x = P.x - facing * 26, y = P.y;
        for (let k = 0; k < 5; k++) { const nx = x + facing * 12, ny = P.y + (Math.random() - 0.5) * 22; g.lineStyle(4, col, 0.9).lineBetween(x, y, nx, ny); g.lineStyle(9, col, 0.2).lineBetween(x, y, nx, ny); x = nx; y = ny; }
        g.fillStyle(0xffffff, 1).fillCircle(x, y, 6); break;
      }
      default: {
        for (let i = 4; i >= 1; i--) g.fillStyle(0xff5a10, 0.1 * i).fillCircle(P.x, P.y, 14 + i * 7);
        g.fillStyle(0xffb030, 1).fillCircle(P.x, P.y, 16 + Math.sin(t) * 2);
        g.fillStyle(0xfff2b0, 1).fillCircle(P.x + facing * 4, P.y, 8);
        this.fx.fire(P.x - facing * 14, P.y, 4);
      }
    }
  }

  private vignette(): void {
    const v = this.add.graphics().setDepth(35).setScrollFactor(0);
    for (let i = 0; i < 10; i++) {
      v.lineStyle(40, 0x000000, 0.035 * (10 - i));
      v.strokeRect(-20 + i * 4, -20 + i * 4, VIEW_W + 40 - i * 8, VIEW_H + 40 - i * 8);
    }
  }

  /** Zoom toward a screen point for `frames` render frames. */
  private punchIn(x: number, y: number, z: number, frames: number): void {
    if (this.demo) z = 1 + (z - 1) * 0.4;
    this.focus = { x: Phaser.Math.Clamp(x, 200, VIEW_W - 200), y: Phaser.Math.Clamp(y, 150, VIEW_H - 120) };
    this.zoomTarget = Math.max(this.zoomTarget, z);
    this.zoomHold = Math.max(this.zoomHold, frames);
  }

  /** Load a face texture (data URL) and attach it to fighter i; safe to call any time, async. */
  setFace(i: number, url: string | null): void {
    const v = this.views[i];
    if (!v) return;
    if (!url) { v.faceKey = null; return; }
    let h = 0;
    for (let k = 0; k < url.length; k += 97) h = (h * 31 + url.charCodeAt(k)) | 0;
    const key = `face_${(h >>> 0).toString(36)}_${url.length}`;
    v.faceKey = key;
    if (!this.textures.exists(key)) this.textures.addBase64(key, url);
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
      this.acc += Math.min(delta, 100) * (this.slowmo > 0 ? 0.35 : 1);
      if (this.slowmo > 0) this.slowmo--;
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
    // cinematic zoom toward the focus point (screen coords), eased; shake on top
    if (this.zoomHold > 0) this.zoomHold--; else this.zoomTarget = 1;
    this.zoom += (this.zoomTarget - this.zoom) * (this.zoomTarget > this.zoom ? 0.18 : 0.08);
    const k = (this.zoom - 1) / Math.max(0.0001, this.zoom); // how far the view centre moves toward the focus
    const cam = this.cameras.main;
    const cx = VIEW_W / 2 + (this.focus.x - VIEW_W / 2) * k, cy = VIEW_H / 2 + (this.focus.y - VIEW_H / 2) * k;
    cam.setZoom(this.baseZoom * this.zoom);
    cam.setScroll(cx - cam.width / 2 - sx, cy - cam.height / 2 - sy);
    this.arena.update(this.camX);
    this.backdrop?.setX(-this.camX * ((this.backdrop.displayWidth - VIEW_W) / Math.max(1, STAGE_WIDTH / FP * SCALE - VIEW_W)));

    this.projG.clear();
    this.projG.setBlendMode(Phaser.BlendModes.ADD);
    this.finisherAnim(s);
    // draw back-to-front: the attacker on top
    const order = a.state === 'ATTACK' || a.state === 'SPECIAL' ? [1, 0] : [0, 1];
    order.forEach((i) => { const v = this.views[i]!; if (v.justLanded) { const P = this.toScreen(s.fighters[i]!.x / FP, 0); this.fx.dust(P.x, P.y); } });
    order.forEach((i, d) => {
      const v = this.views[i]!;
      v.introT = s.phase === 'INTRO' && !this.demo ? s.phaseFrame : -1;
      v.setDepth(10 + d);
      v.draw(this.renderState(s, i), this.toScreen, SCALE, this.tick);
      if (v.bodyImpact > 0) {
        const f = s.fighters[i]!;
        const P = this.toScreen(f.x / FP, 0);
        const k = v.bodyImpact;
        this.fx.dust(P.x - f.facing * 30, P.y); this.fx.dust(P.x - f.facing * 60, P.y);
        if (k >= 1) this.fx.dust(P.x - f.facing * 90, P.y);
        this.shake = Math.max(this.shake, 6 * k);
        if (!this.demo && !this.catchingUp) sfx.play('heavy');
        v.bodyImpact = 0;
      }
    });

    // projectiles
    const g = this.projG;
    for (const p of s.projectiles) {
      const owner = s.fighters[p.owner];
      const P = this.toScreen(p.x / FP, p.y / FP + 15);
      this.drawProjectile(traits(owner.charId).proj, P, p.facing);
    }
    // character-specific special performances (render only)
    this.skillG.clear();
    const handled = new Set<number>();
    for (const f of s.fighters) {
      if (f.state !== 'SPECIAL') { this.skillOnce.delete(`${f.slot}`); continue; }
      const k0 = `${f.slot}`, run = `${f.moveId}:${s.round}:${s.frame - f.stateFrame}`;
      if (this.skillOnce.get(k0)?.run !== run) this.skillOnce.set(k0, { run, keys: new Set() });
      const reg = this.skillOnce.get(k0)!;
      const quietFx = this.demo || this.catchingUp;
      if (skillWorld(f, {
        g: this.skillG, toScreen: this.toScreen, tick: this.tick,
        spark: (x, y) => this.fx.spark(x, y, false), dust: (x, y) => this.fx.dust(x, y), fire: (x, y) => this.fx.fire(x, y, 2), ice: (x, y) => this.fx.ice(x, y),
        once: (key, fn) => { if (!reg.keys.has(key)) { reg.keys.add(key); fn(); } },
        shake: (n) => { this.shake = Math.max(this.shake, n); }, flash: (a) => { this.flashA = Math.max(this.flashA, a); },
        text: (x, y, str, color) => { if (!quietFx || this.demo) this.comic(x, y, str, color); },
      })) handled.add(f.slot);
    }
    for (const f of s.fighters) {
      if (f.state !== 'SPECIAL' || f.moveId !== 'special3' || handled.has(f.slot)) continue;
      const m = getFighter(f.charId).moves.special3;
      const active = f.stateFrame >= m.startupFrames - 6 && f.stateFrame < m.startupFrames + m.activeFrames + 4;
      if (!active) continue;
      const tr = traits(f.charId);
      if (tr.s3 === 'plop') continue;
      if (tr.s3 === 'spike') {
        const sx = this.toScreen((f.x + f.facing * 160 * FP) / FP, 0);
        const grow = Math.min(1, (f.stateFrame - (m.startupFrames - 6)) / 6);
        const col = tr.elem === 'ice' ? 0xbfeeff : tr.elem === 'spark' ? 0xffd27a : tr.elem === 'bolt' ? 0xfff27a : 0xb8a08a;
        for (let k = -2; k <= 2; k++) {
          const h = (110 - Math.abs(k) * 25) * grow;
          g.fillStyle(col, 0.9).fillTriangle(sx.x + k * 18 - 10, sx.y, sx.x + k * 18 + 10, sx.y, sx.x + k * 18, sx.y - h);
        }
        if (tr.elem !== 'ice' && this.tick % 2 === 0) this.fx.dust(sx.x + (Math.random() - 0.5) * 60, sx.y);
      } else {
        const P = this.toScreen(f.x / FP + f.facing * 20, f.y / FP);
        for (let i = 0; i < 4; i++) {
          const x = P.x + (Math.random() - 0.5) * 30, y = P.y - Math.random() * 170;
          if (tr.elem === 'fire') this.fx.fire(x, y, 2); else this.fx.spark(x, y, false);
        }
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

    this.flashG.clear();
    if (this.flashA > 0.01) { this.flashG.fillStyle(0xffffff, this.flashA).fillRect(0, 0, VIEW_W, VIEW_H); this.flashA *= 0.7; }
    hud.update(s, this.source?.pingMs?.() ?? null, this.source?.waiting?.() ?? null);
  }

  private box(b: { l: number; r: number; b: number; t: number }, c: number, fill = false): void {
    const p1 = this.toScreen(b.l / FP, b.t / FP), p2 = this.toScreen(b.r / FP, b.b / FP);
    if (fill) this.debugG.fillStyle(c, 0.3).fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
    this.debugG.lineStyle(1, c, 1).strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
  }

  /** Winner pose override during finisher (render only). */
  private renderState(s: MatchState, i: number) {
    const f = s.fighters[i]!;
    const fin = s.finisher;
    if (s.phase !== 'FATALITY' || !fin || fin.slot !== i) return f;
    const t = s.phaseFrame;
    if (fin.kind === 'kick') return { ...f, state: 'ATTACK' as const, moveId: 'hk' as const, stateFrame: Math.min(t, 12) };
    if (fin.kind === 'selfie') return { ...f, state: 'VICTORY' as const, stateFrame: 30 };
    return f;
  }

  private finisherAnim(s: MatchState): void {
    for (const v of this.views) v.extra = {};
    const fin = s.finisher;
    if (!fin || (s.phase !== 'FATALITY' && s.phase !== 'MATCH_END')) return;
    const vi = fin.slot === 0 ? 1 : 0;
    const victim = s.fighters[vi]!, winner = s.fighters[fin.slot]!;
    const v = this.views[vi]!;
    const t = s.phase === 'FATALITY' ? s.phaseFrame : 999;
    const P = this.toScreen(victim.x / FP, 0);
    const once = (k: number, fn: () => void) => { if (this.finFx < k && t >= k) { this.finFx = k; fn(); } };
    switch (fin.kind) {
      case 'burn':
        v.extra = t < 48 ? { charred: Math.min(1, t / 50), mode: 'writhe', t } : { charred: 1, hidden: t >= 92, mode: 'crumple', t: t - 48 };
        if (t < 92 && this.tick % 2 === 0) for (let i = 0; i < 3; i++) this.fx.fire(P.x + (Math.random() - 0.5) * 50, P.y - Math.random() * 30 - 5, 2);
        once(92, () => { this.fx.ash(P.x, P.y, 50); this.shake = 6; });
        if (t >= 92) this.drawAshPile(P.x, P.y, t);
        break;
      case 'shatter':
        v.extra = { iced: true, hidden: t >= 55, mode: 'frozen', t };
        once(55, () => { this.fx.iceCubes(P.x, P.y); this.shake = 12; this.flashA = 0.4; if (!this.demo) sfx.play('shatter'); });
        if (t >= 55) this.drawPuddle(P.x, P.y, t);
        break;
      case 'selfie': {
        v.extra = t < 72 ? { mode: 'dizzy', t } : { mode: 'crumple', t: Math.min(t - 72, 200) };
        const W = this.toScreen(winner.x / FP, 150);
        this.projG.fillStyle(0x111111, 1).fillRoundedRect(W.x + winner.facing * 18 - 7, W.y - 36, 14, 24, 3);
        this.projG.fillStyle(0x6fd3ff, 0.9).fillRect(W.x + winner.facing * 18 - 5, W.y - 33, 10, 17);
        once(40, () => { this.flashA = 0.9; if (!this.demo) sfx.play('camera'); });
        once(70, () => { this.flashA = 0.6; });
        break;
      }
      case 'slipper': {
        // a giant slipper drops from the sky and flattens the victim
        const fall = Math.min(1, t / 40);
        const y = -120 + (P.y - 40 + 120) * fall * fall;
        const g = this.projG;
        g.setBlendMode(Phaser.BlendModes.NORMAL);
        const squash = t >= 40;
        v.extra = squash ? { hidden: true } : { mode: 'lookup', t };
        const sw = 230, sh = squash ? 46 : 70;
        const sy = squash ? P.y - sh + 4 : y;
        g.fillStyle(0x1a0f0a, 1).fillRoundedRect(P.x - sw / 2 - 3, sy - 3, sw + 6, sh + 6, 30);
        g.fillStyle(0x8a4a2a, 1).fillRoundedRect(P.x - sw / 2, sy, sw, sh, 28);
        g.fillStyle(0xb06a40, 1).fillRoundedRect(P.x - sw / 2 + 14, sy + 8, sw - 28, sh * 0.35, 14);
        g.fillStyle(0xd36ad0, 1).fillCircle(P.x + 40, sy + sh * 0.3, 12).fillCircle(P.x + 64, sy + sh * 0.3, 9);
        if (squash) {
          // flattened victim: just the feet sticking out
          g.fillStyle(0x2a1a14, 1).fillRoundedRect(P.x + sw / 2 - 6, P.y - 12, 26, 10, 4).fillRoundedRect(P.x + sw / 2 - 2, P.y - 24, 24, 10, 4);
        }
        once(40, () => { this.shake = 22; this.flashA = 0.35; this.fx.dust(P.x - 80, P.y); this.fx.dust(P.x + 80, P.y); if (!this.demo) sfx.play('heavy'); });
        break;
      }
      case 'zap': {
        // lightning arcs from the winner into the victim, x-ray flashes, then a smoking pile
        const W = this.toScreen(winner.x / FP + winner.facing * 30, 120);
        const V2 = this.toScreen(victim.x / FP, 100);
        const g = this.projG;
        if (t < 70) {
          g.setBlendMode(Phaser.BlendModes.ADD);
          for (let b = 0; b < 2; b++) {
            let x = W.x, y = W.y;
            for (let k = 1; k <= 7; k++) {
              const nx = W.x + (V2.x - W.x) * k / 7, ny = W.y + (V2.y - W.y) * k / 7 + (Math.random() - 0.5) * 40;
              g.lineStyle(5, 0xfff27a, 0.85).lineBetween(x, y, nx, ny); g.lineStyle(14, 0x9fd8ff, 0.18).lineBetween(x, y, nx, ny);
              x = nx; y = ny;
            }
          }
          v.extra = { charred: Math.min(1, t / 60), dx: (Math.random() - 0.5) * 6, mode: 'convulse', t };
          if (this.tick % 6 < 3) this.flashA = Math.max(this.flashA, 0.15);
          if (this.tick % 3 === 0) this.fx.spark(V2.x + (Math.random() - 0.5) * 40, V2.y + (Math.random() - 0.5) * 80, false);
        }
        once(70, () => { this.fx.ash(P.x, P.y, 40); this.shake = 10; this.flashA = 0.7; if (!this.demo) sfx.play('heavy'); });
        if (t >= 70) { v.extra = { hidden: true }; this.drawAshPile(P.x, P.y, t); }
        break;
      }
      case 'drop': {
        const obj = fin.object ?? 'crate';
        const fall = Math.min(1, t / 36);
        const g = this.projG;
        g.setBlendMode(Phaser.BlendModes.NORMAL);
        const landed = t >= 36;
        const yTop = -160 + (P.y + 160) * fall * fall; // object bottom y
        v.extra = landed ? { hidden: true } : { mode: 'lookup', t };
        this.drawDropObject(obj, P.x, landed ? P.y : yTop, landed);
        if (landed) g.fillStyle(0x2a1a14, 1).fillRoundedRect(P.x + 70, P.y - 11, 26, 10, 4).fillRoundedRect(P.x + 74, P.y - 22, 22, 9, 4);
        once(36, () => {
          this.shake = 24; this.flashA = 0.35; this.fx.dust(P.x - 70, P.y); this.fx.dust(P.x + 70, P.y);
          if (obj === 'grenade') { this.fx.ash(P.x, P.y, 40); for (let i = 0; i < 30; i++) this.fx.fire(P.x + (Math.random() - 0.5) * 80, P.y - Math.random() * 90, 2); this.flashA = 0.8; }
          if (obj === 'bucket' || obj === 'pot') for (let i = 0; i < 6; i++) this.fx.ice(P.x + (Math.random() - 0.5) * 120, P.y - 10);
          if (!this.demo) sfx.play('heavy');
        });
        break;
      }
      case 'kick': {
        const k = Math.max(0, t - 10);
        const dir = winner.facing;
        v.extra = k > 0 ? { dx: dir * k * 22, dy: -(k * 16 - k * k * 0.12), rot: dir * k * 25, mode: 'flail', t: k } : { mode: 'dizzy', t };
        once(11, () => { this.shake = 14; this.flashA = 0.3; });
        if (k > 55) {
          // twinkle where he left the screen
          const tx = dir > 0 ? VIEW_W - 40 : 40, ty = 70;
          const r = 6 + Math.sin(this.tick / 2) * 4;
          this.projG.fillStyle(0xffffff, 1).fillCircle(tx, ty, r * 0.5);
          this.projG.lineStyle(2, 0xffffff, 0.9).lineBetween(tx - r * 2, ty, tx + r * 2, ty).lineBetween(tx, ty - r * 2, tx, ty + r * 2);
          if (k > 75) v.extra.hidden = true;
        }
        break;
      }
    }
  }

  /** Finisher props, drawn with their bottom edge at y. */
  private drawDropObject(obj: string, x: number, y: number, landed: boolean): void {
    const g = this.projG;
    const box = (l: number, t: number, w: number, h: number, c: number, r = 4) => {
      g.fillStyle(0x140c0a, 1).fillRoundedRect(x + l - 3, y - t - 3, w + 6, h + 6, r + 2);
      g.fillStyle(c, 1).fillRoundedRect(x + l, y - t, w, h, r);
    };
    switch (obj) {
      case 'toolbox':
        box(-90, 90, 180, 90, 0xc0302a); box(-40, 112, 80, 24, 0x8a8a8a, 10); g.fillStyle(0xc0302a, 1).fillRect(x - 28, y - 100, 56, 12);
        g.fillStyle(0x7a1a14, 1).fillRect(x - 90, y - 60, 180, 6); g.fillStyle(0xe0e0e0, 1).fillRect(x - 10, y - 70, 20, 16); break;
      case 'bookcase':
        box(-80, 230, 160, 230, 0x6a3e22, 3);
        for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) g.fillStyle([0xa83232, 0x2f6a8a, 0xd8b04a, 0x3a7a3a, 0x7a3a8a][(r * 3 + k) % 5]!, 1).fillRect(x - 70 + k * 15.5, y - 220 + r * 55, 12, 46);
        break;
      case 'crate': case 'pallet':
        if (obj === 'pallet') { box(-110, 22, 220, 22, 0xb08a5a, 2); for (let k = 0; k < 3; k++) box(-100 + k * 70, 82, 62, 58, 0xeee6d2, 10); g.fillStyle(0x6a6a6a, 1); for (let k = 0; k < 3; k++) g.fillRect(x - 86 + k * 70, y - 60, 34, 6); break; }
        box(-95, 160, 190, 160, 0xb0804a, 3); g.lineStyle(8, 0x7a5228, 1).lineBetween(x - 92, y - 157, x + 92, y - 3).lineBetween(x + 92, y - 157, x - 92, y - 3);
        g.fillStyle(0x2a2a2a, 1).fillRect(x - 46, y - 96, 92, 26); g.fillStyle(0xf0e0b0, 1).fillRect(x - 40, y - 90, 80, 14); break;
      case 'stamp':
        box(-90, 70, 180, 70, 0x8a5a3a, 6); box(-30, 190, 60, 120, 0x5a3a24, 20);
        if (landed) { g.fillStyle(0xd02020, 0.85).fillRect(x - 120, y - 8, 240, 8); }
        g.fillStyle(0xd02020, 1).fillRect(x - 80, y - 24, 160, 14); break;
      case 'bucket':
        g.fillStyle(0x140c0a, 1).fillPoints([new Phaser.Math.Vector2(x - 78, y - 130), new Phaser.Math.Vector2(x + 78, y - 130), new Phaser.Math.Vector2(x + 60, y + 3), new Phaser.Math.Vector2(x - 60, y + 3)], true);
        g.fillStyle(0x9aa4ac, 1).fillPoints([new Phaser.Math.Vector2(x - 74, y - 126), new Phaser.Math.Vector2(x + 74, y - 126), new Phaser.Math.Vector2(x + 57, y), new Phaser.Math.Vector2(x - 57, y)], true);
        g.fillStyle(0xd8dee2, 0.6).fillRect(x - 60, y - 110, 12, 100); g.fillStyle(0x3a8acb, 1).fillRect(x - 74, y - 130, 148, 10); break;
      case 'pot':
        box(-100, 120, 200, 120, 0x7a7f86, 30); g.fillStyle(0xa83232, 1).fillEllipse(x, y - 118, 190, 22);
        g.fillStyle(0x140c0a, 1).fillRect(x - 120, y - 96, 24, 14).fillRect(x + 96, y - 96, 24, 14);
        g.fillStyle(0xffffff, 0.35).fillEllipse(x - 40, y - 140, 30, 40).fillEllipse(x + 30, y - 150, 24, 34); break;
      case 'grenade':
        if (landed) break;
        box(-14, 34, 28, 34, 0x4a5a3a, 12); g.fillStyle(0x8a8a8a, 1).fillRect(x - 6, y - 42, 12, 8); break;
      case 'turnstile':
        box(-20, 150, 40, 150, 0x8a929a, 4); box(-100, 100, 200, 14, 0xc8ced4, 7); box(-10, 140, 20, 60, 0xc8ced4, 7);
        g.fillStyle(0x30d050, 1).fillCircle(x, y - 130, 6); break;
      default: box(-80, 120, 160, 120, 0x8a7a6a);
    }
  }

  private drawAshPile(x: number, y: number, t: number): void {
    const g = this.projG;
    g.fillStyle(0x3a3434, 1).fillEllipse(x, y - 6, 70, 22);
    g.fillStyle(0x5a5050, 1).fillEllipse(x - 6, y - 12, 40, 14);
    // cartoon eyes blinking in the ash
    if (Math.floor(t / 25) % 4 !== 3) {
      g.fillStyle(0xffffff, 1).fillCircle(x - 7, y - 14, 4).fillCircle(x + 6, y - 14, 4);
      g.fillStyle(0x000000, 1).fillCircle(x - 6, y - 14, 1.8).fillCircle(x + 7, y - 14, 1.8);
    }
  }

  private drawPuddle(x: number, y: number, t: number): void {
    const g = this.projG;
    const w = Math.min(110, 40 + (t - 55) * 2);
    g.fillStyle(0x6fd3ff, 0.35).fillEllipse(x, y + 2, w, 12);
    g.fillStyle(0xdff6ff, 0.6).fillEllipse(x - w * 0.15, y, w * 0.3, 4);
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
          this.whiffRun[e.attacker] = 0;
          if (e.heavy && (e.level === 'HIGH' || e.damage >= 120) && Math.random() < 0.5) this.fx.tooth(P.x, P.y - 10, dir);
          if (!quiet && !this.firstHit) { this.firstHit = true; hud.quip(quip('firstHit')); }
          const vic = s.fighters[e.attacker === 0 ? 1 : 0];
          if (!quiet && !this.lowSaid[vic.slot] && vic.health > 0 && vic.health < 150) { this.lowSaid[vic.slot] = true; hud.quip(quip('lowHp')); }
          this.shake = Math.max(this.shake, e.heavy ? 12 : 5);
          if (e.heavy) { this.flashA = Math.max(this.flashA, 0.18); if (this.zoomHold <= 0) this.punchIn(P.x, P.y, 1.06, 6); }
          if (e.heavy && !quiet && this.slowmo <= 0) this.slowmo = 6; // micro slow-down sells the impact
          if (!quiet) sfx.play(e.heavy ? 'heavy' : 'hit');
          const def = s.fighters[e.attacker === 0 ? 1 : 0];
          if (def.frozen) { this.fx.ice(P.x, P.y); if (!quiet) { sfx.play('ice'); hud.quip(quip('frozen')); } }
          if (!quiet && s.fighters[e.attacker].charId === 'pyro' && e.heavy && Math.random() < 0.3) hud.quip(quip('burn'));
          if (!quiet && s.fighters[e.attacker].charId === 'granny' && Math.random() < 0.25) hud.quip(quip('granny'));
          else if (!quiet && !['pyro', 'frost', 'granny'].includes(s.fighters[e.attacker].charId) && e.heavy && Math.random() < 0.18) hud.quip(quip('worker'));
          break;
        }
        case 'block': {
          const P = this.toScreen(e.x / FP, e.y / FP);
          this.fx.block(P.x, P.y);
          if (!quiet) sfx.play('block');
          break;
        }
        case 'throw': this.shake = 8; if (!quiet) { sfx.play('throw'); this.time.delayedCall(350, () => sfx.play('ko')); hud.quip(quip('throw')); } break;
        case 'whiff':
          if (!quiet) sfx.play('whiff');
          if (!quiet && ++this.whiffRun[e.slot]! === 4) { this.whiffRun[e.slot] = 0; hud.quip(quip('whiffs')); }
          break;
        case 'combo':
          if (quiet) break;
          hud.combo(e.attacker, e.hits, e.damage);
          if (e.hits === 3) hud.quip(quip('combo3'), true);
          if (e.hits === 5) { hud.quip(quip('combo5'), true); sfx.say('Brutal!'); }
          break;
        case 'juggle': if (!quiet) hud.quip(quip('juggle')); break;
        case 'jump': if (!quiet) sfx.play('jump'); break;
        case 'projectile':
          if (!quiet) { const pr = traits(s.fighters[e.slot].charId); sfx.play(pr.elem === 'ice' ? 'ice' : pr.elem === 'fire' ? 'fire' : pr.elem === 'bolt' || pr.elem === 'spark' ? 'clash' : 'whiff'); }
          break;
        case 'projectileClash': {
          const P = this.toScreen(e.x / FP, e.y / FP + 15);
          this.fx.spark(P.x, P.y, true);
          if (!quiet) { sfx.play('clash'); hud.quip(quip('clash')); }
          break;
        }
        case 'ko':
          this.shake = 16; this.flashA = 0.5; if (!this.catchingUp) this.slowmo = 80;
          { const v = e.loser === 'both' ? s.fighters[0] : s.fighters[e.loser]; const P = this.toScreen(v.x / FP, 90); this.punchIn(P.x, P.y, 1.45, 95); }
          if (!quiet) { hud.banner('K.O.', '', 1400, true); sfx.play('ko', { text: 'K.O.' }); hud.quip(quip('ko'), true); }
          break;
        case 'timeUp': if (!quiet) { hud.banner('TIME', '', 1200); hud.quip(quip('time'), true); } break;
        case 'finishHim':
          { const v = s.fighters[e.loser]; const P = this.toScreen(v.x / FP, 100); this.punchIn(P.x, P.y, 1.2, 60); }
          if (!quiet) { hud.banner('FINISH IT!', '', 2500, true); sfx.play('finish', { text: 'Finish it!' }); hud.quip(quip('finish'), true); }
          break;
        case 'fatality': {
          { const o = s.fighters[e.slot === 0 ? 1 : 0]; const Pz = this.toScreen((o.x + s.fighters[e.slot].x) / 2 / FP, 100); this.punchIn(Pz.x, Pz.y, 1.3, 150); }
          const f = s.fighters[e.slot];
          const o = s.fighters[e.slot === 0 ? 1 : 0];
          const P = this.toScreen(o.x / FP, 60);
          this.shake = 14;
          if (traits(f.charId).elem === 'ice') for (let i = 0; i < 4; i++) this.fx.ice(P.x, P.y - i * 10);
          else if (e.kind === 'drop' || e.kind === 'zap') { /* own animation */ }
          else for (let i = 0; i < 30; i++) this.fx.fire(P.x + (Math.random() - 0.5) * 40, P.y + 40 - Math.random() * 80, 2);
          this.fx.bloodBurst(P.x, P.y, f.facing, 40);
          if (!quiet) {
            hud.banner(e.name.toUpperCase() + '!', 'FINISHER', 2600, true);
            sfx.play('finisher', { text: e.name + '!' });
            const map = { burn: 'burnFin', shatter: 'shatterFin', selfie: 'selfieFin', kick: 'kickFin', slipper: 'slipperFin', zap: 'zapFin', drop: 'crate' } as const;
            const key = (e.kind === 'drop' && e.object && e.object in QUIP_OBJ ? e.object : map[e.kind]) as QuipKey;
            this.time.delayedCall(1300, () => hud.quip(quip(key), true));
          }
          break;
        }
        case 'roundEnd':
          if (!quiet && e.winner !== 'draw' && s.fighters[e.winner].health === getFighter(s.fighters[e.winner].charId).maxHealth) this.time.delayedCall(1500, () => hud.quip(quip('perfect'), true));
          if (!quiet && e.winner === 'draw') hud.quip(quip('draw'), true);
          if (!quiet && e.winner !== 'draw' && s.phase !== 'MATCH_END') {
            const n = (this.hooks.names ?? s.fighters.map((x) => getFighter(x.charId).name))[e.winner];
            this.time.delayedCall(900, () => hud.banner(`${n} WINS`, '', 1400));
          }
          break;
        case 'matchEnd': {
          if (quiet) break;
          const names = this.hooks.names ?? s.fighters.map((x) => getFighter(x.charId).name);
          const w = e.winner === 'draw' ? 'DRAW' : `${names[e.winner]} WINS`;
          if (!e.fatality && e.winner !== 'draw' && s.finisher === null && s.round > 1) this.time.delayedCall(900, () => hud.quip(quip('noFin'), true));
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
