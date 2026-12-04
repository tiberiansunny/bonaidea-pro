// Shared event log → Workers Analytics Engine dataset "bona_events" (binding EVENTS). Same file in every app.
// Runs after the response (ctx.waitUntil), never throws, never changes app behaviour. No binding → no-op.
// Columns: index1 = app · blob1 app · blob2 event · blob3 user (salted hash, not the Telegram id) · blob4 platform
//          blob5 country · blob6 source (start param / referrer) · blob7 detail · double1 value · double2 ok (1/0/-1)
const enc = new TextEncoder();
async function uhash(id) {
  if (!id) return '';
  const h = await crypto.subtle.digest('SHA-256', enc.encode('bona-events:' + id));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Source keeps only the channel: ref_<id> → ref, duel_<id> → duel; long numbers are dropped (no ids in analytics).
const src = (s) => String(s || '').replace(/^(ref|duel|live)_.*$/i, '$1').replace(/\d{5,}/g, '').slice(0, 32);
export async function track(env, app, event, o = {}) {
  try {
    if (!env.EVENTS) return;
    const blobs = [app, event, await uhash(o.user), o.platform, o.country, src(o.source), o.detail].map((s) => String(s ?? '').slice(0, 96));
    env.EVENTS.writeDataPoint({ indexes: [app], blobs, doubles: [Number(o.value) || 0, o.ok === true ? 1 : o.ok === false ? 0 : -1] });
  } catch (e) { /* analytics must never break the app */ }
}
export function initUser(initData) {
  try { const p = new URLSearchParams(initData || ''); const u = JSON.parse(p.get('user') || 'null'); return { id: u && u.id, sp: p.get('start_param') || '' }; } catch (e) { return { id: null, sp: '' }; }
}
// Wraps a module worker. map(path, body, req) returns a list of [event, opts] for one request.
export function withTracking(app, handler, map) {
  return {
    ...handler,
    async fetch(req, env, ctx) {
      const path = new URL(req.url).pathname;
      const watch = req.method === 'POST' && (path === '/bot' || path.startsWith('/api/'));
      const copy = watch ? req.clone() : null;
      const res = await handler.fetch(req, env, ctx);
      if (copy && res.status < 400 && env.EVENTS && ctx) {
        ctx.waitUntil((async () => {
          try {
            const body = await copy.json().catch(() => null);
            const country = (req.cf && req.cf.country) || '';
            for (const [ev, o] of (map(path, body || {}, req) || []).slice(0, 40)) await track(env, app, ev, { country, ...o });
          } catch (e) { /* ignore */ }
        })());
      }
      return res;
    },
  };
}
export function botEvents(body) {
  const m = body.message || body.edited_message;
  if (body.pre_checkout_query) return [];
  if (m && m.successful_payment) return [['donate', { user: m.from && m.from.id, platform: 'bot', value: m.successful_payment.total_amount, detail: m.successful_payment.currency }]];
  if (m && typeof m.text === 'string' && m.text.startsWith('/')) {
    const [cmd, arg] = m.text.split(/\s+/);
    const c = cmd.split('@')[0].slice(1, 24);
    return [[c === 'start' ? 'bot_start' : 'bot_cmd', { user: m.from && m.from.id, platform: 'bot', source: c === 'start' ? (arg || '').replace(/[0-9a-f]{6,}$/i, '').slice(0, 24) : '', detail: c }]];
  }
  if (m) return [['bot_msg', { user: m.from && m.from.id, platform: 'bot' }]];
  if (body.my_chat_member) { const s = body.my_chat_member.new_chat_member && body.my_chat_member.new_chat_member.status; return [[s === 'kicked' ? 'bot_blocked' : 'bot_member', { user: body.my_chat_member.from && body.my_chat_member.from.id, platform: 'bot', detail: s }]]; }
  return [];
}
