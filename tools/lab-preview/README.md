# Lab preview loops

Hover videos for bonaidea.pro/lab (1280×800, 5–7 s seamless loop, H.264, ~0.4 MB).

1. Serve the app locally (`python3 -m http.server 8101` in `apps/pytomi/public`, 8102 for maister) — no prod analytics touched.
2. `python3 record.py <name>` — scripted taps/drags in a 390×760 phone viewport, CDP screencast at 2×, tap ripples injected.
3. `python3 bg2.py` — backgrounds in the app's style, rounded screen mask, shadow.
4. `python3 edit2.py <name>` — speed ramps per segment, camera keyframes (follows the action), crossfade loop, mp4 + webp poster.
5. Copy `<name>.mp4` and `<name>.webp` to `public/media/lab/`, set `preview: '/media/lab/<name>'` in `src/data/lab.ts`.

Scripts use `/tmp/rec` as the working folder. A new app needs a scenario function in `record.py` and segment/keyframe timings in `edit2.py`.
