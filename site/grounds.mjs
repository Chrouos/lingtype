// The places to read in besides the house, each on an island of its own.
// Everything is measured from the middle of its island; most readers face the camera.
import { PARLOUR_SPOTS, colours, fixed, furniture } from './decor.mjs';
import * as THREE from './vendor/three/three.mjs';
import { cube, scatter, stack as blocks, weathered } from './cubes.mjs';
import { LANDS, SEATS as FURTHER, lively as moves } from './lands.mjs';

const chance = scatter(23), pick = list => list[Math.floor(chance() * list.length)];
const WOOD = '#7a4a3a', OAK = '#a8683c', CREAM = '#efe4cf', IRON = '#3c3a52', LIT = '#ffd98a', STONE = '#8d86a5';
const LEAVES = ['#4f9a5f', '#3f8458', '#6bb06a', '#2f6e50'], PETALS = ['#ff9fb4', '#ffd36e', '#fff1dc', '#8fa8f2', '#e9695c'], BOOKS = ['#d9604f', '#e9b44f', '#5b86c4', '#7fae6a', '#a27bc0', '#f0dcb4', '#c97a4a', '#4f8f8a'];
const GRASS = ['#3f7a5c', '#397253', '#46845f', '#356b52'], SAND = ['#d8b982', '#e0c38f', '#cfae78', '#dcc08a'], MOSS = ['#3b6b50', '#446f4c', '#35634b', '#4d7a50'];

// Six kinds of room share their size: 120 across and 86 deep.
const X0 = -60, X1 = 60, Z0 = -40, Z1 = 46;
const floor = (s, planks) => s.fill(X0, X1, -4, -1, Z0, Z1, (x, y, z) => y < -1 ? '#6d6785' : planks[(Math.floor(z / 4) + (x % 23 === 0 ? 1 : 0)) & 3]);
const walls = (s, high, upper, lower) => { const paint = (x, y, z) => y === high ? CREAM : y === 12 ? CREAM : y < 12 ? lower : typeof upper === 'function' ? upper(x + z + 100, y) : upper; s.fill(X0, X1, 0, high, Z0, Z0, paint).fill(X0, X0, 0, high, Z0, Z1, paint); };
const chair = (s, x, z, color) => s.fill(x - 4, x + 4, 4, 5, z - 2, z + 5, color).fill(x - 4, x + 4, 6, 13, z - 3, z - 2, color).fill(x - 4, x - 3, 0, 3, z - 2, z - 1, IRON).fill(x + 3, x + 4, 0, 3, z - 2, z - 1, IRON).fill(x - 4, x - 3, 0, 3, z + 4, z + 5, IRON).fill(x + 3, x + 4, 0, 3, z + 4, z + 5, IRON);
// The same chair turned to face along the table, to the right (1) or the left (-1).
const sideChair = (s, x, z, way, color) => { const fill = (a, b, y0, y1, z0, z1, c) => s.fill(x + Math.min(a * way, b * way), x + Math.max(a * way, b * way), y0, y1, z + z0, z + z1, c); fill(-2, 5, 4, 5, -4, 4, color); fill(-3, -2, 6, 13, -4, 4, color); for (const a of [-2, 4]) for (const b of [-4, 3]) fill(a, a + 1, 0, 3, b, b + 1, IRON); };
const armchair = (s, x, z, color, cushion) => s.fill(x - 6, x + 6, 0, 5, z - 3, z + 5, color).fill(x - 4, x + 4, 5, 5, z - 3, z + 5, cushion).fill(x - 6, x + 6, 6, 14, z - 5, z - 4, color).fill(x - 6, x - 5, 6, 8, z - 3, z + 4, color).fill(x + 5, x + 6, 6, 8, z - 3, z + 4, color);
const bench = (s, x, z, low = 0) => s.fill(x - 6, x + 6, low + 4, low + 5, z - 2, z + 5, OAK).fill(x - 6, x + 6, low + 7, low + 12, z - 3, z - 3, OAK).fill(x - 6, x - 5, low, low + 3, z - 2, z + 4, IRON).fill(x + 5, x + 6, low, low + 3, z - 2, z + 4, IRON);
const leaves = (s, x, y, z, r, count, colors = LEAVES) => { for (let i = 0; i < count; i++) { const a = chance() * 6.3, b = Math.acos(chance() * 2 - 1), d = r * (.7 + chance() * .3); s.set(Math.round(x + Math.cos(a) * Math.sin(b) * d), Math.round(y + Math.cos(b) * d * .85), Math.round(z + Math.sin(a) * Math.sin(b) * d), pick(colors)); } };
const pot = (s, x, z, tall, low = 0) => { s.fill(x - 3, x + 3, low, low + 5, z - 3, z + 3, '#b5654a').fill(x, x, low + 6, low + tall - 5, z, z, '#5a3a2e'); leaves(s, x, low + tall, z, 7, 190); };
const shelves = (s, x0, x1, z, high) => { s.fill(x0, x1, 0, high, z, z + 3, WOOD).fill(x0 + 1, x1 - 1, 1, high - 1, z + 1, z + 3, null); for (let y = 0; y < high - 4; y += 9) { s.fill(x0, x1, y, y, z, z + 3, WOOD); for (let x = x0 + 1; x < x1; x++) if (chance() > .08) s.fill(x, x, y + 1, y + 5 + Math.floor(chance() * 3), z + 1, z + 2, pick(BOOKS)); } };
const pane = (s, z, y0, y1, long, glass) => s.fill(X0, X0, y0, y1, z, z + long, glass, true).set(X0, y0 + 4, z + 3, '#fff1c9', true).set(X0, y1 - 3, z + 7, '#fff1c9', true).set(X0, y1 - 5, z + long - 4, '#c9d4ff', true).fill(X0, X0, y0, y0, z - 1, z + long + 1, CREAM).fill(X0, X0, y1, y1, z - 1, z + long + 1, CREAM).fill(X0, X0, y0, y1, z + Math.round(long / 2), z + Math.round(long / 2), CREAM).fill(X0, X0, Math.round((y0 + y1) / 2), Math.round((y0 + y1) / 2), z, z + long, CREAM);
const pine = (s, x, z, h, y = -4) => { s.fill(x, x + 1, y, y + 4, z, z + 1, '#6d4738'); for (let i = 0; i < h; i++) { const r = Math.round((h - i) / h * 7 - (i % 4) * .6); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (a * a + b * b <= r * r + 1) s.set(x + a, y + 4 + i, z + b, pick(['#2f6e50', '#357858', '#2a6247'])); } };
const fire = (s, x, z, y = -4) => { for (let a = 0; a < 10; a++) s.fill(x + Math.round(Math.cos(a * .63) * 7), x + 1 + Math.round(Math.cos(a * .63) * 7), y, y + 1, z + Math.round(Math.sin(a * .63) * 7), z + 1 + Math.round(Math.sin(a * .63) * 7), STONE); s.fill(x - 4, x + 4, y, y + 1, z, z + 1, '#6d4738').fill(x, x + 1, y, y + 1, z - 4, z + 4, '#5a3a2e'); };

