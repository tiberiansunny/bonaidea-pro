import {
  decodeInputs, delayForRtt, FIGHTER_IDS, RECONNECT_WINDOW_MS, ROOM_CAPACITY, validAvatar,
  type BracketMatch, type ClientMsg, type MatchStartMsg, type MemberInfo, type RoomMode,
  type RoomPhase, type RoomSnapshot, type ServerMsg, type Slot,
} from '@ak/shared';

/** Transport-agnostic connection handle (Node ws or Cloudflare WebSocket). */
export interface Conn {
  sendText(s: string): void;
  sendBin(b: Uint8Array): void;
  close(code?: number, reason?: string): void;
}

interface Member extends MemberInfo {
  conn: Conn | null;
  avatar: string | null;
  rtt: number;
  leftAt: number;
  joinedAt: number;
}

interface LiveMatch {
  id: number;
  p1: string;
  p2: string;
  start: MatchStartMsg;
  log: [number[], number[]]; // input history per slot (index = frame-1)
  hashes: Map<number, number>;
  reported: Map<string, Slot | 'draw'>;
  bracketRef: { round: number; idx: number } | null;
}

export interface RoomClock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
  random(): number;
}

const defaultClock: RoomClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  random: Math.random,
};

const INTERMISSION_MS = 3500;

/**
 * Lobby (≤8) → 1v1 matches with spectators. Modes: single-elimination tournament or king-of-the-hill.
 * The server never simulates the fight: it relays inputs (lockstep, input delay) and keeps the log for late joiners.
 */
export class Room {
  members = new Map<string, Member>();
  phase: RoomPhase = 'lobby';
  mode: RoomMode = 'tournament';
  bracket: BracketMatch[][] | null = null;
  queue: string[] = [];
  champion: string | null = null;
  match: LiveMatch | null = null;
  private matchCounter = 0;
  private timers = new Set<unknown>();
  private forfeitTimer: unknown = null;
  lastActivity = 0;

  constructor(public code: string, private clock: RoomClock = defaultClock) {
    this.lastActivity = clock.now();
  }

  get empty(): boolean {
    return [...this.members.values()].every((m) => !m.conn);
  }

  // ───────────── connection lifecycle ─────────────

  /** Returns false if the hello was rejected. */
  join(conn: Conn, msg: Extract<ClientMsg, { t: 'hello' }>): boolean {
    this.lastActivity = this.clock.now();
    const pid = String(msg.pid).slice(0, 40) || `p${Math.floor(this.clock.random() * 1e9)}`;
    let m = this.members.get(pid);
    if (!m) {
      const online = [...this.members.values()].filter((x) => x.conn || this.inCurrentMatch(x.id));
      if (online.length >= ROOM_CAPACITY) {
        this.prune();
        if ([...this.members.values()].filter((x) => x.conn || this.inCurrentMatch(x.id)).length >= ROOM_CAPACITY) {
          conn.sendText(JSON.stringify({ t: 'error', code: 'full', msg: 'Кімната заповнена (8/8)' } satisfies ServerMsg));
          conn.close(4000, 'full');
          return false;
        }
      }
      m = {
        id: pid, name: cleanName(msg.name), char: validChar(msg.char), host: false, online: true, wins: 0,
        conn, rtt: 80, leftAt: 0, joinedAt: this.clock.now(), avatar: validAvatar(msg.avatar),
      };
      this.members.set(pid, m);
    } else {
      m.conn?.close(4001, 'replaced');
      m.conn = conn;
      m.online = true;
      m.name = cleanName(msg.name) || m.name;
      if (msg.avatar !== undefined) m.avatar = validAvatar(msg.avatar);
    }
    this.ensureHost();
    this.send(m, { t: 'welcome', you: m.id, room: this.snapshot() });
    // faces are sent separately (not in every room snapshot) to keep updates small
    for (const o of this.members.values()) if (o.avatar && o !== m) this.send(m, { t: 'avatar', id: o.id, avatar: o.avatar });
    if (m.avatar) for (const o of this.members.values()) if (o !== m) this.send(o, { t: 'avatar', id: m.id, avatar: m.avatar });
    // late joiner / reconnect during a match: replay the full input log
    if (this.match && this.phase === 'match') {
      this.send(m, this.match.start);
      const { log } = this.match;
      for (const slot of [0, 1] as const) {
        for (let i = 0; i < log[slot].length; i += 600) {
          conn.sendBin(encodeLog(slot, i + 1, log[slot].slice(i, i + 600)));
        }
      }
      if (this.inCurrentMatch(m.id) && this.forfeitTimer) {
        this.clock.clearTimeout(this.forfeitTimer);
        this.forfeitTimer = null;
      }
    }
    this.broadcastRoom();
    return true;
  }

