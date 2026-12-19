import { traits } from '../chars';
import { applyIdle, idleAct, type IdleAct } from './idle';
import { drawIdleProp } from './idleProps';
import { skillHand } from './skills';
import { measurePivots, type Pivot } from './pivots';
import Phaser from 'phaser';
import { FP, type FighterState } from '@ak/shared';
import { blend, poseFor, sanitize, type Pose } from './pose';
import { airTumble, convulse, crumple, CRUMPLE_HIT, flail, impact, thrownCarry, writhe } from './ragdoll';

/** Original character looks (not based on any existing franchise). */
export interface Look {
  skin: number; top: number; pants: number; accent: number; dark: number; glow: number;
  style: 'brawler' | 'hooded' | 'granny' | 'worker';
  hat?: number; // worker headwear colour
}
export const LOOKS: Record<string, Look> = {
  pyro: { skin: 0xd99a6c, top: 0x8a6a3a, pants: 0x6a2a1c, accent: 0xff8a1f, dark: 0x1a0c08, glow: 0xffa030, style: 'worker', hat: 0x2a2a2a },
  frost: { skin: 0xe8c4a8, top: 0x7aa4d4, pants: 0x7aa4d4, accent: 0x6fd3ff, dark: 0x0d1a2a, glow: 0x9fe8ff, style: 'worker', hat: 0x2a4e9a },
  granny: { skin: 0xe9b998, top: 0x6b3f7a, pants: 0x8a7f74, accent: 0xd8364a, dark: 0x1a0f14, glow: 0xff7ad8, style: 'granny' },
  master: { skin: 0xd9a07a, top: 0x2a3a6a, pants: 0x2a3a6a, accent: 0xf08a24, dark: 0x10141e, glow: 0xffa040, style: 'worker', hat: 0xf08a24 },
  solder: { skin: 0xe8c0a0, top: 0x3a8a5a, pants: 0x3a3a44, accent: 0x9ad0b0, dark: 0x0e1a14, glow: 0x7af0a0, style: 'worker', hat: 0x6a6a6a },
  librarian: { skin: 0xecc6a8, top: 0xc9a36b, pants: 0x5a3a4a, accent: 0x8a3a3a, dark: 0x1a120c, glow: 0xffe0a0, style: 'worker', hat: 0x6a4a3a },
  welder: { skin: 0xc8906a, top: 0x6a4a2a, pants: 0x3a3a3a, accent: 0xffb347, dark: 0x140e08, glow: 0xffc060, style: 'worker', hat: 0x4a4a4a },
  sergeant: { skin: 0xd8a080, top: 0x5a6a3a, pants: 0x5a6a3a, accent: 0x3a4a24, dark: 0x10140a, glow: 0xc8e070, style: 'worker', hat: 0x4a5a2a },
  sparky: { skin: 0xe0b090, top: 0xd8d030, pants: 0x2a3a5a, accent: 0xffe04a, dark: 0x141408, glow: 0xfff27a, style: 'worker', hat: 0xffd020 },
  stacker: { skin: 0xd8a888, top: 0x6a6a72, pants: 0x3a3a44, accent: 0xd8e030, dark: 0x101014, glow: 0xffd080, style: 'worker' },
  inspector: { skin: 0xf0c8b0, top: 0xf0f0f0, pants: 0x3a3a4a, accent: 0xe44b4b, dark: 0x141418, glow: 0xff8080, style: 'worker', hat: 0xc0402a },
  cleaner: { skin: 0xe8b898, top: 0x3a6aaa, pants: 0x3a6aaa, accent: 0xff8ab0, dark: 0x0c1420, glow: 0x9fd8ff, style: 'worker', hat: 0x2a5aa0 },
  drone: { skin: 0xd8a888, top: 0x5a6a3a, pants: 0x5a6a3a, accent: 0x2a2a2a, dark: 0x10140a, glow: 0xa8e070, style: 'worker', hat: 0x4a5a2a },
  cook: { skin: 0xe8b898, top: 0xf2f2f2, pants: 0x4a4a54, accent: 0xe46b4b, dark: 0x141414, glow: 0xffa080, style: 'worker', hat: 0xffffff },
  guard: { skin: 0xd8a888, top: 0x2a3a5a, pants: 0x2a2a3a, accent: 0xd8b04a, dark: 0x0a0e18, glow: 0xfff0b0, style: 'worker', hat: 0x1a2a4a },
};

const SEG = { torso: 56, upperArm: 28, foreArm: 28, thigh: 40, shin: 40, head: 12 };
const rad = (d: number) => (d * Math.PI) / 180;

interface V { x: number; y: number }
const xy = (v: V): [number, number] => [v.x, v.y];

/** Cutout rig (AI-painted parts on the procedural skeleton). Fractions are of each part's height. */
interface CutRig { torso: { neck: number; hip: number; nx?: number; nk?: number; bs?: [number, number]; fs?: [number, number] }; head: { nx: number; ny: number; h: number; fy?: number }; farm: number; shin: number }
export const CUT_RIGS: Record<string, CutRig> = {
  pyro: { torso: { neck: 0.03, hip: 0.62, nx: 0.44, bs: [0.17, 0.2], fs: [0.8, 0.13] }, head: { nx: 0.5, ny: 0.88, h: 50 }, farm: 0.62, shin: 0.89 },
  frost: { torso: { neck: 0.03, hip: 0.85, nx: 0.62, bs: [0.49, 0.27], fs: [0.76, 0.18] }, head: { nx: 0.48, ny: 0.9, h: 50 }, farm: 0.62, shin: 0.85 },
  granny: { torso: { neck: 0.03, hip: 0.47, nx: 0.52, bs: [0.36, 0.14], fs: [0.71, 0.12] }, head: { nx: 0.62, ny: 0.86, h: 46 }, farm: 0.62, shin: 0.84 },
  master: { torso: { neck: 0.03, hip: 0.85, nx: 0.444, bs: [0.26, 0.23], fs: [0.75, 0.18] }, head: { nx: 0.35, ny: 0.91, h: 50 }, farm: 0.72, shin: 0.84 },
  solder: { torso: { neck: 0.03, hip: 0.65, nx: 0.441, bs: [0.25, 0.25], fs: [0.7, 0.17] }, head: { nx: 0.48, ny: 0.86, h: 50 }, farm: 0.75, shin: 0.84 },
  librarian: { torso: { neck: 0.03, hip: 0.5, nx: 0.478, bs: [0.34, 0.1], fs: [0.64, 0.09] }, head: { nx: 0.51, ny: 0.87, h: 50 }, farm: 0.72, shin: 0.84 },
  welder: { torso: { neck: 0.03, hip: 0.85, nx: 0.49, bs: [0.17, 0.22], fs: [0.76, 0.15] }, head: { nx: 0.47, ny: 0.9, h: 50 }, farm: 0.78, shin: 0.84 },
  sergeant: { torso: { neck: 0.03, hip: 0.85, nx: 0.465, bs: [0.15, 0.24], fs: [0.8, 0.2] }, head: { nx: 0.5, ny: 0.74, h: 47 }, farm: 0.7, shin: 0.84 },
  sparky: { torso: { neck: 0.03, hip: 0.9, nx: 0.458, bs: [0.14, 0.27], fs: [0.8, 0.22] }, head: { nx: 0.5, ny: 0.92, h: 50 }, farm: 0.66, shin: 0.84 },
  stacker: { torso: { neck: 0.03, hip: 0.9, nx: 0.5, bs: [0.2, 0.29], fs: [0.76, 0.22] }, head: { nx: 0.45, ny: 0.72, h: 48 }, farm: 0.65, shin: 0.84 },
  inspector: { torso: { neck: 0.03, hip: 0.55, nx: 0.441, bs: [0.28, 0.2], fs: [0.7, 0.12] }, head: { nx: 0.46, ny: 0.85, h: 50 }, farm: 0.72, shin: 0.88 },
  cleaner: { torso: { neck: 0.03, hip: 0.46, nx: 0.459, bs: [0.38, 0.15], fs: [0.71, 0.12] }, head: { nx: 0.52, ny: 0.82, h: 50 }, farm: 0.75, shin: 0.88 },
  drone: { torso: { neck: 0.03, hip: 0.9, nx: 0.475, bs: [0.22, 0.25], fs: [0.66, 0.14] }, head: { nx: 0.52, ny: 0.86, h: 47 }, farm: 0.7, shin: 0.84 },
  cook: { torso: { neck: 0.03, hip: 0.85, nx: 0.47, bs: [0.17, 0.25], fs: [0.66, 0.14] }, head: { nx: 0.6, ny: 0.89, h: 84, fy: 0.3 }, farm: 0.75, shin: 0.84 },
  guard: { torso: { neck: 0.03, hip: 0.92, nx: 0.435, bs: [0.23, 0.2], fs: [0.7, 0.13] }, head: { nx: 0.51, ny: 0.84, h: 50 }, farm: 0.75, shin: 0.84 },
};
// near arm (rooted on the big painted shoulder cap) is the rear/guard arm and goes over the torso;
// the lead arm hangs from the far shoulder and goes behind it
const PART_ORDER = ['bthigh', 'bshin', 'ffarm', 'fuarm', 'fthigh', 'fshin', 'torso', 'bfarm', 'buarm', 'head'] as const;
type PartKey = (typeof PART_ORDER)[number];

