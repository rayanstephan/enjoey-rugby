// Loads teams and turns a squad entry into a player the match and the renderer can use.
// The facts live in /data/*.json. This file only fills the gaps (ratings, looks, line-ups).
import { FORMATIONS } from '../sim/index.js';

const url = (f) => new URL('../../data/' + f, import.meta.url);
const cache = {};
const get = (f) => (cache[f] ??= fetch(url(f)).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); })
  .catch((e) => { delete cache[f]; throw e; }));

export const loadIndex = () => get('index.json');
export async function loadLeague(id) {
  const league = await get(`leagues/${id}.json`);
  if (!league.ready) {
    for (const t of league.teams) { t.league = league.id; t.strength ??= 75; t.squad = t.squad.map((p) => ({ ...finish(p, t), team: t.id })); }
    league.ready = true;
  }
  return league;
}
export async function loadTeam(leagueId, teamId) {
  const l = await loadLeague(leagueId);
  return l.teams.find((t) => t.id === teamId);
}
// Find a team without knowing its league.
export async function findTeam(teamId) {
  const ix = await loadIndex();
  for (const l of ix.leagues) { const t = (await loadLeague(l.id)).teams.find((x) => x.id === teamId); if (t) return t; }
  return null;
}

// The team's name for a card or a banner: the full one if it fits, else the nickname, else three letters.
export const teamName = (t, max = 22) => [max < 22 && t.league === 'nrl' ? t.nick : t.name, t.nick, t.short].find((n) => n && n.length <= max) ?? t.short;

// Same player, same made-up numbers, every time.
export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export const SKINS = ['#f3d3bd', '#eac0a2', '#dcaa86', '#c68f69', '#a87250', '#86553a', '#663e2a', '#4a2c1f'];
const STYLES = ['short', 'short', 'fade', 'fade', 'buzz', 'curly', 'long', 'braids', 'bald'];

const SHAPE = { // how each kind of player differs from their overall, and their usual height in cm
  FB: { pac: 5, str: -8, tac: -6, han: 4, pas: -1, kic: -14, agi: 5, cm: 183 },
  WG: { pac: 7, str: -5, tac: -9, han: 0, pas: -14, kic: -22, agi: 4, cm: 185 },
  CE: { pac: 4, str: 0, tac: -2, han: 1, pas: -6, kic: -24, agi: 2, cm: 187 },
  FE: { pac: 0, str: -11, tac: -7, han: 3, pas: 5, kic: 2, agi: 4, cm: 182 },
  HB: { pac: -1, str: -15, tac: -9, han: 3, pas: 6, kic: 5, agi: 3, cm: 178 },
  PR: { pac: -15, str: 7, tac: 2, han: -5, pas: -16, kic: -48, agi: -17, cm: 191 },
  HK: { pac: -3, str: -5, tac: 5, han: 2, pas: 5, kic: -12, agi: 1, cm: 179 },
  SR: { pac: -4, str: 4, tac: 3, han: -1, pas: -10, kic: -38, agi: -6, cm: 188 },
  LK: { pac: -7, str: 4, tac: 5, han: 0, pas: -2, kic: -30, agi: -5, cm: 186 },
};
export function makeRatings(overall, role, key) {
  const s = SHAPE[role] ?? SHAPE.SR, r = {};
  for (const k of ['pac', 'str', 'tac', 'han', 'pas', 'kic', 'agi']) r[k] = Math.round(Math.min(97, Math.max(25, overall + s[k] + (hash(key + k) - 0.5) * 8)));
  return r;
}

function finish(p, t) {
  const key = p.name + t.id;
  const overall = p.ovr ?? Math.round(t.strength - 3 + hash(key) * 6 - (p.n > 17 ? 5 : p.n > 13 ? 2 : 0));
  const skin = 1 + Math.floor(hash(key + 'skin') * 8);
  const look = {
    skin: SKINS[skin - 1],
    hair: skin > 4 ? '#120e0c' : ['#1f1510', '#2c1d14', '#4a3322', '#8a6840'][Math.floor(hash(key + 'hair') * 4)],
    style: STYLES[Math.floor(hash(key + 'style') * STYLES.length)],
    beard: Math.max(0, hash(key + 'beard') - 0.45),
    eyes: skin < 3 && hash(key + 'eyes') < 0.4 ? '#5b7f95' : '#3b2415',
    face: hash(key + 'face'),
  };
  return {
    id: `${t.id}-${p.n}-${p.name}`, n: p.n, name: p.name, shirt: p.shirt, pos: p.pos, role: p.role,
    height: p.height ?? (SHAPE[p.role] ?? SHAPE.SR).cm - 5 + Math.round(hash(key + 'h') * 10), foot: p.foot ?? 'R',
    overall, ratings: makeRatings(overall, p.role, key), look,
  };
}

// Best seven, nine or thirteen for the formation, with Joey given a half's jersey if he plays.
const NEAR = { FB: 'WG CE', WG: 'CE FB', CE: 'WG SR FB', FE: 'HB FB', HB: 'FE HK', PR: 'LK SR', HK: 'HB LK', SR: 'LK PR CE', LK: 'SR PR' };
const FILL = ['HB', 'FE', 'HK', 'FB', 'PR', 'LK', 'SR', 'CE', 'WG']; // the hardest jobs to cover are filled first
export function pickLineup(team, format, star = null) {
  const slots = FORMATIONS[format], left = [...team.squad].sort((a, b) => b.overall - a.overall);
  // The right position counts most, then a neighbouring one, then backs with backs and forwards with forwards. The usual starter wins a close call.
  const fits = (p, s) => p.overall + (p.role === s.role ? 60 + (p.n === s.num ? 3 : 0) : NEAR[s.role]?.includes(p.role) ? 34 : 0) + (p.pos === s.pos ? 14 : 0);
  const line = slots.map(() => null);
  if (star) line[Math.max(0, ['FE', 'HB'].map((r) => slots.findIndex((s) => s.role === r)).find((i) => i >= 0) ?? 0)] = star;
  const order = slots.map((s, i) => i).sort((a, b) => FILL.indexOf(slots[a].role) - FILL.indexOf(slots[b].role));
  for (const i of order) {
    if (line[i]) continue;
    let bi = 0;
    left.forEach((p, k) => { if (fits(p, slots[i]) > fits(left[bi], slots[i])) bi = k; });
    line[i] = left.splice(bi, 1)[0];
  }
  return line;
}

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const colourGap = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot((x[0] - y[0]) * 0.8, x[1] - y[1], (x[2] - y[2]) * 0.7); };
// Away side changes shirt when the two would be hard to tell apart.
export function pickKits(home, away) {
  const h = home.kits.home;
  const mean = (k) => (['hoops', 'stripes', 'half'].includes(k.pattern) ? [k.shirt, k.shirt2] : [k.shirt]); // a chevron, sash or band leaves the shirt one colour from afar
  const gap = (k) => Math.min(...mean(h).flatMap((a) => mean(k).map((b) => colourGap(a, b))));
  const own = away.kits.home, alt = away.kits.away;
  if (gap(own) > 105) return [h, own];
  if (gap(alt) >= gap(own)) return [h, alt];
  return [h, own];
}