  leave(conn: Conn): void {
    const m = this.memberByConn(conn);
    if (!m) return;
    m.conn = null;
    m.online = false;
    m.leftAt = this.clock.now();
    if (this.match && this.inCurrentMatch(m.id) && this.phase === 'match') {
      this.broadcast({ t: 'peer', id: m.id, online: false });
      this.forfeitTimer = this.later(() => this.forfeit(m.id), RECONNECT_WINDOW_MS);
    } else if (this.phase === 'lobby' || this.phase === 'results') {
      this.members.delete(m.id);
    }
    this.ensureHost();
    this.broadcastRoom();
  }

  onText(conn: Conn, raw: string): void {
    let msg: ClientMsg;
    try { msg = JSON.parse(raw) as ClientMsg; } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    this.lastActivity = this.clock.now();
    if (msg.t === 'hello') { this.join(conn, msg); return; }
    const m = this.memberByConn(conn);
    if (!m) return;
    switch (msg.t) {
      case 'ping': this.send(m, { t: 'pong', c: msg.c }); break;
      case 'rtt': m.rtt = Math.max(1, Math.min(1000, Number(msg.ms) || 80)); break;
      case 'pick': m.char = validChar(msg.char); this.broadcastRoom(); break;
      case 'name': m.name = cleanName(msg.name) || m.name; this.broadcastRoom(); break;
      case 'avatar': {
        m.avatar = msg.avatar === null ? null : validAvatar(msg.avatar);
        for (const o of this.members.values()) if (o !== m) this.send(o, { t: 'avatar', id: m.id, avatar: m.avatar });
        break;
      }
      case 'mode':
        if (m.host && this.phase === 'lobby' && (msg.mode === 'tournament' || msg.mode === 'koth')) { this.mode = msg.mode; this.broadcastRoom(); }
        break;
      case 'start': if (m.host) this.startSession(); break;
      case 'toLobby': if (m.host && this.phase !== 'match') this.resetToLobby(); break;
      case 'kick': {
        const target = this.members.get(msg.id);
        if (m.host && target && target.id !== m.id && !this.inCurrentMatch(target.id)) {
          this.send(target, { t: 'error', code: 'kicked', msg: 'Тебе видалили з кімнати' });
          target.conn?.close(4002, 'kicked');
          this.members.delete(target.id);
          this.broadcastRoom();
        }
        break;
      }
      case 'hash': this.onHash(m, msg); break;
      case 'result': this.onResult(m, msg); break;
    }
  }

  onBinary(conn: Conn, data: Uint8Array): void {
    const m = this.memberByConn(conn);
    const lm = this.match;
    if (!m || !lm || this.phase !== 'match') return;
    const slot: Slot | -1 = m.id === lm.p1 ? 0 : m.id === lm.p2 ? 1 : -1;
    const pkt = decodeInputs(data);
    if (slot === -1 || !pkt || pkt.slot !== slot) return;
    const log = lm.log[slot];
    // accept only the next contiguous frames (TCP keeps order; this guards against duplicates)
    const expected = log.length + 1;
    if (pkt.start > expected || pkt.start + pkt.bits.length <= expected) return;
    const fresh = pkt.bits.slice(expected - pkt.start);
    log.push(...fresh);
    if (log.length > 60 * 60 * 15) return; // 15 min hard cap
    const out = encodeLog(slot, expected, fresh);
    for (const other of this.members.values()) if (other !== m && other.conn) other.conn.sendBin(out);
  }