/** Atlas frames (optional): drop atlas.png/json per ASSETS_GUIDE.md and they replace the procedural body. */
export interface AtlasInfo { key: string; anims: Record<string, { frames: number; fps?: number; loop?: boolean }>; scale?: number; originY?: number }

export class FighterView {
  readonly g: Phaser.GameObjects.Graphics;
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private look: Look;
  private flash = 0;

  private parts: Partial<Record<PartKey, Phaser.GameObjects.Image>> = {};
  private fg: Phaser.GameObjects.Graphics;
  private rig: CutRig | null = null;
  private face: Phaser.GameObjects.Image | null = null;
  faceKey: string | null = null;

  constructor(private scene: Phaser.Scene, private charId: string, private atlas: AtlasInfo | null, depth: number, hd = true) {
    this.look = LOOKS[charId] ?? LOOKS.pyro!;
    this.g = scene.add.graphics().setDepth(depth);
    this.fg = scene.add.graphics().setDepth(depth + 0.6);
    const key = `cut_${charId}`;
    if (hd && !atlas && scene.textures.exists(key) && CUT_RIGS[charId]) {
      this.rig = CUT_RIGS[charId]!;
      try { this.pivots = measurePivots(scene, key, this.rig.shin, this.rig.farm); } catch { this.pivots = null; }
      PART_ORDER.forEach((k, i) => {
        const frame = k === 'torso' || k === 'head' ? k : k.slice(1);
        this.parts[k] = scene.add.image(0, 0, key, frame).setDepth(depth + 0.1 + i * 0.01).setVisible(false);
      });
    }
    if (atlas) {
      this.sprite = scene.add.sprite(0, 0, atlas.key).setDepth(depth).setOrigin(0.5, atlas.originY ?? 1);
      if (atlas.scale) this.sprite.setScale(atlas.scale);
    }
  }

  hitFlash(): void { this.flash = 4; this.recoil = 1; }

  /** Round-intro frame (or -1), set by the stage each render; drives the warm-up. */
  introT = -1;
  private act: IdleAct | null = null;
  // soft-ragdoll state (render only)
  private airT = 0;
  private groundT = -1;
  private downT = 0;
  private crumpling = false;
  private carry: { from: number; k: number } | null = null;
  private lastFeetX = NaN;
  private lastMode = '';
  /** screen offsets applied to [back, front] arm chains in the cut rig (props held in hands follow them) */
  armOff: [V, V] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private pivots: Record<string, Pivot> | null = null;
  private headPin: { n: V; c: V } | null = null;
  private floorY = NaN;
  private modeHit = false;
  /** >0 for one frame when a body slams into the floor (stage spawns dust / shake). */
  bodyImpact = 0;

  /** Body physics for knockdowns, KOs, throws and finisher victims. */
  private physicsPose(f: FighterState, pose: Pose): Pose {
    const ex = this.extra;
    if (ex.mode) {
      if (ex.mode !== this.lastMode) { this.lastMode = ex.mode; this.modeHit = false; }
      const t = ex.t ?? 0;
      switch (ex.mode) {
        case 'dizzy': return poseFor({ ...f, state: 'DIZZY', stateFrame: t });
        case 'lookup': { const d = poseFor({ ...f, state: 'DIZZY', stateFrame: t }); return { ...d, head: -28, lean: -8, fa: [70, 60], ba: [60, 70] }; }
        case 'frozen': return poseFor({ ...f, state: 'HITSTUN', frozen: true, stateFrame: 0 });
        case 'writhe': return writhe(t);
        case 'convulse': return convulse(t);
        case 'flail': return flail(t);
        case 'crumple': {
          if (t >= CRUMPLE_HIT && t < CRUMPLE_HIT + 20 && !this.modeHit) { this.modeHit = true; this.bodyImpact = 1; }
          return crumple(t);
        }
      }
    }
    this.lastMode = '';
    const st = f.state;
    if (st !== 'KNOCKDOWN' && st !== 'KO') { this.airT = 0; this.groundT = -1; this.downT = 0; this.crumpling = false; return pose; }
    const air = f.y > 0;
    if (this.downT === 0 && !air) this.crumpling = true; // knocked out on the spot: buckle and tip over
    this.downT++;
    if (this.crumpling && !air) {
      if (this.downT === CRUMPLE_HIT + 1) this.bodyImpact = 1;
      return crumple(this.downT - 1);
    }
    if (air) { this.crumpling = false; this.airT++; this.groundT = -1; return airTumble(this.airT, f.vy); }
    if (this.groundT < 0) { this.groundT = 0; this.bodyImpact = this.airT > 6 ? 1 : 0.6; }
    return impact(this.groundT++);
  }

  // ── secondary animation state (render-only) ──
  private lastPose: Pose | null = null;
  private fromPose: Pose | null = null;
  private blendT = 1;
  private blendDur = 1;
  private poseKey = '';
  private dirVis = 0;
  private recoil = 0;
  private landT = 0;
  private wasAir = false;
  justLanded = false;

  setDepth(d: number): void {
    this.g.setDepth(d);
    this.face?.setDepth(d + 0.25);
    PART_ORDER.forEach((k, i) => this.parts[k]?.setDepth(d + 0.1 + i * 0.01));
    this.fg.setDepth(d + 0.6);
  }

  /** worldToScreen: converts world px (x, feet y up) to screen coords. */
  /** Optional render-only overrides (finisher animations); never touches the simulation. */
  extra: { dx?: number; dy?: number; rot?: number; hidden?: boolean; charred?: number; iced?: boolean; mode?: 'dizzy' | 'lookup' | 'frozen' | 'writhe' | 'convulse' | 'flail' | 'crumple'; t?: number } = {};

