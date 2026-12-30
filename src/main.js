// Starts everything and runs the clock. The parts stay separate:
//   sim/ rules and physics   render/ drawing   ui/ screens   input/ controls   audio/ sound and commentary   data/ teams
import * as T from '../vendor/three.js';
import { createMatch, step, dirOf, DT, FORMATIONS, PLAYS, DEFENCES } from './sim/index.js';
import { findTeam, pickKits, pickLineup } from './data/teams.js';
import { faceReady, loadStar, saveStar, starPlayer } from './data/joey.js';
import { MatchView } from './render/view.js';
import { Tape } from './render/tape.js';
import { Showroom } from './render/showroom.js';
import { Input, stopZoom } from './input/input.js';
import { Sound } from './audio/sound.js';
import { Commentary } from './audio/commentary.js';
import * as onlineScreens from './ui/online.js';
import { withFriends } from './net/play.js';
import { GuestGame } from './net/games.js';
import { Hud } from './ui/hud.js';
import * as screens from './ui/menus.js';
import { camera } from './ui/freecam.js';
import { replay } from './ui/replay.js';
import { compScreens } from './ui/comps.js';
import { extraScreens } from './ui/extras.js';
import { awardMatch, levelNow } from './data/progress.js';

const SCREENS = { ...screens, camera, replay, ...onlineScreens, ...compScreens, ...extraScreens }; // every screen app.go(name) can open

const $ = (id) => document.getElementById(id);
const SAVE = 'enjoey.match.v1';
const DEFAULTS = { difficulty: 'easy', format: 7, half: 120, star: true, rules: 'arcade', weather: 'fine', mine: 'bulldogs', theirs: 'eels', players: 1, replays: true, look: 'behind' };

