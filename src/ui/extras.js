// Skill drills (SPEC 7.7) and comeback challenges (SPEC 7.9): their screens, the match each one starts, and the result card
// that replaces the match table (menus.js result() shows app.ctx.render when a context has one). Registered in main.js.
import { h, wipe } from './dom.js';
import { back, homeButtons, seg } from './menus.js';
import { getProgress, levelNow, recordChallenge, recordDrill } from '../data/progress.js';
import { DRILLS, drillOf, thresholds } from '../data/drills.js';
import { CHALLENGES, CHALLENGE_GOAL, STARS } from '../data/challenges.js';
import { xpStrip } from './progress.js';

homeButtons.push(['Drills', 'drills'], ['Challenges', 'challenges']);
const NS = 'http://www.w3.org/2000/svg';
const MEDAL = { gold: ['#ffd23c', '#8a6a00', 'Gold'], silver: ['#e4eaf7', '#6f7b99', 'Silver'], bronze: ['#e09a5a', '#7a4a1e', 'Bronze'], none: ['rgba(120,145,205,.3)', 'rgba(160,185,235,.45)', 'No medal'] };
const STAR = 'M12 3 L14.6 9 L21 9.3 L16 13.4 L17.8 20 L12 16.4 L6.2 20 L8 13.4 L3 9.3 L9.4 9 Z';
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const svg = (w, hh, vb) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('width', w); s.setAttribute('height', hh); s.setAttribute('aria-hidden', 'true'); return s; };
const shape = (s, tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); s.append(e); return e; };

// A medal drawn small: gold, silver or bronze disc on a blue ribbon; grey when there is none yet.
export function medalIcon(medal, size = 52) {
  const [fill, dark] = MEDAL[medal] ?? MEDAL.none, s = svg(size, size * 1.2, '0 0 40 48');
  shape(s, 'path', { d: 'M9 0 H17 L20 13 L13 13 Z M31 0 H23 L20 13 L27 13 Z', fill: medal === 'none' ? dark : '#2f5fd0' });
  shape(s, 'circle', { cx: 20, cy: 30, r: 16, fill, stroke: dark, 'stroke-width': 2 });
  shape(s, 'circle', { cx: 20, cy: 30, r: 10, fill: 'none', stroke: dark, 'stroke-width': 1.4, opacity: 0.6 });
  return s;
}
// Stars out of three, filled for each one earned.
export function starsIcon(n) {
  return h('span.stars', { role: 'img', 'aria-label': `${n} of 3 stars` }, [0, 1, 2].map((k) => { const s = svg(24, 24, '0 0 24 24'); shape(s, 'path', { d: STAR, fill: k < n ? '#ffd23c' : 'rgba(120,145,205,.25)', stroke: k < n ? '#8a6a00' : 'rgba(160,185,235,.45)', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }); return s; }));
}

// One drill from the top: Joey's team (app.teams[0]) against the computer's, the engine running the rounds. Try again calls this again.
export function startDrill(app, kind) {
  const d = drillOf(kind), ctx = { kind: 'drill', title: d.name, back: 'drills', next: () => app.go('drills'), render: drillResult };
  ctx.onResult = (m) => {
    const r = recordDrill(kind, m.drill.score, m.drill.of);
    ctx.info = { ...r, kind, score: m.drill.score, of: m.drill.of };
    if (r.levelUp) { app.freshStar(); app.dress(); }
  };
  app.playWith({ opts: { format: 7, rules: 'arcade', players: 1, replays: false, extra: { drill: kind } }, ctx });
}

// One challenge: the engine starts from the set-up play-the-ball; the result decides success by the goal, stars by difficulty.
export function startChallenge(app, ch, level) {
  const s = ch.setup, ctx = { kind: 'challenge', title: ch.name, back: 'challenges', next: () => app.go('challenges'), render: challengeResult };
  ctx.onResult = (m) => {
    const [a, b] = m.score, won = CHALLENGE_GOAL[ch.goal].ok(a, b), stars = won ? STARS[level] : 0;
    const r = recordChallenge(ch.id, stars, CHALLENGES.map((c) => c.id));
    ctx.info = { ...r, id: ch.id, won, stars, level, score: [a, b], note: won ? `Challenge complete! ${stars} star${stars > 1 ? 's' : ''}` : `Not this time: you needed ${CHALLENGE_GOAL[ch.goal].need}.` };
    if (r.levelUp) { app.freshStar(); app.dress(); }
  };
  app.playWith({ opts: { format: s.format, rules: s.rules, half: s.half, difficulty: level, players: 1, extra: { scenario: s.scenario } }, ctx });
}

