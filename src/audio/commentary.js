// The commentator: an Australian caller, recorded line by line (sound/voice, made by tools/voice/record.py). He calls names as the ball
// moves, counts tackles, and gets loud when something happens. What he says also shows as a caption for the big moments.
import { bytes, decode, json } from './files.js';
const pick = (a) => a[(Math.random() * a.length) | 0];
const CAPTION = new Set(['try', 'hattrick', 'conversion', 'noconversion', 'penaltygoal', 'nopenaltygoal', 'field', 'nofield', 'hit', 'break', 'intercept', 'kick4020', 'kick2040', 'knockon', 'forward', 'heldup', 'sinbin', 'last', 'fire', 'golden', 'siren', 'post', 'step', 'bunker', 'bunkerTry', 'bunkerNo', 'offload', 'welcome', 'half', 'second', 'full', 'joey']);
// How much a call matters: 3 cuts in on anything, 2 waits its turn, 1 only when he has just finished, 0 only in a quiet moment.
export class Commentary {
  constructor(show, sound) { this.show = show; this.sound = sound; this.teams = {}; this.files = {}; this.reset(); try { this.on = localStorage.getItem('enjoey.voice') !== 'off'; } catch { this.on = true; } }
  reset() { this.quiet(); this.clock = 0; this.free = 0; this.wait = null; this.phase = ''; this.tries = {}; this.lead = 0; this.turn = {}; }
  setOn(v) { this.on = v; try { localStorage.setItem('enjoey.voice', v ? 'on' : 'off'); } catch { /* ignore */ } if (!v) this.quiet(); }
  quiet() { for (const end of this.live ?? []) end(); this.live = []; this.free = 0; this.wait = null; }
  // Recordings of the lines and of both teams' names. The match does not wait for them.
  load(ids) { for (const id of ['lines', ...ids]) this.job(id); }
  job(id) { return (this.jobs ??= {})[id] ??= json(`voice/${id}.json`).then((d) => { this.teams[id] = d; this.ready(id); }).catch((e) => { console.warn('Commentary:', id, e?.message); delete this.jobs[id]; }); }
  ready(id) { const d = this.teams[id], c = this.sound.c; if (!d?.mp3 || !c || this.files[id]) return; const b = d.mp3; d.mp3 = null; decode(c, bytes(b)).then((x) => { this.files[id] = x; }).catch((e) => { d.mp3 = b; console.warn('Commentary:', id, e?.message); }); }
  name(p, loud) { if (!p) return null; const id = p.star ? 'lines' : p.team, a = p.star ? this.teams.lines?.joey : this.teams[id]?.names?.[p.name]; return a ? { id, at: a[loud ? 2 : 0], d: a[loud ? 3 : 1], text: p.star ? 'Joey' : p.name.split(' ').slice(-1)[0] } : { text: p.star ? 'Joey' : p.name.split(' ').slice(-1)[0] }; }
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
    if (this.opening === 0 && this.clock > 0.5 && this.teams.lines && (this.files.lines || this.clock > 2.5 || !this.on)) { this.opening = 1; if (m.phase === 'set' && m.time < 2) this.say(3, [L('welcome'), this.lineupHas ? L('joey') : null], 'welcome'); }
    if (m.phase !== this.phase) { if (m.phase === 'goalkick') this.say(2, [N(m.goalKick?.taker), L('goalkick')], ''); if (m.phase === 'half') { const w = m.score[0] - m.score[1]; this.say(2, [L('half'), w ? this.side(w > 0 ? 0 : 1, 'up') : null], 'half'); } this.phase = m.phase; }
    for (const e of ev) {
      const p = N(e.p), P = N(e.p, true), who = info(e.p);
      switch (e.type) {
        case 'kickoff': this.say(2, [L(m.period === 2 && !this.second ? ((this.second = true), 'second') : 'kickoff')], '', 0.5); break;
        case 'try': { const n = (this.tries[e.p] = (this.tries[e.p] ?? 0) + 1), gap = Math.sign(e.score[0] - e.score[1]), news = gap === 0 ? 'level' : gap !== this.lead ? 'lead' : ''; this.lead = gap; this.say(3, [P, L('try'), n === 3 ? L('hattrick') : news ? this.side(e.team, news) : null], 'try', 1); break; }
        case 'goal': this.say(e.good ? 3 : 2, [L((e.good ? '' : 'no') + { conversion: 'conversion', penalty: 'penaltygoal', field: 'field' }[e.kind])], (e.good ? '' : 'no') + { conversion: 'conversion', penalty: 'penaltygoal', field: 'field' }[e.kind], e.good ? 0.7 : 0); if (e.score) this.lead = Math.sign(e.score[0] - e.score[1]); break;
        case 'bunker': this.say(3, [L(e.verdict === 'try' ? 'bunkerTry' : e.verdict ? 'bunkerNo' : 'bunker')], e.verdict === 'try' ? 'bunkerTry' : e.verdict ? 'bunkerNo' : 'bunker', 0.5); break;
        case 'golden': case 'siren': this.say(2, [L(e.type)], e.type, 0.5); break;
        case 'fire': if (e.team >= 0) this.say(2, [L('fire')], 'fire', 0.7); break;
        case 'sinbin': this.say(2, [p, L('sinbin')], 'sinbin'); break;
        case 'touch': if (e.kind === '4020' || e.kind === '2040') this.say(3, [L('kick' + e.kind)], 'kick' + e.kind, 0.7); break;
        case 'full': { const w = e.score[0] - e.score[1]; this.say(3, [L('full'), w ? this.side(w > 0 ? 0 : 1, 'win') : null], 'full', 0.8); break; }
        case 'intercept': this.say(3, [P, L('intercept')], 'intercept', 0.8); break;
        case 'linebreak': this.say(3, [P, L('break')], 'break', 0.8); break;
        case 'tackle': if (e.big) this.say(3, [P, L('hit')], 'hit', 0.8); else { const r = Math.random(); if (r < 0.3) this.say(1, [p, L('tackled')]); else if (r < 0.55) this.say(1, [N(e.on), L('carry')]); } break;
        case 'miss': if (some(0.4)) this.say(1, [N(e.on, true), L('miss')], '', 0.4); break;
        case 'heldup': this.say(3, [L('heldup')], 'heldup', 0.6); break;
        case 'knockon': this.say(2, [p, L('knockon')], 'knockon'); break;
        case 'forward': this.say(2, [L('forward')], 'forward'); break;
        case 'penalty': this.say(2, [L('penalty')]); break;
        case 'scrum': this.say(1, [L('scrum')]); break;
        case 'handover': if (e.why === 'last') this.say(2, [L('last')], 'last'); break;
        case 'post': this.say(3, [L('post')], 'post', 0.6); break;
        case 'step': if (some(who?.star ? 0.6 : 0.3)) this.say(1, [P, L('step')], 'step', 0.5); break;
        case 'ptb': { const n = e.count, d = (e.team === 0 ? 1 : -1) * m.ends, togo = m.pitch.length / 2 - m.ball.x * d; if (togo < 12 && some(0.35)) this.say(1, [L('close')], '', 0.4); else if (n >= 2 && n <= 5 && some(0.55)) this.say(1, [L('tackle' + n)]); else if (n === 1 && some(0.25)) this.say(1, [this.side(e.team, 'ball')]); break; }
        case 'kick': if (e.kind === 'bomb') this.say(2, [p, L('bomb')], '', 0.4); else if (e.kind === 'grubber') this.say(1, [p, L('grubber')]); else if (e.kind === 'punt') this.say(1, [p, L('kick')]); break;
        case 'pass': if (e.offload) this.say(2, [L('offload')], 'offload', 0.4); else this.say(0, [N(e.to)]); break; // just the name, as the ball goes along the line
      }
    }
  }
}
