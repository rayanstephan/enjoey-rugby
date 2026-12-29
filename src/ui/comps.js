// Competition screens (SPEC 7.2): Competitions, pick your team, the settings for the whole competition, the hub with the next
// fixture and tables, and the trophy. Registered in main.js; the home screen gets its button from homeButtons here.
import { h, wipe } from './dom.js';
import { badge } from './badge.js';
import { loadLeague, teamName } from '../data/teams.js';
import { COMPS, loadComp, liveComp, clearComp, newComp, compTeams, table, nextUser, recordUser, simUser, stageLabel, gameNote } from '../data/comp.js';
import { back, seg, homeButtons } from './menus.js';

homeButtons.push(['Competitions', 'comps']);
const NS = 'http://www.w3.org/2000/svg';
const STYLE = { arcade: 'Turbo, big hits, no penalties.', full: 'Real rugby league: knock-ons, offside, scrums, sin bin, golden point.' };

// The World Cup trophy, drawn in gold when it is won, grey when it is not.
function cup(won) {
  const s = document.createElementNS(NS, 'svg'), gold = won ? '#ffd23c' : '#7d8aab', dark = won ? '#8a6a00' : '#4f5a78';
  s.setAttribute('viewBox', '0 0 120 130'); s.setAttribute('width', 130); s.setAttribute('aria-hidden', 'true');
  const add = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); s.append(e); };
  add('path', { d: 'M28 22 H12 C12 48 20 56 34 58 M92 22 H108 C108 48 100 56 86 58', fill: 'none', stroke: gold, 'stroke-width': 6, 'stroke-linecap': 'round' });
  add('path', { d: 'M28 12 H92 V48 C92 80 76 92 60 92 C44 92 28 80 28 48 Z', fill: gold, stroke: dark, 'stroke-width': 2 });
  add('path', { d: 'M60 26 L63.5 34 L72 35 L65.5 40.5 L67.5 49 L60 44.5 L52.5 49 L54.5 40.5 L48 35 L56.5 34 Z', fill: dark });
  add('rect', { x: 54, y: 92, width: 12, height: 18, fill: gold });
  add('rect', { x: 38, y: 108, width: 44, height: 12, rx: 3, fill: dark });
  return s;
}

export function comps(app, el, arg) {
  const live = liveComp(), asking = arg === 'ask';
  const liveBox = live && h('div.livebox', h('p', `In progress: ${COMPS[live.kind].title}`),
    h('div.row', h('button.big', { onclick: () => app.go('comp') }, 'Continue'),
      asking ? [h('p.note', 'Are you sure? The competition in progress will be lost.'), h('button.mid', { onclick: () => { clearComp(); app.go('comps'); } }, 'Yes, start new'), h('button.small', { onclick: () => app.go('comps') }, 'Keep it')]
        : h('button.mid', { onclick: () => app.go('comps', 'ask') }, 'Start new')));
  const card = (kind) => h('button.comp-card', { onclick: () => (live ? app.go('comps', 'ask') : app.go('compTeam', kind)) }, h('strong', COMPS[kind].title), h('small', COMPS[kind].blurb));
  wipe(el, h('div.panel.wide', h('header', back(app, 'home'), h('h2', 'Competitions')),
    h('div.scroll', liveBox, h('div.compcards', ['origin', 'worldcup', 'nrl'].map(card)), h('p.note', 'One competition at a time. Your games are yours to play; the other games are simulated from team strength.'))));
}

// Pick your team (the grid of badges, like the teams screen).
export async function compTeam(app, el, kind) {
  const spec = COMPS[kind], l = await loadLeague(spec.league);
  const list = spec.ids ? spec.ids.map((id) => l.teams.find((t) => t.id === id)) : [...l.teams].sort((a, b) => a.name.localeCompare(b.name));
  const cell = (t) => h('button.club', { onclick: () => app.go('compSetup', { kind, mine: t.id, name: t.name }) }, badge(t, 50), h('span', t.name));
  wipe(el, h('div.panel.wide', h('header', back(app, 'comps'), h('h2', `${spec.title}: choose your team`)), h('div.grid', list.map(cell))));
}

