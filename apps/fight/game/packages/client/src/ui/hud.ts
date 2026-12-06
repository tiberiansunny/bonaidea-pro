import { cooldownOf, CD_MOVES, getFighter, motionProgress, ROUNDS_TO_WIN, type MatchState, type MoveId, type MotionToken } from '@ak/shared';

const BTN: Record<number, string> = { 16: 'HP', 32: 'LP', 64: 'HK', 128: 'LK' };
const MOVE_NAMES: Record<string, [string, string, string]> = {};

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
  private movesEl = $('moves');
  private local: number | null = null;
  private mvCache: { el: HTMLElement; fill: HTMLElement; cd: HTMLElement; motion: MotionToken[]; move: MoveId; len: number; last: string }[] = [];
  private mvFacing = 0;
  private mvChar = '';

  /** Special-move hint chips for the local player (null hides them). */
  setLocal(slot: number | null, s?: MatchState): void {
    this.local = slot;
    this.mvChar = '';
    this.movesEl.hidden = slot === null;
    if (slot !== null && s) this.buildMoves(s);
  }

  private buildMoves(s: MatchState): void {
    const f = s.fighters[this.local!]!;
    const def = getFighter(f.charId);
    const arrow = (t: MotionToken) => {
      const fw = f.facing > 0 ? '→' : '←', bk = f.facing > 0 ? '←' : '→';
      return ({ D: '↓', U: '↑', N: '', F: fw, B: bk, DF: f.facing > 0 ? '↘' : '↙' } as const)[t];
    };
    const sp = ['SP', 'SP+' + (f.facing > 0 ? '→' : '←'), 'SP+↓'];
    const names = specialNames(f.charId);
    this.movesEl.classList.toggle('p2', this.local === 1);
    this.movesEl.innerHTML = '';
    this.mvCache = def.specials.map((d, i) => {
      const el = document.createElement('div');
      el.className = 'mv';
      el.innerHTML = `<div class="fill"></div><div class="cd"></div><span class="k">${d.motion.map(arrow).filter(Boolean).join('')}<i>${BTN[d.button] ?? ''}</i></span><span class="n">${names[i] ?? ''}</span><span class="sp">${sp[i]}</span>`;
      this.movesEl.appendChild(el);
      return { el, fill: el.querySelector<HTMLElement>('.fill')!, cd: el.querySelector<HTMLElement>('.cd')!, motion: d.motion, move: d.move, len: d.motion.length + 1, last: '' };
    });
    this.mvFacing = f.facing;
    this.mvChar = f.charId;
  }

  private updateMoves(s: MatchState): void {
    if (this.local === null) return;
    const f = s.fighters[this.local]!;
    if (this.mvChar !== f.charId || (this.mvFacing !== f.facing && f.state !== 'SPECIAL')) this.buildMoves(s);
    const def = getFighter(f.charId);
    for (const m of this.mvCache) {
      const prog = motionProgress(f.history, m.motion, 14);
      const ci = CD_MOVES.indexOf(m.move);
      const cdLeft = ci >= 0 ? f.cd[ci]! : 0;
      const cdPct = cdLeft > 0 ? Math.round((cdLeft / Math.max(1, cooldownOf(def, m.move))) * 100) : 0;
      const doing = f.state === 'SPECIAL' && f.moveId === m.move && f.stateFrame < 3;
      const pct = doing ? 100 : Math.round((prog / m.len) * 100);
      const key = `${pct}|${cdPct}|${doing}`;
      if (key === m.last) continue;
      m.last = key;
      m.fill.style.width = `${pct}%`;
      m.cd.style.height = `${cdPct}%`;
      m.el.classList.toggle('hot', prog > 0 && prog >= m.motion.length);
      m.el.classList.toggle('cool', cdPct > 0);
      if (doing) { m.el.classList.remove('done'); void m.el.offsetWidth; m.el.classList.add('done'); }
    }
  }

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

  /** Photo avatar if the player has one, otherwise the character's portrait. */
  setAvatars(faces: (string | null)[], chars: string[]): void {
    [$('av1'), $('av2')].forEach((el, i) => {
      const face = faces[i];
      el.style.backgroundImage = face ? '' : `url(./assets/portraits/${chars[i]}.webp)`;
      el.innerHTML = face ? `<img src="${face}" alt="">` : '';
    });
  }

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
    this.updateMoves(s);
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

/** Short Ukrainian names of each fighter's three specials (HUD hint chips). */
export function specialNames(id: string): [string, string, string] {
  return MOVE_NAMES[id] ?? (({
    pyro: ['Жар-вугілля', 'Ривок з топки', 'Вогняний злет'], frost: ['Фреонова куля', 'Підкат по інею', 'Бурульки'], granny: ['Капець', 'Таран сумкою', 'Пенсійний плюх'],
    master: ['Кидок ключа', 'Таран', 'Удар Тора'], solder: ['Крапля олова', 'Ривок', 'Друкована плата'], librarian: ['Летюча книга', 'Підкат', 'Стос книг'],
    welder: ['Дуга', 'Ривок', 'Сніп іскор'], sergeant: ['Кирзач', 'Марш-кидок', 'Упор лежачи!'], sparky: ['Блискавка', 'Ривок', '380 вольт'],
    stacker: ['Коробка', 'Рохля', 'Пресування'], inspector: ['Штамп', 'Підкат', 'Гігантський БРАК'], cleaner: ['Мило', 'Верхи на швабрі', 'Відро'],
    drone: ['Скид', 'Ривок', 'Дрон-таксі'], cook: ['Вареник', 'Кришка-щит', 'Борщова хвиля'], guard: ['Ліхтар', 'Таран', 'Турнікет з-під землі'],
  } as Record<string, [string, string, string]>)[id] ?? ['Спец 1', 'Спец 2', 'Спец 3']);
}