  draw(f: FighterState, toScreen: (x: number, y: number) => V, scale: number, tick: number): void {
    const ex = this.extra;
    if (ex.hidden) { this.g.clear(); this.fg.clear(); this.face?.setVisible(false); this.sprite?.setVisible(false); for (const im of Object.values(this.parts)) im.setVisible(false); return; }
    let pose = sanitize(this.physicsPose(f, poseFor(f)));
    this.act = f.state === 'IDLE' && !ex.hidden && ex.rot === undefined ? idleAct(this.charId, f.stateFrame, this.introT) : null;
    if (this.act) pose = sanitize(applyIdle(pose, this.act));
    // crossfade between states so limbs never snap (attacks stay snappy)
    const key = `${f.state}:${f.moveId ?? ''}`;
    if (key !== this.poseKey) {
      const attack = f.state === 'ATTACK' || f.state === 'SPECIAL';
      this.fromPose = this.lastPose;
      this.blendT = 0;
      this.blendDur = attack ? 2 : f.state === 'HITSTUN' ? 2 : f.state === 'KNOCKDOWN' ? 5 : f.state === 'JUMP' ? 3 : 6;
      this.poseKey = key;
    }
    if (this.fromPose && this.blendT < this.blendDur) {
      this.blendT++;
      const k = this.blendT / this.blendDur;
      pose = blend(this.fromPose, pose, 1 - (1 - k) * (1 - k));
    }
    // landing squash
    const air = f.y > 0;
    this.justLanded = false;
    if (this.wasAir && !air && f.state !== 'KNOCKDOWN' && f.state !== 'KO') { this.landT = 8; this.justLanded = true; }
    this.wasAir = air;
    if (this.landT > 0) {
      const q = this.landT / 8;
      pose = { ...pose, hip: pose.hip - 18 * q, lean: pose.lean + 10 * q, fl: [pose.fl[0] + 30 * q, pose.fl[1] - 50 * q], bl: [pose.bl[0] + 20 * q, pose.bl[1] - 45 * q] };
      this.landT--;
    }
    // hit recoil spring (head snaps back, torso follows)
    if (this.recoil > 0.02) {
      const r = this.recoil;
      pose = { ...pose, lean: pose.lean - 16 * r, head: pose.head - 14 * r };
      this.recoil *= 0.8;
    }
    this.lastPose = pose;
    // smooth turn-around instead of an instant mirror
    if (this.dirVis === 0) this.dirVis = f.facing;
    this.dirVis += (f.facing - this.dirVis) * 0.45;
    if (Math.abs(this.dirVis - f.facing) < 0.02) this.dirVis = f.facing;
    if (ex.rot !== undefined) pose.body = ex.rot;
    const feet0 = toScreen(f.x / FP, f.y / FP);
    const feet = { x: feet0.x + (ex.dx ?? 0), y: feet0.y + (ex.dy ?? 0) };
    if (f.state === 'KNOCKDOWN' && f.stateFrame <= 1 && !this.carry && Number.isFinite(this.lastFeetX) && Math.abs(feet.x - this.lastFeetX) > 40 * scale) {
      this.carry = { from: this.lastFeetX, k: 0 };
    }
    if (this.carry) {
      const c = this.carry;
      c.k = Math.min(1, c.k + 1 / 13);
      const e = c.k < 0.5 ? 2 * c.k * c.k : 1 - Math.pow(-2 * c.k + 2, 2) / 2;
      feet.x = c.from + (feet.x - c.from) * e;
      feet.y -= Math.sin(Math.PI * c.k) * 70 * scale;
      pose = blend(thrownCarry(c.k), pose, Math.max(0, (c.k - 0.75) / 0.25));
      if (c.k >= 1) this.carry = null;
    }
    this.lastFeetX = feet0.x;
    if (this.sprite && this.atlas) {
      this.g.clear();
      this.drawSprite(f, feet, scale);
      return;
    }
    this.drawProcedural(f, pose, feet, scale, tick);
  }

  private drawSprite(f: FighterState, feet: V, scale: number): void {
    const a = this.atlas!;
    const name = animName(f);
    const info = a.anims[name] ?? a.anims.idle;
    const sp = this.sprite!;
    if (!info) return;
    const fps = info.fps ?? 12;
    let idx = Math.floor((f.stateFrame * fps) / 60);
    idx = info.loop === false ? Math.min(idx, info.frames - 1) : idx % info.frames;
    const frame = `${a.anims[name] ? name : 'idle'}_${String(idx + 1).padStart(2, '0')}`;
    if (sp.texture.has(frame)) sp.setFrame(frame);
    sp.setPosition(feet.x, feet.y).setFlipX(f.facing === -1).setScale((a.scale ?? 1) * scale);
    sp.setTint(f.frozen ? 0x9fdcff : this.flash-- > 0 ? 0xffffff : 0xffffff);
  }

  private trail: { a: V[]; c: number }[] = [];

