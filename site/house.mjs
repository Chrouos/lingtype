// The house where a book is read at night: cubes under real light, shown in coarse pixels.
// Every thing has a level from 0 (dark) to 1 (lit). The night sets goals; the room eases to them.
import * as THREE from './vendor/three/three.mjs';
import { climate, cube, scatter, stack as blocks, weathered } from './cubes.mjs';
import { buildClouds, buildTown } from './town.mjs';
import { GROUNDS, ROOM, SEATS, arrival, buildGround, onFloor, onRoad, route, seatAt, seatTurn } from './grounds.mjs';
import { bookColor, buildReader } from './people.mjs';
import { createCat } from './cat.mjs';
import { createWeather } from './weather.mjs';
import { HOUSE_SPOTS, colours, furniture, roomOf } from './decor.mjs';


let roll = scatter(11);
const chance = () => roll(), stack = () => blocks(chance);
const pick = list => list[Math.floor(chance() * list.length)];

const CREAM = '#e4d3b0', SILVER = '#c9c6dc', IRON = '#3c3a52', DARK = '#29283d', WOOD = '#7a4a3a', OAK = '#a8683c', COPPER = '#d0804f', STONE = '#8d86a5', SLATE = '#5b5876';
const BOOKS = ['#d9604f', '#e9b44f', '#5b86c4', '#7fae6a', '#a27bc0', '#f0dcb4', '#c97a4a', '#4f8f8a'];
// The camera always looks from one side, so the edges of things can be placed for it.
const yaw = .52, pitch = .49, dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], AWAY = dir.map(value => value * -3.2);
const LEAVES = ['#4f9a5f', '#3f8458', '#6bb06a', '#2f6e50'], PETALS = ['#ff9fb4', '#ffd36e', '#fff1dc', '#8fa8f2', '#e9695c'];
const SKIN = '#e9c9b0';
export const SHELF = 28;

// A lily of silver: a small cup that opens upward.
function lily(s, x, y, z, color, lit) {
  s.set(x, y, z, color, lit).fill(x - 1, x + 1, y + 1, y + 2, z - 1, z + 1, color, lit);
  for (const [a, c] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) s.fill(x + a, x + a, y + 2, y + 4, z + c, z + c, color, lit);
}
const LILIES = [[16, 29, 3], [68, 29, 3], [97, 33, 20], [100, 37, 20], [103, 33, 20]];


function armchair(s, x0, z0, [PLUM, ROSE]) {
  s.fill(x0, x0 + 10, 0, 5, z0, z0 + 11, PLUM).fill(x0, x0 + 2, 6, 16, z0, z0 + 11, PLUM).fill(x0 + 3, x0 + 10, 6, 9, z0, z0 + 1, PLUM).fill(x0 + 3, x0 + 10, 6, 9, z0 + 10, z0 + 11, PLUM);
  s.fill(x0 + 3, x0 + 9, 6, 6, z0 + 2, z0 + 9, ROSE).fill(x0 + 3, x0 + 3, 7, 14, z0 + 2, z0 + 9, ROSE);
  for (const [x, z] of [[x0, z0], [x0 + 10, z0], [x0, z0 + 11], [x0 + 10, z0 + 11]]) s.set(x, 0, z, DARK);
}
// Someone sitting in an armchair, seen from the side they face.
function guest(s, x0, z0, { skin, top, legs, hair }) {
  s.fill(x0 + 4, x0 + 6, 7, 15, z0 + 3, z0 + 8, top).fill(x0 + 5, x0 + 9, 9, 10, z0 + 2, z0 + 2, top).fill(x0 + 5, x0 + 9, 9, 10, z0 + 9, z0 + 9, top);
  s.fill(x0 + 4, x0 + 8, 16, 20, z0 + 3, z0 + 7, skin).set(x0 + 8, 18, z0 + 4, '#3a2730').set(x0 + 8, 18, z0 + 6, '#3a2730');
  for (const z of [z0 + 3, z0 + 7]) s.fill(x0 + 7, x0 + 11, 7, 8, z, z + 1, legs).fill(x0 + 11, x0 + 12, 0, 6, z, z + 1, legs).fill(x0 + 11, x0 + 13, 0, 0, z, z + 1, DARK);
  if (hair) hairOf(s, x0, z0, hair, false);
}
function hairOf(s, x0, z0, color, lit) {
  s.fill(x0 + 4, x0 + 8, 21, 21, z0 + 3, z0 + 7, color, lit).fill(x0 + 4, x0 + 4, 17, 20, z0 + 3, z0 + 7, color, lit).fill(x0 + 5, x0 + 6, 19, 20, z0 + 3, z0 + 3, color, lit).fill(x0 + 5, x0 + 6, 19, 20, z0 + 7, z0 + 7, color, lit).fill(x0 + 5, x0 + 8, 20, 20, z0 + 3, z0 + 7, color, lit);
}

