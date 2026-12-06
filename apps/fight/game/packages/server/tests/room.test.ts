import { describe, expect, it } from 'vitest';
import { decodeInputs, encodeInputs, type ServerMsg } from '@ak/shared';
import { advanceByes, buildBracket, Room, type Conn, type RoomClock } from '../src/room';

class FakeClock implements RoomClock {
  t = 0;
  private q: { at: number; fn: () => void; id: number }[] = [];
  private n = 0;
  private r = 1;
  now() { return this.t; }
  setTimeout(fn: () => void, ms: number) { const id = ++this.n; this.q.push({ at: this.t + ms, fn, id }); return id; }
  clearTimeout(h: unknown) { this.q = this.q.filter((x) => x.id !== h); }
  random() { this.r = (this.r * 16807) % 2147483647; return this.r / 2147483647; }
  advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      this.q.sort((a, b) => a.at - b.at);
      const next = this.q[0];
      if (!next || next.at > end) break;
      this.q.shift();
      this.t = next.at;
      next.fn();
    }
    this.t = end;
  }
}

class FakeConn implements Conn {
  text: ServerMsg[] = [];
  bin: Uint8Array[] = [];
  closed = false;
  sendText(s: string) { this.text.push(JSON.parse(s)); }
  sendBin(b: Uint8Array) { this.bin.push(b); }
  close() { this.closed = true; }
  last<T extends ServerMsg['t']>(t: T) { return [...this.text].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined; }
}

function setup(n: number, mode: 'tournament' | 'koth' = 'tournament') {
  const clock = new FakeClock();
  const room = new Room('ABCD', clock);
  const conns: FakeConn[] = [];
  for (let i = 0; i < n; i++) {
    const c = new FakeConn();
    clock.t += 1;
    room.join(c, { t: 'hello', pid: `p${i}`, name: `P${i}`, char: i % 2 ? 'frost' : 'pyro' });
    conns.push(c);
  }
  room.onText(conns[0]!, JSON.stringify({ t: 'mode', mode }));
  return { clock, room, conns };
}

function playCurrent(room: Room, conns: FakeConn[], winnerSlot: 0 | 1) {
  const lm = room.match!;
  const idx = (id: string) => Number(id.slice(1));
  for (const id of [lm.p1, lm.p2]) room.onText(conns[idx(id)]!, JSON.stringify({ t: 'result', matchId: lm.id, winner: winnerSlot }));
}

describe('bracket', () => {
  it('builds power-of-two rounds without bye-vs-bye', () => {
    const b = buildBracket(['a', 'b', 'c', 'd', 'e']);
    expect(b.map((r) => r.length)).toEqual([4, 2, 1]);
    for (const m of b[0]!) expect(m.a || m.b).toBeTruthy();
    advanceByes(b, () => true);
    expect(b[0]!.filter((m) => m.winner).length).toBe(3); // 3 byes
  });
});

