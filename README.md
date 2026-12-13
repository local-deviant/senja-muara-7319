# senja-muara-7319

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/local-deviant/senja-muara-7319/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/local-deviant/senja-muara-7319/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Senja di Muara Kaca** ("Dusk on the Glass Estuary") — one full day of fishing on a
tide-washed estuary whose water is clear as glass. Read the shadows cruising their
depth bands, pick one of five baits, cast against the wind, strike inside the ring,
then fight a tension–stamina duel against fish that run, leap, and dive for the dock
pilings. Land them in the net, sell or release them, fill the three market contracts
posted at dawn, upgrade your gear at the dock shop, and complete the 12-species
journal before night — when fog, high tide, and a glow jig might draw out the Glass
Eel, the legend of the muara.

- 12 species with depth bands, active hours, bait preferences, and fight patterns
- 5 baits (bread, worm, live shrimp, copper spoon, glow jig) that change who visits
- Weather (clear / overcast / drizzle / fog), tide, wind, and a dawn-to-night day clock
- Cast meter with a wild red zone, jigging that spooks shy fish, half-second strike window
- Tension duel: green tires the fish, red snaps the line, slack shakes the hook free
- 3 market contracts a day, dock shop with 3 tiers of rod / reel / line / net, species journal
- Procedural canvas art and WebAudio sound; no assets, no network, deterministic seeded sim
- Keyboard + mouse, fully: hold click/Space to cast and reel, 1–5 bait, T shop, J journal,
  C contracts, H help, P pause, M mute

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# hand-in check (writes out/game, out/screenshots, out/dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# headless logic tests:
node tests/logic.test.mjs
```

The game is the static site under `game/`; `main.ts` (Node 22) hands it in with the
kit's `vendor/makefun-game.ts`. Screenshots are deterministic renders from the game's
own `?shot=` scenes (`shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
