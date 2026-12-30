// Units everywhere in src/sim: metres, seconds, radians.
// x runs try line to try line, z runs touchline to touchline, y is up.
export const DT = 1 / 60;
export const BALL_R = 0.13;
export const GRAVITY = 9.81;

// Feel of the ball. Tune here, not in the code that uses it.
export const BALL = {
  drag: 0.0095,        // quadratic air drag, 1/m
  rollDecel: 3.4,      // grass slowing a rolling ball, m/s^2 (an oval ball does not roll far)
  bounce: 0.5,         // share of vertical speed kept on a bounce
  bounceGrip: 0.74,    // share of forward speed kept on a bounce
  wobble: 0.34,        // how much an oval ball can shoot off line when it bounces
  spinDecay: 0.4,      // per second
  wind: 0.24,          // sideways push on a kicked ball, m/s^2 for each m/s of wind
};

// Feel of the players.
export const RUN = {
  jog: 5.1,            // m/s at pace 75
  sprint: 8.1,         // m/s at pace 75
  turbo: 1.4,          // arcade: sprint compared with a tired sprint (jog x 1.18)
  accel: 9.5,          // m/s^2 from standing; fades to near zero at top speed
  brake: 13,           // m/s^2
  turnGrip: 12.5,      // sideways m/s^2 available when changing direction
  carry: 0.96,         // speed with the ball compared with without
  free: 0.99,          // and once he is through the line
};

export const FORMATS = {
  7: { n: 7, length: 60, width: 40, inGoal: 6, postW: 5.5, barH: 3, postH: 13, ten: 6 },
  9: { n: 9, length: 80, width: 54, inGoal: 7, postW: 5.5, barH: 3, postH: 14, ten: 8 },
  13: { n: 13, length: 100, width: 68, inGoal: 8, postW: 5.5, barH: 3, postH: 16, ten: 10 },
};

// What each ruleset switches on. `retire` is the share of `ten` the defence goes back.
// `grounded`: what a defender gets for grounding an attacking kick in his own in-goal ('twenty' | 'dropout').
export const RULES = {
  arcade: { retire: 0.75, knockOn: false, forward: false, offside: false, penalties: false, golden: false, wind: false, turbo: true, fire: true, jolt: 0.3, grounded: 'twenty', bunker: false },
  full: { retire: 1, knockOn: true, forward: true, offside: true, penalties: true, golden: true, wind: true, turbo: false, fire: false, jolt: 0.13, grounded: 'twenty', bunker: true },
};
export const POINTS = { try: 4, conversion: 2, penalty: 2, field: 1, longField: 2 };
// Celebrations after a try, and the set plays a side can call (index = the input's `play` value).
export const CELEBRATIONS = ['plane', 'slide', 'dance', 'flex', 'spin', 'leap'];
export const JOIN_IN = ['leap', 'flex', 'plane', 'leap', 'dance']; // what the others do when they get to him
export const PLAYS = [null, 'hitup', 'far', 'near', 'crossover', 'back', 'block', 'wide', 'dart'];
export const DEFENCES = [null, 'slide', 'rush', 'umbrella', 'drop']; // called with the same buttons while the other side has the ball

// How long things take, seconds.
export const TIMES = {
  hold: 0.62, holdMore: 0.3,           // tackled player held down, plus a random extra
  getup: 0.72, heel: 0.3,              // back on his feet, ball heeled
  dead: 1.15, tap: 0.75, scrum: 1.7,   // pauses before play goes on
  kickoff: 1.2, human: 7,              // computer kick-off delay; a person has this long
  score: 5, half: 4.5,                 // celebration and half-time
  goalHuman: 60, goalCpu: 1.1, goalDone: 1.3,
  autoGround: 0.12, autoGroundHuman: 1, // over the line: how soon the ball goes down by itself. A person may run it round to the posts, unless somebody is near
  bunker: 3, bunkerEnd: 4,             // the Bunker's verdict comes at 3 s, play carries on at 4 s
};
// Skill drills (one person, no clock): the pause between rounds, the time a round may take, and when a kick is taken for a person who does nothing.
export const DRILL = { pause: 1.2, limit: 12, kickAuto: 10 };
// The match clock runs at full speed in open play and slower while the ruck is being cleared.
export const CLOCK = { play: 1, ruck: 0.2 };