function room(style) {
  // The same books stand on the shelf however often the room is done up.
  const before = roll; roll = scatter(11);
  const s = stack(), { chairs:seats, rug:[edge, line, dots, woven], wall:[spots, paper], trim:[board, gap, ledge], floor:planks, picture } = colours(style);
  s.fill(0, 111, -2, -1, 0, 63, (x, y, z) => {
    if (y === -1 && x >= 28 && x <= 86 && z >= 24 && z <= 61) return x < 30 || x > 84 || z < 26 || z > 59 ? edge : x === 33 || x === 81 || z === 29 || z === 56 ? line : (style.rug === 'rug-stars' ? (x * 7 + z * 11) % 53 === 0 : (x + z) % 14 === 0) ? dots : woven;
    return planks[(Math.floor(z / 4) + (x % 29 === 0 ? 1 : 0)) % 4];
  });
  s.fill(-3, 113, -6, -3, -3, 65, (x, y, z) => (x * 7 + y * 3 + z * 5) % 11 < 2 ? '#7d7793' : '#6d6785');
  const wall = (a, y) => y >= 46 ? CREAM : y === 12 ? ledge : y < 12 ? (a % 10 === 0 ? gap : board) : a % 8 === 4 && y % 8 === 4 ? spots : paper;
  s.fill(-2, 111, 0, 47, -2, -1, (x, y) => wall(x + 2, y)).fill(-2, -1, 0, 47, 0, 63, (x, y, z) => wall(z + 3, y));
  // The window, and the night behind it.
  s.fill(77, 99, 15, 37, -2, -1, CREAM).fill(78, 98, 16, 36, -2, -1, null).fill(88, 88, 16, 36, -1, -1, CREAM).fill(78, 98, 26, 26, -1, -1, CREAM);
  s.fill(74, 76, 10, 40, 0, 1, '#a8484a').fill(100, 102, 10, 40, 0, 1, '#a8484a').fill(73, 103, 40, 41, 0, 2, COPPER);
  // The chimney breast and the hearth.
  s.fill(28, 60, 0, 47, 0, 3, (x, y) => y >= 46 ? CREAM : y < 22 ? ((x * 5 + y * 3) % 7 === 0 ? '#7d7793' : STONE) : (x + y) % 9 === 0 ? '#63607f' : SLATE);
  s.fill(36, 52, 0, 13, 0, 3, null).fill(36, 52, 0, 13, -1, -1, '#241f2c').fill(35, 53, 14, 14, 0, 4, '#a59bb5');
  s.fill(26, 62, 22, 23, 0, 6, CREAM).fill(32, 56, 0, 0, 4, 9, SLATE).fill(39, 49, 0, 1, 1, 2, '#5a3a2e').fill(41, 47, 2, 2, 0, 1, '#6d4738');
  s.fill(42, 46, 24, 30, 2, 4, WOOD).fill(43, 45, 26, 28, 4, 4, '#f1dfb8').set(44, 27, 4, DARK).fill(43, 45, 31, 31, 2, 4, COPPER);
  s.fill(35, 53, 33, 44, 4, 4, COPPER).fill(36, 52, 34, 43, 4, 4, (x, y) => picture((x - 35.5) / 17, (y - 33.5) / 10));
  for (const x of [30, 58]) s.fill(x - 1, x + 1, 24, 24, 2, 4, SILVER).fill(x, x, 25, 25, 3, 3, SILVER).fill(x, x, 26, 28, 3, 3, '#efe6d0');
  // Lilies of silver: two on the wall, three on a standing lamp.
  for (const x of [16, 68]) s.fill(x, x, 25, 26, 0, 3, SILVER).fill(x, x, 27, 28, 3, 3, SILVER).fill(x - 1, x + 1, 24, 24, 0, 0, SILVER);
  s.fill(98, 102, 0, 0, 18, 22, SILVER).fill(100, 100, 1, 36, 20, 20, SILVER).fill(97, 103, 30, 30, 20, 20, SILVER).fill(97, 97, 31, 32, 20, 20, SILVER).fill(103, 103, 31, 32, 20, 20, SILVER);
  // Books along the left wall.
  s.fill(0, 4, 0, 41, 3, 33, WOOD).fill(1, 4, 1, 40, 4, 32, null);
  for (const y of [0, 10, 20, 30]) { s.fill(0, 4, y, y, 4, 32, WOOD); for (let z = 4; z <= 32; z++) if (chance() > .1) s.fill(1, 3, y + 1, y + 5 + Math.floor(chance() * 4), z, z, pick(BOOKS)); }
  // A slate from a schoolroom.
  s.fill(0, 0, 13, 35, 37, 59, WOOD).fill(0, 0, 14, 34, 38, 58, '#27303a').fill(0, 1, 12, 12, 38, 58, WOOD);
  // The table with our glasses.
  s.fill(82, 98, 9, 9, 32, 46, (x, y, z) => (x < 84 || x > 96) && (z < 34 || z > 44) ? null : OAK).fill(89, 91, 1, 8, 38, 40, WOOD).fill(86, 94, 0, 0, 35, 43, WOOD);
  for (const [x, z] of [[85, 37], [94, 42], [88, 44]]) s.fill(x, x + 1, 10, 12, z, z + 1, '#bfe3e6').fill(x, x + 1, 10, 10, z, z + 1, '#e6c36a');
  s.fill(92, 94, 10, 14, 34, 36, '#9c4a52').fill(93, 93, 15, 16, 35, 35, '#9c4a52');
  // Chairs that embrace. Two guests on the left, and the reader's own chair facing the fire.
  const [cloth] = seats; armchair(s, 9, 14, seats); armchair(s, 9, 35, seats);
  s.fill(46, 58, 0, 5, 49, 60, cloth).fill(46, 58, 6, 13, 58, 60, cloth).fill(46, 47, 6, 9, 49, 57, cloth).fill(57, 58, 6, 9, 49, 57, cloth);
  furniture(s, style.place, HOUSE_SPOTS);
  // The paint last used, with its brush.
  s.fill(90, 94, 0, 5, 54, 58, SILVER).fill(91, 93, 5, 5, 55, 57, paper).set(94, 4, 58, paper).set(94, 3, 58, paper).fill(92, 92, 6, 9, 56, 56, OAK).fill(91, 93, 6, 6, 56, 56, paper);
  // Vines over the walls, and books that found no room on the shelf.
  for (let x = 88; x <= 111; x++) s.fill(x, x, 47 - Math.floor(chance() * (x - 82) * .55), 48, 0, 0, () => chance() > .2 ? pick(LEAVES) : null);
  for (let z = 36; z <= 63; z++) s.fill(0, 0, 47 - Math.floor(chance() * 8), 48, z, z, () => chance() > .25 ? pick(LEAVES) : null);
  for (const [x, z, high] of [[24, 30, 3], [70, 46, 5]]) for (let i = 0; i < high; i++) s.fill(x + i % 2, x + 5 + i % 2, i, i, z, z + 3, pick(BOOKS));
  s.fill(48, 50, 24, 26, 3, 5, '#e9b44f').set(51, 25, 4, '#e9b44f').fill(33, 37, 24, 24, 2, 5, '#5b86c4').fill(33, 37, 25, 25, 2, 5, '#d9604f');
  // The lantern the reader carried in.
  s.fill(63, 65, 0, 0, 55, 57, IRON).fill(63, 65, 5, 5, 55, 57, IRON).set(64, 6, 56, IRON);
  for (const [x, z] of [[63, 55], [65, 55], [63, 57], [65, 57]]) s.fill(x, x, 1, 4, z, z, IRON);
  const built = s.build(true, AWAY); roll = before; return built;
}
// The Time Traveller by his fire, and two of his guests.
function company() {
  const s = stack();
  guest(s, 9, 14, { skin:SKIN, top:'#5f8f63', legs:'#3c3a52' });
  guest(s, 9, 35, { skin:'#c99a7a', top:'#5b6fa8', legs:'#4a4468', hair:'#2f2530' });
  const x = 63, z = 9, coat = '#34506a';
  for (const a of [x + 1, x + 4]) s.fill(a, a + 1, 0, 7, z + 1, z + 2, '#2f2d44').fill(a, a + 1, 0, 0, z + 1, z + 3, DARK);
  s.fill(x, x + 6, 8, 16, z, z + 3, coat).fill(x + 2, x + 4, 8, 15, z + 3, z + 3, '#8c5a3c').set(x + 3, 16, z + 3, '#f1e8d8').fill(x - 1, x - 1, 9, 16, z + 1, z + 2, coat).fill(x - 1, x - 1, 8, 8, z + 1, z + 2, SKIN);
  s.fill(x + 1, x + 5, 17, 21, z, z + 2, SKIN).fill(x + 1, x + 5, 22, 22, z, z + 3, '#8b8791').fill(x + 1, x + 5, 19, 21, z, z, '#8b8791');
  return s.build(true, AWAY);
}

