// Lab: side projects and experiments. Each one runs as its own Cloudflare Worker
// on its own subdomain, so nothing here can take the main site down.
// To add a project: append an item. Keep `d` to one sentence, meta values to 1–2 words.
export type Lang = 'uk' | 'en';

// Badge labels and full names for the language chips on /lab.
export const LANGS: Record<Lang, { code: string; name: string }> = {
  uk: { code: 'UA', name: 'Ukrainian' },
  en: { code: 'EN', name: 'English' },
};

export interface LabItem {
  t: string;          // name
  d: string;          // one-line description
  url: string;        // live app
  tg?: string;        // Telegram bot username, without @
  tags: string[];     // stack / skills shown
  status: 'live' | 'beta' | 'soon';
  langs: Lang[];      // UI languages; one item = single-language app
  kind: string;       // what it is: game, course, tool…
  on: string;         // where it runs
  price: string;      // free, freemium, paid
  since: string;      // first release, e.g. 'dec 2026'
  health?: string;    // key in /api/lab-status → live online dot + version
  preview?: string;   // /media/lab/<name> → <name>.mp4 loop + <name>.webp poster (1280×800, ≤1 MB)
}

export const lab: LabItem[] = [
  {
    t: 'Pytomi Slova',
    d: 'A daily word game for native Ukrainian vocabulary: level test, spaced repetition, streaks, duels and friends leaderboard.',
    url: 'https://slova.bonaidea.pro',
    tg: 'pytomislova_bot',
    tags: ['Telegram Mini App', 'Cloudflare Workers + D1', 'Bot automation'],
    status: 'live',
    langs: ['uk'],
    kind: 'word game',
    on: 'telegram · web',
    price: 'free',
    since: 'dec 2026',
    health: 'slova',
    preview: '/media/lab/slova',
  },
  {
    t: 'Maister z nulia',
    d: 'Gamified trade courses in 5-minute lessons. Electrics is live with circuit simulations and streak reminders; plumbing and tiling are next.',
    url: 'https://maister.bonaidea.pro',
    tg: 'maister_z_nulia_bot',
    tags: ['Telegram Mini App', 'Simulations', 'Analytics'],
    status: 'beta',
    langs: ['uk'],
    kind: 'trade courses',
    on: 'telegram · web',
    price: 'free',
    since: 'dec 2026',
    health: 'maister',
    preview: '/media/lab/maister',
  },
  {
    t: 'Arena Rumble',
    d: 'A 16-bit arcade fighter for phones: vs CPU or online rooms for up to 8 friends with live spectating and tournaments.',
    url: 'https://fight.bonaidea.pro',
    tg: 'mkfight_bot',
    tags: ['Deterministic netcode', 'Cloudflare Durable Objects', 'Phaser 3'],
    status: 'beta',
    langs: ['uk'],
    kind: 'fighting game',
    on: 'telegram · web',
    price: 'free',
    since: 'dec 2026',
  },
];
