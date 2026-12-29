// x: 0 is your own try line, 1 is theirs. z: -1..1 touchline to touchline. This is the attacking shape:
// the line-up screen draws it and the computer uses z as each player's lane.
export const FORMATIONS = {
  7: [
    { pos: 'BK', role: 'FB', num: 1, x: 0.14, z: 0 },
    { pos: 'BK', role: 'WG', num: 2, x: 0.34, z: -0.86 },
    { pos: 'BK', role: 'WG', num: 5, x: 0.34, z: 0.86 },
    { pos: 'HF', role: 'FE', num: 6, x: 0.46, z: -0.42 },
    { pos: 'HF', role: 'HB', num: 7, x: 0.46, z: 0.42 },
    { pos: 'FW', role: 'HK', num: 9, x: 0.66, z: 0 },
    { pos: 'FW', role: 'LK', num: 13, x: 0.56, z: 0.08 },
  ],
  9: [
    { pos: 'BK', role: 'FB', num: 1, x: 0.12, z: 0 },
    { pos: 'BK', role: 'WG', num: 2, x: 0.32, z: -0.88 },
    { pos: 'BK', role: 'CE', num: 3, x: 0.38, z: 0.55 },
    { pos: 'BK', role: 'WG', num: 5, x: 0.32, z: 0.88 },
    { pos: 'HF', role: 'FE', num: 6, x: 0.46, z: -0.5 },
    { pos: 'HF', role: 'HB', num: 7, x: 0.48, z: 0.26 },
    { pos: 'FW', role: 'PR', num: 8, x: 0.62, z: -0.22 },
    { pos: 'FW', role: 'HK', num: 9, x: 0.68, z: 0 },
    { pos: 'FW', role: 'LK', num: 13, x: 0.58, z: 0.1 },
  ],
  13: [
    { pos: 'BK', role: 'FB', num: 1, x: 0.1, z: 0 },
    { pos: 'BK', role: 'WG', num: 2, x: 0.3, z: -0.92 },
    { pos: 'BK', role: 'CE', num: 3, x: 0.37, z: -0.64 },
    { pos: 'BK', role: 'CE', num: 4, x: 0.37, z: 0.64 },
    { pos: 'BK', role: 'WG', num: 5, x: 0.3, z: 0.92 },
    { pos: 'HF', role: 'FE', num: 6, x: 0.46, z: -0.34 },
    { pos: 'HF', role: 'HB', num: 7, x: 0.48, z: 0.24 },
    { pos: 'FW', role: 'PR', num: 8, x: 0.64, z: -0.2 },
    { pos: 'FW', role: 'HK', num: 9, x: 0.7, z: 0 },
    { pos: 'FW', role: 'PR', num: 10, x: 0.64, z: 0.2 },
    { pos: 'FW', role: 'SR', num: 11, x: 0.57, z: -0.45 },
    { pos: 'FW', role: 'SR', num: 12, x: 0.57, z: 0.45 },
    { pos: 'FW', role: 'LK', num: 13, x: 0.54, z: 0.04 },
  ],
};
