import Phaser from 'phaser';

/**
 * Painted-style procedural arena (original art): dusk sky with gradient + clouds, moon glow, three mountain
 * layers with atmospheric haze, a distant temple silhouette, carved stone columns with braziers (animated
 * flames + additive light pools), drifting fog and a stone floor with perspective joints and warm reflections.
 */
export class Arena {
  private layers: { o: Phaser.GameObjects.Container | Phaser.GameObjects.Graphics; factor: number }[] = [];
  private embers: { x: number; y: number; v: number; s: number; a: number }[] = [];
  private emberG: Phaser.GameObjects.Graphics;
  private fireG: Phaser.GameObjects.Graphics;
  private fogG: Phaser.GameObjects.Graphics;
  private braziers: number[] = [];
  private t = 0;
  private colG!: Phaser.GameObjects.Graphics;
  private sky: Phaser.GameObjects.Graphics | null = null;

  constructor(private scene: Phaser.Scene, private w: number, private h: number, private groundY: number, private stageW: number) {
    const gy = groundY;
    // sky
    const sky = scene.add.graphics().setDepth(0).setScrollFactor(0);
    this.sky = sky;
    sky.fillGradientStyle(0x120a26, 0x120a26, 0x7a2f48, 0x7a2f48, 1);
    sky.fillRect(0, 0, w, gy * 0.62);
    sky.fillGradientStyle(0x7a2f48, 0x7a2f48, 0xd9703f, 0xd9703f, 1);
    sky.fillRect(0, gy * 0.62 - 1, w, gy * 0.38 + 2);
    // stars
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 90; i++) sky.fillStyle(0xffffff, 0.2 + rnd() * 0.6).fillCircle(rnd() * w, rnd() * gy * 0.45, rnd() < 0.1 ? 1.4 : 0.8);
    // moon with halo
    const mx = w * 0.76, my = gy * 0.26;
    for (let i = 16; i >= 1; i--) sky.fillStyle(0xffd9a0, 0.014).fillCircle(mx, my, 40 + i * 6);
    sky.fillStyle(0xfff0d0, 1).fillCircle(mx, my, 40);
    sky.fillStyle(0xe8d2ae, 0.7).fillCircle(mx - 12, my - 8, 8).fillCircle(mx + 10, my + 12, 6).fillCircle(mx + 14, my - 14, 4);
    // cloud bands
    const clouds = scene.add.graphics().setDepth(0);
    for (let i = 0; i < 9; i++) {
      const cx = rnd() * (stageW + 400), cy = gy * (0.15 + rnd() * 0.3), cw = 160 + rnd() * 220;
      clouds.fillStyle(0x2a1436, 0.55).fillEllipse(cx, cy, cw, 22 + rnd() * 14);
      clouds.fillStyle(0xd06a52, 0.18).fillEllipse(cx, cy + 6, cw * 0.8, 8);
    }
    this.layers.push({ o: clouds, factor: 0.06 });

    this.layers.push({ o: this.mountains(0x3a1d44, gy * 0.58, 1.1, 0.25, 101), factor: 0.12 });
    this.layers.push({ o: this.temple(0.2), factor: 0.2 });
    this.layers.push({ o: this.mountains(0x26122e, gy * 0.72, 1.5, 0.15, 202), factor: 0.32 });
    this.layers.push({ o: this.mountains(0x170a1c, gy * 0.86, 1.0, 0.0, 303), factor: 0.5 });
    this.colG = this.columns();
    this.layers.push({ o: this.colG, factor: 0.78 });
    this.layers.push({ o: this.floor(), factor: 1 });

