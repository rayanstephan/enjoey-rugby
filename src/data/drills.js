// Skill drills (SPEC 7.7): the four practice drills, the medal rules and the XP for each medal. No DOM here.
export const DRILLS = [
  { kind: 'goalkick', name: 'Goal kicking', blurb: 'Six kicks from set spots, each further out and wider.', of: 6 },
  { kind: 'tackle', name: 'Tackling', blurb: 'Stop six runners one at a time before the line.', of: 6 },
  { kind: 'run', name: 'Step and score', blurb: 'Five runs at three defenders. Score a try.', of: 5 },
  { kind: 'beach', name: 'Beach Drill', blurb: 'Huskisson Beach. Kick the ball to your friend in the water. A point for every catch.', of: 10 },
  { kind: 'catch', name: 'High ball', blurb: 'Catch six bombs.', of: 6 },
];
export const MEDALS = ['none', 'bronze', 'silver', 'gold']; // in order of rank
// Gold, silver and bronze thresholds: 5, 4, 3 of 6 kicks or tackles; 4, 3, 2 of 5 runs; 8, 6, 4 of 10 kicks at the beach.
export const medalFor = (score, of) => {
  const t = of === 10 ? [8, 6, 4] : of === 5 ? [4, 3, 2] : [5, 4, 3];
  return score >= t[0] ? 'gold' : score >= t[1] ? 'silver' : score >= t[2] ? 'bronze' : 'none';
};
export const thresholds = (of) => (of === 10 ? { gold: 8, silver: 6, bronze: 4 } : of === 5 ? { gold: 4, silver: 3, bronze: 2 } : { gold: 5, silver: 4, bronze: 3 });
// XP for the first time each medal level is reached in each drill.
export const MEDAL_XP = { bronze: 30, silver: 60, gold: 100 };
export const drillOf = (kind) => DRILLS.find((d) => d.kind === kind);
