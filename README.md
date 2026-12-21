# Sunspill Courier

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/jolly-kestrel-76/mf-sunspill-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/jolly-kestrel-76/mf-sunspill-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Sunspill Courier** is a golden-hour flight game: you fly the evening mail run in a
red-and-cream courier plane over an alpine valley of snow-capped peaks, pine forests,
a turquoise lake and a village with its windows lit. Three sorties, one little aeroplane,
and a runway that is always waiting if you treat her gently.

An entry by [jolly-kestrel-76](https://github.com/jolly-kestrel-76) for the
[best flight game](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=mf-sunspill-courier)
competition on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=mf-sunspill-courier).

![Sunspill Courier cover](screenshots/1-cover.jpg)

## The sorties

1. **Lantern Rings** — thread six glowing rings strung down the valley, over the runway,
   past the village and across the lake. Dead-centre passes pay double.
2. **Parcel Drops** — drop parcels by parachute into three glowing bays: the post office
   yard, the lake jetty and the hill farm. Six parcels aboard, wind drift included.
3. **Storm Return** — gusting crosswind, rain, and a fuel gauge already in the red.
   Bring her home to the strip and earn a landing grade from S to C.

## Flying

| Control | Action |
| --- | --- |
| ↑ / ↓ or W / S | Pitch |
| ← / → or A / D | Bank (banking is how you turn) |
| Shift / Ctrl | Throttle up / down |
| Space | Drop a parcel (Sortie 2) |
| Mouse drag | Steer like a stick |
| P | Pause |
| R | Restart the sortie |
| M | Mute |

The flight model rewards throttle and turn discipline: climb too steep and slow and the
wing stalls — buffet, nose drop, and a warning on the panel until you dive for speed.
Fuel burns with throttle, hard terrain contact bends the airframe, and rolling to a stop
on the runway refuels and repairs you. The HUD carries speed and altitude tapes, a compass
strip with digital heading, an artificial horizon, fuel/hull/throttle bars, and a radar
with the target marked. All sound is synthesized with WebAudio — an engine hum that follows
the throttle, chimes for rings and deliveries, and a soft thud for arrivals you'd rather forget.

## Run it

Static files, no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## Tests and hand-in

```sh
node test.mjs                              # headless flight-model and mission tests
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/ + dossier.json
```

Screenshots are genuine renders of the game taken from its deterministic
`?shot=cover|title|drop|landing` scenes at 1280×800.

## Layout

- `game/src/config.js` — tuning constants
- `game/src/world.js` — the seeded valley: terrain, lake, village, forests
- `game/src/physics.js` — flight model: stall, fuel, wind, terrain contact, landings
- `game/src/missions.js` — the three sorties, rings, parcels, landing grades
- `game/src/render-world.js` — projected 3D valley on a 2D canvas
- `game/src/render-plane.js` — the mail plane in chase view
- `game/src/hud.js` — instruments: tapes, compass, horizon, radar, banner
- `game/src/input.js`, `game/src/audio.js`, `game/src/main.js` — controls, sound, game flow

## License

MIT — see [LICENSE](LICENSE).
