import { h, wipe } from './dom.js';
import { badge, lum } from './badge.js';
import { teamName } from '../data/teams.js';
import { POWERS, can, clockMinute, CHARGE_TIME, lapOf } from '../sim/index.js';
import { drillOf } from '../data/drills.js';

// Why a decision was given, in words a child can follow. Anything not listed is shown as it comes.
const WHY = { offside: 'Offside', high: 'High tackle', full: 'Out on the full', short: 'Did not go ten', ruck: 'Holding down' };
const PLAY = { hitup: 'Hit-up', far: 'Far side', near: 'Near side', crossover: 'Inside ball', back: 'Out the back', block: 'Block play', wide: 'Go wide', dart: 'Dummy-half dart', slide: 'Slide', rush: 'Rush up', umbrella: 'Umbrella', drop: 'Drop back for the kick', auto: 'Your team decides' }; // set plays, and ways to defend
const SEEN = 'try conversion penaltygoal field penalty sixagain touch 4020 2040 knockon forward scrum handover heldup sinbin twenty dropout golden goal nogoal fire half full'.split(' '); // referee calls that have an event of their own

export class Hud {
  constructor(el, onPause, onLook) { this.onLook = onLook; this.el = el; this.onPause = onPause; }
  start(teams, kits, infoOf, humans = 1) {
    this.infoOf = infoOf; this.kits = kits; this.sides = teams.map((t, i) => { const k = kits[i]; return h('span.side', h('i', { style: { background: `linear-gradient(90deg, ${k.shirt} 50%, ${k.pattern === 'plain' ? k.shorts : k.shirt2} 50%)` } }), t.short); });
    this.score = h('b.nums', '0 – 0'); this.clock = h('span.clock', '1′'); this.count = h('div.count'); this.cap = h('div.caption', { role: 'status' });
    this.name = h('strong'); this.stam = h('i'); this.turbo = h('i'); this.turboBar = h('div.turbo', this.turbo); this.power = h('div.power', h('i')); this.banner = h('div.banner'); this.flash = h('div.flash'); this.hint = h('div.hint');
    this.kick = { what: h('strong'), far: h('span'), wind: h('b'), zone: h('u'), fill: h('i'), tip: h('small'), step: h('em') }; const K = this.kick; this.kickBox = h('div.kickpanel', h('div.kicktop', K.what, K.far, K.wind), K.step, K.way = h('div.meter.way', K.lane = h('u'), K.mark = h('i')), K.meter = h('div.meter.pow', K.zone, K.fill), K.tip);
    this.who = h('div.who', this.name, h('div.stam', this.stam), this.turboBar, this.power);
    this.name2 = h('strong'); this.who2 = h('div.who2', this.name2); this.two = humans > 1; this.who2.classList.toggle('on', this.two);
    this.pw = [[11, 'boomerang', 'Boomerang'], [13, 'stomp', 'Stomp'], [12, 'clones', 'Clones']].map(([id, kind, name]) => { const b = h('button.power1.' + kind, { 'aria-label': kind, onpointerdown: (ev) => { ev.preventDefault(); this.onPower?.(id); } }, h('b', name)); return { kind, b }; }); this.powers = h('div.powers', this.pw.map((x) => x.b));
    this.replayTag = h('div.replaytag', 'REPLAY'); this.bkCheck = h('span'); this.bkCall = h('span'); this.bkVerdict = h('strong.verdict'); this.bunkerBox = h('div.bunker', h('b', 'THE BUNKER'), this.bkCheck, this.bkCall, this.bkVerdict);
    wipe(this.el, h('div.top', h('div.toprow', h('div.board', this.sides[0], this.score, this.sides[1], this.clock), this.count), this.cap), h('button.pausebtn', { onclick: this.onPause, 'aria-label': 'Pause' }, h('i'), h('i')), h('button.lookbtn', { onclick: () => this.onLook?.(), 'aria-label': 'Change the camera view' }, 'View'), this.powers, this.who, this.who2, this.banner, this.flash, this.kickBox, this.bunkerBox, this.replayTag, this.hint);
    this.drillName = h('strong'); this.drillRound = h('span'); this.dots = h('div.dots'); this.drillBox = h('div.drillbox', this.drillName, this.drillRound, this.dots); this.dr = []; this.dotKey = '';
    this.toprow = this.el.querySelector('.toprow'); this.toprow?.append(this.drillBox); // a drill shows its round and dots where the tackle count sits
    this.teams = teams; this.last = {}; this.capT = this.bigT = this.flashT = this.flashAge = 0; this.queue = []; this.el.classList.add('show');
  }
  hide() { this.el.classList.remove('show'); document.body.classList.remove('comet', 'space'); }
  replay(on) { this.put('rp', on, (v) => this.replayTag.classList.toggle('on', v)); }
  caption({ text }) { this.cap.textContent = text; this.cap.classList.add('on'); this.capT = 2.6; }
  put(k, v, f) { if (this.last[k] !== v) { this.last[k] = v; f(v); } }