// The settings for the whole competition, then Start.
export function compSetup(app, el, arg) {
  const { kind, mine, name } = arg, o = { rules: app.opts.rules, difficulty: app.opts.difficulty, format: app.opts.format, half: app.opts.half };
  const about = h('p.note.about', { role: 'status' }, STYLE[o.rules]);
  const sides = seg('Players a side', [[7, '7'], [9, '9'], [13, '13']], o.format, (v) => { o.format = v; });
  wipe(el, h('div.panel.new', h('header', h('button.back', { onclick: () => app.go('compTeam', kind), 'aria-label': 'Back' }, '‹'), h('h2', COMPS[kind].title)),
    h('p.note', `Your team: ${name}`),
    h('div.choices', seg('Style', [['arcade', 'Arcade'], ['full', 'Full rules']], o.rules, (v) => { o.rules = v; o.format = v === 'full' ? 13 : 7; sides.redraw(o.format); about.textContent = STYLE[v]; }), about,
      seg('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], o.difficulty, (v) => { o.difficulty = v; }),
      sides,
      seg('Match length', [[60, '2 min'], [120, '4 min'], [240, '8 min']], o.half, (v) => { o.half = v; })),
    h('div.row.end', h('button.big', { onclick: async (e) => { e.currentTarget.disabled = true; await newComp(kind, mine, o); app.go('comp'); } }, 'Start'))));
}

// The hub: the next fixture, the tables or the series, and recent results.
export async function comp(app, el, note) {
  const c = loadComp(); if (!c) return app.go('comps');
  const teams = await compTeams(c), byId = Object.fromEntries(teams.map((t) => [t.id, t])), name = (id) => teamName(byId[id], 16);
  const play = (g) => app.playWith({
    teams: [byId[g.a], byId[g.b]],
    opts: { ...c.opts, players: 1, side: g.a === c.mine ? 0 : 1, star: app.opts.star, replays: app.opts.replays, weather: app.opts.weather },
    ctx: { kind: 'comp', title: `${COMPS[c.kind].title}: ${g.stage}`, back: 'comp', next: () => app.go(loadComp()?.done ? 'trophy' : 'comp'), onResult: (m) => recordUser(g.id, m.score[0], m.score[1], m.stats[0].tries, m.stats[1].tries, name) },
  });
  const g = nextUser(c);
  const fixture = g ? h('div.fixture', h('small', g.stage),
    h('div.versus', h('div.fx', badge(byId[g.a], 64), h('strong', teamName(byId[g.a])), h('small', 'Home')), h('i', 'v'), h('div.fx', badge(byId[g.b], 64), h('strong', teamName(byId[g.b])), h('small', 'Away'))),
    h('div.row.center', h('button.big', { onclick: () => play(g) }, 'Play match'), h('button.small', { onclick: () => app.go('comp', simUser(g.id, name) ?? 'Simulated.') }, 'Simulate'))) : null;
  const rows = (group) => table(c, group).map((r, i) => h('tr' + (r.id === c.mine ? '.me' : ''), h('td', String(i + 1)), h('th', name(r.id)), ...[r.P, r.W, r.D, r.L, r.F, r.A, r.Diff > 0 ? '+' + r.Diff : r.Diff, r.Pts].map((v) => h('td', String(v)))));
  const tbl = (title, group) => h('div.tablewrap', h('h3', title), h('div.tscroll', h('table.ladder', h('thead', h('tr', ...['#', 'Team', 'P', 'W', 'D', 'L', 'F', 'A', 'Diff', 'Pts'].map((t) => h('th', t)))), h('tbody', rows(group)))));
  const series = c.kind === 'origin' && (() => { const w = (id) => c.games.filter((x) => x.played && x.win === id).length; return h('p.series', `${name(c.teams[0])} ${w(c.teams[0])} – ${w(c.teams[1])} ${name(c.teams[1])}`); })();
  const recent = c.games.filter((x) => x.played).sort((x, y) => y.order - x.order).slice(0, 6);
  wipe(el, h('div.panel.wide', h('header', back(app, 'comps'), h('h2', COMPS[c.kind].title)),
    h('div.scroll', h('p.note', stageLabel(c)), note && h('p.note', note), c.done && h('button.big', { onclick: () => app.go('trophy') }, 'See the trophy'),
      fixture, series,
      c.kind === 'nrl' && tbl('Ladder', 'ladder'), c.kind === 'worldcup' && tbl('Pool A', 'A'), c.kind === 'worldcup' && tbl('Pool B', 'B'),
      h('div.recent', h('h3', 'Results'), recent.length ? h('ul.rules', recent.map((x) => h('li', `${x.stage}: ${name(x.a)} ${x.sa} – ${x.sb} ${name(x.b)}`, gameNote(c, x, name) ? ` (${gameNote(c, x, name)})` : ''))) : h('p.note', 'No results yet.')))));
}

// What the trophy says, honestly: the title, and what happened if the player did not win.
function verdict(c, name) {
  const mine = c.mine, won = c.champ === mine, played = (stage) => c.games.some((x) => x.stage === stage && x.played && (x.a === mine || x.b === mine));
  if (c.kind === 'origin') return c.shared ? ['Series shared', 'Level after three games, so the shield is shared.'] : won ? ['Series winners!', 'Two wins in the series. The shield is yours.'] : ['Series lost', `${name(c.champ)} took the shield.`];
  if (won) return c.kind === 'nrl' ? ['Premiers!', 'You won the grand final.'] : ['World champions!', 'You won the final.'];
  if (c.kind === 'worldcup') {
    if (played('Final')) return ['Runners-up', `${name(c.champ)} won the final.`];
    return played('Semi-final') ? ['Out in the semi-finals', `${name(c.champ)} are the world champions.`] : ['Out in the pool stage', `${name(c.champ)} are the world champions.`];
  }
  if (played('Grand final')) return ['Runners-up', `${name(c.champ)} won the grand final.`];
  if (played('Semi-final')) return ['Out in the semi-finals', `${name(c.champ)} are the premiers.`];
  if (played('Quarter-final')) return ['Out in the quarter-finals', `${name(c.champ)} are the premiers.`];
  return ['Missed the eight', `${name(c.champ)} are the premiers.`];
}

export async function trophy(app, el) {
  const c = loadComp(); if (!c) return app.go('comps'); if (!c.done) return app.go('comp');
  const teams = await compTeams(c), byId = Object.fromEntries(teams.map((t) => [t.id, t])), name = (id) => teamName(byId[id], 16);
  const [title, detail] = verdict(c, name), won = c.champ === c.mine;
  wipe(el, h('div.panel.slim.trophy', cup(won), h('h2', title), h('p.note', detail), h('p.note', COMPS[c.kind].title),
    h('div.row.center', h('button.big', { onclick: () => app.go('home') }, 'Home'), h('button.mid', { onclick: () => app.go('comps') }, 'Competitions'))));
}

// Screens for main.js to register (go('comps') and so on).
export const compScreens = { comps, compTeam, compSetup, comp, trophy };
