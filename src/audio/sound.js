// Match sounds and music. Crowd, kicks, whistle and posts are recordings (sound/match.json, credits in sound/CREDITS.md); tackles, siren and
// drum roll are made on the device, and so is everything else until the recordings have arrived.
import { bytes, decode, json } from './files.js';
const LOOP = [0.5, 24.5], KICK = 0.25, KICKS = 5, SONG = [0.25, 64.25], between = (a, b) => a + Math.random() * (b - a);
const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
const AC = window.AudioContext || window.webkitAudioContext;
export class Sound {
  constructor() { this.on = true; try { this.on = localStorage.getItem('enjoey.sound') !== 'off'; } catch { /* default on */ } }
  // Browsers only allow sound after a tap or key press.
  unlock() {
    if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* only Safari has it */ } // an iPhone on silent plays a game's sound only if it asks like this
    if (!this.c) this.build();
    if (!this.still && !navigator.audioSession && /iP(hone|ad|od)/.test(navigator.userAgent)) { this.still = new Audio(HUSH); this.still.loop = true; this.still.setAttribute('playsinline', ''); this.still.play().catch(() => { this.still = null; }); } // older iPhones: the same, by playing a silent file
    if (this.c.state !== 'running') this.c.resume?.().catch(() => {});
  }
  setOn(v) { this.on = v; try { localStorage.setItem('enjoey.sound', v ? 'on' : 'off'); } catch { /* ignore */ } if (this.out) this.out.gain.setTargetAtTime(v ? 0.9 : 0, this.c.currentTime, 0.05); }
  build() {
    const c = (this.c = new AC()); this.out = c.createGain(); this.out.gain.value = this.on ? 0.9 : 0;
    const lim = c.createDynamicsCompressor(), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; lim.threshold.value = -8; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.15; this.out.connect(lim); lim.connect(c.destination);
    this.caller = gain(1.25, this.out); this.song = gain(0, this.out); this.stand = gain(1, this.out); this.murmur = gain(0, this.stand); this.files = {}; this.shouts = new Set(); this.nextChant = between(20, 40); this.load();
    const n = c.sampleRate * 4, buf = (this.noise = c.createBuffer(1, n, c.sampleRate)), d = buf.getChannelData(0); let l = 0;
    for (let i = 0; i < n; i++) { l = l * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = l; }
    // Crowd: three bands of noise that swell separately.
    this.crowd = c.createGain(); this.crowd.gain.value = 0; this.crowd.connect(this.stand);
    this.bands = [[420, 0.9, 0.5], [900, 1.1, 0.34], [2100, 0.8, 0.1]].map(([f, q, g], i) => {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.8 + i * 0.17; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const v = c.createGain(); v.gain.value = g;
      const o = c.createOscillator(), og = c.createGain(); o.frequency.value = 0.11 + i * 0.07; og.gain.value = g * 0.35; o.connect(og); og.connect(v.gain); o.start();
      s.connect(b); b.connect(v); v.connect(this.crowd); s.start(0, i); return b;
    });
  }
  async load() {
    const c = this.c; json('music.json').then(async (d) => { const s = (this.tune = c.createBufferSource()); s.buffer = await decode(c, bytes(d.menu)); s.loop = true; [s.loopStart, s.loopEnd] = SONG; s.connect(this.song); s.start(0, SONG[0]); this.music(this.wantSong ?? 0); }).catch((e) => console.warn('Music:', e?.message));
    try { const d = await json('match.json'); await Promise.all(Object.keys(d).map(async (k) => { this.files[k] = await decode(c, bytes(d[k])); })); } catch (e) { console.warn('Sounds:', e?.message); }
    if (!this.files.crowd) return; const s = c.createBufferSource(); s.buffer = this.files.crowd; s.loop = true; [s.loopStart, s.loopEnd] = LOOP; s.connect(this.murmur); s.start(0, between(...LOOP)); this.real = true;
  }
  // How loud the music is, 0 to 1. fade: seconds.
  music(v, fade = 0.5) { this.wantSong = v; if (this.c) { const g = this.song.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(this.musicOff ? 0 : v, t, fade); } }
  play(file, { v = 1, rate = 1, to = this.out, delay = 0, from = 0, len } = {}) { const b = this.files?.[file]; if (!b || this.c.state !== 'running') return null; const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); g.connect(to); s.start(c.currentTime + delay, from, len ?? b.duration); return { s, g }; }
  shout(file, v, delay = 0, keep = false) { if (!keep) { for (const { s, g } of this.shouts) { g.gain.setTargetAtTime(0, this.c.currentTime, 0.25); s.stop(this.c.currentTime + 1.2); } this.shouts.clear(); } const p = this.play(file, { v, to: this.stand, delay, rate: between(0.97, 1.03) }); if (p) { this.shouts.add(p); p.s.onended = () => this.shouts.delete(p); } return p; }
  // One part of the commentary. Returns a function that cuts it off.
  speak(buffer, delay, from, len, v = 1) { const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; s.connect(g); g.gain.value = v; g.connect(this.caller); s.start(c.currentTime + delay, from, len); return () => { try { g.gain.setTargetAtTime(0, c.currentTime, 0.02); s.stop(c.currentTime + 0.1); } catch { /* over already */ } }; }
  duck(len) { const t = this.c.currentTime, g = this.stand.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.5, t, 0.08); g.setTargetAtTime(1, t + len, 0.4); }
  level(joy) { if (joy < 0) { if (this.c) { const t = this.c.currentTime; this.crowd.gain.setTargetAtTime(0, t, 0.3); this.murmur.gain.setTargetAtTime(0, t, 0.3); if (!this.wash) this.beach(true); this.wash.gain.setTargetAtTime(0.16, t, 0.8); } return; } if (this.c && this.real) {
      const t = this.c.currentTime; this.crowd.gain.value = 0; this.murmur.gain.setTargetAtTime(0.3 + joy * 0.6, t, joy > 0.6 ? 0.2 : 1);
      if (joy < 0.2) { this.last ??= t; if (t - this.last > this.nextChant) { this.last = t; this.nextChant = between(35, 70); if (!this.shouts.size) this.shout('chant', 0.3); } }
    } else if (this.c) { const t = this.c.currentTime; this.crowd.gain.setTargetAtTime(0.1 + joy * 0.75, t, joy > 0.6 ? 0.15 : 0.9); this.bands[0].frequency.setTargetAtTime(420 + joy * 260, t, 0.4); } }
  quiet() { if (this.c) { const t = this.c.currentTime; this.wash?.gain.setTargetAtTime(0, t, 0.3); this.crowd.gain.setTargetAtTime(0, t, 0.3); this.murmur.gain.setTargetAtTime(0, t, 0.3); for (const { s, g } of this.shouts) { g.gain.setTargetAtTime(0, t, 0.2); s.stop(t + 1); } this.shouts.clear(); } }
  thump(p = 0.5, f = 150, len = 0.12) {
    if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f + p * 60, t); o.frequency.exponentialRampToValueAtTime(48, t + len); g.gain.setValueAtTime(0.22 + p * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + 0.02);
    this.hiss(0.05 + p * 0.14, 1800, 0.05);
  }
  hiss(v, f, len) { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random() * 3, len + 0.05); }
  // Something fast going by: noise and a tone that slide from one pitch to the other.
  whoosh(f0, f1, len, v) { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 1.4; for (const p of [b.frequency, o.frequency]) { p.setValueAtTime(f0, t); p.exponentialRampToValueAtTime(f1, t + len); } g.gain.setValueAtTime(0.02, t); g.gain.linearRampToValueAtTime(v, t + len * (f1 < f0 ? 0.95 : 0.25)); g.gain.linearRampToValueAtTime(0.001, t + len + 0.1); og.gain.value = 0.12; o.connect(og); og.connect(g); s.connect(b); b.connect(g); g.connect(this.out); s.start(t); o.start(t); s.stop(t + len + 0.15); o.stop(t + len + 0.15); }
  whistle(times = 1, long = 0.35) {
    if (!this.c) return; if (this.play('whistle-' + (long > 0.5 ? 3 : long > 0.25 ? 2 : 1), { v: 0.5 })) return; const c = this.c; let t = c.currentTime + 0.02;
    for (let i = 0; i < times; i++) { const L = i === times - 1 ? long * 1.6 : long, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + L); g.gain.linearRampToValueAtTime(0, t + L + 0.04); g.connect(this.out);
      for (const f of [2350, 2480]) { const o = c.createOscillator(), w = c.createOscillator(), wg = c.createGain(); o.type = 'triangle'; o.frequency.value = f; w.frequency.value = 38; wg.gain.value = 70; w.connect(wg); wg.connect(o.frequency); o.connect(g); o.start(t); w.start(t); o.stop(t + L + 0.05); w.stop(t + L + 0.05); } t += L + 0.14; }
  }
  ping() { if (!this.c || this.play('post', { v: 0.9 })) return; const c = this.c, t = c.currentTime; for (const [f, v] of [[720, 0.25], [1530, 0.12], [2710, 0.06]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.62); } }
  // A crowd voice: noise through a mouth-like filter that slides from one pitch to another.
  voice(v, f0, f1, len, rise = 0.12) {
    if (!this.c) return; const c = this.c, t = c.currentTime;
    for (const [m, g0, q] of [[1, 1, 2.2], [2.3, 0.35, 3]]) {
      const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0 * m, t); b.frequency.exponentialRampToValueAtTime(f1 * m, t + len);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(v * g0, t + rise); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random() * 3); s.stop(t + len + 0.05);
    }
  }
  ooh(v = 0.7) { if (this.real) return void this.shout('ooh-' + (Math.random() < 0.5 ? 1 : 2), v); this.voice(v, 520, 340, 0.75); }
  // A drum roll while the bunker checks: quick low thumps until the verdict (stopRoll) or the end of the roll.
  roll(len = 3.2) { this.stopRoll(); if (!this.c || !this.on) return; const end = performance.now() + len * 1000; this.rollT = setInterval(() => { if (performance.now() > end) this.stopRoll(); else this.thump(0.12, 96, 0.06); }, 75); }
  stopRoll() { clearInterval(this.rollT); this.rollT = 0; }
  cheer(v = 0.9) { if (this.real) return void (this.shout('cheer', v), this.shout('applause', v * 0.6, 0.2, true)); this.voice(v, 620, 980, 1.5, 0.2); }
  groan(v = 0.7) { if (this.real) return void this.shout('ooh-2', v * 0.7); this.voice(v, 460, 230, 1.2, 0.18); }
  roar() { if (this.real) { this.play('boom', { v: 0.7 }); this.shout('goal-' + (1 + ((Math.random() * 3) | 0)), 0.85, 0.05); this.shout('eruption', 0.95, 0.1, true); return; } this.voice(1.5, 560, 900, 3.2, 0.25); this.hiss(0.3, 3200, 0.5); }
  siren() { // two tones, low and high, twice
    if (!this.c) return; const c = this.c, t0 = c.currentTime + 0.02, L = 0.42, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; lp.connect(g); g.connect(this.out);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.13, t0 + 0.05); g.gain.setValueAtTime(0.13, t0 + L * 4 - 0.1); g.gain.linearRampToValueAtTime(0, t0 + L * 4);
    for (const d of [0, 4]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = d * 3; for (let i = 0; i < 4; i++) o.frequency.setValueAtTime(i % 2 ? 466 : 370, t0 + i * L); o.connect(lp); o.start(t0); o.stop(t0 + L * 4 + 0.05); }
  }
  // The sea at the Beach Drill, in place of the crowd: a slow wash that comes and goes.
  beach(on) { this.sea = on; if (!on || !this.c) { this.wash?.gain.setTargetAtTime(0, this.c.currentTime, 0.3); return; } if (!this.wash) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = (this.wash = c.createGain()), lfo = c.createOscillator(), d = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 620; g.gain.value = 0; const w = c.createGain(); w.gain.value = 0.6; lfo.frequency.value = 0.14; d.gain.value = 0.35; lfo.connect(d); d.connect(w.gain); s.connect(f); f.connect(w); w.connect(g); g.connect(this.out); s.start(); lfo.start(); } this.wash.gain.setTargetAtTime(0.16, this.c.currentTime, 0.8); }
  // Fireworks: n of them, the first after `wait` seconds.
  party(n, wait) { for (let i = 0; i < n; i++) setTimeout(() => { const v = between(0.25, 0.5); this.thump(v, between(60, 95), 0.35); this.hiss(v * 0.8, between(700, 1500), 0.25); setTimeout(() => { for (let j = 0; j < 4; j++) setTimeout(() => this.hiss(0.07, between(3500, 6500), 0.05), j * between(40, 90)); }, 180); }, (wait + i * 0.21) * 1000); }
  onEvents(ev) {
    let blow = 0; // one whistle at a time, the longest that was asked for
    const has = (t) => ev.some((e) => e.type === t);
    for (const e of ev) switch (e.type) {
      case 'pass': this.hiss(e.long ? 0.12 : 0.08, 1100, 0.14); break;
      case 'catch': this.thump(e.high ? 0.22 : 0.08, 180, 0.06); break;
      case 'kick': if (e.wild) this.whoosh(320, 2600, 1.3, 0.55); this.play('kicks', { v: 0.5 + Math.min(1, e.power ?? 0.5) * 0.6, rate: between(0.92, 1.04), from: ((Math.random() * KICKS) | 0) * KICK, len: KICK }); this.thump(0.4 + Math.min(1, e.power ?? 0.5) * 0.55, 130, 0.16); break;
      case 'bounce': this.thump(Math.min(0.3, e.power / 30), 120, 0.07); break;
      case 'tackle': this.thump(e.big ? 0.95 : 0.42, e.big ? 85 : 105, e.big ? 0.24 : 0.14); this.hiss(e.big ? 0.3 : 0.14, 600, 0.18); if (e.big) this.ooh(); break;
      case 'break': case 'miss': this.thump(0.2, 120, 0.08); break;
      case 'step': this.hiss(0.05, 900, 0.1); break;
      case 'knockon': this.thump(0.28, 200, 0.07); this.groan(0.35); blow = Math.max(blow, 0.16); break;
      case 'loose': this.thump(0.28, 200, 0.07); break;
      case 'linebreak': case 'intercept': if (this.real) this.shout('cheer', 0.55); else this.voice(0.6, 480, 760, 1.1); break;
      case 'comet': this.whoosh(300, 2600, 1.6, 0.5); this.ooh(0.8); break;
      case 'cometspace': this.whoosh(90, 210, 2.4, 0.3); setTimeout(() => this.whoosh(210, 90, 2.5, 0.3), 2400); break;
      case 'cometfall': this.whoosh(2800, 160, 1.6, 0.75); break;
      case 'impact': this.play('boom', { v: 1 }); this.thump(1, 46, 0.9); this.thump(0.8, 90, 0.4); this.hiss(0.6, 300, 1.1); this.hiss(0.35, 1400, 0.5); if (e.gone.length) this.roar(); else this.ooh(1); break;
      case 'mars': this.play('boom', { v: 0.9 }); this.thump(1, 52, 0.8); this.hiss(0.7, 900, 0.25); this.ooh(1); break;
      case 'marspart': if (e.part === 1) this.whoosh(260, 2900, 1.05, 0.6); else if (e.part === 2) this.whoosh(90, 260, 1.9, 0.3); else if (e.part === 3) setTimeout(() => { this.play('boom', { v: 0.8, rate: 0.7 }); this.thump(1, 40, 1); }, 320); else if (e.part === 4) this.whoosh(120, 900, 1.5, 0.35); else this.whoosh(2800, 160, 0.85, 0.75); break;
      case 'marsback': this.play('boom', { v: 1 }); this.thump(1, 46, 0.9); this.hiss(0.6, 300, 1.1); this.roar(); this.party(3, 0.8); break;
      case 'slam': this.wild = true; this.whoosh(240, 2400, 0.9, 0.55); this.hiss(0.4, 500, 0.6); break;
      case 'boomerang': for (let i = 0; i < 5; i++) setTimeout(() => this.whoosh(i % 2 ? 900 : 420, i % 2 ? 420 : 900, 0.45, 0.35), i * 480); break;
      case 'bonk': this.thump(0.7, 160, 0.1); this.hiss(0.2, 900, 0.08); break;
      case 'clones': for (let i = 0; i < 9; i++) setTimeout(() => { this.thump(0.3, e.on ? 240 + i * 30 : 480 - i * 30, 0.06); this.hiss(0.12, 2200, 0.07); }, i * 60); if (e.on) this.cheer(0.9); break;
      case 'stomp': this.whoosh(300, 1300, 0.6, 0.35); break;
      case 'quake': this.play('boom', { v: 1, rate: 0.8 }); this.thump(1, 38, 1.2); this.hiss(0.5, 240, 1.3); this.ooh(1); break;
      case 'splash': this.hiss(0.5, 700, 0.5); this.hiss(0.25, 2400, 0.35); this.thump(0.4, 90, 0.16); break;
      case 'lock': this.play('kicks', { v: 0.22, rate: 1.5, len: 0.12 }); break;
      case 'post': this.ping(); this.ooh(0.5); break;
      case 'try': this.roar(); blow = 0.8; if (e.wild) { this.play('boom', { v: 0.8 }); this.party(13, 0.75); } break;
      case 'goal': if (e.good && e.wild) this.party(9, 0.6); if (e.good) this.cheer(e.kind === 'field' ? 1.1 : 0.8); else this.groan(); break;
      case 'heldup': this.ooh(0.6); blow = Math.max(blow, 0.2); break;
      case 'fire': this.cheer(1); break;
      case 'forward': case 'scrum': case 'handover': case 'penalty': case 'sinbin': case 'dead': case 'touch': blow = Math.max(blow, e.type === 'penalty' ? 0.32 : 0.14); break;
      case 'whistle': blow = Math.max(blow, e.long ? 0.6 : 0.14); break;
      case 'bunker': this.stopRoll(); if (e.verdict === 'try') this.cheer(0.95); else if (e.verdict) this.groan(0.9); break;
      case 'siren': this.siren(); this.rang = true; break;
      case 'kickoff': this.rang = false; break;
      case 'half': case 'full': if (!this.rang && !has('siren')) this.siren(); else blow = 0.8; this.rang = false; break;
    }
    if (blow && this.c && this.c.currentTime > (this.blown ?? 0)) { this.blown = this.c.currentTime + blow * 1.6 + 0.25; this.whistle(1, blow); }
  }
}
