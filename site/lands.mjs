// Three places further out: a pavilion with tables for games, a night train at its station, and a night market.
// Like the others each is measured from the middle of its island. The lamplight in them is painted in, so it costs nothing.
import * as THREE from './vendor/three/three.mjs';
import { cube, scatter } from './cubes.mjs';
import { rideOf } from './moment.mjs';
import { TABLES } from './signs.mjs';

const chance = scatter(61), pick = list => list[Math.floor(chance() * list.length)], round = Math.round;
const WOOD = '#7a4a3a', OAK = '#a8683c', CREAM = '#efe4cf', IRON = '#3c3a52', DARK = '#29283d', LIT = '#ffd98a', STONE = '#8d86a5', RED = '#b5423f', GOLD = '#d8a24e';
const LEAVES = ['#4f9a5f', '#3f8458', '#6bb06a', '#2f6e50'], BLOOM = ['#e6a3b8', '#d98aa8', '#f0bccb', '#c97a98'], PETALS = ['#ff9fb4', '#ffd36e', '#fff1dc', '#8fa8f2', '#e9695c'], SETTS = ['#8f7f8c', '#9c8b94', '#837482', '#a59299'];

// Letters three cubes wide, for the few words that are read in the world itself.
const LETTERS = { A:['.#.', '#.#', '###', '#.#', '#.#'], B:['##.', '#.#', '##.', '#.#', '##.'], C:['.##', '#..', '#..', '#..', '.##'], D:['##.', '#.#', '#.#', '#.#', '##.'], E:['###', '#..', '##.', '#..', '###'], F:['###', '#..', '##.', '#..', '#..'], G:['.##', '#..', '#.#', '#.#', '.##'], I:['#', '#', '#', '#', '#'], K:['#.#', '#.#', '##.', '#.#', '#.#'], L:['#..', '#..', '#..', '#..', '###'], M:['#...#', '##.##', '#.#.#', '#...#', '#...#'], N:['#..#', '##.#', '#.##', '#..#', '#..#'], O:['.#.', '#.#', '#.#', '#.#', '.#.'], P:['##.', '#.#', '##.', '#..', '#..'], R:['##.', '#.#', '##.', '#.#', '#.#'], S:['.##', '#..', '.#.', '..#', '##.'], T:['###', '.#.', '.#.', '.#.', '.#.'], U:['#.#', '#.#', '#.#', '#.#', '###'],
  0:['###', '#.#', '#.#', '#.#', '###'], 1:['.#.', '##.', '.#.', '.#.', '###'], 2:['###', '..#', '###', '#..', '###'], 3:['###', '..#', '.##', '..#', '###'], 4:['#.#', '#.#', '###', '..#', '..#'], 5:['###', '#..', '###', '..#', '###'], 6:['###', '#..', '###', '#.#', '###'], 7:['###', '..#', '..#', '.#.', '.#.'], 8:['###', '#.#', '###', '#.#', '###'], 9:['###', '#.#', '###', '..#', '###'] };
// The cubes of a word, by column and by row from the top.
function word(text) { const cells = []; let at = 0; for (const letter of String(text)) { const rows = LETTERS[letter]; rows.forEach((row, y) => [...row].forEach((dot, x) => { if (dot === '#') cells.push([at + x, y]); })); at += rows[0].length + 1; } return { cells, wide:at - 1 }; }
const write = (put, text, u, top, color, lit) => { const { cells, wide } = word(text), from = round(u - wide / 2 + .5); for (const [x, y] of cells) put(from + x, top - y, color, lit); };

const lantern = (s, x, y, z, color = '#ff8a5a') => s.fill(x, x, y + 5, y + 6, z, z, IRON).fill(x - 1, x + 1, y + 4, y + 4, z - 1, z + 1, DARK).fill(x - 2, x + 2, y, y + 3, z - 2, z + 2, (a, b, c) => Math.abs(a - x) + Math.abs(c - z) > 3 ? null : color, true).fill(x - 1, x + 1, y - 1, y - 1, z - 1, z + 1, DARK);
const blossom = (s, x, z, tall, r = 9) => { s.fill(x, x + 1, -4, tall - 4, z, z + 1, '#5a3a2e'); for (const [cx, cy, cz, cr] of [[0, 0, 0, r], [5, -4, 3, r - 3], [-5, -3, 1, r - 3]]) for (let a = -cr; a <= cr; a++) for (let b = -cr; b <= cr; b++) for (let c = -cr; c <= cr; c++) { const d = Math.hypot(a, b * 1.25, c); if (d <= cr && d > cr - 1.7 && chance() > .16) s.set(x + cx + a, tall + cy + b, z + cz + c, BLOOM[Math.min(3, Math.floor((cr - b) / (2 * cr + 1) * 3 + chance()))]); } };
const drum = (s, x, z, r, y0, y1, color) => s.fill(x - Math.ceil(r), x + Math.ceil(r), y0, y1, z - Math.ceil(r), z + Math.ceil(r), (a, y, b) => Math.hypot(a - x, b - z) > r ? null : typeof color === 'function' ? color(a, y, b) : color);