function classroom(s) {
  floor(s, ['#a77a55', '#9d7150', '#b0835c', '#a27653']); walls(s, 44, '#cfd8bf', '#7f9a86');
  // The blackboard, with a lesson left on it.
  s.fill(-37, 37, 15, 39, -39, -39, WOOD).fill(-36, 36, 16, 38, -39, -38, '#2b4a42').fill(-34, 34, 14, 14, -38, -36, OAK).fill(-8, -5, 15, 15, -36, -36, '#fff').fill(4, 8, 15, 16, -37, -36, '#5b86c4');
  for (const [y, from, to] of [[34, -30, 0], [30, -30, 12], [26, -30, -8], [22, -30, 4]]) for (let x = from; x <= to; x++) if (chance() > .25) s.fill(x, x, y, y + (chance() > .5 ? 1 : 0), -37, -37, '#e6efe2');
  s.fill(20, 28, 20, 20, -37, -37, '#ffe08a').fill(20, 20, 20, 29, -37, -37, '#ffe08a'); for (let i = 0; i < 9; i++) s.set(20 + i, 29 - i, -37, '#ffe08a');
  s.fill(45, 54, 30, 39, -39, -39, CREAM).fill(49, 49, 34, 38, -38, -38, IRON).fill(49, 52, 34, 34, -38, -38, IRON); pane(s, -30, 16, 36, 20, '#33427c'); pane(s, 0, 16, 36, 20, '#33427c');
  // A shelf of class books and a map on the far wall, a globe in the corner.
  for (const [x, z] of SEATS.classroom) { chair(s, x, z, '#c98a4e'); s.fill(x - 8, x + 8, 8, 9, z + 9, z + 16, '#dba768'); for (const a of [-8, 7]) s.fill(x + a, x + a + 1, 0, 7, z + 15, z + 16, IRON); if (chance() > .3) s.fill(x + 2, x + 6, 10, 10, z + 11, z + 14, pick(BOOKS)); if (chance() > .5) s.fill(x - 6, x - 5, 10, 12, z + 12, z + 13, pick(PETALS)); }
  s.fill(-58, -50, 0, 10, 28, 42, OAK).fill(-57, -51, 0, 8, 42, 42, () => pick(BOOKS)).fill(-56, -52, 11, 12, 33, 37, IRON).fill(-57, -51, 13, 19, 32, 38, (x, y, z) => Math.hypot(x + 54, y - 16, z - 35) > 3.9 ? null : chance() > .4 ? '#4f86b8' : '#7fbf7a'); pot(s, 53, -32, 22); pot(s, -54, -33, 18);
  for (const x of [-26, 26]) s.fill(x - 7, x + 7, 41, 42, -8, -4, LIT, true).fill(x - 8, x + 8, 43, 43, -9, -3, IRON);
}
function beach(s) {
  const stripes = (x, z, turned) => { for (let i = 0; i < 1; i++) s.fill(x - 5, x + 5, 2, 3, z - 1, z + 6, a => (a + 60) % 3 ? '#f1e8d8' : turned).fill(x - 5, x + 5, 4, 5, z - 2, z + 5, a => (a + 60) % 3 ? '#f1e8d8' : turned).fill(x - 5, x + 5, 6, 14, z - 4, z - 3, a => (a + 60) % 3 ? '#f1e8d8' : turned).fill(x - 5, x - 4, -4, 1, z, z + 5, WOOD).fill(x + 4, x + 5, -4, 1, z, z + 5, WOOD); };
  SEATS.beach.forEach(([x, z], i) => stripes(x, z, ['#e9695c', '#5fb0c4', '#e9b44f'][i % 3]));
  // Parasols stand behind the chairs so nobody disappears under them.
  for (const [x, z, c] of [[-46, -22, '#e9695c'], [2, -30, '#e9b44f'], [44, -20, '#5fb0c4']]) { s.fill(x, x, -4, 34, z, z, CREAM); for (let i = 0; i < 7; i++) { const r = 15 - i * 2; s.fill(x - r, x + r, 29 + i, 29 + i, z - r, z + r, (a, y, b) => Math.hypot(a - x, b - z) > r + .5 ? null : Math.floor((Math.atan2(b - z, a - x) + 3.2) * 1.27) % 2 ? c : '#f6ecd6'); } }
  const palm = (x, z, tall) => { const bend = y => Math.round(y * y / 160); for (let y = -4; y < tall; y++) s.fill(x + bend(y), x + 2 + bend(y), y, y, z, z + 2, y % 4 ? '#8f6a48' : '#7a583c'); const px = x + 1 + bend(tall); for (let k = 0; k < 8; k++) for (let i = 0; i < 17; i++) { const cx = px + Math.round(Math.cos(k * .785) * i), cz = z + 1 + Math.round(Math.sin(k * .785) * i), y = tall + 3 - Math.round((i - 5) ** 2 / 10); s.fill(cx, cx + 1, y, y + 1, cz, cz + 1, pick(LEAVES)); } s.fill(px - 1, px + 1, tall - 2, tall - 1, z + 3, z + 4, '#6d4738'); };
  palm(-66, -8, 40); palm(58, -30, 34); palm(22, -48, 28);
  // A bar made of driftwood, a boat drawn up on the sand, a castle someone left.
  s.fill(52, 68, -4, 6, 14, 20, OAK).fill(50, 70, 7, 8, 12, 22, '#dba768').fill(56, 57, 9, 13, 16, 17, '#7fae6a').fill(61, 62, 9, 12, 15, 16, '#e9695c').fill(65, 66, 9, 11, 17, 18, CREAM);
  for (let i = 0; i < 26; i++) { const w = Math.round(5 * Math.sin((i + 2) / 29 * Math.PI)); s.fill(-70 + i, -70 + i, -4, 0, 30 - w, 30 + w, '#3f6d9f').fill(-70 + i, -70 + i, -2, 0, 31 - w, 29 + w, null).fill(-70 + i, -70 + i, 1, 1, 30 - w, 30 - w, CREAM).fill(-70 + i, -70 + i, 1, 1, 30 + w, 30 + w, CREAM); }
  s.fill(30, 38, -4, -1, 42, 48, '#d8b982').fill(30, 32, 0, 3, 42, 44, '#e0c38f').fill(36, 38, 0, 3, 42, 44, '#e0c38f').set(31, 5, 43, '#e9695c').set(31, 4, 43, IRON); fire(s, 2, 30);
}
function bookstore(s) {
  floor(s, ['#8a5f48', '#7f5642', '#93684e', '#86593f']); walls(s, 48, '#8a4b4a', '#5d3438');
  for (let i = 0; i < 5; i++) shelves(s, -58 + i * 24, -36 + i * 24, -39, 43);
  s.fill(-59, -56, 0, 43, -28, 40, WOOD).fill(-58, -56, 1, 42, -27, 39, null); for (let y = 0; y < 39; y += 9) { s.fill(-59, -56, y, y, -28, 40, WOOD); for (let z = -27; z < 40; z++) if (chance() > .08) s.fill(-58, -57, y + 1, y + 5 + Math.floor(chance() * 3), z, z, pick(BOOKS)); }
  // A ladder for the high shelves, a table of new arrivals, and the counter by the door.
  for (const x of [22, 31]) for (let i = 0; i < 38; i++) s.set(x, i, -25 - Math.round(i / 4), OAK); for (let y = 4; y < 36; y += 5) s.fill(22, 31, y, y, -25 - Math.round(y / 4), -25 - Math.round(y / 4), OAK);
  s.fill(-9, 9, 0, 7, 24, 34, OAK).fill(-10, 10, 8, 8, 23, 35, '#c98a4e'); for (const [x, z] of [[-7, 26], [-2, 26], [4, 26], [8, 27], [-5, 31], [1, 31], [6, 32]]) for (let i = 0; i < 1 + Math.floor(chance() * 5); i++) s.fill(x - 1, x + 2, 9 + i, 9 + i, z - 1, z + 1, pick(BOOKS));
  s.fill(-50, 52, -1, -1, -26, 18, (x, y, z) => x < -47 || x > 49 || z < -23 || z > 15 ? '#d2b184' : (x + z) % 14 === 0 ? '#5b8f98' : '#3f6d78');
  s.fill(46, 58, 0, 9, 34, 42, WOOD).fill(45, 59, 10, 10, 33, 43, OAK).fill(49, 54, 11, 14, 36, 40, IRON).fill(50, 53, 15, 16, 37, 38, '#9fe0c8', true);
  SEATS.bookstore.forEach(([x, z], i) => armchair(s, x, z, ['#c98a4e', '#5f8f63', '#7b5ea8'][i % 3], ['#e9b44f', '#8fbf7f', '#a98ad0'][i % 3]));
  for (const x of [-36, 0, 36]) s.fill(x, x, 40, 48, -14, -14, IRON).fill(x - 3, x + 3, 36, 39, -17, -11, LIT, true).fill(x - 4, x + 4, 40, 40, -18, -10, IRON); pot(s, 54, -18, 20);
}
// Home, for company: a fire, the shelf guests may look through, and the front door.
function parlour(s, room) {
  const { chairs, seats, rug:[edge, line, , woven], wall:[spots, paper], trim, floor:planks, picture } = colours(room);
  floor(s, planks); walls(s, 46, (a, y) => a % 8 === 4 && y % 8 === 4 ? spots : paper, trim[0]);
  shelves(s, -57, -34, -39, 40); shelves(s, -33, -10, -39, 40);
  s.fill(2, 30, 0, 26, -39, -33, (x, y) => (y + Math.floor(x / 5) % 2 * 2) % 5 === 0 ? '#8f6a5c' : '#a97e6b').fill(7, 25, 0, 15, -36, -33, null).fill(7, 25, 0, 15, -38, -37, '#3a2630').fill(0, 32, 27, 28, -39, -31, OAK).fill(6, 26, 29, 46, -39, -36, '#a97e6b');
  s.fill(10, 22, 0, 2, -36, -34, '#6d4738').fill(12, 20, 3, 6, -36, -35, '#ff8f3f', true).fill(14, 18, 7, 9, -36, -35, '#ffd36e', true).fill(4, 6, 29, 33, -36, -34, '#5b86c4').fill(27, 29, 29, 31, -36, -34, LIT, true);
  s.fill(38, 54, 18, 34, -39, -39, OAK).fill(40, 52, 20, 32, -38, -38, (x, y) => picture((x - 39.5) / 13, (y - 19.5) / 13));
  // The way in, with a mat before it. The door in it is a piece of its own.
  s.fill(X0, X0, 0, 32, 4, 24, CREAM).fill(X0, X0, 0, 29, 7, 21, null).fill(X0 + 1, X0 + 12, -1, -1, 6, 22, '#8d6a4a');
  s.fill(-28, 30, -1, -1, -8, 30, (x, y, z) => { const d = Math.hypot((x - 1) / 29, (z - 11) / 19); return d > 1 || !fixed(room.set, 'rug') ? null : d > .9 ? edge : d > .82 ? line : woven; });
  s.fill(-9, 11, 5, 6, 5, 17, '#c98a4e').fill(-7, -6, 0, 4, 7, 8, OAK).fill(8, 9, 0, 4, 7, 8, OAK).fill(-7, -6, 0, 4, 14, 15, OAK).fill(8, 9, 0, 4, 14, 15, OAK).fill(-5, 0, 7, 8, 8, 13, '#5b86c4').fill(3, 6, 7, 9, 9, 12, CREAM);
  SEATS.parlour.forEach(([x, z], i) => armchair(s, x, z, ...(seats[i % 3] || chairs))); furniture(s, room.place, PARLOUR_SPOTS);
}
function cafe(s) {
  floor(s, ['#c9b79c', '#bfae94', '#d2c1a6', '#c4b298']); walls(s, 44, '#e7d3b4', '#4f7f78'); pane(s, -8, 16, 36, 30, '#33427c');
  // The counter with its machine, cups and cakes, under a striped awning.
  s.fill(-46, 24, 0, 12, -28, -20, '#5a3a2e').fill(-47, 25, 13, 13, -29, -19, '#dba768').fill(-48, 26, 37, 38, -39, -22, x => Math.floor((x + 60) / 6) % 2 ? '#f6ecd6' : '#3f8d84').fill(-48, 26, 33, 36, -22, -22, x => Math.floor((x + 60) / 6) % 2 ? '#f6ecd6' : '#3f8d84');
  s.fill(-40, -28, 14, 23, -27, -22, '#b9bccb').fill(-38, -30, 16, 19, -21, -21, IRON).fill(-38, -30, 24, 25, -26, -23, CREAM).fill(-20, 0, 14, 20, -27, -21, '#bfe3e6').fill(-19, -1, 14, 15, -26, -21, () => pick(['#e9695c', '#f0dcb4', '#8a5f48', '#ff9fb4'])).fill(-19, -1, 18, 18, -26, -21, () => pick(['#e9695c', '#f0dcb4', '#8a5f48', '#ff9fb4']));
  for (const [x, c] of [[6, '#d9604f'], [11, CREAM], [16, '#e9b44f'], [21, '#5b86c4']]) s.fill(x, x + 2, 14, 16, -25, -23, c); for (const y of [20, 28]) { s.fill(-44, 22, y, y, -39, -36, OAK); for (let x = -42; x < 22; x += 4) if (chance() > .2) s.fill(x, x + 1, y + 1, y + 3, -38, -37, pick([CREAM, '#e9695c', '#5fb0c4', '#e9b44f'])); }
  s.fill(32, 50, 18, 38, -39, -39, OAK).fill(33, 49, 19, 37, -39, -38, '#27303a'); for (const y of [33, 29, 25, 21]) for (let x = 35; x < 48; x++) if (chance() > .3) s.set(x, y, -37, y === 33 ? '#ffe08a' : '#f1e8d8');
  // An old piano against the wall.
  s.fill(-59, -50, 0, 20, 14, 38, '#4a2f2a').fill(-50, -45, 10, 11, 14, 38, '#4a2f2a').fill(-49, -46, 12, 12, 15, 37, (x, y, z) => z % 3 ? '#fff6e2' : '#2a2030').fill(-51, -51, 15, 18, 22, 30, '#fff6e2');
  // The long table, laid for six.
  s.fill(-25, 24, 9, 10, 12, 23, '#c98a4e').fill(-25, 24, 10, 10, 16, 19, CREAM); for (const x of [-24, 22]) for (const z of [13, 21]) s.fill(x, x + 1, 0, 8, z, z + 1, IRON);
  for (const x of [-20, -7, 6, 19]) s.fill(x - 3, x - 2, 11, 12, 13, 14, pick(['#d9604f', '#5b86c4', '#e9b44f'])).fill(x + 1, x + 3, 11, 11, 13, 14, '#8a5f48'); s.fill(-1, 1, 11, 13, 17, 18, '#4f9a5f').set(0, 14, 17, pick(PETALS)).set(-1, 14, 18, pick(PETALS));
  for (const [x, z] of [[46, 2], [24, 38]]) s.fill(x - 7, x + 7, 9, 10, z - 6, z + 6, (a, y, b) => Math.hypot(a - x, b - z) > 6.6 ? null : CREAM).fill(x, x, 0, 8, z, z, IRON).fill(x - 3, x + 3, 0, 0, z - 3, z + 3, IRON).fill(x - 3, x - 2, 11, 12, z + 1, z + 2, '#d9604f').fill(x + 2, x + 4, 11, 11, z - 1, z + 1, '#8a5f48').fill(x, x, 11, 13, z - 2, z - 2, '#4f9a5f').set(x, 14, z - 2, pick(PETALS));
  for (const [x, z, turn] of SEATS.cafe) if (turn) sideChair(s, x, z, Math.sign(turn), '#3f8d84'); else chair(s, x, z, '#3f8d84');
  for (let x = X0 + 1; x <= X1; x++) { const y = 42 - Math.round(5 * Math.sin((x + 60) % 30 / 30 * Math.PI)); s.set(x, y, -14, IRON); if ((x + 60) % 8 === 4) s.fill(x, x + 1, y - 2, y - 1, -14, -14, LIT, true); }
  s.fill(X1, X1, 0, 42, -14, -14, IRON); pot(s, 54, -30, 22); pot(s, -54, -34, 20);
}
function camp(s) {
  fire(s, 0, 8);
  // Logs round the fire, a tent, and the wood behind.
  for (const [x, z] of SEATS.camp) s.fill(x - 7, x + 7, -4, 0, z - 2, z + 3, (a, y, b) => Math.hypot(y + 2, b - z - .5) > 3 ? null : a === x - 7 || a === x + 7 ? '#d2a679' : (a + b) % 5 ? '#7a4a3a' : '#6d4035');
  for (let i = 0; i < 22; i++) { const half = Math.round((22 - i) * .62); s.fill(42 - half, 43 - half, -4 + i, -4 + i, -44, -18, i % 6 < 3 ? '#e9b44f' : '#d9983a').fill(42 + half, 43 + half, -4 + i, -4 + i, -44, -18, i % 6 < 3 ? '#e9b44f' : '#d9983a').fill(44 - half, 41 + half, -4 + i, -4 + i, -43, -43, '#b87a2f'); }
  s.fill(34, 51, -4, -3, -40, -18, '#5b6fa8').fill(42, 43, 18, 18, -45, -16, WOOD).fill(41, 43, 2, 5, -26, -24, LIT, true);
  for (const [x, z, h] of [[-62, -20, 30], [-48, -38, 36], [-30, -50, 28], [-10, -52, 34], [12, -54, 26], [66, -8, 30], [-68, 14, 22], [70, 18, 20], [-52, 40, 14]]) pine(s, x, z, h);
  // A kettle over the fire, a stack of wood, mushrooms.
  for (const x of [-9, 9]) for (let y = -4; y < 14; y++) s.set(x > 0 ? Math.round(9 - y * .5) : Math.round(-9 + y * .5), y, 8, IRON); s.fill(0, 0, 8, 12, 8, 8, IRON).fill(-2, 2, 4, 7, 6, 10, '#5b5876');
  for (let y = 0; y < 4; y++) for (let i = 0; i < 5 - y; i++) s.fill(52 + i * 4 + y * 2, 54 + i * 4 + y * 2, -4 + y * 3, -2 + y * 3, 34, 44, (x, a, z) => z === 44 ? '#d2a679' : '#7a4a3a'); for (const [x, z] of [[-40, 28], [-37, 31], [30, 46], [18, -36]]) s.fill(x, x, -4, -2, z, z, CREAM).fill(x - 1, x + 1, -1, -1, z - 1, z + 1, '#d9604f').set(x, 0, z, '#d9604f');
}
function stars(s) {
  // A rise with a telescope, blankets on the grass, and lanterns low enough not to spoil the sky.
  for (let y = 0; y < 7; y++) s.fill(-24, 24, -4 + y, -4 + y, -52, -22, (x, a, z) => Math.hypot(x / 24, (z + 38) / 15) > 1 - y * .06 ? null : pick(GRASS));
  for (const [x, z] of [[-7, -34], [7, -34], [0, -45]]) for (let y = 3; y < 20; y++) s.set(Math.round(x * (1 - (y - 3) / 17)), y, Math.round(-38 + (z + 38) * (1 - (y - 3) / 17)), OAK);
  for (let i = -9; i < 16; i++) { const r = i > 11 ? 4 : i < -5 ? 2 : 3, y = 24 + Math.round(i * .7), x = Math.round(i * .6); const dz = -38 - Math.round(i * .3); s.fill(x - r, x + r, y - r, y + r, dz - r, dz + r, (a, b, c) => Math.hypot(a - x, b - y, c - dz) > r + .3 ? null : i > 11 || i < -5 ? '#d8a24e' : '#e6e3f0'); }
  SEATS.stars.forEach(([x, z], i) => { const c = ['#c8504a', '#4f7fb8', '#5f8f63', '#b8904a'][i % 4]; s.fill(x - 9, x + 9, -4, -4, z - 6, z + 14, (a, y, b) => (Math.floor((a + 90) / 3) + Math.floor((b + 90) / 3)) % 2 ? c : '#f1e8d8'); });
  for (const [x, z] of [[-38, 16], [18, 22], [58, 8]]) s.fill(x - 1, x + 1, -4, -4, z - 1, z + 1, IRON).fill(x - 1, x + 1, -3, 0, z - 1, z + 1, LIT, true).fill(x - 1, x + 1, 1, 1, z - 1, z + 1, IRON);
  s.fill(24, 32, -3, 1, 30, 36, '#b98a5a').fill(23, 33, 2, 2, 29, 37, '#d9b98a').fill(27, 29, -3, -1, 41, 43, '#d9604f'); pine(s, -66, -12, 24); pine(s, 64, -20, 28); pine(s, 48, -38, 20);
  for (let i = 0; i < 90; i++) { const a = chance() * 6.28, r = 40 + chance() * 30, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r * .8); if (SEATS.stars.some(([sx, sz]) => Math.abs(sx - x) < 10 && z > sz - 7 && z < sz + 15)) continue; s.fill(x, x, -4, -3, z, z, '#4f9a5f').set(x, -2, z, pick(PETALS)); }
}
function greenhouse(s) {
  floor(s, ['#b9b0a0', '#aea595', '#c2b9a8', '#b4ab9b']);
  // Iron ribs with glass between them.
  const rib = (x, y, z) => (z === Z0 ? (x + 60) % 15 === 0 : (z + 40) % 14 === 0) || y % 14 === 0; s.fill(X0, X1, 0, 48, Z0, Z0, (x, y, z) => y < 5 ? '#8a5a4a' : rib(x, y, z) ? '#e6efe8' : '#3f6f78').fill(X0, X0, 0, 48, Z0, Z1, (x, y, z) => y < 5 ? '#8a5a4a' : rib(x, y, z) ? '#e6efe8' : '#457882');
  for (let i = 0; i < 3; i++) s.fill(X0 + i * 60, X0 + i * 60 + 1, 48 + 0, 49, Z0, -20, '#e6efe8');
  // Beds full of leaves and flowers along the glass, big plants, and a small fountain.
  const bed = (x0, x1, z0, z1) => { s.fill(x0, x1, 0, 5, z0, z1, '#8a5a4a').fill(x0 + 1, x1 - 1, 5, 5, z0 + 1, z1 - 1, '#4b3530'); for (let x = x0 + 1; x < x1; x++) for (let z = z0 + 1; z < z1; z++) if (chance() > .35) { const tall = 6 + Math.floor(chance() * 7); s.fill(x, x, 6, tall, z, z, pick(LEAVES)); if (chance() > .55) s.set(x, tall + 1, z, pick(PETALS)); } };
  bed(-58, 30, -38, -28); bed(-58, -48, -26, 42); bed(46, 58, 26, 42);
  const palm = (x, z, tall) => { s.fill(x, x + 1, 5, tall, z, z + 1, '#7a583c'); for (let k = 0; k < 9; k++) for (let i = 1; i < 14; i++) { const y = tall + 2 - Math.round((i - 5) ** 2 / 9); s.fill(x + Math.round(Math.cos(k * .7) * i), x + 1 + Math.round(Math.cos(k * .7) * i), y, y, z + Math.round(Math.sin(k * .7) * i), z + 1 + Math.round(Math.sin(k * .7) * i), pick(LEAVES)); } };
  palm(-42, -34, 34); palm(6, -34, 28); palm(-54, 8, 26); palm(44, -32, 38); s.fill(38, 50, 0, 5, -38, -26, '#b5654a');
  s.fill(-9, 9, 0, 4, 16, 34, (x, y, z) => { const d = Math.hypot(x, z - 25); return d > 9.3 ? null : d > 7.5 || y < 2 ? '#cfc4d6' : '#5fb0c4'; }).fill(-1, 1, 3, 12, 24, 26, '#cfc4d6').fill(-4, 4, 12, 12, 21, 29, (x, y, z) => Math.hypot(x, z - 25) > 4.3 ? null : '#cfc4d6').fill(-1, 1, 13, 15, 24, 26, '#a9dfe4');
  for (const [x, z] of SEATS.greenhouse) bench(s, x, z); for (let x = -56; x < 58; x += 2) if (chance() > .3) { const long = 3 + Math.floor(chance() * 12); s.fill(x, x, 47 - long, 47, Z0 + 1, Z0 + 1, pick(LEAVES)); }
  for (const x of [-24, 20]) s.fill(x, x, 40, 48, -12, -12, IRON).fill(x - 3, x + 3, 36, 39, -15, -9, LIT, true);
}
function aquarium(s) {
  floor(s, ['#2f3a5a', '#2b3553', '#344061', '#2d3856']); 
  // One wall is water. What swims in it is added after.
  const water = (x, y, z) => ['#1f6f9f', '#237aab', '#1c6694', '#2a86b5'][(Math.floor(y / 6) + Math.floor((x + z + 200) / 9)) & 3];
  s.fill(X0, X1, 0, 52, Z0, Z0, (x, y, z) => y < 5 || y > 48 ? '#24304f' : water(x, y, z)).fill(X0, X0, 0, 52, Z0, Z1, (x, y, z) => y < 5 || y > 48 ? '#24304f' : water(x, y, z));
  for (const x of [-20, 20]) s.fill(x, x + 1, 5, 48, Z0 + 1, Z0 + 1, '#24304f'); for (const z of [2]) s.fill(X0 + 1, X0 + 1, 5, 48, z, z + 1, '#24304f');
  for (let i = 0; i < 30; i++) { const x = -58 + Math.floor(chance() * 116), tall = 4 + Math.floor(chance() * 14), c = pick(['#e9695c', '#ff9fb4', '#4f9a8f', '#6bb06a', '#e9b44f']); s.fill(x, x + 1, 5, 5 + tall, Z0 + 1, Z0 + 1, c); if (chance() > .5) s.fill(x - 2, x + 3, 5 + Math.floor(tall / 2), 6 + Math.floor(tall / 2), Z0 + 1, Z0 + 1, c); }
  for (let i = 0; i < 18; i++) { const z = -36 + Math.floor(chance() * 78), tall = 4 + Math.floor(chance() * 12); s.fill(X0 + 1, X0 + 1, 5, 5 + tall, z, z + 1, pick(['#e9695c', '#ff9fb4', '#4f9a8f', '#e9b44f'])); }
  // A round tank of jellyfish in the middle.
  s.fill(-10, 10, 0, 4, 14, 34, (x, y, z) => Math.hypot(x, z - 24) > 10 ? null : '#24304f').fill(-10, 10, 26, 28, 14, 34, (x, y, z) => Math.hypot(x, z - 24) > 10 ? null : '#24304f').fill(-7, 7, 5, 25, 17, 31, (x, y, z) => { const d = Math.hypot(x, z - 24); return d > 7.4 || d < 6 ? null : '#2f7fb0'; });
  for (const [x, z] of SEATS.aquarium) s.fill(x - 7, x + 7, 0, 5, z - 3, z + 5, '#46557f').fill(x - 7, x + 7, 5, 5, z - 3, z + 5, '#6f80b0');
  s.fill(50, 58, 0, 14, 34, 42, '#46557f').fill(51, 57, 8, 13, 43, 43, '#9fe0f0', true); pot(s, 54, -30, 18);
}
// Things that never stop moving, drawn on their own.
const lively = {
  aquarium(add) {
    const fish = (hex, belly, big) => blocks(chance).fill(-3 * big, 3 * big, -big, big, 0, 0, (x, y) => Math.abs(x) + Math.abs(y) * 2 > 4 * big ? null : y < 0 ? belly : hex).fill(-5 * big, -3 * big, -big, big, 0, 0, (x, y) => Math.abs(y) > -3 * big - x + 1 ? null : hex).set(2 * big, big > 1 ? 1 : 0, 1, '#1d1828');
    ['#ffb05a', '#ffd66e', '#ff8fa0', '#9fe0f0', '#ffb05a', '#c9a8ff', '#ff7a5a', '#ffe08a'].forEach((hex, i) => { const one = fish(hex, '#fff1dc', i % 4 === 3 ? 2 : 1).build(false), pace = 5 + chance() * 8, at = chance() * 200, y = 14 + chance() * 28; add(one, time => { const p = (at + time * pace) % 220 - 110, back = i % 2; one.position.set(back ? -p * .5 : p * .5, y + Math.sin(time * 1.3 + i) * 2, Z0 + 3 + i % 3); one.scale.x = back ? -1 : 1; }); });
    // A whale shark passes now and then.
    const whale = blocks(chance).fill(-20, 18, -5, 5, 0, 1, (x, y) => Math.abs(y) > 5.6 * Math.sqrt(Math.max(0, 1 - (x / 20) ** 2)) ? null : y < -1 ? '#d7e6ee' : (x * 3 + y * 5) % 7 === 0 ? '#cfe4ee' : '#4f7f9f').fill(-28, -19, -7, 7, 0, 0, (x, y) => Math.abs(y) > -18 - x + 1 || Math.abs(y) < -22 - x ? null : '#4f7f9f').fill(-2, 4, 5, 9, 0, 0, (x, y) => x > 9 - y ? null : '#4f7f9f').set(14, 1, 2, '#1d1828').build(false);
    add(whale, time => { const p = (time * 6) % 260 - 130; whale.position.set(p, 32 + Math.sin(time * .4) * 3, Z0 + 2); whale.visible = Math.abs(p) < 42; });
    for (let i = 0; i < 4; i++) { const jelly = blocks(chance).fill(-2, 2, 0, 2, -2, 2, (x, y, z) => Math.hypot(x, z) > 2.6 - y * .5 ? null : ['#ffb8e0', '#c9b8ff'][i % 2], true).fill(-1, -1, -4, -1, 0, 0, '#f6d8ff', true).fill(1, 1, -5, -1, 0, 0, '#f6d8ff', true).build(false); add(jelly, time => { const a = time * .3 + i * 1.6; jelly.position.set(Math.cos(a) * 3.4, 10 + (Math.sin(time * .5 + i * 2) + 1) * 6, 34 + Math.sin(a) * 2); jelly.scale.set(1, .85 + .25 * Math.sin(time * 3 + i), 1); }); }
    for (let i = 0; i < 14; i++) { const bubble = blocks(chance).set(0, 0, 0, '#cfeef8', true).build(false); const x = -56 + chance() * 112, off = chance(); add(bubble, time => { bubble.position.set(x + Math.sin(time * 2 + i) * 1.5, 6 + ((time * .16 + off) % 1) * 42, Z0 + 2); }); }
  },
  camp:add => flames(add, 0, 8, -2, 1), beach:add => flames(add, 2, 30, -2, .8),
  greenhouse(add) {
    for (let i = 0; i < 10; i++) { const drop = blocks(chance).set(0, 0, 0, '#cfeef8', true).build(false); add(drop, time => { const k = (time * .9 + i / 10) % 1, a = i * 2.4; drop.position.set(Math.cos(a) * k * 6, 16 + Math.sin(k * Math.PI) * 4 - k * 11, 25 + Math.sin(a) * k * 6); }); }
    for (let i = 0; i < 5; i++) { const c = PETALS[i], wings = [-1, 1].map(side => blocks(chance).fill(0, 1, 0, 2, 0, 0, c, true).build(false)), fly = new THREE.Group(); wings.forEach(wing => fly.add(wing)); add(fly, time => { const a = time * (.3 + i * .05) + i * 1.9; fly.position.set(Math.cos(a) * (18 + i * 6), 18 + Math.sin(a * 2.3) * 6, -4 + Math.sin(a * 1.4) * 22); const flap = Math.abs(Math.sin(time * 9 + i)); wings[0].rotation.y = .3 + flap; wings[1].rotation.y = Math.PI - .3 - flap; }); }
  },
  cafe:add => steam(add, -34, 27, -24), ...moves,
};
function flames(add, x, z, y, big) { for (let i = 0; i < 12; i++) { const one = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:['#ff8a3c', '#ffb04a', '#ffe08a'][i % 3], fog:false })), a = i * 2.4, r = (i % 4) * 1.1 * big; add(one, time => { const tall = Math.max(1, (10 - r * 2) * big * (.55 + .45 * Math.abs(Math.sin(Math.floor(time * 9 + i * 3) * 1.7 + i)))); one.scale.set(1.6 * big, tall, 1.6 * big); one.position.set(x + Math.cos(a) * r, y + tall / 2, z + Math.sin(a) * r); }); } }
function steam(add, x, y, z) { for (let i = 0; i < 6; i++) { const one = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:'#f6f0ea', fog:false, transparent:true, opacity:.5 })); add(one, time => { const k = (time * .3 + i / 6) % 1; one.position.set(x + Math.sin(time + i * 2) * 1.6, y + k * 9, z); one.scale.setScalar(.6 + k); }); } }