describe('room', () => {
  it('relays avatars on join and rejects invalid ones', () => {
    const { room, conns, clock } = setup(1);
    const good = 'data:image/webp;base64,AAAA';
    const c = new FakeConn();
    clock.t++;
    room.join(c, { t: 'hello', pid: 'pA', name: 'A', char: 'pyro', avatar: good });
    expect(conns[0]!.last('avatar')).toEqual({ t: 'avatar', id: 'pA', avatar: good });
    const late = new FakeConn();
    room.join(late, { t: 'hello', pid: 'pB', name: 'B', char: 'pyro', avatar: 'javascript:alert(1)' });
    expect(late.text.some((m) => m.t === 'avatar' && m.id === 'pA')).toBe(true);
    expect(c.text.some((m) => m.t === 'avatar' && m.id === 'pB' && m.avatar)).toBe(false);
  });

  it('first joiner is host; 9th person is rejected', () => {
    const { room, conns, clock } = setup(8);
    expect(room.snapshot().members[0]!.host).toBe(true);
    const c = new FakeConn();
    clock.t++;
    expect(room.join(c, { t: 'hello', pid: 'p9', name: 'X', char: 'pyro' })).toBe(false);
    expect(c.closed).toBe(true);
    expect(conns[0]!.last('room')!.room.members.length).toBe(8);
  });

  it('host leaves → next member becomes host', () => {
    const { room, conns } = setup(3);
    room.leave(conns[0]!);
    expect(room.snapshot().members.find((m) => m.host)!.id).toBe('p1');
  });

  it('only host can start; needs ≥2 players', () => {
    const { room, conns, clock } = setup(2);
    room.onText(conns[1]!, JSON.stringify({ t: 'start' }));
    expect(room.phase).toBe('lobby');
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    expect(room.phase).toBe('intermission');
    clock.advance(4000);
    expect(room.phase).toBe('match');
    const ms = conns[1]!.last('matchStart')!;
    expect(ms.delay).toBeGreaterThanOrEqual(2);
  });

  it('relays inputs to opponent and spectators, rejects wrong slot', () => {
    const { room, conns, clock } = setup(3, 'koth');
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    clock.advance(4000);
    const lm = room.match!;
    const p1 = conns[Number(lm.p1.slice(1))]!;
    const spectator = conns.find((_, i) => `p${i}` !== lm.p1 && `p${i}` !== lm.p2)!;
    room.onBinary(p1, encodeInputs(0, 1, [5, 6]));
    room.onBinary(p1, encodeInputs(1, 1, [9])); // spoofed slot
    room.onBinary(p1, encodeInputs(0, 1, [5, 6])); // duplicate
    room.onBinary(p1, encodeInputs(0, 3, [7]));
    expect(spectator.bin.map((b) => decodeInputs(b)!.bits).flat()).toEqual([5, 6, 7]);
    expect(room.match!.log[0]).toEqual([5, 6, 7]);
    expect(room.match!.log[1]).toEqual([]);
  });

  it('late spectator receives full log replay', () => {
    const { room, conns, clock } = setup(2, 'koth');
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    clock.advance(4000);
    room.onBinary(conns[0]!, encodeInputs(0, 1, [1, 2, 3]));
    const late = new FakeConn();
    room.join(late, { t: 'hello', pid: 'late', name: 'L', char: 'frost' });
    expect(late.last('matchStart')).toBeTruthy();
    expect(late.bin.map((b) => decodeInputs(b)!.bits).flat()).toEqual([1, 2, 3]);
  });

  it('full 5-player tournament runs to a champion', () => {
    const { room, conns, clock } = setup(5);
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    let guard = 0;
    while (room.phase !== 'results' && guard++ < 20) {
      clock.advance(4000);
      if (room.phase === 'match') playCurrent(room, conns, 0);
      clock.advance(3000);
    }
    expect(room.phase).toBe('results');
    expect(room.champion).toBeTruthy();
    const final = room.bracket![room.bracket!.length - 1]![0]!;
    expect(final.winner).toBe(room.champion);
    // 5 players → 4 real matches
    expect(room.snapshot().matchNo).toBe(4);
  });

  it('koth: winner stays, loser goes to the back', () => {
    const { room, conns, clock } = setup(3, 'koth');
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    clock.advance(4000);
    const first = room.match!;
    playCurrent(room, conns, 1); // p2 of first match wins
    clock.advance(3000 + 4000);
    expect(room.match!.p1).toBe(first.p2);
    expect(room.queue[room.queue.length - 1]).toBe(first.p1);
  });

  it('disconnect mid-match → forfeit after reconnect window', () => {
    const { room, conns, clock } = setup(2, 'koth');
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    clock.advance(4000);
    room.leave(conns[1]!);
    clock.advance(16_000);
    const end = conns[0]!.last('matchEnd')!;
    expect(end.forfeit).toBe(true);
    expect(end.winner).toBe('p0');
  });

  it('reconnect within window resumes the match with log', () => {
    const { room, conns, clock } = setup(2, 'koth');
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    clock.advance(4000);
    room.onBinary(conns[1]!, encodeInputs(1, 1, [4, 4]));
    room.leave(conns[1]!);
    clock.advance(5000);
    const again = new FakeConn();
    room.join(again, { t: 'hello', pid: 'p1', name: 'P1', char: 'frost' });
    clock.advance(20_000);
    expect(room.phase).toBe('match');
    expect(again.bin.map((b) => decodeInputs(b)!.bits).flat()).toEqual([4, 4]);
  });

  it('hash mismatch broadcasts desync', () => {
    const { room, conns, clock } = setup(2, 'koth');
    room.onText(conns[0]!, JSON.stringify({ t: 'start' }));
    clock.advance(4000);
    const id = room.match!.id;
    room.onText(conns[0]!, JSON.stringify({ t: 'hash', matchId: id, f: 120, h: 1 }));
    room.onText(conns[1]!, JSON.stringify({ t: 'hash', matchId: id, f: 120, h: 2 }));
    expect(conns[0]!.last('desync')).toBeTruthy();
  });
});
