/// <reference types="@cloudflare/workers-types" />
import { normalizeRoomCode, randomRoomCode } from '@ak/shared';
import { Room, type Conn } from './room';
import { botEvents, initUser, withTracking } from './track.js';

export interface Env {
  ROOMS: DurableObjectNamespace;
  ASSETS: Fetcher;
  EVENTS?: AnalyticsEngineDataset;
  BOT_TOKEN?: string;
  APP_URL?: string;
  ADMIN_IDS?: string;
  TG_API?: string;
}

const VERSION = 'fight-1.0.0';
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

// ───────── Telegram bot (optional; active once BOT_TOKEN secret is set in the dashboard) ─────────
const tg = async (env: Env, method: string, body: unknown) =>
  (await fetch(`${env.TG_API ?? 'https://api.telegram.org'}/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })).json() as Promise<{ ok: boolean; result?: any; description?: string }>;
const whSecret = async (env: Env) => hex(await crypto.subtle.digest('SHA-256', enc.encode('fight-webhook:' + env.BOT_TOKEN))).slice(0, 48);

let setupDone: Promise<string> | null = null;
async function setup(env: Env): Promise<string> {
  if (!env.BOT_TOKEN) return '';
  const me = await tg(env, 'getMe', {});
  const wh = await tg(env, 'setWebhook', {
    url: `${env.APP_URL}/bot`, secret_token: await whSecret(env), allowed_updates: ['message', 'my_chat_member'],
  });
  if (!me.ok || !wh.ok) throw new Error('telegram setup failed: ' + (wh.description ?? me.description));
  await tg(env, 'setMyCommands', { commands: [
    { command: 'start', description: 'Відкрити гру' },
    { command: 'room', description: 'Створити кімнату для друзів' },
    { command: 'help', description: 'Як грати' },
  ] });
  await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Грати', web_app: { url: env.APP_URL } } });
  await tg(env, 'setMyShortDescription', { short_description: 'Аркадний файтинг 1 на 1 у стилі 16-біт. Турніри до 8 друзів.' });
  await tg(env, 'setMyDescription', { description: 'Arena Rumble — піксельний файтинг просто в Telegram.\n\n• бій проти комп’ютера (3 рівні)\n• кімнати до 8 людей: турнір або «переможець лишається»\n• глядачі бачать бій наживо\n\nНатисни «Грати».' });
  // avatar: upload once (only when the bot has no profile photo yet)
  try {
    const photos = await tg(env, 'getUserProfilePhotos', { user_id: me.result.id, limit: 1 });
    if (photos.ok && photos.result.total_count === 0 && env.ASSETS) {
      const img = await env.ASSETS.fetch(new Request(`${env.APP_URL}/assets/bot/avatar.jpg`));
      if (img.ok) {
        const form = new FormData();
        form.append('photo', JSON.stringify({ type: 'static', photo: 'attach://avatar' }));
        form.append('avatar', new Blob([await img.arrayBuffer()], { type: 'image/jpeg' }), 'avatar.jpg');
        await fetch(`${env.TG_API ?? 'https://api.telegram.org'}/bot${env.BOT_TOKEN}/setMyProfilePhoto`, { method: 'POST', body: form });
      }
    }
  } catch { /* optional */ }
  return me.result.username as string;
}
const boot = (env: Env) => setupDone ?? (setupDone = setup(env).catch((e) => { setupDone = null; throw e; }));

function playKeyboard(env: Env, room?: string, ref?: string) {
  const q = new URLSearchParams();
  if (room) q.set('room', room);
  if (ref) q.set('ref', ref);
  const url = `${env.APP_URL}/${q.toString() ? `?${q}` : ''}`;
  return { inline_keyboard: [[{ text: room ? `⚔️ Увійти в кімнату ${room}` : '⚔️ Грати', web_app: { url } }]] };
}

async function botUpdate(env: Env, u: any, bot: string): Promise<void> {
  const m = u.message;
  if (!m?.text || !m.chat) return;
  const [cmdRaw, arg = ''] = String(m.text).trim().split(/\s+/);
  const cmd = cmdRaw!.split('@')[0];
  const chat_id = m.chat.id;
  if (cmd === '/start') {
    const room = normalizeRoomCode(arg.slice(0, 4)) ?? undefined;
    await tg(env, 'sendMessage', {
      chat_id, parse_mode: 'HTML',
      text: room ? `Тебе запросили в кімнату <b>${room}</b>.` : '<b>Arena Rumble</b> — аркадний файтинг 1 на 1.\nГрай з комп’ютером або створи кімнату для друзів (/room).',
      reply_markup: playKeyboard(env, room, room ? undefined : arg || undefined),
    });
  } else if (cmd === '/room') {
    const code = randomRoomCode();
    const share = `https://t.me/${bot}?startapp=${code}`;
    await tg(env, 'sendMessage', {
      chat_id, parse_mode: 'HTML',
      text: `Кімната <b>${code}</b> (до 8 людей).\nПерешли друзям посилання:\n${share}\n\nабо сайт: ${env.APP_URL}/?room=${code}`,
      reply_markup: playKeyboard(env, code),
    });
  } else if (cmd === '/help') {
    await tg(env, 'sendMessage', {
      chat_id,
      text: 'Керування: ліворуч джойстик, праворуч HP/LP/HK/LK (удари), BLK (блок), SP (спецприйом).\nСпецприйоми класично: вниз→вперед + удар.\nНизькі удари блокуй присівши (BLK + вниз).',
      reply_markup: playKeyboard(env),
    });
  }
}

