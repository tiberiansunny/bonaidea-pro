# Arena Rumble — fight.bonaidea.pro

16-bit arcade fighter for phones. Original characters (Pyro, Frost) drawn procedurally; no third-party assets.

- **Modes:** vs CPU (3 levels), training (dummy modes + hitbox overlay), online rooms ≤8 people: tournament bracket or king-of-the-hill, 1v1 fights, everyone else spectates live.
- **Entry:** site `https://fight.bonaidea.pro/?room=ABCD&ref=ig_post` or Telegram `https://t.me/mkfight_bot?startapp=ABCD` (startapp = room code and/or ref tag, joined with `_`).
- **Stack:** deterministic 60 Hz TypeScript engine shared by client and server · Phaser 3 · Cloudflare Worker + one Durable Object per room (input relay, lockstep with input delay) · Analytics Engine `bona_events` (app `fight`).

## Layout
| Path | What |
|---|---|
| `game/` | source monorepo (shared engine, client, server) — see `game/CLAUDE.md` |
| `public/` | built client (output of `game/release.sh`) |
| `worker/index.js` | bundled worker (output of `game/release.sh`) |
| `wrangler.jsonc` | Workers Builds deploys this folder as `bona-fight` |

## Change & deploy
```bash
cd apps/fight/game && npm install
npm test && (cd packages/server && npx vitest run)
npm run dev -w packages/server        # local: ws + static on :8787 (after client build)
./release.sh                           # tests → ../public + ../worker/index.js
git add apps/fight && git commit && git push   # Workers Builds deploys apps/fight/*
```

## Telegram (@mkfight_bot)
1. Cloudflare → Workers → `bona-fight` → Settings → Variables and Secrets → add Secret `BOT_TOKEN`.
2. Open `https://fight.bonaidea.pro/health` once: webhook, commands, menu button and description configure themselves.
3. BotFather → Bot Settings → Configure Mini App → Main Mini App URL = `https://fight.bonaidea.pro` (needed for `?startapp=`).

Commands: `/start [code]`, `/room` (new room + share link), `/help`.
