# EnJoey Rugby — build contract (read all of it)

EnJoey Rugby is a 3D rugby league (NRL-style) browser game. It is a conversion of the soccer game "ComPete"
(original, read-only, in /home/claude/compete). Everything that is not about the sport stays the same: same file
layout, same code style (compact ES modules, no build step, no dependencies except vendor/three.js), same menus,
same look, same touch/keyboard/gamepad support, same quality bar. The star player is **Joey** (was Peter).
Working copy: /home/claude/enjoey. Several agents work in it at once. **Only write files you own** (listed in your
brief). If you need something from another area, code against this contract and report the gap in your final message.
Headless screenshot tool: `node /home/claude/tools/shot.mjs <dir> <out.png> [--w --h --wait --eval --eval2 --mobile --log]`
(Chrome with software WebGL; view the PNG with the Read tool). `globalThis.enjoey` is the App (was `compete`).
Never delete or edit /home/claude/compete. No network calls at run time, no analytics.

## 1. Coordinates, pitch, formats
Units metres/seconds/radians. x runs try line to try line (+x screen right), z touchline to touchline (+z towards
the camera), y up. `dirOf(m, team)` = +1/-1 is the way a team attacks; `m.ends` flips at half-time.
`m.pitch` (FORMATS[n]):
```
7:  { n:7,  length:60,  width:40, inGoal:6, postW:5.5, barH:3, postH:13, ten:6  }
9:  { n:9,  length:80,  width:54, inGoal:7, postW:5.5, barH:3, postH:14, ten:8  }
13: { n:13, length:100, width:68, inGoal:8, postW:5.5, barH:3, postH:16, ten:10 }
```
`length` is try line to try line; the in-goal areas lie beyond it (dead-ball line at ±(length/2+inGoal)).
`ten` is what counts as "10 metres" for the rules (= length/10). Field lines every `ten` (labelled 10,20,30,40,50,40..),
so the "40 m line" is at 4*ten from a try line, the "20 m line" at 2*ten. H-shaped posts stand on each try line at z=0.

## 2. Rulesets: `m.rules` = 'arcade' | 'full' (any format with either)
**Full rules** (real rugby league, NRL interpretations, simplified only where noted):
- Scoring: try 4, conversion 2, penalty goal 2, field goal 1 (2 if kicked from beyond the 40 m line, i.e. more than 4*ten from the posts).
- Six-tackle sets; tackle counter; handover (play-the-ball to the other side) when tackled on the last.
- Play-the-ball: tackled player gets up and heels it back to a dummy half; two markers; the rest of the defence must
  retire `ten`. Offside defenders who tackle/intercept: "six again" (set restart) if the attack is beyond its own 40,
  otherwise a penalty. Computer players always retire; a human's defender retires automatically while their stick is at rest.
- Knock-on and forward pass: scrum to the other side (advantage: if the other side gathers cleanly, play on with a zero tackle).
- Scrum: simple, automatic pack; the feeding side wins it; backs stand 5 (0.5*ten) back.
- Touch: carried into touch or kicked into touch on the bounce = handover where it went out (`ten` in from touch);
  out on the full = handover where it was kicked. 40/20 and 20/40 = tap restart to the kicking side.
- In-goal: attacking kick dead / defender makes it dead from an attacking kick = 20 m tap restart, seven-tackle set;
  defender tackled in own in-goal or carries it dead = goal-line drop-out; attacker tackled before grounding = held up
  (play-the-ball `ten` out, counts as a tackle).