// Ten seats in each place: [x, z, which way they are turned].
export const SEATS = {
  classroom:[[-42, -20], [-21, -20], [0, -20], [21, -20], [42, -20], [-32, 10], [-10, 10], [12, 10], [34, 10], [53, 10]],
  beach:[[-52, 2], [-30, -8], [-12, -14], [14, -14], [32, -8], [54, -4], [-36, 22, .5], [-22, 38, .5], [30, 22, -.5], [46, 32, -.4]],
  library:[[-34, 22], [-20, 22], [-6, 22], [8, 22], [22, 22], [-27, 42], [-12, 42], [3, 42], [18, 42], [36, 30]],
  bookstore:[[-42, -18], [-20, -18], [2, -18], [42, -8], [-38, 8], [-14, 6], [12, 4], [32, 14], [-34, 32], [28, 34]],
  cafe:[[-20, 6], [-7, 6], [6, 6], [19, 6], [-33, 17, Math.PI / 2], [32, 17, -Math.PI / 2], [38, -12], [54, -8], [10, 34], [38, 34]], // six round the long table, and two tables for two
  parlour:[[-40, -16], [-20, -16], [38, -14], [54, 4, -.4], [-40, 14, .4], [32, 14, -.4], [-30, 36, .4], [-8, 36], [14, 36], [38, 36, -.3]],
  camp:[[-20, -12, .3], [0, -16], [20, -12, -.3], [-38, 0, .7], [38, 0, -.7], [-44, 20, 1], [44, 20, -1], [-28, 36, .8], [28, 36, -.8], [-2, 40]],
  stars:[[-50, -6], [-28, -10], [30, -10], [52, 20], [-54, 24], [-26, 22], [0, 2], [4, 32], [34, 14], [-18, 44]],
  greenhouse:[[-34, -16], [-16, -16], [2, -16], [22, -16], [44, -14], [-34, 14], [-22, 34], [24, 12], [28, 34], [44, 8]],
  aquarium:[[-40, -14], [-22, -14], [-2, -14], [18, -14], [38, -14], [-40, 12], [-26, 32], [26, 12], [30, 34], [48, 14]],
  ...FURTHER,
};
// How high a seat is above the island, and whether it is only a blanket.
const LOW = { library:2, beach:5, camp:1, stars:-3, market:2 }, HIGH = 6;
export const onFloor = name => name === 'stars';
export const PLACES = ['library', 'classroom', 'cafe', 'bookstore', 'beach', 'camp', 'stars', 'greenhouse', 'aquarium', 'pavilion', 'train', 'market', 'parlour'];

