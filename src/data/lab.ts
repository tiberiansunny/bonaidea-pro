// Lab: side projects and experiments. Each one runs as its own Cloudflare Worker
// on its own subdomain, so nothing here can take the main site down.
// To add a project: append an item. Keep `d` to one sentence.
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
  },
  {
    t: 'Maister z nulia: Electrics',
    d: 'A gamified electrics course in 3–5 minute lessons, with live circuit simulations, streak reminders and a developer analytics panel.',
    url: 'https://maister.bonaidea.pro',
    tg: 'maister_z_nulia_bot',
    tags: ['Telegram Mini App', 'Simulations', 'Analytics'],
    status: 'beta',
    langs: ['uk'],
  },
];
