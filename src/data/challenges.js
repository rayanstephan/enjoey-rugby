// Comeback challenges (SPEC 7.9): each starts a play-the-ball at a spot with the score and clock set by hand.
// score is [mine, theirs]; at is 0..1 along the field from the attacking side's own try line (13 a side: 100 m).
// goal: 'win' (mine > theirs), 'draw-or-win' (mine >= theirs), 'hold' (keep the lead: mine > theirs).
export const CHALLENGE_GOAL = {
  win: { need: 'a win', ok: (a, b) => a > b },
  'draw-or-win': { need: 'a draw or a win', ok: (a, b) => a >= b },
  hold: { need: 'to keep the lead', ok: (a, b) => a > b },
};
// Stars for a win on each difficulty.
export const STARS = { easy: 1, medium: 2, hard: 3 };
const set = (scenario, goal, id, name, blurb, extra = {}) => ({ id, name, blurb, goal, setup: { format: 13, rules: 'full', difficulty: 'easy', half: 120, scenario, ...extra } });
export const CHALLENGES = [
  set({ score: [0, 4], period: 2, left: 25, attack: 0, at: 0.7, tackle: 0 }, 'win', 'one-last-set', 'One last set', 'Down by four with 25 seconds left. Your ball 30 m out. Score to win.'),
  set({ score: [0, 0], period: 2, left: 20, attack: 0, at: 0.75, tackle: 3 }, 'win', 'field-goal-to-win', 'Field goal to win it', 'Level with 20 seconds left. Your ball 25 m out on the fourth tackle.'),
  set({ score: [2, 0], period: 2, left: 45, attack: 1, at: 0.9, tackle: 0 }, 'hold', 'hold-the-line', 'Hold the line', 'Up by two with 45 seconds left. Their ball 10 m from your line.'),
  set({ score: [0, 10], period: 2, left: 120, attack: 0, at: 0.6, tackle: 0 }, 'win', 'two-try-comeback', 'Two-try comeback', 'Down by ten with two minutes left. Your ball 40 m out.'),
  set({ score: [0, 1], period: 2, left: 30, attack: 0, at: 0.65, tackle: 0 }, 'win', 'golden-boot', 'Golden boot', 'Down by one with 30 seconds left. Your ball 35 m out.'),
  set({ score: [0, 4], period: 2, left: 40, attack: 0, at: 0.1, tackle: 0 }, 'win', 'length-of-the-field', 'Length of the field', 'Down by four with 40 seconds left. Your ball on your own 10 m line.'),
  set({ score: [4, 0], period: 2, left: 90, attack: 1, at: 0.5, tackle: 0 }, 'hold', 'defend-the-lead', 'Defend the lead', 'Up by four with 90 seconds left. Their ball on halfway.'),
  set({ score: [0, 6], period: 2, left: 60, attack: 0, at: 0.5, tackle: 4 }, 'win', 'kick-chase', 'Kick-chase', 'Down by six with a minute left. Your ball on halfway, on the fifth tackle.'),
];
