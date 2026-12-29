// The picture in the middle of each team's badge. All are our own drawings of places, plants and landmarks, never a real
// club or national logo. Each fits a box from -24 to 24. A is the main colour, B the shield behind it, used for cut-outs.
const at = (n, r, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2 - Math.PI / 2, i)).join('');
const f1 = (x) => x.toFixed(1);
const star = (x, y, r, p = 5) => `<path fill="A" d="M${Array.from({ length: p * 2 }, (_, i) => { const a = (i / p) * Math.PI - Math.PI / 2, q = i % 2 ? r * 0.42 : r; return `${f1(x + Math.cos(a) * q)} ${f1(y + Math.sin(a) * q)}`; }).join('L')}Z"/>`;
const line = (d, w = 3, c = 'A') => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const fill = (d, c = 'A') => `<path fill="${c}" d="${d}"/>`;
const leaf = (x, y, deg, s = 1) => `<path fill="A" transform="translate(${x} ${y}) rotate(${deg}) scale(${s})" d="M0 0C-5 -4 -5 -10 0 -15C5 -10 5 -4 0 0Z"/>`;
const both = (s) => s + `<g transform="scale(-1 1)">${s}</g>`;
const SEA = line('M-22 15q5.5 -5 11 0t11 0t11 0t11 0') + line('M-16 22q4 -4 8 0t8 0t8 0t8 0', 2.4);
const RAYS = (n, r0, r1) => at(n, 0, (a) => line(`M${f1(Math.cos(a) * r0)} ${f1(Math.sin(a) * r0)}L${f1(Math.cos(a) * r1)} ${f1(Math.sin(a) * r1)}`, 3));