class App {
  constructor() {
    stopZoom();
    try { this.opts = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SAVE)) }; } catch { this.opts = { ...DEFAULTS }; }
    this.opts.players = 1; if (!FORMATIONS[this.opts.format]) this.opts.format = DEFAULTS.format;
    this.star = loadStar(); faceReady.then((i) => { if (i) this.redress(); }); this.sound = new Sound(); this.sound.wantSong = 0.42; try { this.sound.musicOff = localStorage.getItem('enjoey.music') === 'off'; } catch { /* on */ }
    const r = (this.r = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }));
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
    const small = Math.min(screen.width, screen.height) < 500;
    this.quality = small ? 'low' : 'high'; this.maxRatio = Math.min(devicePixelRatio || 1, small ? 2 : 1.75); this.ratio = Math.min(this.maxRatio, 1.5);
    this.realReady = import('./star/players.js').then(async (p) => { await p.ready(); let simple = false; try { simple = localStorage.getItem('enjoey.simple') === '1'; } catch { /* storage is off */ } this.real = simple ? null : p; }).catch((e) => { console.warn('The realistic players did not load', e); this.real = null; });
    this.room = new Showroom(r); this.input = new Input($('touch')); this.input.onPause = () => this.pause();
    this.hud = new Hud($('hud'), () => this.pause(), () => this.nextLook()); this.hud.onPower = (id) => { this.input.tPlay = id; }; this.hud.sideNames = () => this.view?.sideNames() ?? ['Far side', 'Near side']; this.talk = new Commentary((c) => this.hud.caption(c), this.sound);
    this.mode = 'menu'; this.acc = 0; this.slow = 0; this.frames = 0; this.time = 0;
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    for (const t of ['pointerup', 'keydown', 'touchend']) addEventListener(t, () => this.sound.unlock(), { capture: true, passive: true });
    addEventListener('keydown', () => { this.keys = true; this.skipReplay(); }, true); addEventListener('pointerdown', () => { this.keys = false; this.skipReplay(); }, true); // move focus for keyboard players only; any press skips a replay
    document.addEventListener('visibilitychange', () => { this.friends?.hidden(document.hidden); if (document.hidden) { this.pause(); this.sound.c?.suspend?.(); } else this.sound.c?.resume?.().catch(() => {}); });
  }

  async init() {
    this.teams = await Promise.all([findTeam(this.opts.mine), findTeam(this.opts.theirs)]);
    if (!this.teams[0]) this.teams[0] = await findTeam(DEFAULTS.mine); if (!this.teams[1]) this.teams[1] = await findTeam(DEFAULTS.theirs);
    this.dress(); this.resize(); if (!this.followLink()) await this.go('home');
    $('loading').remove(); this.prev = performance.now(); if (!new URLSearchParams(location.search).has('still')) requestAnimationFrame((t) => this.frame(t)); document.title = 'EnJoey Rugby';
  }

  // --- choices
  set(o) { Object.assign(this.opts, o); if ('format' in o || 'mine' in o) this.line = null; try { localStorage.setItem(SAVE, JSON.stringify(this.opts)); } catch { /* fine */ } }
  setTeam(side, t) { if (this.pickFor != null && this.friends) { this.pickFor = null; this.setRoom({ club: [side, t.id] }); return; } this.teams[side] = t; this.set(side ? { theirs: t.id } : { mine: t.id }); if (!side) this.dress(); }
  starInfo() { return (this._star ??= starPlayer(this.star, levelNow())); }
  setStar(o, look) { this.star = { ...this.star, ...o, look: { ...this.star.look, ...look } }; saveStar(this.star); clearTimeout(this.dt); this.dt = setTimeout(() => this.dress(), 60); this.freshStar(); }
  freshStar() { this._star = null; if (this.line) this.line = this.line.map((p) => (p.star ? this.starInfo() : p)); }
  redress() { this.freshStar(); if (this.teams?.[0]) this.dress(); } // his photo has arrived
  dress() { this.room.show(this.starInfo(), this.teams[0].kits.home); }
  lineup(side) { return side ? pickLineup(this.teams[1], this.opts.format) : (this.line ??= pickLineup(this.teams[0], this.opts.format, this.opts.star ? this.starInfo() : null)); }
  setLineup(l) { this.line = l; }
  infoOf(i) { return i == null || i < 0 ? null : this.lineups[Math.floor(i / this.match.format)][i % this.match.format]; }
  toggleSound() { this.sound.setOn(!this.sound.on); if (!this.sound.on) this.talk.quiet(); if (this.mode === 'menu') this.go('home', true); }
  toggleMusic() { const s = this.sound; s.musicOff = !s.musicOff; try { localStorage.setItem('enjoey.music', s.musicOff ? 'off' : 'on'); } catch { /* fine */ } s.music(s.wantSong ?? 0.42); if (this.mode === 'menu') this.go('home', true); }
  setLook(v) { this.set({ look: v }); if (this.view) { this.view.look = v; this.view.snap = true; } }
  nextLook() { const L = ['behind', 'side', 'top'], v = L[(L.indexOf(this.opts.look ?? 'behind') + 1) % 3]; this.setLook(v); this.hud.caption({ text: { side: 'Side view', top: 'Top-down view', behind: 'Behind your team' }[v] }); }
  toggleVoice() { this.talk.setOn(!this.talk.on); if (this.mode === 'menu') this.go('home', true); }
  skipReplay() { if (this.mode === 'match' && this.view?.replaying) { this.view.stopReplay?.(); this.input.readAll(this.nHumans); } } // the press that skips it is not a play

  // --- moving between screens
  async go(name, arg) { this.screen = name; if (name !== 'star') this.room.close = 0; this.room.play = name !== 'star'; $('menu').className = 'show ' + name; await SCREENS[name](this, $('menu'), arg); if (this.keys) $('menu').querySelector('button.big')?.focus({ preventScroll: true }); }
  // A match with its own teams and settings. `opts` overrides the saved quick-match choices for this match only; `ctx` (kind, title,
  // onResult(m), next(), back) is kept until the next match. Quick matches (play) use the saved choices and line-up.
  playWith(ask = {}) {
    if (this.real === undefined) { // the realistic players are still arriving: say so, and start as soon as they are here
      if (!this.waiting) { const n = Object.assign(document.createElement('div'), { className: 'arriving', textContent: 'The players are coming out…' }); n.setAttribute('role', 'status'); document.body.append(n); this.realReady.then(() => { n.remove(); const w = this.waiting; this.waiting = null; if (this.mode === 'menu') this.playWith(w); }); }
      this.waiting = ask; return;
    }
    const { teams = this.teams, opts = {}, ctx = null, quick = false } = ask;
    this.view?.dispose(); this.view = null; this.game = null;
    const o = quick ? this.opts : { ...this.opts, ...opts }, side = (this.mySide = o.side ?? 0);
    this.ctx = ctx; this.run = o; this.matchTeams = teams; this.lastAward = null; this.resultNote = null;
    const star = (k) => (k === side && o.star ? (ctx ? starPlayer({ ...this.star, ridiculous: false }, levelNow()) : this.starInfo()) : null); /* competitions, challenges and drills are always played normally */ // Joey plays for the player's side
    this.lineups = [0, 1].map((k) => (quick ? this.lineup(k) : pickLineup(teams[k], o.format, star(k))));
    const kits = pickKits(teams[0], teams[1]);
    const humans = o.players === 'vs' ? [{ team: 0 }, { team: 1 }] : o.players === 'coop' ? [{ team: side }, { team: side }] : [{ team: side }]; this.nHumans = humans.length; this.replayIn = -1; this.lastPhase = '';
    this.match = createMatch({ format: o.format, rules: o.rules, weather: o.weather, difficulty: o.difficulty, half: o.half, ridiculous: !ctx && !!this.star.ridiculous, seed: (Math.random() * 2 ** 31) | 0, humans,
      lineups: this.lineups.map((l) => l.map((p) => ({ id: p.id, ratings: p.ratings, height: p.height, size: p.size, foot: p.foot, star: p.star, pos: p.pos, role: p.role, cele: p.cele }))), ...(o.extra ?? {}) });
    this.view = new MatchView(this.r, { match: this.match, lineups: this.lineups, kits, teams, quality: this.quality, real: this.real }); this.view.tape = new Tape(this.view); // the last half minute, for the replay screen
   
    this.hud.start(teams, kits, (i) => this.infoOf(i), this.nHumans); this.mode = 'match'; this.acc = 0; this.resize();
    $('menu').className = ''; this.input.setActive(true); document.activeElement?.blur(); this.sound.beach(!!this.match.beach); if (!this.match.beach) this.sound.whistle(1); this.talk.lineupHas = this.lineups.some((l) => l.some((p) => p.star)); if (!this.match.drill) this.talk.start(this.match, this.matchTeams.map((t) => t.id)); this.view.look = this.opts.look ?? 'behind'; this.view.mine = side; this.tune = -1;
  }
  // A match with friends (net/play.js): the same screen and sounds, but this.game moves it on.
  beginOnline({ teams, lineups, kits, settings }) {
    this.view?.dispose(); this.match = this.game.match; const side = (this.mySide = this.friends.me?.side ?? 0); this.ctx = null; this.run = { ...settings, replays: false }; this.matchTeams = teams; this.lastAward = this.resultNote = null; this.lineups = lineups; this.nHumans = 1; this.replayIn = -1; this.lastPhase = '';
    this.view = new MatchView(this.r, { match: this.match, lineups, kits, teams, quality: this.quality, real: this.real }); this.view.look = this.opts.look ?? 'behind'; this.view.online = true; this.view.mine = side; this.tune = -1;
    this.hud.start(teams, kits, (i) => this.infoOf(i), 1); this.mode = 'match'; this.acc = 0; this.resize(); $('menu').className = ''; this.input.setActive(true); this.sound.whistle(1); this.talk.lineupHas = lineups.some((l) => l.some((p) => p.star)); this.talk.start(this.match, teams.map((t) => t.id));
  }
  turnHint() { if (innerHeight > innerWidth && this.input.usedTouch && !this.hinted) { this.hinted = true; const n = Object.assign(document.createElement('div'), { className: 'netwait turn', textContent: 'Turn your phone sideways to see the whole line' }); document.body.append(n); setTimeout(() => n.remove(), 4000); } }
  play() { this.playWith({ quick: true }); this.turnHint(); }
  pause() { if (this.mode !== 'match' || this.match.phase === 'full') return; if (this.game) { this.input.setActive(false); return this.go('pause'); } // friends play on: only the menu opens
    this.mode = 'paused'; this.input.setActive(false); this.sound.quiet(); this.talk.quiet(); this.tune = -1; this.sound.music(0.2); this.go('pause'); }
  resume() { this.screen = ''; this.mode = 'match'; $('menu').className = ''; this.input.setActive(true); this.prev = performance.now(); }
  endMatch() {
    this.mode = 'result'; if (this.view?.tape) this.view.tape.over = true; this.sound.music(0.42); this.input.setActive(false); this.hud.hide(); const m = this.match;
    try { this.lastAward = this.ctx?.kind === 'drill' ? null : awardMatch(this, m); } catch (e) { console.error(e); } // Joey's XP and badges (a drill pays its own XP)
    if (this.lastAward) { this.freshStar(); if (this.lastAward.levelUp) this.dress(); }
    const note = this.ctx?.onResult?.(m); this.resultNote = typeof note === 'string' ? note : null; // a competition records the game here
    this.go('result');
  }
  // Test helper: ends the current match with a made-up score through endMatch, the same path as a real result.
  simResult(a, b) { const m = this.match; if (!m) return false; this.view?.stopReplay?.(); m.score = [a, b]; m.phase = 'full'; m.phaseT = 4; this.endMatch(); return true; }
  // Leave match: a special match goes back to ctx.back (or home) and is not a result; a quick match goes to set-up.
  quit() { if (this.game) return this.leaveRoom(); const c = this.ctx; this.leave(); this.ctx = null; this.resultNote = null; if (c) this.go(c.back ?? 'home'); else this.go('setup'); }
  leave() { this.waiting4(false); this.mode = 'menu'; this.view?.dispose(); this.view = null; this.hud.hide(); this.input.setActive(false); this.sound.quiet(); this.talk.quiet(); this.sound.music(0.42); }

  resize() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.room.resize(w, h); this.view?.resize(w, h); }

  // --- every frame
  tick(dt) { // advance the match by dt seconds and draw it
    const m = this.match, evs = [], v = this.view, bunker = m.phase === 'bunker', replays = (this.run ?? this.opts).replays !== false;
    if (this.mode === 'match') {
      if (this.replayIn >= 0 && (this.replayIn -= dt) < 0) { this.replayIn = -1; v.startReplay?.(3.2, 0.45); }
      if (v.replaying && !bunker) { this.acc = 0; this.input.readAll(this.nHumans); } // a replay plays instead of the match; presses are dropped
      else {
        this.acc = Math.min(this.acc + dt, 0.1);
        while (this.acc >= DT) {
          this.acc -= DT; v.beforeStep(); const ins = this.input.readAll(this.nHumans).map((i) => v.steer(i)); let ev; if (this.game) ev = this.game.step(ins[0]); else { step(m, ins); ev = m.events; }
          if (ev.length) { evs.push(...ev); v.onEvents(ev); }
        }
      }
      if (replays && !m.ridiculous /* the fireworks are the show */ && (evs.some((e) => e.type === 'try') || (bunker && this.lastPhase !== 'bunker'))) this.replayIn = 0.7;
      if (bunker && this.lastPhase !== 'bunker') this.sound.roll(); else if (!bunker && this.lastPhase === 'bunker') this.sound.stopRoll();
      this.lastPhase = m.phase;
      this.pads(m);
      this.sound.onEvents(evs); this.hud.onEvents(evs, m); if (!m.drill) this.talk.onEvents(evs, (i) => this.infoOf(i), dt, m); { const v = m.phase === 'half' || m.phase === 'full' ? 0.3 : m.phase === 'score' ? 0.16 : m.phase === 'set' && m.period === 1 && m.time < 1 ? 0.24 : 0; if (v !== this.tune) { this.tune = v; this.sound.music(v, v ? 0.4 : 1.2); } } /* music for the run-out, tries and breaks */ this.hud.update(m, dt); this.hud.replay(!!v.replaying); this.sound.level(m.beach ? -1 : v.joy);
      if (this.game) { this.watchHost(); this.waiting4(this.game.waiting && this.game instanceof GuestGame); if (m.phase === 'full' && m.phaseT > 5 && !this.told) { this.told = true; this.onlineOver(); } else if (m.phase !== 'full') this.told = false; }
      else if (m.phase === 'full' && m.phaseT > 3) this.endMatch();
    }
    v.draw(this.mode === 'paused' ? 0 : dt, this.acc / DT);
  }
  waiting4(on) { if (on && !this.netNote) { this.netNote = Object.assign(document.createElement('div'), { className: 'netwait', textContent: 'Waiting for your friend’s device…' }); document.body.append(this.netNote); } else if (!on && this.netNote) { this.netNote.remove(); this.netNote = null; } }
  pads(m) { // which touch buttons make sense right now
    const me = this.mySide ?? 0, b = m.ball, p = m.players[b.owner]; let own = m.set.team; // the same reading as the match: whoever has it, is about to catch it, or can chase the other side's kick
    if (m.phase === 'ruck' || m.phase === 'scrum') own = m.ruck?.team ?? own; else if (m.phase === 'set' && m.restart) own = m.restart.team; else if (p) own = p.team; else if (b.target >= 0) own = b.lastTeam; else if (b.kick) own = 1 - b.kick.team;
    { const p = m.players[m.controllers[0]?.player]; if (p) this.input.setEnergy(m.rules === 'arcade' ? (p.spent ? Math.min(0.2, p.turbo) : p.turbo) : p.stamina); }
    if (m.beach) this.input.mode(m.beach.stage === 'aim' ? 'goalkick' : 'watch'); else if (m.phase === 'goalkick') this.input.mode(m.goalKick?.human && (m.goalKick.ctrl ?? 0) === 0 && m.goalKick.stage === 'aim' ? (m.goalKick.charge >= 0 ? 'goalpower' : 'goalkick') : 'watch'); else { const c = m.players[m.ball.owner], line = c && m.phase === 'play' && own === me && m.controllers[0]?.player === c.i && c.x * (c.team === 0 ? 1 : -1) * m.ends > m.pitch.length / 2; this.input.mode(line ? 'ingoal' : own === me ? 'play' : 'defend'); }
    { const call = m.phase === 'ruck' || (m.phase === 'set' && m.restart?.type === 'tap'); this.input.setPlays(m.drill ? null : own === me ? (call ? 'attack' : null) : m.phase === 'ruck' || m.phase === 'scrum' ? 'defence' : null, own === me ? PLAYS.indexOf(m.set.play ?? '-') : DEFENCES.indexOf(m.dcall?.[me] ?? '-')); }
    this.input.setSides(this.view.sideNames()); this.input.setDrop(!!p && p.i === m.controllers[0]?.player && m.phase === 'play' && Math.hypot((dirOf(m, me) * m.pitch.length) / 2 - p.x, p.z) < 4 * m.pitch.ten);
  }
  frame(t) {
    requestAnimationFrame((q) => this.frame(q));
    const raw = Math.max(0, (t - this.prev) / 1000), dt = Math.min(0.1, raw); this.prev = t;
    if (this.view && ['menu'].includes(this.mode) === false && !(this.mode === 'result' && this.screen !== 'result' && this.screen !== 'replay')) this.tick(dt); else this.room.draw(dt);
    this.adapt(raw);
  }
  // Trade sharpness for smoothness when a device struggles. If a match still crawls at the lowest sharpness, this device gets the simpler players from the next match on.
  adapt(dt) {
    if (dt > 0.25 || !dt) return; this.time += dt; if (++this.frames < 50) return;
    const fps = this.frames / this.time; this.frames = this.time = 0; let r = this.ratio;
    if (fps < 48) r = Math.max(0.7, r * 0.87); else if (fps > 57 && ++this.slow > 6 && r < this.maxRatio && !this.dropped) { r = Math.min(this.maxRatio, r * 1.12); this.slow = 0; }
    if (r < this.ratio) this.dropped = true;
    if (this.mode === 'match' && this.view && this.real && this.ratio <= 0.72 && fps < 24) { if ((this.crawl = (this.crawl ?? 0) + 1) >= 6) { this.real = null; try { localStorage.setItem('enjoey.simple', '1'); } catch { /* only for now */ } } } else this.crawl = 0;
    if (Math.abs(r - this.ratio) > 0.02) { this.ratio = r; this.resize(); }
  }
}

withFriends(App.prototype);
const app = new App(); globalThis.enjoey = app;
app.init().catch((e) => { console.error(e); const l = $('loading'); if (l) l.textContent = 'EnJoey Rugby could not start. Check the internet connection, then reload the page.'; });
