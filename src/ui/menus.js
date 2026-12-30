// Menu screens. Each function fills the #menu element; `app` (main.js) holds the choices and moves between them.
import { h, wipe } from './dom.js';
import { badge } from './badge.js';
import { playerFace } from './playercard.js';
export { cards } from './playercard.js';
import { loadIndex, loadLeague, SKINS, teamName } from '../data/teams.js';
import { DEFAULT_STAR, sizeName, slideAt, slideTo } from '../data/joey.js';
import { FORMATIONS } from '../sim/index.js';
import { levelNow } from '../data/progress.js';
import { liveComp } from '../data/comp.js';
import { progressBlock, xpStrip } from './progress.js';

export const back = (app, to) => h('button.back', { onclick: () => app.go(to), 'aria-label': 'Back' }, '‹');
// "EnJoy", until a gold e drops in and pushes the o and the y apart. All the movement is in style.css. For a
// still picture of one moment, open the page with ?logo=0.8 (seconds).
const held = new URLSearchParams(location.search).get('logo');
const logo = (still) => {
  const e = h('h1.logo' + (still ? '.still' : held ? '.held' : ''), { role: 'img', 'aria-label': 'EnJoey Rugby' }, h('span.word', h('span', 'En'), h('b.j', 'J'), h('b.o', 'o'), h('span.gap', h('b.e', 'e')), h('b.y', 'y')), h('span.sub', 'Rugby'));
  if (held) e.style.setProperty('--at', `${-held}s`); return e;
};
export const seg = (label, opts, value, set) => {
  const row = h('div.seg', { role: 'group', 'aria-label': label });
  const draw = (v) => wipe(row, opts.map(([k, t]) => h('button' + (k === v ? '.on' : ''), { onclick: () => { set(k); draw(k); }, 'aria-pressed': String(k === v) }, t)));
  draw(value); const f = h('div.field', h('label', label), row); f.redraw = draw; return f; // redraw(v) shows another value as chosen
};

// Medium buttons under Play on the home screen: [label, screen]. New screens (Competitions, Challenges, Drills...) push here.
export const homeButtons = [['Play with friends', 'online'], ['My player', 'star']];
export function home(app, el, still) {
  const s = app.star;
  wipe(el, h('div.homebox', logo(still), h('p.tag', `${s.name}, number ${s.number}. Level ${levelNow()}.`),
    h('button.big', { onclick: () => app.go('setup') }, 'Play'),
    liveComp() && h('button.mid', { onclick: () => app.go('comp') }, 'Continue competition'),
    h('div.mids', homeButtons.map(([t, to]) => h('button.mid', { onclick: () => app.go(to) }, t)), ridiculousButton(app)),
    h('div.row', h('button.small', { onclick: () => app.go('help') }, 'Controls'), h('button.small', { onclick: () => app.toggleSound() }, app.sound.on ? 'Sound on' : 'Sound off'), h('button.small', { onclick: () => app.toggleMusic() }, app.sound.musicOff ? 'Music off' : 'Music on'), h('button.small', { onclick: () => app.toggleVoice() }, app.talk.on ? 'Voice on' : 'Voice off'), h('button.small', { onclick: () => app.go('credits') }, 'Credits'))));
}

