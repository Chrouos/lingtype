// The places to read in besides the house, each on an island of its own, and the readers who sit there.
// Everything is measured from the middle of its island; readers face the camera.
import * as THREE from './vendor/three/three.mjs';
import { cube, scatter, stack as blocks } from './cubes.mjs';

const chance = scatter(23), pick = list => list[Math.floor(chance() * list.length)];
const WOOD = '#7a4a3a', OAK = '#a8683c', CREAM = '#efe4cf', IRON = '#3c3a52', LIT = '#ffd98a';
const LEAVES = ['#4f9a5f', '#3f8458', '#6bb06a', '#2f6e50'], BOOKS = ['#d9604f', '#e9b44f', '#5b86c4', '#7fae6a', '#a27bc0', '#f0dcb4', '#c97a4a', '#4f8f8a'];
const GRASS = ['#3f7a5c', '#397253', '#46845f', '#356b52'], SAND = ['#d8b982', '#e0c38f', '#cfae78', '#dcc08a'];

const floor = (s, x0, x1, z0, z1, planks) => s.fill(x0, x1, -4, -1, z0, z1, (x, y, z) => y < -1 ? '#6d6785' : planks[(Math.floor(z / 4) + (x % 23 === 0 ? 1 : 0)) & 3]);
const walls = (s, x0, x1, z0, z1, high, upper, lower) => s.fill(x0, x1, 0, high, z0, z0, (x, y) => y === high ? CREAM : y < 11 ? lower : upper).fill(x0, x0, 0, high, z0, z1, (x, y) => y === high ? CREAM : y < 11 ? lower : upper);
const chair = (s, x, z, color) => s.fill(x - 4, x + 4, 4, 5, z - 2, z + 5, color).fill(x - 4, x + 4, 6, 13, z - 3, z - 2, color).fill(x - 4, x - 3, 0, 3, z - 2, z - 1, IRON).fill(x + 3, x + 4, 0, 3, z - 2, z - 1, IRON).fill(x - 4, x - 3, 0, 3, z + 4, z + 5, IRON).fill(x + 3, x + 4, 0, 3, z + 4, z + 5, IRON);
const pot = (s, x, z, tall) => { s.fill(x - 2, x + 2, 0, 4, z - 2, z + 2, '#b5654a'); for (let i = 0; i < 90; i++) { const a = chance() * 6.3, r = chance() * 5; s.set(x + Math.round(Math.cos(a) * r), Math.round(tall - r * .8 - chance() * 6), z + Math.round(Math.sin(a) * r), pick(LEAVES)); } };
const shelves = (s, x0, x1, z, high) => { s.fill(x0, x1, 0, high, z, z + 3, WOOD).fill(x0 + 1, x1 - 1, 1, high - 1, z + 1, z + 3, null); for (let y = 0; y < high - 4; y += 9) { s.fill(x0, x1, y, y, z, z + 3, WOOD); for (let x = x0 + 1; x < x1; x++) if (chance() > .08) s.fill(x, x, y + 1, y + 5 + Math.floor(chance() * 3), z + 1, z + 2, pick(BOOKS)); } };