export const EMBLEMS = {
  laurel: both(line('M0 21C-14 18 -20 6 -16 -12', 2.2) + [[-9, 18, -75], [-15, 11, -55], [-18, 3, -35], [-18, -6, -12]].map(([x, y, d]) => leaf(x, y, d, 0.75)).join('') + [[-12, 14, 20], [-15, 5, 35], [-16, -4, 45]].map(([x, y, d]) => leaf(x, y, d, 0.6)).join('')) + star(0, -1, 10),
  river: line('M-22 -12q7 -8 14 0t14 0t14 0', 5) + line('M-22 2q7 -8 14 0t14 0t14 0', 5) + line('M-22 16q7 -8 14 0t14 0t14 0', 5),
  peaks: fill('M-24 20L-7 -16L2 3L9 -7L24 20Z') + fill('M-7 -16L-12.5 -4L-8.5 -7L-6 -3L-3 -7L-1.5 -4.5Z', 'B') + fill('M9 -7L5.5 -1.5L9 -3L12 -1Z', 'B'),
  skyline: fill('M-23 20V2H-15V20ZM-13 20V-10H-5V20ZM-3 20V-15L1.5 -23L6 -15V20ZM8 20V-5H15V20ZM17 20V6H23V20Z') + line('M-9 -5V14M1.5 -11V14M11.500 0V14', 1.8, 'B'),
  bridge: line('M-23 12H23', 4) + line('M-21 12Q0 -34 21 12', 4) + line('M-12 11V-1M-6 11V-8M0 11V-11M6 11V-8M12 11V-1', 2.2) + line('M-18 20q4.500 -4 9 0t9 0t9 0t9 0', 2.4),
  sunrise: fill('M-13 9A13 13 0 0 1 13 9Z') + line('M0 -10V-20M-11 -5L-18 -13M11 -5L18 -13M-17 4L-23 1M17 4L23 1', 3) + SEA,
  tree: fill('M-3 22L-2 4H2L3 22Z') + '<circle cx="-10" cy="0" r="9" fill="A"/><circle cx="10" cy="0" r="9" fill="A"/><circle cx="0" cy="-10" r="12" fill="A"/>' + line('M0 10L-7 1M0 6L6 -2', 2, 'B') + line('M-14 22H14', 2.500),
  sail: fill('M-2 -23V8H-19Q-6 -6 -2 -23Z') + fill('M2 -17Q13 -6 17 8H2Z') + fill('M-20 11H20L14 19H-14Z') + line('M-18 23H18', 2),
  pine: fill('M0 -24L8 -12H4L12 -1H6L16 12H-16L-6 -1H-12L-4 -12H-8Z') + fill('M-2.500 12H2.500V22H-2.500Z') + line('M-12 22H12', 2.500),
  lighthouse: fill('M-6 -12H6L9 20H-9Z') + fill('M-5 -21H5V-13H-5ZM-7 -21L0 -26L7 -21Z') + line('M-6.500 -3H6.500M-7.500 8H7.500', 4, 'B') + line('M-10 -17L-22 -21M-10 -14L-22 -11M10 -17L22 -21M10 -14L22 -11', 2.6) + line('M-18 21H18', 3),
  anchor: line('M0 -12V20', 4.500) + line('M-10 -7H10', 4) + line('M-18 4Q-16 20 0 20Q16 20 18 4', 4.500) + '<circle cx="0" cy="-17" r="4.500" fill="none" stroke="A" stroke-width="3.500"/>' + fill('M-23 8L-18 -2L-12 7ZM23 8L18 -2L12 7Z'),
  columns: fill('M-22 -10L0 -23L22 -10Z') + fill('M-21 -7H21V-3H-21ZM-18 -1H-12V14H-18ZM-8 -1H-2V14H-8ZM2 -1H8V14H2ZM12 -1H18V14H12ZM-23 16H23V21H-23Z'),
  wave: fill('M-24 20C-20 -8 -4 -22 12 -16C20 -13 23 -5 20 1C17 -6 9 -7 5 -2C1 4 6 12 24 12V20Z') + line('M-13 14C-9 2 -3 -6 4 -9', 2.2, 'B'),
  palm: line('M1 21Q-3 6 1 -8', 4.500) + both(fill('M0 -9Q-9 -21 -21 -12Q-10 -13 0 -7Z') + fill('M0 -9Q-15 -10 -18 5Q-11 -5 0 -6Z')) + fill('M-1 -8Q-4 -19 5 -24Q3 -14 2 -8Z') + line('M-15 22Q0 15 15 22', 3),
  volcano: fill('M-24 20L-8 -8Q0 -3 8 -8L24 20Z') + line('M-1 -11Q-6 -16 0 -19T0 -25M7 -12Q3 -16 8 -20', 2.8) + line('M-3 -1L-6 9M4 0L7 12', 2.2, 'B'),
  leaves: line('M-14 21Q0 8 6 -21', 2.6) + leaf(6, -12, 18, 0.8) + leaf(3, -3, 70, 1.15) + leaf(2, -5, -60, 1.15) + leaf(-3, 8, 80, 1.15) + leaf(-4, 6, -55, 1.05),
  compass: '<circle r="21" fill="none" stroke="A" stroke-width="3"/>' + star(0, 0, 18, 4) + '<circle r="3" fill="B"/>',
  stars: star(0, -16, 7.500) + star(-14, -3, 7) + star(13, -6, 7) + star(5, 5, 4) + star(0, 17, 8),
  crown: fill('M-21 12L-23 -10L-11 0L0 -18L11 0L23 -10L21 12Z') + fill('M-21 15H21V21H-21Z') + '<circle cx="0" cy="-20" r="3" fill="A"/><circle cx="-23" cy="-12" r="2.600" fill="A"/><circle cx="23" cy="-12" r="2.600" fill="A"/><circle cx="0" cy="4" r="3" fill="B"/>',
  cedar: fill('M0 -24L5 -16H11L8 -12L17 -7L10 -5L22 3L12 4L23 13H3V22H-3V13H-23L-12 4L-22 3L-10 -5L-17 -7L-8 -12L-11 -16H-5Z'),
  shamrock: [0, 120, 240].map((d) => `<path fill="A" transform="translate(0 -2) rotate(${d})" d="M0 0C-16 -5 -12 -22 0 -15C12 -22 16 -5 0 0Z"/>`).join('') + line('M0 0Q1 12 7 21', 3.500),
  thistle: fill('M-11 -4L-13 -22L-6 -14L-4 -24L0 -15L4 -24L6 -14L13 -22L11 -4Z') + '<ellipse cx="0" cy="3" rx="10" ry="8.500" fill="A"/>' + line('M-9 -3H9', 2, 'B') + line('M0 11V23', 3.500) + leaf(0, 21, -62, 1.1) + leaf(0, 21, 62, 1.1),
  wheat: [-14, 0, 14].map((d) => `<g transform="translate(0 22) rotate(${d * 1.500})">` + line('M0 0V-32', 2.2) + [-18, -25, -32].map((y) => leaf(0, y + 3, -32, 0.62) + leaf(0, y + 3, 32, 0.62)).join('') + leaf(0, -33, 0, 0.65) + '</g>').join('') + line('M-7 9H7', 3.500),
  windmill: fill('M-6 -2H6L10 21H-10Z') + '<g transform="translate(0 -5) rotate(20)">' + [0, 90, 180, 270].map((d) => `<g transform="rotate(${d})">` + line('M0 0V-19', 2) + fill('M1 -19H7V-5H1Z') + '</g>').join('') + '</g>' + fill('M-3 21V13H3V21Z', 'B'),
  castle: fill('M-22 21V-14H-17V-10H-14V-14H-9V-2H-6V-6H-2V-2H2V-6H6V-2H9V-14H14V-10H17V-14H22V21Z') + fill('M-5 21V11Q0 4 5 11V21ZM-17 -4H-14V3H-17ZM14 -4H17V3H14Z', 'B'),
  sun: '<circle r="10" fill="A"/>' + RAYS(12, 14, 22),
  mesa: fill('M-24 18L-15 -4H14L24 18Z') + '<circle cx="11" cy="-14" r="6" fill="A"/>' + line('M-9 1L-13 13M1 1V13M9 1L14 13', 2, 'B') + line('M-20 22H20', 2.2),
  acacia: fill('M-23 -6Q-18 -19 0 -18Q18 -19 23 -6Q10 -10 0 -8Q-10 -10 -23 -6Z') + line('M0 20V6L-11 -7M0 6L11 -7M0 6V-7', 3) + line('M-18 21H18', 2.800),
  rose: at(5, 0, (a) => `<circle cx="${f1(Math.cos(a) * 11)}" cy="${f1(Math.sin(a) * 11 - 1)}" r="9.500" fill="A" stroke="B" stroke-width="1.500"/>`) + '<circle cy="-1" r="6.500" fill="B"/><circle cy="-1" r="3.500" fill="A"/>',
  star: star(0, 1, 23),
  ball: '<g transform="rotate(-32)"><ellipse rx="23" ry="14.500" fill="A"/>' + line('M-14 -11Q-9 0 -14 11M14 -11Q9 0 14 11', 2.500, 'B') + line('M-6 0H6M-4 -3V3M0 -3V3M4 -3V3', 1.900, 'B') + '</g>',
};

