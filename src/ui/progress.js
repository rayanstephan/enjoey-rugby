// Joey's XP strip (result screen), level bar and badge shelf (My player). Badges are drawn with small inline SVG shapes.
import { h } from './dom.js';
import { BADGES, getProgress, levelInfo } from '../data/progress.js';

const NS = 'http://www.w3.org/2000/svg';
const ICON = { // 24 by 24 shapes
  ball: ['circle', { cx: 12, cy: 12, r: 7 }, 'M7 9 L17 15 M17 9 L7 15'], star: ['path', { d: 'M12 3 L14.6 9 L21 9.3 L16 13.4 L17.8 20 L12 16.4 L6.2 20 L8 13.4 L3 9.3 L9.4 9 Z' }],
  target: ['path', { d: 'M12 4 A8 8 0 1 0 12.01 4 Z M12 8 A4 4 0 1 0 12.01 8 Z' }], bolt: ['path', { d: 'M13 2 L4 14 L11 14 L10 22 L20 9 L13 9 Z' }],
  flag: ['path', { d: 'M6 21 V3 M6 4 H19 L16 8.5 L19 13 H6' }], shield: ['path', { d: 'M12 3 L20 6 V12 C20 17 16 20 12 21 C8 20 4 17 4 12 V6 Z' }],
  drop: ['path', { d: 'M12 3 C12 3 6 10 6 14 A6 6 0 0 0 18 14 C18 10 12 3 12 3 Z' }], cross: ['path', { d: 'M10 4 H14 V10 H20 V14 H14 V20 H10 V14 H4 V10 H10 Z' }],
  wave: ['path', { d: 'M2 14 Q5 9 8 14 T14 14 T20 14 T24 13' }], chev: ['path', { d: 'M5 15 L12 8 L19 15 M5 20 L12 13 L19 20' }],
  cup: ['path', { d: 'M7 4 H17 V9 A5 5 0 0 1 7 9 Z M7 6 H4 V8 A3 3 0 0 0 7 11 M17 6 H20 V8 A3 3 0 0 1 17 11 M10 14 H14 V17 H16 V19 H8 V17 H10 Z' }],
};
const OPEN = new Set(['ball', 'target', 'wave', 'chev', 'flag']); // drawn as outlines
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };

// One round badge. On: gold with its shape; off: grey.
export function badgeIcon(b, on) {
  const s = el('svg', { viewBox: '0 0 24 24', width: 44, height: 44, 'aria-hidden': 'true' });
  el('circle', { cx: 12, cy: 12, r: 11, fill: on ? '#ffd23c' : 'rgba(120,145,205,.2)', stroke: on ? '#b58a00' : 'rgba(160,185,235,.35)', 'stroke-width': 1.4 }, s);
  const [tag, attrs, extra] = ICON[b.icon] ?? ICON.star, ink = on ? '#251b00' : '#7d8aab', outline = OPEN.has(b.icon) || !on;
  el(tag, { ...attrs, fill: outline ? 'none' : ink, stroke: outline ? ink : 'none', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, s);
  if (extra) el('path', { d: extra, fill: 'none', stroke: ink, 'stroke-width': 1.6 }, s);
  return s;
}
// A badge with its name and caption: the date it was earned, or how to earn it.
export function badgeTile(b, date) {
  return h('div.bdg' + (date ? '.on' : ''), badgeIcon(b, !!date), h('strong', b.name), h('small', date ? `Earned ${date}` : b.how));
}

// The XP bar: fills from where it was to where it is now (from empty after a level up).
function bar(from, to, levelUp) {
  const fill = h('i', { style: { width: (levelUp ? 0 : from * 100) + '%' } }), box = h('div.xpbar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(to * 100) }, fill);
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = to * 100 + '%'; }));
  return box;
}

// The result screen strip for the match just played (award from awardMatch), or null when Joey did not play.
export function xpStrip(a) {
  if (!a) return null;
  const p = getProgress(), now = levelInfo(p.xp), before = levelInfo(a.xp - a.gained);
  const earned = a.badges.map((id) => BADGES.find((b) => b.id === id)).filter(Boolean);
  return h('div.xpbox', h('div.xpline', h('strong', `+${a.gained} XP`), h('span', `Level ${now.level}`)),
    bar(a.levelUp ? 0 : before.frac, now.frac, a.levelUp),
    a.levelUp && h('p.lvlup', `Level up! Level ${now.level}`),
    earned.length ? h('div.newbadges', h('small', earned.length > 1 ? 'New badges' : 'New badge'), h('div.shelf', earned.map((b) => badgeTile(b, p.badges[b.id] ?? 'today')))) : null);
}

// My player: the level, the XP bar and the whole badge shelf (earned in gold, the rest greyed with their how-to).
export function progressBlock() {
  const p = getProgress(), L = levelInfo(p.xp);
  return h('div.xpblock', h('div.xpline', h('strong', `Level ${L.level}`), h('span', L.level >= 20 ? 'Top level' : `${L.to - p.xp} XP to level ${L.level + 1}`)),
    bar(0, L.frac, false), h('div.shelf', BADGES.map((b) => badgeTile(b, p.badges[b.id]))));
}
