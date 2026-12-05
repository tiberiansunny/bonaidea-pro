/**
 * Local dev server: same Room core over the `ws` package, plus static files from ../client/dist.
 * Usage: npm run dev -w packages/server   (PORT=8787)
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { normalizeRoomCode } from '@ak/shared';
import { Room, type Conn } from './room';

const PORT = Number(process.env.PORT ?? 8787);
const DIST = fileURLToPath(new URL('../../client/dist/', import.meta.url));
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
};

const rooms = new Map<string, Room>();

const http = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') { res.end('ok'); return; }
  const rel = normalize(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^(\.\.[/\\])+/, '');
  try {
    const body = await readFile(join(DIST, rel));
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});

const wss = new WebSocketServer({ noServer: true });
http.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const code = normalizeRoomCode(url.searchParams.get('room') ?? '');
  if (url.pathname !== '/ws' || !code) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws: WebSocket) => {
    let room = rooms.get(code);
    if (!room) { room = new Room(code); rooms.set(code, room); }
    const r = room;
    const conn: Conn = {
      sendText: (s) => ws.readyState === ws.OPEN && ws.send(s),
      sendBin: (b) => ws.readyState === ws.OPEN && ws.send(b),
      close: (c, why) => ws.close(c, why),
    };
    ws.on('message', (data, isBinary) => {
      if (isBinary) r.onBinary(conn, new Uint8Array(data as Buffer));
      else r.onText(conn, data.toString());
    });
    ws.on('close', () => {
      r.leave(conn);
      if (r.empty) setTimeout(() => { if (r.empty) { r.dispose(); rooms.delete(code); } }, 60_000);
    });
  });
});

http.listen(PORT, () => console.log(`arena-rumble dev server on http://localhost:${PORT}`));