// The hilltop the room stands on, with nothing around it but sky.
// Two islands: the house, and the public library a short bridge away.
export const shore = (x, z) => Math.min(((x - 56) / 106) ** 2 + ((z - 34) / 80) ** 2, ((x + 114) / 56) ** 2 + ((z + 18) / 56) ** 2);
// The library everyone shares: steps, columns, tall windows with light behind them, and a book over the door.
function library(s) {
  const wall = '#d9cfc0', shade = '#b9ad9f', roof = '#3f6d78', lit = '#ffd98a';
  s.fill(-140, -88, -4, -2, -46, -8, '#8d86a5').fill(-136, -92, -1, 24, -42, -16, (x, y) => (Math.floor(y / 4) + (x % 8 === 0 ? 1 : 0)) % 5 === 0 ? shade : wall);
  s.fill(-139, -89, 25, 27, -45, -9, '#efe4cf').fill(-137, -91, 28, 28, -43, -11, shade);
  for (let i = 0; i < 9; i++) s.fill(-137 + i * 2, -91 - i * 2, 29 + i, 29 + i, -43, -11, (x, y, z) => z >= -12 && i < 8 ? '#efe4cf' : roof);
  for (const x of [-134, -125, -104, -95]) s.fill(x, x + 2, -1, 24, -12, -10, '#f4ead6').fill(x - 1, x + 3, -1, 0, -13, -9, shade).fill(x - 1, x + 3, 23, 24, -13, -9, shade);
  s.fill(-119, -109, -1, 15, -15, -15, '#7a4a3a').fill(-118, -115, 1, 13, -15, -15, lit, true).fill(-113, -110, 1, 13, -15, -15, lit, true).fill(-120, -108, 16, 17, -15, -14, '#efe4cf');
  for (const x of [-131, -101]) s.fill(x, x + 4, 5, 18, -15, -15, lit, true).fill(x + 2, x + 2, 5, 18, -15, -15, '#7a4a3a').fill(x, x + 4, 12, 12, -15, -15, '#7a4a3a');
  for (const z of [-38, -29, -21]) s.fill(-91, -91, 5, 18, z, z + 3, lit, true).fill(-91, -91, 12, 12, z, z + 3, '#7a4a3a').fill(-91, -91, 4, 4, z - 1, z + 4, '#efe4cf');
  s.fill(-119, -115, 30, 34, -10, -10, '#fff6e2').fill(-113, -109, 30, 34, -10, -10, '#fff6e2').fill(-114, -114, 29, 33, -10, -10, '#d9604f').fill(-119, -109, 29, 29, -10, -10, '#d9604f');
  for (let i = 0; i < 3; i++) s.fill(-122, -106, -4, -3 + i, -7 - i, -5 - i, '#cfc4d6');
  for (const x of [-132, -98]) s.fill(x - 3, x + 3, -4, 0, -5, -1, '#2f6e50').fill(x - 2, x + 2, 1, 2, -4, -2, () => pick(LEAVES));
}
// A balloon tied up beside the island, to go to the other places in.
function balloon() {
  const s = stack();
  s.fill(-5, 5, 0, 7, -5, 5, (x, y) => y === 7 ? '#dba768' : (x + y) % 2 ? '#a8683c' : '#8f5a38').fill(-4, 4, 2, 7, -4, 4, null);
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) s.fill(x, x, 8, 16, z, z, IRON);
  for (let y = 0; y <= 30; y++) {
    const wide = y < 13 ? 5 + y * .82 : Math.sqrt(Math.max(0, 1 - ((y - 14) / 17) ** 2)) * 16;
    for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) { const far = Math.hypot(x, z); if (far <= wide && far > wide - 2.2) s.set(x, 16 + y, z, y > 11 && y < 15 ? '#f6ecd6' : Math.floor((Math.atan2(z, x) + 3.2) * 1.91) % 2 ? '#d9604f' : '#e9b44f'); }
  }
  return s.build(true, AWAY);
}
// What can be gone up to, as boxes from corner to corner.
const WAYS = {
  balloon:[[104, 8, -91], [136, 62, -59]], room:[[88, 0, 52], [96, 10, 60]], shelf:[[0, 0, 3], [7, 43, 34]], slate:[[0, 13, 40], [3, 34, 57]], chair:[[44, 0, 46], [60, 22, 63]], fire:[[31, 0, 0], [57, 31, 9]], board:[[115, -4, 76], [137, 17, 81]],
  me:[[25, -4, 84], [37, 19, 99]], library:[[-141, -4, -46], [-87, 38, -5]], door:[[-141, -4, -46], [-87, 38, -5]], road:[[70, -4, 88], [88, 22, 94]], stall:[[96, -4, 92], [114, 20, 107]], 'ground:home':[[-20, -8, -14], [120, 44, 90]],
  case:[[GROUNDS.parlour.at[0] - 58, 0, GROUNDS.parlour.at[1] - 40], [GROUNDS.parlour.at[0] - 9, 41, GROUNDS.parlour.at[1] - 35]], door2:[[GROUNDS.parlour.at[0] - 61, 0, GROUNDS.parlour.at[1] + 3], [GROUNDS.parlour.at[0] - 50, 33, GROUNDS.parlour.at[1] + 25]],
  shelves:[[GROUNDS.bookstore.at[0] - 58, 0, GROUNDS.bookstore.at[1] - 40], [GROUNDS.bookstore.at[0] + 58, 43, GROUNDS.bookstore.at[1] - 34]],
};
for (const [name, { at:[x, z] }] of Object.entries(GROUNDS)) WAYS[`ground:${name}`] = [[x - 62, -8, z - 42], [x + 62, 46, z + 48]];
HOUSE_SPOTS.forEach(([x, z], i) => { WAYS[`spot:${i}`] = [[x - 7, 0, z - 5], [x + 7, 12, z + 5]]; });
for (const [name, seats] of Object.entries(SEATS)) seats.forEach((_, i) => { const [x, y, z] = seatAt(name, i); WAYS[`seat:${name}:${i}`] = [[x - 6, y - 6, z - 4], [x + 6, y + 17, z + 9]]; });
function hill() {
  const group = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color(), grass = [], rock = [];
  const top = () => -4;
  for (let x = -172; x <= 172; x += 4) for (let z = -76; z <= 120; z += 4) {
    const d = shore(x, z) + chance() * .05; if (d > 1) continue;
    const deep = 6 + (1 - d) ** .8 * 40 * (.75 + chance() * .4);
    grass.push([x, -5.5, z, 3, pick(['#3f7a5c', '#397253', '#46845f', '#356b52'])]); rock.push([x, -7 - deep / 2, z, deep, pick(['#4a4468', '#544d75', '#413b5e'])]);
  }
  for (const list of [grass, rock]) {
    const mesh = new THREE.InstancedMesh(cube, weathered(new THREE.MeshLambertMaterial()), list.length);
    list.forEach(([x, y, z, h, hex], i) => { matrix.makeScale(4, h, 4).setPosition(x, y, z); mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color.set(hex).multiplyScalar(.93 + chance() * .14)); });
    mesh.receiveShadow = true; group.add(mesh);
  }
  const s = stack();
  const pine = (x, y, z, h) => { s.fill(x, x + 1, y, y + 3, z, z + 1, '#6d4738'); for (let i = 0; i < h; i++) { const r = Math.round((h - i) / h * 5.5 - (i % 4) * .55); s.fill(x - r, x + 1 + r, y + 3 + i, y + 3 + i, z - r, z + 1 + r, (a, b, c) => Math.abs(a - x - .5) + Math.abs(c - z - .5) > r * 1.5 + 1 ? null : i > h - 3 ? '#4f9a7a' : pick(['#2a6454', '#327058', '#255c4d'])); } };
  for (const [x, z, h] of [[-26, 0, 19], [-36, 28, 13], [-6, -26, 14], [134, -6, 17], [146, 20, 12]]) pine(x, top(), z, h);
  for (let i = 0; i < 70; i++) { const x = -60 + Math.floor(chance() * 230), z = -40 + Math.floor(chance() * 150); if (x > -6 && x < 116 && z > -6 && z < 68) continue; if (shore(x, z) > .82) continue; s.fill(x, x, -4, -3 + Math.floor(chance() * 2), z, z, '#5aa172'); if (i % 3 === 0) s.set(x, -1, z, pick(['#ff9fb4', '#ffd36e', '#fff1dc', '#b9a2f2'])); }
  // A board by the path, where the nights are written up.
  s.fill(118, 118, -4, 12, 78, 78, WOOD).fill(134, 134, -4, 12, 78, 78, WOOD).fill(117, 135, 4, 14, 79, 79, OAK).fill(116, 136, 15, 15, 78, 80, WOOD);
  for (const [x, y] of [[120, 9], [125, 7], [130, 10], [122, 5]]) s.fill(x, x + 2, y, y + 3, 80, 80, '#f1e8d8');
  for (let i = 0; i < 3; i++) s.fill(60 + i, 72 + i, -4, -4, 67 + i * 9, 72 + i * 9, '#a59bb5').fill(61 + i, 71 + i, -4, -4, 73 + i * 9, 73 + i * 9, '#7d7793');
  // A ring of stones and two logs, for evenings with company.
  for (let a = 0; a < 8; a++) s.fill(16 + Math.round(Math.cos(a * .785) * 5), 17 + Math.round(Math.cos(a * .785) * 5), -4, -3, 90 + Math.round(Math.sin(a * .785) * 5), 91 + Math.round(Math.sin(a * .785) * 5), '#8d86a5');
  s.fill(14, 18, -4, -3, 90, 91, '#6d4738').fill(15, 16, -4, -2, 88, 93, '#5a3a2e').fill(0, 4, -4, -2, 84, 96, '#7a4a3a').fill(29, 33, -4, 0, 84, 96, '#7a4a3a');
  // Flower boxes along the open side of the floor.
  for (const [from, to] of [[4, 34], [80, 104]]) {
    s.fill(from, to, -4, -1, 67, 71, (x, y) => y === -1 ? CREAM : x % 4 === 0 ? '#b9a587' : CREAM).fill(from + 1, to - 1, -1, -1, 68, 70, '#4b3530');
    for (let x = from + 1; x < to; x++) for (let z = 68; z <= 70; z++) if (chance() > .25) { const tall = Math.floor(chance() * 3); s.fill(x, x, 0, tall, z, z, pick(LEAVES)); if (chance() > .5) s.set(x, tall + 1, z, pick(PETALS)); }
  }
  // A lamp for whoever comes up the path.
  s.fill(-17, -13, -4, -3, 62, 66, IRON).fill(-15, -15, -2, 30, 64, 64, IRON).fill(-16, -14, 8, 8, 63, 65, IRON).fill(-21, -9, 27, 27, 64, 64, IRON).set(-15, 31, 64, SILVER);
  for (const x of [-21, -9]) s.fill(x - 1, x + 1, 26, 26, 63, 65, IRON).fill(x - 1, x + 1, 22, 25, 63, 65, '#ffd98a', true).fill(x, x, 21, 21, 64, 64, IRON);
  // A folding sign: tonight's book.
  s.fill(44, 53, -4, 8, 76, 76, OAK).fill(45, 52, -2, 7, 76, 76, '#27303a').fill(44, 44, -4, 0, 73, 73, OAK).fill(53, 53, -4, 0, 73, 73, OAK);
  s.fill(46, 48, 2, 5, 77, 77, '#e9b44f').fill(49, 51, 2, 5, 77, 77, '#f1e8d8').fill(46, 51, -1, -1, 77, 77, '#8dc7b8').fill(46, 50, 0, 0, 77, 77, '#8dc7b8');
  // The signpost where the road begins.
  s.fill(78, 79, -4, 21, 90, 91, WOOD).fill(77, 80, -4, -3, 89, 92, '#8d86a5').fill(72, 86, 15, 18, 92, 92, OAK).fill(87, 87, 16, 17, 92, 92, OAK).fill(71, 85, 9, 12, 92, 92, '#dba768').fill(70, 70, 10, 11, 92, 92, '#dba768');
  for (const [x, y] of [[74, 16], [77, 17], [80, 16], [83, 17]]) s.fill(x, x + 1, y, y, 93, 93, '#f6ecd6'); for (const [x, y] of [[73, 10], [76, 11], [79, 10], [82, 11]]) s.fill(x, x + 1, y, y, 93, 93, '#7a4a3a');
  // A stall by the path, under a striped awning.
  s.fill(98, 112, -4, 3, 97, 101, (x, y) => y === 3 ? '#dba768' : x % 5 === 0 ? WOOD : OAK); for (const x of [98, 112]) for (const z of [94, 102]) s.fill(x, x, -4, 15, z, z, WOOD);
  for (let i = 0; i < 5; i++) s.fill(96, 114, 19 - i, 19 - i, 92 + i * 3, 94 + i * 3, x => Math.floor(x / 3) % 2 ? '#d9604f' : '#fff1dc');
  s.fill(100, 102, 4, 6, 98, 100, '#e9b44f').set(101, 7, 99, '#d9604f').fill(105, 106, 4, 7, 99, 100, '#5b86c4').fill(109, 111, 4, 5, 98, 100, '#7fae6a').fill(108, 108, 9, 11, 103, 103, '#ffd98a', true);
  library(s); group.add(s.build(true, AWAY, true)); return group;
}

