// Player cards. The figure is the same faceless one for everybody, so it is not a likeness of any real player: only the
// jersey, number, name, position and our own made-up overall change. A picture in photos/ (see IMAGES.md) takes its place.
import { h, wipe } from './dom.js';
import { badge, colours, inkOn } from './badge.js';
import { photoOf } from './images.js';
import { teamName } from '../data/teams.js';
const NS = 'http://www.w3.org/2000/svg';
const ROLES = { FB: 'Fullback', WG: 'Wing', CE: 'Centre', FE: 'Five-eighth', HB: 'Halfback', PR: 'Prop', HK: 'Hooker', SR: 'Second row', LK: 'Lock' };
let uid = 0;
const PATTERN = {
  vee: (c) => `<path d="M10 82L60 122L110 82V98L60 138L10 98Z" fill="${c}"/>`, band: (c) => `<path d="M0 104H120V120H0Z" fill="${c}"/>`,
  hoops: (c) => `<path d="M0 88H120V98H0ZM0 108H120V118H0ZM0 128H120V138H0Z" fill="${c}"/>`, stripes: (c) => `<path d="M26 70H35V150H26ZM46 70H53V150H46ZM67 70H74V150H67ZM85 70H94V150H85Z" fill="${c}"/>`,
  sash: (c) => `<path d="M20 74H40L104 150H82Z" fill="${c}"/>`, half: (c) => `<path d="M60 60H120V150H60Z" fill="${c}"/>`,
};
// Head and shoulders in a 120 by 150 box. Forwards are drawn a bit wider than backs.
function figure(p, team) {
  const k = team.kits.home, id = 'p' + ++uid, big = ['PR', 'SR', 'LK'].includes(p.role), w = big ? 1.1 : 0.98;
  const body = 'M60 70C52 78 38 78 27 82C14 87 9 98 7 150H113C111 98 106 87 93 82C82 78 68 78 60 70Z';
  const skin = '#aeb6c6', shade = '#8b95aa';
  return `<defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs><g transform="translate(60 0) scale(${w} 1) translate(-60 0)">`
    + `<path d="M49 54H71V78Q60 90 49 78Z" fill="${shade}"/><g clip-path="url(#${id})"><rect y="60" width="120" height="92" fill="${k.shirt}"/>${PATTERN[k.pattern]?.(k.shirt2) ?? ''}<path d="M0 70H24L17 150H0ZM120 70H96L103 150H120Z" fill="${k.sleeves}"/></g>`
    + `<path d="${body}" fill="none" stroke="#0b1020" stroke-opacity=".55" stroke-width="2"/><path d="M46 76Q60 95 74 76L70 73Q60 85 50 73Z" fill="${k.sleeves}" stroke="#0b1020" stroke-opacity=".4"/></g>`
    + `<path d="M40 36C40 18 48 12 60 12S80 18 80 36C80 52 71 65 60 65S40 52 40 36Z" fill="${skin}"/><path d="M60 12C72 12 80 18 80 36C80 52 71 65 60 65C68 54 70 28 60 12Z" fill="${shade}" opacity=".55"/><ellipse cx="39.500" cy="39" rx="3" ry="6" fill="${skin}"/><ellipse cx="80.500" cy="39" rx="3" ry="6" fill="${shade}"/>`;
}
const svg = (box, cls, html) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', box); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); s.innerHTML = html; return s; };

// The little round picture on a line-up chip.
export function playerFace(p, team) {
  const e = h('i.face', svg('8 4 104 104', 'faceimg', figure(p, team)));
  photoOf(p).then((u) => { if (u) { const i = new Image(); i.src = u; i.alt = ''; i.className = 'faceimg'; e.replaceChildren(i); } });
  return e;
}

export function playerCard(p, team) {
  const [c1, c2] = colours(team), pic = h('div.pcpic', svg('0 6 120 116', 'pcfig', figure(p, team)));
  photoOf(p).then((u) => { if (u) { const i = new Image(); i.src = u; i.alt = ''; i.className = 'pcfig photo'; pic.replaceChildren(i); } });
  const cut = p.name.lastIndexOf(' '), tail = p.shirt && p.name.toUpperCase().endsWith(' ' + p.shirt.toUpperCase()) ? p.name.length - p.shirt.length - 1 : cut; // "Tallyn | Da Silva"
  const last = p.name.slice(tail + 1);
  const e = h('div.pcard' + (p.star ? '.star' : ''), { role: 'img', 'aria-label': `${p.name}, number ${p.n}, ${ROLES[p.role] ?? p.role}, overall ${p.overall}` },
    h('b.pcnum', String(p.n)), h('span.pcovr', String(p.overall)), pic,
    h('div.pcname', h('small', tail > 0 ? p.name.slice(0, tail) : '\u00a0'), h('strong', last), h('span', ROLES[p.role] ?? p.role)), h('div.pcbadge', badge(team, 26)));
  for (const [k, v] of [['--c1', c1], ['--c2', c2], ['--ink1', inkOn(c1)], ['--len', last.length]]) e.style.setProperty(k, v);
  return e;
}

// Every player in both chosen teams, in number order, Joey first.
export function cards(app, el, side = 0) {
  const tabs = h('div.tabs', { role: 'group', 'aria-label': 'Team' }), grid = h('div.cards');
  const show = (k) => {
    const t = app.teams[k], list = [...t.squad].sort((a, b) => a.n - b.n); if (!k && app.opts.star) list.unshift(app.starInfo());
    wipe(tabs, app.teams.map((x, i) => h('button' + (i === k ? '.on' : ''), { onclick: () => show(i), 'aria-pressed': String(i === k) }, teamName(x)))); wipe(grid, list.map((p) => playerCard(p, t))); grid.scrollTop = 0;
  };
  wipe(el, h('div.panel.wide', h('header', h('button.back', { onclick: () => app.go('lineup'), 'aria-label': 'Back' }, '‹'), h('h2', 'Player cards')), tabs, grid)); show(side);
}
