# Architecture

TypeScript, Vite, WebGL2 and Web Audio. No runtime libraries and no asset files. The build is one HTML file.

## The one rule

**The simulation knows nothing about the outside, and nothing outside changes the simulation except by a command.**

```
 input ──▶ game ──commands──▶ sim (World, Timeline)
            │                   │
            │◀──── events ──────┤
            ▼                   ▼
          audio              render (reads the world)
            ▲
            ui (HUD, menus)
```

The same level and the same commands always give the same result, on any machine. Rewind, replays, previews, the title demo, share codes and level tests all follow from that.

## Modules

| Folder | Job | May import |
|---|---|---|
| `src/sim` | Rules, terrain, time. No browser, no clock, no randomness | nothing |
| `src/levels` | Level data and one solution for each | `sim` types |
| `src/render` | WebGL2 drawing, artwork, particles, effects | `sim` (read only) |
| `src/audio` | Synthesised effects and music | `sim` types |
| `src/game` | One running level: loop, camera, speed, picking, saving | all of the above |
| `src/input` | Mouse, touch, keyboard to game calls | `game` |
| `src/ui` | HTML and CSS interface | `game` |
| `tools` | Level report, browser playthrough, pictures, sound measurements | anything |

## Simulation

**`World`** (`sim/world.ts`) holds the terrain, the lanterns, the job counts and the rules. `step()` moves it one tick, 30 a second. Every number that shapes movement is in `sim/constants.ts`.

**`Terrain`** (`sim/terrain.ts`) is a grid of materials split into 32 by 32 chunks. Copies share chunks until one of them writes. This makes snapshots and forks almost free. Each write also gives its chunk a new revision number, so the renderer uploads only the chunks that changed, even after a rewind.

**`Timeline`** (`sim/timeline.ts`) wraps a world with its list of commands and a snapshot every 45 ticks. Seeking restores the nearest snapshot and replays from there. After a rewind the old commands play again until you give a new one, which drops the rest.

**Turning back** is an ordinary command (`turnback`), so it can be rewound, replayed and tested like the others. The tick keeps counting; `epoch` marks where the current run began. In levels that allow it, the world records where everyone is on every tick. The finished recording becomes an echo: it is only played back, never simulated, so it can't drift from what happened. Copies share the recording until one of them adds to it.

**`preview`** (`sim/preview.ts`) forks the world, applies one order and runs it 240 ticks ahead with the real rules. It took about 0.2 ms on the development machine, so it can run while you hover.

**Events** are how the simulation reports what happened (`plank`, `launch`, `home`...). Sound and effects listen. Nothing reads them back.

## Drawing

One frame, in order:

1. **Light.** Soft discs for each lantern, added up at a quarter of the resolution.
2. **Backdrop.** Three paper sheets with parallax. Each casts a soft shadow on the one behind.
3. **Hatch and home**, then rising air.
4. **Ground.** The terrain grid is a texture. A blurred copy of it tells the shader how deep each pixel is, and that depth is cut into stacked sheets. Digging changes the grid, so the sheets are recut without extra work.
5. **Plants, echoes, lanterns, water.**
6. **Darkness.** A curtain over everything, opened by the light buffer and by the same circles that the rules use. Then aim, preview and sparks.
7. **Bloom and grading** to the screen.

Artwork is drawn in code to two sheets at start-up (`wickArt.ts`, `propArt.ts`). Each picture has a *glass* layer that is tinted and glows, and an *ink* layer that keeps its colours. To use hand-drawn art instead, fill an `Atlas` from images. Nothing else changes.

`Stage` (`render/stage.ts`) sits between the world and the renderer. It picks poses, places lights, bends plants and turns events into particles. If frames are slow the game lowers the drawing resolution by itself.

## Sound

`audio/audio.ts` builds each effect from oscillators and filtered noise, through one reverb and a limiter. `audio/music.ts` plays scores written as arrays of scale steps, a third of a second ahead. `setIntensity(0..1)` fades parts in and out.

## Add a level

1. Add an entry to `src/levels/index.ts`. Shapes are stamped in order: `rect`, `ellipse`, `poly`, `ground`, each with a material, or `cut: true` to remove.
2. Add its solution to `src/levels/solutions.ts` as cues, such as `{ id: 0, job: 'delver', x: 220, dir: 1 }`: when lantern 0 walks right past x = 220, make it a delver.
3. Run `npm run levels fern-1` for a log and a picture of every path in `shots/`.
4. Set `best` and `par` to what the solution achieves. `npm test` checks them.
5. Run `npm run luck -- 1000 fern-1`. If random orders often win, the level has a leak.
6. Run `npm run slack -- fern-1`. It gives each order at other moments and to other lanterns. `TIGHT` means the best chance is under a quarter of a second.

`turns` allows turning back, and `dark` lists dark areas. A lamp with `cold: true` starts unlit.

The play area is about 240 rows high. Keep the ground above row 215 so that the controls don't cover it.

## Add a job

1. `sim/types.ts`: add it to `JOBS`, and a `State` if it has one.
2. `sim/world.ts`: map the job to its state, then write what one tick of it does.
3. `render/wickArt.ts` for the pose (`render/wickRig.ts` draws the figure from it), `render/palette.ts` for the colour, `ui/icons.ts` for icon and text.
4. `tests/sim.test.ts`: one test for what it promises.

TypeScript points out every table you have not filled in yet.

## Tests

- `tests/sim.test.ts`: movement, jobs, light, dark, rewind, turning back, previews.
- `tests/levels.test.ts`: every level reaches its medals, can't be won by waiting, needs its turn back if it has one, and replays from its commands alone.
- `tools/play.mjs`: a browser plays through the real interface with mouse, keyboard and touch.
