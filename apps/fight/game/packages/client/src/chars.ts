/** Display metadata per fighter (UI only). */
export const CHAR_UI: Record<string, { icon: string; desc: string; color: string }> = {
  pyro: { icon: '🔥', desc: 'Вогонь · куля, ривок, злет', color: '#ff8a1f' },
  frost: { icon: '❄️', desc: 'Лід · сфера-заморозка, підкат, шипи', color: '#6fd3ff' },
  granny: { icon: '👵', desc: 'Качалка · капець, таран сумкою, пенсійний плюх', color: '#d36ad0' },
};
export const charIcon = (id: string) => CHAR_UI[id]?.icon ?? '🥊';
