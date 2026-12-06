import type Phaser from 'phaser';

/** Joint centres of a cut-out limb, measured from its alpha mask (pixels inside the frame). */
export interface Pivot { ax: number; ay: number; bx: number; by: number; w: number; h: number }

const cache = new Map<string, Record<string, Pivot>>();

/**
 * Measure where each limb's joints really are: the centre of the rounded top end, and the centre of the limb
 * column at the lower joint (knee/elbow, or ankle/wrist at `ankle`/`wrist` height for shins/forearms, so a boot toe
 * or a fist does not drag the axis off the bone).
 */
export function measurePivots(scene: Phaser.Scene, key: string, ankle: number, wrist: number): Record<string, Pivot> | null {
  const hit = cache.get(key);
  if (hit) return hit;
  const tex = scene.textures.get(key);
  if (!tex || tex.key === '__MISSING') return null;
  const src = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const cv = document.createElement('canvas');
  cv.width = src.width; cv.height = src.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0);
  const out: Record<string, Pivot> = {};
  for (const name of ['uarm', 'farm', 'thigh', 'shin']) {
    const fr = tex.get(name);
    if (!fr || fr.name !== name) continue;
    const { cutX: x0, cutY: y0, cutWidth: w, cutHeight: h } = fr;
    const data = ctx.getImageData(x0, y0, w, h).data;
    const span = (row: number): [number, number] | null => {
      const r = Math.max(0, Math.min(h - 1, Math.round(row)));
      let l = -1, rr = -1;
      for (let x = 0; x < w; x++) if (data[(r * w + x) * 4 + 3]! > 90) { if (l < 0) l = x; rr = x; }
      return l < 0 ? null : [l, rr];
    };
    let top = 0, bot = h - 1;
    while (top < h - 1 && !span(top)) top++;
    while (bot > 0 && !span(bot)) bot--;
    const H = bot - top;
    const sTop = span(top + H * 0.12) ?? [0, w - 1];
    const ax = (sTop[0] + sTop[1]) / 2, ay = top + Math.min((sTop[1] - sTop[0]) / 2, H * 0.14);
    let bx: number, by: number;
    if (name === 'shin' || name === 'farm') {
      by = (name === 'shin' ? ankle : wrist) * h;
      const sb = span(by - H * 0.1) ?? sTop;
      bx = (sb[0] + sb[1]) / 2;
    } else {
      const sb = span(bot - H * 0.12) ?? sTop;
      bx = (sb[0] + sb[1]) / 2;
      by = bot - Math.min((sb[1] - sb[0]) / 2, H * 0.14);
    }
    out[name] = { ax, ay, bx, by, w, h };
  }
  cache.set(key, out);
  return out;
}
