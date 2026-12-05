import Phaser from 'phaser';
import { FP, type FighterState } from '@ak/shared';
import { poseFor, type Pose } from './pose';

/** Original character looks (not based on any existing franchise). */
export interface Look {
  skin: number; top: number; pants: number; accent: number; dark: number; glow: number;
  style: 'brawler' | 'hooded';
}
export const LOOKS: Record<string, Look> = {
  pyro: { skin: 0xd99a6c, top: 0x2b2b2b, pants: 0x8c2a1c, accent: 0xff8a1f, dark: 0x1a0c08, glow: 0xffa030, style: 'brawler' },
  frost: { skin: 0xe8c4a8, top: 0xdfeaf2, pants: 0x2a4e78, accent: 0x6fd3ff, dark: 0x0d1a2a, glow: 0x9fe8ff, style: 'hooded' },
};

const SEG = { torso: 56, upperArm: 28, foreArm: 28, thigh: 40, shin: 40, head: 12 };
const rad = (d: number) => (d * Math.PI) / 180;

interface V { x: number; y: number }

/** Atlas frames (optional): drop atlas.png/json per ASSETS_GUIDE.md and they replace the procedural body. */
export interface AtlasInfo { key: string; anims: Record<string, { frames: number; fps?: number; loop?: boolean }>; scale?: number; originY?: number }

export class FighterView {
  readonly g: Phaser.GameObjects.Graphics;
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private look: Look;
  private flash = 0;

  constructor(private scene: Phaser.Scene, charId: string, private atlas: AtlasInfo | null, depth: number) {
    this.look = LOOKS[charId] ?? LOOKS.pyro!;
    this.g = scene.add.graphics().setDepth(depth);
    if (atlas) {
      this.sprite = scene.add.sprite(0, 0, atlas.key).setDepth(depth).setOrigin(0.5, atlas.originY ?? 1);
      if (atlas.scale) this.sprite.setScale(atlas.scale);
    }
  }

  hitFlash(): void { this.flash = 4; }