const STYLE = { arcade: 'Turbo, big hits, no penalties. Two tries in a row and you catch fire.', full: 'Real rugby league: knock-ons, offside, scrums, sin bin, golden point.' };
const range = (label, min, max, val, unit, set) => { const out = h('output', unit(val)); return h('div.field', h('label', label, ' ', out), h('input', { type: 'range', min, max, value: val, 'aria-label': label, oninput: (e) => { out.textContent = unit(+e.target.value); set(+e.target.value); } })); };
// Ridiculous Mode: a game of its own, off unless it is switched on. With it come Joey's size (the Big Back Mode slider) and the comet bomb (sim/comet.js).
const RIDICULOUS = 'Hold Bomb until the bar is full: Joey kicks it once round the whole Earth. It comes down like a comet, breaks the ground and blasts away anyone under it.';
const ridiculousButton = (app) => h('button.mid.ridiculous' + (app.star.ridiculous ? '.on' : ''), { 'aria-pressed': String(!!app.star.ridiculous), onclick: () => { app.setStar({ ridiculous: !app.star.ridiculous }); app.go('home', true); } }, `Ridiculous Mode: ${app.star.ridiculous ? 'on' : 'off'}`);
// The switch, and under it what it unlocks.
const ridiculous = (app) => { const box = h('div.ridicbox'), more = h('div.ridicmore'), draw = (on) => wipe(more, on && [h('p.note', RIDICULOUS), bigBack(app), h('p.note', 'The bigger Joey is, the harder he is to tackle. A mini Joey is quick but easy to hold.')]); box.append(seg('Ridiculous Mode', [[false, 'Off'], [true, 'On']], !!app.star.ridiculous, (v) => { app.setStar({ ridiculous: v }); draw(v); }), more); draw(!!app.star.ridiculous); return box; };
// Big Back Mode: Joey from Mini through Normal to giant.
const bigBack = (app) => { const f = range('Big Back Mode', -10, 20, slideAt(app.star.size ?? 100), (v) => sizeName(slideTo(v)), (v) => app.setStar({ size: slideTo(v) })); f.classList.add('bigback'); f.append(h('div.ends', h('span', 'Mini'), h('span', 'Normal'), h('span', 'Giant'))); return f; };
export function setup(app, el) {
  const o = app.opts, [mine, theirs] = app.teams, about = h('p.note.about', { role: 'status' }, STYLE[o.rules]);
  const card = (t, label, i) => h('button.team', { onclick: () => app.go('teams', i) }, h('small', label), badge(t, 68), h('strong', teamName(t)), h('span.change', 'Change'));
  const sides = seg('Players a side', [[7, '7'], [9, '9'], [13, '13']], o.format, (v) => app.set({ format: v }));
  wipe(el, h('div.panel.new', h('header', back(app, 'home'), h('h2', 'New match')),
    h('div.versus', card(mine, 'You', 0), h('i', 'v'), card(theirs, 'Computer', 1)),
    h('div.choices', seg('Style', [['arcade', 'Arcade'], ['full', 'Full rules']], o.rules, (v) => { app.set({ rules: v, format: v === 'full' ? 13 : 7 }); about.textContent = STYLE[v]; sides.redraw(app.opts.format); }), about,
      seg('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], o.difficulty, (v) => app.set({ difficulty: v })),
      sides,
      o.star !== false && ridiculous(app),
      seg('Match length', [[60, '2 min'], [120, '4 min'], [240, '8 min']], o.half, (v) => app.set({ half: v })),
      seg('Weather', [['fine', 'Fine'], ['rain', 'Rain']], o.weather, (v) => app.set({ weather: v })),
      seg('Replays', [[true, 'On'], [false, 'Off']], o.replays !== false, (v) => app.set({ replays: v }))),
    h('div.row.end', h('button.mid', { onclick: () => app.go('online') }, 'Friends'), h('button.mid', { onclick: () => app.go('lineup') }, 'Line-up'), h('button.big', { onclick: () => app.play() }, 'Kick off'))));
}

export async function teams(app, el, side) {
  const ix = await loadIndex(), grid = h('div.grid'), tabs = h('div.tabs', { role: 'group', 'aria-label': 'League', onscroll: () => fade() });
  const fade = () => tabs.classList.toggle('more', tabs.scrollWidth - tabs.scrollLeft - tabs.clientWidth > 4); // a fade on the right says there are more tabs
  const cell = (t) => h('button.club' + (app.teams[side].id === t.id ? '.on' : ''), { onclick: () => { app.setTeam(side, t); app.go(app.friends ? 'room' : 'setup'); } }, badge(t, 50), h('span', t.name));
  const show = async (id) => {
    app.tab = id;
    wipe(tabs, [['fav', 'Favourites'], ...ix.leagues.map((l) => [l.id, l.name])].map(([k, n]) => h('button' + (k === id ? '.on' : ''), { onclick: () => show(k) }, n))); tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); requestAnimationFrame(fade);
    wipe(grid, h('p.note', 'Loading…'));
    try {
      let list;
      if (id === 'fav') { const all = (await Promise.all(ix.leagues.map((l) => loadLeague(l.id)))).flatMap((l) => l.teams); list = ix.favourites.map((f) => all.find((t) => t.id === f)); }
      else list = [...(await loadLeague(id)).teams].sort((a, b) => a.name.localeCompare(b.name));
      if (app.tab === id) { wipe(grid, list.map(cell)); grid.scrollTop = 0; }
    } catch { wipe(grid, h('p.note', 'Those teams did not load. Check the internet connection and tap the league again.')); }
  };
  wipe(el, h('div.panel.wide', h('header', back(app, app.friends ? 'room' : 'setup'), h('h2', app.friends ? 'Choose a team' : side ? 'Choose who to play' : 'Choose your team')), tabs, grid));
  await show(app.tab ?? 'fav');
}