  // --- banners: a big one for tries and the breaks, a small quick one for everything the referee says
  big(life, ...kids) { wipe(this.banner, ...kids); this.banner.classList.add('on'); this.bigT = life; this.queue = []; this.flashT = 0; this.flash.classList.remove('on'); }
  call(title, sub, team, tone = '', life = 1.6) { if (this.queue.length > 2 || title === this.shown && this.flashT > 0 || this.queue.some((q) => q.title === title)) return; this.queue.push({ title, sub, team, tone, life }); }
  nick(t) { return this.teams[t] ? teamName(this.teams[t], 16) : ''; }
  why(w) { return !w ? '' : WHY[w] ?? String(w)[0].toUpperCase() + String(w).slice(1); }
  onEvents(ev, m) {
    const has = (...t) => ev.some((e) => t.includes(e.type)), ball = (t) => (t >= 0 ? `${this.nick(t)} ball` : '');
    const score = (s) => `${this.teams[0].short} ${s[0]} – ${s[1]} ${this.teams[1].short}`; 
    for (const e of ev) {
      const p = this.infoOf(e.p);
      switch (e.type) {
        case 'try': { const as = e.assist >= 0 ? this.infoOf(e.assist) : null; this.big(3.4, badge(this.teams[e.team], 74), h('div', h('b', 'TRY!'), h('strong', p ? `${p.n}  ${p.name}` : teamName(this.teams[e.team])), as && h('small', `Set up by ${as.name}`))); break; }
        case 'goal': { const k = { conversion: 'Conversion', penalty: 'Penalty goal', field: 'Field goal' }[e.kind] ?? 'Goal'; if (e.good) this.call(`${k}!`, `${p?.name ?? ''}  +${e.pts}`, e.team, 'good', 2.2); else this.call(`${k} missed`, e.why || p?.name, e.team, 'bad', 1.8); break; }
        case 'comet': this.call('Comet bomb!', 'Once round the world', e.team, 'hot', 2.2); break;
        case 'boomerang': this.call('Boomerang!', p?.name, e.team, 'hot', 1.6); break;
        case 'clones': if (e.on) this.call('Clone army!', 'Everyone is Joey', e.team, 'hot', 2); break;
        case 'quake': this.call('Earthquake!', e.n ? `${e.n} knocked over` : '', e.team, 'hot', 1.8); break;
        case 'mars': this.queue = []; this.flashT = 0; this.call('Big hit!', `${this.infoOf(e.on)?.name.split(' ').at(-1) ?? ''} is off to Mars`, e.team, 'hot', 2.4); break;
        case 'marsback': this.queue = []; this.flashT = 0; this.call('Knocked out!', `${this.infoOf(e.p)?.name.split(' ').at(-1) ?? ''} is back from Mars`, m.players[e.by].team, 'hot', 2.4); break;
        case 'slam': this.call('Slam it down!', p?.name, e.team, 'hot', 1.5); break;
        case 'impact': { const names = e.gone.map((i) => this.infoOf(i)?.name.split(' ').at(-1)).filter(Boolean); this.queue = []; this.flashT = 0; this.call(e.gone.length ? 'Blasted away!' : 'Boom!', names.length ? names.join(', ') : e.down.length ? 'Knocked off their feet' : 'Nobody under it', e.team, 'hot', 2.6); break; }
        case 'penalty': this.call('Penalty', [this.why(e.why), ball(e.team)].filter(Boolean).join('. '), e.team, 'warn', 1.9); break;
        case 'sixagain': this.call('Six again', this.nick(e.team), e.team, 'good', 1.4); break;
        case 'touch': if (e.kind === '4020' || e.kind === '2040') this.call(e.kind === '4020' ? '40/20!' : '20/40!', ball(e.team), e.team, 'good', 2.2); else this.call(e.kind === 'full' ? 'Out on the full' : 'Into touch', ball(e.team), e.team); break;
        case 'knockon': this.call('Knock-on', p?.name, -1, 'warn', 1.4); break;
        case 'forward': this.call('Forward pass', p?.name, -1, 'warn', 1.4); break;
        case 'scrum': if (!has('knockon', 'forward')) this.call('Scrum', ball(e.team), e.team, '', 1.4); break;
        case 'handover': if (!has('touch', 'knockon', 'forward')) this.call('Handover', ball(e.team), e.team, '', 1.4); break;
        case 'heldup': this.call('Held up', p?.name, -1, 'warn'); break;
        case 'sinbin': this.call('Sin bin', p?.name, -1, 'bad', 2.4); break;
        case 'dead': if (e.kind === 'dropout') this.call('Drop-out', `${this.nick(e.team)} get it back`, e.team); else this.call('20 metre restart', ball(e.team), e.team); break;
        case 'fire': if (e.team >= 0 && !m.drill) this.call('On fire!', this.nick(e.team), e.team, 'hot', 2); break;
        case 'golden': this.call('Golden point', 'Next score wins', -1, 'good', 2.8); break;
        case 'half': this.big(3.6, h('div', h('b', 'Half-time'), h('strong', score(e.score)))); break;
        case 'full': if (m.beach) break; this.big(9, h('div', h('b', 'Full-time'), h('strong', score(e.score)))); break;
        case 'call': if (e.text && !SEEN.includes(e.kind)) this.call(e.text, '', e.team ?? -1); break;
        case 'drill': this.dr[e.round - 1] = e.ok ? 'ok' : 'fail'; this.call(e.ok ? (m.beach ? 'Caught! +1' : 'Got it!') : 'Missed', '', -1, e.ok ? 'good' : 'bad', 1.2); break;
        case 'play': if (m.controllers.some((c) => c.team === e.team) && PLAY[e.kind]) this.caption({ text: `${e.defence ? 'Defence' : 'Play'}: ${(this.sideNames && { far: this.sideNames()[0], near: this.sideNames()[1] }[e.kind]) ?? PLAY[e.kind]}` }); break;
      }
    }
  }
  tickBanners(dt) {
    if (this.bigT > 0) { if ((this.bigT -= dt) <= 0) this.banner.classList.remove('on'); return; }
    this.flashT -= dt; this.flashAge += dt;
    if (this.queue.length && (this.flashT <= 0 || this.flashAge > 0.9)) {
      const q = this.queue.shift(); this.shown = q.title; this.flashT = q.life; this.flashAge = 0;
      this.flash.className = 'flash on ' + q.tone; this.flash.style.borderColor = this.kits[q.team]?.shirt ?? ''; wipe(this.flash, h('b', q.title), q.sub && h('span', q.sub));
    } else if (this.flashT <= 0) this.flash.classList.remove('on');
  }