export function createHouse(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), still = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)');
  const night = new THREE.Color('#8794f0'), warm = new THREE.Color('#ffd9b4');
  const hemi = new THREE.HemisphereLight('#8794f0', '#2a2746', .5);
  const moon = new THREE.DirectionalLight('#aab8ff', .8); moon.position.set(-40, 150, 150); moon.target.position.set(56, 0, 30); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.normalBias = .7;
  Object.assign(moon.shadow.camera, { left:-250, right:190, top:170, bottom:-150, near:10, far:560 });
  const guests = company(); let peopled = false;
  scene.add(hemi, moon, moon.target, hill(), guests);

  const right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
  const along = (base, u, v, back = 0) => [0, 1, 2].map(i => base[i] + right[i] * u + up[i] * v - dir[i] * back);
  // The text has the left of a wide page, so the house stands to the right; on a phone it stands under the text.
  const VIEWS = { room:{ wide:296, narrow:176, at:[56, 18, 30], rise:.5 }, far:{ wide:470, narrow:250, at:[56, 30, 30], rise:.56 } };

  // Where the camera can go. `size` is how much of the world must fit, across and down.
  const SPOTS = {
    home:{ at:[8, 26, 6], size:[330, 205], tall:182, near:[30, 24, 30] }, map:{ at:[8, 10, 6], size:[850, 500], tall:830 }, road:{ at:[0, 10, 0], size:[300, 190], tall:210 },
    shelf:{ at:[6, 24, 18], size:[96, 60] }, notebook:{ at:[2, 26, 48], size:[80, 50] }, board:{ at:[126, 8, 78], size:[80, 50] }, room:{ at:[56, 22, 30], size:[150, 165], tall:170 }, cat:{ at:[29, -6, 42], size:[78, 48] }, me:{ at:[31, 7, 92], size:[74, 46], tall:62 },
  };
  for (const [name, { at:[x, z] }] of Object.entries(GROUNDS)) SPOTS[name] = { at:[x, 13, z + 3], size:[172, 114], tall:150 };
  let spot = 'home', aside = false;
  let viewGoal = VIEWS.room, view = null, size = [0, 0], lifted = 0, pose = null;
  // How near the reader has brought the view, and how far they have moved it across and up. A smaller scale is nearer.
  const eye = { scale:1, u:0, v:0 }, eyeGoal = { scale:1, u:0, v:0 };
  // There is more to see round the house than one window holds, and a little round every other place.
  const roam = () => aside ? [0, 0] : spot === 'home' ? [150, 80] : spot === 'map' ? [140, 50] : GROUNDS[spot] ? [60, 40] : [0, 0]; let glide = false;
  function look3(scale, u, v, slow = false) {
    const room = Math.max(0, 1 - scale) / 2, near = (view?.across || 0) * room, [across, up] = roam(), wide = near + across, high = near * size[1] / (size[0] || 1) + up; glide = slow;
    Object.assign(eyeGoal, { scale, u:Math.max(-wide, Math.min(wide, u)), v:Math.max(-high, Math.min(high, v)) });
    if (still?.matches) draw(0, true);
  }
  // What the camera should show: a part of the world, or the place read in beside or under a text.
  function goal(w, h) {
    const { at, size:[wide, high], tall, near:upright = at } = SPOTS[walking ? 'road' : spot], beside = w > 900;
    // While something is chosen at the foot of the window, the place moves up out of its way.
    if (!aside) return { across:w > h ? Math.max(wide, high * w / h) : tall || wide * .8, left:.5, rise:(w > h ? .5 : .42) - lifted, at:w > h ? at : upright };
    // Beside a text a place takes the room the house would.
    if (GROUNDS[spot]) return { across:beside ? 324 : 158, left:beside ? .775 : .5, rise:.5, at };
    return { across:beside ? viewGoal.wide : viewGoal.narrow, left:beside ? .73 : .5, rise:viewGoal.rise, at:viewGoal.at };
  }
  // Moves the camera part of the way there; k = 1 goes at once.
  function frame(k = 0, swift = k) {
    const { clientWidth:w, clientHeight:h } = canvas; if (!w || !h) return;
    if (size[0] !== w || size[1] !== h) { renderer.setPixelRatio(1); renderer.setSize(Math.round(w / 2), Math.round(h / 2), false); size = [w, h]; k = swift = 1; }
    const to = goal(w, h); view ||= { ...to, at:[...to.at] };
    for (const key of ['across', 'left', 'rise']) view[key] += (to[key] - view[key]) * k;
    view.at = view.at.map((value, i) => value + (to.at[i] - value) * k);
    for (const key of ['scale', 'u', 'v']) eye[key] += (eyeGoal[key] - eye[key]) * swift;
    const { left, rise } = view, across = view.across * eye.scale, high = across * h / w, at = along(view.at, eye.u, eye.v);
    camera.position.set(...at.map((value, i) => value + dir[i] * 620)); camera.lookAt(...at);
    Object.assign(camera, { left:-across * left, right:across * (1 - left), top:high * rise, bottom:-high * (1 - rise), near:1, far:1800 }); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  const things = {};
  const lamp = (color, x, y, z, power, reach) => { const light = new THREE.PointLight(color, 0, reach, 1.7); light.position.set(x, y, z); scene.add(light); return [light, power]; };
  const glowing = build => { const s = stack(); build(s); const group = s.build(false); scene.add(group); return group; };
  function thing(id, at, { glow, lights = [], dim = .18, seat, each }) { things[id] = { id, at, glow, lights, dim:dim ** 2.2, seat:seat || [at[0], 0, at[2] + 6], each, level:0, goal:0, met:false }; }

  thing('lantern', [64, 9, 56], { glow:glowing(s => s.fill(64, 64, 1, 4, 56, 56, '#ffd98a', true)), lights:[lamp('#ffb55e', 64, 7, 58, 340, 90)], dim:.4 });
  thing('traveller', [66, 27, 11], { lights:[lamp('#ffd9a8', 67, 27, 22, 150, 46)] });
  thing('eyes', [66, 20, 13], { glow:glowing(s => s.set(65, 19, 12, '#e6efff', true).set(67, 19, 12, '#e6efff', true)), lights:[lamp('#dfe9ff', 65, 19, 17, 26, 22)], dim:.22, seat:[70, 0, 20] });
  // The face is its own piece so it can colour. Its cubes are white; the material carries the skin.
  const face = stack().fill(64, 68, 17, 21, 12, 12, '#ffffff').set(65, 19, 12, null).set(67, 19, 12, null).set(66, 17, 12, '#b98478').build();
  face.children[0].material.color.set(SKIN); scene.add(face);
  const pale = new THREE.Color('#d9d0cf'), flushed = new THREE.Color('#f59a7e');
  thing('face', [62, 17, 13], { seat:[60, 0, 20], each:level => face.children[0].material.color.copy(pale).lerp(flushed, level) });
  const flames = Array.from({ length:14 }, (_, i) => { const mesh = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:i % 3 ? '#ff9a3c' : '#ffd66e', fog:false })); mesh.userData = { x:39 + (i * 5) % 11, z:1 + i % 2, beat:chance() * 9 }; scene.add(mesh); return mesh; });
  const embers = glowing(s => { for (const x of [40, 43, 46, 48]) s.set(x, 2, 2, '#ff5a2e', true); s.set(44, 3, 1, '#ff7a3a', true); });
  thing('fire', [44, 17, 6], { lights:[lamp('#ff9a4a', 44, 9, 13, 1700, 190), lamp('#ff8a3a', 44, 6, 4, 260, 30)], seat:[40, 0, 14], each:(level, time) => {
    embers.children[0].material.color.setScalar(.012 + level * .988);
    for (const flame of flames) { const { x, z, beat } = flame.userData, tall = level * (2 + 5.5 * Math.abs(Math.sin(Math.floor(time * 9 + beat * 7) * 1.7 + beat)) * (1 - Math.abs(x - 44) / 9)); flame.visible = tall > .6; flame.scale.set(1, tall, 1); flame.position.set(x + lean, 2.5 + tall / 2, z); }
  } });
  thing('lamps', [68, 34, 3], { glow:glowing(s => { for (const [x, y, z] of LILIES) lily(s, x, y, z, '#fff1c9', true); }), lights:[lamp('#ffe7b8', 16, 31, 10, 430, 96), lamp('#ffe7b8', 68, 31, 10, 430, 96), lamp('#ffe7b8', 100, 36, 26, 400, 96)], dim:.3, seat:[98, 0, 28] });
  const bubbles = Array.from({ length:9 }, (_, i) => { const mesh = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:'#eafcff', fog:false })); mesh.scale.setScalar(.7); mesh.userData = { x:[85.5, 94.5, 88.5][i % 3], z:[37.5, 42.5, 44.5][i % 3], beat:i * .37 }; scene.add(mesh); return mesh; });
  thing('bubbles', [90, 15, 40], { lights:[lamp('#cfefff', 90, 15, 41, 130, 34)], seat:[78, 0, 44], each:(level, time) => { for (const bubble of bubbles) { const { x, z, beat } = bubble.userData, rise = (time * .5 + beat) % 1; bubble.visible = level > .05; bubble.material.color.setScalar(.3 + level * .7 * (1 - rise)); bubble.position.set(x + (beat * 7 % 1 - .5), 12 + rise * 7 * (.4 + level * .6), z); } } });
  thing('chairs', [15, 19, 30], { glow:glowing(s => { for (const z of [14, 35]) s.fill(9, 11, 17, 17, z, z + 11, '#ffd27a', true).fill(12, 19, 10, 10, z, z + 1, '#ffd27a', true).fill(12, 19, 10, 10, z + 10, z + 11, '#ffd27a', true); s.fill(46, 58, 14, 14, 58, 60, '#ffd27a', true).fill(46, 47, 10, 10, 49, 57, '#ffd27a', true).fill(57, 58, 10, 10, 49, 57, '#ffd27a', true); }), lights:[lamp('#ffc98a', 24, 15, 31, 300, 60), lamp('#ffc98a', 52, 16, 46, 180, 50)], dim:.3, seat:[26, 0, 30] });
  const armDown = stack().fill(70, 70, 9, 16, 10, 11, '#34506a').fill(70, 70, 8, 8, 10, 11, SKIN).build(), armUp = stack().fill(70, 71, 15, 16, 10, 11, '#34506a').fill(72, 72, 15, 21, 10, 11, '#34506a').fill(72, 72, 22, 22, 10, 11, SKIN).build();
  scene.add(armDown, armUp);
  thing('finger', [72, 25, 11], { glow:glowing(s => s.fill(72, 72, 23, 24, 11, 11, '#fff1c9', true)), lights:[lamp('#fff1c9', 74, 25, 15, 60, 26)], dim:0, seat:[76, 0, 18], each:level => { armUp.visible = things.finger.glow.visible = peopled && level > .3; armDown.visible = peopled && !armUp.visible; } });
  thing('slate', [1, 31, 48], { glow:glowing(s => { s.fill(1, 1, 17, 17, 41, 55, '#eef4ff', true); for (let i = 0; i <= 13; i++) s.set(1, 17 + i, 41 + Math.round(i * 7 / 13), '#eef4ff', true).set(1, 17 + i, 55 - Math.round(i * 7 / 13), '#eef4ff', true); }), lights:[lamp('#dfe9ff', 9, 25, 48, 170, 40)], dim:.2, seat:[8, 0, 54] });
  thing('filby', [15, 23, 19], { glow:glowing(s => hairOf(s, 9, 14, '#ff6f3c', true)), lights:[lamp('#ff8a5a', 22, 24, 20, 120, 32)], dim:.36, seat:[24, 0, 22] });
  const prism = new THREE.Mesh(cube, new THREE.MeshLambertMaterial({ color:'#8fdcf2', emissive:'#59c7e8' })); prism.position.set(97, 23, 37); scene.add(prism);
  thing('cube', [97, 27, 37], { lights:[lamp('#9fe8ff', 97, 23, 37, 420, 64)], seat:[80, 0, 36], each:(level, time) => { prism.visible = things.cube.met; prism.scale.setScalar(5); prism.material.emissiveIntensity = .03 + level * .5; prism.position.y = 23 + Math.round(Math.sin(time * 1.3) * 2) * .5; prism.rotation.y = Math.floor(time * 3) * .2 * level; } });
  for (const [id, x] of [['candleA', 30], ['candleB', 58]]) thing(id, [x, 31, 3], { glow:glowing(s => s.fill(x, x, 29, 30, 3, 3, '#ffd98a', true)), lights:[lamp('#ffd08a', x, 30, 7, 90, 34)], dim:.2, seat:[x < 44 ? 30 : 58, 0, 12] });

  // A word that names nothing in the house is a book on the shelf, which glows as far as it is remembered.
  const spines = Array.from({ length:SHELF }, (_, i) => {
    const mesh = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:'#000000', fog:false })), y = [34.5, 24.5, 14.5, 4.5][i % 4], z = 5.500 + Math.floor(i / 4) * 3.7;
    mesh.scale.set(1.4, 7, 2); mesh.position.set(4, y, z); mesh.visible = false; scene.add(mesh);
    const id = `book${i}`; thing(id, [5, y + 3, z], { seat:[12, 0, 34], each:level => { mesh.visible = things[id].met; mesh.material.color.set(BOOKS[i % BOOKS.length]).multiplyScalar(.12 + level * 1.15); } });
    return mesh;
  });
  const shelfLight = lamp('#ffcf8a', 16, 24, 18, 260, 60)[0];

  // Small far stars for the night, and one bright star for every word the reader owns.
  const sky = [0, 1].map(() => new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ fog:false }), 260));
  { const matrix = new THREE.Matrix4(), color = new THREE.Color(); for (const mesh of sky) { for (let i = 0; i < 260; i++) { const size = chance() > .88 ? 1.5 : chance() > .5 ? 1 : .7; matrix.makeScale(size, size, size).setPosition(...along([56, 16, 30], (chance() - .5) * 900, -300 + chance() * 620, 460)); mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color.set(pick(['#c9d4ff', '#ffffff', '#ffe9c9', '#9fb0ff'])).multiplyScalar(.35 + chance() * .65)); } scene.add(mesh); } }
  const stars = [];

  // The cat keeps near whatever light is weakest, and goes where its reader goes.
  const REST = [29, 0, 42], momo = createCat(AWAY), cat = momo.group; scene.add(cat);
  const friend = createCat(AWAY); friend.group.position.set(GROUNDS.parlour.at[0] + 14, 0, GROUNDS.parlour.at[1] - 12); friend.group.visible = false; scene.add(friend.group);
  const catState = { from:REST, to:REST, t:1 }; cat.position.set(...REST);
  function send(to, at = [cat.position.x, 0, cat.position.z]) { catState.from = at; catState.to = to; catState.t = 0; }

  // The other islands are built when the reader first goes out.
  let hosting = roomOf(null);
  const built = new Map(), figures = new Map(), placeLamps = [0, 1].map(() => lamp('#ffd9a0', 0, 0, 0, 900, 150)[0]);
  // Beside a text only the place read in is drawn, so nothing stands behind the words.
  const layerOf = name => 2 + Object.keys(GROUNDS).indexOf(name), onLayer = (object, layer) => object.traverse(one => { if (one.isMesh) one.layers.set(layer); });
  function looking() {
    camera.layers.enableAll(); if (aside) camera.layers.disable(TOWN); if (!aside || !GROUNDS[spot]) return;
    camera.layers.set(0); camera.layers.enable(layerOf(spot)); if (spot === 'library') camera.layers.enable(1);
  }
  function open(name) {
    for (const ground of name === 'map' ? Object.keys(GROUNDS) : GROUNDS[name] ? [name] : []) if (!built.has(ground)) { const group = buildGround(ground, AWAY, hosting); built.set(ground, group); scene.add(group); onLayer(group, layerOf(ground)); }
    if (!GROUNDS[name]) return;
    const { at:[x, z], lamps } = GROUNDS[name];
    placeLamps.forEach((light, i) => { const one = lamps[i]; light.intensity = one ? one[4] : 0; if (one) { light.position.set(x + one[0], one[1], z + one[2]); light.color.set(one[3]); } });
    moon.position.set(x - 96, 160, z + 120); moon.target.position.set(x, 0, z);
  }
  function settle() {
    looking();
    if (!GROUNDS[spot]) { placeLamps.forEach(light => { light.intensity = 0; }); moon.position.set(-40, 150, 150); moon.target.position.set(56, 0, 30); }
    if (still?.matches) draw(0, true);
  }

  const travel = balloon(); travel.position.set(120, 12, -75); scene.add(travel);
  let figure = null, dressed = '', here = 'home', walking = null, seated = false;
  const town = buildTown(AWAY, shore), TOWN = 2 + Object.keys(GROUNDS).length, clouds = buildClouds(); scene.add(town, clouds);
  town.homes.forEach(({ box:[x0, x1, z0, z1], high }, i) => { WAYS[`cottage:${i}`] = [[x0, -4, z0], [x1, high + 12, z1]]; });
  const weather = createWeather(right, up, dir); let sky3 = 'clear'; climate.dry(Object.values(GROUNDS).filter(one => one.dry).map(({ at:[x, z] }) => [x + ROOM[0], x + ROOM[1], z + ROOM[2], z + ROOM[3]]));
  function cloud() {
    const ground = GROUNDS[spot], [x, z] = ground?.at || [30, 20], [x0, x1, z0, z1] = ROOM;
    // From far off only the ground tells what the weather is.
    if (spot === 'map') return weather.set(sky3, null);
    weather.set(sky3, ground ? { x, z, wide:aside ? 82 : 190, deep:aside ? 66 : 130, inside:ground.dry ? [x + x0, x + x1, z + z0, z + z1, 60] : spot === 'library' ? [-142, -86, -48, -8, 40] : null } : { x:aside ? 56 : x, z:z + 14, wide:aside ? 90 : 230, deep:aside ? 70 : 150, inside:[-3, 113, -3, 67, 62] });
  }
  // The reader's figure: on the log by the house, on the road, or just inside a place until it sits down.
  // At home it sits on the log, and goes in to the armchair when a book is opened.
  const own = () => aside ? [52, 6, 55, Math.PI] : spot === 'room' ? [74, 0, 48, .3] : [31, 1, 90, 0];
  function stand3() {
    if (!figure) return; figure.visible = !(seated && here === spot) || Boolean(walking); if (walking) return;
    if (here === 'home') { if (!figure.placed || still?.matches) { const [x, y, z, turn] = own(); figure.position.set(x, y, z); figure.rotation.y = turn; } figure.placed = true; figure.doing = pose || (spot === 'room' && !aside ? 'stand' : 'book'); } else { figure.placed = false; const [x, z] = arrival(here); figure.position.set(x, -3.5, z); figure.rotation.y = 0; figure.doing = 'stand'; }
  }

  // Things that can be gone up to have a small gem over them; the one pointed at is framed and lit.
  const gems = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color:'#ffe08a', fog:false }), 32), frames = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color:'#fff1c0', fog:false, depthTest:false, transparent:true }), 24);
  gems.count = 0; gems.frustumCulled = frames.frustumCulled = frames.visible = false; scene.add(gems, frames);
  const near = lamp('#ffe2b0', 0, 0, 0, 0, 80)[0], ray = new THREE.Ray(), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(.785, .785, 0)), spare = new THREE.Matrix4(), size3 = new THREE.Vector3(), at3 = new THREE.Vector3();
  let marked = [], pointed = null;
  const boxOf = id => id === 'cat' || id === 'friend' ? (({ x, y, z }) => [[x - 4, y, z - 3], [x + 5, y + 13, z + 5]])((id === 'cat' ? cat : friend.group).position) : WAYS[id] || WAYS.chair;
  function signs() {
    const unit = Math.max(1.6, view.across / 150) * Math.min(1, eye.scale * 1.4); gems.count = 0;
    marked.forEach((id, i) => {
      if (id === pointed || i >= 32 || id.startsWith('cottage')) return;
      const [a, b] = boxOf(id); at3.set((a[0] + b[0]) / 2, b[1] + unit * 2.2 + Math.round(Math.sin(time * 2.4 + i) * 2) * unit * .3, (a[2] + b[2]) / 2);
      gems.setMatrixAt(gems.count++, spare.compose(at3, turn, size3.setScalar(unit)));
    });
    gems.instanceMatrix.needsUpdate = true; frames.visible = Boolean(pointed);
    if (!pointed) return;
    const [a, b] = boxOf(pointed), thick = Math.max(.7, view.across / 330), long = b.map((value, i) => Math.min((value - a[i]) * .28, thick * 9)); let n = 0;
    for (const sx of [0, 1]) for (const sy of [0, 1]) for (const sz of [0, 1]) for (const axis of [0, 1, 2]) {
      const corner = [sx, sy, sz].map((side, i) => side ? b[i] + 1 : a[i] - 1), scale = [thick, thick, thick]; scale[axis] = long[axis]; corner[axis] += ([sx, sy, sz][axis] ? -1 : 1) * long[axis] / 2;
      frames.setMatrixAt(n++, spare.makeScale(...scale).setPosition(...corner));
    }
    frames.instanceMatrix.needsUpdate = true;
  }

  let time = 0, last = 0, raf = 0, shown = false, wind = 0, lean = 0;
  function draw(dt, instant) {
    time += dt; wind = Math.max(0, wind - dt); lean = wind > 0 ? Math.round(Math.sin(wind * 9) * 2 + 2) : 0;
    const ease = instant ? 1 : Math.min(1, dt * 2.6);
    let sum = 0;
    for (const one of Object.values(things)) {
      one.level += (one.goal - one.level) * ease; if (Math.abs(one.goal - one.level) < .004) one.level = one.goal;
      const flicker = one.id === 'fire' || one.id === 'lantern' || one.id.startsWith('candle') ? .9 + .1 * Math.sin(Math.floor(time * 11) * 2.3 + one.at[0]) - (wind > 0 ? .35 : 0) : one.id === 'eyes' ? .55 + .45 * Math.abs(Math.sin(Math.floor(time * 6) * 1.9)) : 1;
      for (const [light, power] of one.lights) light.intensity = power * one.level * Math.max(.2, flicker);
      if (one.glow) one.glow.children.forEach(mesh => { if (!mesh.material.isMeshLambertMaterial) mesh.material.color.setScalar(one.dim + (1 - one.dim) * one.level * (one.id === 'eyes' ? flicker : 1)); });
      one.each?.(one.level, time);
      if (one.id !== 'lantern' && !one.id.startsWith('book')) sum += one.level * (one.id === 'fire' ? 4 : 1);
    }
    shelfLight.intensity = 340 * Math.min(1, spines.reduce((total, _, i) => total + things[`book${i}`].level, 0) / 6);
    const glow = Math.min(1, sum / 11);
    hemi.intensity = .34 + glow * .6; hemi.color.copy(night).lerp(warm, glow * .75);
    sky.forEach((mesh, i) => mesh.material.color.setScalar(.7 + .3 * Math.sin(Math.floor(time * 2 + i * 1.5) * 1.3)));
    for (const star of stars) { star.t = instant ? 1 : Math.min(1, star.t + dt / 3.2); const k = star.t * star.t * (3 - 2 * star.t); star.mesh.position.set(...star.from.map((value, i) => value + (star.to[i] - value) * k)); star.mesh.scale.setScalar(1.5 + k * 2 + (star.t === 1 ? Math.round(Math.sin(time * 2 + star.to[0])) * .5 : 0)); }
    catState.t = instant ? 1 : Math.min(1, catState.t + dt * 1.6);
    cat.position.set(...catState.from.map((value, i) => value + (catState.to[i] - value) * catState.t)); cat.position.y += Math.round(Math.sin(catState.t * Math.PI) * 6); momo.animate(time);
    for (const [name, group] of built) if (spot === 'map' || spot === name || walking) group.animate(time);
    for (const one of figures.values()) live(one, dt, instant);
    if (figure?.visible) { if (walking) stride(dt); if (figure) settleIn(dt); }
    const { wet, snow } = weather.animate(time, dt, instant || still?.matches, still?.matches);
    hemi.intensity *= 1 - wet * .16 + snow * .16; moon.intensity = .8 * (1 - wet * .3 + snow * .25);
    if (friend.group.visible) friend.animate(time); if (!aside) clouds.animate(time);
    if (!aside && ['home', 'map', 'road', 'board'].includes(spot) || walking) town.animate(time);
    travel.position.y = 4 + Math.round(Math.sin(time * .9) * 3) * .5;
    frame(instant ? 1 : Math.min(1, dt * 2.6), instant ? 1 : Math.min(1, dt * (glide ? 4 : 14))); if (view) signs(); renderer.render(scene, camera);
  }
  // Someone in a place: on the way to the seat, or in it and turned to whoever they are with.
  const kept = new Map(), lookOf = reader => `${reader.look}${reader.title}${reader.color || ''}`; let settled = null;
  const turnTo = (group, angle, k) => { let off = angle - group.rotation.y; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2; group.rotation.y += off * k; };
  function live(one, dt, instant) {
    const [x, y, z] = seatAt(one.place, one.seat), { position } = one.group, dx = x - position.x, dz = z - position.z, far = Math.hypot(dx, dz);
    if (far > .5 && !still?.matches) { const go = Math.min(far, dt * Math.max(62, far * 1.6)); position.set(position.x + dx / far * go, one.place === 'beach' || one.place === 'camp' || one.place === 'stars' || one.place === 'library' ? -3.5 : 0, position.z + dz / far * go); turnTo(one.group, Math.atan2(dx, dz), Math.min(1, dt * 12)); one.group.animate('walk', time); return; }
    position.set(x, y, z);
    // The one spoken to turns as well, so a greeting meets a face.
    const other = figures.get(one.to) || [...figures.values()].find(next => next !== one && figures.get(next.to) === one && next.status !== 'book'), own = seatTurn(one.place, one.seat);
    let aim = own; if (other) { aim = Math.atan2(other.group.position.x - x, other.group.position.z - z); let off = aim - own; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2; aim = own + Math.max(-1.15, Math.min(1.15, off)); }
    turnTo(one.group, aim, instant ? 1 : Math.min(1, dt * 5)); one.group.animate(one.status, time, instant && !time);
  }
  function settleIn(dt) {
    if (walking || here !== 'home') return figure.animate(walking ? 'walk' : figure.doing, time);
    const [x, y, z, turn] = own(), dx = x - figure.position.x, dz = z - figure.position.z, far = Math.hypot(dx, dz);
    if (far < .5) { figure.position.set(x, y, z); turnTo(figure, turn, Math.min(1, dt * 6)); return figure.animate(figure.doing, time); }
    const go = Math.min(far, dt * 46); figure.position.set(figure.position.x + dx / far * go, figure.position.z > 68 ? -3.5 : 0, figure.position.z + dz / far * go); turnTo(figure, Math.atan2(dx, dz), Math.min(1, dt * 12)); figure.animate('walk', time);
  }
  function stride(dt) {
    const w = walking; w.done = Math.min(w.long, w.done + dt * w.pace); let left = w.done, i = 0;
    while (i < w.legs.length - 1 && left > w.legs[i].long) left -= w.legs[i++].long;
    const { a, b, long } = w.legs[i], k = long ? left / long : 1, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k, face = Math.atan2(b[0] - a[0], b[1] - a[1]);
    let off = face - figure.rotation.y; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2;
    figure.position.set(x, -3.5, z); figure.rotation.y += off * Math.min(1, dt * 12); SPOTS.road.at = [x, 12, z];
    // The cat trots a little behind.
    catState.from = catState.to = [x - Math.sin(figure.rotation.y) * 15, -4, z - Math.cos(figure.rotation.y) * 15]; catState.t = 1; momo.face(figure.rotation.y);
    if (w.done >= w.long) { walking = null; if (here !== 'home') figure.placed = false; w.arrived(); }
  }
  function step(now) { raf = requestAnimationFrame(step); if (now - last < 31) return; draw(Math.min(.1, (now - last) / 1000)); last = now; }
  function run() { cancelAnimationFrame(raf); if (!shown || document.hidden) return; last = performance.now(); draw(0, true); if (!still?.matches) raf = requestAnimationFrame(step); }
  addEventListener('resize', run); document.addEventListener('visibilitychange', run); still?.addEventListener?.('change', run);
  function people(on) {
    peopled = on;
    for (const mesh of [guests, face, things.eyes.glow, things.filby.glow]) mesh.visible = on;
  }
  people(false);
  scene.add(weather.mesh);
  for (const child of scene.children) if (![...sky, gems, frames, cat, weather.mesh].includes(child)) onLayer(child, child === town || child === clouds ? TOWN : 1);

  let inside = null, done = '';
  function clean(group) { scene.remove(group); group.traverse(one => { if (one.isMesh) { one.dispose?.(); one.material.dispose(); } }); }
  function furnish(value) {
    const style = roomOf(value), key = Object.values(style).join(); if (key === done) return; done = key;
    if (inside) clean(inside);
    inside = room(style); onLayer(inside, 1); scene.add(inside); if (still?.matches && view) draw(0, true);
  }
  furnish(null);

  return {
    furnish,
    // The living room as its owner has done it up, and the pet that lives there if it is a friend's.
    host(value, pet) {
      const style = roomOf(value), old = built.get('parlour');
      if (Object.values(style).join() !== Object.values(hosting).join()) { hosting = style; if (old) { clean(old); built.delete('parlour'); } }
      friend.group.visible = Boolean(pet); if (pet) { friend.become(pet); onLayer(friend.group, layerOf('parlour')); }
    },
    show(value) { if (shown === value) return; shown = value; run(); },
    // Goes to a part of the world; aside leaves room for a text.
    go(name) {
      if (!SPOTS[name]) return; open(name); const was = spot; spot = name; if (was !== name) look3(1, 0, 0);
      const place = GROUNDS[name] ? name : name === 'map' ? here : 'home';
      if (!walking && (here !== place || was === 'map')) { here = place; seated = false; if (name !== 'map') { catState.from = catState.to = this.beside(null); catState.t = 1; momo.face(0); } }
      stand3(); cloud(); settle();
    },
    // Along the road to another place; the promise is kept on arrival. A second call hurries.
    walk(name) {
      if (walking) { walking.pace *= 6; return walking.promise; }
      look3(1, 0, 0); open('map'); open(name); const points = route(here, name), legs = points.slice(1).map((b, i) => ({ a:points[i], b, long:Math.hypot(b[0] - points[i][0], b[1] - points[i][1]) })), long = legs.reduce((sum, leg) => sum + leg.long, 0);
      if (!figure || still?.matches || !shown) { here = name; return Promise.resolve(); }
      const w = walking = { legs, long, done:0, pace:Math.max(90, long / 5.5) }; figure.visible = true; seated = false; w.promise = new Promise(done => { w.arrived = () => { here = name; done(); }; }); return w.promise;
    },
    walking:() => Boolean(walking),
    // Where the cat sits when the reader has this seat, or has none.
    beside(seat) { if (here === 'home') return REST; if (seat === null || !SEATS[here]?.[seat]) { const [x, z] = arrival(here); return [x + 13, -4, z]; } const [x, y, z] = seatAt(here, seat); return [x + 11, y < 2 ? -4 : 0, z + 5]; },
    weather(name) { if (name === sky3) return; sky3 = name; cloud(); if (still?.matches) draw(0, true); },
    momo:{ dress:momo.dress, become(name) { momo.become(name); onLayer(cat, 0); if (still?.matches) draw(0, true); }, feel:momo.feel, show(value) { cat.visible = value; } },
    stand(value) { if (aside === value) return; aside = value; look3(1, 0, 0); stand3(); cloud(); settle(); },
    // The readers in a place, each in their seat with the book they brought.
    seat(name, readers) {
      const mine = readers.find(reader => reader.mine), first = settled !== name; settled = name;
      for (const [id, one] of figures) { const reader = readers.find(reader => reader.id === id); if (one.place !== name || !reader || one.look !== lookOf(reader)) { scene.remove(one.group); figures.delete(id); if (reader && one.place === name) one.again = true; kept.set(id, one); } }
      for (const reader of readers) {
        if (!figures.has(reader.id)) {
          const old = kept.get(reader.id), group = buildReader(reader.look, reader.color || bookColor(reader.title), AWAY, { floor:onFloor(name) }), [x, z] = arrival(name);
          // Whoever was already here is found sitting; whoever comes in walks to the seat.
          if (old?.again) { group.position.copy(old.group.position); group.rotation.y = old.group.rotation.y; } else if (first && !reader.mine) { group.position.set(...seatAt(name, reader.seat)); group.rotation.y = seatTurn(name, reader.seat); } else group.position.set(x, 0, z);
          onLayer(group, layerOf(name)); scene.add(group); figures.set(reader.id, { group, place:name, look:lookOf(reader) });
        }
        Object.assign(figures.get(reader.id), { seat:reader.seat, status:reader.status || 'book', to:reader.to });
      }
      kept.clear();
      const sat = Boolean(mine); if (sat !== Boolean(seated) || sat && mine.seat !== seated.seat) { seated = sat && { seat:mine.seat }; if (here === name) send(this.beside(mine ? mine.seat : null)); }
      stand3(); if (still?.matches) draw(0, true);
    },
    away:() => Boolean(GROUNDS[spot]), cottages:town.homes.map((_, i) => `cottage:${i}`),
    // The reader's own figure, on the log by the house.
    me(look, title) { const key = `${look}${title}`; if (key === dressed) return; const old = figure; if (old) scene.remove(old); dressed = key; figure = buildReader(look, bookColor(title) || '#d9604f', AWAY); if (old) { figure.position.copy(old.position); figure.rotation.y = old.rotation.y; figure.placed = old.placed; } onLayer(figure, 1); scene.add(figure); stand3(); if (still?.matches) draw(0, true); },
    mark(ids) { marked = ids; if (!ids.includes(pointed)) this.hover(null); },
    hover(id) {
      if ((id || null) === pointed) return; pointed = id || null;
      if (pointed) { const [, b] = boxOf(pointed); near.position.set(b[0] + 8, b[1] * .7 + 6, b[2] + 12); } near.intensity = pointed ? 500 : 0;
      if (still?.matches) draw(0, true);
    },
    // What is under the pointer: the first box a line from it into the world meets.
    pick(x, y) {
      const area = canvas.getBoundingClientRect(), box = new THREE.Box3(), hit = new THREE.Vector3(); let best = Infinity, found = null;
      ray.origin.set((x - area.left) / area.width * 2 - 1, 1 - (y - area.top) / area.height * 2, -1).unproject(camera); ray.direction.set(...dir).negate();
      for (const id of marked) { const [a, b] = boxOf(id); box.min.set(...a).addScalar(-1.5); box.max.set(...b).addScalar(1.5); if (!ray.intersectBox(box, hit)) continue; const far = hit.distanceTo(ray.origin); if (far < best) { best = far; found = id; } }
      // Any stone of the road will do for the signpost.
      if (!found && marked.includes('road')) { const k = (-4 - ray.origin.y) / ray.direction.y; if (onRoad(ray.origin.x + ray.direction.x * k, ray.origin.z + ray.direction.z * k)) return 'road'; }
      return found;
    },
    // Someone trying clothes on puts the book down and stands in some light.
    pose(name) { if (pose === name) return; pose = name; stand3(); near.position.set(40, 22, 112); near.intensity = pose ? 900 : 0; if (still?.matches) draw(0, true); },
    lift(value) { if (lifted === value) return; lifted = value; if (still?.matches) draw(0, true); },
    // Nearer or further by a factor, while what is at this point of the window stays there.
    zoom(factor, x, y) {
      const area = canvas.getBoundingClientRect(); if (!view || !area.width) return;
      const { scale, u, v } = eyeGoal, next = Math.max(.25, Math.min(1.3, scale * factor)), moved = scale - next, home = next > scale && next >= 1 ? .5 : 1; // all the way out, the view comes back to the middle
      look3(next, (u + ((x - area.left) / area.width - view.left) * view.across * moved) * home, (v + (view.rise - (y - area.top) / area.height) * view.across * area.height / area.width * moved) * home);
    },
    // The view goes to what is at this point of the window.
    look(x, y) {
      const area = canvas.getBoundingClientRect(); if (!view || !area.width) return;
      const { scale } = eyeGoal, across = view.across * eye.scale;
      look3(scale, eye.u + ((x - area.left) / area.width - .5) * across, eye.v + (.5 - (y - area.top) / area.height) * across * area.height / area.width, true);
    },
    pan(dx, dy) { if (!view || !size[0]) return; const unit = view.across * eyeGoal.scale / size[0]; look3(eyeGoal.scale, eyeGoal.u - dx * unit, eyeGoal.v + dy * unit); },
    top(id) { const [a, b] = boxOf(id); return this.where([(a[0] + b[0]) / 2, b[1] + 1, (a[2] + b[2]) / 2]); },
    // Without motion nothing eases, so every change is drawn at once.
    light(id, goal) { const one = things[id]; if (!one) return; one.goal = goal; if (goal > 0) one.met = true; if (still?.matches) draw(0, true); },
    people,
    clear() { for (const one of Object.values(things)) { one.goal = one.level = 0; one.met = false; } for (const star of stars) scene.remove(star.mesh); stars.length = 0; viewGoal = VIEWS.room; this.light('lantern', 1); if (here === 'home') this.cat(); },
    view(name) { viewGoal = VIEWS[name]; if (still?.matches) draw(0, true); },
    gust() { wind = 1.5; },
    cat(id) { if (here === 'home') send(things[id]?.seat || REST); },
    // A word recalled without help leaves its thing and takes a place in the sky.
    star(id, index) {
      const to = along(VIEWS.far.at, ((index * 7) % 12 - 5.5) * 15 + 18, 74 + (index % 3) * 13 + Math.sin(index * 1.7) * 4, 120);
      const mesh = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:'#fff3c9', fog:false })); scene.add(mesh);
      stars.push({ mesh, from:things[id]?.at || [56, 30, 30], to, t:0 });
    },
    // Where a thing is on the page, for its name.
    where(place) { frame(); const p = new THREE.Vector3(...(Array.isArray(place) ? place : things[place]?.at || [0, 0, 0])).project(camera), box = canvas.getBoundingClientRect(); return [box.left + (p.x + 1) / 2 * box.width, box.top + (1 - p.y) / 2 * box.height]; },
  };
}