  /** worldToScreen: converts world px (x, feet y up) to screen coords. */
  draw(f: FighterState, toScreen: (x: number, y: number) => V, scale: number, tick: number): void {
    const pose = poseFor(f);
    const feet = toScreen(f.x / FP, f.y / FP);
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

  private drawProcedural(f: FighterState, p: Pose, feet: V, s: number, tick: number): void {
    const g = this.g;
    const L = this.look;
    const dir = f.facing;
    g.clear();

    // shadow
    const shadowY = feet.y + (f.y / FP) * s; // ground under fighter
    g.fillStyle(0x000000, 0.35).fillEllipse(feet.x, shadowY + 2, 60 * s, 10 * s);

    // forward kinematics in local space (x forward, y up), then rotate whole body & mirror
    // whole-body rotation pivots around the pelvis so a falling/lying body stays centred on f.x
    const body = rad(p.body);
    const cosB = Math.cos(body), sinB = Math.sin(body);
    const pivotY = p.hip;
    const lying = Math.abs(p.body) > 1;
    const restY = lying ? lerpN(p.hip, 9, Math.min(1, Math.abs(p.body) / 90)) : p.hip; // pelvis height once flat
    let lift = 0; // set below so no body part ever sinks through the floor
    const rawPt = (x: number, y: number): V => {
      if (!lying) return { x: feet.x + x * dir * s, y: feet.y - y * s };
      const lx = x, ly = y - pivotY;
      const rx = lx * cosB - ly * sinB, ry = lx * sinB + ly * cosB;
      return { x: feet.x + rx * dir * s, y: feet.y - (ry + restY) * s };
    };
    const pt = (x: number, y: number): V => { const q = rawPt(x, y); return { x: q.x, y: q.y - lift }; };
    const hip = { x: 0, y: p.hip };
    const lean = rad(p.lean);
    const neck = { x: hip.x + Math.sin(lean) * SEG.torso, y: hip.y + Math.cos(lean) * SEG.torso };
    const shoulder = { x: hip.x + Math.sin(lean) * (SEG.torso - 6), y: hip.y + Math.cos(lean) * (SEG.torso - 6) };
    const limb = (root: V, a1: number, a2: number, l1: number, l2: number): [V, V] => {
      const t1 = rad(a1), t2 = rad(a1 + a2);
      const j = { x: root.x + Math.sin(t1) * l1, y: root.y - Math.cos(t1) * l1 };
      const e = { x: j.x + Math.sin(t2) * l2, y: j.y - Math.cos(t2) * l2 };
      return [j, e];
    };
    // arms are measured from "down" relative to torso lean
    const [bae, baw] = limb(shoulder, p.ba[0] + p.lean, p.ba[1], SEG.upperArm, SEG.foreArm);
    const [fae, faw] = limb(shoulder, p.fa[0] + p.lean, p.fa[1], SEG.upperArm, SEG.foreArm);
    const [blk, bla] = limb(hip, p.bl[0], p.bl[1], SEG.thigh, SEG.shin);
    const [flk, fla] = limb(hip, p.fl[0], p.fl[1], SEG.thigh, SEG.shin);
    {
      // floor collision for the drawn body (only when standing on the ground)
      const floorY = feet.y + (f.y / FP) * s;
      const pad = 5 * s;
      const pts = [fla, bla, flk, blk, faw, baw, hip, neck];
      let maxY = -Infinity;
      for (const q of pts) maxY = Math.max(maxY, rawPt(q.x, q.y).y + pad);
      if (lying || f.y === 0) lift = Math.max(0, maxY - floorY);
    }

    const frozen = f.frozen;
    const flashing = this.flash > 0;
    if (this.flash > 0) this.flash--;
    const tint = (c: number) => (flashing ? 0xffffff : frozen ? mix(c, 0x9fdcff, 0.6) : c);
    const seg = (a: V, b: V, w: number, c: number) => {
      const A = pt(a.x, a.y), B = pt(b.x, b.y);
      g.lineStyle((w + 4) * s, L.dark, 1).lineBetween(A.x, A.y, B.x, B.y);
      g.lineStyle(w * s, tint(c), 1).lineBetween(A.x, A.y, B.x, B.y);
      g.fillStyle(tint(c), 1).fillCircle(B.x, B.y, (w / 2) * s);
    };
    const back = (c: number) => mix(c, 0x000000, 0.28);

    // glow aura while charging / finisher
    if (p.glow && p.glow > 0.05) {
      const c = pt(shoulder.x, shoulder.y - 10);
      g.fillStyle(L.glow, 0.18 * p.glow).fillCircle(c.x, c.y, (60 + Math.sin(tick / 3) * 6) * s);
    }

    // back limbs
    seg(hip, blk, 14, back(L.pants));
    seg(blk, bla, 12, back(L.pants));
    this.foot(pt, bla, blk, s, back(L.style === 'hooded' ? 0x3a3a46 : 0x222222), tint);
    seg(shoulder, bae, 11, back(L.style === 'hooded' ? L.top : L.skin));
    seg(bae, baw, 10, back(L.skin));
    this.fist(pt, baw, s, back(L.style === 'brawler' ? 0xeeeeee : L.skin), tint);

    // torso
    if (L.style === 'hooded') {
      // long coat: trapezoid from shoulders to below hips
      const c1 = pt(shoulder.x - 12, shoulder.y), c2 = pt(shoulder.x + 12, shoulder.y);
      const c3 = pt(hip.x + 20 + Math.sin(lean) * -10, hip.y - 26), c4 = pt(hip.x - 22, hip.y - 26);
      g.fillStyle(L.dark, 1).fillPoints([c1, c2, c3, c4].map((q) => new Phaser.Math.Vector2(q.x, q.y)), true);
      const k = 2 * s;
      g.fillStyle(tint(L.top), 1).fillPoints([
        { x: c1.x, y: c1.y + k }, { x: c2.x, y: c2.y + k }, { x: c3.x, y: c3.y - k }, { x: c4.x, y: c4.y - k },
      ].map((q) => new Phaser.Math.Vector2(q.x, q.y)), true);
      seg(hip, neck, 6, L.accent); // coat seam / scarf line
    } else {
      seg(hip, neck, 26, L.top);
      const belt1 = pt(hip.x - 12, hip.y + 2), belt2 = pt(hip.x + 12, hip.y + 2);
      g.lineStyle(5 * s, tint(L.accent), 1).lineBetween(belt1.x, belt1.y, belt2.x, belt2.y);
    }

    // head
    const hd = rad(p.lean + p.head);
    const headC = { x: neck.x + Math.sin(hd) * 13, y: neck.y + Math.cos(hd) * 13 };
    const H = pt(headC.x, headC.y);
    g.fillStyle(L.dark, 1).fillCircle(H.x, H.y, (SEG.head + 2) * s);
    g.fillStyle(tint(L.skin), 1).fillCircle(H.x, H.y, SEG.head * s);
    const eye = pt(headC.x + 6, headC.y + 2);
    if (L.style === 'hooded') {
      // hood + scarf over mouth
      g.fillStyle(tint(L.top), 1).slice(H.x, H.y, (SEG.head + 3) * s, rad(dir === 1 ? 110 : -110 + 180), rad(dir === 1 ? 300 : 300 - 180 + 0), false).fillPath();
      g.fillStyle(tint(L.top), 1).fillCircle(H.x - dir * 4 * s, H.y - 4 * s, (SEG.head - 1) * s);
      const sc = pt(headC.x + 3, headC.y - 6);
      g.fillStyle(tint(L.accent), 1).fillRect(sc.x - 9 * s, sc.y - 3 * s, 18 * s, 6 * s);
      g.fillStyle(0x0b1a2b, 1).fillRect(eye.x - 1.5 * s, eye.y - 1.5 * s, 3 * s, 3 * s);
    } else {
      // spiky flame-coloured hair + headband
      for (let i = -2; i <= 2; i++) {
        const base = pt(headC.x + i * 4 - 2, headC.y + 8);
        const tip = pt(headC.x + i * 5 - 6, headC.y + 20 + (i % 2 === 0 ? 4 : 0));
        g.fillStyle(tint(i % 2 === 0 ? L.accent : 0xd94f12), 1).fillTriangle(base.x - 4 * s, base.y, base.x + 4 * s, base.y, tip.x, tip.y);
      }
      const hb1 = pt(headC.x - 11, headC.y + 4), hb2 = pt(headC.x + 11, headC.y + 4);
      g.lineStyle(3 * s, tint(0xc8261a), 1).lineBetween(hb1.x, hb1.y, hb2.x, hb2.y);
      g.fillStyle(0x111111, 1).fillRect(eye.x - 1.5 * s, eye.y - 1.5 * s, 3 * s, 3 * s);
    }
    if (f.state === 'DIZZY') {
      for (let i = 0; i < 3; i++) {
        const a = tick / 8 + (i * Math.PI * 2) / 3;
        g.fillStyle(0xffe14a, 1).fillCircle(H.x + Math.cos(a) * 16 * s, H.y - 18 * s + Math.sin(a) * 4 * s, 2.5 * s);
      }
    }

    // front limbs
    seg(hip, flk, 14, L.pants);
    seg(flk, fla, 12, L.pants);
    this.foot(pt, fla, flk, s, L.style === 'hooded' ? 0x3a3a46 : 0x222222, tint);
    seg(shoulder, fae, 11, L.style === 'hooded' ? L.top : L.skin);
    seg(fae, faw, 10, L.skin);
    this.fist(pt, faw, s, L.style === 'brawler' ? 0xeeeeee : L.skin, tint);
  }

  private foot(pt: (x: number, y: number) => V, ankle: V, knee: V, s: number, c: number, tint: (c: number) => number): void {
    // foot is perpendicular to the shin, toes pointing forward (like a real ankle at ~90°)
    const dx = ankle.x - knee.x, dy = ankle.y - knee.y, len = Math.hypot(dx, dy) || 1;
    const toe = { x: ankle.x + (-dy / len) * 11, y: ankle.y + (dx / len) * 11 };
    const A = pt(ankle.x, ankle.y), T = pt(toe.x, toe.y);
    this.g.lineStyle(10 * s, tint(c), 1).lineBetween(A.x, A.y, T.x, T.y);
  }

  private fist(pt: (x: number, y: number) => V, w: V, s: number, c: number, tint: (c: number) => number): void {
    const P = pt(w.x, w.y);
    this.g.fillStyle(this.look.dark, 1).fillCircle(P.x, P.y, 8 * s);
    this.g.fillStyle(tint(c), 1).fillCircle(P.x, P.y, 6 * s);
  }

  destroy(): void {
    this.g.destroy();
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