// ---- the pavilion: a swept roof on red columns over five tables, among cherry trees
const TABLE_AT = [[-36, -14], [0, -14], [36, -14], [-19, 14], [19, 14]];
function board(s, x, z, game) {
  const y = 10, sets = { gomoku:['#e2b878', '#d6a967'], reversi:['#3f8f63', '#357f56'], chess:['#efe4cf', '#6d5a78'] }[game];
  s.fill(x - 4, x + 4, y, y, z - 4, z + 4, (a, b, c) => sets[game === 'gomoku' ? +(Math.abs(a - x) === 4 || Math.abs(c - z) === 4) : a + c & 1]);
  const men = { gomoku:[[-2, -1, 0], [-1, 0, 1], [0, 0, 0], [0, 1, 1], [1, 1, 0], [1, -1, 1], [2, 2, 0], [-1, 2, 1]], reversi:[[0, 0, 0], [1, 1, 0], [0, 1, 1], [1, 0, 1], [-1, 0, 1], [-1, 1, 0], [2, 1, 1], [0, -1, 0]] }[game];
  if (men) for (const [a, b, white] of men) s.set(x + a, y + 1, z + b, white ? '#fff6e6' : '#2a2433');
  else for (const [side, color] of [[-1, '#fff1d6'], [1, '#33293f']]) for (let b = -4; b <= 4; b += 2) { s.set(x + side * 4, y + 1, z + b, color); if (b % 4 === 0) s.fill(x + side * 3, x + side * 3, y + 1, y + 2 + (b === 0), z + b, z + b, color); }
}
function pavilion(s) {
  const HX = 58, HZ = 35, inside = (x, z, k = 0) => Math.abs(x) <= HX - k && Math.abs(z) <= HZ - k && Math.abs(x) + Math.abs(z) <= HX + HZ - 14 - k * 1.4;
  s.fill(-HX, HX, -4, -1, -HZ, HZ, (x, y, z) => !inside(x, z) ? null : y < -1 ? '#6d6785' : !inside(x, z, 3) ? (x + z) % 9 ? '#a39bb5' : STONE : ['#8f6250', '#875b4a', '#976955', '#80563f'][(Math.floor((z + 60) / 4) + (x % 19 === 0 ? 1 : 0)) & 3]);
  s.fill(-9, 9, -4, -3, HZ + 1, HZ + 4, STONE).fill(-9, 9, -4, -4, HZ + 5, HZ + 8, '#7d7793'); for (const [x, z] of [[2, 47], [-5, 52], [-11, 57]]) s.fill(x - 4, x + 3, -4, -4, z - 1, z + 2, '#a59bb5');
  // Columns, and a beam along the top of them.
  for (const [x, z] of [[-53, -24], [52, -24], [-53, 19], [52, 19], [-37, -32], [36, -32], [-37, 30], [36, 30]]) s.fill(x - 1, x + 2, 0, 1, z - 1, z + 2, STONE).fill(x, x + 1, 2, 53, z, z + 1, RED).fill(x - 1, x + 2, 49, 50, z - 1, z + 2, GOLD);
  s.fill(-37, 37, 52, 54, -32, -31, RED).fill(-37, 37, 52, 54, 30, 31, (x, y) => y === 52 && x % 6 === 0 ? GOLD : RED).fill(-53, -52, 52, 54, -24, 20, RED).fill(52, 53, 52, 54, -24, 20, (x, y, z) => y === 52 && z % 6 === 0 ? GOLD : RED);
  // Tiles in rows down each side, and corners that turn up.
  const RX = 62, RZ = 37, BACK = -3, tiles = ['#3a7c86', '#458a92', '#2f6873'];
  for (let x = -RX; x <= RX; x++) for (let z = -RZ; z <= RZ; z++) {
    const a = RX - Math.abs(x), b = RZ - Math.abs(z), e = Math.min(a, b), t = e / RZ, corner = (Math.abs(x) / RX) ** 3 * (Math.abs(z) / RZ) ** 3, top = 54 + round(17 * t ** 1.45 + corner * 6), along = a < b ? z : x;
    s.fill(x, x, top - 1, top, z + BACK, z + BACK, e < 1 ? GOLD : Math.abs(a - b) < 1 || b === RZ ? '#6fb0ac' : e < 3 ? '#24505b' : tiles[(along + 200) % 4 === 0 ? 2 : (round(e / 5) + Math.floor((along + 200) / 4)) & 1]);
  }
  s.fill(-25, 25, 72, 73, -4, -2, '#24505b').fill(-1, 1, 74, 76, -4, -2, GOLD).fill(0, 0, 77, 78, -3, -3, GOLD); for (const x of [-25, 25]) s.fill(x - 1, x + 1, 72, 76, -4, -2, GOLD);
  for (const [x, z] of [[-56, 30], [56, 30], [-20, 32], [18, 32], [59, -34]]) lantern(s, x, 46, z, x % 4 ? '#ff7a4e' : '#ffb35a');
  // Round tables of stone, a board on each, and a drum on either side to sit on.
  TABLES.forEach(({ game }, i) => { const [x, z] = TABLE_AT[i]; drum(s, x, z, 4, 0, 1, STONE); drum(s, x, z, 2, 2, 7, '#9a92ad'); drum(s, x, z, 7.4, 8, 9, (a, y, b) => Math.hypot(a - x, b - z) > 6.4 ? '#a59bb5' : '#c3bace'); board(s, x, z, game); });
  for (const [x, z] of SEATS.pavilion) drum(s, x, z, 4.4, 0, 5, (a, y) => y === 5 ? '#c9605a' : y === 4 || y === 0 ? GOLD : '#7b4a52');
  // The board where the scores are kept.
  s.fill(-73, -72, -4, 15, 24, 25, WOOD).fill(-52, -51, -4, 15, 24, 25, WOOD).fill(-75, -49, 2, 16, 26, 26, WOOD).fill(-74, -50, 3, 15, 27, 27, '#2b4a42').fill(-76, -48, 17, 18, 23, 28, '#24505b'); write((x, y, color) => s.set(x, y, 28, color), 'GAMES', -62, 14, '#ffe08a');
  for (const [x, tall] of [[-71, 4], [-69, 4], [-67, 4], [-63, 3], [-61, 3], [-56, 4], [-54, 4]]) s.fill(x, x, 4, 3 + tall, 28, 28, '#e6efe2');
  // A small pond with a stone lantern beside it.
  s.fill(42, 74, -5, -4, 30, 50, (x, y, z) => { const d = Math.hypot((x - 58) / 15, (z - 40) / 8.5); return d > 1 ? null : d > .84 ? pick(['#a59bb5', STONE, '#7d7793']) : pick(['#2f6f8f', '#357a9a', '#2b6785']); });
  for (const [x, z] of [[50, 37], [64, 44], [60, 35]]) drum(s, x, z, 2, -3, -3, '#4f9a5f').set(x, -2, z, pick(PETALS));
  s.fill(37, 41, -4, -3, 46, 50, STONE).fill(38, 40, -2, 3, 47, 49, '#9a92ad').fill(36, 42, 4, 4, 45, 51, STONE).fill(38, 40, 5, 8, 47, 49, LIT, true).fill(36, 42, 9, 9, 45, 51, STONE).fill(38, 40, 10, 11, 47, 49, STONE);
  for (const [x, z, tall, r] of [[-70, -14, 26, 10], [-54, -42, 32, 10], [70, -10, 24, 9], [52, -42, 30, 9], [-66, 6, 17, 7]]) blossom(s, x, z, tall, r);
  for (let i = 0; i < 90; i++) { const a = chance() * 6.28, x = round(Math.cos(a) * (66 + chance() * 14)), z = round(Math.sin(a) * (48 + chance() * 12)); if (inside(x, z, -3) || Math.hypot((x - 58) / 17, (z - 40) / 10) < 1 || Math.abs(x + 10) < 10 && z > 0 || Math.abs(x + 62) < 14 && z > 18 && z < 34) continue; s.fill(x, x, -4, -3, z, z, '#4f9a5f'); if (chance() > .3) s.set(x, -2, z, pick([...PETALS, ...BLOOM])); }
}