const PICK = {
  bulldogs: 'laurel', eels: 'river', panthers: 'peaks', storm: 'skyline', broncos: 'bridge', roosters: 'sunrise', rabbitohs: 'tree', sharks: 'sail', 'sea-eagles': 'pine',
  dragons: 'lighthouse', knights: 'anchor', raiders: 'columns', titans: 'wave', cowboys: 'palm', warriors: 'volcano', 'wests-tigers': 'leaves', dolphins: 'compass',
  australia: 'stars', 'new-zealand': 'peaks', england: 'crown', samoa: 'palm', tonga: 'sunrise', fiji: 'sail', 'papua-new-guinea': 'volcano', lebanon: 'cedar', 'cook-islands': 'compass',
  france: 'laurel', wales: 'castle', ireland: 'shamrock', scotland: 'thistle', serbia: 'bridge', ukraine: 'wheat', netherlands: 'windmill', germany: 'castle', malta: 'lighthouse',
  greece: 'columns', italy: 'volcano', czechia: 'bridge', norway: 'peaks', canada: 'pine', jamaica: 'palm', usa: 'stars', philippines: 'sun', japan: 'volcano', 'south-africa': 'mesa',
  ghana: 'star', nigeria: 'river', poland: 'wheat', brazil: 'palm', chile: 'peaks', argentina: 'sun', kenya: 'acacia', turkey: 'columns', spain: 'castle', bulgaria: 'rose',
  'nsw-blues': 'bridge', 'qld-maroons': 'sunrise', 'indigenous-all-stars': 'ball', 'maori-all-stars': 'ball', 'pm-xiii': 'laurel',
};
export const emblem = (id, a, b) => (EMBLEMS[PICK[id]] ?? EMBLEMS.ball).replaceAll('"A"', `"${a}"`).replaceAll('"B"', `"${b}"`);
