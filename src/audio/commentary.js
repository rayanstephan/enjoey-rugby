// Words for what just happened. For now they appear as a caption. The commentary thread can play a
// recorded clip for the same moment: every call carries the kind of event, the player and the text.
const pick = (a) => a[(Math.random() * a.length) | 0];
const LINES = {
  try: ['TRY! {p} is over!', '{p} crashes over the line!', 'They can’t stop {p}!', '{p} dives in to score!'],
  conversion: ['{p} adds the extra two!', 'Straight through the middle from {p}!', 'The flags are up! Good kick, {p}.'],
  noconversion: ['{p} pulls it wide.', 'No good from {p}.', 'Just the four points this time.'],
  penaltygoal: ['{p} kicks the penalty. Two points!', 'Never in doubt from {p}!'],
  nopenaltygoal: ['{p} misses the penalty!', 'Wide of the posts from {p}!'],
  field: ['{p} slots the field goal!', 'What a drop kick from {p}!', 'Over it goes! {p} takes the points!'],
  nofield: ['{p}’s drop kick is off target!', 'Not this time for {p}.'],
  hit: ['What a hit from {p}!', 'OOF! {p} rattles the runner!', 'Huge shot from {p}!'],
  break: ['{p} is through the line!', '{p} has found a gap!', 'Look at {p} go!'],
  intercept: ['{p} picks it off!', 'Intercepted by {p}!', '{p} read that perfectly!'],
  kick4020: ['A 40/20! What a kick!', 'It’s a 40/20! They keep the ball!'],
  kick2040: ['A 20/40! What a kick!', 'A 20/40, right from their own end!'],
  knockon: ['{p} knocks it on!', 'It slips away from {p}!', 'Dropped by {p}!'],
  forward: ['That pass went forward!', 'Forward from {p}!'],
  heldup: ['Held up over the line!', '{p} can’t get it down!'],
  sinbin: ['{p} is off to the sin bin!', 'Ten minutes for {p}!'],
  last: ['That’s the last tackle. Ball goes over.', 'They held them out for six!'],
  fire: ['They are ON FIRE!', 'Two in a row! Too hot to handle!'],
  golden: ['Golden point! Next score wins!', 'All square! It’s golden point!'],
  siren: ['There’s the siren! Last play.', 'Time is up! Play on until the ball is dead.'],
  post: ['Off the upright!', 'It hits the post!'],
  skill: ['{p} with the footwork!', 'Look at {p} go!'],
  bunker: ['Upstairs it goes. The bunker is checking.', 'Over to the video referee.'],
  bunkerTry: ['The bunker says try!', 'Good call. That one is a try.'],
  bunkerNo: ['No try. The bunker rules it out.', 'Sent back. No try.'],
};
export class Commentary {
  constructor(show, sound) { this.show = show; this.sound = sound; this.wait = 0; try { this.on = localStorage.getItem('enjoey.voice') !== 'off'; } catch { this.on = true; } }
  setOn(v) { this.on = v; try { localStorage.setItem('enjoey.voice', v ? 'on' : 'off'); } catch { /* ignore */ } if (!v) this.quiet(); }
  quiet() { try { globalThis.speechSynthesis?.cancel(); } catch { /* speech may be refused */ } }
  // Speaks a caption line when the browser has speech. A line waits for one still being said, unless it is a try: that cuts in.
  speak(text, cut) {
    try {
      const s = globalThis.speechSynthesis, U = globalThis.SpeechSynthesisUtterance;
      if (!this.on || !s || !U || (this.sound && !this.sound.on)) return;
      if ((s.speaking || s.pending) && !cut) return;
      if (cut) s.cancel();
      const u = new U(text), vs = s.getVoices?.() ?? [], pick = (p) => vs.find((v) => v.lang?.startsWith(p));
      u.rate = 1.1; u.volume = 0.9; u.voice = pick('en-AU') ?? pick('en-GB') ?? pick('en') ?? null; s.speak(u);
    } catch { /* fail silently */ }
  }
  say(kind, player) { const text = pick(LINES[kind]).replace('{p}', player?.name ?? 'the kicker'); this.show({ kind, player, text }); this.speak(text, kind === 'try' || kind === 'bunkerTry'); this.wait = 2.2; }
  onEvents(ev, info, dt) {
    this.wait -= dt;
    for (const e of ev) {
      const p = info(e.p);
      if (e.type === 'try') this.say('try', p);
      else if (e.type === 'goal') this.say((e.good ? '' : 'no') + { conversion: 'conversion', penalty: 'penaltygoal', field: 'field' }[e.kind], p);
      else if (e.type === 'bunker') this.say(e.verdict === 'try' ? 'bunkerTry' : e.verdict ? 'bunkerNo' : 'bunker');
      else if (e.type === 'golden') this.say('golden');
      else if (e.type === 'fire' && e.team >= 0) this.say('fire');
      else if (e.type === 'sinbin') this.say('sinbin', p);
      else if (e.type === 'touch' && (e.kind === '4020' || e.kind === '2040')) this.say('kick' + e.kind);
      else if (this.wait > 0) continue;
      else if (e.type === 'intercept') this.say('intercept', p);
      else if (e.type === 'linebreak') this.say('break', p);
      else if (e.type === 'tackle' && e.big) this.say('hit', p);
      else if (e.type === 'heldup') this.say('heldup', p);
      else if (e.type === 'knockon') this.say('knockon', p);
      else if (e.type === 'forward') this.say('forward', p);
      else if (e.type === 'handover' && e.why === 'last') this.say('last');
      else if (e.type === 'post') this.say('post');
      else if (e.type === 'siren') this.say('siren');
      else if (e.type === 'step' && p?.star && Math.random() < 0.35) this.say('skill', p);
    }
  }
}