export function lineup(app, el) {
  const f = app.opts.format, team = app.teams[0], line = app.lineup(0), slots = FORMATIONS[f];
  let pick = null; const pitch = h('div.pitch' + (f > 9 ? '.many' : '')), bench = h('div.bench');
  const x0 = Math.min(...slots.map((s) => s.x)), x1 = Math.max(...slots.map((s) => s.x)); // the shape fills the diagram, front row at the top
  const chip = (p, small, at) => h('button.chip' + (p === pick ? '.on' : '') + (p.star ? '.star' : ''), { style: at, onclick: () => tap(p) }, playerFace(p, team), h('b', String(p.n)), h('span', p.star ? p.name : p.name.split(' ').slice(-1)[0]), small);
  const tap = (p) => {
    if (!pick || pick === p) pick = pick === p ? null : p;
    else {
      const a = line.indexOf(pick), b = line.indexOf(p);
      if (a < 0 && b < 0) pick = p;
      else { if (a >= 0 && b >= 0) [line[a], line[b]] = [line[b], line[a]]; else line[a < 0 ? b : a] = a < 0 ? pick : p; app.setLineup(line); pick = null; } // anyone may play anywhere
    }
    draw();
  };
  // Chips that would cover each other are nudged apart, whatever the size of the diagram.
  const places = () => {
    const W = pitch.clientWidth || 330, H = pitch.clientHeight || 380, cw = f > 9 ? 56 : 66, ch = 50, at = slots.map((s) => ({ x: W * (0.5 + s.z * 0.41), y: H * (0.88 - ((s.x - x0) / (x1 - x0 || 1)) * 0.76) }));
    for (let n = 0; n < 60; n++) for (const a of at) for (const b of at) {
      const dx = b.x - a.x, dy = b.y - a.y, ox = cw - Math.abs(dx), oy = ch - Math.abs(dy); if (a === b || ox <= 0 || oy <= 0) continue;
      if (oy < ox) { const k = (oy / 2) * (dy < 0 ? -1 : 1); a.y -= k; b.y += k; } else { const k = (ox / 2) * (dx < 0 ? -1 : 1); a.x -= k; b.x += k; }
      for (const q of [a, b]) { q.x = Math.min(W - cw / 2, Math.max(cw / 2, q.x)); q.y = Math.min(H - ch / 2, Math.max(ch / 2, q.y)); }
    }
    return at.map((q) => ({ left: (q.x / W) * 100 + '%', top: (q.y / H) * 100 + '%' }));
  };
  const draw = () => {
    const at = places(); wipe(pitch, line.map((p, i) => chip(p, h('small', slots[i].role), at[i])));
    const all = [...team.squad, ...(app.opts.star ? [app.starInfo()] : [])], out = all.filter((p) => !line.some((q) => q.id === p.id)).sort((a, b) => b.overall - a.overall);
    wipe(bench, out.map((p) => chip(p, h('small', `${p.role}  ${p.overall}`))));
  };
  wipe(el, h('div.panel.wide', h('header', back(app, 'setup'), h('h2', teamName(team)), h('button.small', { onclick: () => app.go('cards') }, 'Cards'), h('button.small', { onclick: () => { app.setLineup(null); app.go('lineup'); } }, 'Reset')), h('p.note', 'Tap a player on the field, then someone to swap with.'), h('div.squad', pitch, bench))); draw();
}