// ---- the train: an engine and a carriage cut open towards the platform
const BAY = 32, LEFT = -36, RIGHT = 62;
function train(s) {
  // Two rails on their sleepers, running out over the clouds on both sides.
  for (let x = -112; x <= 112; x++) { if (x % 6 === 0) s.fill(x, x + 2, -5, -4, -27, -3, '#5a3a2e'); s.fill(x, x, -3, -3, -23, -22, '#a9a4c4').fill(x, x, -3, -3, -8, -7, '#a9a4c4'); }
  for (const x of [-108, -92, 92, 108]) for (const z of [-24, -6]) s.fill(x, x + 2, -30, -6, z, z + 2, WOOD); for (const x of [-100, 96]) s.fill(x - 8, x + 12, -14, -13, -23, -22, WOOD);
  // The engine, facing left.
  const boiler = (x, y, z) => Math.hypot(y - 13, z + 15) > 9.4 ? null : x % 10 === 0 ? GOLD : x < -70 ? '#26343f' : '#2f5d66';
  s.fill(-74, -48, 4, 22, -24, -6, boiler).fill(-76, -75, 7, 19, -21, -9, (x, y, z) => Math.hypot(y - 13, z + 15) > 6.4 ? null : '#39434f').set(-77, 13, -15, GOLD).fill(-78, -77, 18, 21, -17, -13, LIT, true).fill(-79, -38, 1, 3, -25, -5, (x, y) => y === 3 ? RED : DARK);
  s.fill(-71, -66, 22, 31, -18, -12, (x, y, z) => Math.hypot(x + 68.5, z + 15) > 3.4 ? null : DARK).fill(-73, -64, 32, 33, -20, -10, (x, y, z) => Math.hypot(x + 68.5, z + 15) > 5 ? null : y === 33 ? GOLD : DARK).fill(-60, -56, 22, 25, -17, -13, GOLD);
  s.fill(-49, -38, 4, 28, -25, -5, (x, y, z) => y > 15 && y < 25 && (z === -5 || z === -25) && x > -47 && x < -40 ? null : '#2f5d66').fill(-51, -36, 29, 30, -27, -3, RED).fill(-46, -41, 16, 24, -6, -6, '#ffb35a', true); s.fill(-49, -38, 14, 14, -5, -5, GOLD);
  for (let i = 0; i < 6; i++) s.fill(-85 + i, -80, -3 + i, -3 + i, -22 + i, -8 - i, RED);
  for (const x of [-68, -55, -43]) for (const z of [-5, -25]) s.fill(x - 5, x + 5, -3, 6, z, z + 1, (a, y) => { const d = Math.hypot(a - x, y - 1.5); return d > 5 ? null : d > 3.8 ? '#c9c6dc' : d < 1.4 ? GOLD : (a - x) * (y - 1.5) > -1 && (a - x) * (y - 1.5) < 1 ? RED : DARK; });
  // The carriage: floor, panels under tall windows, a rack for luggage, and a strip of the curved roof.
  s.fill(LEFT, RIGHT, -4, -1, -30, 7, (x, y, z) => y < -1 ? DARK : z > -17 && z < -7 ? (x + z) % 8 === 0 ? '#d8a24e' : '#7b3444' : ['#8a5f48', '#7f5642'][Math.floor((z + 60) / 3) & 1]);
  const window = x => { const u = x - LEFT - 1; return u % BAY > 3 && u % BAY < BAY - 4; };
  s.fill(LEFT, RIGHT, 0, 36, -31, -30, (x, y) => y > 12 && y < 28 && window(x) ? null : y === 12 || y === 28 || y > 34 ? GOLD : y < 12 ? (x % 5 ? '#6b3a32' : '#5a2f2a') : '#e8d3a8'); s.fill(LEFT, LEFT, 0, 36, -30, 6, (x, y, z) => y === 12 || y > 34 ? GOLD : z > -17 && z < -7 && y < 27 ? (y > 14 && y < 24 && z > -15 && z < -9 ? '#46507e' : WOOD) : y < 12 ? '#6b3a32' : '#e8d3a8');
  for (let k = 0; k < 3; k++) { const x = LEFT + 1 + k * BAY; s.fill(x + 15, x + 15, 13, 27, -30, -30, '#e8d3a8').fill(x + 3, x + 5, 13, 27, -29, -29, '#a8484a').fill(x + BAY - 6, x + BAY - 4, 13, 27, -29, -29, '#a8484a'); }
  for (let i = 0; i < 9; i++) s.fill(LEFT - 1, RIGHT + 1, 37 + round(Math.sqrt(i) * 1.6), 38 + round(Math.sqrt(i) * 1.6), -32 + i, -32 + i, x => x % 16 === 0 ? GOLD : '#2f5d66');
  s.fill(LEFT + 2, RIGHT - 2, 30, 30, -29, -25, GOLD); for (const [x, w, h, c] of [[-31, 8, 5, '#8a5f48'], [-20, 6, 4, '#5b86c4'], [4, 10, 5, '#a8484a'], [18, 6, 6, '#5f8f63'], [35, 9, 4, '#c98a4e'], [48, 7, 5, '#7b5ea8']]) s.fill(x, x + w, 31, 30 + h, -29, -26, (a, y) => y === 31 + Math.floor(h / 2) ? '#e8d3a8' : c);
  // Behind the windows lies the night, in a box as deep as a hand. What passes there, and the light of day, are added after.
  s.fill(LEFT, RIGHT, 9, 30, -38, -38, (x, y) => (x * 7 + y * 13) % 61 === 0 ? '#fff1c9' : y > 24 ? '#1b2350' : y > 18 ? '#232d63' : '#2d3a78', true).fill(RIGHT, RIGHT, 0, 34, -38, -32, '#5a2f2a').fill(LEFT, RIGHT, 31, 34, -38, -32, '#5a2f2a');
  // Benches face each other over small tables: three pairs by the windows, two by the platform with the way in between them.
  for (const [x, z, turn] of SEATS.train) { const way = Math.sign(turn), at = (a, b, y0, y1, c) => s.fill(x + Math.min(a * way, b * way), x + Math.max(a * way, b * way), y0, y1, z - 5, z + 5, c); at(-3, 4, 0, 3, WOOD); at(-3, 4, 4, 5, '#a8484a'); at(-5, -4, 0, 17, (a, y, b) => y > 15 || Math.abs(b - z) === 5 ? GOLD : '#93393f'); }
  for (const [x, z] of [[-18, -25], [14, -25], [46, -25], [-18, 1], [46, 1]]) s.fill(x - 3, x + 3, 9, 9, z - 5, z + 4, '#c98a4e').fill(x, x, 0, 8, z - 4, z - 3, IRON).fill(x - 1, x + 1, 10, 13, z - 4, z - 2, '#ffcf7a', true).fill(x - 2, x + 2, 14, 14, z - 5, z - 1, '#3f7a5c'); for (const [x, z, c] of [[-19, 1, '#5b86c4'], [45, -22, '#d9604f'], [14, -22, '#7fae6a']]) s.fill(x, x + 2, 10, 10, z, z + 2, c);
  for (const [a, b] of [[LEFT, -1], [30, RIGHT]]) s.fill(a, b, 0, 7, 7, 7, (x, y) => y === 7 ? GOLD : y === 4 ? '#e8d3a8' : '#2f5d66'); for (const x of [-1, 30]) s.fill(x, x, 8, 15, 7, 7, GOLD);
  // The platform, with a line to stay behind.
  s.fill(-38, 66, -4, -1, 9, 43, (x, y, z) => x > 60 && z > 38 ? null : y < -1 ? '#6d6785' : z < 11 ? '#c3bace' : z === 13 ? '#ffd36e' : ['#8f87a3', '#9a92ad', '#857d99'][(Math.floor(x / 7 + 40) + Math.floor(z / 6)) % 3]);
  s.fill(0, 29, -1, -1, 7, 9, OAK);
  const post = (x, z) => s.fill(x - 1, x + 1, 0, 1, z - 1, z + 1, IRON).fill(x, x, 2, 24, z, z, IRON).fill(x - 3, x + 3, 25, 25, z - 3, z + 3, IRON).fill(x - 2, x + 2, 21, 24, z - 2, z + 2, (a, y, b) => Math.abs(a - x) + Math.abs(b - z) > 3 ? null : LIT, true).fill(x - 1, x + 1, 26, 27, z - 1, z + 1, IRON); post(-34, 39); post(62, 24);
  // The board that tells when it leaves, and a clock beside it.
  s.fill(-69, -68, -4, 20, 23, 24, IRON).fill(-48, -47, -4, 20, 23, 24, IRON).fill(-73, -43, 2, 20, 24, 24, DARK).fill(-74, -42, 21, 21, 22, 26, RED).fill(-73, -43, 2, 2, 25, 25, GOLD); write((x, y, color) => s.set(x, y, 25, color, true), 'TRAIN', -58, 19, '#fff1c9');
  // Things left on the platform: a trolley of cases, a bench, a row of milk churns.
  s.fill(40, 55, 2, 3, 30, 36, OAK).fill(41, 42, 0, 1, 36, 36, IRON).fill(52, 53, 0, 1, 36, 36, IRON).fill(41, 48, 4, 8, 31, 35, '#8a5f48').fill(41, 48, 6, 6, 36, 36, GOLD).fill(50, 54, 4, 7, 31, 35, '#5b86c4').fill(42, 47, 9, 12, 32, 35, '#a8484a').fill(56, 56, 2, 12, 33, 33, IRON);
  s.fill(4, 20, 4, 5, 36, 40, OAK).fill(4, 20, 7, 11, 41, 41, OAK).fill(5, 6, 0, 3, 37, 40, IRON).fill(18, 19, 0, 3, 37, 40, IRON); for (const x of [-26, -18]) { drum(s, x, 38, 2.9, 0, 6, (a, y) => y === 2 ? '#8d86a5' : '#b9b5cd'); drum(s, x, 38, 1.5, 7, 8, '#c9c6dc'); }
  // The signal by the line.
  s.fill(-80, -79, -4, 26, 8, 9, IRON).fill(-81, -78, 27, 36, 7, 9, DARK).fill(-80, -79, 33, 34, 10, 10, '#5a2f33').fill(-80, -79, 29, 30, 10, 10, '#23493a').fill(-78, -70, 22, 23, 8, 8, RED); 
  for (let i = 0; i < 80; i++) { const a = chance() * 6.28, x = round(Math.cos(a) * (60 + chance() * 20)), z = round(Math.sin(a) * (50 + chance() * 11)); if (z < 6 && z > -40 || x > -42 && x < 68 && z > 0 && z < 45) continue; s.fill(x, x, -4, -3 + (i & 1), z, z, '#4f9a5f'); if (chance() > .5) s.set(x, -1, z, pick(PETALS)); }
  for (const [x, z] of [[-56, -41], [-43, -49]]) for (let i = 0; i < 26; i++) { const r = round((26 - i) / 26 * 6 - (i % 4) * .6); s.fill(x - r, x + r, i, i, z - r, z + r, (a, y, b) => Math.hypot(a - x, b - z) > r + .4 ? null : pick(['#2f6e50', '#357858', '#2a6247'])); if (i < 5) s.fill(x, x + 1, -4 + i, -4 + i, z, z + 1, '#6d4738'); }
}

