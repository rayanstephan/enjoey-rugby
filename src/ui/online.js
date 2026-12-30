// Screens for playing with friends: make or join a room, then the room itself.
import { h, wipe } from './dom.js';
import { badge } from './badge.js';
import { back, seg } from './menus.js';
import { share, shareIcon } from './share.js';
import { NICKS, cleanCode, CODE_LENGTH, MAX_PEOPLE } from '../net/protocol.js';
import { canPlay, SITE } from '../net/config.js';
export function online(app, el, why = '') {
  if (!canPlay()) return void wipe(el, h('div.panel.slim', h('header', back(app, 'home'), h('h2', 'Play with friends')), h('p.note', 'Playing online works from the game’s own web page. It is the same game: open it, make a room, and send your friends the link.'), h('a.button.big', { href: SITE + '?friends', target: '_blank', rel: 'noopener' }, 'Open the web page')));
  const box = h('input.code', { type: 'text', inputMode: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, maxLength: CODE_LENGTH + 2, placeholder: '······', 'aria-label': 'Room code' }), note = h('p.note.warn', { role: 'status' }, why);
  const join = h('button.big', { onclick: () => { if (box.value.length === CODE_LENGTH) app.joinRoom(box.value); else note.textContent = 'The code has six letters and numbers.'; } }, 'Join'); box.addEventListener('input', () => { box.value = cleanCode(box.value); }); box.addEventListener('keydown', (e) => { if (e.key === 'Enter') join.click(); });
  wipe(el, h('div.panel.new', h('header', back(app, 'home'), h('h2', 'Play with friends')), note, h('div.make', h('button.big', { onclick: () => app.makeRoom() }, 'Make a room'), h('p.note', 'You get a link to send. Up to four of you can play, each on your own phone or computer: together, against each other, or against the computer.')), h('div.or', 'or'), h('div.joinrow', box, join), h('p.note', 'Type the code from the person who made the room, or just open the link they sent.')));
}
export function joining(app, el) { wipe(el, h('div.panel.slim', h('h2', 'Finding the room…'), h('button.mid', { onclick: () => app.leaveRoom() }, 'Cancel'))); }
export function room(app, el) {
  const f = app.friends, r = f?.room, me = f?.me; if (!r || !me) return joining(app, el);
  const s = app.roomSettings(), host = f.host, clubs = app.roomClubs ?? [], leader = r.people.find((p) => p.id === r.host), people = r.people.slice(0, MAX_PEOPLE), n = [0, 1].map((i) => people.filter((p) => p.side === i).length);
  const person = (p) => h('li' + (p.on ? '' : '.off'), h('span', NICKS[p.nick]), p.id === f.you ? h('small', 'You') : p.id === r.host ? h('small', 'Leader') : null, !p.on && h('small', 'Away'), host && p.id !== f.you && h('button.kickout', { onclick: () => f.say({ t: 'kick', id: p.id }), 'aria-label': `Take ${NICKS[p.nick]} out of the room` }, '×'));
  const side = (i) => { const t = clubs[i]; return h('div.lobbyside' + (me.side === i ? '.mine' : ''), t ? badge(t, 46) : null, h('strong', t?.nick ?? t?.name ?? '…'), host ? h('button.small', { onclick: () => { app.pickFor = i; app.go('teams', i); } }, 'Change') : null, h('ul', people.filter((p) => p.side === i).map(person), !n[i] && h('li.cpu', 'Computer')), me.side !== i ? h('button.small.hop', { onclick: () => f.say({ t: 'side', side: i }) }, 'Join this side') : null); };
  const kind = n[0] && n[1] ? `${Math.max(...n)} against ${Math.min(...n)}` : `${n[0] + n[1]} against the computer`, taken = people.filter((p) => p.id !== f.you).map((p) => p.nick);
  const nick = h('select', { 'aria-label': 'Your name in this room', onchange: (e) => { document.activeElement?.blur(); f.say({ t: 'nick', nick: +e.target.value }); } }, NICKS.map((x, i) => h('option', { value: String(i), selected: i === me.nick, disabled: taken.includes(i) }, x)));
  const set = (o) => app.setRoom(o), opt = { rules: [['arcade', 'Arcade'], ['full', 'Full rules']], format: [[7, '7'], [9, '9'], [13, '13']], half: [[60, '2 min'], [120, '4 min'], [240, '8 min']], difficulty: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], ridiculous: [[false, 'Off'], [true, 'On']] };
  const field = (label, k) => (host ? seg(label, opt[k], s[k], (v) => set({ [k]: v })) : h('div.field', h('label', label), h('b', opt[k].find(([v]) => v === s[k])[1])));
  const wait = !f.up ? 'Connecting again…' : host ? (people.length < 2 ? 'Tap Send link to invite friends, or read out the code. Start when everyone is in.' : `Ready: ${kind}.`) : leader?.on ? `${NICKS[leader.nick]} starts the match.` : '';
  wipe(el, h('div.panel.wide.lobby', h('header', h('button.back', { onclick: () => app.leaveRoom(), 'aria-label': 'Leave the room' }, '‹'), h('h2', 'Room'), h('b.roomcode', { 'aria-label': 'Room code ' + [...r.code].join(' ') }, r.code), h('button.small.invite', { onclick: (e) => share(e.currentTarget, r.code) }, shareIcon(), h('span', 'Send link'))),
    app.roomNote ? h('p.note.warn', app.roomNote) : null, h('div.scroll', h('div.sides', side(0), h('i', 'v'), side(1)), h('div.fields', h('div.field', h('label', 'Your name'), nick), field('Style', 'rules'), field('Players a side', 'format'), field('Match length', 'half'), field('Computer', 'difficulty'), field('Ridiculous Mode', 'ridiculous'))),
    h('div.row.end', h('p.note', { role: 'status' }, wait), !host && !leader?.on && h('button.mid', { onclick: () => f.say({ t: 'nohost' }) }, 'Be the leader'), host && h('button.big', { disabled: !f.up || !clubs[0] || !clubs[1], onclick: () => app.startRoom() }, 'Kick off'))));
}
