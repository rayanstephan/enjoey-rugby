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
- New: ComPete's grass, stands, crowd and television picture; Joey does seven ball tricks on the home screen; `logos/` and `photos/` folders for logos and players pictures (names in `IMAGES.md`).
- Drawn by code, so `logos/` and `photos/` stay empty: an original badge for each of the 60 teams (`src/ui/emblems.js`, `badge.js`; not the real logos) and a card for each of the 1,406 players (`src/ui/playercard.js`; Line-up, then Cards). The card figure is the same faceless one for everybody. A picture in `logos/` or `photos/` replaces the drawing; Joey's card takes `photos/joey.png`.
- On phones the "low" quality setting is used: new grass and stands, but no television effect.

## To do
- More realistic players: skin, hair, faces and movement (ComPete has `skin.js`, `hair.js`, `motion.js`, `moods.js`).
- Blind test with fresh reviewers: unlabelled screenshots against a real game; fix what gives it away.
- Put the new badges and player cards on the play link (they are only in this repository so far): `css/style.css`, `src/ui/badge.js`, `emblems.js`, `images.js`, `menus.js`, `playercard.js`.
- Never played through by hand in testing: goal-kick difficulty, Easy balance, Bunker, replay skip, set-play buttons, away-side matches, frame rate on a real phone.
- Referee and touch judges are not drawn.

## Working on it
- Rule tests: `node tests/rulings.test.js` (43 pass). Soak: `node tests/soak.test.js 2` (0 failures).
- Team data check: `node tools/check-data.mjs data/leagues/nrl.json`.
- Screenshots: `node tools/shot.mjs . out.png --wait 4000` (needs `npm i puppeteer-core` and Chrome). Options are at the top of the file. The app object in the page is `enjoey`.
- Paths in `SPEC.md` that start with `/home/claude` are from the first build; use this folder instead.
- Test pages: `dev/render.html` and `dev/tricks.html`.