export function star(app, el) {
  const s = app.star, upd = (o, look) => app.setStar(o, look);
  const swatch = (label, list, cur, set) => { const row = h('div.swatches', { role: 'group', 'aria-label': label }); const draw = (v) => wipe(row, list.map(([c, n]) => h('button' + (c === v ? '.on' : ''), { style: { background: c }, 'aria-label': n, 'aria-pressed': String(c === v), onclick: () => { set(c); draw(c); } }))); draw(cur); return h('div.field', h('label', label), row); };
  const skins = [...new Set([...SKINS.slice(0, 3), DEFAULT_STAR.look.skin, ...SKINS.slice(3)])].map((c, i) => [c, `Skin tone ${i + 1}`]);
  const body = h('div.scroll'), fill = () => { const s = app.star, drawn = !s.look.photo; wipe(body,
    range('Shirt number', 1, 99, s.number, String, (v) => upd({ number: v })),
    ridiculous(app),
    seg('Face', [[true, 'Photo'], [false, 'Drawn']], s.look.photo, (v) => { upd({}, { photo: v }); fill(); }),
    drawn && swatch('Skin', skins, s.look.skin, (v) => upd({}, { skin: v })),
    seg('Hair', [['fringe', 'Fringe'], ['curlytop', 'Curly top'], ['curly', 'Curly'], ['short', 'Short'], ['fade', 'Fade'], ['buzz', 'Buzz'], ['afro', 'Afro'], ['long', 'Long'], ['bun', 'Bun'], ['braids', 'Braids'], ['bald', 'None']], s.look.style, (v) => upd({}, { style: v })),
    swatch('Hair colour', [['#241812', 'Dark brown'], ['#120e0c', 'Black'], ['#5a3a22', 'Brown'], ['#a3472a', 'Red'], ['#b98d4f', 'Fair'], ['#e3c98d', 'Blond'], ['#2f7de0', 'Blue'], ['#d8417c', 'Pink']], s.look.hair, (v) => upd({}, { hair: v })),
    drawn && swatch('Eyes', [['#3a2318', 'Dark brown'], ['#7a4d25', 'Brown'], ['#5f7d4a', 'Green'], ['#5b86a5', 'Blue'], ['#6d7780', 'Grey']], s.look.eyes, (v) => upd({}, { eyes: v })),
    swatch('Boots', [['#f2c230', 'Gold'], ['#f4f4f4', 'White'], ['#1b1b1e', 'Black'], ['#e0402f', 'Red'], ['#27b1e6', 'Blue'], ['#d6f03c', 'Lime'], ['#f07ab0', 'Pink']], s.boots, (v) => upd({ boots: v })),
    seg('Kicks with', [['R', 'Right foot'], ['L', 'Left foot']], s.foot, (v) => upd({ foot: v })),
    seg('Try celebration', [['plane', 'Aeroplane'], ['slide', 'Knee slide'], ['dance', 'Dance'], ['flex', 'Roar'], ['leap', 'Leap'], ['spin', 'Spin']], s.cele ?? 'plane', (v) => upd({ cele: v })), progressBlock()); };
  fill();
  wipe(el, h('div.panel.side', h('header', back(app, 'home'), h('h2', s.name), h('button.small', { onclick: (e) => { app.room.close = app.room.close ? 0 : 1; e.target.textContent = app.room.close ? 'Whole body' : 'Face'; } }, 'Face')), body,
    h('div.row.end', h('button.mid', { onclick: () => { app.room.spin += Math.PI / 2; } }, 'Turn'), h('button.big', { onclick: () => app.go('home') }, 'Done'))));
}