  // ───────────── session flow ─────────────

  private players(): Member[] {
    return [...this.members.values()].filter((m) => m.conn).sort((a, b) => a.joinedAt - b.joinedAt);
  }

  startSession(): void {
    if (this.phase !== 'lobby' && this.phase !== 'results') return;
    const ps = this.players();
    if (ps.length < 2) return;
    this.champion = null;
    if (this.mode === 'tournament') {
      this.bracket = buildBracket(shuffle(ps.map((p) => p.id), () => this.clock.random()));
      this.queue = [];
    } else {
      this.bracket = null;
      this.queue = ps.map((p) => p.id);
    }
    this.scheduleNext();
  }

  private scheduleNext(): void {
    const next = this.nextPairing();
    if (!next) {
      this.phase = 'results';
      this.match = null;
      this.broadcastRoom();
      return;
    }
    this.phase = 'intermission';
    this.broadcastRoom();
    this.later(() => this.beginMatch(next.p1, next.p2, next.ref), INTERMISSION_MS);
  }

  private nextPairing(): { p1: string; p2: string; ref: LiveMatch['bracketRef'] } | null {
    if (this.mode === 'tournament' && this.bracket) {
      advanceByes(this.bracket, (id) => this.isPresent(id));
      for (let r = 0; r < this.bracket.length; r++) {
        const round = this.bracket[r]!;
        for (let i = 0; i < round.length; i++) {
          const bm = round[i]!;
          if (!bm.winner && bm.a && bm.b) return { p1: bm.a, p2: bm.b, ref: { round: r, idx: i } };
        }
      }
      const final = this.bracket[this.bracket.length - 1]![0]!;
      this.champion = final.winner;
      return null;
    }
    // king of the hill: queue[0] = champion, queue[1] = challenger
    this.queue = this.queue.filter((id) => this.isPresent(id));
    for (const p of this.players()) if (!this.queue.includes(p.id)) this.queue.push(p.id);
    if (this.queue.length < 2) { this.champion = this.queue[0] ?? null; return null; }
    return { p1: this.queue[0]!, p2: this.queue[1]!, ref: null };
  }

  private beginMatch(p1: string, p2: string, ref: LiveMatch['bracketRef']): void {
    const a = this.members.get(p1), b = this.members.get(p2);
    if (!a?.conn || !b?.conn) {
      // someone left during intermission
      const gone = !a?.conn ? p1 : p2;
      this.resolve(ref, p1, p2, gone === p1 ? p2 : p1);
      this.scheduleNext();
      return;
    }
    const id = ++this.matchCounter;
    const start: MatchStartMsg = {
      t: 'matchStart', matchId: id, p1, p2, chars: [a.char, b.char],
      seed: Math.floor(this.clock.random() * 2 ** 31), delay: delayForRtt(Math.max(a.rtt, b.rtt)),
    };
    this.match = { id, p1, p2, start, log: [[], []], hashes: new Map(), reported: new Map(), bracketRef: ref };
    this.phase = 'match';
    this.broadcastRoom();
    this.broadcast(start);
  }

  private onHash(m: Member, msg: Extract<ClientMsg, { t: 'hash' }>): void {
    const lm = this.match;
    if (!lm || msg.matchId !== lm.id || (m.id !== lm.p1 && m.id !== lm.p2)) return;
    const key = msg.f;
    const prev = lm.hashes.get(key);
    if (prev === undefined) lm.hashes.set(key, msg.h);
    else {
      if (prev !== msg.h) this.broadcast({ t: 'desync', matchId: lm.id, f: key });
      lm.hashes.delete(key);
    }
  }