  /**
   * HQ procedural body: tapered, shaded volumes (outline → base → core shadow → highlight → warm rim light),
   * layered costume, secondary motion (sash / coat tails / scarf follow velocity), strike trails.
   */
  private drawProcedural(f: FighterState, p: Pose, feet: V, s: number, tick: number): void {
    const g = this.g;
    const L = this.look;
    const dirSign: 1 | -1 = this.dirVis >= 0 ? 1 : -1;
    const dirScale = Math.max(0.12, Math.abs(this.dirVis)) * dirSign; // squashes through the turn
    const dir = dirSign;
    g.clear();
    if (L.style === 'granny') s *= 0.92;

    const body = rad(p.body);
    const cosB = Math.cos(body), sinB = Math.sin(body);
    const pivotY = p.hip;
    const lying = Math.abs(p.body) > 1;
    const restY = lying ? lerpN(p.hip, 9, Math.min(1, Math.abs(p.body) / 90)) : p.hip;
    let lift = (p.lift ?? 0) * s;
    const spin = rad(p.spin ?? 0);
    const cS = Math.cos(spin), sS = Math.sin(spin), spinC = p.hip + 22; // rotate around the body's centre of mass
    const rawPt = (x: number, y: number): V => {
      if (spin !== 0) {
        const ly = y - spinC;
        const rx = x * cS + ly * sS, ry = -x * sS + ly * cS; // + spin = forward roll
        x = rx; y = ry + spinC;
      }
      if (!lying) return { x: feet.x + x * dirScale * s, y: feet.y - y * s };
      const ly = y - pivotY;
      const rx = x * cosB - ly * sinB, ry = x * sinB + ly * cosB;
      return { x: feet.x + rx * dirScale * s, y: feet.y - (ry + restY) * s };
    };
    const pt = (x: number, y: number): V => { const q = rawPt(x, y); return { x: q.x, y: q.y - lift }; };

    // ── skeleton (local space: x forward, y up) ──
    const hip = { x: 0, y: p.hip };
    const lean = rad(p.lean);
    const up = { x: Math.sin(lean), y: Math.cos(lean) };
    const neck = { x: hip.x + up.x * SEG.torso, y: hip.y + up.y * SEG.torso };
    const shoulder = { x: hip.x + up.x * (SEG.torso - 7), y: hip.y + up.y * (SEG.torso - 7) };
    const limb = (root: V, a1: number, a2: number, l1: number, l2: number): [V, V] => {
      const t1 = rad(a1), t2 = rad(a1 + a2);
      const j = { x: root.x + Math.sin(t1) * l1, y: root.y - Math.cos(t1) * l1 };
      return [j, { x: j.x + Math.sin(t2) * l2, y: j.y - Math.cos(t2) * l2 }];
    };
    const bsh = { x: shoulder.x - 5, y: shoulder.y }, fsh = { x: shoulder.x + 4, y: shoulder.y };
    const [bae, baw] = limb(bsh, p.ba[0] + p.lean, p.ba[1], SEG.upperArm, SEG.foreArm);
    const [fae, faw] = limb(fsh, p.fa[0] + p.lean, p.fa[1], SEG.upperArm, SEG.foreArm);
    const bhip = { x: hip.x - 5, y: hip.y }, fhip = { x: hip.x + 5, y: hip.y };
    const [blk, bla] = limb(bhip, p.bl[0], p.bl[1], SEG.thigh, SEG.shin);
    const [flk, fla] = limb(fhip, p.fl[0], p.fl[1], SEG.thigh, SEG.shin);
    const hd = rad(p.lean + p.head);
    const headC = { x: neck.x + Math.sin(hd) * 14, y: neck.y + Math.cos(hd) * 14 };
    {
      const floorY = feet.y + (f.y / FP) * s;
      this.floorY = floorY;
      let maxY = -Infinity;
      const pts: V[] = [fla, bla, flk, blk, faw, baw, hip, neck, headC];
      const sp = this.rig ? this.pivots?.shin : undefined;
      if (sp) {
        // the painted shoe reaches below/ahead of the ankle joint: clamp its sole and toe too
        const k = SEG.shin / Math.max(1, Math.hypot(sp.bx - sp.ax, sp.by - sp.ay));
        for (const [K, A] of [[flk, fla], [blk, bla]] as const) {
          const ux = (A.x - K.x) / SEG.shin, uy = (A.y - K.y) / SEG.shin; // knee→ankle, local (y up)
          const nx = -uy, ny = ux; // forward perpendicular
          const down = (sp.h - sp.by) * k;
          // sole under the ankle only: the toe rotates with the shin, so clamping it would lift the whole body
          void nx; void ny;
          pts.push({ x: A.x + ux * down, y: A.y + uy * down });
        }
      }
      for (const q of pts) maxY = Math.max(maxY, rawPt(q.x, q.y).y + (q === hip || q === neck || q === headC ? 6 : sp ? 1 : 6) * s);
      if (lying || f.y === 0) lift = Math.max(0, maxY - floorY);
    }

    // ── colour helpers ──
    const flashing = this.flash > 0;
    if (this.flash > 0) this.flash--;
    const frozen = f.frozen || !!this.extra.iced;
    const char = this.extra.charred ?? 0;
    const tint = (c: number) => (flashing ? mix(c, 0xffffff, 0.75) : frozen ? mix(c, 0xa8e4ff, 0.55) : char > 0 ? mix(c, 0x1a1210, char) : c);
    const OUT = L.dark;
    const shade = (c: number) => mix(tint(c), 0x0a0614, 0.45);
    const hi = (c: number) => mix(tint(c), 0xffffff, 0.35);
    const rim = frozen ? 0xd8f6ff : L.style === 'brawler' ? 0xffb35a : 0x9fe4ff;
    const backDim = (c: number) => mix(c, 0x120a1c, 0.32);
    this.fg.clear();
    const useCut = !!this.rig;

    // tapered capsule with cylindrical shading; light comes from above (screen up)
    const vol = (A: V, B: V, rA: number, rB: number, c: number, opts: { outline?: boolean; rimOn?: boolean } = {}) => {
      const a = pt(A.x, A.y), b = pt(B.x, B.y);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len, ny = dx / len;
      if (ny > 0) { nx = -nx; ny = -ny; } // n points to the lit (upper) side
      const quad = (ra: number, rb: number, off: number, col: number, alpha: number) => {
        const ox = nx * off, oy = ny * off;
        g.fillStyle(col, alpha);
        g.fillPoints([
          new Phaser.Math.Vector2(a.x + nx * ra * s + ox, a.y + ny * ra * s + oy),
          new Phaser.Math.Vector2(b.x + nx * rb * s + ox, b.y + ny * rb * s + oy),
          new Phaser.Math.Vector2(b.x - nx * rb * s + ox, b.y - ny * rb * s + oy),
          new Phaser.Math.Vector2(a.x - nx * ra * s + ox, a.y - ny * ra * s + oy),
        ], true);
        g.fillCircle(a.x + ox, a.y + oy, ra * s);
        g.fillCircle(b.x + ox, b.y + oy, rb * s);
      };
      if (opts.outline !== false) quad(rA + 1.6, rB + 1.6, 0, OUT, 1);
      quad(rA, rB, 0, tint(c), 1);
      quad(rA * 0.55, rB * 0.55, -((rA + rB) / 2) * 0.42 * s, shade(c), 0.55);
      quad(rA * 0.28, rB * 0.28, ((rA + rB) / 2) * 0.45 * s, hi(c), 0.55);
      if (opts.rimOn) {
        // warm/cold rim on the side facing away from the camera light (backlight from braziers)
        const ox = -nx * ((rA + rB) / 2) * 0.85 * s, oy = -ny * ((rA + rB) / 2) * 0.85 * s;
        g.lineStyle(1.4 * s, rim, 0.55).lineBetween(a.x + ox, a.y + oy, b.x + ox, b.y + oy);
      }
    };
    const disc = (C: V, r: number, c: number) => {
      const q = pt(C.x, C.y);
      g.fillStyle(OUT, 1).fillCircle(q.x, q.y, (r + 1.6) * s);
      g.fillStyle(tint(c), 1).fillCircle(q.x, q.y, r * s);
      g.fillStyle(shade(c), 0.5).fillCircle(q.x - dir * r * 0.25 * s, q.y + r * 0.3 * s, r * 0.6 * s);
      g.fillStyle(hi(c), 0.55).fillCircle(q.x + dir * r * 0.2 * s, q.y - r * 0.35 * s, r * 0.32 * s);
    };
    const poly = (pts: V[], c: number, outline = true, alpha = 1) => {
      const v = pts.map((q) => { const w = pt(q.x, q.y); return new Phaser.Math.Vector2(w.x, w.y); });
      if (outline) g.lineStyle(3 * s, OUT, 1).strokePoints(v, true, true);
      g.fillStyle(c, alpha).fillPoints(v, true);
    };
    const along = (o: V, u: V, a: number, side: number) => ({ x: o.x + u.x * a + u.y * side, y: o.y + u.y * a - u.x * side });

    // ── ground shadow (soft, two layers) ──
    const floorY = feet.y + (f.y / FP) * s;
    const height = f.y / FP;
    const sw = (lying ? 120 : 64) * s * (1 - Math.min(0.5, height / 400));
    const shx = lying ? feet.x - dir * 40 * s : feet.x;
    g.fillStyle(0x000000, 0.22).fillEllipse(shx, floorY + 3, sw * 1.3, 14 * s);
    g.fillStyle(0x000000, 0.35).fillEllipse(shx, floorY + 3, sw * 0.8, 9 * s);

    // ── aura (charge / finisher / frozen) ──
    if ((p.glow ?? 0) > 0.05 || frozen) {
      const q = pt(shoulder.x, shoulder.y - 12);
      const k = frozen ? 0.6 : p.glow!;
      for (let i = 3; i >= 1; i--) g.fillStyle(frozen ? 0xa8e4ff : L.glow, 0.07 * k * i).fillCircle(q.x, q.y, (40 + i * 18 + Math.sin(tick / 3) * 4) * s);
    }

    // ── strike trail (active frames) ──
    const m = f.moveId;
    if ((f.state === 'ATTACK' || f.state === 'SPECIAL') && m && m !== 'throw' && m !== 'special1') {
      const kick = m === 'lk' || m === 'hk' || m === 'sweep' || m === 'jumpKick' || (m === 'special2' && traits(f.charId).s2 === 'slide');
      const tip = kick ? fla : faw;
      const P = pt(tip.x, tip.y);
      const tr = this.trail[0] ?? (this.trail[0] = { a: [], c: L.glow });
      tr.a.push(P);
      if (tr.a.length > 6) tr.a.shift();
      for (let i = 1; i < tr.a.length; i++) {
        const A = tr.a[i - 1]!, B = tr.a[i]!;
        g.lineStyle((3 + i * 2) * s, L.glow, 0.08 + i * 0.07).lineBetween(A.x, A.y, B.x, B.y);
      }
    } else if (this.trail[0]) this.trail[0].a.length = 0;

    const secondary = Math.max(-1, Math.min(1, -f.vx / 900)) * dir; // cloth lags behind movement
    const sway = Math.sin(tick / 7) * 3;

    if (useCut) {
      this.placeCut(pt, { hip, neck, headC, bsh, bae, baw, fsh, fae, faw, bhip, blk, bla, fhip, flk, fla }, s, dir, flashing, frozen, char);
    } else {
    // ── BACK LAYER: cloth tails, back leg, back arm ──
    if (L.style === 'hooded') {
      // coat tails behind the legs
      const w = { x: hip.x, y: hip.y - 4 };
      const tailLen = 46;
      const tx = -14 - secondary * 22 + sway * 0.5;
      poly([
        along(w, up, 0, -18), along(w, up, 0, 16),
        { x: w.x + 12 + tx * 0.4, y: w.y - tailLen }, { x: w.x - 20 + tx, y: w.y - tailLen + 6 },
      ], backDim(tint(L.top)));
    } else {
      // sash ends flutter behind
      const k = pt(hip.x - 10, hip.y + 2);
      const e1 = { x: k.x - dir * (18 + secondary * 18) * s, y: k.y + (14 + sway) * s };
      const e2 = { x: k.x - dir * (24 + secondary * 24) * s, y: k.y + (8 - sway) * s };
      g.lineStyle(5 * s, OUT, 1).lineBetween(k.x, k.y, e1.x, e1.y).lineBetween(k.x, k.y, e2.x, e2.y);
      g.lineStyle(3 * s, tint(L.accent), 1).lineBetween(k.x, k.y, e1.x, e1.y).lineBetween(k.x, k.y, e2.x, e2.y);
    }

    const legC = L.pants, bootC = L.style === 'hooded' ? 0x3a3f52 : L.style === 'granny' ? 0x4a3a32 : 0x2a1a14;
    vol(bhip, blk, 9, 7.5, backDim(legC));
    vol(blk, bla, 7.5, 5.5, backDim(legC));
    this.boot(pt, bla, blk, s, backDim(bootC), OUT, tint);
    const armC = L.style === 'brawler' ? L.skin : L.top;
    vol(bsh, bae, 7.5, 6, backDim(armC));
    vol(bae, baw, 6, 5, backDim(L.style === 'brawler' ? L.skin : L.top));
    this.hand(pt, baw, bae, s, backDim(L.style === 'brawler' ? 0xe9e2d6 : 0x2a3346), OUT, tint, false);

    // ── TORSO ──
    if (L.style === 'granny') {
      // cardigan over a round belly, buttons
      const torso = [along(shoulder, up, 4, -15), along(shoulder, up, 5, 15), along(hip, up, 18, 18), along(hip, up, 0, 15), along(hip, up, 0, -15), along(hip, up, 18, -16)];
      poly(torso, tint(L.top));
      poly([along(shoulder, up, 4, -15), along(shoulder, up, 4, -5), along(hip, up, 0, -8), along(hip, up, 0, -15)], shade(L.top), false, 0.5);
      poly([along(shoulder, up, 0, 6), along(shoulder, up, 0, 11), along(hip, up, 20, 14), along(hip, up, 20, 9)], hi(L.top), false, 0.35);
      for (let k = 0; k < 4; k++) { const b = pt(...xy(along(shoulder, up, 8 + k * 10, 6))); g.fillStyle(0xf0e0c0, 1).fillCircle(b.x, b.y, 2.2 * s); }
    } else if (L.style === 'hooded') {
      // long coat: shoulders → flared hem, with fold lines and a belt
      const hem = { x: hip.x, y: hip.y - 30 };
      const coat = [
        along(shoulder, up, 4, -15), along(shoulder, up, 4, 14),
        along(hip, up, 4, 13), { x: hem.x + 16 - secondary * 6, y: hem.y }, { x: hem.x - 20 - secondary * 10, y: hem.y + 3 },
        along(hip, up, 4, -15),
      ];
      poly(coat, tint(L.top));
      poly([along(shoulder, up, 4, -15), along(shoulder, up, 4, -4), along(hip, up, 0, -6), { x: hem.x - 20 - secondary * 10, y: hem.y + 3 }], shade(L.top), false, 0.45);
      poly([along(shoulder, up, 2, 6), along(shoulder, up, 2, 12), along(hip, up, 6, 11), along(hip, up, 6, 7)], hi(L.top), false, 0.5);
      // fold lines
      const f1 = pt(hip.x + 2, hip.y - 4), f2 = pt(hem.x + 4 - secondary * 4, hem.y + 2);
      g.lineStyle(1.5 * s, shade(L.top), 0.8).lineBetween(f1.x, f1.y, f2.x, f2.y);
      // belt + trim
      const b1 = pt(...xy(along(hip, up, 10, -15))), b2 = pt(...xy(along(hip, up, 10, 14)));
      g.lineStyle(5 * s, OUT, 1).lineBetween(b1.x, b1.y, b2.x, b2.y);
      g.lineStyle(3 * s, tint(0x2a4e78), 1).lineBetween(b1.x, b1.y, b2.x, b2.y);
      const t1 = pt(...xy(along(shoulder, up, 3, 2))), t2 = pt(...xy(along(hip, up, 0, 2)));
      g.lineStyle(2.5 * s, tint(L.accent), 0.9).lineBetween(t1.x, t1.y, t2.x, t2.y);
    } else {
      // muscular torso + tank top
      const chest = [
        along(shoulder, up, 4, -14), along(shoulder, up, 6, 15),
        along(hip, up, 14, 12), along(hip, up, 0, 11), along(hip, up, 0, -12), along(hip, up, 14, -13),
      ];
      poly(chest, tint(L.style === 'worker' ? L.top : L.skin));
      // tank top (leaves shoulders bare)
      poly([along(shoulder, up, 0, -10), along(shoulder, up, 1, 11), along(hip, up, 10, 12), along(hip, up, 0, 11), along(hip, up, 0, -12), along(hip, up, 10, -13)], tint(L.top), false);
      poly([along(shoulder, up, 0, -10), along(shoulder, up, 0, -2), along(hip, up, 0, -6), along(hip, up, 0, -12)], shade(L.top), false, 0.5);
      poly([along(shoulder, up, -2, 5), along(shoulder, up, -2, 9), along(hip, up, 14, 10), along(hip, up, 14, 7)], hi(L.top), false, 0.35);
      // pec line + abs hint through the shirt
      const p1 = pt(...xy(along(shoulder, up, -10, -6))), p2 = pt(...xy(along(shoulder, up, -12, 9)));
      g.lineStyle(1.4 * s, shade(L.top), 0.7).lineBetween(p1.x, p1.y, p2.x, p2.y);
      // sash belt
      const b1 = pt(...xy(along(hip, up, 3, -13))), b2 = pt(...xy(along(hip, up, 3, 12)));
      g.lineStyle(8 * s, OUT, 1).lineBetween(b1.x, b1.y, b2.x, b2.y);
      g.lineStyle(6 * s, tint(L.accent), 1).lineBetween(b1.x, b1.y, b2.x, b2.y);
      g.lineStyle(2 * s, hi(L.accent), 0.6).lineBetween(b1.x, b1.y - 2 * s, b2.x, b2.y - 2 * s);
    }
    // neck
    vol(neck, { x: neck.x + up.x * 6, y: neck.y + up.y * 6 }, 5.5, 5, L.skin, { outline: false });

    // ── HEAD ──
    this.head(pt, headC, hd, s, dir, tick, f, tint, shade, hi, OUT, secondary);

    // ── FRONT LAYER: front leg, front arm ──
    vol(fhip, flk, 9.5, 8, legC, { rimOn: true });
    vol(flk, fla, 8, 6, legC, { rimOn: true });
    this.boot(pt, fla, flk, s, bootC, OUT, tint);
    if (L.style === 'granny') {
      vol(fsh, fae, 8, 7, L.top, { rimOn: true });
      vol(fae, faw, 7, 6, L.top, { rimOn: true });
    } else if (L.style === 'brawler') {
      vol(fsh, fae, 8.5, 6.5, L.skin, { rimOn: true }); // deltoid → biceps
      vol(fae, faw, 6.5, 5.2, L.skin, { rimOn: true });
    } else {
      vol(fsh, fae, 8, 7, L.top, { rimOn: true }); // wide sleeve
      vol(fae, faw, 7, 6.5, L.top, { rimOn: true });
    }
    this.hand(pt, faw, fae, s, L.style === 'brawler' ? 0xe9e2d6 : L.style === 'granny' ? L.skin : 0x2a3346, OUT, tint, true);
    if (L.style === 'granny') {
      // rolling pin held in the front fist, continuing the forearm line
      const dx = faw.x - fae.x, dy = faw.y - fae.y, ln = Math.hypot(dx, dy) || 1;
      const a = { x: faw.x - (dx / ln) * 6, y: faw.y - (dy / ln) * 6 }, b = { x: faw.x + (dx / ln) * 40, y: faw.y + (dy / ln) * 40 };
      vol(a, b, 5.5, 5.5, 0xd9b47a);
      const hdl = { x: b.x + (dx / ln) * 8, y: b.y + (dy / ln) * 8 };
      vol(b, hdl, 2.5, 2.5, 0xa07a48);
      // long skirt over the thighs (drawn last so it covers both legs)
      const knee = { x: (flk.x + blk.x) / 2, y: Math.min(flk.y, blk.y) - 4 };
      const spread = Math.max(18, Math.abs(flk.x - blk.x) * 0.7 + 16);
      poly([along(hip, up, 6, -17), along(hip, up, 6, 17), { x: knee.x + spread, y: knee.y - 6 }, { x: knee.x - spread - secondary * 4, y: knee.y - 6 }], tint(0x3d2f4a));
      poly([along(hip, up, 6, -17), along(hip, up, 6, -6), { x: knee.x - spread * 0.3, y: knee.y - 6 }, { x: knee.x - spread - secondary * 4, y: knee.y - 6 }], shade(0x3d2f4a), false, 0.5);
      const hemA = pt(knee.x - spread, knee.y - 4), hemB = pt(knee.x + spread, knee.y - 4);
      g.lineStyle(3 * s, tint(L.accent), 0.9).lineBetween(hemA.x, hemA.y, hemB.x, hemB.y);
    }

    }
    const sh = skillHand(f);
    if (sh) {
      drawIdleProp(useCut ? this.fg : g, { pose: p, w: 1, prop: sh.prop, u: sh.u, t: sh.t }, { faw, baw, fae, bae, headC, neck, fla }, pt, s, dir, tick, this.look.dark, useCut ? this.armOff : undefined);
    } else if (this.act && this.act.prop !== 'none' && this.act.w > 0.05) {
      drawIdleProp(useCut ? this.fg : g, this.act, { faw, baw, fae, bae, headC, neck, fla }, pt, s, dir, tick, this.look.dark, useCut ? this.armOff : undefined);
    }
    // ── status FX ──
    this.placeFace(pt(headC.x, headC.y), pt(neck.x, neck.y), s, dir, flashing, frozen, char);
    const gS = useCut ? this.fg : g;
    if (f.state === 'DIZZY') {
      const H = pt(headC.x, headC.y);
      for (let i = 0; i < 3; i++) {
        const a = tick / 8 + (i * Math.PI * 2) / 3;
        gS.fillStyle(0xffe14a, 1).fillCircle(H.x + Math.cos(a) * 18 * s, H.y - 26 * s + Math.sin(a) * 5 * s, 3.5 * s);
      }
    }
    if (frozen) {
      // ice crust shards on the body
      for (const q of [neck, hip, flk, fae]) {
        const w = pt(q.x, q.y);
        gS.fillStyle(0xe8fbff, 0.75).fillTriangle(w.x - 6 * s, w.y + 4 * s, w.x + 2 * s, w.y - 10 * s, w.x + 7 * s, w.y + 5 * s);
      }
    }
  }

