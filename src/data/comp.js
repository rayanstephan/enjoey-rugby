// Competitions (SPEC 7.2): the Origin series, the World Cup and the NRL season. One in progress at a time, saved as
// enjoey.comp.v1. Games the player does not play are simulated from team strength with a seeded generator, so a
// reload shows the same results. Everything here works without storage (the copy is kept for the visit).
import { loadLeague, hash } from './teams.js';
import { grantBadge } from './progress.js';

const KEY = 'enjoey.comp.v1';
export const COMPS = {
  origin: { title: 'Origin series', league: 'rep', ids: ['nsw-blues', 'qld-maroons'], blurb: 'Best of three. NSW Blues v Queensland Maroons.', cup: 'origin' },
  worldcup: { title: 'World Cup', league: 'international', ids: ['australia', 'new-zealand', 'england', 'samoa', 'tonga', 'fiji', 'papua-new-guinea', 'lebanon', 'cook-islands', 'france'], blurb: 'Two pools of five, then semi-finals and the final.', cup: 'world-cup' },
  nrl: { title: 'NRL season', league: 'nrl', ids: null, blurb: 'Every club once, then the top eight in the finals.', cup: 'premiers' },
};

// --- storage
let cur;
function read() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1 && Array.isArray(s.games)) return s; } catch { /* storage off, or first visit */ } return null; }
export const loadComp = () => (cur === undefined ? (cur = read()) : cur);
export const liveComp = () => { const c = loadComp(); return c && !c.done ? c : null; }; // the one in progress, if any
export function saveComp(c) { cur = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* fine without storage */ } }
export function clearComp() { cur = null; try { localStorage.removeItem(KEY); } catch { /* fine without storage */ } }

// The teams of a competition as league objects (kits, badges, names), in the competition's order.
export async function compTeams(c) { const l = await loadLeague(COMPS[c.kind].league); return c.teams.map((id) => l.teams.find((t) => t.id === id)); }

// --- seeded simulation: tries follow strength, conversions and penalty goals add the rest (rugby league-like scores)
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const poisson = (lam, r) => { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; };
function side(s, opp, r) {
  const tries = Math.min(8, Math.max(2, poisson(Math.min(5.5, Math.max(1.2, 3.2 + (s - opp) * 0.08)), r)));
  let conv = 0; for (let i = 0; i < tries; i++) if (r() < 0.75) conv++;
  const pens = (r() < 0.5 ? 1 : 0) + (r() < 0.5 ? 1 : 0); // penalty goals: 0 to 2
  return { tries, pts: 4 * tries + 2 * conv + 2 * pens };
}

// --- games
const game = (c, g) => { c.games.push({ played: false, skipped: false, ko: false, group: null, sa: null, sb: null, win: null, how: null, order: 0, ...g, user: g.a === c.mine || g.b === c.mine }); };
const FINAL = (c) => (c.kind === 'nrl' ? 'Grand final' : 'Final');

// Result of a game. Knockout games level at full time: the side with more tries wins (played by the player), else the home side
// (a = home). A simulated knockout game level at full time goes to the stronger side, with a little luck.
function record(c, g, pa, pb, ta, tb, luck) {
  Object.assign(g, { sa: pa, sb: pb, played: true, order: ++c.order, how: null, win: pa > pb ? g.a : pb > pa ? g.b : null });
  if (!g.win && g.ko) {
    if (luck) {
      const strong = c.str[g.a] >= c.str[g.b] ? g.a : g.b, weak = strong === g.a ? g.b : g.a, p = Math.min(0.85, 0.6 + Math.abs(c.str[g.a] - c.str[g.b]) * 0.02);
      g.win = luck() < p ? strong : weak; g.how = 'luck';
    } else if (ta !== tb) { g.win = ta > tb ? g.a : g.b; g.how = 'tries'; } else { g.win = g.a; g.how = 'home'; }
  }
  return g;
}
function simGame(c, g) {
  const r = mulberry(Math.floor(hash(c.seed + ':' + g.id) * 2 ** 31)), A = side(c.str[g.a], c.str[g.b], r), B = side(c.str[g.b], c.str[g.a], r);
  record(c, g, A.pts, B.pts, A.tries, B.tries, r);
}

