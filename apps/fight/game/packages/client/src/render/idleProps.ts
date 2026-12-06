import type Phaser from 'phaser';
import type { IdleAct } from './idle';

interface V { x: number; y: number }
type J = { faw: V; baw: V; fae: V; bae: V; headC: V; neck: V; fla: V };

/** Props for idle fidgets, drawn in screen space from the skeleton's local joints. */
export function drawIdleProp(
  g: Phaser.GameObjects.Graphics, a: IdleAct, j: J, pt: (x: number, y: number) => V, s: number, dir: number, tick: number, ink: number, off?: [V, V],
): void {
  const al = Math.min(1, a.w * 1.4);
  const o = off ?? [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const sh = (q: V, k: 0 | 1) => ({ x: q.x + o[k].x, y: q.y + o[k].y });
  const H = sh(pt(j.faw.x, j.faw.y), 1), B = sh(pt(j.baw.x, j.baw.y), 0), E = sh(pt(j.fae.x, j.fae.y), 1), Hd = pt(j.headC.x, j.headC.y);
  const fwd = (x: number, y: number, len: number) => ({ x: x + dir * len * s, y });
  const rod = (A: V, Bp: V, w: number, c: number) => { g.lineStyle((w + 3) * s, ink, al).lineBetween(A.x, A.y, Bp.x, Bp.y); g.lineStyle(w * s, c, al).lineBetween(A.x, A.y, Bp.x, Bp.y); };
  const box = (x: number, y: number, w: number, h: number, c: number, r = 2) => { g.fillStyle(ink, al).fillRoundedRect(x - w / 2 - 1.5 * s, y - h / 2 - 1.5 * s, w + 3 * s, h + 3 * s, r * s); g.fillStyle(c, al).fillRoundedRect(x - w / 2, y - h / 2, w, h, r * s); };
  const t = a.t, u = a.u;
  switch (a.prop) {
    case 'fireball': {
      const hop = Math.abs(Math.sin(t / 9)) * 46 * s;
      const x = H.x + dir * 4 * s, y = H.y - 10 * s - hop;
      for (let i = 3; i >= 1; i--) g.fillStyle(0xff6a10, 0.12 * i * al).fillCircle(x, y, (8 + i * 5) * s);
      g.fillStyle(0xffd060, al).fillCircle(x, y, 7 * s);
      g.fillStyle(0xfff6c8, al).fillCircle(x, y, 3.5 * s);
      break;
    }
    case 'crystal': {
      const grow = Math.min(1, u * 2.2);
      const x = H.x + dir * 2 * s, y = H.y - 16 * s, r = (5 + grow * 9) * s, rot = tick / 20;
      const pts = [0, 1, 2, 3, 4, 5].map((k) => ({ x: x + Math.cos(rot + (k * Math.PI) / 3) * r * (k % 2 ? 0.55 : 1), y: y + Math.sin(rot + (k * Math.PI) / 3) * r * (k % 2 ? 0.55 : 1) }));
      g.fillStyle(0x6fd3ff, 0.25 * al).fillCircle(x, y, r * 1.8);
      g.fillStyle(0xdff6ff, al).fillPoints(pts as Phaser.Math.Vector2[], true);
      if (tick % 6 < 2) g.fillStyle(0xffffff, al).fillCircle(x + Math.sin(tick) * r, y - r, 1.6 * s);
      break;
    }
    case 'wrench': {
      // tossed at u≈0.25, caught at u≈0.72
      const inAir = u > 0.25 && u < 0.72;
      let x = H.x, y = H.y - 12 * s, rot = dir > 0 ? -0.3 : Math.PI + 0.3;
      if (inAir) {
        const k = (u - 0.25) / 0.47;
        y = H.y - 12 * s - Math.sin(k * Math.PI) * 120 * s;
        x = H.x + dir * Math.sin(k * Math.PI) * 6 * s;
        rot = k * Math.PI * 4 * dir;
      }
      const dx = Math.cos(rot) * 20 * s, dy = Math.sin(rot) * 20 * s;
      rod({ x: x - dx, y: y - dy }, { x: x + dx, y: y + dy }, 5, 0xb8c2cc);
      g.fillStyle(ink, al).fillCircle(x + dx, y + dy, 6.5 * s);
      g.fillStyle(0xb8c2cc, al).fillCircle(x + dx, y + dy, 5 * s);
      break;
    }
    case 'iron': {
      const tip = fwd(H.x, H.y - 22 * s, 6);
      rod(H, tip, 3, 0x9aa0a8);
      g.fillStyle(0xff8a3a, al).fillCircle(tip.x, tip.y, 2.4 * s);
      for (let k = 0; k < 3; k++) {
        const ph = ((tick + k * 14) % 42) / 42;
        g.fillStyle(0xe8e8f0, (1 - ph) * 0.5 * al).fillCircle(tip.x + Math.sin(ph * 6 + k) * 5 * s, tip.y - ph * 34 * s, (3 + ph * 6) * s);
      }
      break;
    }
    case 'book': {
      const cx = (H.x + B.x) / 2 + dir * 3 * s, cy = (H.y + B.y) / 2 - 4 * s;
      const w = 30 * s, h = 20 * s;
      box(cx, cy, w, h, 0x7a2a2a, 2);
      g.fillStyle(0xf4ead4, al).fillRect(cx - w / 2 + 2 * s, cy - h / 2 + 2 * s, w - 4 * s, h - 4 * s);
      g.lineStyle(1.2 * s, 0x8a7a60, al).lineBetween(cx, cy - h / 2 + 2 * s, cx, cy + h / 2 - 2 * s);
      for (let k = 0; k < 3; k++) g.lineStyle(1 * s, 0xb0a080, al).lineBetween(cx - w / 2 + 5 * s, cy - 4 * s + k * 4 * s, cx - 3 * s, cy - 4 * s + k * 4 * s);
      const flip = (t % 70) / 70;
      if (flip < 0.25) { const fx = cx + Math.cos(flip / 0.25 * Math.PI) * (w / 2 - 2 * s); g.fillStyle(0xffffff, al).fillTriangle(cx, cy - h / 2 + 2 * s, cx, cy + h / 2 - 2 * s, fx, cy); }
      break;
    }
    case 'weld': {
      const x = (H.x + B.x) / 2 + dir * 8 * s, y = (H.y + B.y) / 2;
      g.fillStyle(0xbfe8ff, (0.35 + Math.random() * 0.4) * al).fillCircle(x, y, (10 + Math.random() * 6) * s);
      g.fillStyle(0xffffff, al).fillCircle(x, y, 3 * s);
      for (let k = 0; k < 6; k++) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, len = (10 + Math.random() * 26) * s;
        g.lineStyle(1.5 * s, 0xffc060, al).lineBetween(x, y, x + Math.cos(ang) * len * dir, y - Math.sin(-ang) * len * 0.6 + len * 0.4);
      }
      break;
    }
    case 'whistle': {
      g.fillStyle(0xd8dde2, al).fillCircle(H.x + dir * 3 * s, H.y - 3 * s, 3 * s);
      if (u < 0.55 && tick % 20 < 12) {
        for (let k = -1; k <= 1; k++) {
          const a0 = k * 0.45, x0 = Hd.x + dir * 16 * s, y0 = Hd.y + 2 * s;
          g.lineStyle(2 * s, 0xffffff, 0.9 * al).lineBetween(x0 + Math.cos(a0) * 6 * s * dir, y0 + Math.sin(a0) * 6 * s, x0 + Math.cos(a0) * 15 * s * dir, y0 + Math.sin(a0) * 15 * s);
        }
      }
      break;
    }
    case 'arc': {
      let x = H.x, y = H.y;
      const n = 6;
      for (let k = 1; k <= n; k++) {
        const nx = H.x + (B.x - H.x) * (k / n) + (Math.random() - 0.5) * 6 * s, ny = H.y + (B.y - H.y) * (k / n) + (Math.random() - 0.5) * 14 * s;
        g.lineStyle(5 * s, 0x9fd8ff, 0.25 * al).lineBetween(x, y, nx, ny);
        g.lineStyle(2 * s, 0xfff27a, al).lineBetween(x, y, nx, ny);
        x = nx; y = ny;
      }
      break;
    }
    case 'box': {
      const cx = (H.x + B.x) / 2, cy = Math.min(H.y, B.y) - 14 * s;
      box(cx, cy, 44 * s, 30 * s, 0xc08850, 2);
      g.lineStyle(3 * s, 0xe8d090, al).lineBetween(cx - 22 * s, cy, cx + 22 * s, cy);
      g.fillStyle(0x2a2a2a, al).fillRect(cx - 8 * s, cy - 11 * s, 16 * s, 6 * s);
      break;
    }
    case 'clip': {
      box(B.x + dir * 6 * s, B.y - 6 * s, 20 * s, 26 * s, 0x8a6a40, 1);
      g.fillStyle(0xffffff, al).fillRect(B.x + dir * 6 * s - 8 * s, B.y - 16 * s, 16 * s, 20 * s);
      g.fillStyle(0xc8c8c8, al).fillRect(B.x + dir * 6 * s - 4 * s, B.y - 20 * s, 8 * s, 4 * s);
      rod(H, { x: H.x + dir * 4 * s, y: H.y + 9 * s }, 1.6, 0x2a2a6a);
      break;
    }
    case 'mop': {
      const foot = pt(j.fla.x + 34, 2);
      rod(B, foot, 3, 0xc8a46a);
      const sweep = Math.sin(t / 9) * 6 * s;
      g.fillStyle(ink, al).fillEllipse(foot.x + sweep, foot.y, 30 * s, 9 * s);
      g.fillStyle(0xe8e4d8, al).fillEllipse(foot.x + sweep, foot.y - 1 * s, 26 * s, 7 * s);
      g.fillStyle(0x7fc8ff, 0.35 * al).fillEllipse(foot.x + sweep * 2, foot.y + 2 * s, 46 * s, 6 * s);
      break;
    }
    case 'drone': {
      const k = t / 40;
      const x = Hd.x + dir * (26 + Math.sin(k * 2) * 26) * s, y = Hd.y - (52 + Math.sin(k * 4) * 8) * s;
      box(H.x + dir * 4 * s, H.y - 2 * s, 16 * s, 10 * s, 0x3a3a3a, 2);
      g.fillStyle(ink, al).fillRect(x - 13 * s, y - 4 * s, 26 * s, 9 * s);
      g.fillStyle(0x4a5a3a, al).fillRect(x - 12 * s, y - 3 * s, 24 * s, 7 * s);
      for (const sx of [-15, 15]) g.fillStyle(0xdddddd, 0.55 * al).fillEllipse(x + sx * s, y - 7 * s, (14 + Math.sin(tick) * 5) * s, 3 * s);
      g.fillStyle(0xff3030, tick % 10 < 5 ? al : 0.3 * al).fillCircle(x, y + 5 * s, 2 * s);
      break;
    }
    case 'ladle': {
      const bowl = { x: H.x + dir * 10 * s, y: H.y - 14 * s };
      rod({ x: H.x - dir * 4 * s, y: H.y + 4 * s }, bowl, 2.5, 0xb8c0c8);
      g.fillStyle(ink, al).fillCircle(bowl.x, bowl.y, 7 * s);
      g.fillStyle(0xb8c0c8, al).fillCircle(bowl.x, bowl.y, 5.5 * s);
      g.fillStyle(0xa83232, al).fillCircle(bowl.x, bowl.y - 1 * s, 3.8 * s);
      for (let k = 0; k < 2; k++) { const ph = ((tick + k * 20) % 40) / 40; g.fillStyle(0xffffff, (1 - ph) * 0.4 * al).fillCircle(bowl.x + Math.sin(ph * 5) * 4 * s, bowl.y - 6 * s - ph * 22 * s, (2 + ph * 4) * s); }
      break;
    }
    case 'thermos': {
      box(B.x + dir * 2 * s, B.y - 8 * s, 10 * s, 26 * s, 0x5a6a7a, 3);
      box(H.x + dir * 4 * s, H.y - 4 * s, 10 * s, 9 * s, 0x8a96a2, 2);
      for (let k = 0; k < 2; k++) { const ph = ((tick + k * 22) % 44) / 44; g.fillStyle(0xffffff, (1 - ph) * 0.4 * al).fillCircle(H.x + dir * 4 * s + Math.sin(ph * 5) * 3 * s, H.y - 10 * s - ph * 20 * s, (2 + ph * 3) * s); }
      break;
    }
    case 'bigwrench': {
      // giant wrench held in both hands (overhead on wind-up, slammed forward on the strike)
      const mid = { x: (H.x + B.x) / 2, y: (H.y + B.y) / 2 };
      const ang = Math.atan2(H.y - E.y, H.x - E.x);
      const L = 78 * s, hx = mid.x + Math.cos(ang) * L, hy = mid.y + Math.sin(ang) * L;
      rod({ x: mid.x - Math.cos(ang) * 12 * s, y: mid.y - Math.sin(ang) * 12 * s }, { x: hx, y: hy }, 9, 0xb8c2cc);
      g.fillStyle(ink, al).fillCircle(hx, hy, 19 * s);
      g.fillStyle(0xb8c2cc, al).fillCircle(hx, hy, 16 * s);
      g.fillStyle(0x2a2a30, al).fillCircle(hx + Math.cos(ang) * 8 * s, hy + Math.sin(ang) * 8 * s, 8 * s);
      if (u < 0.5 && tick % 3 !== 0) { g.lineStyle(3 * s, 0xfff27a, 0.8 * al).strokeCircle(hx, hy, (22 + Math.random() * 6) * s); }
      break;
    }
    case 'bigstamp': {
      const mid = { x: (H.x + B.x) / 2, y: (H.y + B.y) / 2 };
      box(mid.x, mid.y - 10 * s, 14 * s, 26 * s, 0x5a3a24, 5);
      box(mid.x, mid.y + 10 * s, 34 * s, 14 * s, 0x8a5a3a, 2);
      g.fillStyle(0xd02020, al).fillRect(mid.x - 17 * s, mid.y + 15 * s, 34 * s, 4 * s);
      break;
    }
    case 'dronecarry': {
      const top = { x: (H.x + B.x) / 2, y: Math.min(H.y, B.y) - 50 * s };
      g.lineStyle(2 * s, 0x222222, al).lineBetween(H.x, H.y, top.x, top.y + 8 * s).lineBetween(B.x, B.y, top.x, top.y + 8 * s);
      g.fillStyle(ink, al).fillRect(top.x - 34 * s, top.y - 6 * s, 68 * s, 14 * s);
      g.fillStyle(0x4a5a3a, al).fillRect(top.x - 32 * s, top.y - 4 * s, 64 * s, 10 * s);
      for (const sx of [-40, -14, 14, 40]) g.fillStyle(0xdddddd, 0.55 * al).fillEllipse(top.x + sx * s, top.y - 10 * s, (22 + Math.sin(tick * 1.3 + sx) * 6) * s, 4 * s);
      g.fillStyle(0xff3030, tick % 8 < 4 ? al : 0.3 * al).fillCircle(top.x, top.y + 8 * s, 3 * s);
      break;
    }
    case 'palletjack': {
      // pallet jack with a stack of crates pushed ahead
      const base = { x: H.x + dir * 20 * s, y: pt(j.fla.x, 0).y };
      rod(H, { x: base.x, y: base.y - 14 * s }, 4, 0xd02020);
      g.fillStyle(ink, al).fillRect(base.x - (dir > 0 ? 0 : 74 * s), base.y - 12 * s, 74 * s, 8 * s);
      g.fillStyle(0xd02020, al).fillRect(base.x - (dir > 0 ? 0 : 74 * s) + 1, base.y - 11 * s, 72 * s, 6 * s);
      for (let k = 0; k < 2; k++) box(base.x + dir * (22 + k * 30) * s, base.y - 30 * s, 28 * s, 30 * s, 0xc08850, 2);
      box(base.x + dir * 37 * s, base.y - 60 * s, 28 * s, 28 * s, 0xc08850, 2);
      for (const wx of [8, 64]) g.fillStyle(0x222222, al).fillCircle(base.x + dir * wx * s, base.y - 2 * s, 4 * s);
      break;
    }
    case 'mopride': {
      // riding the mop like a witch's broom
      const a0 = { x: B.x - dir * 50 * s, y: B.y + 18 * s }, a1 = { x: H.x + dir * 40 * s, y: H.y - 6 * s };
      rod(a0, a1, 3, 0xc8a46a);
      g.fillStyle(ink, al).fillEllipse(a0.x, a0.y + 4 * s, 34 * s, 14 * s);
      g.fillStyle(0xe8e4d8, al).fillEllipse(a0.x, a0.y + 3 * s, 30 * s, 11 * s);
      break;
    }
    case 'potlid': {
      const c0 = { x: H.x + dir * 8 * s, y: H.y };
      g.fillStyle(ink, al).fillEllipse(c0.x, c0.y, 20 * s, 46 * s);
      g.fillStyle(0xb8c0c8, al).fillEllipse(c0.x, c0.y, 16 * s, 42 * s);
      g.fillStyle(0xe8eef4, 0.6 * al).fillEllipse(c0.x - dir * 2 * s, c0.y - 8 * s, 5 * s, 16 * s);
      g.fillStyle(ink, al).fillCircle(c0.x + dir * 8 * s, c0.y, 4 * s);
      break;
    }
    default:
      void E;
  }
}
