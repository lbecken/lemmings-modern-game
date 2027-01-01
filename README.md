# Wickfolk (working title)

A crowd-guiding puzzle game. Small moths, each with a lantern for a heart, walk forwards and never stop to think. You hand out jobs (dig here, build there, stand still and shine) until enough of them reach home.

It belongs to the genre that *Lemmings* started in 1991, but it is its own game: its own characters, art, levels, music and rules. The name is a placeholder and lives in one file, `src/config.ts`.

![Fernhollow](docs/images/fernhollow.jpg)

| Kiln Canyon | Glimmerdeep |
|---|---|
| ![](docs/images/kiln-canyon.jpg) | ![](docs/images/glimmerdeep.jpg) |

| Yesterlight: a beacon opens the dark | Yesterlight: turning back time |
|---|---|
| ![](docs/images/yesterlight.jpg) | ![](docs/images/turning-back.jpg) |
| **Yesterlight: a row of lamps, lit one by one** | **Yesterlight: down into the dark** |
| ![](docs/images/lamplighters.jpg) | ![](docs/images/stairwell.jpg) |

## Play it

```bash
npm install
npm run dev
```

`npm run build` makes one self-contained file, `dist/index.html`, that runs from any web host or straight from disk.

| Key | Does |
|---|---|
| 1 to 9 | Pick a job |
| Click or tap | Give the job to a lantern, or call back a beacon or bouncer |
| Space | Pause. You can give orders while paused |
| Z (hold) | Rewind: an undo, in every level |
| T | Turn back: a move, in the levels that have it |
| , and . | One step back or forward |
| F, R | Speed, start again |
| Drag, wheel, arrows | Look around, zoom |

## What is here

- 24 levels in four worlds, plus a toy box with every job and no limits
- 9 jobs, 4 medals per level, one of them for winning without rewinding
- Puzzles with time (turn back, and your last run plays beside you as an echo) and with darkness (light your way with beacons, echoes and lamps)
- Rewind, a time bar, previews of what an order will do, orders in mid-air, watch your run
- Everything drawn and played by code: no image or sound files
- Mouse, touch and keyboard

## Where to read more

- [Game design](docs/GAME_DESIGN.md): the research, the ideas, the rules, the look and sound, variations
- [Architecture](docs/ARCHITECTURE.md): how the engine is put together, and how to add a job or a level
- [Roadmap](docs/ROADMAP.md): what comes next, in order

## Checks

```bash
npm test          # rules, rewind, and every level's solution
npm run levels    # play all solutions, print a table, write pictures to shots/
npm run luck      # play every level hundreds of times at random: how often does luck win?
npm run slack     # how exact does the timing of each order have to be?
```

With `npm run dev -- --port 5199` running and Playwright installed, `node tools/play.mjs` plays the game through its real interface, `node tools/shot.mjs out fern-3@330` takes pictures, and `node tools/audio.mjs out` measures the sound.
