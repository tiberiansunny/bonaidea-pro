# Arena Rumble — architecture notes

Mobile-first 1v1 web fighter (16-bit arcade feel). Live: https://fight.bonaidea.pro · Telegram: @mkfight_bot.
Fighters, names, moves and art are original. Do not add third-party copyrighted sprites, sounds or names to the repo.

## Layout
```
packages/
  shared/   deterministic 60 Hz engine — no DOM / Phaser / Node imports
    src/constants.ts        all tunables (fixed-point FP = 100 units per px)
    src/input.ts            uint16 input bitmask, numpad dirs, motion matcher, 6-byte packet
    src/types.ts            state / config / event types (state is pure JSON)
    src/fighters.config.ts  frame data: Pyro, Frost, Granny + 12 blue-collar fighters built from archetypes (zoner/rush/grappler/tricky)
    src/sim.ts              createMatch / step / cloneState / hashState / rematch
    tests/                  Vitest: determinism, combat, specials, match flow
  client/   Vite + Phaser 3: procedural fighters (pose.ts + fighterView.ts), DOM HUD/menus, touch pad, AI, Web Audio, net.ts
  server/   room.ts (lobby ≤8, tournament / king-of-the-hill, input relay, reconnect) + node.ts (local dev) + worker.ts (Cloudflare DO, bot, analytics)
release.sh  tests → builds client + bundles worker into ../public and ../worker (Workers Builds deploys apps/fight)
```

## Engine contract
- `step(state, [p1Bits, p2Bits])` advances one frame and mutates the state. Same inputs give the same `hashState` on every device.
- Integers only (positions in FP units, all timers in frames). No `Math.random`; use `nextRandom(state)`.
- `state.events` holds what happened this tick (hit, block, ko, finishHim, fatality …). The client uses them for SFX/VFX. They are excluded from the hash.
- `cloneState` + replay = rollback-ready.
- Renderer reads `fighter.state`, `stateFrame`, `moveId`, `frozen` to pick animation frames.

## Input
Bits: UP DOWN LEFT RIGHT HP LP HK LK BLK SP (10 bits → uint16). The spec said 1 byte, but 10 buttons don't fit, so a packet is 6 bytes (u32 frame + u16 bits).
Directions are absolute; the engine converts them to forward/back by facing.
Motions use a 20-frame history; button presses are buffered 4 frames and don't age during hitstop.
Cooldowns: `FighterState.cd` indexed by `CD_MOVES` (specials 90/120/150 frames, HK/uppercut/sweep 40–60), per-move override `MoveData.cooldown`.
Stages: client-only (`MatchConfig.stage`); local = random per match, online = seed % STAGES.length; rounds keep the stage.
Mobile: `SP` = special1, `SP + forward` = special2.

## Rules implemented (M1)
FSM (17 states), auto-facing, pushbox/hurtbox/hitbox AABBs, HIGH/MID/LOW blocking, chip damage, crouch ducks HIGH,
hit-stop, trades, corner pushback, throw (fwd+LP close, unblockable), jump kick, uppercut/sweep knockdowns,
projectiles (one per fighter, clash), dash specials, freeze stun, cancels on hit/block, best-of-3, 99 s timer,
FINISH window (5 s) with DIZZY loser, fatality motion in range, rematch.

## Commands
`npm install` · `npm test` · `npm run typecheck`

## Netcode
Lockstep with input delay (2–7 frames from RTT, fixed per match). Local input for frame F is sent for F+delay in batches of 2 frames
(binary, 8 + 2·n bytes). Server relays to opponent + spectators and keeps the log; late joiners/reconnects replay it (fast catch-up).
Hash check every 120 frames → `desync` event. Disconnect → 15 s reconnect window → forfeit.

## Poses
Joint angles: 0 = limb pointing down, + = toward facing. `sanitize()` enforces anatomical limits (knees bend back only, elbows forward only).
Floor clamp in fighterView keeps every drawn point above the ground. Check visually after changing poses (qa contact sheet).
Render-only body life: render/idle.ts (idle fidget after 150 idle frames + intro warm-ups, props in idleProps.ts), render/ragdoll.ts (air tumble, floor impact with bounce, crumple, throw carry arc, finisher victim modes via view.extra.mode). Cut-rig shin fraction = ankle position (keep 0.84–0.89 so soles touch the floor). Limb pivots are measured from each part's alpha at load (render/pivots.ts): rotate around the real joint, align the image joint axis with the bone. Arms are anchored at the painted shoulders (`torso.bs/fs`, fractions of the torso frame; `torso.nx` = neck centre).
Specials: render/skills.ts = per-character pose, hand prop and world event (Thor smash, book stack, БРАК stamp …) + comic text. Attract mode: 10 s idle on the main menu → CPU auto-tournament (main.ts startAttract). Char select runs a `Showcase` source (random specials on a dummy).
All portraits face right; the VS screen mirrors the right one.
Rig QA: `qa/diag.py` renders 6 poses + debug overlay + atlas anchors per character; `qa/mirror.py` checks left/right symmetry; `qa/apply_rig.py` patches CUT_RIGS from JSON. Draw order: the near arm (b*, rooted on the big painted shoulder cap at bs) is the rear/guard arm and is drawn OVER the torso; the lead arm (f*, far shoulder fs) is drawn BEHIND the torso and shaded; upper arm over forearm. diag.py serves client/dist: rebuild before it. Floor clamp uses the painted sole under the ankle only (a toe point lifts the body off the floor); torso images are cropped at the floor line (skirts).

## Deploy
`./release.sh` inside apps/fight/game, commit apps/fight, push → Workers Builds (`bona-fight`, root /apps/fight). BOT_TOKEN only in the dashboard.