  private onResult(m: Member, msg: Extract<ClientMsg, { t: 'result' }>): void {
    const lm = this.match;
    if (!lm || msg.matchId !== lm.id) return;
    if (m.id !== lm.p1 && m.id !== lm.p2) return;
    lm.reported.set(m.id, msg.winner);
    const other = m.id === lm.p1 ? lm.p2 : lm.p1;
    const otherOnline = !!this.members.get(other)?.conn;
    // deterministic sim → both report the same; accept on agreement, or a single report if the other is offline
    const agreed = lm.reported.size === 2 ? [...lm.reported.values()][0] === [...lm.reported.values()][1] : !otherOnline;
    if (lm.reported.size < 2 && otherOnline) return;
    const w = agreed ? msg.winner : lm.reported.get(lm.p1)!;
    const winnerId = w === 'draw' ? null : w === 0 ? lm.p1 : lm.p2;
    this.finishMatch(winnerId, false);
  }

  private forfeit(goneId: string): void {
    const lm = this.match;
    this.forfeitTimer = null;
    if (!lm || this.phase !== 'match') return;
    const winner = goneId === lm.p1 ? lm.p2 : lm.p1;
    this.finishMatch(winner, true);
    const gone = this.members.get(goneId);
    if (gone && !gone.conn) this.members.delete(goneId);
  }

  private finishMatch(winnerId: string | null, forfeit: boolean): void {
    const lm = this.match!;
    if (this.forfeitTimer) { this.clock.clearTimeout(this.forfeitTimer); this.forfeitTimer = null; }
    // a draw replays the pairing in tournaments; koth keeps the champion
    if (winnerId) {
      const w = this.members.get(winnerId);
      if (w) w.wins++;
    }
    this.broadcast({ t: 'matchEnd', matchId: lm.id, winner: winnerId, forfeit });
    if (winnerId) this.resolve(lm.bracketRef, lm.p1, lm.p2, winnerId);
    else if (this.mode === 'koth') this.resolve(null, lm.p1, lm.p2, lm.p1);
    this.match = null;
    // drop members that left during the match
    for (const m of [...this.members.values()]) if (!m.conn && m.id !== winnerId) this.members.delete(m.id);
    this.later(() => this.scheduleNext(), 2500);
  }

  private resolve(ref: LiveMatch['bracketRef'], p1: string, p2: string, winner: string): void {
    if (this.mode === 'tournament' && this.bracket && ref) {
      const bm = this.bracket[ref.round]![ref.idx]!;
      bm.winner = winner;
      const next = this.bracket[ref.round + 1];
      if (next) {
        const slot = next[ref.idx >> 1]!;
        if (ref.idx % 2 === 0) slot.a = winner; else slot.b = winner;
      }
    } else if (this.mode === 'koth') {
      const loser = winner === p1 ? p2 : p1;
      this.queue = [winner, ...this.queue.filter((id) => id !== winner && id !== loser), loser];
    }
  }

  private resetToLobby(): void {
    this.phase = 'lobby';
    this.bracket = null;
    this.queue = [];
    this.match = null;
    this.champion = null;
    this.broadcastRoom();
  }

  // ───────────── helpers ─────────────

  private isPresent(id: string): boolean { return !!this.members.get(id)?.conn; }
  private inCurrentMatch(id: string): boolean { return !!this.match && (this.match.p1 === id || this.match.p2 === id); }

  private memberByConn(conn: Conn): Member | undefined {
    for (const m of this.members.values()) if (m.conn === conn) return m;
    return undefined;
  }

  private ensureHost(): void {
    const hasHost = [...this.members.values()].some((m) => m.host && m.conn);
    if (hasHost) return;
    for (const m of this.members.values()) m.host = false;
    const first = this.players()[0];
    if (first) first.host = true;
  }