function classroom(s) {
  floor(s, -40, 40, -28, 30, ['#a77a55', '#9d7150', '#b0835c', '#a27653']); walls(s, -40, 40, -28, 30, 38, '#cfd8bf', '#7f9a86');
  // The blackboard, with a lesson left on it.
  s.fill(-24, 24, 13, 33, -27, -27, WOOD).fill(-23, 23, 14, 32, -27, -26, '#2b4a42').fill(-22, 22, 12, 12, -26, -25, OAK).fill(-8, -6, 13, 13, -25, -25, '#fff');
  for (const [y, from, to] of [[28, -18, 2], [24, -18, 10], [20, -18, -4]]) for (let x = from; x <= to; x++) if (chance() > .25) s.fill(x, x, y, y + (chance() > .5 ? 1 : 0), -25, -25, '#e6efe2');
  s.fill(13, 19, 19, 19, -25, -25, '#ffe08a').fill(13, 13, 19, 26, -25, -25, '#ffe08a'); for (let i = 0; i < 7; i++) s.set(13 + i, 26 - i, -25, '#ffe08a');
  s.fill(30, 37, 27, 34, -27, -27, CREAM).fill(33, 33, 30, 33, -26, -26, IRON).fill(33, 35, 30, 30, -26, -26, IRON);
  for (const z of [-20, 2]) s.fill(-40, -40, 15, 30, z, z + 14, '#9fc4d8').fill(-40, -40, 22, 22, z, z + 14, CREAM).fill(-40, -40, 15, 30, z + 7, z + 7, CREAM);
  for (const [x, z] of SEATS.classroom) { chair(s, x, z, '#c98a4e'); s.fill(x - 7, x + 7, 8, 9, z + 9, z + 15, '#dba768'); for (const a of [-7, 6]) s.fill(x + a, x + a + 1, 0, 7, z + 14, z + 15, IRON); if (chance() > .4) s.fill(x + 2, x + 5, 10, 10, z + 11, z + 13, pick(BOOKS)); }
  s.fill(-37, -30, 0, 9, 18, 27, OAK).fill(-36, -31, 10, 13, 20, 25, '#4f86b8').set(-34, 14, 22, '#7fbf7a'); pot(s, 35, -20, 18);
  s.fill(-14, 14, 37, 38, 4, 4, IRON); for (const x of [-10, 10]) s.fill(x - 4, x + 4, 35, 36, 2, 6, LIT, true);
}
function beach(s) {
  // The sea begins where the sand ends; a wave is always coming in.
  for (const [x, z] of SEATS.beach) s.fill(x - 5, x + 5, -4, 3, z - 1, z + 6, (a, y, c) => y < 2 ? null : a % 3 ? '#f1e8d8' : '#5fb0c4').fill(x - 5, x + 5, 4, 5, z - 2, z + 5, (a) => a % 3 ? '#f1e8d8' : '#e9695c').fill(x - 5, x + 5, 6, 12, z - 4, z - 3, (a) => a % 3 ? '#f1e8d8' : '#e9695c');
  for (const [x, z, c] of [[-22, -8, '#e9695c'], [16, -14, '#e9b44f']]) { s.fill(x, x, -4, 30, z, z, CREAM); for (let i = 0; i < 6; i++) { const r = 13 - i * 2; s.fill(x - r, x + r, 24 + i, 24 + i, z - r, z + r, (a, y, b) => Math.abs(a - x) + Math.abs(b - z) > r * 1.45 ? null : Math.floor((Math.atan2(b - z, a - x) + 3.2) * 1.27) % 2 ? c : '#f6ecd6'); } }
  const palm = (x, z, tall) => { for (let y = -4; y < tall; y++) s.fill(x + Math.round(y * y / 160), x + 2 + Math.round(y * y / 160), y, y, z, z + 1, y % 4 ? '#8f6a48' : '#7a583c'); const px = x + 1 + Math.round(tall * tall / 160); for (let k = 0; k < 7; k++) for (let i = 0; i < 13; i++) s.fill(px + Math.round(Math.cos(k * .9) * i), px + Math.round(Math.cos(k * .9) * i) + 1, tall + 2 - Math.round((i - 4) ** 2 / 9), tall + 3 - Math.round((i - 4) ** 2 / 9), z + Math.round(Math.sin(k * .9) * i), z + Math.round(Math.sin(k * .9) * i) + 1, pick(LEAVES)); s.fill(px - 1, px, tall - 1, tall, z + 1, z + 2, '#6d4738'); };
  palm(-40, -16, 34); palm(34, -24, 26);
  s.fill(38, 46, -4, 3, 6, 10, OAK).fill(37, 47, 4, 5, 5, 11, '#5fb0c4').fill(30, 32, -4, -3, 22, 23, '#e9695c').set(31, -2, 22, '#e9695c').fill(-6, -4, -4, -2, 28, 30, '#d8b982').fill(-5, -5, -1, 0, 29, 29, '#e0c38f');
  // A driftwood fire to read by.
  s.fill(0, 6, -4, -3, 14, 15, '#6d4738').fill(2, 3, -4, -2, 12, 17, '#5a3a2e').fill(1, 4, -2, 0, 13, 16, '#ff9a3c', true).fill(2, 3, 1, 3, 14, 15, '#ffd66e', true);
}
function bookstore(s) {
  floor(s, -40, 40, -28, 30, ['#8a5f48', '#7f5642', '#93684e', '#86593f']); walls(s, -40, 40, -28, 30, 40, '#8a4b4a', '#5d3438');
  shelves(s, -38, -14, -27, 34); shelves(s, -12, 12, -27, 34); shelves(s, 14, 38, -27, 34);
  s.fill(-39, -36, 0, 34, -20, 22, WOOD).fill(-38, -36, 1, 33, -19, 21, null); for (let y = 0; y < 30; y += 9) { s.fill(-39, -36, y, y, -20, 22, WOOD); for (let z = -19; z < 22; z++) if (chance() > .08) s.fill(-38, -37, y + 1, y + 5 + Math.floor(chance() * 3), z, z, pick(BOOKS)); }
  // A ladder for the high shelves, and a table of new arrivals.
  for (const x of [20, 28]) for (let i = 0; i < 30; i++) s.set(x, i, -14 - Math.round(i / 4), OAK); for (let y = 4; y < 28; y += 5) s.fill(20, 28, y, y, -14 - Math.round(y / 4), -14 - Math.round(y / 4), OAK);
  s.fill(-7, 7, 0, 7, 16, 24, OAK).fill(-8, 8, 8, 8, 15, 25, '#c98a4e'); for (const [x, z] of [[-5, 18], [0, 18], [5, 18], [-3, 22], [3, 22]]) for (let i = 0; i < 1 + Math.floor(chance() * 4); i++) s.fill(x - 1, x + 2, 9 + i, 9 + i, z - 1, z + 1, pick(BOOKS));
  s.fill(-28, 34, -1, -1, -14, 14, (x, y, z) => x < -26 || x > 32 || z < -12 || z > 12 ? '#d2b184' : '#3f6d78');
  for (const [x, z] of SEATS.bookstore) s.fill(x - 5, x + 5, 0, 5, z - 3, z + 5, '#c98a4e').fill(x - 5, x + 5, 5, 5, z - 3, z + 5, '#e9b44f').fill(x - 5, x + 5, 6, 13, z - 5, z - 4, '#c98a4e');
  for (const x of [-22, 4, 30]) s.fill(x, x, 33, 40, -10, -10, IRON).fill(x - 2, x + 2, 29, 32, -12, -8, LIT, true); pot(s, 36, 24, 15);
}
function cafe(s) {
  floor(s, -40, 40, -28, 30, ['#c9b79c', '#bfae94', '#d2c1a6', '#c4b298']); walls(s, -40, 40, -28, 30, 36, '#e7d3b4', '#4f7f78');
  // The counter with its machine, cups and cakes, under a striped awning.
  s.fill(-34, 22, 0, 11, -20, -13, '#5a3a2e').fill(-35, 23, 12, 12, -21, -12, '#dba768').fill(-36, 24, 30, 31, -27, -10, x => Math.floor((x + 40) / 5) % 2 ? '#f6ecd6' : '#3f8d84').fill(-36, 24, 27, 29, -10, -10, x => Math.floor((x + 40) / 5) % 2 ? '#f6ecd6' : '#3f8d84');
  s.fill(-28, -18, 13, 20, -19, -15, '#b9bccb').fill(-27, -19, 15, 17, -14, -14, IRON).fill(-26, -20, 21, 22, -18, -16, CREAM).fill(-10, 4, 13, 18, -19, -14, '#bfe3e6').fill(-9, 3, 13, 14, -18, -15, () => pick(['#e9695c', '#f0dcb4', '#8a5f48', '#ff9fb4'])).fill(12, 14, 13, 15, -17, -15, '#d9604f').fill(17, 19, 13, 16, -17, -15, CREAM);
  s.fill(27, 37, 14, 30, -27, -27, '#27303a'); for (const y of [26, 22, 18]) for (let x = 29; x < 36; x++) if (chance() > .3) s.set(x, y, -26, '#f1e8d8');
  for (const [x, z] of [[-20, 12], [8, 12], [31, -4]]) s.fill(x - 5, x + 5, 9, 10, z - 5, z + 5, (a, y, b) => Math.abs(a - x) + Math.abs(b - z) > 8 ? null : CREAM).fill(x, x, 0, 8, z, z, IRON).fill(x - 3, x + 3, 0, 0, z - 3, z + 3, IRON).fill(x - 2, x - 1, 11, 12, z + 1, z + 2, '#d9604f').fill(x + 2, x + 3, 11, 11, z - 1, z, '#8a5f48');
  for (const [x, z] of SEATS.cafe) chair(s, x, z, '#3f8d84');
  for (let x = -38; x <= 38; x++) { const y = 35 - Math.round(4 * Math.sin((x + 38) % 26 / 26 * Math.PI)); s.set(x, y, 8, IRON); if ((x + 38) % 7 === 3) s.fill(x, x + 1, y - 2, y - 1, 8, 8, LIT, true); }
  s.fill(-38, -38, 0, 36, 8, 8, IRON).fill(38, 38, 0, 36, 8, 8, IRON); pot(s, 36, 25, 16); pot(s, -34, 25, 13);
}
// Six seats in each place. A reader sits at [x, z], this high above the floor.
export const SEATS = {
  classroom:[[-24, -14], [0, -14], [24, -14], [-24, 9], [0, 9], [24, 9]],
  beach:[[-32, 4], [-14, 0], [6, -8], [24, -4], [-24, 22], [20, 18]],
  library:[[-20, 26], [-9, 26], [2, 26], [14, 26], [25, 26], [36, 20]],
  bookstore:[[-20, -8], [-2, -8], [16, -8], [-22, 12], [18, 12], [32, 4]],
  cafe:[[-30, 6], [-10, 6], [-1, 6], [19, 6], [22, -9], [31, 10]],
};
export const HIGH = 6;
export const GROUNDS = {
  library:{ at:[-114, -24], lamps:[[0, 14, 22], [20, 14, 12]], sign:47 },
  classroom:{ at:[196, -150], build:classroom, lamps:[[-10, 32, 6], [12, 32, 6]], sign:44 },
  cafe:{ at:[30, -214], build:cafe, lamps:[[-12, 28, 12], [20, 28, 10]], sign:42 },
  bookstore:{ at:[-214, 112], build:bookstore, lamps:[[-20, 28, -4], [22, 28, -4]], sign:46 },
  beach:{ at:[-66, 206], build:beach, lamps:[[3, 8, 18], [3, 20, 2]], sign:40, sand:true },
};
const RX = 58, RZ = 48;
function island(sand) {
  const group = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color(), cells = [];
  for (let x = -76; x <= 76; x += 4) for (let z = -68; z <= 72; z += 4) {
    const d = (x / RX) ** 2 + ((z - 1) / RZ) ** 2 + chance() * .05, wet = sand && d > .86; if (d > (sand ? 1.45 : 1)) continue;
    const deep = 5 + Math.max(0, 1 - d * .8) ** .8 * 34 * (.75 + chance() * .4);
    cells.push([x, wet ? -6.5 : -5.5, z, 3, wet ? pick(d < 1 ? ['#cfeef0', '#a9dfe4'] : ['#3f8fae', '#4a9cba', '#377f9e']) : pick(sand ? SAND : GRASS)], [x, -7 - deep / 2, z, deep, pick(['#4a4468', '#544d75', '#413b5e'])]);
  }
  const mesh = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), cells.length);
  cells.forEach(([x, y, z, h, hex], i) => { matrix.makeScale(4, h, 4).setPosition(x, y, z); mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color.set(hex).multiplyScalar(.93 + chance() * .14)); });
  mesh.receiveShadow = true; group.add(mesh); return group;
}
export function buildGround(name, away) {
  const { at, build, sand } = GROUNDS[name], group = build ? island(sand) : new THREE.Group(), s = blocks(chance);
  if (build) build(s); else for (const [x, z] of SEATS.library) s.fill(x - 5, x + 5, 0, 1, z - 2, z + 5, OAK).fill(x - 5, x + 5, 2, 8, z - 3, z - 3, OAK).fill(x - 5, x - 4, -4, -1, z, z + 4, IRON).fill(x + 4, x + 5, -4, -1, z, z + 4, IRON);
  group.add(s.build(true, away)); group.position.set(at[0], 0, at[1]); return group;
}
// Benches on the lawn and seats on the sand are lower than chairs.
export const seatAt = (name, seat) => { const [x, z] = SEATS[name][seat], [ox, oz] = GROUNDS[name].at; return [ox + x, name === 'library' ? 2 : HIGH, oz + z]; };

