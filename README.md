# bonaidea.pro

Site of **Bonaidea** — motion design for SaaS, built in code.

Stack: Astro · GSAP (ScrollTrigger) · Lenis · Astro View Transitions. Brand tokens from the Bonaidea brand book (Studio Dark).

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # → dist/
```

## Deploy (Cloudflare)
- Hosting: Cloudflare Workers static assets (`wrangler.jsonc`), custom domains www.bonaidea.pro + bonaidea.pro (301 → www via redirect rule).
- Deploy: `npm run deploy` (needs CLOUDFLARE_API_TOKEN). Analytics: Cloudflare Web Analytics (cookieless).

## Content
- Cases: `src/data/works.ts`; videos to `public/media/` (H.264 MP4, ≤10 MB each, plus poster).
- Pages: `src/pages/` (home, work, services, contact, 404).
- Motion: `src/scripts/motion.ts` (respects `prefers-reduced-motion`).

## Projects registry
Every project is a separate Cloudflare Worker on its own subdomain, with its own database and secrets. A crash or bad deploy in one does not affect the others.

| Project | Folder | Cloudflare Worker | Domain | Data | Secrets |
|---|---|---|---|---|---|
| Main site | `/` (src, public, worker) | `bonaidea-site` | bonaidea.pro, www.bonaidea.pro | KV `BRIEFS` | — |
| Maister z nulia | `apps/maister/` | `bonaidea-pro` (Workers Builds project name; config says `maister`) | maister.bonaidea.pro | D1 `maister` | `BOT_TOKEN` |
| Pytomi Slova | `apps/pytomi/` | `pytomi-slova` | slova.bonaidea.pro | D1 `pytomi-slova` | `BOT_TOKEN` |
| Stats (private) | `apps/stats/` | `bona-stats` | stats.bonaidea.pro (Cloudflare Access only) | Analytics SQL: `bona_events` + Web Analytics | `ACCESS_TEAM`, `ACCESS_AUD` vars |
| Arena Rumble | `apps/fight/` | `bona-fight` | fight.bonaidea.pro | Durable Objects `RoomDO` (rooms, in memory) | `BOT_TOKEN` (@mkfight_bot) |
| LEVEL 26 (birthday game) | `apps/hpb-nazar/` | `hpb-nazar` | hpb-nazar.bonaidea.pro | D1 `hpb-nazar` (scores, wishes) | — |
| Gyro Games | other repo | `gyro-games` | gyro.bonaidea.pro | KV `GYRO_KV` | — |

**Do not delete the `bonaidea-pro` worker** — it serves Maister.

Rules for a new project:
1. Own folder `apps/<name>/` with its own `wrangler.jsonc` (`.jsonc`, so wrangler never picks up the site config from the repo root).
2. Own subdomain `<name>.bonaidea.pro`, own D1/KV, secrets only in the Cloudflare dashboard.
3. Workers Builds: root directory = the app folder; build watch paths = `apps/<name>/*` only.
   Configured now: site builds on everything except `apps/*` (build cache on); maister → `apps/maister/*`; pytomi-slova → `apps/pytomi/*`; bona-fight → `apps/fight/*`; hpb-nazar → `apps/hpb-nazar/*`. Gyro is deployed outside this repo.
4. Add a card to `src/data/lab.ts` → it appears on bonaidea.pro/lab.

## Mini-games
- `apps/maister/` — «Майстер з нуля — Електрика» (Telegram Mini App, bot, stats). Separate Cloudflare Worker on `maister.bonaidea.pro`, deployed by Cloudflare Workers Builds (root `apps/maister/worker`); the main site worker is not touched. See `apps/maister/README.md`.
