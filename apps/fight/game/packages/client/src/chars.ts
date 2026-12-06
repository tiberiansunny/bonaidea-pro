import { getFighter } from '@ak/shared';

/** Display metadata per fighter (UI only). */
export const CHAR_UI: Record<string, { icon: string; desc: string; color: string; bio?: string }> = {
  pyro: { icon: '🔥', desc: 'Котельня · жар-вугілля, ривок, вогняний злет', color: '#ff8a1f', bio: 'Тридцять років у котельні. Тепер гріє тебе.' },
  frost: { icon: '❄️', desc: 'Фреон · крижана куля, підкат, бурульки', color: '#6fd3ff', bio: 'Фреон у жилах. Усміхається раз на зиму.' },
  granny: { icon: '👵', desc: 'Качалка · капець, таран сумкою, пенсійний плюх', color: '#d36ad0', bio: 'Займала чергу з п’ятої ранку. Займе і твоє місце.' },
  master: { icon: '🔧', desc: 'Ключ на 32 · кидок ключа, таран, удар Тора', color: '#f08a24', bio: 'Полагодить усе. Крім твого обличчя.' },
  solder: { icon: '🔌', desc: 'Паяльник · крапля олова, ривок, іскри з підлоги', color: '#4fd48a', bio: 'Каніфоль замість парфумів.' },
  librarian: { icon: '📚', desc: 'Тиша! · «Ш-ш-ш» заморожує, підкат, стос книг', color: '#c9a36b', bio: 'Штраф за прострочку — зуби.' },
  welder: { icon: '🧑‍🏭', desc: 'Електрод · дуга, ривок, злет у снопі іскор', color: '#ffb347', bio: 'Не дивись на дугу. І на нього теж.' },
  sergeant: { icon: '🎖️', desc: 'Старшина · кирзач, марш-кидок, присід', color: '#7c9a52', bio: 'Упор лежачи прийняти!' },
  sparky: { icon: '⚡', desc: '380 вольт · блискавка, ривок, злет-розряд', color: '#ffe04a', bio: 'Перевіряє фазу язиком.' },
  stacker: { icon: '📦', desc: 'Комірник · коробка, таран, пресування', color: '#b07a4a', bio: 'Списав три тонни — і тебе спише.' },
  inspector: { icon: '🧾', desc: 'ОТК · штамп заморожує, підкат, шипи-пломби', color: '#e44b4b', bio: 'Ти — брак.' },
  cleaner: { icon: '🧹', desc: 'Мокра підлога · мило-заморозка, підкат, плюх', color: '#5aa9e6', bio: 'Куди по мокрому?!' },
  drone: { icon: '🛸', desc: 'Дронщик · скид, ривок, злет', color: '#8bbf5a', bio: 'Бачить тебе з висоти 300 метрів.' },
  cook: { icon: '🍲', desc: 'Кухарка · вареник, таран черпаком, плюх', color: '#e46b4b', bio: 'Добавки не буде.' },
  guard: { icon: '🔦', desc: 'Вахтер · ліхтар, таран, турнікет з підлоги', color: '#5a7ab8', bio: 'Перепустку покажи.' },
};
export const charIcon = (id: string) => CHAR_UI[id]?.icon ?? '🥊';

export type ProjStyle = 'fire' | 'ice' | 'slipper' | 'book' | 'wrench' | 'spark' | 'shush' | 'bolt' | 'boot' | 'box' | 'stamp' | 'soap' | 'drone' | 'dumpling' | 'beam';
export type Element = 'fire' | 'ice' | 'spark' | 'bolt' | 'dust';

const PROJ: Record<string, ProjStyle> = {
  pyro: 'fire', frost: 'ice', granny: 'slipper', master: 'wrench', solder: 'spark', librarian: 'book', welder: 'spark',
  sergeant: 'boot', sparky: 'bolt', stacker: 'box', inspector: 'stamp', cleaner: 'soap', drone: 'drone', cook: 'dumpling', guard: 'beam',
};
const ELEM: Record<string, Element> = {
  pyro: 'fire', frost: 'ice', welder: 'spark', solder: 'spark', sparky: 'bolt', librarian: 'dust', inspector: 'dust',
  cleaner: 'ice', drone: 'dust', master: 'spark', guard: 'bolt',
};

export interface Traits { proj: ProjStyle; elem: Element; s2: 'dash' | 'slide' | 'ram'; s3: 'rise' | 'spike' | 'plop'; lowS2: boolean }
const cache: Record<string, Traits> = {};
/** Render/AI traits derived from frame data (so the 12 archetype fighters need no per-id branches). */
export function traits(id: string): Traits {
  if (cache[id]) return cache[id]!;
  const d = getFighter(id);
  const s2 = d.moves.special2, s3 = d.moves.special3;
  const lowS2 = s2.hitLevel === 'LOW';
  const t: Traits = {
    proj: PROJ[id] ?? 'fire',
    elem: ELEM[id] ?? 'dust',
    s2: lowS2 ? 'slide' : (s2.hitbox && s2.hitbox.h >= 80 && (s2.dash?.speed ?? 0) <= 1250) ? 'ram' : 'dash',
    s3: s3.rise ? ((s3.hitbox?.y ?? 0) < 0 ? 'plop' : 'rise') : 'spike',
    lowS2,
  };
  return (cache[id] = t);
}

/** Which way the painted portrait looks (R = toward screen right). Used to mirror portraits so opponents face each other. */
const LEFT_FACING = new Set<string>(); // all painted portraits look to the right
export const portraitFacing = (id: string): 'L' | 'R' => (LEFT_FACING.has(id) ? 'L' : 'R');