// ---- the market: stalls under striped awnings round tables in the open
const STALLS = [
  { at:[-45, -24], name:'SOUP', cloth:['#d9604f', '#f6ecd6'], coat:'#f1e8d8', wares:'bowls' }, { at:[-15, -24], name:'TEA', cloth:['#3f8d84', '#f6ecd6'], coat:'#3f6d78', wares:'cups' }, { at:[15, -24], name:'FRUIT', cloth:['#5f9a4f', '#fff1c9'], coat:'#5f8f63', wares:'fruit' }, { at:[45, -24], name:'BOOKS', cloth:['#5b6fa8', '#e8d3a8'], coat:'#7b5ea8', wares:'books' }, { at:[-44, 14], turned:true, name:'GRILL', cloth:['#e08a2c', '#fff1dc'], coat:'#8f2f3d', wares:'grill' },
];
const CART = [60, 8];
const TABLES_OUT = [[-16, 12], [20, 12], [0, 38], [42, 40]];
function stall(s, { at:[x, z], turned, name, cloth, coat, wares }) {
  // u runs along the front as it is read, v goes back from it.
  const put = (u0, u1, y0, y1, v0, v1, color, lit) => turned ? s.fill(x - v1, x - v0, y0, y1, z - u1, z - u0, typeof color === 'function' ? (a, b, c) => color(z - c, b, x - a) : color, lit) : s.fill(x + u0, x + u1, y0, y1, z - v1, z - v0, typeof color === 'function' ? (a, b, c) => color(a - x, b, z - c) : color, lit);
  put(-12, 12, -4, 4, 0, 5, (u, y, v) => v ? WOOD : y > 1 ? cloth[(Math.floor((u + 24) / 3)) & 1] : u % 6 ? OAK : WOOD); put(-13, 13, 5, 5, -1, 6, '#dba768');
  put(-12, 12, -4, 24, 14, 14, u => u % 5 ? '#4a3540' : '#3f2d38'); put(-11, 11, 13, 13, 11, 13, OAK); for (let u = -10; u < 10; u += 3) put(u, u + 1, 14, 15 + (u & 1), 12, 13, () => pick([CREAM, ...cloth, GOLD]));
  for (const u of [-13, 13]) for (const v of [-1, 14]) put(u, u, -4, 27, v, v, WOOD);
  for (let i = 0; i <= 19; i++) put(-14, 14, 23 + Math.floor(i / 2.6), 24 + Math.floor(i / 2.6), i - 4, i - 4, u => cloth[Math.floor((u + 30) / 4) & 1]); put(-14, 14, 21, 22, -4, -4, (u, y) => y === 21 && (u + 30) % 4 === 0 ? null : cloth[Math.floor((u + 30) / 4) & 1]);
  put(-14, 14, 31, 40, 13, 14, (u, y) => y === 31 || y === 40 || Math.abs(u) === 14 ? GOLD : '#2f2338'); write((u, y, color, lit) => put(u, u, y, y, 12, 12, color, lit), name, 0, 38, '#ffe7a8', true);
  for (const u of [-9, 0, 9]) put(u, u + 1, 17, 19, 0, 1, LIT, true);
  // Whoever keeps it stands behind the counter.
  const u = name === 'TEA' ? 5 : -4; put(u - 2, u + 2, 0, 12, 8, 10, coat); put(u - 1, u + 1, 4, 10, 7, 7, CREAM); put(u - 2, u + 2, 13, 17, 7, 10, pick(['#e9c9b0', '#c99a7a', '#f0d4bc'])); put(u - 2, u + 2, 18, 19, 7, 10, name === 'SOUP' ? '#fff6e6' : pick(['#4a3540', '#6d4738', '#8a5f48'])); for (const a of [-1, 1]) put(u + a, u + a, 15, 15, 6, 6, '#3a2730');
  // What it sells.
  if (wares === 'bowls') { put(4, 10, 6, 11, 1, 5, '#b9bccb'); put(5, 9, 11, 11, 2, 4, '#e0a552'); for (const a of [-11, -7, -1]) { put(a, a + 2, 6, 7, 1, 3, a & 2 ? '#d9604f' : '#5b86c4'); put(a, a + 2, 7, 7, 1, 3, '#f0c27a'); } }
  if (wares === 'cups') { put(-10, -5, 6, 11, 1, 5, '#c9804f'); put(-4, -4, 9, 10, 2, 3, '#c9804f'); put(-9, -6, 12, 12, 2, 4, GOLD); for (const a of [-1, 2, 9]) put(a, a + 1, 6, 8, 1, 2, pick([CREAM, '#ffb8c4', '#9fe0c8'])); }
  if (wares === 'fruit') for (const [a, colors] of [[-11, ['#d9604f', '#c04a40']], [-5, ['#ffd36e', '#f0bd4a']], [1, ['#8f5aa8', '#7b4a94']], [7, ['#f0a052', '#e08a3c']]]) { put(a, a + 4, 6, 6, 0, 4, OAK); put(a, a + 4, 7, 8, 0, 4, (u, y, v) => y === 8 && (u + v) & 1 ? null : pick(colors)); }
  if (wares === 'books') for (let a = -11; a < 11; a++) { if (a % 6 === 0) continue; put(a, a, 6, 9 + (a * 7 & 3), 1, 4, ['#d9604f', '#e9b44f', '#5b86c4', '#7fae6a', '#a27bc0', '#f0dcb4'][(a * 5 + 60) % 6]); }
  if (wares === 'grill') { put(-1, 11, 6, 7, 0, 5, IRON); put(0, 10, 8, 8, 1, 4, () => pick(['#ff7a3a', '#ffb04a', '#ff5a2e']), true); for (const a of [1, 5, 9]) put(a, a, 9, 9, -1, 5, a === 5 ? '#ffd36e' : '#8a5f48'); put(-11, -8, 6, 6, 1, 4, CREAM); }
  // The menu stands in front of it, chalk on a dark board.
  put(7, 17, -4, 8, -7, -7, OAK); put(8, 16, -2, 7, -8, -8, '#27303a'); for (const [y, from, to, c] of [[6, 10, 14, '#ffe08a'], [4, 9, 15, '#f1e8d8'], [2, 9, 13, '#f1e8d8'], [0, 9, 14, '#f1e8d8']]) put(from, to, y, y, -9, -9, a => (a * 5 + y) % 4 === 0 ? null : c); put(8, 8, -4, 4, -4, -4, OAK); put(16, 16, -4, 4, -4, -4, OAK);
}
function market(s) {
  s.fill(-80, 80, -4, -4, -58, 62, (x, y, z) => (x / 79) ** 2 + ((z - 2) / 60) ** 2 > 1 ? null : (x + (Math.floor(z / 4) & 1) * 3) % 6 === 0 || z % 4 === 0 ? '#6f6070' : SETTS[(Math.floor((x + (Math.floor(z / 4) & 1) * 3) / 6) * 7 + Math.floor(z / 4) * 3 + 400) & 3]);
  STALLS.forEach(one => stall(s, one));
  // The cart that sells light.
  const [cx, cz] = CART; s.fill(cx - 10, cx + 10, 0, 2, cz - 5, cz + 5, (x, y) => y === 1 ? GOLD : '#7b3444').fill(cx - 9, cx + 9, 3, 3, cz - 4, cz + 4, OAK); for (const x of [cx - 6, cx + 6]) s.fill(x - 3, x + 3, -4, 2, cz + 6, cz + 6, (a, y) => { const d = Math.hypot(a - x, y + 1); return d > 3.4 ? null : d > 2.3 ? WOOD : d < 1 ? GOLD : null; });
  for (const x of [cx - 10, cx + 10]) s.fill(x, x, 3, 25, cz - 4, cz - 4, WOOD); s.fill(cx - 11, cx + 11, 25, 26, cz - 5, cz - 3, WOOD).fill(cx - 12, cx + 12, 28, 37, cz - 4, cz - 4, (x, y) => y === 28 || y === 37 || Math.abs(x - cx) === 12 ? GOLD : '#2f2338'); write((x, y, color, lit) => s.set(x, y, cz - 3, color, lit), 'LAMPS', cx, 35, '#ffe7a8', true);
  for (const [x, c] of [[-7, '#ff7a4e'], [0, '#8fdcf2'], [7, '#ffd36e']]) lantern(s, cx + x, 16, cz - 2, c); for (const [x, z, h, c] of [[-7, 1, 4, '#ffb8d8'], [-2, 2, 3, '#c9b4ff'], [3, 1, 5, '#ffb35a'], [7, 2, 3, '#a8e6a0']]) s.fill(cx + x - 1, cx + x + 1, 4, 3 + h, cz + z - 1, cz + z + 1, c, true).fill(cx + x - 1, cx + x + 1, 4 + h, 4 + h, cz + z - 1, cz + z + 1, DARK);
  s.fill(cx - 21, cx - 13, -4, 8, cz + 8, cz + 8, OAK).fill(cx - 20, cx - 14, -2, 7, cz + 9, cz + 9, '#27303a'); for (const [y, to] of [[5, 5], [3, 6], [1, 4]]) for (let i = 1; i < to; i++) if (i !== 3) s.set(cx - 20 + i, y, cz + 10, y === 5 ? '#ffe08a' : '#f1e8d8');
  // Two boards for whoever comes in, papers pinned to them.
  for (const [x, z, sheets] of [[-48, 42, [[-7, 4, 6, 7], [0, 2, 6, 9]]], [-28, 50, [[-5, 3, 9, 8]]]]) { s.fill(x - 9, x - 8, -4, 12, z, z, WOOD).fill(x + 8, x + 9, -4, 12, z, z, WOOD).fill(x - 9, x + 9, 0, 12, z + 1, z + 1, '#b98a5a').fill(x - 10, x + 10, 13, 14, z - 1, z + 3, RED); for (const [a, b, w, h] of sheets) { s.fill(x + a, x + a + w, b, b + h - 1, z + 2, z + 2, '#fff6e2').set(x + a + 2, b + h - 1, z + 3, '#d9604f'); for (let y = b + 1; y < b + h - 2; y += 2) s.fill(x + a + 1, x + a + w - 1 - (y % 3), y, y, z + 3, z + 3, '#6d6785'); } }
  // Tables in the open, with something eaten at each.
  for (const [x, z] of TABLES_OUT) { drum(s, x, z, 1.5, -3, 3, IRON); drum(s, x, z, 6.6, 4, 5, (a, y, b) => Math.hypot(a - x, b - z) > 5.6 ? OAK : '#dba768'); s.fill(x, x + 1, 6, 8, z - 1, z, '#ffcf7a', true).fill(x, x + 1, 9, 9, z - 1, z, DARK); for (const a of [-4, 3]) s.fill(x + a, x + a + 1, 6, 6, z + 1, z + 2, pick(['#d9604f', '#5b86c4', CREAM])); }
  for (const [x, z] of SEATS.market) drum(s, x, z, 3.7, -3, 1, (a, y) => y === 1 ? '#d9604f' : y === -1 ? '#a8484a' : '#7b3444');
  // Lights on lines above it all.
  const HUES = ['#ff7a4e', LIT, '#ffb35a', '#9fe0c8', LIT, '#ff9fb4'], line = (at, n, high, sag) => { for (let i = 0; i <= n; i++) { const [x, z] = at(i / n), y = high - round(Math.sin((i / n * 4) % 1 * Math.PI) * sag); s.set(x, y, z, IRON); if (i % 7 === 3) s.fill(x - 1, x + 1, y - 4, y - 1, z, z + 1, HUES[(i / 7 | 0) % 6], true); } };
  for (const [x, z] of [[-72, -30], [66, -36], [-74, 32], [76, -2]]) { s.fill(x, x + 1, -4, 49, z, z + 1, WOOD).fill(x - 1, x + 2, -4, -2, z - 1, z + 2, STONE); }
  line(k => [round(-72 + 138 * k), round(-30 - 6 * k)], 138, 50, 5); line(k => [round(-72 - 2 * k), round(-30 + 62 * k)], 62, 50, 4); line(k => [round(66 + 10 * k), round(-36 + 34 * k)], 34, 50, 4);
  for (const [x, z] of [[-30, 58], [4, 58]]) { s.fill(x, x, -4, 17, z, z, WOOD); lantern(s, x, 18, z, '#ff7a4e'); }
  for (const [x, z, n] of [[70, -16, 3], [-34, -44, 2], [30, -46, 3], [66, 40, 2]]) for (let i = 0; i < n; i++) s.fill(x - 4 + i, x + 3 - i, -4 + i * 6, 1 + i * 6, z - 3, z + 3, (a, y) => (y + 4) % 6 === 0 || (y + 4) % 6 === 5 ? OAK : '#8f5a38');
}