export function help(app, el, to = 'home') {
  const row = (a, k, t, w) => h('tr', h('th', a), h('td', k), h('td', t), h('td', w));
  const table = (title, ...rows) => h('table', h('thead', h('tr', h('th', title), h('th', 'Keyboard'), h('th', 'Touch'), h('th', 'Tip'))), h('tbody', rows));
  const pic = (n) => h('img', { src: new URL(`../../img/guide-${n}.webp`, import.meta.url).href, alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }), list = (...r) => h('dl', r.flatMap(([c, k, t]) => [h('dt.' + c, k), h('dd', t)]));
  const guide = h('div.guide',
    h('section', h('h3', '1. You have the ball'), h('p', 'Your left thumb runs. Your right thumb does the rest.'), pic('ball'), list(['y', 'Step', 'Beat a tackler. Stick sideways: sidestep. Forward: fend him off. Back: spin. Press it just before he reaches you.'], ['g', 'Pass', 'Point the stick at a teammate and tap. Hold for a longer pass. Press it while being tackled to offload.'], ['u', 'Sprint', 'Tap to run flat out, tap again to stop. The yellow ring is your energy.'], ['k', 'Kick', 'Tap for a low roller. Hold for a long kick.'], ['d', 'Bomb', 'A very high kick, so your team can run under it.'])),
    h('section', h('h3', '2. You have been tackled'), h('p', 'The small buttons choose what your team does next. You can leave them alone: the team then runs a normal play.'), pic('ruck'), list(['c', 'Hit-up', 'A big forward runs straight ahead. Safe metres.'], ['c', 'To the left', 'Spread the ball out to the left. In the side view this button says To the top.'], ['c', 'To the right', 'Spread it out to the right. In the side view: To the bottom.'], ['c', 'Inside', 'A runner cuts back towards the middle to surprise them.'], ['c', 'Out back', 'One man runs as a decoy and the ball goes behind him.'], ['c', 'Block', 'A second-rower runs hard at the line while the fullback sweeps round behind him. Pass to whichever is free.'], ['c', 'Go wide', 'Quick flat passes all the way out to the winger.'], ['c', 'Dart', 'The dummy half runs it himself with a man close on each side.'])),
    h('section', h('h3', '3. They have the ball'), h('p', 'The same buttons turn into tackling buttons.'), pic('defend'), list(['k', 'Tackle', 'Run at him, get close, then press.'], ['d', 'Dive', 'Reaches further, but you are slower to get up.'], ['y', 'Big hit', 'Can knock the ball loose. In Full rules it can cost a penalty.'], ['g', 'Switch', 'Change to the defender nearest the ball.']), h('p', 'While they play the ball, the small buttons choose how your whole team defends. It stays until you change it. Tap it again and the team decides for itself.'), list(['c', 'Slide', 'Come up together and drift across with the ball. Safe.'], ['c', 'Rush up', 'Everyone charges up fast to smash them early. A gap can open behind.'], ['c', 'Umbrella', 'The outside men come up first and push the ball back to your big forwards.'], ['c', 'Drop back', 'Wingers and the fullback go deep to catch a kick.'])),
    h('section', h('h3', '4. Over the try line'), h('p', 'Every button turns green and says TOUCH DOWN. Press any of them to score.'), h('h3', '5. Camera'), seg('View', [['behind', 'Behind team'], ['side', 'Side'], ['top', 'Top down']], app.opts.look ?? 'behind', (v) => app.setLook(v)), h('p', 'The View button under Pause changes it during a match.')));
  wipe(el, h('div.panel.wide', h('header', back(app, to), h('h2', 'Controls')), h('div.scroll',guide, 
    table('With the ball',
      row('Run', 'Arrows or WASD', 'Left thumb', 'Drag anywhere on the left'), row('Sprint', 'Shift', 'Push the thumb further', 'Tired legs slow down. In Arcade it burns turbo'),
      row('Pass', 'J or Z', 'Pass', 'Point left or right of you. Press it while being tackled to offload'), row('Sprint', 'Shift', 'Sprint', 'Tap to run flat out, tap again to stop, or hold it. The ring round the button is your energy'), row('Kick', 'K, X or Space', 'Kick', 'A tap rolls it along the ground. Hold to kick long'),
      row('Bomb', 'L or C', 'Bomb', 'A high kick. Hold it to go further'), row('Step', 'I or V', 'Step', 'Forward: fend. Sideways: sidestep. Back: spin'),
      row('Field goal', 'F or G', '1 pt', 'Only near the posts, for one point'),
      row('Cut-out pass', 'Hold J or Z', 'Hold Pass', 'Hold a moment to skip the first runner'), row('Dummy', 'Pass + Step together', 'Pass and Step together', 'Nearby defenders may bite'),
      row('Set play', '1 to 8', 'Chips above the pads', 'In a ruck: 1 hit-up, 2 far side, 3 near side, 4 inside, 5 out back, 6 block, 7 go wide, 8 dart')),
    table('Without it',
      row('Tackle', 'K, X or Space', 'Tackle', 'Get close first'), row('Dive tackle', 'L or C', 'Dive', 'Reaches further, slow to get up'),
      row('Big hit', 'I or V', 'Big hit', 'Can shake the ball loose. In Full rules it can cost a penalty'), row('Switch player', 'J or Z', 'Switch', 'Picks someone near the ball'), row('Defence', '1 to 4', 'Chips above the pads', '1 slide, 2 rush up, 3 umbrella, 4 drop back. The same key again: the team decides')),
    table('Kicking at goal',
      row('1. Direction', 'K, X or Space', 'Kick', 'Press when the marker is in the green'), row('2. Strength', 'K, X or Space', 'Kick', 'Press again when the bar is in the green')),
    h('p.note', 'Over the try line every button is Touch down. Kick at goal: two bars, one press each. First the direction, then the strength. Further out, the bars run faster and the green for direction is smaller. At a kick-off or drop-out, aim, hold Kick and let go. Escape pauses. In the pause menu, Replay shows the last half minute again: drag the bar, slow it down, and press Free camera to fly anywhere, or to follow the ball or Joey. A game controller works too: A pass, B or X kick, Y bomb, LB step, RB sprint, LT field goal.'),
    h('h3', 'How rugby league works'),
    h('ul.rules', ['Your side gets six tackles to score. After the last one, the other side gets the ball.', 'You can only pass sideways or backwards. To go forward, run or kick.', 'Put the ball down over the other side’s line for a try: 4 points.',
      'After a try, kick it between the posts for 2 more. That is the conversion.', 'A penalty near the posts is a kick at goal: 2 points.', 'A field goal is a drop kick through the posts in the middle of play: 1 point.', 'On the fifth tackle, most sides kick the ball away.'].map((t) => h('li', t))),
    h('h3', 'Drills and challenges'),
    h('ul.rules', ['Drills practise one skill with no clock: kicking, tackling, stepping and catching. Each one earns a gold, silver or bronze medal.', 'Challenges start a close game from a set-up spot. Win, or keep the lead, to earn up to three stars. Joey earns XP from drills and challenges too.'].map((t) => h('li', t))),
    h('h3', 'What Arcade changes'),
    h('ul.rules', ['No knock-ons, forward passes, offside, scrums, penalties or sin bin. If the ball comes loose, grab it.', 'Turbo makes you very fast until the blue bar runs out.', 'Big hits are always allowed.', 'Score two tries in a row and your side is on fire until the other side scores.'].map((t) => h('li', t))))));
}

