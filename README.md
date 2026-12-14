# Tidechart Tactics — turn-based tactics of the rising tide

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bidonyou/tidechart-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bidonyou/tidechart-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Chart the reef. Ride the tide. Sink the ink fleet. A complete, original
turn-based tactics game for the [make.fun "Make the best turn-based tactics
game" bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600):
three missions on a parchment sea-chart where **the tide itself is a weapon** —
shallows are walkable at low tide and flood at high tide, and the best play is
often shoving a corsair into the returning sea.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). Keyboard and mouse, no network, no libraries — one canvas, plain ES
modules, synthesized WebAudio sounds.

- **Turn order:** every unit acts once per round, fastest first. The queue,
  HP and status of all 10–12 units are always on screen.
- **Move, then act:** click a blue tile to move (white dots preview the path),
  then Attack, use an Ability, or Wait. Undo a move before acting.
- **Forecast first:** hovering an enemy in the red range ring shows hit %,
  damage, crit, cover/height effects and the counterattack — before you commit.
- **The tide:** low → mid → **HIGH** → mid. Shallows flood at high tide
  (3 damage, impassable), warned one round ahead with ▲. Palm groves give
  cover, hills give height, chart tables give +2 DEF.
- **Abilities combine:** Surveyor **Marks** (+15% hit, −2 DEF) → Captain
  **Rallies** (+2 ATK) → Harpooner **hauls** prey into range → Tidecaller
  **surges** them into reef and flood → Cannoneer **mortars** the cluster.
  Beware the Powder Imp: it explodes when killed.
- **Three missions, rising difficulty:** The Drowned Chart, Reef of Bells
  (a Reef Brute on the causeway), and The Ink Admiral (boss who rallies his
  crew). Score for kills, speed vs par, and crew health. An auto-play demo
  button lets the crew sail itself.

## Files

- `main.ts` — entrypoint: copies `game/` and `screenshots/` to `/output` and
  writes `dossier.json` with the vendored make.fun library.
- `game/index.html`, `game/style.css` — page, HUD panels, forecast, help.
- `game/src/config.js` — classes, abilities, terrain, the three mission maps.
- `game/src/board.js` — terrain queries, Dijkstra movement, paths, shove/haul.
- `game/src/combat.js` — forecasts (preview == reality), strikes, abilities.
- `game/src/ai.js` — one scoring brain for corsairs and the auto-play demo.
- `game/src/render.js` — canvas sea-chart, unit silhouettes, overlays.
- `game/src/main.js` — initiative queue, tide cycle, input, demo, screenshots.
- `game/src/audio.js` — synthesized sound effects (WebAudio, no files).
- `screenshots/` — four real renders of the game's own code.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see `LICENSE`.
