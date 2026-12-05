# Custom sprites & sounds

The game is fully playable with procedural fighters and synthesized audio. You can replace them with your **own** art (or assets you have a licence for) without code changes.

## Fighter sprite atlas
1. Draw frames facing **right**, feet at the bottom centre of each frame. Name every frame `<anim>_<NN>` (two-digit, from 01):

| anim | used for | loop |
|---|---|---|
| `idle`, `walk`, `walk_back`, `crouch`, `jump`, `block`, `block_low` | movement / guard | yes |
| `lp`, `hp`, `lk`, `hk`, `uppercut`, `sweep`, `jumpkick`, `throw`, `special1`, `special2` | attacks (timing comes from frame data) | no |
| `hit`, `knockdown`, `wakeup`, `ko` | getting hit | no |
| `dizzy`, `victory`, `finisher` | match end | yes / no |

2. Pack them with Free Texture Packer or TexturePacker → **JSON Hash** format → `atlas.png` + `atlas.json`.
3. Put the files in `packages/client/public/assets/fighters/<id>/` (`<id>` = `pyro` or `frost`).
4. Register them in `packages/client/public/assets/fighters/manifest.json`:
```json
{ "fighters": { "pyro": { "scale": 1, "originY": 1, "anims": { "idle": { "frames": 6, "fps": 10 }, "lp": { "frames": 4, "fps": 20, "loop": false } } } } }
```
Missing animations fall back to `idle`. Fighters without an atlas stay procedural. Hitboxes come from `fighters.config.ts`, not from the art — keep the drawn body ~180 px tall at scale 1.

## Sounds
Put `.mp3`/`.ogg` files in `packages/client/public/assets/audio/` and list them:
```json
{ "sounds": { "hit": "hit.ogg", "heavy": "heavy.ogg", "block": "block.ogg", "ko": "ko.ogg", "roundStart": "round.mp3", "fight": "fight.mp3" } }
```
Keys: hit, heavy, block, whiff, jump, fire, ice, clash, throw, ko, roundStart, fight, finish, finisher, win, select. Unlisted ones stay synthesized.

Then run `./release.sh` and push.
