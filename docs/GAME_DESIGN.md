# Game design

## 1. The idea in one minute

A paper theatre, lit from behind. Small lanterns drop from a hatch and walk. They turn at walls, fall off edges and never stop. You can't steer them. You can only give one of them a job.

Each lantern that gets home turns the backlight up. A level starts at dusk and, if you do well, ends in full daylight. The goal, the score and the mood are the same thing.

## 2. What the research says

The original game is worth studying closely because its idea was right and its problems are well known.

**What made it work**

- **You influence, you don't control.** The crowd moves whether you act or not. That makes a small rule set tense and funny. ([essay](https://www.bosnan.net/essays/lemmings-design))
- **Few tools, many uses.** The team imagined about twenty skills and shipped eight. Each has one clear physical effect, and the puzzles come from combining them. ([Digital Antiquarian](https://www.filfre.net/2017/10/games-on-the-mersey-part-5-the-lemmings-effect/))
- **Helpless little people.** They have no names or words, and you still feel responsible for them. Losing one is a joke and a small sting at once.
- **Good levels through play.** The level editor existed before the game was finished. Staff made levels, voted on them, and testers faxed back notes.

**Where it frustrated people**

- **"Fake difficulty."** You know the solution, but you can't click the right one in a crowd, or you are a moment late, and you start over. The Digital Antiquarian names this as the main flaw of the last levels.
- **Rules you can't see.** The hardest levels rely on quirks of the engine that nobody tells you about.
- **Too much, too soon.** The 1993 sequel had 52 skills and carried survivors from level to level. Critics found it clever and hard to get into. ([Digital Antiquarian](https://www.filfre.net/2020/03/lemmings-2-the-tribes/))
- **Paying to play.** The 2018 mobile version charged energy for nearly every action, and reviewers criticised it for that. ([Engadget](https://www.engadget.com/2018/12/27/lemmings-mobile-game/), [Android Authority](https://androidauthority.com/lemmings-android-936634))

**What fans built to fix it**

Fan-made engines added rewind, single steps, replays, and overlays that show what a skill will do. One of them states the rule plainly: difficulty should come from the puzzle, not from carrying it out. ([forum thread](https://www.lemmingsforums.net/index.php?msg=81019), [SuperLemmix notes](https://www.lemmingsforums.net/index.php?msg=98709))

## 3. Our rules for ourselves

1. **Thinking is the hard part, never clicking.** You can pause, rewind, preview, and give orders in mid-air.
2. **What you see is the rule.** The preview runs the real simulation ahead, so it is never wrong about the lantern you point at. It leaves out other lanterns, except beacons and bouncers.
3. **Nine jobs, and we stop there for a while.** New worlds bring new *places*, not more buttons.
4. **No clock.** Time pressure comes from the crowd.
5. **Failing is cheap.** A lost run offers "rewind and fix it", not only "try again".
6. **Every level is proven.** Each has a scripted solution that the tests replay. Doing nothing must never win.

## 4. Jobs

| Job | What it does | Good to know |
|---|---|---|
| Climber | Scales walls, for good | An overhang knocks it off and turns it round |
| Drifter | Floats down from any height, for good | Rising air lifts it |
| Beacon | Stands, turns others round, gives light | Can be called back. Its light makes glimmerstone solid |
| Bridger | Lays 12 planks, up and forwards | The last three ring as a warning |
| Tunneler | Digs straight ahead | Stops at dark rock and turns |
| Carver | Cuts a ramp downwards | The ramp can be walked both ways |
| Delver | Digs straight down | |
| Bouncer | Folds flat and throws whoever steps or falls on it | Also a safety net under a long drop |
| Popper | Goes off and takes a round bite out of the ground | It is lost |

The bouncer and the beacon's light are the two ideas that make this its own game. Both affect the whole crowd, both can be undone, and both combine with everything else.

Details that matter:

- An order given in mid-air starts on landing. Two levels are built on this.
- When only beacons and bouncers are left, they get up and go home by themselves.
- A fall of up to 72 cells (six body heights) is safe.

## 5. Worlds

Each world adds one rule about the *place*.

| World | Rule | Status |
|---|---|---|
| Fernhollow | The basics: digging, bridging, holding the crowd | 5 levels |
| Kiln Canyon | Leaving the ground: bouncers, rising air, long drops | 4 levels |
| Glimmerdeep | Ground that exists only in the light | 3 levels |
| Tidemill | Water that rises and falls on a rhythm you can read | Idea |
| Windworks | Fans that push anyone in the air, sideways too | Idea |
| Clockhouse | Doors that open while enough lanterns stand on a plate | Idea |

Aim for ten levels in each: three that teach, four that combine, two that are hard, and one that surprises.

**Medals.** Three per level, earned together or on separate runs: get enough home, get everyone home who can be saved, win with the fewest orders we know of.

## 6. Look

**Would modern 2D characters work?** Yes, and better than the alternatives.

| Option | Verdict |
|---|---|
| Classic pixel art | Charming, but it says "remake" and many games do it |
| Smooth cartoon sprites on flat ground | Clean, but looks like a mobile game from any year |
| Full 3D | Placing a job exactly gets harder, and the camera gets in the way |
| **Paper-cut shadow box, 2D characters** | **Chosen.** Flat and readable, with real depth, light and texture |

Why it fits:

- **Digging looks right.** The ground is a stack of paper sheets. When someone tunnels, all the inner edges are cut again around the hole.
- **Lanterns are easy to read.** They glow, so they stand out from the ground. Their colour tells you their job, and icons say the same for anyone who can't rely on colour.
- **Light can be a rule.** Glimmerstone would feel random in another style. Here it is obvious.

Characters are drawn as posed figures, 18 animations in all. They squash on landing, look where they are going, blink, fold flat as an accordion when they are bouncers, and inflate into sky lanterns when they drift. When one is lost the paper crumples, but its small light floats away.

## 7. Sound

- **Music that follows play.** Three original pieces, one for each world. Parts come in as the level fills up: pads and plucks first, then tune, bass, drums and a second voice. Pausing muffles the band.
- **Effects in key.** Every effect takes its notes from the scale of the music. Each plank is one step up the scale. Each lantern home is one step higher than the last.
- **Small voices.** They chirp when you give them a job, and sigh when it goes wrong.

## 8. Variations to try

Ordered by how much fun they promise for the work they need.

1. **Toy box** (built). Every job, no limits.
2. **Level editor and share codes.** Levels are already plain data and runs are already short lists of orders, so both fit in a line of text.
3. **Ghost race.** Play against your best run, or a friend's, shown as faint lanterns.
4. **Night shift.** Any level in the dark. You see only what lanterns light.
5. **Festival.** A hundred lanterns and wide levels. The aim is a beautiful, unbroken stream.
6. **Two crowds.** Two colours, two homes, one landscape. Works for one player, or two on one screen, helping or competing.
7. **Daily level.** Built from tested pieces and checked by a solver, the same for everybody that day.
8. **Mirror.** Any level flipped, where habits from the first time mislead you.

## 9. Questions for playtesting

- Is the crowd big enough? Levels have 10 to 14 lanterns. More is livelier, fewer is clearer.
- Does the preview take away too much? It can be switched off in the settings.
- Is "The far side" too hard for the fifth level?
- Do the bouncer and the beacon feel as good as they look?
