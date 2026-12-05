import Phaser from 'phaser';

/** Procedural 16-bit style parallax arena: dusk sky, mountains, ruined columns, stone floor. Original art. */
export class Arena {
  private layers: { g: Phaser.GameObjects.Graphics; factor: number }[] = [];
  private embers: { x: number; y: number; v: number; s: number }[] = [];
  private emberG: Phaser.GameObjects.Graphics;

  constructor(private scene: Phaser.Scene, private w: number, private h: number, private groundY: number, private stageW: number) {
    const sky = scene.add.graphics().setDepth(0).setScrollFactor(0);
    const bands = [0x1a1033, 0x2b1640, 0x47204a, 0x6e2b47, 0x9c3d3c, 0xc8613a];
    const bh = Math.ceil(groundY / bands.length);
    bands.forEach((c, i) => sky.fillStyle(c, 1).fillRect(0, i * bh, w, bh + 1));
    // moon
    sky.fillStyle(0xffe1a8, 1).fillCircle(w * 0.78, groundY * 0.28, 22);
    sky.fillStyle(0xc8613a, 0.25).fillCircle(w * 0.78, groundY * 0.28, 32);

    this.layers.push({ g: this.mountains(0.15, 0x2a1530, groundY * 0.55, 0.9), factor: 0.15 });
    this.layers.push({ g: this.mountains(0.3, 0x1c0f22, groundY * 0.7, 1.4), factor: 0.3 });
    this.layers.push({ g: this.columns(0.6), factor: 0.6 });
    this.layers.push({ g: this.floor(), factor: 1 });

    this.emberG = scene.add.graphics().setDepth(5).setScrollFactor(0);
    for (let i = 0; i < 40; i++) this.embers.push({ x: Math.random() * w, y: Math.random() * h, v: 0.2 + Math.random() * 0.6, s: Math.random() < 0.2 ? 2 : 1 });
  }

  private mountains(_f: number, color: number, baseY: number, rough: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(1);
    const pts: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(-50, this.groundY)];
    const width = this.stageW + 400;
    let seed = Math.floor(color % 997);
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let x = -50; x <= width; x += 40) {
      pts.push(new Phaser.Math.Vector2(x, baseY - (rnd() * 60 + Math.sin(x / 90) * 30) * rough));
    }
    pts.push(new Phaser.Math.Vector2(width, this.groundY));
    g.fillStyle(color, 1).fillPoints(pts, true);
    return g;
  }

  private columns(_f: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(2);
    const gy = this.groundY;
    for (let x = 0; x < this.stageW + 300; x += 210) {
      const h = 120 + ((x * 7) % 60);
      const broken = (x / 210) % 3 === 1;
      const top = gy - (broken ? h * 0.6 : h);
      g.fillStyle(0x3b2a3f, 1).fillRect(x, top, 26, gy - top);
      g.fillStyle(0x56405a, 1).fillRect(x + 4, top, 6, gy - top);
      g.fillStyle(0x2a1d2e, 1).fillRect(x - 4, gy - 10, 34, 10);
      if (!broken) g.fillStyle(0x2a1d2e, 1).fillRect(x - 6, top - 8, 38, 8);
      // torch
      if ((x / 210) % 2 === 0) {
        g.fillStyle(0x1d1420, 1).fillRect(x + 30, top + 30, 4, 18);
        g.fillStyle(0xff9a2e, 0.9).fillCircle(x + 32, top + 26, 5);
        g.fillStyle(0xffd27a, 0.25).fillCircle(x + 32, top + 26, 16);
      }
    }
    return g;
  }

  private floor(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(3);
    const gy = this.groundY, w = this.stageW + 400;
    g.fillStyle(0x2d2230, 1).fillRect(-200, gy, w, this.h - gy + 50);
    g.fillStyle(0x4a3a48, 1).fillRect(-200, gy, w, 4);
    for (let row = 0; row < 4; row++) {
      const y = gy + 6 + row * 14;
      const off = (row % 2) * 24;
      for (let x = -200 + off; x < w; x += 48) {
        g.fillStyle(row % 2 ? 0x3a2c3c : 0x342736, 1).fillRect(x, y, 44, 12);
      }
    }
    return g;
  }

  /** camX = world x at left edge of screen (screen px). */
  update(camX: number): void {
    for (const l of this.layers) l.g.x = -camX * l.factor;
    const g = this.emberG;
    g.clear();
    for (const e of this.embers) {
      e.y -= e.v;
      e.x += Math.sin(e.y / 20) * 0.3;
      if (e.y < 0) { e.y = this.groundY; e.x = Math.random() * this.w; }
      g.fillStyle(0xffa040, 0.7).fillRect(e.x, e.y, e.s, e.s);
    }
  }
}
