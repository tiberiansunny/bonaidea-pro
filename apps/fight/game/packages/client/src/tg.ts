/** Minimal Telegram Mini App adapter. Everything is optional: the same build runs as a normal website. */
interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; username?: string }; start_param?: string };
  platform: string;
  version: string;
  ready(): void;
  expand(): void;
  requestFullscreen?(): void;
  lockOrientation?(): void;
  disableVerticalSwipes?(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor?(c: string): void;
  setBackgroundColor?(c: string): void;
  setBottomBarColor?(c: string): void;
  enableClosingConfirmation?(): void;
  disableClosingConfirmation?(): void;
  HapticFeedback?: { impactOccurred(s: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void; notificationOccurred(t: 'error' | 'success' | 'warning'): void };
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  openTelegramLink?(url: string): void;
}

declare global { interface Window { Telegram?: { WebApp?: TgWebApp } } }

export const BOT_USERNAME = (import.meta.env.VITE_BOT as string | undefined) ?? 'mkfight_bot';

export function tg(): TgWebApp | null {
  const w = window.Telegram?.WebApp;
  return w && w.initData ? w : null;
}

export function initTelegram(): void {
  const w = tg();
  if (!w) return;
  document.documentElement.classList.add('tg');
  try {
    w.ready();
    w.expand();
    const mobile = /android|ios/i.test(w.platform);
    if (mobile && w.isVersionAtLeast('8.0')) { w.requestFullscreen?.(); w.lockOrientation?.(); }
    if (w.isVersionAtLeast('7.7')) w.disableVerticalSwipes?.();
    w.setHeaderColor?.('#0b0a12');
    w.setBackgroundColor?.('#0b0a12');
    if (w.isVersionAtLeast('7.10')) w.setBottomBarColor?.('#0b0a12');
  } catch { /* old clients */ }
}

export function tgUser(): { id: number; name: string } | null {
  const u = tg()?.initDataUnsafe.user;
  return u ? { id: u.id, name: u.first_name || u.username || 'Гравець' } : null;
}

/** startapp / URL params: room code + referral (e.g. startapp=ABCD_ref123 or ?room=ABCD&ref=ig_post1). */
export function entryParams(): { room: string | null; ref: string | null } {
  const q = new URLSearchParams(location.search);
  let room = q.get('room');
  let ref = q.get('ref');
  const sp = tg()?.initDataUnsafe.start_param ?? q.get('tgWebAppStartParam');
  if (sp) {
    for (const part of sp.split('_')) {
      if (/^[A-Za-z0-9]{4}$/.test(part) && !room) room = part.toUpperCase();
      else if (part && !ref) ref = part;
    }
    const m = /ref(\w+)$/.exec(sp);
    if (m && !ref) ref = `ref${m[1]}`;
  }
  return { room: room ? room.toUpperCase() : null, ref };
}

export function haptic(kind: 'light' | 'heavy' | 'success' = 'light'): void {
  const h = tg()?.HapticFeedback;
  if (!h) return;
  if (kind === 'success') h.notificationOccurred('success');
  else h.impactOccurred(kind);
}

export function shareLinks(code: string): { web: string; tg: string } {
  const web = `${location.origin}${location.pathname}?room=${code}`;
  return { web, tg: `https://t.me/${BOT_USERNAME}?startapp=${code}` };
}

export function closingGuard(on: boolean): void {
  const w = tg();
  if (!w) return;
  if (on) w.enableClosingConfirmation?.(); else w.disableClosingConfirmation?.();
}

// ───────── Telegram CloudStorage (values ≤ 4096 chars → chunked) ─────────
type Cloud = { setItem(k: string, v: string, cb?: (e: unknown, ok?: boolean) => void): void; getItem(k: string, cb: (e: unknown, v?: string) => void): void };
const cloud = (): Cloud | null => ((tg() as unknown as { CloudStorage?: Cloud; isVersionAtLeast?: (v: string) => boolean } | null)?.isVersionAtLeast?.('6.9') ? (tg() as unknown as { CloudStorage: Cloud }).CloudStorage : null);
const cGet = (c: Cloud, k: string) => new Promise<string>((res) => { const t = setTimeout(() => res(''), 2500); c.getItem(k, (e, v) => { clearTimeout(t); res(e ? '' : v ?? ''); }); });
const cSet = (c: Cloud, k: string, v: string) => new Promise<boolean>((res) => { const t = setTimeout(() => res(false), 2500); c.setItem(k, v, (e) => { clearTimeout(t); res(!e); }); });
const CHUNK = 4000;

export async function cloudSave(key: string, value: string): Promise<boolean> {
  const c = cloud();
  if (!c) return false;
  const n = Math.ceil(value.length / CHUNK);
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => cSet(c, `${key}_${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK))));
  return parts.every(Boolean) && cSet(c, `${key}_n`, String(n));
}

export async function cloudLoad(key: string): Promise<string | null> {
  const c = cloud();
  if (!c) return null;
  const n = Number(await cGet(c, `${key}_n`)) || 0;
  if (!n || n > 30) return null;
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => cGet(c, `${key}_${i}`)));
  return parts.some((p) => !p) ? null : parts.join('');
}