export function credits(app, el) {
  const a = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
  wipe(el, h('div.panel.wide', h('header', back(app, 'home'), h('h2', 'Credits')), h('div.scroll.prose',
    h('p', 'EnJoey Rugby is a free family game. It is not connected to the NRL or to any club, league, nation or player. Player ratings are our own. Badges belong to their clubs and nations; some are original drawings.'),
    h('p', 'Squads are the 2026 line-ups as published in public team lists (Rugby League Project, Zero Tackle, nrl.com and International Rugby League match pages). Kit colours are our own approximations.'),
    h('p', 'The Earth in Ridiculous Mode uses NASA’s ', a('https://visibleearth.nasa.gov/collection/1484/blue-marble', 'Blue Marble'), ' and ', a('https://earthobservatory.nasa.gov/features/NightLights', 'Black Marble'), ' pictures.'),
    h('p', '3D drawing uses ', a('https://threejs.org', 'three.js'), ' (MIT licence). Movement comes from the ', a('http://mocap.cs.cmu.edu', 'CMU Graphics Lab motion capture database'), ', created with funding from NSF EIA-0196217. The two commentators have the voices of Australian speakers of the ', a('https://datashare.ed.ac.uk/handle/10283/3443', 'CSTR VCTK Corpus'), ' (University of Edinburgh, CC BY 4.0), spoken by Piper and Kyutai Pocket TTS (CC BY 4.0), and imitate nobody. Crowd, kicks and whistle are recordings from Freesound by Quistard, paulw2k, Dan_AudioFile, Zabuhailo and Pablo-F (CC BY 3.0 and 4.0), D.jones, Sandermotions, bittermelonheart, musita182 (CC0), and Meta Open Sound (CC BY 4.0), shortened and mixed.'),
    (() => { const box = h('details', h('summary', 'Player photos: who took them')), list = h('ul.credits'); box.append(h('p', 'From Wikimedia Commons, cropped to the player. Each is used under the licence shown, and the cropped picture may be shared under the same licence.'), list);
      box.addEventListener('toggle', async () => { if (list.childElementCount) return; try { for (const [who, file, url, by, lic, licUrl] of await (await fetch(new URL('../../data/image-credits.json', import.meta.url))).json()) list.append(h('li', h('b', who), ': ', url ? a(url, file) : file, ', by ', /^https?:/.test(by) ? a(by, by.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) : by, ', ', licUrl ? a(licUrl, lic) : lic)); } catch { list.append(h('li', 'The list did not load. Please try again.')); } }); return box; })(),
    h('p', 'Joey’s photo and your settings stay on this device and in this page only. The game collects nothing.'))));
}

