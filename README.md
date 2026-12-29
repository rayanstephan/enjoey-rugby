# EnJoey Rugby

A free rugby league game that runs in the browser: nothing to install, no account. Pick an NRL club, a nation or an Origin side, put Joey at five-eighth and play the computer at 7, 9 or 13 a side.

- **Arcade:** turbo, big hits, no penalties. Two tries in a row and you catch fire.
- **Full rules:** knock-ons, forward passes, offside, six again, scrums, sin bin, golden point and the Bunker. A penalty in kicking range is a shot at goal.
- **Also:** Origin series, World Cup and NRL season, skill drills with medals, comeback challenges, two players on one screen, replays, and experience points and badges for Joey.

## Controls

- **Laptop:** arrows or WASD to run, Shift to sprint, J pass (hold for a cut-out), K or Space kick (hold for power), L bomb, I step, F drop goal, 1 to 5 set plays.
- **iPad and phone:** left thumb runs (push further to sprint), buttons on the right.

## Run it

There is no build step. Serve the folder with any web server and open `index.html`. GitHub Pages serves the `main` branch as it is.
Tests: `node tests/rulings.test.js` and `node tests/soak.test.js 2`.

## How it fits together

| Folder | Job |
|---|---|
| `src/sim/` | Rules and computer players. Plain data and functions; runs under node |
| `src/render/` | Field, bodies, animation, camera (three.js) |
| `src/ui/`, `src/input/` | Screens, scoreboard, controls |
| `src/audio/` | Match sounds and commentary |
| `src/data/`, `data/` | Teams, squads, kits, Joey, progress, competitions |

Not connected to the NRL or any club, league, nation or player. Faces and badges are made up and ratings are our own. Squads are the 2026 line-ups as published in public team lists. 3D drawing uses three.js (MIT licence).