    this.fireG = scene.add.graphics().setDepth(4);
    this.fireG.setBlendMode(Phaser.BlendModes.ADD);
    this.fogG = scene.add.graphics().setDepth(6);
    this.emberG = scene.add.graphics().setDepth(25).setScrollFactor(0);
    this.emberG.setBlendMode(Phaser.BlendModes.ADD);
    for (let i = 0; i < 70; i++) this.embers.push({ x: Math.random() * w, y: Math.random() * h, v: 0.3 + Math.random() * 0.9, s: Math.random() < 0.25 ? 2.2 : 1.3, a: Math.random() * 6 });
  }

  private mountains(color: number, baseY: number, rough: number, haze: number, sd: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(1);
    let seed = sd;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const width = this.stageW + 600;
    const pts: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(-100, this.groundY)];
    for (let x = -100; x <= width; x += 28) pts.push(new Phaser.Math.Vector2(x, baseY - (rnd() * 70 + Math.sin(x / 140) * 50 + Math.sin(x / 47) * 12) * rough));
    pts.push(new Phaser.Math.Vector2(width, this.groundY));
    g.fillStyle(color, 1).fillPoints(pts, true);
    if (haze > 0) {
      g.fillGradientStyle(0xd9703f, 0xd9703f, 0xd9703f, 0xd9703f, 0, 0, haze, haze);
      g.fillRect(-100, baseY - 40, width + 100, this.groundY - baseY + 40);
    }
    return g;
  }

  private temple(_f: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(1);
    const x = this.stageW * 0.45, base = this.groundY * 0.66;
    g.fillStyle(0x2c1636, 1);
    g.fillRect(x - 70, base - 60, 140, 60);
    g.fillTriangle(x - 95, base - 60, x + 95, base - 60, x, base - 110);
    g.fillRect(x - 40, base - 150, 80, 50);
    g.fillTriangle(x - 60, base - 150, x + 60, base - 150, x, base - 185);
    g.fillStyle(0xffb060, 0.7).fillRect(x - 8, base - 40, 16, 30).fillRect(x - 6, base - 135, 12, 18);
    return g;
  }

  private columns(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(2);
    const gy = this.groundY;
    for (let i = 0, x = 40; x < this.stageW + 500; i++, x += 300) {
      const h = 250 + ((i * 53) % 90);
      const broken = i % 3 === 1;
      const top = gy - (broken ? h * 0.55 : h);
      const cw = 52;
      // shaft with gradient shading + flutes
      g.fillGradientStyle(0x2c1f33, 0x5a4560, 0x2c1f33, 0x5a4560, 1);
      g.fillRect(x, top, cw, gy - top);
      for (let k = 1; k < 4; k++) g.fillStyle(0x1e1424, 0.5).fillRect(x + k * 13, top + 6, 2, gy - top - 12);
      g.fillStyle(0xffa860, 0.12).fillRect(x + cw - 8, top, 8, gy - top); // warm rim from brazier side
      // base + capital
      g.fillStyle(0x23182a, 1).fillRect(x - 10, gy - 22, cw + 20, 22);
      g.fillStyle(0x3d2c44, 1).fillRect(x - 10, gy - 22, cw + 20, 4);
      if (!broken) {
        g.fillStyle(0x23182a, 1).fillRect(x - 14, top - 18, cw + 28, 18);
        g.fillStyle(0x4a3852, 1).fillRect(x - 14, top - 18, cw + 28, 4);
      } else {
        g.fillStyle(0x2c1f33, 1).fillTriangle(x, top, x + cw, top, x + cw * 0.3, top - 22);
        // rubble
        g.fillStyle(0x2a1d30, 1).fillRect(x + cw + 12, gy - 14, 22, 14).fillRect(x + cw + 38, gy - 8, 12, 8);
      }
      if (i % 2 === 0) this.braziers.push(x + cw + 46);
      // ivy
      g.fillStyle(0x1f2a1c, 0.8);
      for (let k = 0; k < 10; k++) g.fillCircle(x + 4 + Math.sin(k * 1.7) * 6, top + 20 + k * 14, 4);
    }
    // brazier stands
    for (const bx of this.braziers) {
      g.fillStyle(0x1a1018, 1).fillRect(bx - 4, this.groundY - 120, 8, 120);
      g.fillStyle(0x2a1a22, 1).fillTriangle(bx - 22, this.groundY - 130, bx + 22, this.groundY - 130, bx, this.groundY - 112);
      g.fillStyle(0x3a2830, 1).fillRect(bx - 24, this.groundY - 134, 48, 6);
      g.fillStyle(0x0e080c, 1).fillRect(bx - 18, this.groundY - 4, 36, 4);
    }
    return g;
  }

  private floor(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(3);
    const gy = this.groundY, w = this.stageW + 600;
    g.fillGradientStyle(0x3a2a3a, 0x3a2a3a, 0x140c16, 0x140c16, 1);
    g.fillRect(-300, gy, w + 300, this.h - gy + 60);
    g.fillStyle(0x6b5466, 1).fillRect(-300, gy, w + 300, 3);
    // perspective joints converging to a vanishing point far above centre
    const vx = this.stageW / 2, depth = this.h - gy;
    for (let x = -300; x < w; x += 70) {
      const bx = vx + (x - vx) * 1.9;
      g.lineStyle(1.5, 0x120a14, 0.8).lineBetween(x, gy + 3, bx, gy + depth + 40);
    }
    for (let r = 0; r < 5; r++) {
      const y = gy + 3 + Math.pow(r / 5, 1.6) * depth * 1.2 + 10;
      g.lineStyle(1.5, 0x120a14, 0.7).lineBetween(-300, y, w, y);
    }
    // warm reflections under braziers
    for (const bx of this.braziers) {
      for (let i = 10; i >= 1; i--) g.fillStyle(0xff9a40, 0.016).fillEllipse(bx, gy + 18, 24 * i, 5 * i);
    }
    return g;
  }

  private visible = true;
  setVisible(v: boolean): void {
    this.visible = v;
    for (const l of this.layers) l.o.setVisible(v);
    this.fireG.setVisible(v); this.fogG.setVisible(v); this.emberG.setVisible(v);
    this.sky?.setVisible(v);
  }

  /** camX = world x at the left edge of the screen (screen px). */
  update(camX: number): void {
    if (!this.visible) return;
    this.t++;
    for (const l of this.layers) l.o.x = -camX * l.factor;
    const off = -camX * 0.78;
    // brazier flames + light pools
    const fg = this.fireG;
    fg.clear();
    for (const bx of this.braziers) {
      const x = bx + off, y = this.groundY - 136;
      const fl = Math.sin(this.t / 5 + bx) * 0.15 + Math.sin(this.t / 2.3 + bx * 3) * 0.08;
      for (let i = 14; i >= 1; i--) fg.fillStyle(0xff7a2a, 0.012 * (1 + fl)).fillCircle(x, y - 10, 10 + i * 8);
      for (let k = 0; k < 5; k++) {
        const kx = x + Math.sin(this.t / 4 + k * 2 + bx) * 7, ky = y - 8 - k * 7 - Math.abs(Math.sin(this.t / 3 + k)) * 8;
        fg.fillStyle(k < 2 ? 0xff5a10 : 0xffc040, 0.65).fillCircle(kx, ky, 12 - k * 2);
      }
      fg.fillStyle(0xfff2c0, 0.85).fillCircle(x, y - 6, 5);
    }
    // drifting low fog
    const fog = this.fogG;
    fog.clear();
    for (let i = 0; i < 6; i++) {
      const fx = ((i * 260 + this.t * (0.25 + i * 0.05)) % (this.w + 400)) - 200;
      fog.fillStyle(0xc08aa0, 0.06).fillEllipse(fx, this.groundY - 6 + Math.sin(i) * 6, 320, 40);
    }
    // embers (screen space)
    const g = this.emberG;
    g.clear();
    for (const e of this.embers) {
      e.y -= e.v;
      e.a += 0.05;
      e.x += Math.sin(e.a) * 0.5;
      if (e.y < -10) { e.y = this.groundY + 10; e.x = Math.random() * this.w; }
      g.fillStyle(0xffa040, 0.5 + Math.sin(e.a * 2) * 0.3).fillCircle(e.x, e.y, e.s);
    }
  }
}