  /** Player's own stylised face replaces the character's head (render only). */
  private placeFace(H0: V, N0: V, s: number, dir: number, flashing: boolean, frozen: boolean, char: number): void {
    const pin = this.parts.head && this.rig ? this.headPin : null;
    const H = pin ? pin.c : H0, N = pin ? pin.n : N0;
    const key = this.faceKey;
    const ready = !!key && this.scene.textures.exists(key);
    if (!ready) { this.face?.setVisible(false); this.parts.head?.setAlpha(1); return; }
    if (!this.face || this.face.texture.key !== key) {
      this.face?.destroy();
      this.face = this.scene.add.image(0, 0, key!).setDepth((this.g.depth ?? 10) + 0.25);
    }
    const im = this.face;
    const ang = Math.atan2(H.y - N.y, H.x - N.x) + Math.PI / 2;
    const head = this.parts.head;
    if (head && this.rig) {
      // cut-out rig: keep the painted head (hair, neck, ears) and lay the face over its face area
      const r = this.rig.head, hh = r.h * s;
      const up = { x: Math.sin(ang), y: -Math.cos(ang) };
      const fw = { x: Math.cos(ang) * dir, y: Math.sin(ang) * dir };
      const ux = (r.ny - 1 + (r.fy ?? 0.5)) * hh, fx = (0.56 - r.nx) * hh * 0.9;
      const cx = N.x + up.x * ux + fw.x * fx, cy = N.y + up.y * ux + fw.y * fx;
      head.setVisible(true);
      im.setVisible(true).setPosition(cx, cy).setRotation(ang).setFlipX(dir < 0).setScale((Math.min(hh, 52 * s) * 0.66) / im.width);
    } else {
      this.parts.head?.setVisible(false);
      const diam = (this.look.style === 'granny' ? 38 : 40) * s;
      im.setVisible(true).setPosition(H.x, H.y - 3 * s).setRotation(ang).setFlipX(dir < 0).setScale(diam / im.width);
    }
    if (flashing) im.setTintFill(0xffffff);
    else im.setTint(frozen ? 0xa8e4ff : char > 0 ? mix(0xffffff, 0x2a2020, char) : 0xffffff);
  }

