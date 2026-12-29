// Joey's experience, levels and badges (SPEC 7.4). Saved on this device as enjoey.progress.v1. Without storage it still
// works for the page's visit (the copy is kept in memory).
import { DRILLS, MEDALS, MEDAL_XP, medalFor } from './drills.js';
const KEY = 'enjoey.progress.v1';
export const CHALLENGE_XP = 60; // per new star
export const MAX_LEVEL = 20;

// The badges: id, name, how to earn it, and the icon drawn in ui/progress.js. Competition badges are granted by comp.js.
export const BADGES = [
  { id: 'first-try', name: 'First try', how: 'Score your first try', icon: 'ball' },
  { id: 'hat-trick', name: 'Hat-trick', how: 'Three tries in one match', icon: 'star' },
  { id: 'sharp-shooter', name: 'Sharp shooter', how: 'Kick every goal, at least three', icon: 'target' },
  { id: 'big-hitter', name: 'Big hitter', how: 'Five big hits or 15 tackles in one match', icon: 'bolt' },
  { id: 'forty-twenty', name: '40/20', how: 'Make a 40/20', icon: 'flag' },
  { id: 'hard-yards', name: 'Hard yards', how: 'Win on hard', icon: 'shield' },
  { id: 'golden-point', name: 'Golden point', how: 'Win in golden point', icon: 'drop' },
  { id: 'playmaker', name: 'Playmaker', how: 'Three assists in one match', icon: 'cross' },
  { id: 'metre-machine', name: 'Metre machine', how: '150 run metres in one match', icon: 'wave' },
  { id: 'iron-man', name: 'Iron man', how: 'Win 10 matches', icon: 'chev' },
  { id: 'origin', name: 'Origin', how: 'Win an Origin series', icon: 'cup' },
  { id: 'world-cup', name: 'World champion', how: 'Win the World Cup', icon: 'cup' },
  { id: 'premiers', name: 'Premiers', how: 'Win the NRL season', icon: 'cup' },
  { id: 'level-10', name: 'Level 10', how: 'Reach level 10', icon: 'chev' },
  { id: 'level-20', name: 'Level 20', how: 'Reach level 20', icon: 'chev' },
  { id: 'drill-master', name: 'Drill master', how: 'Gold in every drill', icon: 'star' },
  { id: 'comeback-king', name: 'Comeback king', how: 'Complete every challenge', icon: 'bolt' },
];

const blank = () => ({ xp: 0, badges: {}, medals: {}, challenges: {}, best: {} });
let cur = null; // what is saved, read once per visit
function read() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') return { ...blank(), ...s, xp: Math.max(0, +s.xp || 0) }; } catch { /* first visit, or storage is off */ }
  return blank();
}
const state = () => (cur ??= read());
function save(p) { cur = p; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* fine without storage */ } }
export const getProgress = () => structuredClone(state());

// XP needed to reach each level: level 2 at 300 XP, level 20 at about 20,000, a gently rising curve.
export const xpFor = (level) => (level <= 1 ? 0 : Math.round(300 * (level - 1) ** 1.426));
export function levelOf(xp) { let l = 1; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; }
// { level, from, to, frac } where frac is how far through the current level (0..1) the XP has got.
export function levelInfo(xp) {
  const level = levelOf(xp), from = xpFor(level), to = level >= MAX_LEVEL ? from : xpFor(level + 1);
  return { level, from, to, frac: level >= MAX_LEVEL ? 1 : Math.min(1, Math.max(0, (xp - from) / (to - from))) };
}
export const levelNow = () => levelOf(state().xp);
export const today = () => new Date().toISOString().slice(0, 10);

// Gives a badge once. Returns true when it is newly earned (so the caller can show it).
export function grantBadge(id) {
  const p = state(); if (p.badges[id]) return false;
  p.badges[id] = today(); save(p); return true;
}
export const hasBadge = (id) => !!state().badges[id];
export function setMedal(drill, medal) { const p = state(); p.medals[drill] = medal; save(p); }
// Stars for a challenge; a better result is kept, a worse one never lowers it.
export function setChallenge(id, stars) { const p = state(); p.challenges[id] = Math.max(p.challenges[id] ?? 0, stars); save(p); }

// Joey's player index in the match: side * format + his slot in that side's line-up.
const joeyIndex = (app, m, side) => { const slot = (app.lineups?.[side] ?? []).findIndex((p) => p?.star); return slot < 0 ? -1 : side * m.format + slot; };

