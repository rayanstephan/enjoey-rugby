// The commentary box: an Australian caller, and an ex-player beside him who adds a word when there is time (sound/voice, made by
// tools/voice/record.py). The caller names players as the ball moves, counts tackles, and gets loud when something happens. What he says also shows as a caption for the big moments.
import { bytes, decodeVoice, json } from './files.js';
const pick = (a) => a[(Math.random() * a.length) | 0];
const CAPTION = new Set(['try', 'hattrick', 'conversion', 'noconversion', 'penaltygoal', 'nopenaltygoal', 'field', 'nofield', 'hit', 'break', 'intercept', 'kick4020', 'kick2040', 'knockon', 'forward', 'heldup', 'sinbin', 'last', 'fire', 'sixagain', 'tackle5', 'wide', 'dropout', 'golden', 'siren', 'post', 'step', 'bunker', 'bunkerTry', 'bunkerNo', 'offload', 'welcome', 'half', 'second', 'full', 'joey']);
// How much a call matters: 3 cuts in on anything, 2 waits its turn, 1 only when he has just finished, 0 only in a quiet moment.
export class Commentary {
  constructor(show, sound) { this.show = show; this.sound = sound; this.teams = {}; this.files = {}; this.reset(); try { this.on = localStorage.getItem('enjoey.voice') !== 'off'; } catch { this.on = true; } }
  reset() { this.quiet(); this.clock = 0; this.free = 0; this.wait = null; this.phase = ''; this.tries = {}; this.lead = 0; this.turn = {}; this.mate = null; this.mateAt = 0; this.said = {}; }
  setOn(v) { this.on = v; try { localStorage.setItem('enjoey.voice', v ? 'on' : 'off'); } catch { /* ignore */ } if (!v) this.quiet(); }
  quiet() { for (const end of this.live ?? []) end(); this.live = []; this.free = 0; this.wait = null; }
  // Recordings of the lines and of both teams' names. The match does not wait for them.
  load(ids) { for (const id of ['lines', ...ids, 'box']) this.job(id); }
  job(id) { return (this.jobs ??= {})[id] ??= json(`voice/${id}.json`).then((d) => { this.teams[id] = d; this.ready(id); }).catch((e) => { console.warn('Commentary:', id, e?.message); delete this.jobs[id]; }); }
  ready(id) { const d = this.teams[id], c = this.sound.c; if (!d?.mp3 || !c || this.files[id]) return; const b = d.mp3; d.mp3 = null; decodeVoice(c, bytes(b)).then((x) => { this.files[id] = x; }).catch((e) => { d.mp3 = b; console.warn('Commentary:', id, e?.message); }); }
  name(p, loud) { if (!p) return null; const id = p.star ? 'lines' : p.team, a = p.star ? this.teams.lines?.joey : this.teams[id]?.names?.[p.name]; return a ? { id, at: a[loud ? 2 : 0], d: a[loud ? 3 : 1], text: p.star ? 'Joey' : p.name.split(' ').slice(-1)[0] } : { text: p.star ? 'Joey' : p.name.split(' ').slice(-1)[0] }; }
  // A whole call with the player's name in it: 'run' or 'score'. Older recordings have only the name.
  call(p, what) { if (!p) return null; const id = p.star ? 'lines' : p.team, a = p.star ? this.teams.lines?.joey : this.teams[id]?.names?.[p.name], k = what === 'score' ? 6 : 4, n = p.star ? 'Joey' : p.name.split(' ').slice(-1)[0]; return a?.[k + 1] ? { id, at: a[k], d: a[k + 1], text: what === 'score' ? n + ' scores!' : n + ' takes it up.' } : null; }
  // The ex-player has something to say about this, once the caller has finished.
  box(kind, chance = 1) { const L = this.teams.box?.lines?.[kind]; if (!L || Math.random() > chance || this.clock < this.mateAt) return; const n = (this.said[kind] = ((this.said[kind] ?? (Math.random() * L.length) | 0) + 1) % L.length), [at, d, text] = L[n]; this.mate = { clip: { id: 'box', at, d, text }, from: this.clock + 0.3, until: this.clock + 8 }; }
  line(kind) { const L = this.teams.lines?.lines?.[kind]; if (!L) return null; const n = (this.turn[kind] = ((this.turn[kind] ?? (Math.random() * L.length) | 0) + 1) % L.length), [at, d, text] = L[n]; return { id: 'lines', at, d, text }; } // takes come round in turn, so he does not repeat himself
  side(team, kind) { const a = this.teams[this.ids?.[team]]?.team?.[kind]; return a ? { id: this.ids[team], at: a[0], d: a[1], text: a[2] } : null; }
  say(rank, clips, kind = '', heat = 0) {
    clips = clips.filter(Boolean); if (!clips.length) return false; const now = this.clock, late = this.free - now;
    if (rank === 3) { this.wait = null; } else if (late > 0) { if (rank === 2) this.wait = { clips, kind, heat, until: now + 2.2 }; return false; } else if (rank === 1 ? late > -0.15 : rank === 0 && late > -0.35) return false;
    if (CAPTION.has(kind) && clips.some((c) => /[.!?]$/.test(c.text))) this.show({ kind, text: clips.map((c) => c.text).join(clips.length > 1 && clips[0].text.length < 16 && !/[.!?]$/.test(clips[0].text) ? '! ' : ' ') });
    for (const end of this.live) end(); this.live = []; const s = this.sound, on = this.on && s.on && s.c?.state === 'running'; let t = 0;
    for (const c of clips) if (c.d) { if (on) { this.ready(c.id); if (this.files[c.id]) this.live.push(s.speak(this.files[c.id], t, Math.max(0, c.at - 0.03), c.d + 0.08, 0.95 + 0.3 * heat)); } t += c.d + 0.1 - 0.06 * heat; }
    if (this.live.length) s.duck(t); this.free = now + t; return true;
  }
  start(m, ids) { this.reset(); this.ids = ids; this.load(ids); this.phase = m.phase; this.late = 1.0; this.opening = 0; }
  onEvents(ev, info, dt, m) {
    this.clock += dt; const L = (k) => this.line(k), N = (i, loud) => this.name(info(i), loud), some = (c) => Math.random() < c;
    if (this.wait && this.clock >= this.free) { const w = this.wait; this.wait = null; if (this.clock < w.until) this.say(2, w.clips, w.kind, w.heat); }
    if (this.mate && this.clock > this.mate.from && this.clock > this.free + 0.2 && !this.wait) { const b = this.mate; this.mate = null; if (this.clock < b.until) { this.mateAt = this.clock + 9; this.say(1, [b.clip]); } }
    if (this.opening === 0 && this.clock > 0.5 && this.teams.lines && (this.files.lines || this.clock > 2.5 || !this.on)) { this.opening = 1; if (m.phase === 'set' && m.time < 2) this.say(3, [L('welcome'), this.lineupHas ? L('joey') : null], 'welcome'); if (this.lineupHas) this.box('joey'); }
    if (m.phase !== this.phase) { if (m.phase === 'goalkick') { this.say(2, [N(m.goalKick?.taker), L('goalkick')], ''); this.box('goalkick', 0.5); } if (m.phase === 'half') { const w = m.score[0] - m.score[1]; this.say(2, [L('half'), w ? this.side(w > 0 ? 0 : 1, 'up') : null], 'half'); this.box('half'); } this.phase = m.phase; }
    for (const e of ev) {
      const p = N(e.p), P = N(e.p, true), who = info(e.p);
      switch (e.type) {
        case 'kickoff': this.say(2, [L(m.period === 2 && !this.second ? ((this.second = true), 'second') : 'kickoff')], '', 0.5); break;
        case 'try': { const n = (this.tries[e.p] = (this.tries[e.p] ?? 0) + 1), gap = Math.sign(e.score[0] - e.score[1]), news = gap === 0 ? 'level' : gap !== this.lead ? 'lead' : ''; this.lead = gap; this.say(3, [who?.star ? L('tryJoey') ?? P : this.call(who, 'score') ?? P, who?.star && this.teams.lines?.lines?.tryJoey ? null : L('try'), n === 3 ? L('hattrick') : news ? this.side(e.team, news) : null], 'try', 0.8); this.box(who?.star && some(0.5) ? 'joey' : 'try'); break; }
        case 'goal': this.say(e.good ? 3 : 2, [L((e.good ? '' : 'no') + { conversion: 'conversion', penalty: 'penaltygoal', field: 'field' }[e.kind])], (e.good ? '' : 'no') + { conversion: 'conversion', penalty: 'penaltygoal', field: 'field' }[e.kind], e.good ? 0.7 : 0); if (!e.good) this.box('noconversion', 0.5); if (e.score) this.lead = Math.sign(e.score[0] - e.score[1]); break;
        case 'bunker': this.say(3, [L(e.verdict === 'try' ? 'bunkerTry' : e.verdict ? 'bunkerNo' : 'bunker')], e.verdict === 'try' ? 'bunkerTry' : e.verdict ? 'bunkerNo' : 'bunker', 0.5); if (!e.verdict) this.box('bunker'); break;
        case 'golden': case 'siren': this.say(2, [L(e.type)], e.type, 0.5); break;
        case 'fire': if (e.team >= 0) this.say(2, [L('fire')], 'fire', 0.7); break;
        case 'sinbin': this.say(2, [p, L('sinbin')], 'sinbin'); break;
        case 'touch': if (e.kind === '4020' || e.kind === '2040') this.say(3, [L('kick' + e.kind)], 'kick' + e.kind, 0.7); break;
        case 'full': { const w = e.score[0] - e.score[1]; this.say(3, [L('full'), w ? this.side(w > 0 ? 0 : 1, 'win') : null], 'full', 0.8); this.mateAt = 0; this.box('full'); break; }
        case 'intercept': this.say(3, [P, L('intercept')], 'intercept', 0.8); break;
        case 'linebreak': this.say(3, [P, L('break')], 'break', 0.8); this.box('break', 0.5); break;
        case 'tackle': if (e.big) { this.say(3, [L('hit'), P], 'hit', 0.8); this.box('hit', 0.7); } else { const r = Math.random(); if (r < 0.3) this.say(1, [L('tackled')]); else if (r < 0.45) this.say(1, [N(e.on), L('tackled')]); else if (r < 0.6) this.say(1, [L('carry')]); if (r > 0.4) this.box(some(0.6) ? 'tackled' : 'carry', 0.2); } break;
        case 'mars': this.say(3, [L('mars') ?? L('hit')], 'mars', 0.7); break;
        case 'marsback': this.say(3, [L('marsback') ?? L('hit')], 'marsback', 0.5); this.box('mars', 0.9); break;
        case 'quake': if (e.n) this.say(3, [L('hit')], 'hit', 0.9); break;
        case 'impact': this.say(3, [L('hit')], 'hit', 0.9); this.box('hit', 0.9); break;
        case 'miss': if (some(0.4)) this.say(1, [N(e.on, true), L('miss')], '', 0.4); break;
        case 'heldup': this.say(3, [L('heldup')], 'heldup', 0.6); break;
        case 'knockon': this.say(2, [L('knockon')], 'knockon', 0.3); this.box('knockon', 0.5); break;
        case 'forward': this.say(2, [L('forward')], 'forward'); break;
        case 'penalty': this.say(2, [L(/offside/i.test(e.why ?? '') ? 'offside' : /high/i.test(e.why ?? '') ? 'high' : 'penalty') ?? L('penalty')]); this.box('penalty', 0.4); break;
        case 'sixagain': this.say(2, [L('sixagain')], 'sixagain', 0.5); break;
        case 'dropout': this.say(2, [L('dropout')], 'dropout'); break;
        case 'dead': if (e.kind === 'twenty') this.say(1, [L('twenty')]); break;
        case 'loose': if (some(0.4)) this.say(1, [L('loose')], '', 0.4); break;
        case 'catch': if (e.high) this.say(2, [L('catch')], '', 0.5); break;
        case 'play': if (e.defence) { if (e.kind === 'rush') this.box('defence', 0.6); } else if ((e.kind === 'wide' || e.kind === 'block' || e.kind === 'back') && some(0.55)) { this.say(1, [L('wide')], 'wide', 0.4); this.box('wide', 0.2); } else if (e.kind === 'dart' && some(0.6)) this.say(1, [L('dart')], '', 0.4); break;
        case 'scrum': this.say(1, [L('scrum')]); break;
        case 'handover': if (e.why === 'last') { this.say(2, [L('last')], 'last'); this.box('last', 0.5); } break;
        case 'post': this.say(3, [L('post')], 'post', 0.6); break;
        case 'step': if (some(who?.star ? 0.6 : 0.3)) this.say(1, [P, L('step')], 'step', 0.5); break;
        case 'ptb': { const n = e.count, d = (e.team === 0 ? 1 : -1) * m.ends, togo = m.pitch.length / 2 - m.ball.x * d; if (togo < 12 && some(0.35)) { this.say(1, [L('close')], '', 0.4); this.box('close', 0.25); } else if (n === 5) this.say(2, [L('tackle5')], 'tackle5', 0.3); else if (n >= 2 && n <= 5 && some(0.55)) this.say(1, [L('tackle' + n)]); else if (n === 1 && some(0.25)) this.say(1, [this.side(e.team, togo < 40 && some(0.5) ? 'good' : 'ball') ?? this.side(e.team, 'ball')]); break; }
        case 'kick': if (e.kind === 'bomb') this.say(2, [L('bomb')], '', 0.5); else if (e.kind === 'grubber') this.say(1, [L('grubber')], '', 0.4); else if (e.kind === 'punt') { this.say(1, [L('kick')]); this.box('kick', 0.3); } break;
        case 'pass': if (e.offload) this.say(2, [L('offload')], 'offload', 0.4); else this.say(0, [e.first || some(0.35) ? this.call(info(e.to), 'run') ?? N(e.to) : N(e.to)]); break; // who has it, as the ball goes along the line
      }
    }
  }
}