  private placeCut(
    pt: (x: number, y: number) => V, j: Record<string, V>, s: number, dir: number, flashing: boolean, frozen: boolean, char: number,
  ): void {
    const rig = this.rig!;
    const P = (q: V) => pt(q.x, q.y);
    const tintFor = (back: boolean) => {
      let c = 0xffffff;
      if (frozen) c = 0xa8e4ff;
      else if (char > 0) c = mix(0xffffff, 0x2a2020, char);
      if (back) c = mix(c, 0x40304a, 0.14); // light depth shading only: stronger reads as a different garment
      return c;
    };
    const piv = this.pivots;
    const limb = (k: PartKey, A: V, B: V, aFrac: number, bFrac: number, back: boolean, off: V = { x: 0, y: 0 }) => {
      const im = this.parts[k]!;
      const a0 = P(A), b0 = P(B);
      const a = { x: a0.x + off.x, y: a0.y + off.y }, b = { x: b0.x + off.x, y: b0.y + off.y };
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const boneAng = Math.atan2(b.y - a.y, b.x - a.x);
      const pv = piv?.[k.slice(1)];
      if (pv) {
        // rotate around the measured joint and align the image's own joint-to-joint axis with the bone
        const fx = dir < 0 ? -1 : 1;
        const ix = (pv.bx - pv.ax) * fx, iy = pv.by - pv.ay;
        const sc = len / Math.max(1, Math.hypot(ix, iy));
        im.setVisible(true).setFlipX(dir < 0).setOrigin(dir < 0 ? 1 - pv.ax / pv.w : pv.ax / pv.w, pv.ay / pv.h)
          .setPosition(a.x, a.y).setRotation(boneAng - Math.atan2(iy, ix)).setScale(sc);
      } else {
        const fh = im.frame.height;
        const sc = len / Math.max(1, (bFrac - aFrac) * fh);
        im.setVisible(true).setFlipX(dir < 0).setOrigin(0.5, aFrac).setPosition(a.x, a.y)
          .setRotation(boneAng - Math.PI / 2).setScale(sc);
      }
      if (flashing) im.setTintFill(0xffffff); else im.setTint(tintFor(back));
    };
    // torso first: its painted shoulders become the arm roots
    const T = rig.torso;
    const tim = this.parts.torso!;
    const th = P(j.hip!), tn = P(j.neck!);
    const tlen = Math.hypot(tn.x - th.x, tn.y - th.y);
    const tsc = tlen / Math.max(1, (T.hip - T.neck) * tim.frame.height);
    const nx = T.nx ?? 0.5;
    const ox = dir < 0 ? 1 - nx : nx;
    const trot = Math.atan2(tn.y - th.y, tn.x - th.x) + Math.PI / 2;
    tim.setVisible(true).setFlipX(dir < 0).setOrigin(ox, T.hip).setPosition(th.x, th.y).setRotation(trot).setScale(tsc);
    {
      const fh = tim.frame.height, floor = this.floorY;
      const bottom = th.y + (1 - T.hip) * fh * tsc * Math.cos(trot);
      if (Number.isFinite(floor) && Math.abs(trot) < 0.7 && bottom > floor) {
        const keep = Math.max(T.hip * fh + 4, fh - (bottom - floor) / Math.max(0.2, Math.cos(trot)) / tsc);
        tim.setCrop(0, 0, tim.frame.width, keep);
      } else tim.setCrop();
    }
    if (flashing) tim.setTintFill(0xffffff); else tim.setTint(tintFor(false));
    const tw = tim.frame.width * tsc, thh = tim.frame.height * tsc, cr = Math.cos(trot), sr = Math.sin(trot);
    const onTorso = (u: number, v: number): V => {
      const x = ((dir < 0 ? 1 - u : u) - ox) * tw, y = (v - T.hip) * thh;
      return { x: th.x + x * cr - y * sr, y: th.y + x * sr + y * cr };
    };
    const shift = (root: V, anchor: [number, number] | undefined): V => {
      if (!anchor) return { x: 0, y: 0 };
      const a = onTorso(anchor[0], anchor[1]), r = P(root);
      return { x: a.x - r.x, y: a.y - r.y };
    };
    const offB = shift(j.bsh!, T.bs), offF = shift(j.fsh!, T.fs);
    limb('bthigh', j.bhip!, j.blk!, 0.08, 0.92, true);
    limb('bshin', j.blk!, j.bla!, 0.07, rig.shin, true);
    limb('buarm', j.bsh!, j.bae!, 0.1, 0.9, false, offB);
    limb('bfarm', j.bae!, j.baw!, 0.08, rig.farm, false, offB);
    limb('fthigh', j.fhip!, j.flk!, 0.08, 0.92, false);
    limb('fshin', j.flk!, j.fla!, 0.07, rig.shin, false);
    {
      const im = this.parts.head!;
      // the head is pinned inside the painted collar (torso.nk), not on the torso's top edge
      const n = T.nk !== undefined ? onTorso(nx, T.nk) : P(j.neck!), c0 = P(j.headC!), n0 = P(j.neck!);
      const c = { x: n.x + (c0.x - n0.x), y: n.y + (c0.y - n0.y) };
      this.headPin = { n, c };
      const sc = (rig.head.h * s) / im.frame.height;
      im.setVisible(true).setFlipX(dir < 0).setOrigin(dir < 0 ? 1 - rig.head.nx : rig.head.nx, rig.head.ny).setPosition(n.x, n.y)
        .setRotation(Math.atan2(c.y - n.y, c.x - n.x) + Math.PI / 2).setScale(sc);
      if (flashing) im.setTintFill(0xffffff); else im.setTint(tintFor(false));
    }
    limb('fuarm', j.fsh!, j.fae!, 0.1, 0.9, true, offF);
    limb('ffarm', j.fae!, j.faw!, 0.08, rig.farm, true, offF);
    this.armOff = [offB, offF];
    if ((globalThis as { __rigDebug?: boolean }).__rigDebug) {
      const fg = this.fg;
      const L = (a: V, b: V, c: number, off: V = { x: 0, y: 0 }) => { const A = P(a), B = P(b); fg.lineStyle(2, c, 0.95).lineBetween(A.x + off.x, A.y + off.y, B.x + off.x, B.y + off.y); };
      const dot = (q: V, c: number, r = 3) => fg.fillStyle(0x000000, 1).fillCircle(q.x, q.y, r + 1.2).fillStyle(c, 1).fillCircle(q.x, q.y, r);
      L(j.hip!, j.neck!, 0xffffff); L(j.neck!, j.headC!, 0xffffff);
      L(j.bhip!, j.blk!, 0x4060ff); L(j.blk!, j.bla!, 0x4060ff); L(j.fhip!, j.flk!, 0xff4040); L(j.flk!, j.fla!, 0xff4040);
      L(j.bsh!, j.bae!, 0x40e0ff, offB); L(j.bae!, j.baw!, 0x40e0ff, offB); L(j.fsh!, j.fae!, 0xffe040, offF); L(j.fae!, j.faw!, 0xffe040, offF);
      // parents: painted neck (magenta), hip (white), shoulder anchors (back cyan / front yellow), head attach (red)
      dot(onTorso(T.nx ?? 0.5, T.neck), 0xff40ff); dot(th, 0xffffff);
      if (T.bs) dot(onTorso(T.bs[0], T.bs[1]), 0x40e0ff, 4);
      if (T.fs) dot(onTorso(T.fs[0], T.fs[1]), 0xffe040, 4);
      dot(T.nk !== undefined ? onTorso(T.nx ?? 0.5, T.nk) : P(j.neck!), 0xff3030, 2.5);
    }
    if (this.look.style === 'granny') {
      // rolling pin in front of the hand
      const fae = j.fae!, faw = j.faw!;
      const dx = faw.x - fae.x, dy = faw.y - fae.y, ln = Math.hypot(dx, dy) || 1;
      const a0 = P({ x: faw.x - (dx / ln) * 8, y: faw.y - (dy / ln) * 8 }), b0 = P({ x: faw.x + (dx / ln) * 42, y: faw.y + (dy / ln) * 42 });
      const a = { x: a0.x + offF.x, y: a0.y + offF.y }, b = { x: b0.x + offF.x, y: b0.y + offF.y };
      this.fg.lineStyle(13 * s, this.look.dark, 1).lineBetween(a.x, a.y, b.x, b.y);
      this.fg.lineStyle(10 * s, flashing ? 0xffffff : 0xd9b47a, 1).lineBetween(a.x, a.y, b.x, b.y);
      this.fg.lineStyle(3 * s, 0xf2d9a8, 0.7).lineBetween(a.x, a.y - 2 * s, b.x, b.y - 2 * s);
    }
  }

