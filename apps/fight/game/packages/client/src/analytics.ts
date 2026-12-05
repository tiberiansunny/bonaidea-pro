/** Fire-and-forget usage events → Worker /api/events (whitelisted server-side). Never blocks gameplay. */
const queue: { e: string; d?: Record<string, string | number>; t: number }[] = [];
let timer = 0;
let ctx: { ref: string | null; tgId: number | null; initData: string } = { ref: null, tgId: null, initData: '' };

export function setAnalyticsContext(c: Partial<typeof ctx>): void { ctx = { ...ctx, ...c }; }

export function track(e: string, d?: Record<string, string | number>): void {
  queue.push({ e, d, t: Date.now() });
  clearTimeout(timer);
  timer = window.setTimeout(flush, 3000);
}

function flush(): void {
  if (!queue.length || location.hostname === 'localhost' || location.protocol === 'file:') { queue.length = 0; return; }
  const body = JSON.stringify({ events: queue.splice(0, 50), ref: ctx.ref, initData: ctx.initData, uid: uid() });
  try {
    if (!navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) {
      void fetch('/api/events', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
    }
  } catch { /* ignore */ }
}

export function uid(): string {
  try {
    let id = localStorage.getItem('ar.uid');
    if (!id) { id = Math.random().toString(36).slice(2, 12); localStorage.setItem('ar.uid', id); }
    return id;
  } catch { return 'anon'; }
}

addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
