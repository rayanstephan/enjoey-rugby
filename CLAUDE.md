# EnJoey Rugby: notes for the next chat

Read this first, then `SPEC.md` (the full build contract: pitch, rules, match state, events, data format). Update the "Now" and "To do" sections whenever something changes.

## What it is
A 3D rugby league browser game for Joey and his friends, converted from the owner's soccer game ComPete (`rayanstephan/compete`). Plain JavaScript modules, no build step, three.js only.

- **Play link (what people use):** https://claude.ai/artifact/AD8z1czKvi4gCKxUrThxZH (Claude artifact "EnJoey Rugby")
- **Code:** this private repository, `main` branch.
- **Pushing here does NOT change the play link.** After a change, also update the artifact with the changed files (`publish_files`, same paths as here; leave out dev/, tests/, tools/ and the .md files).

## Owner's decisions
- Name EnJoey Rugby. Logo: "EnJoy", then the "e" pushes in to make "EnJoey".
- Joey is the star with his real photo face (`img/joey-face.png`). He asked for the repository to be private and the game playable by anyone with the link.
- Arcade and Full rules; 7, 9 and 13 a side. A penalty in kicking range is always a shot at goal.
- NRL clubs, nations (Lebanon included) and Origin sides, 2026 squads.
- Build agents: use the cheapest model and step in where needed.
- He wants more realistic graphics, compared blind against a real game.

## Now (30 December 2026)
- Base game and all ten extra features are in: two players, competitions, replays and celebrations, experience and badges, the Bunker, spoken commentary, drills, set plays, challenges.
- New: ComPete's grass, stands, crowd and television picture; `logos/` and `photos/` folders for logos and players pictures (names in `IMAGES.md`).
- New Joey on the front page and My player (30 December 2026), in `src/star/`: ComPete's close-up body, skin, hair and recorded human movement, a head fitted to his photo (`look.js`, made by `tools/face_fit.py`) with his face as `img/joey-close.png`. `skills.js` is his 21-second routine (tosses, run, sidesteps, fend, dummies, high ball, kick, catch): recordings drive the body and legs, and the arms are solved onto the ball. `src/render/showroom.js` runs it; if it cannot load, the match body stands in. Test page: `dev/star.html`. `src/star/logos.js` is empty on purpose: no club logos.
- Matches use the realistic bodies too (30 December 2026). `src/star/players.js` makes them; `rugby.js` mixes recorded movement (standing, running, kicking) with the hand-made rugby actions of `src/render/anim.js`, then solves the hands on to the ball (`arms.js`, shared with the front page). `App.real` in `main.js` holds them: undefined while loading (Play waits and says so), null if they failed or the device is too slow (then `src/render/body.js` is used; remembered as `enjoey.simple` in the browser's storage). About 11% more triangles than before, about 1 ms of script a frame for 26 players on a computer.
- Fixed: leaving a match, or starting a second one, used to throw an error in `stadium.js` dispose.
- Drawn by code, so `logos/` and `photos/` stay empty: an original badge for each of the 60 teams (`src/ui/emblems.js`, `badge.js`; not the real logos) and a card for each of the 1,406 players (`src/ui/playercard.js`; Line-up, then Cards). The card figure is the same faceless one for everybody. A picture in `logos/` or `photos/` replaces the drawing; Joey's card takes `photos/joey.png`. On the play link too since 30 December 2026.
- The play link is still private to the owner: nobody else can open it until he shares it from the page's share menu.
- On phones the "low" quality setting is used: new grass and stands, but no television effect.

## To do
- Try the realistic players on a real phone (speed with 26 of them has only been measured on a computer).
- Tackles, falls, scrums and passes are still made by hand, joint by joint, on the new bodies; recordings of real tackles would be the next step.
- Blind test with fresh reviewers: unlabelled screenshots against a real game; fix what gives it away.
- Never played through by hand in testing: goal-kick difficulty, Easy balance, Bunker, replay skip, set-play buttons, away-side matches, frame rate on a real phone (the new front-page Joey too).
- Referee and touch judges are not drawn.

## Working on it
- Rule tests: `node tests/rulings.test.js` (43 pass). Soak: `node tests/soak.test.js 2` (0 failures).
- Team data check: `node tools/check-data.mjs data/leagues/nrl.json`.
- Screenshots: `node tools/shot.mjs . out.png --wait 4000` (needs `npm i puppeteer-core` and Chrome). Options are at the top of the file. The app object in the page is `enjoey`.
- Paths in `SPEC.md` that start with `/home/claude` are from the first build; use this folder instead.
- Test pages: `dev/render.html` and `dev/star.html`.