  private head(
    pt: (x: number, y: number) => V, c: V, hd: number, s: number, dir: number, tick: number, f: FighterState,
    tint: (c: number) => number, shade: (c: number) => number, hi: (c: number) => number, OUT: number, secondary: number,
  ): void {
    const g = this.g, L = this.look;
    const H = pt(c.x, c.y);
    const fwd = { x: Math.cos(hd), y: -Math.sin(hd) }; // local forward rotated by head tilt
    const loc = (fx: number, fy: number) => pt(c.x + fwd.x * fx + Math.sin(hd) * fy, c.y + fwd.y * fx + Math.cos(hd) * fy);
    const R = SEG.head + 1;
    if (L.style === 'brawler') {
      // hair spikes (behind the skull), flickering like flame
      for (let i = 0; i < 6; i++) {
        const a = -0.9 + i * 0.42;
        const len = 14 + ((i * 7) % 5) + Math.sin(tick / 4 + i) * 2;
        const base1 = loc(Math.sin(a - 0.2) * R - 3, Math.cos(a - 0.2) * R);
        const base2 = loc(Math.sin(a + 0.2) * R - 3, Math.cos(a + 0.2) * R);
        const tip = loc(Math.sin(a) * (R + len) - 8 - secondary * 4, Math.cos(a) * (R + len));
        g.fillStyle(OUT, 1).fillTriangle(base1.x, base1.y, base2.x, base2.y, tip.x, tip.y);
        g.fillStyle(tint(i % 2 ? 0xd94f12 : 0xff8a1f), 1).fillTriangle(base1.x, base1.y + 1, base2.x, base2.y + 1, (tip.x * 0.9 + H.x * 0.1), (tip.y * 0.9 + H.y * 0.1));
        const mid = { x: (base1.x + base2.x) / 2, y: (base1.y + base2.y) / 2 };
        g.fillStyle(tint(0xffd36a), 0.8).fillTriangle(mid.x - 2 * s, mid.y, mid.x + 2 * s, mid.y, (tip.x * 0.6 + mid.x * 0.4), (tip.y * 0.6 + mid.y * 0.4));
      }
    }
    // skull + jaw
    g.fillStyle(OUT, 1).fillCircle(H.x, H.y, (R + 1.8) * s);
    const jaw = loc(5, -8);
    g.fillStyle(OUT, 1).fillCircle(jaw.x, jaw.y, 8.6 * s);
    g.fillStyle(tint(L.skin), 1).fillCircle(H.x, H.y, R * s).fillCircle(jaw.x, jaw.y, 7 * s);
    g.fillStyle(shade(L.skin), 0.45).fillCircle(H.x - dir * 4 * s, H.y + 3 * s, R * 0.7 * s);
    g.fillStyle(hi(L.skin), 0.45).fillCircle(H.x + dir * 3 * s, H.y - 5 * s, R * 0.35 * s);
    const eye = loc(8, 1);
    const hurt = f.state === 'HITSTUN' || f.state === 'KNOCKDOWN' || f.state === 'KO' || f.state === 'DIZZY';
    if (L.style === 'granny') {
      // grey bun behind, red headscarf with knot under the chin, round glasses
      const bun = loc(-12, 8);
      g.fillStyle(OUT, 1).fillCircle(bun.x, bun.y, 8 * s);
      g.fillStyle(tint(0xc8c4c0), 1).fillCircle(bun.x, bun.y, 6.5 * s);
      const sc1 = loc(-R - 2, 2), sc2 = loc(R - 2, 10), sc3 = loc(2, R + 4), sc4 = loc(-6, -12);
      g.fillStyle(OUT, 1).fillTriangle(sc1.x, sc1.y, sc3.x, sc3.y, sc2.x, sc2.y);
      g.fillStyle(tint(L.accent), 1).fillTriangle(sc1.x, sc1.y + 1, sc3.x, sc3.y + 1.5, sc2.x - 1, sc2.y + 1);
      for (let k = 0; k < 3; k++) { const d = loc(-4 + k * 5, 8 + (k % 2) * 3); g.fillStyle(0xfff0c0, 0.9).fillCircle(d.x, d.y, 1.6 * s); }
      g.lineStyle(3 * s, tint(L.accent), 1).lineBetween(sc1.x, sc1.y, sc4.x, sc4.y);
      g.fillStyle(tint(L.accent), 1).fillCircle(sc4.x, sc4.y, 3.5 * s);
      g.lineStyle(1.6 * s, 0x2a2020, 1).strokeCircle(eye.x, eye.y, 4 * s);
      const brg = loc(4, 1); g.lineBetween(brg.x, brg.y, eye.x - dir * 4 * s, eye.y);
      g.fillStyle(0x2a2020, 1).fillRect(eye.x - 1 * s, eye.y - 1 * s, 2 * s, 2 * s);
      const mo = loc(7, -8);
      g.lineStyle(1.4 * s, 0x6a2a2a, 1).lineBetween(mo.x - 3 * s, mo.y, mo.x + 2 * s, mo.y + (hurt ? -1 : 1) * s);
    } else if (L.style === 'hooded') {
      // hood
      const back = loc(-9, 4), top = loc(1, 15);
      g.fillStyle(OUT, 1).fillCircle(back.x, back.y, (R + 3) * s).fillCircle(top.x, top.y, (R - 2) * s);
      g.fillStyle(tint(L.top), 1).fillCircle(back.x, back.y, (R + 1.5) * s).fillCircle(top.x, top.y, (R - 3.5) * s);
      g.fillStyle(shade(L.top), 0.5).fillCircle(back.x - dir * 3 * s, back.y + 4 * s, R * 0.8 * s);
      // face in shadow + glowing eyes
      g.fillStyle(0x0d1a2a, 0.35).fillCircle(eye.x - dir * 3 * s, eye.y + 2 * s, 8 * s);
      const glow = hurt ? 0.4 : 1;
      g.fillStyle(0x6fd3ff, 0.35 * glow).fillCircle(eye.x, eye.y, 5 * s);
      g.fillStyle(0xdff8ff, glow).fillRect(eye.x - 2.5 * s, eye.y - 1 * s, 5 * s, 2 * s);
      // scarf over mouth, tail flutters behind
      const sc = loc(4, -7);
      g.fillStyle(OUT, 1).fillRoundedRect(sc.x - 11 * s, sc.y - 5 * s, 22 * s, 10 * s, 3 * s);
      g.fillStyle(tint(L.accent), 1).fillRoundedRect(sc.x - 10 * s, sc.y - 4 * s, 20 * s, 8 * s, 3 * s);
      const tail1 = loc(-10, -6);
      const tl = { x: tail1.x - dir * (16 + secondary * 20) * s, y: tail1.y + (6 + Math.sin(tick / 6) * 3) * s };
      g.lineStyle(6 * s, OUT, 1).lineBetween(tail1.x, tail1.y, tl.x, tl.y);
      g.lineStyle(4 * s, tint(L.accent), 1).lineBetween(tail1.x, tail1.y, tl.x, tl.y);
    } else if (L.style === 'worker') {
      // cap / helmet in the trade colour
      if (L.hat !== undefined) {
        const c1 = loc(-R - 1, 3), c2 = loc(R + 1, 4), top = loc(0, R + 3), peak = loc(R + 9, 3);
        g.fillStyle(OUT, 1).fillTriangle(c1.x, c1.y, c2.x, c2.y, top.x, top.y).fillCircle((c1.x + c2.x) / 2, (c1.y + c2.y) / 2 - 4 * s, (R - 1) * s);
        g.fillStyle(tint(L.hat), 1).fillCircle((c1.x + c2.x) / 2, (c1.y + c2.y) / 2 - 4 * s, (R - 2.5) * s);
        g.lineStyle(4 * s, tint(L.hat), 1).lineBetween(c2.x, c2.y, peak.x, peak.y);
      }
      g.fillStyle(0x1a0c08, 1).fillRect(eye.x - 3 * s, eye.y - 3.5 * s, 6 * s, 1.6 * s);
      g.fillStyle(hurt ? 0x1a0c08 : 0xffffff, 1).fillRect(eye.x - 1.5 * s, eye.y - 1.5 * s, 3 * s, 2.5 * s);
      if (!hurt) g.fillStyle(0x1a0c08, 1).fillRect(eye.x + (dir > 0 ? 0 : -1) * s, eye.y - 1.2 * s, 1.5 * s, 2 * s);
      const mo = loc(7, -8);
      g.lineStyle(1.4 * s, 0x5a2a1a, 1).lineBetween(mo.x - 2.5 * s, mo.y, mo.x + 2.5 * s, mo.y);
    } else {
      // headband with flowing tails
      const hb1 = loc(-R, 4), hb2 = loc(R - 1, 5);
      g.lineStyle(5 * s, OUT, 1).lineBetween(hb1.x, hb1.y, hb2.x, hb2.y);
      g.lineStyle(3.2 * s, tint(0xc8261a), 1).lineBetween(hb1.x, hb1.y, hb2.x, hb2.y);
      const t2 = { x: hb1.x - dir * (14 + secondary * 18) * s, y: hb1.y + (8 + Math.sin(tick / 5) * 4) * s };
      g.lineStyle(3 * s, tint(0xc8261a), 1).lineBetween(hb1.x, hb1.y, t2.x, t2.y);
      // brow + eye
      g.fillStyle(0x1a0c08, 1).fillRect(eye.x - 3 * s, eye.y - 3.5 * s, 6 * s, 1.6 * s);
      g.fillStyle(hurt ? 0x1a0c08 : 0xffffff, 1).fillRect(eye.x - 1.5 * s, eye.y - 1.5 * s, 3 * s, 2.5 * s);
      if (!hurt) g.fillStyle(0x1a0c08, 1).fillRect(eye.x + (dir > 0 ? 0 : -1) * s, eye.y - 1.2 * s, 1.5 * s, 2 * s);
      // mouth (gritted when attacking)
      const mo = loc(7, -8);
      g.lineStyle(1.4 * s, 0x5a2a1a, 1).lineBetween(mo.x - 2.5 * s, mo.y, mo.x + 2.5 * s, mo.y);
    }
  }