- Penalties (**owner's rule: a penalty within kicking range is always a shot at goal**): offside (see above), high
  tackle from the risky "big hit", kick-off out on the full / not 10. In range (mark within about 4.5*ten of the posts):
  phase 'goalkick', kind 'penalty'. Out of range: kick for touch is automatic, then a tap restart with a fresh set.
  A second high-tackle penalty by the same player = sin bin (10 game minutes, scaled to the match length).
- Kick-off to start each half and after any score (the side that conceded kicks off); goal-line drop-outs.
- Half-time and full-time: after the siren, play goes on until the ball is next dead or a tackle is completed.
- Level at full-time: golden point (period 3, first score wins, capped at one quarter of a half; then a draw).
**Arcade** ("over the top on purpose"): six tackles, tries, conversions, kicks and touch stay. No knock-ons, forward
passes, offside, scrums, penalties, sin bin or golden point (a loose ball is just live; draws stand). Defence retires only half of `ten`.
Extras: turbo (sprint is 1.4x a jog-sprint and drains a visible meter), big hits are always legal and can jolt
the ball loose, and a side that scores two tries in a row is "on fire" (carrier a bit faster and harder to bring
down, flames on the ball) until the other side scores.

## 3. Controls: the input object (sim exports `emptyInput()`)
`{ x, z, sprint, pass, kick, bomb, step, drop }` — x/z are pitch directions as in ComPete (+x screen right, +z towards camera).
With the ball: **pass** = pass to the support player on the side the stick points (best option if the stick is at rest;
pressing pass while being tackled = offload attempt); **kick** = hold for power: a tap is a grubber, more is a punt
down-field in the stick direction; **bomb** = high kick (hold for distance); **step** = stick forward: fend,
sideways: sidestep, back: spin; pass+step together or a quick double tap of pass = dummy (optional);
**drop** = field-goal attempt (only does anything inside about 4*ten of the posts). In the in-goal with the ball: any button grounds it (it grounds itself after ~0.5 s anyway).
Without the ball: **pass** = switch player; **kick** = tackle; **bomb** = dive tackle (longer reach, slow to get up);
**step** = big hit (can force an error; in full rules it risks a high-tackle penalty).
Goal kick (phase 'goalkick'): input.x aims left/right **as seen from behind the kicker** (the view puts the camera
behind the kicker), hold **kick** to fill the power meter, release to kick. Wind pushes the ball in full rules.
Restarts taken by a human (kick-off, drop-out): aim with the stick, hold kick for power; auto after 7 s. Taps are automatic.
`CHARGE_TIME` exported as before.

## 4. Match state (plain data; `createMatch(o)` then `step(m, inputs)` at 60 Hz, exactly as in ComPete)
`createMatch({ format, rules, difficulty, half, seed, lineups, humans, weather })` — weather 'fine' | 'rain' (rain: more handling errors; optional).
Fields other code may read:
```
m.format m.rules m.pitch m.difficulty m.half m.time m.period(1,2,3) m.ends m.tick m.cut m.seed m.weather
m.phase: 'set' | 'play' | 'ruck' | 'scrum' | 'score' | 'goalkick' | 'dead' | 'half' | 'full'    m.phaseT
   set: waiting for a restart kick/tap (m.restart.type: 'kickoff'|'dropout'|'tap'); ruck: tackle completed until the dummy
   half has the ball; score: celebration after a try (then goalkick) ; dead: whistle pause before the next restart.
m.score [a,b]
m.scorers [{ team, by, kind:'try'|'conversion'|'penalty'|'field', pts, minute }]
m.stats[team] { tries, goals, goalAttempts, fieldGoals, tackles, missed, metres, breaks, errors, penalties, possession, sets, completed, kicks, offloads }
m.set { team, tackle (tackles completed in this set, 0..5), of (6 or 7), last (true when the next tackle is a handover) }
m.ruck { x, z, team } | null      the last play-the-ball spot     m.line { team, x } | null  where the defence must retire to
m.restart { type, team, x, z, taker } | null
m.goalKick { team, taker, kind:'conversion'|'penalty', x, z, aim (-1..1), power (0..1 while charging), wind (m/s across, + = to the kicker's right),
             stage:'aim'|'run'|'fly'|'done', good: null|true|false, human: bool } | null
m.call { type, team, text } | null   the referee's last decision, for the banner (also sent as an event)
m.fire: -1 | team (arcade)          m.wind { x, z }
m.players[i] { i, team, slot, pos, role, id, star, r, height, left, x, z, y, vx, vz, face, lean, stride, stamina (0..1), turbo (0..1, arcade),
               act, bin (seconds left in the sin bin, else 0), onside (bool) ... }   index i: team*format + slot index
m.ball { x,y,z, vx,vy,vz, sx,sy,sz, owner (-1 when loose), held (true whenever owner>=0), last, lastTeam, target,
         kick: null | { by, team, kind, t }, freeT }
m.controllers[c] { team, player, charge (>=0 while holding kick/bomb), ... }   m.steered   m.human[team]   m.pred (ball path, as before)
m.events [] refilled every step
```
Ratings `p.r`: `{ pac, str, tac, han, pas, kic, agi }` 25..97.
Slots (FORMATIONS[n][k]): `{ pos:'BK'|'HF'|'FW', role:'FB'|'WG'|'CE'|'FE'|'HB'|'PR'|'HK'|'SR'|'LK', num (1..13 jersey position), x (0..1), z (-1..1) }`;
x/z are the attacking shape used by the line-up screen (x=0 own try line) and as lanes by the computer.
13: 1 FB, 2 WG, 3 CE, 4 CE, 5 WG, 6 FE, 7 HB, 8 PR, 9 HK, 10 PR, 11 SR, 12 SR, 13 LK. 9: FB, WG, CE, WG, FE, HB, PR, HK, LK. 7: FB, WG, WG, FE, HB, HK, LK.
There are no goalkeepers. `p.act` types the animator must draw (each `{ type, t, dur, lock?, ... }`):
`pass {side:-1|1 across the body, hit}`, `kick {kind:'punt'|'bomb'|'grubber'|'drop', hit, power}`, `place {hit, power}` (goal-kick run-up and strike),
`tackle` (standing wrap), `dive` (low dive tackle), `hit` (big hit), `tackled {fall:bool}` (brought to ground, held), `getup`,
`ptb` (stand over the ball and heel it back), `pickup` (dummy-half scoop), `catch {high:bool}`, `step {kind:'sidestep'|'fend'|'spin'|'dummy', side}`,
`down {fall}` (bumped off / missed tackle on the ground), `ground` (diving to score a try), `scrum` (bound and pushing), `celebrate`.
`sim/index.js` exports: createMatch, step, clockMinute (1..80, scaled; golden point shows 80+), emptyInput, CHARGE_TIME, FORMATS, DIFFICULTY, DT, BALL_R, FORMATIONS, dirOf.
Events (`type` plus fields): `kickoff{team}` `pass{p,to,long,offload}` `catch{p,high}` `kick{p,kind,power}` `tackle{p,on,big,count,last}`
`break{p,on}` `miss{p,on}` `step{p,kind}` `ptb{team,count}` `handover{team,why}` `knockon{p}` `forward{p}` `scrum{team}`
`penalty{team,why,p}` `sixagain{team}` `try{team,p,assist,score}` `goal{team,p,kind,pts,good,score}` `post{power}` `bounce{power}`
`touch{team,kind:'carried'|'kick'|'full'|'4020'|'2040'}` `dead{kind:'twenty'|'dropout',team}` `heldup{p}` `sinbin{p}` `back{p}`
`linebreak{p}` `intercept{p}` `loose{p}` `fire{team}` `siren{}` `half{score}` `full{score}` `golden{}` `whistle{long}` `call{type,team,text}`.
`team` on a restart-type event is the side that gets the ball. `p`, `to`, `on`, `assist` are player indices.

## 5. Data (data/*.json), read by src/data/teams.js
`data/index.json`: `{ updated, favourites:[team ids], leagues:[{ id, name, teams:N }] }` with leagues `nrl` ("NRL"),
`international` ("International"), `rep` ("Origin & rep"). League file `data/leagues/<id>.json`:
```
{ "id","name","teams":[ { "id","name","short"(3 letters),"nick","strength"(60..90, typical starter),
   "kits": { "home": {"shirt","shirt2","pattern","sleeves","shorts","socks","number"}, "away": {...} },
   "squad":[ { "n", "name", "shirt"(SURNAME, caps), "pos":"BK|HF|FW", "role":"FB|WG|CE|FE|HB|PR|HK|SR|LK", "ovr"(optional 55..96), "height"(cm, optional), "foot"(optional "L") } ] } ] }
```
pattern: plain | hoops | stripes | half | sash | vee (chevron(s) on the chest in shirt2) | band (one wide chest band in shirt2).
`n` is unique within a squad; the usual starting 13 carry 1..13 by position, the rest 14 and up. 24 to 32 players a squad, at least 13 of whom can fill a 13-a-side line-up (2 PR, 1 HK, 2 SR, 1 LK, 1 HB, 1 FE, 2 CE, 2 WG, 1 FB).
NRL team ids: bulldogs, eels, panthers, storm, broncos, roosters, rabbitohs, sharks, sea-eagles, dragons, knights, raiders, titans, cowboys, warriors, wests-tigers, dolphins.
International ids: australia, new-zealand, england, samoa, tonga, fiji, papua-new-guinea, lebanon, cook-islands, france, and more. Rep ids: nsw-blues, qld-maroons, and more.
The player object the rest of the game uses (made by teams.js `finish`): `{ id, n, name, shirt, pos, role, height, foot, overall, ratings, look:{skin,hair,style,beard,eyes,face}, team }`.

## 6. Joey, the star (src/data/joey.js, was peter.js)
`starPlayer(s)` gives `{ id:'star', star:true, n, name:'Joey', shirt:'JOEY', pos:'HF', role:'FE', overall:90, ratings, look, boots, faceImg }`.
`look.photo` true means: paint the real photo face. `faceImg` is a loaded image of **img/joey-face.png**, a square picture
already unwrapped for the head tile of the player texture: atlas.js draws it with `g.drawImage(info.faceImg, x, y, w, h)` over
the whole head tile (after filling the tile with look.skin, in place of the drawn eyes, nose, mouth, brows and beard). Its
alpha fades to nothing at the edges so the skin colour shows around it. New hair style `fringe` (short hair with a heavy straight fringe down to the brows).
Default: Joey, number 6, height 172, hair dark brown `#241812`, style fringe, photo face on. Default teams: mine `bulldogs`, theirs `eels`.
Storage keys use the prefix `enjoey.` (e.g. enjoey.star.v1, enjoey.match.v1, enjoey.sound).

## 7. Phase 2 (approved by the owner; the base game is finished and working, this is the next round of work)
Formats stay 7, 9 and 13 a side in both rulesets (9 = Nines, 13 = the normal game). Switching Style in setup presets Arcade to 7 and Full rules to 13; the person can still pick any.
**7.1 Two players, one screen.** `humans` may hold two entries: `[{team:0},{team:1}]` (versus) or `[{team:0},{team:0}]` (together). Engine: both controllers work at once; on the same side the one whose player has the ball carries, the other steers a support player or defender and can switch; `m.goalKick.ctrl` = controller index taking the kick (-1 computer) and `m.goalKick.human` stays. Restarts likewise use the controller of the side taking them.
  Input: `input.readAll()` returns one input per local player. Devices: two game controllers; or one keyboard shared (P1: WASD move, left Shift sprint, F pass, G kick, H bomb, T step, R drop, 1-5 plays; P2: arrows, right Shift, J pass, K kick, L bomb, I step, O drop, 6-0 plays); or controller + keyboard. With one player the keyboard keeps both sets as today. Touch is single player only (say so in setup). Setup gets Players: 1 | 2 versus | 2 together. View: a ring per controller (colours as before), cone over each.
**7.2 Competitions** (menus; other matches are simulated from team strength; saved as `enjoey.comp.v1`; one competition in progress at a time, with Continue on the home screen): **Origin series** (best of three, NSW v QLD, pick a side), **World Cup** (the ten 2026 teams: two pools of five, top two to semi-finals, final), **NRL season** (your club plays every other club once, ladder with points and for/against, top eight finals simplified to quarter, semi, grand final). Tables, fixtures, a trophy screen. Match settings chosen at the start of the competition.
**7.3 Replays and try celebrations.** View keeps a ring buffer of the last 6 s of what it drew. `view.startReplay(seconds = 3.2, speed = 0.45)` returns false if there is too little to show; while `view.replaying` is true `draw()` plays the buffer back in slow motion from a closer, lower angle and then clears the flag; `view.stopReplay()` skips. main.js starts a replay about 0.7 s after a `try` event (and at the start of phase 'bunker'), stops stepping the match while it runs (except in 'bunker'), lets any button skip, and the HUD shows a REPLAY tag. Setting: Replays On | Off.
  Celebrations: `act.type 'celebrate'` carries `style`: 'plane' | 'slide' | 'dance' | 'flex' | 'spin'. Lineup info passed to createMatch may carry `cele` (Joey's choice from My player); the engine uses it for that player, a seeded random style for others.
**7.4 Experience and badges for Joey** (menus, saved as `enjoey.progress.v1`): XP after every match from `m.playerStats` of the star and the result; levels 1 to 20 lift his overall from 82 to 95; badges (first try, hat-trick, 40/20, perfect goal kicking, big hitter, win on hard, golden point, Origin, World Cup, premiership, every drill gold...). Shown on My player, the result screen (+XP, level up) and the home tag line.
  Engine adds `m.playerStats[i] { tries, goals, goalAttempts, fieldGoals, tackles, missed, breaks, metres, offloads, assists, errors, fortyTwenty, intercepts, bigHits }`.
**7.5 The Bunker** (full rules only). Some tries are sent upstairs: when the grounding was close to a tackle, the touch-in-goal or dead-ball line, a borderline pass in the lead-up, or at random for about one try in five. New phase `'bunker'` (about 4 s): `m.bunker { team, p, check:'grounding'|'touch'|'forward pass'|'knock-on'|'onside', onField:'try'|'no try', verdict: null then 'try'|'no try', t }`, event `bunker{team,p,check,verdict}` when decided. A 'no try' restarts as the fault demands (held up, handover, scrum). The verdict must follow from what really happened in the match state (decide it when the try is scored), with the random checks always confirming the try. HUD: a BUNKER panel (check text, then TRY in green or NO TRY in red).
**7.6 Spoken commentary.** The caption lines are also spoken with the browser's speechSynthesis (prefer an en-AU voice, rate about 1.1, never queue more than one line, tries always spoken). Setting: Commentary voice On | Off (default On), remembered.
**7.7 Skill drills with medals.** `createMatch({ drill, ...})` with drill 'goalkick' (six kicks from set spots, near to far and wide), 'tackle' (six runners, one at a time, stop each before the line), 'run' (five carries from 3*ten out against three defenders: score a try), 'catch' (six bombs to catch). Engine: `m.drill { kind, round, of, score, done }`, event `drill{round, ok}`, phase 'full' when done; one human controller; no clock. Menus: a Drills screen, medals (gold 5+ of 6 or 4+ of 5, silver, bronze) saved in `enjoey.progress.v1`.
**7.8 Dummy, cut-out pass and set plays.** Dummy: pass + step together (act `step {kind:'dummy'}`), nearby defenders can bite. Cut-out: hold pass longer than 0.3 s to miss the first receiver and find the next man out. Set plays: the input object gains `play` (0 none, 1 'hitup', 2 'far' (shift to the far touchline, -z), 3 'near' (+z), 4 'crossover' (inside runner), 5 'back' (out the back behind a decoy)); pressed by the attacking human during 'ruck' (or just before), it sets `m.set.play` for the next play-the-ball, the computer team-mates run it, event `play{team,kind}`. Computer sides call plays themselves. Touch: five small chips above the pads during the ruck when your side has the ball.
**7.9 Comeback challenges.** `createMatch({ scenario: { score:[mine, theirs], period, left (seconds left in the half), attack (0|1 side with the ball), at (0..1 along the field from that side's own try line), tackle (tackles already used) } })` starts from a play-the-ball there. Menus: a Challenges screen with about eight scenarios (down by four with one set left; level with 20 s left in field-goal range; hold your line for three sets; down ten with two minutes...), each won or not, stars saved in `enjoey.progress.v1`.
New events: `bunker`, `drill`, `play`. New phase: `bunker`. New input field: `play`. Home screen gains: Play (quick match), Competitions, Challenges, Drills, My player, plus the small buttons.

## 8. What the finished base engine and screens actually do (read with section 4)
- Events: `call` is `{type:'call', kind, team, text}` (kind: handover, sixagain, knockon, forward, advantage, penalty, sinbin, try, goal, nogoal, field, heldup, twenty, dropout, touch, 4020, 2040, scrum, golden); `m.call` is `{type, team, text}`. `kick.kind` may be 'place' for goal kicks and kick-offs. `kickoff{team}` = the kicking side. `penalty.why`: high, offside, full, short, ruck. Missed goals send `goal` with good:false, pts:0. `miss` and `break` come as a pair.
- State: `m.goalKick` also has dir, dist, need, sweet (green zone of the 0..1 meter is need..sweet), speed, t, charge, auto. `m.ruck` has pl, dh, stage, t, markers, tap, scrum, id. `m.tk` is a tackle in progress {on, by[], t, dur, big}. Also m.plan, m.front, m.broke, m.siren, m.tryAt, m.streak. Players also have duty, lane, highs, guard, fromKick, spent. `stats.penalties` = conceded.
- Acts: `tackled` has big and side; `getup` may carry ptb; `pickup` has hit; `act.made`, `act.big` exist on tackles. Ball has `ball.pass` while a pass is in flight and `ball.knock` after a knock-on.
- `sim/index.js` also exports GOAL and pickReceiver. Render copies GOAL.spread 0.24, BALL_R 0.13, TIMES.heel 0.3.
- Kick-off: ball loose on a tee, kicker uses act 'place'. Clock runs full speed in 'play', 0.2 in 'ruck', stopped otherwise. Before golden point the phase is 'dead' with event `golden`.
- Tests: `node tests/rulings.test.js` (seconds, must print "22 rulings passed" or more) and `node tests/soak.test.js 2` (about a minute, must end with 0 failures). Run both after every engine change.
- The page runs inside a sandboxed frame on claude.ai: no alert/confirm/prompt, no downloads, no network; localStorage may throw (always try/catch); speechSynthesis and audio may be refused (feature-detect, fail silently, start only from a tap or key press).
- Screenshot tool: `node /home/claude/tools/shot.mjs /home/claude/enjoey out.png [--w 1280 --h 720 --wait 4000 --eval "js" --wait2 ms --eval2 "js" --mobile --log]`; the app object is `enjoey` (enjoey.go('setup'), enjoey.play(), enjoey.match, enjoey.view). Look at the PNG with the Read tool.