// Ten seats in each place, as in the others: [x, z, which way they are turned].
const E = Math.PI / 2;
export const SEATS = {
  pavilion:TABLE_AT.flatMap(([x, z]) => [[x - 13, z, E], [x + 13, z, -E]]),
  train:[...[0, 1, 2].flatMap(k => [[LEFT + 7 + k * BAY, -24, E], [LEFT + 29 + k * BAY, -24, -E]]), [LEFT + 7, 1, E], [LEFT + 29, 1, -E], [LEFT + 7 + 2 * BAY, 1, E], [LEFT + 29 + 2 * BAY, 1, -E]],
  market:[...TABLES_OUT.flatMap(([x, z]) => [[x - 12, z, E], [x + 12, z, -E]]), [-16, -1], [20, -1]],
};
const warm = '#ffd9a0';
// `floor` is raised above the grass like a room; what is under `roof` stays dry, and nobody walks on a `pool`. `glow` is lamplight on the ground: where, how strong, how far.
export const LANDS = {
  pavilion:{ at:[115, 465], build:pavilion, lamps:[[-24, 34, 8, '#ffc48a', 1900], [26, 34, 8, '#ffc48a', 1900]], floor:[-58, 58, -35, 35], pool:[58, 40, 16, 9.5], roof:[-62, 62, -40, 34], glow:[[-24, 0, 1, 46], [24, 0, 1, 46], [0, 38, .8, 30], [39, 48, 1, 24], [-58, 34, .6, 26]] },
  train:{ at:[-175, -455], build:train, lamps:[[-10, 32, 2, warm, 1000], [44, 32, 2, warm, 1000]], floor:[-38, 66, -31, 43], roof:[-37, 63, -38, 8], glow:[[-18, -10, .6, 36], [14, -10, .6, 36], [46, -10, .6, 36], [-34, 40, 1, 28], [62, 25, 1, 30], [-58, 28, .8, 24], [-82, -14, .7, 26]] },
  market:{ at:[460, 50], build:market, lamps:[[-20, 32, -4, '#ffb878', 1700], [34, 32, 4, '#ffb878', 1500]], glow:[[-45, -17, 1, 28], [-15, -17, 1, 28], [15, -17, 1, 28], [45, -17, 1, 28], [-38, 14, 1.1, 28], [60, 18, 1.2, 28], [-16, 14, .7, 22], [20, 14, .7, 22], [0, 40, .7, 22], [42, 42, .7, 22], [-13, 58, .8, 26]] },
};
// What can be looked at or used in them, as boxes from corner to corner.
const flat = (x, z) => [[x - 13, 20, z - 15], [x + 13, 41, z + 3]], easel = (x, z) => [[x - 5, -4, z - 2], [x + 5, 9, z + 3]];
export const STANDS = {
  pavilion:{ 'sight:pavilion':[[-75, -4, 23], [-49, 18, 29]], ...Object.fromEntries(TABLE_AT.map(([x, z], i) => [`table:${i}`, [[x - 7, 0, z - 6], [x + 7, 13, z + 6]]])) },
  train:{ 'sight:train':[[-78, -4, -26], [-38, 30, -4]], departures:[[-74, -4, 22], [-42, 21, 27]] },
  market:Object.fromEntries([...STALLS.slice(0, 4).flatMap(({ at:[x, z] }) => [flat(x, z), easel(x + 12, z + 8)]), [[-58, 20, 1], [-41, 41, 27]], [[-38, -4, -3], [-33, 9, 8]], [[CART[0] - 12, 14, CART[1] - 5], [CART[0] + 12, 38, CART[1] + 6]], easel(CART[0] - 17, CART[1] + 9), [[-58, -4, 41], [-38, 15, 46]], [[-38, -4, 49], [-18, 15, 54]]].map((box, i) => [`notice:${i}`, box])),
};