// ---- readers. A look is six digits: skin, hair, its colour, top, trousers, and what is on the head.
export const PARTS = ['skin', 'hair', 'dye', 'top', 'legs', 'hat'];
const looks = {
  skin:['#f3d3b8', '#e9c0a0', '#d9a883', '#c18a63', '#9c6b4a', '#7a5038', '#f8e0cf', '#b57c58'], dye:['#2f2530', '#5a3a2e', '#8f5a38', '#d8a24e', '#b5482f', '#8b8791', '#5b6fa8', '#d98aa8'],
  top:['#5b86c4', '#d9604f', '#5f8f63', '#e9b44f', '#7b5ea8', '#3f8d84', '#f0e2c8', '#3c3a52'], legs:['#3c3a52', '#4a5a7a', '#6d4738', '#7a7568', '#2f5a4a', '#7b3f4d', '#b9a587', '#22222e'],
};
const hairs = [
  () => {}, (s, c) => s.fill(-2, -2, 11, 14, 0, 2, c).fill(2, 2, 11, 14, 0, 2, c),
  (s, c) => s.fill(-3, -3, 9, 14, 0, 3, c).fill(3, 3, 9, 14, 0, 3, c).fill(-2, 2, 8, 14, -1, -1, c), (s, c) => s.fill(-3, -3, 4, 14, -1, 2, c).fill(3, 3, 4, 14, -1, 2, c).fill(-2, 2, 4, 14, -1, -1, c),
  (s, c) => s.fill(-1, 1, 16, 18, 0, 2, c), (s, c) => s.fill(-1, 1, 5, 13, -2, -1, c), (s, c) => { for (const [x, z] of [[-2, 0], [0, 1], [2, 0], [-1, 3], [1, 3]]) s.fill(x, x, 16, 17, z, z, c); },
  (s, c) => { for (let x = -3; x <= 3; x++) for (let y = 11; y <= 17; y++) for (let z = -1; z <= 3; z++) if ((x + y + z) & 1 && (y > 14 || Math.abs(x) === 3 || z < 0)) s.set(x, y, z, c); },
];
const hats = [
  () => {}, s => s.fill(-3, 3, 16, 17, -1, 4, '#d9604f').set(0, 18, 1, '#d9604f'), s => s.fill(-4, 4, 16, 16, -2, 5, '#e0c38f').fill(-2, 2, 17, 18, 0, 3, '#e0c38f').fill(-2, 2, 17, 17, 4, 4, '#d9604f'),
  s => { for (const x of [-2, 2]) s.fill(x, x, 16, 18, 1, 1, '#f1e8d8').fill(x > 0 ? x - 1 : x, x > 0 ? x : x + 1, 16, 16, 1, 1, '#f1e8d8'); }, s => s.fill(-3, 3, 16, 16, 1, 1, IRON).fill(-3, -3, 11, 15, 1, 2, IRON).fill(3, 3, 11, 15, 1, 2, IRON),
  s => { for (const [x, z, c] of [[-2, 4, '#ff9fb4'], [0, 4, '#ffd36e'], [2, 4, '#8fa8f2'], [-3, 2, '#ffd36e'], [3, 2, '#ff9fb4']]) s.set(x, 15, z, c); }, s => { for (let i = 0; i < 6; i++) { const r = Math.round((5 - i) / 1.7); s.fill(-r, r, 16 + i, 16 + i, 1 - r, 1 + r, '#5b4a8f'); } s.fill(-4, 4, 15, 15, -3, 5, '#5b4a8f'); }, s => s.fill(-3, 3, 16, 17, -1, 3, '#5b86c4').fill(-3, 3, 16, 16, 4, 6, '#3f6d9f'),
];
export function buildReader(look, book, away) {
  const [skin, hair, dye, top, legs, hat] = [...look].map(Number), s = blocks(scatter(5)), color = name => looks[name][{ skin, dye, top, legs }[name]];
  s.fill(-3, 3, 0, 8, 0, 2, color('top')).fill(-2, 2, 9, 9, 0, 2, color('skin')).fill(-2, 2, 10, 14, 0, 4, color('skin')).set(-1, 12, 4, '#2a2030').set(1, 12, 4, '#2a2030').set(-2, 11, 4, '#e79a8c').set(2, 11, 4, '#e79a8c');
  for (const x of [-3, 1]) s.fill(x, x + 2, 0, 1, 2, 6, color('legs')).fill(x, x + 2, -5, 1, 7, 8, color('legs')).fill(x, x + 2, -6, -6, 7, 9, '#2a2738');
  for (const x of [-4, 4]) s.fill(x, x, 4, 7, 1, 2, color('top')).fill(x, x, 3, 4, 2, 5, color('top')); s.fill(-3, -3, 3, 4, 5, 6, color('skin')).fill(3, 3, 3, 4, 5, 6, color('skin'));
  if (book) s.fill(-3, 3, 3, 7, 6, 6, '#fff6e2').fill(-4, 4, 3, 8, 7, 7, book).fill(0, 0, 3, 8, 7, 7, '#fff1c9');
  if (hair) s.fill(-2, 2, 15, 15, 0, 4, color('dye')).fill(-2, 2, 10, 14, 0, 0, color('dye')).fill(-2, 2, 14, 14, 4, 4, color('dye'));
  hairs[hair](s, color('dye')); hats[hat](s);
  return s.build(true, away);
}
export const bookColor = title => title ? BOOKS[[...title].reduce((sum, char) => sum + char.codePointAt(0), 0) % BOOKS.length] : null;
