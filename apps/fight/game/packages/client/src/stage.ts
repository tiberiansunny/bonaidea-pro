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
import { quip } from './ui/quips';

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

  constructor() { super('stage'); }

  preload(): void {
    // optional sprite atlases (see ASSETS_GUIDE.md)
    this.load.json('fighterManifest', './assets/fighters/manifest.json');
    for (const id of ['pyro', 'frost', 'granny']) this.load.atlas(`cut_${id}`, `./assets/cut/cut_${id}.png`, `./assets/cut/cut_${id}.json`);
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
    for (const v of this.views) v.destroy();
    this.views = this.state.fighters.map((f, i) => new FighterView(this, f.charId, this.atlases[f.charId] ?? null, 10 + i, this.registry.get('gfx') !== 'retro'));
    hud.setNames(hooks.names ?? [getFighter(config.chars[0]).name, getFighter(config.chars[1]).name]);
    hooks.faces?.forEach((url, i) => { if (url) this.setFace(i, url); });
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

    this.projG.clear();
    this.projG.setBlendMode(Phaser.BlendModes.ADD);
    this.finisherAnim(s);
    // draw back-to-front: the attacker on top
    const order = a.state === 'ATTACK' || a.state === 'SPECIAL' ? [1, 0] : [0, 1];
    order.forEach((i) => { const v = this.views[i]!; if (v.justLanded) { const P = this.toScreen(s.fighters[i]!.x / FP, 0); this.fx.dust(P.x, P.y); } });
    order.forEach((i, d) => { this.views[i]!.setDepth(10 + d); this.views[i]!.draw(this.renderState(s, i), this.toScreen, SCALE, this.tick); });

    // projectiles
    const g = this.projG;
    for (const p of s.projectiles) {
      const owner = s.fighters[p.owner];
      const P = this.toScreen(p.x / FP, p.y / FP + 15);
      if (owner.charId === 'granny') {
        // spinning slipper
        const a = this.tick * 0.5 * p.facing;
        const c = Math.cos(a), sn = Math.sin(a);
        const pts = [[-18, -7], [16, -9], [20, 0], [16, 9], [-18, 7]].map(([x, y]) => new Phaser.Math.Vector2(P.x + x! * c - y! * sn, P.y + x! * sn + y! * c));
        this.projG.setBlendMode(Phaser.BlendModes.NORMAL);
        g.fillStyle(0x1a0f0a, 1).fillPoints(pts.map((v) => new Phaser.Math.Vector2(v.x + 1, v.y + 1)), true);
        g.fillStyle(0x8a4a2a, 1).fillPoints(pts, true);
        g.fillStyle(0xd36ad0, 1).fillCircle(P.x + 6 * c, P.y + 6 * sn, 4);
      } else if (owner.charId === 'frost') {
        const r = 16 + Math.sin(this.tick / 2) * 2;
        for (let i = 3; i >= 1; i--) g.fillStyle(0x6fd3ff, 0.12 * i).fillCircle(P.x, P.y, r + i * 8);
        g.fillStyle(0xdff6ff, 1).fillPoints([
          new Phaser.Math.Vector2(P.x, P.y - r), new Phaser.Math.Vector2(P.x + r, P.y),
          new Phaser.Math.Vector2(P.x, P.y + r), new Phaser.Math.Vector2(P.x - r, P.y),
        ], true);
        if (this.tick % 3 === 0) this.fx.ice(P.x - p.facing * 6, P.y);
      } else {
        for (let i = 4; i >= 1; i--) g.fillStyle(0xff5a10, 0.1 * i).fillCircle(P.x, P.y, 14 + i * 7);
        g.fillStyle(0xffb030, 1).fillCircle(P.x, P.y, 16 + Math.sin(this.tick) * 2);
        g.fillStyle(0xfff2b0, 1).fillCircle(P.x + p.facing * 4, P.y, 8);
        this.fx.fire(P.x - p.facing * 14, P.y, 4);
      }
    }
    for (const f of s.fighters) {
      if (f.state !== 'SPECIAL' || f.moveId !== 'special3') continue;
      const m = getFighter(f.charId).moves.special3;
      const active = f.stateFrame >= m.startupFrames - 6 && f.stateFrame < m.startupFrames + m.activeFrames + 4;
      if (!active) continue;
      if (f.charId === 'granny') continue;
      if (f.charId === 'frost') {
        const sx = this.toScreen((f.x + f.facing * 160 * FP) / FP, 0);
        const grow = Math.min(1, (f.stateFrame - (m.startupFrames - 6)) / 6);
        for (let k = -2; k <= 2; k++) {
          const h = (110 - Math.abs(k) * 25) * grow;
          g.fillStyle(0xbfeeff, 0.9).fillTriangle(sx.x + k * 18 - 10, sx.y, sx.x + k * 18 + 10, sx.y, sx.x + k * 18, sx.y - h);
        }
      } else {
        const P = this.toScreen(f.x / FP + f.facing * 20, f.y / FP);
        for (let i = 0; i < 4; i++) this.fx.fire(P.x + (Math.random() - 0.5) * 30, P.y - Math.random() * 170, 2);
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
        v.extra = { charred: Math.min(1, t / 50), hidden: t >= 85 };
        if (t < 85 && this.tick % 2 === 0) for (let i = 0; i < 3; i++) this.fx.fire(P.x + (Math.random() - 0.5) * 50, P.y - Math.random() * 30 - 5, 2);
        once(85, () => { this.fx.ash(P.x, P.y, 50); this.shake = 6; });
        if (t >= 85) this.drawAshPile(P.x, P.y, t);
        break;
      case 'shatter':
        v.extra = { iced: true, hidden: t >= 55 };
        once(55, () => { this.fx.iceCubes(P.x, P.y); this.shake = 12; this.flashA = 0.4; if (!this.demo) sfx.play('shatter'); });
        if (t >= 55) this.drawPuddle(P.x, P.y, t);
        break;
      case 'selfie': {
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
        if (squash) v.extra = { hidden: true };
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
      case 'kick': {
        const k = Math.max(0, t - 10);
        const dir = winner.facing;
        if (k > 0) v.extra = { dx: dir * k * 22, dy: -(k * 16 - k * k * 0.12) , rot: dir * k * 25 };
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
          if (!quiet) sfx.play(s.fighters[e.slot].charId === 'frost' ? 'ice' : s.fighters[e.slot].charId === 'granny' ? 'whiff' : 'fire');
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
          if (f.charId === 'frost') for (let i = 0; i < 4; i++) this.fx.ice(P.x, P.y - i * 10);
          else for (let i = 0; i < 30; i++) this.fx.fire(P.x + (Math.random() - 0.5) * 40, P.y + 40 - Math.random() * 80, 2);
          this.fx.bloodBurst(P.x, P.y, f.facing, 40);
          if (!quiet) {
            hud.banner(e.name.toUpperCase() + '!', 'FINISHER', 2600, true);
            sfx.play('finisher', { text: e.name + '!' });
            const key = ({ burn: 'burnFin', shatter: 'shatterFin', selfie: 'selfieFin', kick: 'kickFin', slipper: 'slipperFin' } as const)[e.kind];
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