// ---- what moves
const still = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)'), matrix = new THREE.Matrix4(), color = new THREE.Color();
const many = (count, material) => Object.assign(new THREE.InstancedMesh(cube, material, count), { frustumCulled:false });
const box = (mesh, i, x, y, z, w, h, d) => mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z)), gone = (mesh, i) => mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
const done = mesh => { mesh.instanceMatrix.needsUpdate = true; };
const puffs = (add, count, from, hue = '#d9d4e8') => { const mesh = many(count, new THREE.MeshBasicMaterial({ color:hue, fog:false, transparent:true, opacity:.42 })); add(mesh, time => { for (let i = 0; i < count; i++) { const [x, y, z, size] = from(i, time); box(mesh, i, x, y, z, size, size, size); } done(mesh); }); };

// The view from the carriage: near and far things that pass at their own pace, by country: a town, fields, the sea, mountains, a wood.
const VIEW = [LEFT, RIGHT], LONG = 132, COUNTRY = 190;
const LAYERS = [{ z:-37, pace:.16, every:22 }, { z:-35.6, pace:.5, every:16.5 }, { z:-34, pace:1, every:44 }];
const SIGHTS = [
  [n => [[0, 9, 12, 9 + n % 5, '#3b3a6a'], [7, 9, 7, 13 + n % 4, '#34335f']], n => [[0, 9, 9, 8 + n % 4, ['#a8705a', '#7f86a8', '#b08a62'][n % 3]], [0, 17 + n % 4, 11, 2, '#5a3a4a'], [-2, 12, 2, 3, LIT], [2, 12, 2, 3, n % 2 ? LIT : '#ffb35a']]],
  [n => [[0, 9, 24, 5 + n % 3, '#2f5a58'], [4, 9, 14, 8 + n % 3, '#2a4f52']], n => n % 3 ? [[0, 9, 13, 4, '#5f8a4a'], [0, 13, 11, 1, '#d9b45a']] : [[0, 9, 2, 6, '#6d4738'], [0, 14, 8, 6, '#4f9a5f']]],
  [n => [[0, 9, 26, 7, '#2f6f9a'], [n % 9 - 4, 13, 5, 1, '#bfe3f0'], [n % 5 + 3, 11, 7, 1, '#8fc4dc']], n => n % 3 === 1 ? [[0, 13, 8, 2, '#8a5f48'], [0, 15, 1, 7, CREAM], [2, 16, 4, 5, '#fff1dc'], [-3, 15, 1, 1, LIT]] : []],
  [n => [[0, 9, 24, 7, '#4a5590'], [0, 16, 15, 4 + n % 3, '#55619e'], [0, 20 + n % 3, 7, 4, '#dfe6ff']], n => [[0, 9, 9, 4, '#33476a'], [2, 13, 1, 5, '#3f6a5c'], [-3, 12, 1, 4, '#3f6a5c']]],
  [n => [[0, 9, 22, 10 + n % 4, '#234a48']], n => [[0, 9, 2, 5, '#5a3a2e'], [0, 13, 8, 4, '#2f6e50'], [0, 17, 5, 4, '#357858'], [0, 21, 2, 3, '#3f8458']]],
];
// How far the train has come since its first ride: quick to start, slow to stop, and still at the station. The same for everyone.
const RIDE_LONG = 960, EASE = 9, FAST = 26;
export function travelled({ number, riding, left }) { const t = riding ? RIDE_LONG - left / 1000 : 0, gone = t < EASE ? t * t / EASE / 2 : t > RIDE_LONG - EASE ? RIDE_LONG - EASE - (RIDE_LONG - t) ** 2 / EASE / 2 : t - EASE / 2; return ((number % 500) * (RIDE_LONG - EASE) + gone) * FAST; }
const seconds = () => { const now = Date.now(); return still?.matches ? now - now % 60000 : now; };
export const lively = {
  pavilion(add) {
    // Petals that fall from the trees, and fish in the pond.
    const petals = many(26, new THREE.MeshBasicMaterial({ color:'#f3b6c8', fog:false })); add(petals, time => { for (let i = 0; i < 26; i++) { const k = (time * (.05 + i % 5 * .009) + i * .381) % 1, side = [[-68, -10], [-52, -38], [68, -8], [50, -38], [-60, 8]][i % 5]; box(petals, i, side[0] + Math.sin(time * .8 + i * 2) * 5 + k * 16 + i % 7 * 3 - 9, 28 - k * 31, side[1] + Math.cos(time * .6 + i) * 4 + k * 12, 1.2, .5, 1); } done(petals); });
    const fish = many(12, new THREE.MeshBasicMaterial({ fog:false })); for (let i = 0; i < 12; i++) fish.setColorAt(i, color.set(['#ff8a5a', '#fff1dc', '#ffb35a', '#e9695c'][i >> 1 & 3])); add(fish, time => { for (let i = 0; i < 6; i++) { const a = time * (.22 + i * .03) * (i & 1 ? 1 : -1) + i * 1.3, r = 5 + i % 3 * 2.6, way = i & 1 ? 1 : -1; for (const tail of [0, 1]) { const b = a - way * tail * .22; box(fish, i * 2 + tail, 58 + Math.cos(b) * r * 1.4, -3.3, 40 + Math.sin(b) * r * .72, tail ? 1.2 : 2.2, .5, tail ? .8 : 1.3); } } done(fish); });
  },
  train(add) {
    puffs(add, 14, (i, time) => { const { riding } = rideOf(), k = (time * (riding ? .42 : .13) + i / 14) % 1; return [-68 + (riding ? k * 46 : Math.sin(time + i) * 2), 35 + (riding ? Math.sqrt(k) * 17 : k * 22), -15 + Math.sin(i * 2.3) * 2, 1.5 + k * 6 * (1.2 - k * .6)]; });
    // Rods between the wheels, and the lamp of the signal.
    const rods = many(5, new THREE.MeshBasicMaterial({ fog:false })); for (let i = 0; i < 5; i++) rods.setColorAt(i, color.set(i < 3 ? '#e3dff0' : '#ffffff')); let last = null;
    add(rods, () => { const ride = rideOf(seconds()), a = travelled(ride) * .16; box(rods, 0, -61.5 + Math.cos(a) * 2.6, 1.5 + Math.sin(a) * 2.6, -3.2, 15, 1, 1); box(rods, 1, -49 + Math.cos(a) * 2.6, 1.5 + Math.sin(a) * 2.6, -3.2, 14, 1, 1); box(rods, 2, -74 + Math.cos(a) * 2.6, 3, -3.4, 7, 2, 1.4); box(rods, 3, -79.5, ride.riding ? 29.5 : 33.5, 10.6, 2.2, 2.2, 1); gone(rods, 4); if (last !== ride.riding) { last = ride.riding; rods.setColorAt(3, color.set(last ? '#7dffb0' : '#ff6a5a')); rods.instanceColor.needsUpdate = true; } done(rods); });
    // The minutes on the board, as large as it will hold them.
    const digits = many(110, new THREE.MeshBasicMaterial({ color:'#ffb347', fog:false })); let shown = -1;
    add(digits, () => { const { minutes } = rideOf(); if (minutes === shown) return; shown = minutes; let n = 0; const { cells, wide } = word(minutes), unit = word('MIN'); for (const [x, y] of cells) box(digits, n++, -62 - wide + x * 2, 12.5 - y * 2, 25.4, 2, 2, 1); for (const [x, y] of unit.cells) box(digits, n++, -55 + x, 9 - y, 25, 1, 1, 1); digits.count = n; done(digits); });
    // By day a bright sky comes before the night, and what passes stands in the sun.
    const skies = many(3, new THREE.MeshBasicMaterial({ fog:false, transparent:true, opacity:0 })); ['#cfe8f8', '#a9d3f2', '#7db6e8'].forEach((hue, i) => { box(skies, i, (VIEW[0] + VIEW[1]) / 2, [13.5, 21.5, 27.5][i], -37.45, VIEW[1] - VIEW[0], [9, 7, 5][i], .1); skies.setColorAt(i, color.set(hue)); }); skies.renderOrder = -1;
    add(skies, (time, day) => { skies.visible = day > .01; skies.material.opacity = day; });
    const pass = many(150, new THREE.MeshBasicMaterial({ fog:false })); for (let i = 0; i < 150; i++) pass.setColorAt(i, color.set('#fff'));
    add(pass, (time, day) => {
      pass.material.color.setScalar(1 + day * .9); const far = travelled(rideOf(seconds())); let n = 0;
      const put = (x, y, z, w, h, hex) => { const a = Math.max(VIEW[0] + .5, x - w / 2), b = Math.min(VIEW[1] - .5, x + w / 2), top = Math.min(30, y + h); if (b <= a || top <= y || n >= 150) return; box(pass, n, (a + b) / 2, (y + top) / 2, z, b - a, top - y, .8); pass.setColorAt(n++, color.set(hex)); };
      LAYERS.forEach(({ z, pace, every }, layer) => {
        const gone = far * pace, first = Math.floor((gone - LONG) / every);
        // Things stand along the line one after another; each belongs to the country it stands in.
        for (let i = first; i * every < gone + every; i++) { const x = VIEW[0] - 16 + (gone - i * every), count = i + 4000, land = ((Math.floor(i * every / pace / COUNTRY / FAST) % 5) + 5) % 5; if (x > VIEW[1] + 16) continue; if (layer === 2) { put(x, 9, z, 1.4, 22, '#2a2438'); put(x, 25, z, 7, 1, '#2a2438'); } else for (const [dx, y, w, h, hex] of SIGHTS[land][layer](count)) put(x + dx, y, z + (layer ? .1 : 0) + y * .004, w, h, hex); }
      });
      pass.count = n; pass.instanceColor.needsUpdate = true; done(pass);
    });
  },
  market(add) {
    puffs(add, 16, (i, time) => { const k = (time * .26 + i / 8) % 1, grill = i > 7; return grill ? [-46 + Math.sin(time + i * 2) * 1.6, 11 + k * 13, 9 + (i % 3 - 1) * 3, .7 + k * 1.6] : [-38 + Math.sin(time + i * 2) * 1.5, 12 + k * 10, -27, .7 + k * 1.4]; });
    // Moths round the lamps of the cart.
    const moths = many(8, new THREE.MeshBasicMaterial({ color:'#fff6dc', fog:false })); add(moths, time => { for (let i = 0; i < 8; i++) { const a = time * (.9 + i * .13) + i * 2.1; box(moths, i, CART[0] + (i % 3 - 1) * 7 + Math.cos(a) * 5, 19 + Math.sin(a * 1.7 + i) * 4, CART[1] + 2 + Math.sin(a) * 4, .9 + Math.abs(Math.sin(time * 14 + i)), .5, .7); } done(moths); });
  },
};