  // --- every step
  tackles(m) { // which tackle the side with the ball is on
    const s = m.set, on = s && s.team >= 0 && ['play', 'ruck', 'scrum', 'dead', 'set'].includes(m.phase) && !(m.phase === 'set' && m.restart && m.restart.type !== 'tap');
    this.put('t', on ? [s.team, s.tackle, s.of, s.last].join() : '', (v) => {
      this.count.classList.toggle('on', !!v); if (!v) return;
      const k = this.kits[s.team], last = s.last || s.tackle >= s.of - 1; this.count.classList.toggle('last', last); this.count.style.background = k.shirt; this.count.style.color = lum(k.shirt) > 0.55 ? '#10182c' : '#fff';
      wipe(this.count, h('b', last ? 'LAST' : `Tackle ${s.tackle + 1}`), h('span.pips', Array.from({ length: s.of }, (_, i) => h(i <= s.tackle ? 'i.on' : 'i'))), s.of === 7 && h('small', '7 tackle set'));
    });
  }
  goalKick(m) {
    const g = m.phase === 'goalkick' ? m.goalKick : null, on = !!g?.human && (g.stage === 'aim' || g.stage === 'run'), K = this.kick;
    this.put('g', on, (v) => { this.kickBox.classList.toggle('on', v); this.el.classList.toggle('kicking', !!v); }); this.put('gw0', m.phase === 'goalkick', (v) => { this.who.classList.toggle('off', v); }); if (!on) return;
    const pl = this.two ? ` (P${(g.ctrl ?? 0) + 1})` : ''; // which player takes it, when two play
    this.put('gk', g.kind + pl, () => { K.what.textContent = (g.kind === 'penalty' ? 'Penalty kick' : 'Conversion') + pl; });
    this.put('gd', Math.round((Math.hypot(m.pitch.length / 2 - Math.abs(g.x), g.z) * 10) / m.pitch.ten), (v) => { K.far.textContent = `${v} m`; }); // the same metres as the painted lines
    this.put('gw', Math.round((g.wind || 0) * 2) / 2, (v) => { const a = Math.abs(v), n = a > 4 ? 3 : a > 2 ? 2 : 1; K.wind.textContent = !a ? 'No wind' : v > 0 ? `Wind ${a} ${'→'.repeat(n)}` : `${'←'.repeat(n)} ${a} Wind`; });
    const a = g.need ?? 0.72, b = g.sweet ?? a + 0.2; // enough to clear the bar, up to where it starts to spray
    this.put('gz', a + ',' + b, () => { K.zone.style.left = a * 100 + '%'; K.zone.style.width = (b - a) * 100 + '%'; });
    this.put('gp', Math.round(Math.min(1, g.power || 0) * 100), (v) => { K.fill.style.width = v + '%'; });
    if (g.left !== undefined) { this.put('gl', g.left + ',' + g.right, () => { K.lane.style.left = (g.left + 1) * 50 + '%'; K.lane.style.width = (g.right - g.left) * 50 + '%'; }); this.put('gm', Math.round((g.aim + 1) * 250) / 5, (v) => { K.mark.style.left = v + '%'; }); }
    const good = g.aim >= g.left && g.aim <= g.right, st = g.stage !== 'aim' ? 'go' : g.charge >= 0 ? (good ? 'power' : 'wide') : 'aim';
    this.put('gt', st, (v) => {
      this.kickBox.classList.toggle('aiming', v === 'aim'); this.kickBox.classList.toggle('powering', v !== 'aim'); K.step.textContent = { aim: '1. Direction', power: '2. Strength', wide: '2. Strength', go: 'Here it goes…' }[v];
      K.tip.textContent = { aim: 'Press Kick when the marker is in the green.', power: 'Good line! Press Kick again in the green.', wide: 'That line is wide. Press Kick again in the green.', go: '' }[v];
    });
  }
  // The bunker panel: what is being checked, the on-field call, then the verdict in green or red for the rest of the phase.
  bunker(m) {
    const b = m.phase === 'bunker' && m.bunker; this.bunkerBox.classList.toggle('on', !!b); if (!b) return;
    this.put('bk', b.check + '|' + b.onField, () => { this.bkCheck.textContent = 'Checking: ' + b.check; this.bkCall.textContent = 'On-field call: ' + (b.onField === 'try' ? 'TRY' : 'NO TRY'); });
    this.put('bv', b.verdict ?? '', (v) => { this.bkVerdict.textContent = v ? (v === 'try' ? 'TRY' : 'NO TRY') : ''; this.bkVerdict.className = v ? 'verdict ' + (v === 'try' ? 'yes' : 'no') : 'verdict'; });
  }
  update(m, dt) {
    this.put('s', `${m.score[0]} – ${m.score[1]}`, (v) => { this.score.textContent = v; }); this.put('c', clockMinute(m) + '′', (v) => { this.clock.textContent = v; });
    this.put('f', m.fire ?? -1, (v) => this.sides.forEach((s, i) => s.classList.toggle('fire', i === v)));
    this.el.classList.toggle('drill', !!m.drill); this.el.classList.toggle('beach', !!m.beach); // a drill hides the clock and tackle count (see style.css)
    if (m.drill) { const d = m.drill, key = d.kind + d.round + this.dr.join(); this.put('dr', key, () => { const dd = drillOf(d.kind); this.drillName.textContent = dd?.name ?? 'Drill'; this.drillRound.textContent = m.beach ? `${d.score} ${d.score === 1 ? 'point' : 'points'}` : `Round ${Math.max(1, d.round)} of ${d.of}`; this.dots.replaceChildren(...Array.from({ length: d.of }, (_, i) => h('i' + (this.dr[i] ? '.' + this.dr[i] : '') + (i === d.round - 1 && !this.dr[i] ? '.now' : '')))); }); }
    this.tackles(m); this.goalKick(m); this.tickBanners(dt);
    if (this.two) { const c2 = m.controllers[1], i2 = c2?.player ?? -1, q2 = i2 >= 0 ? this.infoOf(i2) : null; this.put('n2', q2 ? `P2  ${q2.n}  ${q2.name}` : '', (v) => { this.name2.textContent = v; }); }
    this.put('cm', !!m.ball.comet || !!m.mars || (m.ridiculous && (m.phase === 'score' || m.players.some((q) => q.act?.type === 'slam'))), (v) => document.body.classList.toggle('comet', v)); this.put('sp', (!!m.ball.comet && lapOf(m.ball.comet.t) >= 0) || !!m.mars, (v) => document.body.classList.toggle('space', v)); this.bunker(m);
    const c = m.controllers[0], p = c && m.players[c.player];
    if (p) {
      const q = this.infoOf(c.player); this.put('n', m.power.clones === c.team ? `${q.n}  Joey` : `${q.n}  ${q.name}`, (v) => { this.name.textContent = v; });
      this.put('st', Math.round(p.stamina * 25), (v) => { this.stam.style.width = v * 4 + '%'; this.stam.classList.toggle('low', v < 7); });
      this.put('ta', m.rules === 'arcade', (v) => this.turboBar.classList.toggle('on', v)); this.put('tb', Math.round((p.turbo ?? 0) * 25), (v) => { this.turbo.style.width = v * 4 + '%'; });
      const ch = c.charge >= 0 ? Math.min(1, c.charge / CHARGE_TIME) : 0; this.put('p', Math.round(ch * 50), (v) => { this.power.classList.toggle('on', v > 0); this.power.firstChild.style.width = v * 2 + '%'; this.power.classList.toggle('hot', v > 43); });
    }
    { const on = m.ridiculous && ['play', 'ruck', 'set', 'scrum'].includes(m.phase) && !m.mars && !m.ball.comet; this.put('pwo', !!on, (v) => this.powers.classList.toggle('on', v)); if (on && p) for (const { kind, b } of this.pw) { const left = m.power.wait[c.team][kind] / POWERS[kind].wait, lit = m.power.clones === c.team && kind === 'clones'; this.put('pw' + kind, can(m, p, kind) + '|' + Math.round(left * 40) + '|' + lit, () => { b.classList.toggle('ready', can(m, p, kind)); b.classList.toggle('lit', lit); b.style.setProperty('--left', left); }); if (kind === 'stomp') this.put('pws', m.players.some((q) => q.team === c.team && q.star && (q.size ?? 1) >= POWERS.stomp.size), (v) => { b.hidden = !v; }); } }
    let t = '';
    if (m.phase === 'set' && c && m.restart?.team === c.team) t = { kickoff: 'Kick-off: aim, hold Kick, let go', dropout: 'Drop-out: aim, hold Kick, let go' }[m.restart.type] ?? '';
    if (m.beach?.stage === 'aim' && (m.drill.round > 1 || m.beach.t > 1.9)) { const B = m.beach, f = m.players[m.drill.foe], a = Math.atan2(f.x, f.z) - B.yaw, w = Math.atan2(Math.sin(a), Math.cos(a)), side = Math.abs(w) < (innerWidth < innerHeight ? 0.24 : 0.5) ? '' : w < 0 ? 'right' : 'left', far = `${Math.round(Math.hypot(f.x, f.z))} m`; t = side === 'left' ? `◀ ${far}` : side ? `${far} ▶` : m.drill.round === 1 ? `${far}: aim, hold Kick, let go` : far; }
    this.put('h', t, (v) => { this.hint.textContent = v; this.hint.classList.toggle('on', !!v); });
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.cap.classList.remove('on');
  }
}