// Everything that makes the computer easier or harder lives in this table.
//  think:   seconds between decisions          err:     aim and handling error multiplier
//  speed:   running speed multiplier           tackle:  tackle attempts per second when close
//  win:     bonus added to tackle success      press:   how many defenders leave the line for the carrier
//  lead:    how well runs are anticipated      react:   seconds before the defence sees a pass
//  icpt:    chance of picking off a pass       big:     share of tackles tried as big hits
//  step:    use of sidesteps and fends         up:      how fast the defensive line comes up, m/s
//  rush:    how close the carrier is before a defender sprints at him, m
//  offload: willingness to pass in a tackle
export const DIFFICULTY = {
  easy:   { think: 0.5, err: 1.4, speed: 0.94, tackle: 4, win: -0.08, press: 2, lead: 0.62, react: 0.4, icpt: 0.05, big: 0.05, step: 0.2, up: 2.8, rush: 2.5, offload: 0.05 },
  medium: { think: 0.27, err: 1, speed: 0.97, tackle: 5.5, win: -0.07, press: 2, lead: 0.7, react: 0.28, icpt: 0.12, big: 0.09, step: 0.5, up: 3.1, rush: 3.5, offload: 0.1 },
  hard:   { think: 0.14, err: 0.65, speed: 1.04, tackle: 9, win: 0.01, press: 2, lead: 1, react: 0.08, icpt: 0.22, big: 0.1, step: 0.8, up: 3.9, rush: 5, offload: 0.15 },
};
// Computer teammates of a human play at this level.
// They defend well by themselves, best of all on easy, so somebody who only likes running with the ball gets a game.
const mate = { ...DIFFICULTY.medium, speed: 1, err: 0.85, tackle: 7, win: 0.02, lead: 0.8, react: 0.2, up: 3.4, rush: 4, big: 0.02 };
export const TEAMMATE = { easy: { ...mate, win: 0.07, tackle: 6.5 }, medium: { ...mate, win: 0.05 }, hard: mate };
// Help for the person playing: added to their tackles, taken off tackles on them, their error multiplier,
// and how readily their man takes hold of a runner by himself, per second.
// wait: seconds after the ruck before somebody who was offside may join in.
// reach, chase: how much further a person's tackler reaches (m), and how far he is steered on to the runner's line while the stick points his way.
export const HELP = { easy: { win: 0.24, slip: 0.05, err: 0.45, grab: 9, wait: 1.1, reach: 0.5, chase: 0.6, hunt: 1.1 }, medium: { win: 0.08, slip: 0.04, err: 0.7, grab: 6, wait: 1.9, reach: 0.35, chase: 0.45, hunt: 1.06 }, hard: { win: 0, slip: 0, err: 0.95, grab: 3, wait: 2.6, reach: 0.22, chase: 0.3, hunt: 1.03 } };

// A star of another size (1 is life size, 0.6 to 3.1). hold: taken off a tackler's chance; least: the chance that is always left; drive: how far
// he goes on in the tackle; shake: how often he gets out of one, and from how many (men) tacklers; tackle, reach: his own tackling; mass: in a shove.
const LIFE = { hold: 0, least: 0.08, drive: 0, shake: 0, men: 1, tackle: 0, reach: 0, mass: 0, wide: 1 };
export const sized = (g = 1) => { if (g === 1) return LIFE; const b = (g - 1) / 0.55; if (b < 0) return { ...LIFE, hold: 0.12 * b, tackle: 0.12 * b, reach: 0.12 * b, mass: 25 * b, wide: Math.max(0.7, g) };
  return { hold: 0.82 * (1 - Math.exp(-0.88 * b)), least: Math.max(0.025, 0.08 - 0.03 * b), drive: Math.min(4, 1.8 * b), shake: 1 - Math.exp(-0.92 * b), men: Math.max(1, Math.round(b * 0.8)), tackle: Math.min(0.32, 0.16 * b), reach: 0.36 * b, mass: 130 * b, wide: Math.min(2.2, g) }; };

// The power meter: `need` is where the kick starts to clear the bar, `sweet` where it starts to be over-hit.
// Goal kicks. aim -1..1 turns the kick by up to `spread` either side of the middle of the posts.
export const GOAL = {
  spread: 0.24, charge: 1.2, runUp: 3.1, hit: 0.62, elev: 0.68, miss: 0.16,
  zone: { easy: [0.5, 0.86], medium: [0.55, 0.81], hard: [0.6, 0.77] },
};
