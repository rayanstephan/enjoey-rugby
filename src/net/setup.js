// Room settings, checked before use: they arrive from other devices. Every device builds the same two sides from them.
import { findTeam, pickKits, pickLineup } from '../data/teams.js';
import { DEFAULT_STAR, starPlayer } from '../data/joey.js';
import { createMatch, FORMATS, DIFFICULTY } from '../sim/index.js';
import { GAME } from './protocol.js';
const from = (v, list, other) => (list.includes(v) ? v : other), whole = (v, a, b, other) => (Number.isInteger(v) && v >= a && v <= b ? v : other), colour = (v, other) => (/^#[0-9a-f]{6}$/i.test(v) ? v : other);
export const cleanSettings = (s) => ({ game: GAME, format: from(s?.format, Object.keys(FORMATS).map(Number), 7), rules: from(s?.rules, ['arcade', 'full'], 'arcade'), half: from(s?.half, [60, 120, 240], 120), difficulty: from(s?.difficulty, Object.keys(DIFFICULTY), 'easy'), weather: from(s?.weather, ['fine', 'rain'], 'fine'), ridiculous: s?.ridiculous === true, clubs: [0, 1].map((i) => String(s?.clubs?.[i] ?? '')) });
// Joey plays for the side of whoever made the room, with that person's choices.
export const packStar = (s, plays, level) => (plays ? { n: s.number, h: s.height, z: s.ridiculous ? s.size ?? 100 : 100, r: !!s.ridiculous, f: s.foot, b: s.boots, c: s.cele, skin: s.look.skin, hair: s.look.hair, style: s.look.style, eyes: s.look.eyes, photo: s.look.photo !== false, lv: level } : null);
export function unpackStar(me) {
  const d = DEFAULT_STAR; return starPlayer({ name: 'Joey', number: whole(me.n, 1, 99, d.number), height: whole(me.h, 130, 200, d.height), size: whole(me.z, 60, 310, 100), ridiculous: !!me.r, foot: from(me.f, ['L', 'R'], 'R'), boots: colour(me.b, d.boots), cele: /^[a-z]{3,8}$/.test(me.c) ? me.c : d.cele,
    look: { ...d.look, skin: colour(me.skin, d.look.skin), hair: colour(me.hair, d.look.hair), eyes: colour(me.eyes, d.look.eyes), style: /^[a-z]{3,9}$/.test(me.style) ? me.style : d.look.style, photo: me.photo !== false } }, whole(me.lv, 1, 20, 1));
}
export const makeGo = (settings, host) => ({ ...cleanSettings(settings), seed: Math.floor(Math.random() * 2 ** 31), star: host.me ?? null, side: host.side });
export async function buildMatch(go) {
  const s = cleanSettings(go), teams = await Promise.all(s.clubs.map((c) => findTeam(c))); if (!teams[0] || !teams[1]) throw new Error('Unknown team');
  const lineups = teams.map((t, side) => pickLineup(t, s.format, go.star && go.side === side ? unpackStar(go.star) : null));
  const match = createMatch({ format: s.format, rules: s.rules, weather: s.weather, difficulty: s.difficulty, half: s.half, ridiculous: s.ridiculous, seed: whole(go.seed, 0, 2 ** 31, 1), humans: [], lineups: lineups.map((l) => l.map((p) => ({ id: p.id, ratings: p.ratings, height: p.height, size: p.size, foot: p.foot, star: p.star, pos: p.pos, role: p.role, cele: p.cele }))) });
  return { match, teams, lineups, kits: pickKits(teams[0], teams[1]), settings: s };
}