// The result card for a drill: the score, the medal, New best!, the XP, and the buttons.
function drillResult(app, el) {
  const i = app.ctx.info, d = drillOf(i.kind), t = thresholds(i.of), want = i.medal === 'none' ? 'bronze' : i.medal === 'bronze' ? 'silver' : 'gold';
  wipe(el, h('div.panel.endcard', h('h2', `${d.name}: ${i.score} of ${i.of}`), medalIcon(i.medal, 96),
    h('strong.medalname', i.medal === 'none' ? 'No medal this time' : `${MEDAL[i.medal][2]} medal`),
    i.up && h('p.newbest', 'New best!'),
    i.medal !== 'gold' && h('p.note', `${cap(want)} needs ${t[want]} of ${i.of}.`),
    i.xp > 0 && h('p.xpgain', `+${i.xp} XP`),
    i.levelUp && h('p.lvlup', `Level up! Level ${levelNow()}`),
    i.badge && h('p.note', 'New badge: Drill master'),
    h('div.row.center', h('button.big', { onclick: () => startDrill(app, i.kind) }, 'Try again'), h('button.mid', { onclick: () => app.go('drills') }, 'Back to drills'))));
}

// The result card for a challenge: won or not, the stars, the score, the note, Joey's XP from the match.
function challengeResult(app, el) {
  const c = app.ctx, i = c.info, ch = CHALLENGES.find((x) => x.id === i.id);
  wipe(el, h('div.panel.endcard', h('h2', i.won ? 'Challenge complete!' : 'Not this time'), h('p.note', c.title),
    h('strong.scoreline', `${i.score[0]} – ${i.score[1]}`),
    i.won ? starsIcon(i.stars) : h('p.note', ''),
    h('p.note.center', i.note),
    xpStrip(app.lastAward),
    i.xp > 0 && h('p.xpgain', `+${i.xp} XP for new stars`),
    i.levelUp && h('p.lvlup', `Level up! Level ${levelNow()}`),
    i.badge && h('p.note', 'New badge: Comeback king'),
    h('div.row.center', h('button.big', { onclick: () => startChallenge(app, ch, i.level) }, 'Try again'), h('button.mid', { onclick: () => app.go('challenges') }, 'Back to challenges'))));
}

// The Drills screen: four cards, each with its best medal and a Start button.
export function drills(app, el) {
  const p = getProgress();
  const card = (d) => {
    const medal = p.medals[d.kind] ?? 'none', t = thresholds(d.of);
    return h('div.dcard', medalIcon(medal, 52), h('div.dtext', h('strong', d.name), h('small', d.blurb), h(medal === 'none' ? 'small' : 'small.best', medal === 'none' ? 'No medal yet' : `Best: ${MEDAL[medal][2]}`), h('small.need', `Gold ${t.gold} of ${d.of}, silver ${t.silver}, bronze ${t.bronze}`)),
      h('button.mid', { onclick: () => startDrill(app, d.kind) }, 'Start'));
  };
  wipe(el, h('div.panel.wide', h('header', back(app, 'home'), h('h2', 'Drills')),
    h('div.scroll', h('p.note', 'Practise one part of the game with no clock. Each drill keeps its best medal. The first time you reach each medal, Joey earns XP: bronze 30, silver 60, gold 100.'),
      h('div.dgrid', DRILLS.map(card)))));
}

// The difficulty chosen on this screen (easy at first) sets how hard the game is and how many stars a win is worth.
let level = 'easy';
export function challenges(app, el) {
  const p = getProgress(), done = CHALLENGES.filter((c) => (p.challenges[c.id] ?? 0) >= 1).length, n = STARS[level];
  const card = (c) => h('div.ccard', h('div.ctext', h('strong', c.name), h('small', c.blurb), h('small.tag', `${cap(level)}: a win is ${n} star${n > 1 ? 's' : ''}`), starsIcon(p.challenges[c.id] ?? 0)),
    h('button.mid', { onclick: () => startChallenge(app, c, level) }, 'Start'));
  wipe(el, h('div.panel.wide', h('header', back(app, 'home'), h('h2', 'Challenges')),
    h('div.scroll', seg('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], level, (v) => { level = v; challenges(app, el); }),
      h('p.note', `${done} of ${CHALLENGES.length} complete. Stars are kept: a better result is kept, a worse one never lowers it.`),
      h('div.clist', CHALLENGES.map(card)))));
}

// Screens for main.js to register (go('drills') and so on).
export const extraScreens = { drills, challenges };
