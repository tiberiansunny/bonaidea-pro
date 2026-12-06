/**
 * Personal fighter face from a photo — processed entirely on the device.
 * Crop (pan + zoom inside a circle) → optional comic filter (smooth, posterise, ink edges) → 128 px round WebP.
 * Only this small stylised image is ever sent to other players in a room.
 */
export const AVATAR_SIZE = 128;

export interface CropState { img: ImageBitmap | HTMLImageElement; zoom: number; ox: number; oy: number; comic: boolean }

/** Draw the crop into a square canvas (no filter, no mask). */
function drawCrop(st: CropState, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const iw = st.img.width, ih = st.img.height;
  const base = size / Math.min(iw, ih);
  const sc = base * st.zoom;
  g.imageSmoothingQuality = 'high';
  g.translate(size / 2 + st.ox * size, size / 2 + st.oy * size);
  g.scale(sc, sc);
  g.drawImage(st.img, -iw / 2, -ih / 2);
  return c;
}

/** Comic look: light smoothing, colour posterisation with a saturation lift, dark ink lines from luminance edges. */
function comicFilter(c: HTMLCanvasElement): void {
  const g = c.getContext('2d')!;
  const w = c.width, h = c.height;
  const src = g.getImageData(0, 0, w, h);
  const d = src.data;
  // 1) box blur (radius 1) for flatter colour areas
  const bl = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, gg = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
      const i = (yy * w + xx) * 4;
      r += d[i]!; gg += d[i + 1]!; b += d[i + 2]!; n++;
    }
    const o = (y * w + x) * 4;
    bl[o] = r / n; bl[o + 1] = gg / n; bl[o + 2] = b / n; bl[o + 3] = 255;
  }
  // 2) luminance + Sobel edges
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * bl[i * 4]! + 0.587 * bl[i * 4 + 1]! + 0.114 * bl[i * 4 + 2]!;
  const L = (x: number, y: number) => lum[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]!;
  const levels = 6, step = 255 / (levels - 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = -L(x - 1, y - 1) - 2 * L(x - 1, y) - L(x - 1, y + 1) + L(x + 1, y - 1) + 2 * L(x + 1, y) + L(x + 1, y + 1);
    const gy = -L(x - 1, y - 1) - 2 * L(x, y - 1) - L(x + 1, y - 1) + L(x - 1, y + 1) + 2 * L(x, y + 1) + L(x + 1, y + 1);
    const edge = Math.min(1, Math.max(0, (Math.hypot(gx, gy) - 70) / 120));
    const o = (y * w + x) * 4;
    let r = bl[o]!, gg = bl[o + 1]!, b = bl[o + 2]!;
    // saturation + contrast lift
    const m = (r + gg + b) / 3;
    r = m + (r - m) * 1.35; gg = m + (gg - m) * 1.35; b = m + (b - m) * 1.35;
    r = (r - 128) * 1.1 + 128; gg = (gg - 128) * 1.1 + 128; b = (b - 128) * 1.1 + 128;
    r = Math.round(Math.min(255, Math.max(0, r)) / step) * step;
    gg = Math.round(Math.min(255, Math.max(0, gg)) / step) * step;
    b = Math.round(Math.min(255, Math.max(0, b)) / step) * step;
    const ink = 1 - edge * 0.85;
    d[o] = r * ink + 20 * (1 - ink); d[o + 1] = gg * ink + 12 * (1 - ink); d[o + 2] = b * ink + 18 * (1 - ink);
  }
  g.putImageData(src, 0, 0);
}

/** Round mask with an ink outline + soft rim, like the game's hand-drawn heads. */
function roundMask(c: HTMLCanvasElement): HTMLCanvasElement {
  const s = c.width;
  const out = document.createElement('canvas');
  out.width = out.height = s;
  const g = out.getContext('2d')!;
  g.save();
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2 - 5, 0, Math.PI * 2);
  g.clip();
  g.drawImage(c, 0, 0);
  // soft vignette inside the head
  const grd = g.createRadialGradient(s * 0.42, s * 0.38, s * 0.15, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,0.08)');
  grd.addColorStop(1, 'rgba(0,0,0,0.28)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  g.restore();
  g.lineWidth = 6;
  g.strokeStyle = '#140c14';
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2 - 4, 0, Math.PI * 2);
  g.stroke();
  return out;
}

export function renderAvatar(st: CropState, size = AVATAR_SIZE): HTMLCanvasElement {
  const c = drawCrop(st, size);
  if (st.comic) comicFilter(c);
  return roundMask(c);
}

export function avatarDataUrl(st: CropState): string {
  const c = renderAvatar(st);
  let url = c.toDataURL('image/webp', 0.82);
  if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/png');
  return url;
}

export async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  } catch {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  }
}