// The places lie round the house as they are seen: so far to the right, so far back.
const yaw = .52, across = (right, back) => [Math.round(8 + right * Math.cos(yaw) - back * Math.sin(yaw)), Math.round(6 - right * Math.sin(yaw) - back * Math.cos(yaw))];
const warm = '#ffd9a0', cool = '#8fd0f0';
export const GROUNDS = {
  library:{ at:[-114, -24], lamps:[[0, 16, 24, warm, 1500], [30, 18, 30, warm, 700]] },
  camp:{ at:across(-300, 262), build:camp, lamps:[[0, 12, 12, '#ffa65a', 2600], [42, 8, -12, warm, 400]], ground:MOSS },
  stars:{ at:across(-88, 300), build:stars, lamps:[[-30, 16, 22, warm, 900], [30, 16, 20, '#a9b8ff', 1100]] },
  aquarium:{ at:across(126, 280), build:aquarium, lamps:[[-24, 26, -20, cool, 2400], [20, 24, 26, cool, 1500]], dry:true },
  greenhouse:{ at:across(322, 214), build:greenhouse, lamps:[[-24, 32, 0, warm, 1700], [22, 32, 0, warm, 1700]], dry:true },
  classroom:{ at:across(330, -70), build:classroom, lamps:[[-26, 36, 4, warm, 1800], [26, 36, 4, warm, 1800]], dry:true },
  cafe:{ at:across(196, -262), build:cafe, lamps:[[-22, 32, 4, warm, 1700], [26, 32, 6, warm, 1700]], dry:true },
  bookstore:{ at:across(-20, -300), build:bookstore, lamps:[[-30, 32, -2, warm, 1700], [28, 32, 0, warm, 1700]], dry:true },
  parlour:{ at:across(-345, 14), build:parlour, lamps:[[16, 12, -24, '#ffa65a', 2200], [-24, 32, 10, warm, 1700]], dry:true },
  beach:{ at:across(-240, -232), build:beach, lamps:[[2, 14, 32, '#ffa65a', 1500], [0, 34, 6, warm, 900]], ground:SAND, sea:true },
  ...LANDS,
};
export const ROOM = [X0, X1, Z0, Z1];
// The part of a place that is a step above the grass, and the part the weather keeps out of; in a room both are the whole of it.
const part = key => name => { const { at:[x, z], dry, [key]:own } = GROUNDS[name], one = dry ? ROOM : own; return one ? [x + one[0], x + one[1], z + one[2], z + one[3]] : null; };
export const floorOf = part('floor'), shelterOf = part('roof');
// Lamplight as it lies round the lamps of a place, painted on whatever stands there.
const shine = ({ glow }) => glow && ((color, x, z) => { let k = 0; for (const [a, b, power, far] of glow) k = Math.max(k, power * Math.max(0, 1 - Math.hypot(x - a, z - b) / far) ** 1.3); color.r *= 1 + k * 1.5; color.g *= 1 + k * .95; color.b *= 1 + k * .3; return color; });
const RX = 84, RZ = 66;
function island({ ground = GRASS, sea, glow }) {
  const group = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color(), cells = [], lamplit = shine({ glow });
  for (let x = -108; x <= 108; x += 4) for (let z = -88; z <= 92; z += 4) {
    const d = (x / RX) ** 2 + ((z - 2) / RZ) ** 2 + chance() * .05, wet = sea && d > .95; if (d > (sea ? 1.42 : 1)) continue;
    const deep = 6 + Math.max(0, 1 - d * .75) ** .8 * 44 * (.75 + chance() * .4);
    cells.push([x, wet ? -6.5 : -5.5, z, 3, wet ? pick(d < 1.05 ? ['#cfeef0', '#a9dfe4'] : ['#3f8fae', '#4a9cba', '#377f9e']) : pick(ground)], [x, -7 - deep / 2, z, deep, pick(['#4a4468', '#544d75', '#413b5e'])]);
  }
  const mesh = new THREE.InstancedMesh(cube, weathered(new THREE.MeshLambertMaterial()), cells.length);
  cells.forEach(([x, y, z, h, hex], i) => { matrix.makeScale(4, h, 4).setPosition(x, y, z); mesh.setMatrixAt(i, matrix); color.set(hex).multiplyScalar(.93 + chance() * .14); mesh.setColorAt(i, lamplit ? lamplit(color, x, z) : color); });
  mesh.receiveShadow = true; group.add(mesh); return group;
}
// Water is not walked on, though nothing stands there.
const water = pool => { const list = []; if (pool) for (let [x, z, a, b] = pool, i = -a; i <= a; i += 2) for (let k = -b; k <= b; k += 2) if ((i / a) ** 2 + (k / b) ** 2 <= 1) list.push([x + i, z + k]); return list; };
export function buildGround(name, away, room) {
  const { at, build } = GROUNDS[name], group = build ? island(GROUNDS[name]) : new THREE.Group(), s = blocks(chance), moving = [];
  if (build) build(s, room); else for (const [x, z] of SEATS.library) bench(s, x, z, -4);
  if (GROUNDS[name].dry) for (let i = 0; i < 60; i++) { const a = chance() * 6.28, x = Math.round(Math.cos(a) * 76), z = Math.round(Math.sin(a) * 60); if (x > X0 - 2 && x < X1 + 2 && z > Z0 - 2 && z < Z1 + 2) continue; s.fill(x, x, -4, -3, z, z, '#4f9a5f'); if (chance() > .4) s.set(x, -2, z, pick(PETALS)); }
  group.add(s.build(true, away, true, shine(GROUNDS[name]))); lively[name]?.((one, move) => { group.add(one); moving.push(move); });
  group.position.set(at[0], 0, at[1]); group.userData.solid = s.solid(1, 4).concat(GROUNDS[name].dry || GROUNDS[name].floor ? [] : s.solid(0, 0), water(GROUNDS[name].pool)).map(([x, z]) => [x + at[0], z + at[1]]); return Object.assign(group, { animate:(time, day = 0) => { for (const move of moving) move(time, day); } });
}
// The door of the living room: ajar with light behind it, or shut. It stands alone, so that nothing else in the room changes with it.
export function buildDoor(ajar, away) {
  const s = blocks(chance), [x, z] = GROUNDS.parlour.at;
  if (ajar) s.fill(X0, X0, 0, 29, 7, 21, '#ffd98a', true).fill(X0 + 1, X0 + 9, 0, 29, 6, 7, '#5f8f63').fill(X0 + 7, X0 + 8, 13, 14, 8, 8, '#e9b44f');
  else s.fill(X0, X0, 0, 29, 7, 21, (a, y, b) => b > 9 && b < 19 && (y > 3 && y < 13 || y > 16 && y < 27) ? '#527d57' : '#5f8f63').fill(X0 + 1, X0 + 1, 13, 14, 18, 19, '#e9b44f');
  const group = s.build(true, away, true); group.position.set(x, 0, z); group.userData.solid = s.solid(0, 4).map(([a, b]) => [a + x, b + z]); return group;
}
// Where a reader comes in: from the front, or round the side that is nearest the road.
export const arrival = name => { const [x, z] = GROUNDS[name].at; return name === 'library' ? [x + 30, z + 40] : [x - 14, z + 56]; };
const RING = [0, 15, 205, 146], GATE = [78, 104];
export const onRing = angle => [RING[0] + Math.cos(angle) * RING[2], RING[1] + Math.sin(angle) * RING[3]];
const angleOf = ([x, z]) => Math.atan2((z - RING[1]) / RING[3], (x - RING[0]) / RING[2]);
// The way from a place to the road round the house, nearest the place first.
function wayOut(name) {
  if (name === 'home') return [[31, 92], GATE, onRing(angleOf([78, 160]))];
  if (name === 'library') return [arrival(name), [-30, 70], GATE, onRing(angleOf([78, 160]))];
  const [x, z] = GROUNDS[name].at, doors = [[x - 14, z + 62], [x - 78, z + 12], [x + 78, z + 12]], road = door => onRing(angleOf(door)), far = door => Math.hypot(road(door)[0] - door[0], road(door)[1] - door[1]);
  const door = doors.reduce((best, one) => far(one) < far(best) ? one : best), way = door === doors[0] ? [] : [[door[0], z + 40]];
  return [arrival(name), ...way, door, road(door)];
}
// Every street as straight pieces: the ring round the house, the ways to the other places, and the paths by the house.
export const STREETS = [
  ...Array.from({ length:120 }, (_, i) => ({ kind:'ring', a:onRing(i / 60 * Math.PI), b:onRing((i + 1) / 60 * Math.PI) })),
  ...['home', ...PLACES.filter(one => one !== 'library')].map(name => { const way = wayOut(name); return { kind:'way', a:way.at(-1), b:way.at(-2) }; }),
  { kind:'path', a:GATE, b:[62, 97] }, { kind:'path', a:[62, 97], b:[-30, 70] }, { kind:'path', a:[-30, 70], b:arrival('library') },
];
// How far a point on the ground is from the middle of the nearest street.
export function streetAt(x, z, kind) {
  let best = Infinity;
  for (const { kind:one, a, b } of STREETS) { if (kind && one !== kind || Math.min(a[0], b[0]) - x > best || x - Math.max(a[0], b[0]) > best || Math.min(a[1], b[1]) - z > best || z - Math.max(a[1], b[1]) > best) continue; const dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k)); }
  return best;
}
export const onRoad = (x, z) => Math.min(streetAt(x, z, 'ring'), streetAt(x, z, 'way')) < 9;
export function route(from, to) {
  if (from === 'home' && to === 'library') return [[31, 92], [-30, 70], arrival(to)];
  if (from === 'library' && to === 'home') return [arrival(from), [-30, 70], [31, 92]];
  const out = wayOut(from), back = wayOut(to), a = angleOf(out.at(-1)); let turn = angleOf(back.at(-1)) - a;
  while (turn > Math.PI) turn -= Math.PI * 2; while (turn < -Math.PI) turn += Math.PI * 2;
  const steps = Math.ceil(Math.abs(turn) / .12); return [...out, ...Array.from({ length:Math.max(0, steps - 1) }, (_, i) => onRing(a + turn * (i + 1) / steps)), ...back.reverse()];
}
export const seatAt = (name, seat) => { const [x, z] = SEATS[name][seat], [ox, oz] = GROUNDS[name].at; return [ox + x, LOW[name] ?? HIGH, oz + z]; };
export const seatTurn = (name, seat) => SEATS[name][seat][2] || 0;