// ───────── HTTP entry ─────────
const handler = {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    env = { ...env, APP_URL: env.APP_URL ?? url.origin };

    if (path === '/ws') {
      const code = normalizeRoomCode(url.searchParams.get('room') ?? '');
      if (!code) return new Response('bad room', { status: 400 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    if (path === '/health') {
      let bot = '', err = '';
      try { bot = await boot(env); } catch (e) { err = String(e); }
      return json({ ok: !err, version: VERSION, token: !!env.BOT_TOKEN, bot, error: err || undefined });
    }
    if (path === '/bot' && req.method === 'POST') {
      if (!env.BOT_TOKEN) return new Response('no token', { status: 503 });
      if ((req.headers.get('x-telegram-bot-api-secret-token') ?? '') !== await whSecret(env)) return new Response('forbidden', { status: 403 });
      const bot = await boot(env).catch(() => 'mkfight_bot');
      await botUpdate(env, await req.json().catch(() => ({})), bot);
      return json({ ok: true });
    }
    if (path === '/api/events' && req.method === 'POST') return json({ ok: true }); // recorded by withTracking
    if (env.BOT_TOKEN && !setupDone) ctx.waitUntil(boot(env).catch(() => {}));
    return env.ASSETS.fetch(req);
  },
};

const EVENT_WHITELIST = new Set(['open', 'match_ai', 'match_ai_end', 'room_join', 'match_net', 'match_net_end']);
const mapFight = (path: string, b: any): [string, Record<string, unknown>][] => {
  if (path === '/bot') return botEvents(b);
  if (path !== '/api/events' || !Array.isArray(b.events)) return [];
  const u = initUser(String(b.initData ?? ''));
  const base = { user: u.id ?? b.uid, platform: b.initData ? 'telegram' : 'web', source: String(u.sp || b.ref || '').replace(/^[A-Z0-9]{4}_?/, '').slice(0, 24) };
  return b.events.slice(0, 20).filter((e: any) => EVENT_WHITELIST.has(e?.e)).map((e: any) => {
    const d = e.d ?? {};
    const detail = [d.char, d.diff, d.role].filter(Boolean).join(':');
    return [e.e, { ...base, detail, value: Number(d.win ?? d.finisher ?? 0) || 0, ok: e.e === 'match_ai_end' ? d.win === 1 : undefined }];
  });
};

export default withTracking('fight', handler, mapFight);

const clock = {
  now: () => Date.now(),
  setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  clearTimeout: (h: unknown) => clearTimeout(h as number),
  random: Math.random,
};

/** One room. Non-hibernating sockets: the room lives in memory only while people are connected. */
export class RoomDO implements DurableObject {
  private room: Room | null = null;
  constructor(private state: DurableObjectState, private env: Env) {}

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const code = normalizeRoomCode(url.searchParams.get('room') ?? '') ?? 'XXXX';
    if (!this.room) this.room = new Room(code, clock);
    const room = this.room;
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    const conn: Conn = {
      sendText: (s) => { try { server.send(s); } catch { /* closed */ } },
      sendBin: (b) => { try { server.send(b); } catch { /* closed */ } },
      close: (c, r) => { try { server.close(c ?? 1000, r ?? ''); } catch { /* closed */ } },
    };
    server.addEventListener('message', (ev) => {
      const d = ev.data;
      if (typeof d === 'string') room.onText(conn, d);
      else room.onBinary(conn, new Uint8Array(d as ArrayBuffer));
    });
    let left = false;
    const gone = () => {
      if (left) return;
      left = true;
      room.leave(conn);
      if (room.empty) setTimeout(() => { if (this.room === room && room.empty) { room.dispose(); this.room = null; } }, 30_000);
    };
    server.addEventListener('close', gone);
    server.addEventListener('error', gone);
    return new Response(null, { status: 101, webSocket: client });
  }
}
