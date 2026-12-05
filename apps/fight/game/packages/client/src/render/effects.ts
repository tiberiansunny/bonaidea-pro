import Phaser from 'phaser';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; c: number; s: number; grav: number; rect?: boolean }

/** Lightweight particle layer (screen space): hit sparks, blood, ice shards, projectile trails. */
export class Effects {
  private g: Phaser.GameObjects.Graphics;
  private ps: Particle[] = [];
  private rings: { x: number; y: number; r: number; life: number; c: number }[] = [];
  blood = true;

  private add: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene, private k = 2) {
    this.g = scene.add.graphics().setDepth(20);
    this.add = scene.add.graphics().setDepth(21).setBlendMode(Phaser.BlendModes.ADD);
  }

  spark(x: number, y: number, heavy: boolean): void {
    const n = heavy ? 18 : 10;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * (heavy ? 5 : 3);
      this.ps.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 10, max: 10, c: i % 3 ? 0xffe36b : 0xffffff, s: 2, grav: 0 });
    }
    this.rings.push({ x, y, r: 4, life: 8, c: 0xffffff });
  }

  bloodBurst(x: number, y: number, dir: number, amount: number): void {
    if (!this.blood) return;
    for (let i = 0; i < amount; i++) {
      this.ps.push({
        x, y, vx: dir * (0.5 + Math.random() * 3), vy: -1 - Math.random() * 3,
        life: 40, max: 40, c: i % 4 ? 0xb3141a : 0x7a0a0e, s: Math.random() < 0.3 ? 3 : 2, grav: 0.18, rect: true,
      });
    }
  }

  block(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      this.ps.push({ x, y, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, life: 8, max: 8, c: 0x9fd6ff, s: 2, grav: 0 });
    }
    this.rings.push({ x, y, r: 3, life: 7, c: 0x9fd6ff });
  }

  ice(x: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
      this.ps.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 26, max: 26, c: i % 2 ? 0xdff6ff : 0x6fd3ff, s: 3, grav: 0.1, rect: true });
    }
  }

  fire(x: number, y: number, n = 2): void {
    for (let i = 0; i < n; i++) {
      this.ps.push({ x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 0.6, vy: -0.4 - Math.random() * 0.8, life: 16, max: 16, c: Math.random() < 0.5 ? 0xff7a1a : 0xffd04a, s: 3, grav: -0.02 });
    }
  }

  tooth(x: number, y: number, dir: number): void {
    this.ps.push({ x, y, vx: dir * (1.5 + Math.random()), vy: -3 - Math.random() * 1.5, life: 60, max: 60, c: 0xfffdf0, s: 2.5, grav: 0.22, rect: true });
  }

  iceCubes(x: number, y: number, n = 26): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * Math.random(), sp = 1.5 + Math.random() * 4;
      this.ps.push({ x: x + (Math.random() - 0.5) * 30, y: y - Math.random() * 120, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 70, max: 70, c: i % 3 ? 0xdff6ff : 0x8fdcff, s: 3 + Math.random() * 3, grav: 0.2, rect: true });
    }
  }

  ash(x: number, y: number, n = 30): void {
    for (let i = 0; i < n; i++) {
      this.ps.push({ x: x + (Math.random() - 0.5) * 40, y: y - Math.random() * 150, vx: (Math.random() - 0.5) * 1.2, vy: Math.random() * 1.5, life: 50, max: 50, c: i % 2 ? 0x3a3434 : 0x6a6060, s: 2 + Math.random() * 2, grav: 0.12, rect: true });
    }
  }

  dust(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      this.ps.push({ x: x + (Math.random() - 0.5) * 30, y, vx: (Math.random() - 0.5) * 2, vy: -Math.random() * 1.2, life: 22, max: 22, c: 0x8c7a80, s: 2, grav: 0.03 });
    }
  }

  update(): void {
    const g = this.g;
    g.clear();
    this.ps = this.ps.filter((p) => p.life > 0);
    const k = this.k, ag = this.add;
    ag.clear();
    for (const p of this.ps) {
      p.x += p.vx * k; p.y += p.vy * k; p.vy += p.grav; p.life--;
      const a = Math.max(0, p.life / p.max);
      if (p.rect) { g.fillStyle(p.c, 1); g.fillRect(p.x, p.y, p.s * k, p.s * k); }
      else { ag.fillStyle(p.c, a); ag.fillCircle(p.x, p.y, p.s * k * (0.5 + a)); }
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const r of this.rings) {
      r.r += 3 * k; r.life--;
      ag.lineStyle(3 * k, r.c, r.life / 8).strokeCircle(r.x, r.y, r.r);
    }
  }
}
