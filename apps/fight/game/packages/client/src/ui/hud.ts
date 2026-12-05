import { getFighter, ROUNDS_TO_WIN, type MatchState } from '@ak/shared';

const $ = (id: string) => document.getElementById(id)!;

class Hud {
  private root = $('hud');
  private hp = [$('hp1'), $('hp2')];
  private lag = [$('lag1'), $('lag2')];
  private names = [$('n1'), $('n2')];
  private wins = [$('w1'), $('w2')];
  private timer = $('timer');
  private ping = $('ping');
  private bannerEl = $('banner');
  private subEl = $('sub');
  private bannerTimer = 0;
  private last = ['', '', '', '', ''];
  private comboEl = [$('combo0'), $('combo1')];
  private comboT = [0, 0];
  private quipEl = $('quip');
  private quipT = 0;
  private quipBusyUntil = 0;

  combo(slot: number, hits: number, dmg: number): void {
    const el = this.comboEl[slot]!;
    el.innerHTML = `${hits} HITS<small>${Math.round(dmg / 10)}% ПОШКОДЖЕНЬ</small>`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(this.comboT[slot]);
    this.comboT[slot] = window.setTimeout(() => el.classList.remove('on'), 1300);
  }

  /** Commentator line; low-priority lines don't interrupt a fresh one. */
  quip(text: string, priority = false): void {
    const now = performance.now();
    if (!priority && now < this.quipBusyUntil) return;
    this.quipBusyUntil = now + 2600;
    this.quipEl.textContent = text;
    this.quipEl.classList.add('on');
    clearTimeout(this.quipT);
    this.quipT = window.setTimeout(() => this.quipEl.classList.remove('on'), 3200);
  }

  show(on: boolean): void { this.root.hidden = !on; }

  setNames(n: [string, string]): void {
    this.names[0]!.textContent = n[0].toUpperCase();
    this.names[1]!.textContent = n[1].toUpperCase();
  }

  update(s: MatchState, ping: number | null, waiting: string | null): void {
    s.fighters.forEach((f, i) => {
      const pct = `${(f.health / getFighter(f.charId).maxHealth) * 100}%`;
      if (this.last[i] !== pct) {
        this.hp[i]!.style.width = pct;
        this.lag[i]!.style.width = pct;
        this.hp[i]!.classList.toggle('low', f.health < 250);
        this.last[i] = pct;
      }
      const w = '●'.repeat(Math.min(f.roundWins, ROUNDS_TO_WIN));
      if (this.wins[i]!.textContent !== w) this.wins[i]!.textContent = w;
    });
    const t = String(Math.ceil(s.timer / 60)).padStart(2, '0');
    if (this.last[2] !== t) { this.timer.textContent = t; this.last[2] = t; }
    const pingText = waiting ?? (ping !== null ? `${ping} ms` : '');
    if (this.last[3] !== pingText) {
      this.ping.hidden = !pingText;
      this.ping.textContent = pingText;
      this.ping.classList.toggle('bad', !!waiting || (ping ?? 0) > 150);
      this.last[3] = pingText;
    }
  }

  banner(text: string, sub = '', ms = 1200, red = false): void {
    clearTimeout(this.bannerTimer);
    this.bannerEl.textContent = text;
    this.subEl.textContent = sub;
    this.bannerEl.classList.toggle('red', red);
    this.bannerEl.classList.add('on');
    this.subEl.classList.toggle('on', !!sub);
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.remove('on');
      this.subEl.classList.remove('on');
    }, ms);
  }

  clearBanner(): void {
    clearTimeout(this.bannerTimer);
    this.bannerEl.classList.remove('on');
    this.subEl.classList.remove('on');
  }
}

export const hud = new Hud();