  private boot(pt: (x: number, y: number) => V, ankle: V, knee: V, s: number, c: number, OUT: number, tint: (c: number) => number): void {
    const dx = ankle.x - knee.x, dy = ankle.y - knee.y, len = Math.hypot(dx, dy) || 1;
    const toe = { x: ankle.x + (-dy / len) * 13, y: ankle.y + (dx / len) * 13 };
    const heel = { x: ankle.x - (-dy / len) * 3, y: ankle.y - (dx / len) * 3 };
    const A = pt(heel.x, heel.y), T = pt(toe.x, toe.y);
    this.g.lineStyle(11 * s, OUT, 1).lineBetween(A.x, A.y, T.x, T.y);
    this.g.lineStyle(8 * s, tint(c), 1).lineBetween(A.x, A.y, T.x, T.y);
    this.g.lineStyle(2 * s, mix(tint(c), 0xffffff, 0.3), 0.6).lineBetween(A.x, A.y - 2.5 * s, T.x, T.y - 2.5 * s);
  }

  private hand(pt: (x: number, y: number) => V, w: V, elbow: V, s: number, c: number, OUT: number, tint: (c: number) => number, front: boolean): void {
    const dx = w.x - elbow.x, dy = w.y - elbow.y, len = Math.hypot(dx, dy) || 1;
    const k = { x: w.x + (dx / len) * 4, y: w.y + (dy / len) * 4 };
    const P = pt(k.x, k.y);
    this.g.fillStyle(OUT, 1).fillCircle(P.x, P.y, 8.2 * s);
    this.g.fillStyle(tint(c), 1).fillCircle(P.x, P.y, 6.6 * s);
    if (front) {
      // wrap / knuckle lines
      this.g.lineStyle(1.2 * s, mix(tint(c), 0x000000, 0.35), 0.8).strokeCircle(P.x, P.y, 4 * s);
      this.g.fillStyle(0xffffff, 0.35).fillCircle(P.x - 1.5 * s, P.y - 2.5 * s, 2 * s);
    }
  }

  destroy(): void {
    this.g.destroy();
    this.fg.destroy();
    this.face?.destroy();
    for (const im of Object.values(this.parts)) im.destroy();
    this.sprite?.destroy();
  }
}

export function animName(f: FighterState): string {
  switch (f.state) {
    case 'IDLE': return 'idle';
    case 'WALK_FWD': return 'walk';
    case 'WALK_BACK': return 'walk_back';
    case 'CROUCH': return 'crouch';
    case 'JUMP': return 'jump';
    case 'BLOCK_HIGH': return 'block';
    case 'BLOCK_LOW': return 'block_low';
    case 'BLOCKSTUN': return f.blockLow ? 'block_low' : 'block';
    case 'ATTACK': case 'SPECIAL': return (f.moveId ?? 'lp').toLowerCase();
    case 'HITSTUN': return 'hit';
    case 'KNOCKDOWN': return 'knockdown';
    case 'WAKEUP': return 'wakeup';
    case 'DIZZY': return 'dizzy';
    case 'FATALITY': return 'finisher';
    case 'VICTORY': return 'victory';
    case 'KO': return 'ko';
    default: return 'idle';
  }
}

export function lerpN(a: number, b: number, t: number): number { return a + (b - a) * t; }

export function mix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}
