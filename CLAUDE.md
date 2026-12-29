# EnJoey Rugby: notes for the next chat

Read this first, then `SPEC.md` (the full build contract: pitch, rules, match state, events, data format). Update the "Now" and "To do" sections whenever something changes.

## What it is
A 3D rugby league browser game for Joey and his friends, converted from the owner's soccer game ComPete (`rayanstephan/compete`). Plain JavaScript modules, no build step, three.js only.

- **Play link (what people use):** https://claude.ai/artifact/AD8z1czKvi4gCKxUrThxZH (Claude artifact "EnJoey Rugby")
- **Friends link (online play):** https://rayanstephan.github.io/enjoey-rugby/ (public web page, updates by itself on every push)
- **Code:** this repository (public on 30 December 2026), `main` branch.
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
- 30 December 2026, after Rayan played it: Joey's head was redone against the photo (it had been mirrored): own hair as a shape with the photo's hair on it (`tools/hair.py` makes `assets/joey-hair.json` and `img/joey-hair.webp`; loaded by `src/star/mane.js`), fuller cheeks and jaw, relaxed lids, smooth skin. Compare with `dev/star.html?match=1&yaw=0.17&pitch=-0.035` against the levelled photo. Elbows never pass through the chest (`arms.js` elbow()). The front-page routine flows (monotone curves) and has a real pass on the run.
- Goal kicks have two steps: aim until the arrow is green, press Kick, press again with the bar in the green (hold and let go works too). In the green it goes over on easy, nearly always on medium. No automatic kick for 60 s.
- Tackling: a person's tackler runs the cut-off line, reaches further, dives by himself when the runner is just out of reach (`HELP` in constants.js: reach, chase, hunt). Tacklers used to slide up to 6 m; now about 1 m at most.
- Touch has a Sprint button (tap on and off, or hold; the ring is the energy).
- After a try the scorer celebrates alone for about two seconds, then the team joins (`TIMES.score` 5 s). Roar, knee slide and leap are recordings.
- Pictures (commit db893d7, added by the owner with another assistant): 60 logos and 685 player photos; sources in `IMAGE-SOURCES.md`. The photos are mostly CC BY-SA, so the credits must stay in the game: Credits screen, from `data/image-credits.json`. If photos change, rebuild that file from `IMAGE-SOURCES.md`, run `python3 tools/pack-images.py`, and put the changed `packs/*.json` on the play link (the play link has the packs, not `logos/` and `photos/`). Left off the play link because the crop missed the player: kitione-kautoga (eels), jahrome-hughes, liam-henry (panthers), jayden-brailey, daniel-tupou. Anything without a picture shows the drawn badge (`src/ui/emblems.js`) or card (`src/ui/playercard.js`).
- Tackles, falls, get-ups and scrums are recordings of real people (30 December 2026): `assets/takes.json`, made by `tools/mocap/takes.py` from the CMU library (credited on the Credits screen). `take()` in `src/star/rugby.js` picks the recording; `contact()` in `src/render/view.js` puts a tackler's arms round the runner and binds the scrum. `act.back` = taken from behind (falls on his front), `act.on` = who a tackler has hold of.
- In goal: every touch button says TOUCH DOWN (input mode `ingoal`) and grounds the ball at once; left alone a person has 1 second, or none with a defender within 3.2 m (`TIMES.autoGroundHuman`). A runner caught over the line nearly always gets the ball down. In Full rules the Bunker may still check a close one (up to about 4 seconds).
- Sound (30 December 2026): `src/audio/sound.js` plays recordings (`sound/match.json`: crowd, kicks, whistle, posts) and the music (`sound/music.json`, ComPete's menu tune: menus, run-out, tries, breaks). It asks iPhones to play even on silent. Everything is mp3 as text in JSON, because the play link does not hand out mp3. Credits: `sound/CREDITS.md` and the Credits screen.
- Commentator: an Australian man (speaker p374 of the VCTK Corpus, CC BY 4.0, credit must stay) recorded by `tools/voice/record.py` into `sound/voice/` (`lines.json` and one file a team with every surname). Words: `tools/voice/script.json`; how to say names: `tools/voice/names.json`. A new squad needs `record.py <team-id>`. `src/audio/commentary.js` decides what he says.
- Cameras: `look` in the settings: `behind` (the default, asked for by the owner with a picture of a console game: high behind his team, the whole line in view), `side`, `top`. View button in a match, and on the Controls screen. `view.js` `up2()` / `steer()` turn the stick to match the view.
- Bodies: `solid()` in `src/star/body.js` gives every player a league build by position (`BUILD` in `players.js`); before this only Joey had one. `rugby.js`: `drive()` (lean, knees, shoulders at speed), `rest()` (hands on hips or knees), `await()` (hands go out to a pass).
- The front-page catches: `caught()` in `src/star/skills.js`; the hands follow the ball in, meet it away from the body and give with it.
- Play with friends: up to four, each on his own device, any mix of sides (`src/net/`, `src/ui/online.js`, copied from ComPete). It uses ComPete's online server, which only accepts pages from https://rayanstephan.github.io, so it works on https://rayanstephan.github.io/enjoey-rugby/ (GitHub Pages of this repository, public, updates on every push) and the play link sends people there. Everything in the match state must stay plain data and all chance must go through `rnd(m)`. Test with four pages against a local copy of the server (`wrangler dev`, `?server=http://localhost:8787`). Raise `GAME` in `protocol.js` when old copies could not play with new ones.
- Hands, hair and cloth (30 December 2026, after Rayan's "ball is in his hands, fake"): `src/star/grip.js` curls the fingers and thumb in the vertex shader and `seat()` lays the palm on the leather (used by `arms.js` `reach()`; `clear()` keeps a free arm out of the shirt). Joey's hair is 2,500 separate strips over a shape (`locks()` in `looks.js`). `img/joey-close.png` is cleaned by `tools/face_clean.py` after `face_fit.py`. The skin round the photo takes its tone (`match()` in `atlas.js`). Hoops, collar and pull-folds are drawn by place on the body in `skin.js`; `hang()` and `ease()` in `body.js` make the shirt hang. Shirts have two badges and a made-up sponsor (`SPONSORS`), no front number. The front page goes through `film.js` too, and turns it off below 35 pictures a second.
- Close-up Joey, second pass (30 December 2026): the front page makes him with `fine: true` (`makePlayerMesh`). `src/star/fine.js` splits the mesh into smooth curved pieces, knows the line of every finger (`FINGERS`, `digits()`) and tells the ball where they are (`touches()`, contact shadow in `ball.js`). `FINE_SKIN` / `FINE_CLOTH` in `skin.js` put nails, knuckles, pores and folds on by the place on the body, not by the texture, because `relief.png` and `shade.png` have hard-edged patches; they replace the lines between `// S1 S2` and `// C1 C2`, so keep those marks. The chest print is a picture of its own (`paintChest`). Hair has light bands across the strands (`locks()`). Matches keep the lighter version.
- The front-page stadium is `assets/arena.jpg`: the match stadium filmed all round and blurred (`tools/arena`), on a drum round him. No part repeats.
- Blind tests, 30 December 2026: four rounds, 14 pictures each (half real photos). Reviewers (AI) missed one or two of ours in the first round and picked out every one in the last three; their certainty fell from about 95 to 70-88 in the last round. In an unlabelled comparison old against new scored 5 and 6 out of 10 (a console game being 8). After the second pass two more reviewers (rounds 5 and 6, 14 pictures each) still found all six of ours, 85-94 sure; an unlabelled comparison again preferred the new one, 6 against 5. They now name: hair as one mass, skin gloss, stiff free hand. He looks like a very good game, not a photo.
- A player who fumbles may pick the ball up again after 0.6 s (`triedT` in `match.js`); before, he stood over it. `GAME` is `enjoey3`.
- Wrists (30 December 2026, after Rayan's "wrist too bent"): `arms.js` keeps every wrist within `IN`, `BACK` and `ASIDE` (38, 46 and 21 degrees): `wrist()` for hands that reach or hold (the palm slides round the ball), `limit()` for the rest, in matches too. The carry (`TUCK`) has the forearm along the ball and the elbow back; before, the wrist was folded 101 degrees. After a try the ball rolls away from the scorer's feet (`runScore`).
- One player a device: the two-on-one-device choice was taken off the New match screen (the code is still there).
- Joey's card uses his photo, `packs/joey.json`, on both links. The owner said yes to having it on the public page and in this public repository (30 December 2026). Without that file the card shows `img/joey-card.webp`, a picture of the 3D Joey.
- The play link is still private to the owner: nobody else can open it until he shares it from the page's share menu.
- On phones the "low" quality setting is used: new grass and stands, but no television effect.

## To do
- Listen to the commentator on a real phone: his words were checked by speech recognition, but nobody has heard him yet. Same for how odd surnames sound.
- Online play was tested with four browser pages on one computer, not yet over the internet between phones.
- Try the realistic players on a real phone (speed with 26 of them has only been measured on a computer).
- Passes, the play-the-ball and the dummy half's pick-up are still made by hand, joint by joint.
- Blind test with fresh reviewers: unlabelled screenshots against a real game; fix what gives it away.
- Never played through by hand in testing: Easy balance after the new tackle help, Bunker, replay skip, set-play buttons, away-side matches, frame rate on a real phone (the new front-page Joey too).
- Referee and touch judges are not drawn.

## Working on it
- Rule tests: `node tests/rulings.test.js` (43 pass). Soak: `node tests/soak.test.js 2` (0 failures).
- Team data check: `node tools/check-data.mjs data/leagues/nrl.json`.
- Screenshots: `node tools/shot.mjs . out.png --wait 4000` (needs `npm i puppeteer-core` and Chrome). Options are at the top of the file. The app object in the page is `enjoey`.
- Paths in `SPEC.md` that start with `/home/claude` are from the first build; use this folder instead.
- Test pages: `dev/render.html` and `dev/star.html`.
