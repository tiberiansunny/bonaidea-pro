/**
 * Background music.
 * - 'hq': licensed tracks streamed via <audio> (no upfront decode, starts instantly, no load-time cost).
 * - 'retro': a tiny procedural chiptune loop (square lead, triangle bass, noise drums) — zero bytes to download.
 */
type Track = 'menu' | 'fight';

class Music {
  mode: 'hq' | 'retro' = 'hq';
  enabled = true;
  private el: Partial<Record<Track, HTMLAudioElement>> = {};
  private current: Track | null = null;
  private ctx: AudioContext | null = null;
  private chipGain: GainNode | null = null;
  private chipTimer = 0;
  private chipStep = 0;
  private chipNext = 0;
  private chipTrack: Track = 'menu';

  attach(ctx: AudioContext | null): void { this.ctx = ctx; }

  play(t: Track): void {
    if (this.current === t) return;
    this.stop();
    this.current = t;
    if (!this.enabled) return;
    if (this.mode === 'hq') {
      let a = this.el[t];
      if (!a) {
        a = new Audio(`./assets/audio/hq/music_${t}.mp3`);
        a.loop = true;
        a.preload = 'auto';
        a.volume = t === 'fight' ? 0.32 : 0.4;
        this.el[t] = a;
      }
      a.currentTime = 0;
      void a.play().catch(() => { /* autoplay blocked until first tap; retried by resume() */ });
    } else this.startChip(t);
  }

  /** Call after a user gesture (autoplay policies). */
  resume(): void {
    if (!this.enabled || !this.current) return;
    if (this.mode === 'hq') { const a = this.el[this.current]; if (a?.paused) void a.play().catch(() => {}); }
    else if (!this.chipTimer) this.startChip(this.current);
  }

  stop(): void {
    for (const a of Object.values(this.el)) a.pause();
    clearInterval(this.chipTimer);
    this.chipTimer = 0;
    if (this.chipGain) { this.chipGain.disconnect(); this.chipGain = null; }
    this.current = null;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    const t = this.current;
    this.stop();
    if (on && t) this.play(t);
  }

  // ───────── chiptune ─────────
  private startChip(t: Track): void {
    const c = this.ctx;
    if (!c) return;
    this.chipTrack = t;
    this.chipGain = c.createGain();
    this.chipGain.gain.value = 0.07;
    this.chipGain.connect(c.destination);
    this.chipStep = 0;
    this.chipNext = c.currentTime + 0.05;
    clearInterval(this.chipTimer);
    this.chipTimer = window.setInterval(() => this.schedule(), 50);
  }

  private schedule(): void {
    const c = this.ctx, g = this.chipGain;
    if (!c || !g) return;
    const bpm = this.chipTrack === 'fight' ? 150 : 112;
    const step = 60 / bpm / 4;
    // A minor riff (fight) / C major arpeggio (menu); 32 sixteenth steps
    const lead = this.chipTrack === 'fight'
      ? [69, 0, 72, 0, 76, 0, 74, 72, 69, 0, 67, 0, 69, 0, 0, 0, 65, 0, 69, 0, 72, 0, 71, 69, 67, 0, 64, 0, 67, 0, 71, 0]
      : [60, 64, 67, 72, 67, 64, 60, 0, 62, 65, 69, 74, 69, 65, 62, 0, 64, 67, 71, 76, 71, 67, 64, 0, 65, 69, 72, 77, 72, 0, 67, 0];
    const bass = this.chipTrack === 'fight'
      ? [45, 45, 45, 45, 41, 41, 43, 43]
      : [48, 48, 50, 50, 52, 52, 53, 55];
    while (this.chipNext < c.currentTime + 0.2) {
      const i = this.chipStep % 32;
      const t = this.chipNext;
      const n = lead[i]!;
      if (n) this.note(t, n, step * 0.9, 'square', 0.6);
      if (i % 4 === 0) this.note(t, bass[(i / 4) % 8]!, step * 3.5, 'triangle', 1);
      if (i % 8 === 4 || (this.chipTrack === 'fight' && i % 8 === 6)) this.noise(t, 0.06, 0.5); // snare
      if (i % 4 === 0) this.kick(t);
      this.chipStep++;
      this.chipNext += step;
    }
  }

  private note(t: number, midi: number, dur: number, type: OscillatorType, vol: number): void {
    const c = this.ctx!, o = c.createOscillator(), e = c.createGain();
    o.type = type;
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    e.gain.setValueAtTime(vol, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(e).connect(this.chipGain!);
    o.start(t);
    o.stop(t + dur + 0.01);
  }

  private kick(t: number): void {
    const c = this.ctx!, o = c.createOscillator(), e = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    e.gain.setValueAtTime(1.2, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(e).connect(this.chipGain!);
    o.start(t);
    o.stop(t + 0.15);
  }

  private noise(t: number, dur: number, vol: number): void {
    const c = this.ctx!;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), e = c.createGain();
    s.buffer = buf;
    e.gain.setValueAtTime(vol, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(e).connect(this.chipGain!);
    s.start(t);
  }
}

export const music = new Music();
