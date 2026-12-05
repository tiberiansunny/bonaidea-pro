import {
  decodeInputs, encodeInputs, hashState, HASH_EVERY, INPUT_BATCH,
  type ClientMsg, type InputBits, type MatchStartMsg, type MatchState, type RoomSnapshot, type ServerMsg, type Slot,
} from '@ak/shared';
import type { Controls } from './input/controls';
import type { InputSource } from './session';

type Listener = (m: ServerMsg) => void;

/** WebSocket link to a room. Reconnects automatically with the same pid. */
export class RoomLink {
  ws: WebSocket | null = null;
  you = '';
  room: RoomSnapshot | null = null;
  rtt: number | null = null;
  private listeners = new Set<Listener>();
  private binListeners = new Set<(d: ArrayBuffer) => void>();
  private pingTimer = 0;
  private closedByUser = false;
  private retries = 0;
  status: 'connecting' | 'open' | 'closed' = 'connecting';
  onStatus?: (s: RoomLink['status']) => void;

  constructor(public code: string, private hello: () => Extract<ClientMsg, { t: 'hello' }>) {
    this.connect();
  }

  private connect(): void {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const base = (import.meta.env.VITE_WS_URL as string | undefined) ?? `${proto}://${location.host}`;
    const ws = new WebSocket(`${base}/ws?room=${this.code}`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.setStatus('connecting');
    ws.onopen = () => {
      this.retries = 0;
      this.setStatus('open');
      this.send(this.hello());
      clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.send({ t: 'ping', c: performance.now() }), 1000);
    };
    ws.onmessage = (ev) => {
      if (typeof ev.data === 'string') {
        const m = JSON.parse(ev.data) as ServerMsg;
        if (m.t === 'welcome') { this.you = m.you; this.room = m.room; }
        else if (m.t === 'room') this.room = m.room;
        else if (m.t === 'pong') {
          const r = performance.now() - m.c;
          this.rtt = this.rtt === null ? r : this.rtt * 0.7 + r * 0.3;
          this.send({ t: 'rtt', ms: Math.round(this.rtt) });
        } else if (m.t === 'error' && (m.code === 'full' || m.code === 'kicked')) this.closedByUser = true;
        for (const l of this.listeners) l(m);
      } else {
        for (const l of this.binListeners) l(ev.data as ArrayBuffer);
      }
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      this.setStatus('closed');
      if (!this.closedByUser && this.retries < 20) {
        this.retries++;
        setTimeout(() => this.connect(), Math.min(4000, 500 * this.retries));
      }
    };
  }

  private setStatus(s: RoomLink['status']): void { this.status = s; this.onStatus?.(s); }

  send(m: ClientMsg): void { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  sendBin(b: Uint8Array): void { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(b); }
  on(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  onBin(l: (d: ArrayBuffer) => void): () => void { this.binListeners.add(l); return () => this.binListeners.delete(l); }

  close(): void {
    this.closedByUser = true;
    clearInterval(this.pingTimer);
    this.ws?.close();
  }
}

/**
 * Lockstep input-delay session. Local input sampled at frame F is scheduled for F+delay,
 * so the remote side normally has it before it needs it. Spectators just consume both streams.
 */
export class NetSession implements InputSource {
  localSlot: Slot | null;
  private inputs: [Map<number, InputBits>, Map<number, InputBits>] = [new Map(), new Map()];
  private nextLocalFrame: number; // next frame index we will schedule local input for
  private pending: InputBits[] = [];
  private pendingStart = 0;
  private offBin: () => void;
  private stallSince = 0;
  private remoteMax = 0;

  constructor(private link: RoomLink, private start: MatchStartMsg, private controls: Controls) {
    this.localSlot = link.you === start.p1 ? 0 : link.you === start.p2 ? 1 : null;
    // frames 1..delay have neutral local input (known by both sides by convention)
    for (let f = 1; f <= start.delay; f++) { this.inputs[0].set(f, 0); this.inputs[1].set(f, 0); }
    this.nextLocalFrame = start.delay + 1;
    this.remoteMax = start.delay;
    this.offBin = link.onBin((d) => this.onPacket(d));
  }

  /** Spectators/reconnects may be far behind; the stage runs catch-up when many frames are ready. */
  framesBuffered(frame: number): number {
    let n = 0;
    while (this.inputs[0].has(frame + n) && this.inputs[1].has(frame + n)) n++;
    return n;
  }

  private onPacket(d: ArrayBuffer): void {
    const p = decodeInputs(d);
    if (!p) return;
    p.bits.forEach((b, i) => {
      const f = p.start + i + this.start.delay; // logged frame k → sim frame k+delay
      this.inputs[p.slot].set(f, b);
      if (p.slot !== this.localSlot) this.remoteMax = Math.max(this.remoteMax, f);
    });
    // our own echoed log (reconnect replay) also restores local schedule
    if (p.slot === this.localSlot) {
      const last = p.start + p.bits.length - 1 + this.start.delay;
      if (last + 1 > this.nextLocalFrame) this.nextLocalFrame = last + 1;
    }
  }

  ready(frame: number): boolean {
    if (this.localSlot !== null) this.scheduleLocal(frame);
    const ok = this.inputs[0].has(frame) && this.inputs[1].has(frame);
    if (!ok && !this.stallSince) this.stallSince = performance.now();
    if (ok) this.stallSince = 0;
    return ok;
  }

  /** Sample local input once per sim frame we try to advance, scheduled `delay` frames ahead. */
  private scheduleLocal(frame: number): void {
    const target = frame + this.start.delay;
    while (this.nextLocalFrame <= target) {
      const bits = this.controls.sample();
      const f = this.nextLocalFrame++;
      this.inputs[this.localSlot!].set(f, bits);
      if (!this.pending.length) this.pendingStart = f - this.start.delay; // log index (1-based) = sim frame - delay
      this.pending.push(bits);
      if (this.pending.length >= INPUT_BATCH) this.flush();
    }
  }

  private flush(): void {
    if (!this.pending.length || this.localSlot === null) return;
    this.link.sendBin(encodeInputs(this.localSlot, this.pendingStart, this.pending));
    this.pending = [];
  }

  get(frame: number): [InputBits, InputBits] {
    const a = this.inputs[0].get(frame)!, b = this.inputs[1].get(frame)!;
    // free memory behind us
    this.inputs[0].delete(frame - 600);
    this.inputs[1].delete(frame - 600);
    return [a, b];
  }

  afterStep(s: MatchState): void {
    if (this.localSlot !== null && s.frame % HASH_EVERY === 0) {
      this.link.send({ t: 'hash', matchId: this.start.matchId, f: s.frame, h: hashState(s) });
    }
  }

  pingMs(): number | null { return this.link.rtt === null ? null : Math.round(this.link.rtt); }

  waiting(): string | null {
    if (this.stallSince && performance.now() - this.stallSince > 600) return 'Очікуємо суперника…';
    if (this.link.status !== 'open') return 'Перепідключення…';
    return null;
  }

  dispose(): void {
    this.flush();
    this.offBin();
  }
}