// Called from the end of every match. Joey's own numbers come from m.playerStats when the engine has them, else from the scorers.
// Returns null when Joey did not play; else { gained, xp, level, before, levelUp, won, badges:[new ids], stats }.
export function awardMatch(app, m) {
  const side = app.mySide ?? 0, i = joeyIndex(app, m, side);
  if (i < 0) return null;
  const ps = m.playerStats?.[i], mine = (m.scorers ?? []).filter((x) => x.by === i);
  const s = ps ? { tries: 0, goals: 0, goalAttempts: null, fieldGoals: 0, tackles: 0, breaks: 0, metres: 0, offloads: 0, assists: 0, fortyTwenty: 0, bigHits: 0, ...ps }
    : { tries: mine.filter((x) => x.kind === 'try').length, goals: mine.filter((x) => x.kind === 'conversion' || x.kind === 'penalty').length, goalAttempts: null, fieldGoals: mine.filter((x) => x.kind === 'field').length, tackles: 0, breaks: 0, metres: 0, offloads: 0, assists: 0, fortyTwenty: 0, bigHits: 0 };
  const mineScore = m.score[side], theirs = m.score[1 - side], won = mineScore > theirs, drew = mineScore === theirs;
  const hard = m.difficulty === 'hard', mult = hard ? 1.5 : m.difficulty === 'medium' ? 1.2 : 1;
  const raw = 50 + (won ? 100 : drew ? 40 : 0) + s.tries * 40 + s.goals * 15 + s.tackles * 4 + s.breaks * 20 + (s.offloads + s.assists) * 10 + s.fortyTwenty * 30;
  const gained = Math.round(raw * mult);

  const p = state(), before = levelOf(p.xp);
  p.xp += gained; const level = levelOf(p.xp);
  const b = p.best; b.metres = Math.max(b.metres ?? 0, Math.round(s.metres)); b.tries = Math.max(b.tries ?? 0, s.tries);
  b.played = (b.played ?? 0) + 1; b.wins = (b.wins ?? 0) + (won ? 1 : 0);
  const badges = [];
  const earn = (id, ok) => { if (ok && !p.badges[id]) { p.badges[id] = today(); badges.push(id); } };
  earn('first-try', s.tries >= 1);
  earn('hat-trick', s.tries >= 3);
  earn('sharp-shooter', s.goalAttempts != null && s.goalAttempts >= 3 && s.goals === s.goalAttempts);
  earn('big-hitter', s.bigHits >= 5 || s.tackles >= 15);
  earn('forty-twenty', s.fortyTwenty >= 1);
  earn('hard-yards', won && hard);
  earn('golden-point', won && m.period === 3);
  earn('playmaker', s.assists >= 3);
  earn('metre-machine', s.metres >= 150);
  earn('iron-man', b.wins >= 10);
  earn('level-10', level >= 10);
  earn('level-20', level >= 20);
  save(p);
  return { gained, xp: p.xp, level, before, levelUp: level > before, won, drew, badges, stats: s };
}

// A drill ends: the medal from its score, XP for each medal level reached for the first time (see MEDAL_XP), the best kept.
// Gold in all four drills earns Drill master. Returns { medal, up (beat the stored medal), xp, levelUp, badge (newly earned) }.
export function recordDrill(kind, score, of) {
  const p = state(), medal = medalFor(score, of), was = MEDALS.indexOf(p.medals[kind] ?? 'none'), rank = MEDALS.indexOf(medal), before = levelOf(p.xp);
  const up = rank > was;
  let xp = 0;
  if (up) { for (const lv of MEDALS.slice(Math.max(1, was + 1), rank + 1)) xp += MEDAL_XP[lv]; setMedal(kind, medal); }
  p.xp += xp; save(p);
  const badge = DRILLS.every((d) => p.medals[d.kind] === 'gold') && grantBadge('drill-master');
  return { medal, up, xp, levelUp: levelOf(p.xp) > before, badge };
}
// A challenge ends with its stars (0 = not won). XP for each new star; the best is kept. Comeback king when every challenge is complete.
export function recordChallenge(id, stars, all) {
  const p = state(), was = p.challenges[id] ?? 0, before = levelOf(p.xp);
  setChallenge(id, stars);
  const xp = Math.max(0, stars - was) * CHALLENGE_XP; p.xp += xp; save(p);
  const badge = all.every((c) => (p.challenges[c] ?? 0) >= 1) && grantBadge('comeback-king');
  return { xp, levelUp: levelOf(p.xp) > before, badge };
}
