# LEVEL 26 (surprise birthday game for Nazar)

Canvas 2D platformer, landscape, fullscreen on phones. The title screen keeps the surprise (no name, no photo).
Six locations: warehouse, accounting (red cells), tower of reports, procurement (rising prices, vanishing discounts), DM dungeon, audit arena.
26 Monster cans = 26 levels; each flavour gives its own boost. Final boss: the Audit Golem. Ending: freed princess, can-holder mug, wishes and leaderboard.

- `public/` — game (`game.js`), toon head/shirt/toast cut from the photos, cans and mug, music from Epidemic Sound.
- `worker/index.js` — `/api/scores`, `/api/score`, `/api/wishes`, `/api/wish`, `/api/health`; D1 `hpb-nazar`, tables created on first request; 5 writes per IP per 10 min.
- Worker `hpb-nazar` on hpb-nazar.bonaidea.pro, deployed by Workers Builds (watch path `apps/hpb-nazar/*`).