export function pause(app, el) {
  wipe(el, h('div.panel.slim', h('h2', 'Paused'), h('button.big', { onclick: () => app.resume() }, 'Carry on'), app.view?.tape?.length > 1 && h('button.mid', { onclick: () => app.go('replay') }, 'Replay'), app.view?.tape && !app.match.drill && h('button.mid', { onclick: () => app.go('camera') }, 'Free camera'), h('button.mid', { onclick: () => app.go('help', 'pause') }, 'Controls'), h('button.mid', { onclick: () => { app.toggleSound(); app.go('pause'); } }, app.sound.on ? 'Sound on' : 'Sound off'), h('button.mid', { onclick: () => { app.toggleVoice(); app.go('pause'); } }, app.talk.on ? 'Voice on' : 'Voice off'), h('button.mid', { onclick: () => app.quit() }, 'Leave match')));
}

export function result(app, el) {
  if (app.ctx?.render) return app.ctx.render(app, el); // drills and challenges have their own result card (ui/extras.js)
  const m = app.match, [a, b] = app.matchTeams ?? app.teams, st = m.stats, tot = st[0].possession + st[1].possession || 1, w = m.score[0] - m.score[1], pc = Math.round((st[0].possession / tot) * 100);
  const me = app.mySide ?? 0, mw = me ? -w : w, run = app.run ?? app.opts; // mw: the player's side's margin
  const line = (l, f) => { const [x, y] = Array.isArray(f) ? f : [f(st[0]), f(st[1])]; return h('tr', h('td', String(x)), h('th', l), h('td', String(y))); };
  const who = (t, kinds, label) => { // one line a player: Joey 12′ 34′
    const by = new Map(); for (const s of m.scorers) if (s.team === t && kinds.includes(s.kind)) by.set(s.by, [...(by.get(s.by) ?? []), `${s.minute}′`]);
    return by.size ? [h('li.kind', label), ...[...by].map(([i, at]) => h('li', `${app.infoOf(i)?.name ?? 'Team'} ${at.join(' ')}`))] : [];
  };
  const points = (t) => h('ul', who(t, ['try'], 'Tries'), who(t, ['conversion', 'penalty'], 'Goals'), who(t, ['field'], 'Field goals'));
  const title = run.players === 'vs' ? (w > 0 ? 'Player 1 wins' : w < 0 ? 'Player 2 wins' : 'It’s a draw') : (mw > 0 ? 'You win!' : mw < 0 ? `${teamName(me ? a : b)} win` : 'It’s a draw');
  wipe(el, h('div.panel.wide.result', h('h2', title), app.ctx?.title && h('p.note', app.ctx.title), h('div.scroll',
    h('div.score', h('div', badge(a, 60), h('strong', teamName(a))), h('b', `${m.score[0]} – ${m.score[1]}`), h('div', badge(b, 60), h('strong', teamName(b)))),
    xpStrip(app.lastAward), app.resultNote && h('p.note.center', app.resultNote),
    h('div.sum', h('div.goals', points(0), points(1)), h('table.stats', h('tbody', line('Tries', (s) => s.tries), line('Goals', (s) => `${s.goals}/${s.goalAttempts}`), line('Field goals', (s) => s.fieldGoals), line('Possession', [pc + '%', 100 - pc + '%']),
      line('Run metres', (s) => Math.round(s.metres)), line('Line breaks', (s) => s.breaks), line('Tackles', (s) => s.tackles), line('Missed tackles', (s) => s.missed), line('Errors', (s) => s.errors),
      m.rules === 'full' && line('Penalties conceded', (s) => s.penalties), line('Completed sets', (s) => `${s.completed}/${s.sets}`))))),
    h('div.row.end', app.view?.tape?.length > 1 && h('button.mid', { onclick: () => app.go('replay', 'result') }, 'Replay'), app.ctx?.next ? h('button.big', { onclick: () => app.ctx.next() }, 'Continue') : [h('button.mid', { onclick: () => app.go('setup') }, 'Change teams'), h('button.big', { onclick: () => app.play() }, 'Play again')])));
}