// Table rows for a group: 'A' or 'B' (World Cup pools), 'ladder' (NRL). Sorted: points, difference, points for.
export function table(c, group) {
  const rows = new Map(), row = (id) => { if (!rows.has(id)) rows.set(id, { id, P: 0, W: 0, D: 0, L: 0, F: 0, A: 0, Pts: 0 }); return rows.get(id); };
  const add = (t, f, a) => { t.P++; t.F += f; t.A += a; if (f > a) { t.W++; t.Pts += 2; } else if (f === a) { t.D++; t.Pts += 1; } else t.L++; };
  for (const g of c.games.filter((x) => x.group === group)) { row(g.a); row(g.b); if (g.played) { add(row(g.a), g.sa, g.sb); add(row(g.b), g.sb, g.sa); } }
  return [...rows.values()].map((t) => ({ ...t, Diff: t.F - t.A })).sort((p, q) => q.Pts - p.Pts || q.Diff - p.Diff || q.F - p.F || c.str[q.id] - c.str[p.id]);
}

// --- moving the competition on
// Creates the next stage (World Cup semis and final, NRL finals) once the one before is complete. Returns false when nothing is due.
function nextStage(c) {
  const of = (stage) => c.games.filter((g) => g.stage === stage), all = (stage) => of(stage).length > 0 && of(stage).every((g) => g.played);
  const winners = (stage) => of(stage).map((g) => g.win);
  if (c.kind === 'worldcup') {
    if (!of('Semi-final').length) {
      if (!c.games.filter((g) => g.group).every((g) => g.played)) return false;
      const A = table(c, 'A'), B = table(c, 'B');
      game(c, { id: 'SF1', round: 6, stage: 'Semi-final', ko: true, a: A[0].id, b: B[1].id });
      game(c, { id: 'SF2', round: 6, stage: 'Semi-final', ko: true, a: B[0].id, b: A[1].id });
      return true;
    }
    if (!of('Final').length && all('Semi-final')) { const w = winners('Semi-final'); game(c, { id: 'F', round: 7, stage: 'Final', ko: true, a: w[0], b: w[1] }); return true; }
  } else if (c.kind === 'nrl') {
    if (!of('Quarter-final').length) {
      if (!c.games.filter((g) => g.group === 'ladder').every((g) => g.played)) return false;
      const t = table(c, 'ladder').map((r) => r.id);
      [[0, 7], [1, 6], [2, 5], [3, 4]].forEach(([x, y], i) => game(c, { id: 'QF' + (i + 1), round: 18, stage: 'Quarter-final', ko: true, a: t[x], b: t[y] }));
      return true;
    }
    if (!of('Semi-final').length && all('Quarter-final')) {
      const w = winners('Quarter-final'); // 1 v 8 meets 4 v 5, 2 v 7 meets 3 v 6
      game(c, { id: 'SF1', round: 19, stage: 'Semi-final', ko: true, a: w[0], b: w[3] });
      game(c, { id: 'SF2', round: 19, stage: 'Semi-final', ko: true, a: w[1], b: w[2] });
      return true;
    }
    if (!of(FINAL(c)).length && all('Semi-final')) { const w = winners('Semi-final'); game(c, { id: 'GF', round: 20, stage: FINAL(c), ko: true, a: w[0], b: w[1] }); return true; }
  }
  if (all(FINAL(c))) { c.done = true; c.champ = of(FINAL(c))[0].win; return true; }
  return false;
}

// Origin: two wins take the shield; a drawn game counts for nobody; level after three games is shared.
function originSettle(c) {
  const [x, y] = c.teams, wins = (id) => c.games.filter((g) => g.played && g.win === id).length, wx = wins(x), wy = wins(y);
  if (wx >= 2 || wy >= 2) { for (const g of c.games) if (!g.played) g.skipped = true; c.done = true; c.champ = wx >= 2 ? x : y; }
  else if (c.games.filter((g) => g.played).length === 3) { c.done = true; if (wx === wy) c.shared = true; else c.champ = wx > wy ? x : y; }
}

// Plays on everything that is not the player's game: every other game due before the player's next one is simulated,
// then the next stage is made, until the player has a game to play (or the competition is over).
export function settle(c) {
  if (c.kind === 'origin') originSettle(c);
  else for (let guard = 0; guard < 40 && !c.done; guard++) {
    const pend = c.games.filter((g) => !g.played && !g.skipped);
    if (!pend.length) { if (!nextStage(c)) break; continue; }
    const mine = pend.filter((g) => g.user).map((g) => g.round), limit = mine.length ? Math.min(...mine) : Infinity;
    const due = pend.filter((g) => !g.user && g.round < limit);
    if (!due.length) break;
    for (const g of due) simGame(c, g);
  }
  if (c.done && c.champ === c.mine) grantBadge(COMPS[c.kind].cup); // Origin, World Cup or premiers badge
}

