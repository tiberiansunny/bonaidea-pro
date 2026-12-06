import { getFighter, type RoomSnapshot } from '@ak/shared';
import { CHAR_UI } from '../chars';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Slots already shown filled; a slot that fills since the last render plays the "advance" animation. */
const seen = new Set<string>();
let seenChampion: string | null = null;

type FaceOf = (id: string) => string | null;

function card(r: RoomSnapshot, id: string | null, faceOf: FaceOf, you: string | null, cls: string, key: string, delay: number): string {
  if (!id) return `<div class="bc empty ${cls}"><div class="bp"></div><div class="bn">—</div></div>`;
  const m = r.members.find((x) => x.id === id);
  const char = m?.char ?? 'pyro';
  const face = faceOf(id);
  const fresh = !seen.has(key);
  seen.add(key);
  const color = CHAR_UI[char]?.color ?? '#fff';
  return `<div class="bc ${cls} ${fresh ? 'adv' : ''} ${id === you ? 'me' : ''}" style="--c:${color};--d:${delay}ms">
    <div class="bp" style="background-image:url(./assets/portraits/${char}.webp)">${face ? `<img src="${face}" alt="">` : ''}</div>
    <div class="bn">${esc(m?.name ?? '?')}${m?.name !== getFighter(char).name ? `<small>${esc(getFighter(char).name)}</small>` : ''}</div></div>`;
}

/** Animated tournament / king-of-the-hill view used in the room lobby. */
export function bracketScreen(r: RoomSnapshot, you: string | null, faceOf: FaceOf): string {
  if (r.matchNo === 0 && r.phase === 'lobby') { seen.clear(); seenChampion = null; }
  let champ = '';
  if (r.champion) {
    const fresh = seenChampion !== r.champion;
    seenChampion = r.champion;
    const confetti = fresh ? Array.from({ length: 36 }, (_, i) =>
      `<i style="left:${(i * 37) % 100}%;--h:${(i * 47) % 360};animation-delay:${(i % 12) * 90}ms;animation-duration:${1600 + (i % 5) * 300}ms"></i>`).join('') : '';
    champ = `<div class="champ ${fresh ? 'fresh' : ''}"><div class="confetti">${confetti}</div>
      <div class="crown">👑</div>${card(r, r.champion, faceOf, you, 'big', `champ:${r.champion}`, 0)}<div class="ct">ЧЕМПІОН</div></div>`;
  }
  if (r.mode === 'tournament' && r.bracket) {
    const last = r.bracket.length - 1;
    const cols = r.bracket.map((round, ri) => `<div class="bcol">
      <div class="bh">${ri === last ? 'ФІНАЛ' : ri === last - 1 && last > 1 ? 'ПІВФІНАЛ' : `РАУНД ${ri + 1}`}</div>
      ${round.map((bm, mi) => {
        const live = !!r.current && bm.a === r.current.p1 && bm.b === r.current.p2 && !bm.winner;
        const st = (id: string | null) => (bm.winner ? (bm.winner === id ? 'win' : 'lose') : '');
        return `<div class="bm ${live ? 'live' : ''}">
          ${card(r, bm.a, faceOf, you, st(bm.a), `${ri}:${mi}:a:${bm.a}`, mi * 120)}
          <div class="vs">${live ? 'VS' : bm.winner ? '✓' : 'vs'}</div>
          ${card(r, bm.b, faceOf, you, st(bm.b), `${ri}:${mi}:b:${bm.b}`, mi * 120 + 60)}
        </div>`;
      }).join('')}</div>`).join('');
    return `<div class="bracket">${champ}<div class="bcols">${cols}</div></div>`;
  }
  if (r.mode === 'koth' && r.queue.length) {
    const king = r.queue[0] ?? null;
    const q = r.queue.slice(1).map((id, i) => card(r, id, faceOf, you, i === 0 && r.current ? 'next' : '', `q:${i}:${id}`, i * 90)).join('<div class="arrow">›</div>');
    return `<div class="bracket koth">${champ}<div class="kingrow"><div class="crown">👑</div>${card(r, king, faceOf, you, 'big', `king:${king}`, 0)}
      <div class="vs">${r.current ? 'VS' : ''}</div><div class="queue">${q || '<div class="small" style="opacity:.6">Черга порожня</div>'}</div></div></div>`;
  }
  return champ ? `<div class="bracket">${champ}</div>` : '';
}
