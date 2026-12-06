/**
 * Synthesized retro SFX via Web Audio, with optional sample overrides:
 * put files in /assets/audio/ and list them in /assets/audio/manifest.json
 * as { "sounds": { "hit": "hit.ogg", "roundStart": "round.mp3", ... } }.
 */
export type SfxName =
  | 'hit' | 'heavy' | 'block' | 'whiff' | 'jump' | 'fire' | 'ice' | 'clash' | 'throw'
  | 'ko' | 'roundStart' | 'fight' | 'finish' | 'finisher' | 'win' | 'select' | 'move' | 'shatter' | 'camera';

const VOICE: Partial<Record<SfxName, string>> = {};

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private samples = new Map<string, AudioBuffer>();
  private noise: AudioBuffer | null = null;
  muted = false;
  announcer = true;
  /** 'hq' = licensed recorded SFX (lazy-loaded ~150 KB after the first tap), 'retro' = synth only. */
  mode: 'hq' | 'retro' = 'hq';
  private hq = new Map<string, AudioBuffer>();
  private hqLoading = false;
  private static readonly HQ: Partial<Record<SfxName, string>> = {
    hit: 'hit', heavy: 'heavy', block: 'block', whiff: 'whiff', jump: 'jump', fire: 'fire', ice: 'ice',
    clash: 'clash', throw: 'throw', ko: 'ko', select: 'select', win: 'crowd', shatter: 'shatter', camera: 'camera',
  };

  get context(): AudioContext | null { return this.ctx; }

  private loadHQ(): void {
    if (this.hqLoading || !this.ctx || this.mode !== 'hq') return;
    this.hqLoading = true;
    const ctx = this.ctx;
    for (const file of new Set(Object.values(Sfx.HQ))) {
      fetch(`./assets/audio/hq/${file}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((b) => ctx.decodeAudioData(b)).then((buf) => this.hq.set(file!, buf)).catch(() => { /* synth fallback */ });
    }
  }

  unlock(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let x = 1234567;
    for (let i = 0; i < len; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; d[i] = (x / 0x3fffffff) - 1; }
    void this.loadManifest();
    this.loadHQ();
  }

  private async loadManifest(): Promise<void> {
    try {
      const res = await fetch('./assets/audio/manifest.json');
      if (!res.ok) return;
      const m = (await res.json()) as { sounds?: Record<string, string> };
      await Promise.all(Object.entries(m.sounds ?? {}).map(async ([k, file]) => {
        const r = await fetch(`./assets/audio/${file}`);
        if (r.ok && this.ctx) this.samples.set(k, await this.ctx.decodeAudioData(await r.arrayBuffer()));
      }));
    } catch { /* optional */ }
  }

  play(name: SfxName, opts: { text?: string } = {}): void {
    if (this.muted || !this.ctx || !this.master) return;
    const hqName = this.mode === 'hq' ? Sfx.HQ[name] : undefined;
    const hqBuf = hqName ? this.hq.get(hqName) : undefined;
    if (hqBuf) {
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = hqBuf;
      src.playbackRate.value = name === 'hit' || name === 'block' ? 0.94 + Math.random() * 0.12 : 1; // avoid machine-gun repetition
      g.gain.value = name === 'win' ? 0.5 : name === 'whiff' || name === 'jump' ? 0.55 : 0.9;
      src.connect(g).connect(this.master);
      src.start();
      const line = opts.text ?? VOICE[name];
      if (line && this.announcer) this.say(line);
      return;
    }
    const sample = this.samples.get(name);
    if (sample) {
      const src = this.ctx.createBufferSource();
      src.buffer = sample;
      src.connect(this.master);
      src.start();
      return;
    }
    const t = this.ctx.currentTime;
    switch (name) {
      case 'hit': this.noiseHit(t, 0.12, 1800, 0.7); this.tone(t, 140, 60, 0.12, 'square', 0.5); break;
      case 'heavy': this.noiseHit(t, 0.25, 900, 0.9); this.tone(t, 110, 40, 0.25, 'square', 0.7); break;
      case 'block': this.tone(t, 900, 600, 0.06, 'square', 0.3); this.noiseHit(t, 0.05, 4000, 0.3); break;
      case 'whiff': this.noiseSweep(t, 0.12, 600, 2600, 0.25); break;
      case 'jump': this.tone(t, 220, 520, 0.12, 'triangle', 0.25); break;
      case 'throw': this.noiseHit(t, 0.3, 500, 0.8); this.tone(t, 90, 45, 0.3, 'sawtooth', 0.5); break;
      case 'fire': this.noiseSweep(t, 0.45, 300, 1400, 0.45); this.tone(t, 180, 90, 0.4, 'sawtooth', 0.25); break;
      case 'ice': this.tone(t, 1400, 2400, 0.25, 'sine', 0.25); this.tone(t + 0.05, 2100, 3000, 0.2, 'sine', 0.15); break;
      case 'clash': this.noiseHit(t, 0.35, 2500, 0.7); break;
      case 'ko': this.tone(t, 160, 30, 0.9, 'sawtooth', 0.6); this.noiseHit(t, 0.6, 400, 0.6); break;
      case 'select': this.tone(t, 660, 990, 0.08, 'square', 0.25); break;
      case 'shatter': this.noiseHit(t, 0.5, 5000, 0.8); this.tone(t, 2400, 900, 0.4, 'square', 0.15); break;
      case 'camera': this.noiseHit(t, 0.06, 6000, 0.6); this.noiseHit(t + 0.09, 0.05, 4000, 0.5); break;
      case 'move': this.tone(t, 440, 440, 0.04, 'square', 0.15); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(t + i * 0.12, f, f, 0.18, 'square', 0.25)); break;
      case 'roundStart': case 'fight': case 'finish': case 'finisher':
        this.tone(t, name === 'fight' ? 330 : 220, name === 'fight' ? 660 : 220, 0.3, 'square', 0.3);
        break;
    }
    const line = opts.text ?? VOICE[name];
    if (line && this.announcer) this.say(line);
  }

  say(text: string): void {
    if (this.muted || !this.announcer || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = /[а-яіїєґ]/i.test(text) ? 'uk-UA' : 'en-US';
      u.rate = 0.85;
      u.pitch = 0.55;
      u.volume = 0.9;
      speechSynthesis.speak(u);
    } catch { /* ignore */ }
  }

  private tone(t: number, f0: number, f1: number, dur: number, type: OscillatorType, vol: number): void {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noiseHit(t: number, dur: number, cutoff: number, vol: number): void {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t);
    s.stop(t + dur);
  }

  private noiseSweep(t: number, dur: number, f0: number, f1: number, vol: number): void {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t);
    s.stop(t + dur);
  }
}

export const sfx = new Sfx();