// The player's next game (the first one not yet played), or null.
export const nextUser = (c) => c.games.filter((g) => g.user && !g.played && !g.skipped).sort((x, y) => x.round - y.round)[0] ?? null;
// A label for where the competition is: the stage of the next game still to play.
export function stageLabel(c) {
  if (c.done) return 'Finished';
  const g = c.games.filter((x) => !x.played && !x.skipped).sort((x, y) => x.round - y.round)[0];
  if (!g) return 'Finished';
  return c.kind === 'origin' ? `${g.stage} of 3` : c.kind === 'nrl' && g.stage.startsWith('Round') ? `${g.stage} of 17` : g.stage;
}

// Creates a competition for the player's team and plays it up to the player's first game.
export async function newComp(kind, mine, opts) {
  const spec = COMPS[kind], l = await loadLeague(spec.league), ids = spec.ids ?? l.teams.map((t) => t.id);
  const str = Object.fromEntries(ids.map((id) => [id, l.teams.find((t) => t.id === id).strength]));
  const c = { v: 1, kind, mine, opts, seed: (Math.random() * 2 ** 31) | 0, teams: ids, str, games: [], order: 0, done: false, champ: null, shared: false };
  if (kind === 'origin') {
    const other = ids.find((x) => x !== mine);
    [1, 2, 3].forEach((n) => game(c, { id: 'O' + n, round: n, stage: 'Game ' + n, a: n === 2 ? other : mine, b: n === 2 ? mine : other }));
  } else if (kind === 'worldcup') {
    const pools = { A: [], B: [] }; // snake order by strength: 1A 2B 3B 4A 5A 6B 7B 8A 9A 10B
    [...ids].sort((x, y) => str[y] - str[x]).forEach((id, i) => pools[(Math.floor(i / 2) % 2 === 0) === (i % 2 === 0) ? 'A' : 'B'].push(id));
    for (const P of ['A', 'B']) { // circle method: five rounds, each team plays the other four once
      let arr = [...pools[P], null];
      for (let r = 0; r < 5; r++) {
        for (let k = 0; k < 3; k++) if (arr[k] && arr[5 - k]) game(c, { id: `${P}${r + 1}-${arr[k]}-${arr[5 - k]}`, round: r + 1, stage: 'Pool ' + P, group: P, a: arr[k], b: arr[5 - k] });
        arr = [arr[0], arr[5], ...arr.slice(1, 5)];
      }
    }
  } else {
    // 17 clubs: 17 rounds, one bye each. The player's bye goes last, so the player's games are rounds 1 to 16.
    let arr = [...ids, null]; const rounds = [];
    for (let r = 0; r < 17; r++) { const pairs = []; for (let k = 0; k < 9; k++) pairs.push([arr[k], arr[17 - k]]); rounds.push(pairs.filter(([x, y]) => x && y)); arr = [arr[0], arr[17], ...arr.slice(1, 17)]; }
    const bye = rounds.findIndex((ps) => !ps.some(([x, y]) => x === mine || y === mine));
    rounds.push(...rounds.splice(bye, 1));
    let k = 0; // the player's games alternate home and away
    rounds.forEach((ps, r) => ps.forEach(([x, y]) => {
      let a = x, b = y;
      if (x === mine || y === mine) { const other = x === mine ? y : x, home = k++ % 2 === 0; a = home ? mine : other; b = home ? other : mine; }
      game(c, { id: `R${r + 1}-${x}-${y}`, round: r + 1, stage: 'Round ' + (r + 1), group: 'ladder', a, b });
    }));
  }
  settle(c); saveComp(c);
  return c;
}

// Records the result of the player's game (from the match) and plays on. Returns a note for the result screen, or null.
export function recordUser(gameId, pa, pb, ta, tb, name) {
  const c = loadComp(), g = c?.games.find((x) => x.id === gameId);
  if (!g || g.played) return null;
  record(c, g, pa, pb, ta, tb, null); settle(c); saveComp(c);
  return gameNote(c, g, name);
}
// The player's game, simulated from the two strengths.
export function simUser(gameId, name) {
  const c = loadComp(), g = c?.games.find((x) => x.id === gameId);
  if (!g || g.played) return null;
  simGame(c, g); settle(c); saveComp(c);
  return gameNote(c, g, name);
}
// What decided a game, in words: a drawn game, a tie-break on tries, or the home side.
export function gameNote(c, g, name = (id) => id) {
  if (g.how === 'tries') return `Level at full time: ${name(g.win)} win on tries.`;
  if (g.how === 'home') return 'Level at full time: the home side goes through.';
  if (g.how === 'luck') return `Level at full time: ${name(g.win)} go through.`;
  if (g.played && !g.win) return c.kind === 'origin' ? 'A drawn game counts for nobody.' : 'Drawn.';
  return null;
}
