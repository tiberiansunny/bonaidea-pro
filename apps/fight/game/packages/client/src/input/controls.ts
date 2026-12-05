import { Btn, type InputBits } from '@ak/shared';

/** Merges keyboard + multi-touch into one uint16 bitmask sampled once per sim tick. */
export class Controls {
  private keys = new Set<string>();
  private touchDir = 0;
  private touchBtns = new Map<number, number>(); // pointerId → bit
  private dpadPointer: number | null = null;
  private padEl = document.getElementById('pad')!;
  private dpad = document.getElementById('dpad')!;
  private knob = document.getElementById('knob')!;
  deadzone = 0.28;
  enabled = true;

  static readonly isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

  private readonly keyMap: Record<string, number> = {
    ArrowUp: Btn.UP, KeyW: Btn.UP, ArrowDown: Btn.DOWN, KeyS: Btn.DOWN,
    ArrowLeft: Btn.LEFT, KeyA: Btn.LEFT, ArrowRight: Btn.RIGHT, KeyD: Btn.RIGHT,
    KeyU: Btn.HP, KeyJ: Btn.LP, KeyI: Btn.HK, KeyK: Btn.LK,
    KeyL: Btn.BLK, Space: Btn.BLK, KeyO: Btn.SP, Semicolon: Btn.SP,
  };

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (this.keyMap[e.code] !== undefined) { this.keys.add(e.code); e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.touchBtns.clear(); this.resetDpad(); });
    this.bindDpad();
    this.bindButtons();
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  showPad(on: boolean): void {
    this.padEl.hidden = !(on && Controls.isTouch);
  }

  sample(): InputBits {
    if (!this.enabled) return 0;
    let bits = this.touchDir;
    for (const k of this.keys) bits |= this.keyMap[k] ?? 0;
    for (const b of this.touchBtns.values()) bits |= b;
    return bits;
  }

  private resetDpad(): void {
    this.dpadPointer = null;
    this.touchDir = 0;
    this.knob.style.transform = '';
  }

  private bindDpad(): void {
    const update = (e: PointerEvent) => {
      const r = this.dpad.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
      const len = Math.hypot(dx, dy);
      const lim = Math.min(1, len);
      this.knob.style.transform = len > 0 ? `translate(${(dx / len) * lim * 70}%, ${(dy / len) * lim * 70}%)` : '';
      if (len < this.deadzone) { this.touchDir = 0; return; }
      // 8 sectors of 45°
      const a = Math.atan2(dy, dx);
      const sector = Math.round(a / (Math.PI / 4)); // -4..4
      const dirs: Record<number, number> = {
        0: Btn.RIGHT, 1: Btn.RIGHT | Btn.DOWN, 2: Btn.DOWN, 3: Btn.DOWN | Btn.LEFT,
        4: Btn.LEFT, [-4]: Btn.LEFT, [-3]: Btn.UP | Btn.LEFT, [-2]: Btn.UP, [-1]: Btn.UP | Btn.RIGHT,
      };
      this.touchDir = dirs[sector] ?? 0;
      dx = dy = 0;
    };
    this.dpad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.dpadPointer = e.pointerId;
      this.dpad.setPointerCapture(e.pointerId);
      update(e);
    });
    this.dpad.addEventListener('pointermove', (e) => { if (e.pointerId === this.dpadPointer) update(e); });
    const end = (e: PointerEvent) => { if (e.pointerId === this.dpadPointer) this.resetDpad(); };
    this.dpad.addEventListener('pointerup', end);
    this.dpad.addEventListener('pointercancel', end);
    this.dpad.addEventListener('lostpointercapture', end);
  }

  private bindButtons(): void {
    const container = document.getElementById('btns')!;
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('button')];
    const bitOf = (el: Element | null) => (el instanceof HTMLButtonElement ? (Btn as Record<string, number>)[el.dataset.b ?? ''] ?? 0 : 0);
    const refresh = () => {
      const active = new Set(this.touchBtns.values());
      for (const b of buttons) b.classList.toggle('on', active.has(bitOf(b)));
    };
    // finger can slide between buttons (common on arcade layouts)
    const at = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      return el && container.contains(el) ? bitOf(el) : 0;
    };
    container.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      container.setPointerCapture(e.pointerId);
      const b = at(e);
      if (b) this.touchBtns.set(e.pointerId, b);
      if (navigator.vibrate && b) navigator.vibrate(8);
      refresh();
    });
    container.addEventListener('pointermove', (e) => {
      if (!this.touchBtns.has(e.pointerId)) return;
      const b = at(e);
      if (b && b !== this.touchBtns.get(e.pointerId)) { this.touchBtns.set(e.pointerId, b); refresh(); }
    });
    const end = (e: PointerEvent) => { this.touchBtns.delete(e.pointerId); refresh(); };
    container.addEventListener('pointerup', end);
    container.addEventListener('pointercancel', end);
    container.addEventListener('lostpointercapture', end);
  }
}