  private prune(): void {
    for (const m of [...this.members.values()]) if (!m.conn && !this.inCurrentMatch(m.id)) this.members.delete(m.id);
  }

  snapshot(): RoomSnapshot {
    return {
      code: this.code,
      phase: this.phase,
      mode: this.mode,
      members: [...this.members.values()].sort((a, b) => a.joinedAt - b.joinedAt).map(({ id, name, char, host, online, wins }) => ({ id, name, char, host, online, wins })),
      bracket: this.bracket,
      queue: this.queue,
      current: this.match ? { p1: this.match.p1, p2: this.match.p2 } : null,
      champion: this.champion,
      matchNo: this.matchCounter,
    };
  }

  private send(m: Member, msg: ServerMsg): void { m.conn?.sendText(JSON.stringify(msg)); }
  private broadcast(msg: ServerMsg): void {
    const s = JSON.stringify(msg);
    for (const m of this.members.values()) m.conn?.sendText(s);
  }
  private broadcastRoom(): void { this.broadcast({ t: 'room', room: this.snapshot() }); }

  private later(fn: () => void, ms: number): unknown {
    const h = this.clock.setTimeout(() => { this.timers.delete(h); fn(); }, ms);
    this.timers.add(h);
    return h;
  }

  dispose(): void {
    for (const h of this.timers) this.clock.clearTimeout(h);
    this.timers.clear();
  }
}

// ───────────── pure helpers (exported for tests) ─────────────

export function buildBracket(ids: string[]): BracketMatch[][] {
  let size = 2;
  while (size < ids.length) size *= 2;
  // spread byes: players fill a then b slots so no match is bye-vs-bye
  const first: BracketMatch[] = [];
  const half = size / 2;
  for (let i = 0; i < half; i++) first.push({ a: ids[i] ?? null, b: ids[i + half] ?? null, winner: null });
  const rounds: BracketMatch[][] = [first];
  let n = half;
  while (n > 1) {
    n /= 2;
    rounds.push(Array.from({ length: n }, () => ({ a: null, b: null, winner: null })));
  }
  return rounds;
}

/** Auto-advance byes and absent players. Mutates the bracket. */
export function advanceByes(br: BracketMatch[][], present: (id: string) => boolean): void {
  for (let r = 0; r < br.length; r++) {
    const prevDone = r === 0 || br[r - 1]!.every((m) => m.winner || (!m.a && !m.b));
    br[r]!.forEach((m, i) => {
      if (m.winner) return;
      const aOk = m.a && present(m.a), bOk = m.b && present(m.b);
      let w: string | null = null;
      if (r === 0 || prevDone) {
        if (m.a && !m.b) w = m.a;
        else if (!m.a && m.b) w = m.b;
      }
      if (m.a && m.b && aOk && !bOk) w = m.a;
      if (m.a && m.b && !aOk && bOk) w = m.b;
      if (w) {
        m.winner = w;
        const next = br[r + 1];
        if (next) { const s = next[i >> 1]!; if (i % 2 === 0) s.a = w; else s.b = w; }
      }
    });
  }
}

function shuffle<T>(a: T[], rand: () => number): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [r[i], r[j]] = [r[j]!, r[i]!]; }
  return r;
}

function cleanName(n: unknown): string {
  return String(n ?? '').replace(/[<>\n\r\t]/g, '').trim().slice(0, 16) || 'Гравець';
}
function validChar(c: unknown): string {
  return FIGHTER_IDS.includes(String(c)) ? String(c) : FIGHTER_IDS[0]!;
}

function encodeLog(slot: Slot, start: number, bits: number[]): Uint8Array {
  const buf = new Uint8Array(8 + bits.length * 2);
  const dv = new DataView(buf.buffer);
  dv.setUint8(0, 1); dv.setUint8(1, slot); dv.setUint32(2, start, true); dv.setUint16(6, bits.length, true);
  bits.forEach((b, i) => dv.setUint16(8 + i * 2, b, true));
  return buf;
}
