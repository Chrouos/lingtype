// The house where a book is read at night: cubes under real light, shown in coarse pixels.
// Every thing has a level from 0 (dark) to 1 (lit). The night sets goals; the room eases to them.
import * as THREE from './vendor/three/three.mjs';
import { climate, cube, scatter, stack as blocks, weathered } from './cubes.mjs';
import { buildClouds, buildMist, buildTown } from './town.mjs';
import { GROUNDS, SEATS, arrival, buildDoor, buildGround, onFloor, route, seatAt, seatTurn, shelterOf } from './grounds.mjs';
import { STANDS } from './lands.mjs';
import { EDGE, HOME, clearOf, createFooting, front, heightAt, placeAt, roomFor } from './footing.mjs';
import { FIGURE, bookColor, buildReader } from './people.mjs';
import { createCat } from './cat.mjs';
import { createWeather } from './weather.mjs';
import { BERTH, GARDEN, HOUSE, HOUSE_SPOTS, LARGE_SPOTS, colours, extra, fixed, forGuests, furniture, largeThings, putExtra, restOf, roomOf } from './decor.mjs';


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
const LILIES = [[16, 29, 3], [68, 29, 3], [106, 29, 3], [97, 33, 20], [100, 37, 20], [103, 33, 20]];


const CHAIRS_AT = [[9, 14], [9, 35], [40, 46]];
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
  const s = stack(), { seats, table:[top, leg], lamp:metal, curtain, rug:[edge, line, dots, woven], wall:[spots, paper], trim:[board, gap, ledge], floor:planks, picture } = colours(style), has = part => fixed(style.set, part) > 0, laid = has('rug');
  s.fill(0, 159, -2, -1, 0, 63, (x, y, z) => {
    if (laid && y === -1 && x >= 28 && x <= 86 && z >= 24 && z <= 61) return x < 30 || x > 84 || z < 26 || z > 59 ? edge : x === 33 || x === 81 || z === 29 || z === 56 ? line : (style.rug === 'rug-stars' && fixed(style.set, 'rug') === 1 ? (x * 7 + z * 11) % 53 === 0 : (x + z) % 14 === 0) ? dots : woven;
    return planks[(Math.floor(z / 4) + (x % 29 === 0 ? 1 : 0)) % 4];
  });
  s.fill(-3, 161, -6, -3, -3, 65, (x, y, z) => (x * 7 + y * 3 + z * 5) % 11 < 2 ? '#7d7793' : '#6d6785');
  const wall = (a, y) => y >= 46 ? CREAM : y === 12 ? ledge : y < 12 ? (a % 10 === 0 ? gap : board) : a % 8 === 4 && y % 8 === 4 ? spots : paper;
  s.fill(-2, 159, 0, 47, -2, -1, (x, y) => wall(x + 2, y)).fill(-2, -1, 0, 47, 0, 63, (x, y, z) => wall(z + 3, y));
  // The windows, and the night behind them: a large one by the fire, and a smaller one where one sleeps.
  for (const [x0, x1, low, hem] of [[77, 99, 15, 10], [123, 143, 19, 16]]) {
    const mid = (x0 + x1) / 2; s.fill(x0, x1, low, 37, -2, -1, CREAM).fill(x0 + 1, x1 - 1, low + 1, 36, -2, -1, null).fill(mid, mid, low + 1, 36, -1, -1, CREAM).fill(x0 + 1, x1 - 1, Math.round(low / 2 + 18.5), Math.round(low / 2 + 18.5), -1, -1, CREAM);
    if (has('curtain')) s.fill(x0 - 3, x0 - 1, hem, 40, 0, 1, curtain).fill(x1 + 1, x1 + 3, hem, 40, 0, 1, curtain).fill(x0 - 4, x1 + 4, 40, 41, 0, 2, COPPER);
  }
  // The chimney breast and the hearth.
  s.fill(28, 60, 0, 47, 0, 3, (x, y) => y >= 46 ? CREAM : y < 22 ? ((x * 5 + y * 3) % 7 === 0 ? '#7d7793' : STONE) : (x + y) % 9 === 0 ? '#63607f' : SLATE);
  s.fill(36, 52, 0, 13, 0, 3, null).fill(36, 52, 0, 13, -1, -1, '#241f2c').fill(35, 53, 14, 14, 0, 4, '#a59bb5');
  s.fill(26, 62, 22, 23, 0, 6, CREAM).fill(32, 56, 0, 0, 4, 9, SLATE).fill(39, 49, 0, 1, 1, 2, '#5a3a2e').fill(41, 47, 2, 2, 0, 1, '#6d4738');
  s.fill(42, 46, 24, 30, 2, 4, WOOD).fill(43, 45, 26, 28, 4, 4, '#f1dfb8').set(44, 27, 4, DARK).fill(43, 45, 31, 31, 2, 4, COPPER);
  s.fill(35, 53, 33, 44, 4, 4, COPPER).fill(36, 52, 34, 43, 4, 4, (x, y) => picture((x - 35.5) / 17, (y - 33.5) / 10));
  for (const x of [30, 58]) s.fill(x - 1, x + 1, 24, 24, 2, 4, SILVER).fill(x, x, 25, 25, 3, 3, SILVER).fill(x, x, 26, 28, 3, 3, '#efe6d0');
  // Lilies of silver: three on the wall, three on a standing lamp.
  for (const x of [16, 68, 106]) s.fill(x, x, 25, 26, 0, 3, SILVER).fill(x, x, 27, 28, 3, 3, SILVER).fill(x - 1, x + 1, 24, 24, 0, 0, SILVER);
  if (has('lamp')) s.fill(98, 102, 0, 0, 18, 22, metal).fill(100, 100, 1, 36, 20, 20, metal).fill(97, 103, 30, 30, 20, 20, metal).fill(97, 97, 31, 32, 20, 20, metal).fill(103, 103, 31, 32, 20, 20, metal);
  // Books along the left wall.
  s.fill(0, 4, 0, 41, 3, 33, WOOD).fill(1, 4, 1, 40, 4, 32, null);
  for (const y of [0, 10, 20, 30]) { s.fill(0, 4, y, y, 4, 32, WOOD); for (let z = 4; z <= 32; z++) if (chance() > .1) s.fill(1, 3, y + 1, y + 5 + Math.floor(chance() * 4), z, z, pick(BOOKS)); }
  // A slate from a schoolroom.
  s.fill(0, 0, 13, 35, 37, 59, WOOD).fill(0, 0, 14, 34, 38, 58, '#27303a').fill(0, 1, 12, 12, 38, 58, WOOD);
  // The table with our glasses.
  if (has('table')) {
    s.fill(82, 98, 9, 9, 32, 46, (x, y, z) => (x < 84 || x > 96) && (z < 34 || z > 44) ? null : top).fill(89, 91, 1, 8, 38, 40, leg).fill(86, 94, 0, 0, 35, 43, leg);
    for (const [x, z] of [[85, 37], [94, 42], [88, 44]]) s.fill(x, x + 1, 10, 12, z, z + 1, '#bfe3e6').fill(x, x + 1, 10, 10, z, z + 1, '#e6c36a');
    s.fill(92, 94, 10, 14, 34, 36, '#9c4a52').fill(93, 93, 15, 16, 35, 35, '#9c4a52');
  }
  // Chairs that embrace. Two guests on the left, and the reader's own chair on the rug, its open side where the reader is seen.
  CHAIRS_AT.forEach(([x, z], i) => { if (seats[i]) armchair(s, x, z, seats[i]); });
  furniture(s, style.place, HOUSE_SPOTS); largeThings(s, style.den);
  // The paint last used, with its brush.
  if (extra(style.den, 'pot')) s.fill(90, 94, 0, 5, 54, 58, SILVER).fill(91, 93, 5, 5, 55, 57, paper).set(94, 4, 58, paper).set(94, 3, 58, paper).fill(92, 92, 6, 9, 56, 56, OAK).fill(91, 93, 6, 6, 56, 56, paper);
  // Vines over the walls, and books that found no room on the shelf.
  for (let x = 136; x <= 159; x++) s.fill(x, x, 47 - Math.floor(chance() * (x - 130) * .4), 48, 0, 0, () => chance() > .2 ? pick(LEAVES) : null);
  for (let z = 36; z <= 63; z++) s.fill(0, 0, 47 - Math.floor(chance() * 8), 48, z, z, () => chance() > .25 ? pick(LEAVES) : null);
  if (has('books')) for (const [x, z, high] of [[24, 30, 3], [70, 46, 5]]) for (let i = 0; i < high; i++) s.fill(x + i % 2, x + 5 + i % 2, i, i, z, z + 3, pick(BOOKS));
  s.fill(48, 50, 24, 26, 3, 5, '#e9b44f').set(51, 25, 4, '#e9b44f').fill(33, 37, 24, 24, 2, 5, '#5b86c4').fill(33, 37, 25, 25, 2, 5, '#d9604f');
  // The lantern the reader carried in.
  if (extra(style.den, 'lantern')) { s.fill(63, 65, 0, 0, 55, 57, IRON).fill(63, 65, 5, 5, 55, 57, IRON).set(64, 6, 56, IRON); for (const [x, z] of [[63, 55], [65, 55], [63, 57], [65, 57]]) s.fill(x, x, 1, 4, z, z, IRON); }
  const built = s.build(true, AWAY); built.userData.solid = s.solid(1, 6); roll = before; return built;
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
export const shore = (x, z) => Math.min(((x - GARDEN.x) / (GARDEN.rx + 2)) ** 2 + ((z - 34) / 80) ** 2, ((x + 114) / 56) ** 2 + ((z + 18) / 56) ** 2);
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
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) s.fill(x, x, 8, 23, z, z, IRON);
  for (let y = 0; y <= 30; y++) {
    const wide = y < 13 ? 5 + y * .82 : Math.sqrt(Math.max(0, 1 - ((y - 14) / 17) ** 2)) * 16;
    for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) { const far = Math.hypot(x, z); if (far <= wide && far > wide - 2.2) s.set(x, 23 + y, z, y > 11 && y < 15 ? '#f6ecd6' : Math.floor((Math.atan2(z, x) + 3.2) * 1.91) % 2 ? '#d9604f' : '#e9b44f'); }
  }
  return s.build(true, AWAY);
}
// One thing to look at in each place, by its corner of the ground.
const SIGHTS = { cafe:[-50, 26, 20], classroom:[0, -36, 30], aquarium:[0, 24, 28], greenhouse:[0, 25, 16], camp:[0, 8, 10], stars:[0, -34, 34], beach:[2, 30, 8] };
// What can be gone up to, as boxes from corner to corner.
const WAYS = {
  room:[[88, 0, 52], [96, 10, 60]], shelf:[[0, 0, 3], [7, 43, 34]], slate:[[0, 13, 40], [3, 34, 57]], chair:[[39, 0, 45], [53, 20, 58]], fire:[[31, 0, 0], [57, 31, 9]], board:[[115, -4, 76], [137, 17, 81]],
  me:[[25, -4, 84], [37, 19, 99]], library:[[-141, -4, -46], [-87, 38, -5]], door:[[-141, -4, -46], [-87, 38, -5]], road:[[70, -4, 88], [88, 22, 94]], stall:[[96, -4, 92], [114, 20, 107]], games:[[39, -4, 88], [59, 6, 97]], 'ground:home':[[-20, -8, -14], [168, 44, 90]],
  case:[[GROUNDS.parlour.at[0] - 58, 0, GROUNDS.parlour.at[1] - 40], [GROUNDS.parlour.at[0] - 9, 41, GROUNDS.parlour.at[1] - 35]], door2:[[GROUNDS.parlour.at[0] - 61, 0, GROUNDS.parlour.at[1] + 3], [GROUNDS.parlour.at[0] - 50, 33, GROUNDS.parlour.at[1] + 25]],
  shelves:[[GROUNDS.bookstore.at[0] - 58, 0, GROUNDS.bookstore.at[1] - 40], [GROUNDS.bookstore.at[0] + 58, 43, GROUNDS.bookstore.at[1] - 34]],
};
WAYS.well = [[-101, -4, 87], [-83, 12, 105]];
for (const [name, [x, z, high]] of Object.entries(SIGHTS)) { const [gx, gz] = GROUNDS[name].at; WAYS[`sight:${name}`] = [[gx + x - 7, -4, gz + z - 6], [gx + x + 7, high, gz + z + 6]]; }
for (const [name, stands] of Object.entries(STANDS)) for (const [id, box] of Object.entries(stands)) { const [gx, gz] = GROUNDS[name].at; WAYS[id] = box.map(([x, y, z]) => [gx + x, y, gz + z]); }
for (const [name, { at:[x, z] }] of Object.entries(GROUNDS)) WAYS[`ground:${name}`] = [[x - 62, -8, z - 42], [x + 62, 46, z + 48]];
LARGE_SPOTS.forEach(([x, z], i) => { WAYS[`large:${i}`] = [[x - 13, 0, z - 9], [x + 13, 14, z + 9]]; });
HOUSE_SPOTS.forEach(([x, z], i) => { WAYS[`spot:${i}`] = [[x - 7, 0, z - 5], [x + 7, 12, z + 5]]; });
for (const [name, seats] of Object.entries(SEATS)) seats.forEach((_, i) => { const [x, y, z] = seatAt(name, i); WAYS[`seat:${name}:${i}`] = [[x - 6, y - 6, z - 4], [x + 6, y + 15, z + 9]]; });
// What belongs to the house: seen from the start, while the land around it comes with going out.
const garden = (x, z) => ((x - GARDEN.x) / GARDEN.rx) ** 2 + ((z - GARDEN.z) / GARDEN.rz) ** 2;
function hill() {
  const group = new THREE.Group(), away = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color(), sides = [{ grass:[], rock:[], group }, { grass:[], rock:[], group:away }];
  const top = () => -4;
  for (let x = -172; x <= 200; x += 4) for (let z = -76; z <= 120; z += 4) {
    const d = shore(x, z) + chance() * .05; if (d > 1) continue;
    const g = garden(x, z) + (x * 7 + z * 13 & 7) * .012, near = g < 1, deep = 6 + (near ? (1 - g) ** .7 * 34 : (1 - d) ** .8 * 40) * (.75 + chance() * .4), { grass, rock } = sides[near ? 0 : 1];
    grass.push([x, -5.5, z, 3, pick(['#3f7a5c', '#397253', '#46845f', '#356b52'])]); rock.push([x, -7 - deep / 2, z, deep, pick(['#4a4468', '#544d75', '#413b5e'])]);
  }
  for (const { grass, rock, group:side } of sides) for (const list of [grass, rock]) {
    const mesh = new THREE.InstancedMesh(cube, weathered(new THREE.MeshLambertMaterial()), list.length);
    list.forEach(([x, y, z, h, hex], i) => { matrix.makeScale(4, h, 4).setPosition(x, y, z); mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color.set(hex).multiplyScalar(.93 + chance() * .14)); });
    mesh.receiveShadow = true; side.add(mesh);
  }
  const s = stack(), far = stack(), on = (x, z) => garden(x, z) < .88 ? s : far;
  const pine = (x, y, z, h) => { const s = on(x, z); s.fill(x, x + 1, y, y + 3, z, z + 1, '#6d4738'); for (let i = 0; i < h; i++) { const r = Math.round((h - i) / h * 5.5 - (i % 4) * .55); s.fill(x - r, x + 1 + r, y + 3 + i, y + 3 + i, z - r, z + 1 + r, (a, b, c) => Math.abs(a - x - .5) + Math.abs(c - z - .5) > r * 1.5 + 1 ? null : i > h - 3 ? '#4f9a7a' : pick(['#2a6454', '#327058', '#255c4d'])); } };
  for (const [x, z, h] of [[-22, 4, 19], [-36, 28, 13], [-6, -26, 14], [170, 8, 17], [178, 28, 12]]) pine(x, top(), z, h);
  for (let i = 0; i < 80; i++) { const x = -60 + Math.floor(chance() * 260), z = -40 + Math.floor(chance() * 150); if (x > -6 && x < 164 && z > -6 && z < 68) continue; if (shore(x, z) > .82) continue; const s = on(x, z); s.fill(x, x, -4, -3 + Math.floor(chance() * 2), z, z, '#5aa172'); if (i % 3 === 0) s.set(x, -1, z, pick(['#ff9fb4', '#ffd36e', '#fff1dc', '#b9a2f2'])); }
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
  // A table with a game on it, and a stool on either side.
  s.fill(48, 50, -4, 0, 91, 93, OAK).fill(44, 54, 1, 1, 87, 97, (x, y, z) => x === 44 || x === 54 || z === 87 || z === 97 ? WOOD : (x + z) % 2 ? '#f1e8d8' : '#8a5230'); for (const x of [39, 57]) s.fill(x, x + 2, -4, -1, 91, 93, '#dba768');
  for (const [x, z, color] of [[46, 90, '#fff6e0'], [47, 93, '#fff6e0'], [51, 91, '#2f2540'], [50, 94, '#2f2540'], [52, 95, '#2f2540']]) s.fill(x, x, 2, 3, z, z, color);
  library(far); group.add(s.build(true, AWAY, true)); away.add(far.build(true, AWAY, true)); group.userData.solid = [...s.solid(0, 3), ...far.solid(0, 3)]; group.userData.away = away; return group;
}
export const solidHill = () => hill().userData.solid, solidRoom = den => room(roomOf({ den })).userData.solid;

export function createHouse(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:false });
  renderer.localClippingEnabled = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), still = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)');
  const night = new THREE.Color('#8794f0'), warm = new THREE.Color('#ffd9b4');
  // By day the same two lights are the sky and the sun. Beside a text it is always night, for there the words give the light.
  const noon = new THREE.Color('#dcebff'), meadow = new THREE.Color('#8f8a78'), soil = new THREE.Color('#2a2746'), sunny = new THREE.Color('#fff0d2'), sinking = new THREE.Color('#ff9a55'), moonlit = new THREE.Color('#aab8ff'); let daytime = { day:0, gold:0 }, day = null, gold = 0, told = false;
  const hemi = new THREE.HemisphereLight('#8794f0', '#2a2746', .5);
  const moon = new THREE.DirectionalLight('#aab8ff', .8); moon.position.set(-40, 150, 150); moon.target.position.set(56, 0, 30); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.normalBias = .7;
  Object.assign(moon.shadow.camera, { left:-250, right:190, top:170, bottom:-150, near:10, far:560 });
  const guests = company(), island = hill(), land = island.userData.away; let peopled = false;
  scene.add(hemi, moon, moon.target, island, land, guests);

  const right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
  const along = (base, u, v, back = 0) => [0, 1, 2].map(i => base[i] + right[i] * u + up[i] * v - dir[i] * back);
  // The text has the left of a wide page, so the house stands to the right; on a phone it stands under the text.
  const VIEWS = { room:{ wide:360, narrow:216, at:[78, 18, 30], rise:.5 }, far:{ wide:520, narrow:290, at:[78, 30, 30], rise:.56 } };

  // Where the camera can go. `size` is how much of the world must fit, across and down.
  const SPOTS = {
    home:{ at:[74, 20, 40], size:[270, 180], tall:178, near:[85, 14, 44] }, map:{ at:[2, 10, -14], size:[872, 580], tall:915, near:[12, 10, 4] }, road:{ at:[0, 10, 0], size:[300, 190], tall:210 },
    shelf:{ at:[6, 24, 18], size:[96, 60] }, notebook:{ at:[2, 26, 48], size:[80, 50] }, board:{ at:[126, 8, 78], size:[80, 50] }, room:{ at:[78, 22, 30], size:[196, 165], tall:212 }, cat:{ at:[29, -6, 42], size:[78, 48] }, me:{ at:[31, 7, 92], size:[74, 46], tall:62 },
  };
  for (const [name, { at:[x, z] }] of Object.entries(GROUNDS)) SPOTS[name] = { at:[x, 13, z + 3], size:[172, 114], tall:150 };
  // Out walking the view goes along with the reader.
  SPOTS.town = { at:[HOME[0], 10, HOME[1]], size:[236, 150], tall:150 };
  let spot = 'home', aside = false;
  let glide = null; const smoothly = long => { if (view) glide = { t:0, dt:0, long, from:{ ...view, at:[...view.at] } }; };
  let viewGoal = VIEWS.room, view = null, size = [0, 0], lifted = 0, docked = 0, pose = null;
  // How near the reader has brought the view, and how far they have moved it across and up. A smaller scale is nearer.
  const eye = { scale:1, u:0, v:0 }, eyeGoal = { scale:1, u:0, v:0 };
  // There is more to see round the house than one window holds, and a little round every other place.
  const leeway = () => aside ? [0, 0] : spot === 'home' ? [70, 40] : spot === 'map' ? [140, 50] : GROUNDS[spot] || spot === 'town' ? [60, 40] : [0, 0];
  function look3(scale, u, v) {
    const room = Math.max(0, 1 - scale) / 2, near = (view?.across || 0) * room, [across, up] = leeway(), wide = near + across, high = near * size[1] / (size[0] || 1) + up;
    Object.assign(eyeGoal, { scale, u:Math.max(-wide, Math.min(wide, u)), v:Math.max(-high, Math.min(high, v)) });
    if (still?.matches) draw(0, true);
  }
  // On foot away from the house, such as on a bridge or where every seat is taken, one reads right there.
  const outside = () => spot === 'town' && !hearth;
  // What the camera should show: a part of the world, or the place read in beside or under a text.
  function goal(w, h) {
    const { at, size:[wide, high], tall, near:upright = at } = SPOTS[walking ? 'road' : spot], beside = w > 900;
    // While something is chosen at the foot of the window, the place moves up out of its way.
    // Beside a panel at the right it stands in the middle of what is left, and no smaller than it must.
    if (!aside) return { across:w > h ? Math.max(wide * w / (w - docked), high * w / h) : tall || wide * .8, left:(1 - docked / w) / 2, rise:(w > h ? .5 : ['home', 'map'].includes(spot) && !walking ? .54 : .42) - lifted, at:w > h ? at : upright };
    // Beside a text a place takes the room the house would.
    if (GROUNDS[spot] || outside()) return { across:beside ? 324 : 158, left:beside ? .775 : .5, rise:.5, at };
    return { across:beside ? viewGoal.wide : viewGoal.narrow, left:beside ? .73 : .5, rise:viewGoal.rise, at:viewGoal.at };
  }
  // Moves the camera part of the way there; k = 1 goes at once.
  function frame(k = 0, swift = k) {
    const { clientWidth:w, clientHeight:h } = canvas; if (!w || !h) return;
    if (size[0] !== w || size[1] !== h) { renderer.setPixelRatio(1); renderer.setSize(Math.round(w / 2), Math.round(h / 2), false); size = [w, h]; k = swift = 1; }
    const to = goal(w, h); view ||= { ...to, at:[...to.at] };
    if (k === 1) glide = null;
    if (glide) {
      // Names ask where they are between two pictures; only a new picture moves it on.
      // A long way out or in starts and ends gently, and grows by the same share each moment.
      glide.t = Math.min(1, glide.t + glide.dt / glide.long); glide.dt = 0; const e = glide.t * glide.t * (3 - 2 * glide.t), { from } = glide;
      view.across = from.across * (to.across / from.across) ** e; for (const key of ['left', 'rise']) view[key] = from[key] + (to[key] - from[key]) * e;
      // What is in the middle keeps pace with the scale, or it would swing past.
      const share = Math.abs(to.across - from.across) < 1 ? e : (view.across - from.across) / (to.across - from.across); view.at = from.at.map((value, i) => value + (to.at[i] - value) * share); if (glide.t === 1) glide = null;
    } else {
      for (const key of ['across', 'left', 'rise']) view[key] += (to[key] - view[key]) * k;
      view.at = view.at.map((value, i) => value + (to.at[i] - value) * k);
    }
    for (const key of ['scale', 'u', 'v']) eye[key] += (eyeGoal[key] - eye[key]) * swift;
    const { left, rise } = view, across = view.across * eye.scale, high = across * h / w, at = along(view.at, eye.u, eye.v);
    camera.position.set(...at.map((value, i) => value + dir[i] * 620)); camera.lookAt(...at);
    Object.assign(camera, { left:-across * left, right:across * (1 - left), top:high * rise, bottom:-high * (1 - rise), near:1, far:1800 }); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  const things = {};
  const lamp = (color, x, y, z, power, reach) => { const light = new THREE.PointLight(color, 0, reach, 1.7); light.position.set(x, y, z); scene.add(light); return [light, power]; };
  // The light on a piece of furniture goes where the furniture goes.
  const upon = [], glowingUpon = parts => { const all = new THREE.Group(); for (const [part, build] of parts) { const group = glowing(build); if (part) upon.push([part, group.children.slice()]); all.add(...group.children); scene.remove(group); } scene.add(all); return all; };
  const glowing = build => { const s = stack(); build(s); const group = s.build(false); scene.add(group); return group; };
  function thing(id, at, { glow, lights = [], dim = .18, seat, each }) { things[id] = { id, at, glow, lights, dim:dim ** 2.2, seat:seat || [at[0], 0, at[2] + 6], each, level:0, goal:0, met:false }; }

  thing('lantern', [64, 9, 56], { glow:glowingUpon([['lantern', s => s.fill(64, 64, 1, 4, 56, 56, '#ffd98a', true)]]), lights:[lamp('#ffb55e', 64, 7, 58, 340, 90)], dim:.4 });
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
    for (const flame of flames) { const { x, z, beat } = flame.userData, tall = Math.min(level, 1.15) * (2 + 5.5 * Math.abs(Math.sin(Math.floor(time * 9 + beat * 7) * 1.7 + beat)) * (1 - Math.abs(x - 44) / 9)); flame.visible = tall > .6; flame.scale.set(1, tall, 1); flame.position.set(x + lean, 2.5 + tall / 2, z); }
  } });
  thing('lamps', [68, 34, 3], { glow:glowingUpon([['', LILIES.slice(0, 3)], ['lamp', LILIES.slice(3)]].map(([part, some]) => [part, s => { for (const [x, y, z] of some) lily(s, x, y, z, '#fff1c9', true); }])), lights:[lamp('#ffe7b8', 16, 31, 10, 430, 96), lamp('#ffe7b8', 68, 31, 10, 430, 96), lamp('#ffe7b8', 100, 36, 26, 400, 96), lamp('#ffe7b8', 126, 30, 20, 520, 110)], dim:.3, seat:[98, 0, 28] });
  const bubbles = Array.from({ length:9 }, (_, i) => { const mesh = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:'#eafcff', fog:false })); mesh.scale.setScalar(.7); mesh.userData = { x:[85.5, 94.5, 88.5][i % 3], z:[37.5, 42.5, 44.5][i % 3], beat:i * .37 }; scene.add(mesh); return mesh; });
  thing('bubbles', [90, 15, 40], { lights:[lamp('#cfefff', 90, 15, 41, 130, 34)], seat:[78, 0, 44], each:(level, time) => { for (const bubble of bubbles) { const { x, z, beat } = bubble.userData, rise = (time * .5 + beat) % 1; bubble.visible = level > .05 && stands('table'); bubble.material.color.setScalar(.3 + level * .7 * (1 - rise)); bubble.position.set(x + (beat * 7 % 1 - .5), 12 + rise * 7 * (.4 + level * .6), z); } } });
  thing('chairs', [15, 19, 30], { glow:glowingUpon(['back', 'front', ''].map((part, i) => [part, s => { const [x, z] = CHAIRS_AT[i]; s.fill(x, x + 2, 17, 17, z, z + 11, '#ffd27a', true).fill(x + 3, x + 10, 10, 10, z, z + 1, '#ffd27a', true).fill(x + 3, x + 10, 10, 10, z + 10, z + 11, '#ffd27a', true); }])), lights:[lamp('#ffc98a', 24, 15, 31, 300, 60), lamp('#ffc98a', 54, 16, 50, 180, 50)], dim:.3, seat:[26, 0, 30] });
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
  let hosting = roomOf(null), ajar = false, door = null;
  const built = new Map(), figures = new Map(), placeLamps = [0, 1].map(() => lamp('#ffd9a0', 0, 0, 0, 900, 150)[0]);
  // Seen from above, with the map open, every island is lit at once. Those with lamplight painted in need no lamp of their own.
  const islandLamps = Object.values(GROUNDS).filter(one => one.build && !one.glow).map(({ at:[x, z], lamps:[one] }) => lamp(one[3], x + 6, 30, z + 14, 2100, 150)); let above = 0;
  // Beside a text only the place read in is drawn, so nothing stands behind the words.
  const layerOf = name => 2 + Object.keys(GROUNDS).indexOf(name), onLayer = (object, layer) => object.traverse(one => { if (one.isMesh) one.layers.set(layer); });
  function looking() {
    camera.layers.enableAll();
    // At home there is the house and its garden, and nothing else but sky.
    if (aside && !outside() || !abroad) for (let layer = 2; layer <= LAND; layer++) camera.layers.disable(layer);
    if (!aside || !GROUNDS[spot]) return;
    camera.layers.set(0); camera.layers.enable(layerOf(spot)); if (spot === 'library') { camera.layers.enable(1); camera.layers.enable(LAND); }
  }
  function island3(ground) {
    if (built.has(ground)) return; const group = buildGround(ground, AWAY, hosting); built.set(ground, group); footing = null; hem(group); scene.add(group); onLayer(group, layerOf(ground)); if (ground === 'parlour' && !door) hang();
  }
  function hang() { if (door) clean(door); door = buildDoor(ajar, AWAY); footing = null; hem(door); scene.add(door); onLayer(door, layerOf('parlour')); }
  // The islands are made one by one while the reader is still at home, so that the first way out does not stop short.
  let peeking = 1;
  function ahead() { peeking = 0; const next = Object.keys(GROUNDS).find(name => !built.has(name)); if (!next || !shown || document.hidden) return; island3(next); peeking = setTimeout(ahead, 350); }
  setTimeout(ahead, 2500);
  function open(name) {
    for (const ground of name === 'map' || name === 'town' ? Object.keys(GROUNDS) : GROUNDS[name] ? [name] : []) island3(ground);
    if (!GROUNDS[name]) return; light3(name);
  }
  function light3(name) {
    const { at:[x, z], lamps } = GROUNDS[name];
    placeLamps.forEach((light, i) => { const one = lamps[i]; light.intensity = one ? one[4] : 0; if (one) { light.position.set(x + one[0], one[1], z + one[2]); light.color.set(one[3]); } });
    moon.position.set(x - 96, 160, z + 120); moon.target.position.set(x, 0, z);
  }
  // Around the garden lies a ring of cloud. As the reader goes out it drifts apart, and the town is there as far as it has gone; once they are home it closes again.
  // The town never moves: whatever is beyond the ring is cut off by planes that follow it.
  const REACH = 6.4, rim = Array.from({ length:16 }, (_, i) => { const t = i / 16 * Math.PI * 2, x = Math.cos(t) / GARDEN.rx, z = Math.sin(t) / GARDEN.rz, long = Math.hypot(x, z); return { normal:new THREE.Vector3(-x / long, 0, -z / long), constant:0, far:1 / long, mid:(x * GARDEN.x + z * GARDEN.z) / long }; });
  function hem(group) { group.traverse(one => { for (const material of [one.material].flat()) if (material) material.clippingPlanes = rim; }); }
  function part() {
    const wide = .97 + REACH * abroad ** 1.7; for (const plane of rim) plane.constant = abroad === 1 ? 1e6 : plane.far * wide + plane.mid;
    mist.part(wide, abroad); for (const { group } of [...figures.values(), ...others.values()]) group.visible = abroad === 1 || !abroad || Math.sqrt(garden(group.position.x, group.position.z)) < wide - .1;
  }
  let abroad = 0, hearth = true;
  // On foot one is still at home in the rooms and the garden. The edge is a little further out than in, so nothing flickers there.
  // It is squarer than the oval of the grass, so that the front of a wide house belongs to it from one end to the other, but never beyond the grass.
  const homelike = (x, z, edge = .8) => x > HOUSE[0] - 1 && x < HOUSE[1] + 1 && z > HOUSE[2] - 1 && z < HOUSE[3] + 3 || ((x - GARDEN.x) / GARDEN.rx) ** 4 + ((z - 42) / 74) ** 2 < edge && garden(x, z) < edge / 2 + .48;
  function rise(dt, instant) {
    if (spot === 'town' && roam) hearth = homelike(roam.x, roam.z, hearth ? .8 : .66);
    const to = walking || GROUNDS[spot] || spot === 'map' || spot === 'town' && !hearth ? 1 : 0; if (abroad === to || !to && glide && glide.t < .75) return;
    const was = abroad; abroad = instant || still?.matches || aside ? to : to ? Math.min(1, abroad + dt / 1.5) : Math.max(0, abroad - dt / .9);
    part(); if (!was || !abroad) looking();
  }
  function settle() {
    looking();
    if (spot === 'town') { lit = undefined; surroundings(); } else if (!GROUNDS[spot]) { placeLamps.forEach(light => { light.intensity = 0; }); moon.position.set(-40, 150, 150); moon.target.position.set(56, 0, 30); }
    if (still?.matches) draw(0, true);
  }

  const travel = new THREE.Group(), basket = balloon(); travel.add(basket); travel.position.set(BERTH[0], 4, BERTH[1]); scene.add(travel);
  // Tied up it only bobs. With the map open it stands ready above the house with the reader in it, and after a flight it finds its own way back.
  // An upright window has no room beside the house, so there it waits above the roof.
  const MOORED = [...BERTH, 4], ABOVE = [84, -56, 46], berth = () => spot === 'home' && canvas.clientHeight > canvas.clientWidth ? ABOVE : MOORED;
  function float(dt, instant) {
    const at = travel.position; if (walking?.fly) return;
    const [bx, bz, low] = berth(), dx = bx - at.x, dz = bz - at.z, far = Math.hypot(dx, dz), go = instant || still?.matches ? far : Math.min(far, dt * Math.max(40, Math.min(170, at.y * 3))); if (far > .01) { at.x += dx / far * go; at.z += dz / far * go; }
    const high = far > 30 ? 90 : spot === 'map' ? 34 : low; at.y += (high - at.y) * (instant || still?.matches ? 1 : Math.min(1, dt * 1.7));
    basket.position.y = Math.round(Math.sin(time * .9) * 3) * .5;
  }
  function aboard(turn = .5) { const { x, y, z } = travel.position; figure.position.set(x, y + basket.position.y + 6, z); figure.rotation.y = turn; figure.placed = false; cat.visible = false; figure.animate(walking?.fly ? 'wave' : 'think', time); }
  let petted = true, figure = null, dressed = '', here = 'home', walking = null, seated = false;
  const town = buildTown(AWAY, shore), TOWN = 2 + Object.keys(GROUNDS).length, LAND = TOWN + 1, clouds = buildClouds(), mist = buildMist(); scene.add(town, clouds, mist); hem(town); hem(clouds); hem(land);
  town.homes.forEach(({ box:[x0, x1, z0, z1], high }, i) => { WAYS[`cottage:${i}`] = [[x0, -4, z0], [x1, high + 12, z1]]; });
  const weather = createWeather(right, up, dir); let sky3 = 'clear'; climate.dry(Object.keys(GROUNDS).map(shelterOf).filter(Boolean));
  const INDOORS = [HOUSE[0], HOUSE[1], HOUSE[2], HOUSE[3] + 2, 62];
  function cloud() {
    const ground = GROUNDS[spot], [x, z] = ground?.at || [30, 20], under = name => { const box = GROUNDS[name] && shelterOf(name); return box ? [...box, 60] : null; };
    // From far off only the ground tells what the weather is.
    if (spot === 'map') return weather.set(sky3, null);
    if (spot === 'town') return weather.set(sky3, { x:roam.x, z:roam.z, wide:170, deep:120, inside:under(lit) || (lit === 'library' ? [-142, -86, -48, -8, 40] : INDOORS) });
    weather.set(sky3, ground ? { x, z, wide:aside ? 82 : 190, deep:aside ? 66 : 130, inside:under(spot) ? under(spot) : spot === 'library' ? [-142, -86, -48, -8, 40] : null } : { x:aside ? 56 : x, z:z + 14, wide:aside ? 90 : 230, deep:aside ? 70 : 150, inside:INDOORS });
  }
  // The reader's figure: on the log by the house, on the road, or just inside a place until it sits down.
  // At home it sits on the log, and goes in to the armchair when a book is opened.
  // Whoever has gone to lie down, or to sit at the desk or the table, stays there until something else is done. At the desk one can read as well.
  let rest = null, bound = '', trek = [];
  const tilt = lying => { figure.rotation.x = lying ? -Math.PI / 2 : 0; };
  const own = () => rest && (!aside || rest.reads) ? [...rest.at, rest.turn] : aside ? [46, 6, 52, Math.PI / 2] : spot === 'room' ? [74, 0, 48, .3] : [31, 1, 90, 0];
  // ---- out walking: anywhere there is ground, by the arrow keys or to a point
  let roam = null, footing = null, lit;
  const keys = [0, 0], LEASH = 3, PACE = 58, others = new Map();
  // Made again whenever something was built or furnished, which may be on the very spot the reader stands on.
  function ways() {
    if (footing) return footing;
    footing = createFooting([...island.userData.solid, ...inside.userData.solid, ...town.userData.solid, ...(door?.userData.solid || []), ...[...built.values()].flatMap(group => group.userData.solid)], shore);
    if (roam) clearOf(footing, roam); return footing;
  }
  // The light, the weather and the shadows are those of wherever the reader is.
  function surroundings() {
    const near = placeAt(roam.x, roam.z, 1.25); if (near === lit && Math.hypot(moon.target.position.x - roam.x, moon.target.position.z - roam.z) < 70) return;
    if (near) light3(near); else placeLamps.forEach(light => { light.intensity = 0; });
    moon.position.set(roam.x - 96, 160, roam.z + 120); moon.target.position.set(roam.x, 0, roam.z); lit = near; cloud();
  }
  // Whatever goes along keeps to the end of a short lead, and runs when it is left behind.
  // They keep to one side, so whoever walks towards the view does not hide them.
  const byside = ({ x, z }) => ({ x:x + right[0] * 10 + 2, z:z + right[2] * 10 + 2 });
  function heel(group, lead, dt) {
    const dx = lead.x - group.position.x, dz = lead.z - group.position.z, far = Math.hypot(dx, dz); if (far > 120) { const [x, z] = [lead.x - 9, lead.z - 4]; group.position.set(x, heightAt(x, z) - .5, z); return; }
    const go = far > LEASH ? Math.min(far - LEASH, dt * Math.max(PACE, far * 3)) : 0; if (go > .01) { group.position.x += dx / far * go; group.position.z += dz / far * go; turnTo(group, Math.atan2(dx, dz), Math.min(1, dt * 10)); }
    group.position.y = heightAt(group.position.x, group.position.z) - .5 + (go > .05 ? Math.abs(Math.sin(time * 13)) * 1.6 : 0);
  }
  function wander(dt) {
    const w = ways(), [kx, ky] = keys, by = kx || ky; let moved = false; if (by || roam.way.length) rest = null;
    if (by) {
      roam.way = []; const long = Math.hypot(kx, ky), go = PACE * (roam.run ? 1.75 : 1) * dt / long, dx = (right[0] * kx - Math.sin(yaw) * ky) * go, dz = (right[2] * kx - Math.cos(yaw) * ky) * go;
      const [x, z] = w.step(roam.x, roam.z, dx, dz); moved = x !== roam.x || z !== roam.z; roam.x = x; roam.z = z; roam.turn = Math.atan2(dx, dz);
    } else {
      let left = PACE * (roam.run ? 1.75 : 1) * dt;
      while (left > 0 && roam.way.length) { const [x, z] = roam.way[0], dx = x - roam.x, dz = z - roam.z, far = Math.hypot(dx, dz), go = Math.min(far, left); if (far > .01) { roam.x += dx / far * go; roam.z += dz / far * go; roam.turn = Math.atan2(dx, dz); moved = true; } left -= go; if (far - go < .01) roam.way.shift(); else break; }
    }
    roam.moving = moved; stay(dt); if (moved) surroundings();
  }
  // Puts the figure, the pet and the view where the reader is.
  function stay(dt = 0) {
    SPOTS.town.at = [roam.x, 10, roam.z]; if (!figure) return;
    figure.visible = true; tilt(rest?.doing === 'lie'); if (rest) { figure.position.set(...rest.at); figure.rotation.y = rest.turn; figure.animate(rest.doing, time); }
    else { figure.position.set(roam.x, heightAt(roam.x, roam.z) + (FIGURE - 1) * -.5, roam.z); turnTo(figure, roam.turn, dt ? Math.min(1, dt * 12) : 1); figure.animate(roam.moving ? 'walk' : roam.doing || 'stand', time); }
    heel(cat, byside(roam), dt); catState.from = catState.to = [cat.position.x, cat.position.y, cat.position.z]; catState.t = 1;
  }
  // Others are heard of about once a second, and walk on evenly between.
  function pass(one, dt) {
    const { position } = one.group, dx = one.x - position.x, dz = one.z - position.z, far = Math.hypot(dx, dz), go = far > 160 || still?.matches ? far : Math.min(far, dt * Math.max(PACE, far * 1.1)), moving = far - go > .3 || go > .2;
    if (far > .01) { position.x += dx / far * go; position.z += dz / far * go; } position.y = heightAt(position.x, position.z);
    turnTo(one.group, moving && far > .5 ? Math.atan2(dx, dz) : one.turn, Math.min(1, dt * 10)); one.group.animate(moving && far > .5 ? 'walk' : one.status === 'book' ? 'stand' : one.status, time); if (one.pet) { heel(one.pet.group, byside(position), dt); one.pet.animate(time); }
  }
  const gather = name => roomFor(name, (x, z) => ways().near(x, z), [...others.values()]);
  function forget(id) { const one = others.get(id); others.delete(id); clean(one.group); if (one.pet) clean(one.pet.group); }
  function stand3() {
    if (!figure) return; if (spot === 'town' && roam && !walking) return stay(); figure.visible = !(seated && here === spot) || Boolean(walking); tilt(false); if (walking) return;
    if (here === 'home') { if (!figure.placed || still?.matches) { const [x, y, z, turn] = own(); figure.position.set(x, y, z); figure.rotation.y = turn; tilt(rest?.doing === 'lie' && !aside); } figure.placed = true; figure.doing = pose || (rest && !aside ? rest.doing : spot === 'room' && !aside ? 'stand' : 'book'); } else { figure.placed = false; const [x, z] = arrival(here); figure.position.set(x, -3.5, z); figure.rotation.y = 0; figure.doing = 'stand'; }
  }

  // Things that can be gone up to have a small gem over them; the one pointed at is framed and lit.
  const gems = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color:'#ffe08a', fog:false }), 32), frames = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color:'#fff1c0', fog:false, depthTest:false, transparent:true }), 24);
  gems.count = 0; gems.frustumCulled = frames.frustumCulled = frames.visible = false; scene.add(gems, frames);
  const near = lamp('#ffe2b0', 0, 0, 0, 0, 80)[0], ray = new THREE.Ray(), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(.785, .785, 0)), spare = new THREE.Matrix4(), size3 = new THREE.Vector3(), at3 = new THREE.Vector3();
  // Behind a wall the reader is seen as a shape through it. What hides them has to stand a little way in front,
  // or their own arms would count. The view is flat, so that distance is the same share of the depth everywhere.
  const shape = new THREE.MeshBasicMaterial({ color:'#7fe0c0', transparent:true, opacity:.3, fog:false, depthWrite:false, depthFunc:6 }); // GreaterDepth, which the bundle does not export by name
  shape.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.z -= 14.0 * 2.0 / 1799.0;'); };
  function shade(group) {
    const parts = []; group.traverse(one => { if (one.isMesh && !one.userData.away) parts.push(one); }); // the dark edge stands behind the figure itself
    for (const one of parts) { const copy = one.isInstancedMesh ? new THREE.InstancedMesh(one.geometry, shape, one.count) : new THREE.Mesh(one.geometry, shape); if (one.isInstancedMesh) copy.instanceMatrix = one.instanceMatrix; copy.renderOrder = 8; copy.frustumCulled = false; one.add(copy); }
  }
  // Over the reader's own head out there, seen through whatever stands in front.
  const mine = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color:'#7fe0c0', fog:false, depthTest:false, transparent:true })); mine.renderOrder = 9; mine.visible = false; mine.quaternion.copy(turn); scene.add(mine);
  let marked = [], bare = new Set(), low = new Set(), pointed = null;
  const about = ({ position:{ x, y, z } }) => [[x - 4, y, z - 3], [x + 4, y + 18, z + 4]];
  const boxOf = id => id === 'me' && rest && figure ? about(figure) : id.startsWith('folk:') ? about(town.folk[id.slice(5)]) : id === 'cat' || id === 'friend' ? (({ x, y, z }) => [[x - 4, y, z - 3], [x + 5, y + 13, z + 5]])((id === 'cat' ? cat : friend.group).position) : id === 'self' && figure ? about(figure) : others.has(id.slice(7)) && id.startsWith('walker:') ? about(others.get(id.slice(7)).group) : id === 'balloon' ? (({ x, y, z }) => [[x - 16, y + 4, z - 16], [x + 16, y + 65, z + 16]])(travel.position) : WAYS[id] || WAYS.chair;
  function signs() {
    const unit = Math.max(1.6, view.across / 150) * Math.min(1, eye.scale * 1.4); gems.count = 0;
    marked.forEach((id, i) => {
      if (id === pointed || gems.count >= 32 || bare.has(id) || id.startsWith('cottage')) return;
      const [a, b] = boxOf(id); at3.set((a[0] + b[0]) / 2, b[1] + unit * 2.2 + Math.round(Math.sin(time * 2.4 + i) * 2) * unit * .3, (a[2] + b[2]) / 2);
      gems.setMatrixAt(gems.count++, spare.compose(at3, turn, size3.setScalar(unit)));
    });
    mine.visible = shape.visible = spot === 'town' && !walking; if (mine.visible) { const { x, z } = rest ? figure.position : roam; mine.position.set(x, heightAt(x, z) + 23 + Math.round(Math.sin(time * 2.4) * 2) * .5, z); mine.scale.setScalar(unit * 1.1); }
    gems.instanceMatrix.needsUpdate = true; frames.visible = Boolean(pointed);
    if (!pointed) return;
    const [a, b] = boxOf(pointed), thick = Math.max(.7, view.across / 330), long = b.map((value, i) => Math.min((value - a[i]) * .28, thick * 9)); let n = 0;
    for (const sx of [0, 1]) for (const sy of [0, 1]) for (const sz of [0, 1]) for (const axis of [0, 1, 2]) {
      const corner = [sx, sy, sz].map((side, i) => side ? b[i] + 1 : a[i] - 1), scale = [thick, thick, thick]; scale[axis] = long[axis]; corner[axis] += ([sx, sy, sz][axis] ? -1 : 1) * long[axis] / 2;
      frames.setMatrixAt(n++, spare.makeScale(...scale).setPosition(...corner));
    }
    frames.instanceMatrix.needsUpdate = true;
  }

  // A handful of light thrown up from a thing that was tried out.
  const SPARKS = 36, sparks = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ fog:false }), SPARKS), tint = new THREE.Color(); let burst = null; sparks.frustumCulled = false; sparks.visible = false; scene.add(sparks);
  function sparkle(dt) {
    if (!burst) return; burst.t += dt; if (burst.t > 2.6) { burst = null; sparks.visible = false; return; }
    for (let i = 0; i < SPARKS; i++) { const t = burst.t - i * .02, a = i * 2.4, out = 3 + i % 7 * 1.7, size = t < 0 ? 0 : Math.max(0, 1.5 - t * .62) * (i % 3 ? .8 : 1.2); sparks.setMatrixAt(i, spare.makeScale(size, size, size).setPosition(burst.at[0] + Math.cos(a) * out * Math.min(1.4, t), burst.at[1] + (burst.falls ? t * 26 - t * t * 17 : t * (7 + i % 5 * 2.4)), burst.at[2] + Math.sin(a) * out * Math.min(1.4, t))); } sparks.instanceMatrix.needsUpdate = true;
  }
  let time = 0, last = 0, raf = 0, shown = false, wind = 0, lean = 0;
  function draw(dt, instant) {
    time += dt; wind = Math.max(0, wind - dt); lean = wind > 0 ? Math.round(Math.sin(wind * 9) * 2 + 2) : 0;
    const ease = instant ? 1 : Math.min(1, dt * 2.6);
    let sum = 0;
    for (const one of Object.values(things)) {
      one.level += (one.goal - one.level) * ease; if (Math.abs(one.goal - one.level) < .004) one.level = one.goal;
      const flicker = one.id === 'fire' || one.id === 'lantern' || one.id.startsWith('candle') ? .9 + .1 * Math.sin(Math.floor(time * 11) * 2.3 + one.at[0]) - (wind > 0 ? .35 : 0) : one.id === 'eyes' ? .55 + .45 * Math.abs(Math.sin(Math.floor(time * 6) * 1.9)) : 1;
      for (const [light, power] of one.lights) light.intensity = light.userData.off ? 0 : power * one.level * Math.max(.2, flicker);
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
    for (const [name, group] of built) if (spot === 'map' || spot === name || walking || spot === 'town' && Math.hypot(GROUNDS[name].at[0] - roam.x, GROUNDS[name].at[1] - roam.z) < 240) group.animate(time, aside ? 0 : day ?? daytime.day);
    for (const one of figures.values()) live(one, dt, instant); for (const one of others.values()) pass(one, dt);
    float(dt, instant); cat.visible = petted;
    if (figure?.visible && spot === 'map' && !walking) aboard(); else if (figure?.visible) { if (walking) stride(dt); else if (spot === 'town' && roam) wander(dt); if (figure && (walking || spot !== 'town')) settleIn(dt); }
    const up = spot === 'map' && !walking ? 1 : 0; above += (up - above) * (instant || still?.matches ? 1 : Math.min(1, dt * 2.6)); for (const [light, power] of islandLamps) light.intensity = above > .01 ? power * above : 0;
    if (above > .01) { hemi.intensity += (.7 - hemi.intensity) * above; hemi.color.lerp(warm, .3 * above); }
    // Out walking, whoever is walking carries a little light, so that their face and clothes are seen in front of a lamp too.
    if (!pointed && !pose) { const lit = spot === 'town' && roam && !walking; const chair = !lit && !walking && seated && GROUNDS[here] && spot === here ? seatAt(here, seated.seat) : null; near.intensity = lit ? 420 : chair ? 300 : 0; if (lit) near.position.set(roam.x + 10, heightAt(roam.x, roam.z) + 22, roam.z + 16); else if (chair) near.position.set(chair[0] + 10, chair[1] + 22, chair[2] + 16); }
    const { wet, snow } = weather.animate(time, dt, instant || still?.matches, still?.matches);
    const bright = aside ? 0 : daytime.day, share = day === null || instant || still?.matches ? 1 : Math.min(1, dt * 1.5); day = (day ?? 0) + (bright - (day ?? 0)) * share; gold += ((aside ? 0 : daytime.gold) - gold) * share;
    hemi.intensity += (1.9 - hemi.intensity) * day; hemi.color.lerp(noon, day); hemi.groundColor.copy(soil).lerp(meadow, day);
    moon.color.copy(moonlit).lerp(sunny, day).lerp(sinking, gold * .7);
    hemi.intensity *= 1 - wet * .16 + snow * .16; moon.intensity = (.8 + 1.7 * day) * (1 - wet * .3 + snow * .25);
    clouds.shine(day, gold); mist.shine(day, gold); sky.forEach((mesh, i) => { mesh.visible = day < (i ? .1 : .25); });
    // Lamps are on all the same, only one sees less of them.
    if (day > .01) { const dim = 1 - day * .6; for (const one of Object.values(things)) for (const [lamp] of one.lights) lamp.intensity *= dim; for (const [lamp] of islandLamps) lamp.intensity *= dim; near.intensity *= dim; }
    if (friend.group.visible) friend.animate(time); if (!aside) { clouds.animate(time); mist.animate(time); }
    if (!aside && ['home', 'map', 'road', 'board', 'town'].includes(spot) || walking) town.animate(time);
    sparkle(dt); rise(dt, instant); if (glide) glide.dt = dt; frame(instant ? 1 : Math.min(1, dt * 2.6), instant ? 1 : Math.min(1, dt * 14)); if (view) signs(); renderer.render(scene, camera);
  }
  // Someone in a place: on the way to the seat, or in it and turned to whoever they are with.
  const kept = new Map(), lookOf = reader => `${reader.look}${reader.title}${reader.color || ''}`; let settled = null;
  const turnTo = (group, angle, k) => { let off = angle - group.rotation.y; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2; group.rotation.y += off * k; };
  function live(one, dt, instant) {
    const [x, y, z] = seatAt(one.place, one.seat), { position } = one.group, dx = x - position.x, dz = z - position.z, far = Math.hypot(dx, dz);
    if (far > .5 && !still?.matches) { const go = Math.min(far, dt * Math.max(62, far * 1.6)); position.set(position.x + dx / far * go, heightAt(position.x, position.z), position.z + dz / far * go); turnTo(one.group, Math.atan2(dx, dz), Math.min(1, dt * 12)); one.group.animate('walk', time); return; }
    position.set(x, y, z);
    // The one spoken to turns as well, so a greeting meets a face.
    const other = figures.get(one.to) || [...figures.values()].find(next => next !== one && figures.get(next.to) === one && next.status !== 'book'), own = seatTurn(one.place, one.seat);
    let aim = own; if (other) { aim = Math.atan2(other.group.position.x - x, other.group.position.z - z); let off = aim - own; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2; aim = own + Math.max(-1.15, Math.min(1.15, off)); }
    turnTo(one.group, aim, instant ? 1 : Math.min(1, dt * 5)); one.group.animate(one.typing && one.status === 'book' ? 'typing' : one.status, time, instant && !time);
  }
  function settleIn(dt) {
    if (walking || here !== 'home') return figure.animate(walking ? 'walk' : figure.doing, time);
    const [x, y, z, turn] = own(), dx = x - figure.position.x, dz = z - figure.position.z, far = Math.hypot(dx, dz);
    // Across the house one goes round what is in the way; a few steps are taken straight.
    const goal = `${x},${z}`; if (bound !== goal) { bound = goal; trek = far > 60 ? ways().path([figure.position.x, figure.position.z], [x, z]) : []; }
    if (far < .5) { trek = []; const lying = figure.doing === 'lie'; figure.position.set(x, y, z); if (lying) figure.rotation.y = turn; else turnTo(figure, turn, Math.min(1, dt * 6)); tilt(lying); return figure.animate(figure.doing, time); }
    tilt(false);
    if (trek.length) {
      const [a, b] = trek[0], ax = a - figure.position.x, az = b - figure.position.z, long = Math.hypot(ax, az), pace = Math.min(long, dt * 84); if (long > .01) { figure.position.x += ax / long * pace; figure.position.z += az / long * pace; turnTo(figure, Math.atan2(ax, az), Math.min(1, dt * 12)); }
      figure.position.y = heightAt(figure.position.x, figure.position.z); if (long - pace < .01) trek.shift(); return figure.animate('walk', time);
    }
    const go = Math.min(far, dt * 46); figure.position.set(figure.position.x + dx / far * go, figure.position.z > 68 ? -3.5 : 0, figure.position.z + dz / far * go); turnTo(figure, Math.atan2(dx, dz), Math.min(1, dt * 12)); figure.animate('walk', time);
  }
  function stride(dt) {
    const w = walking; w.done = Math.min(w.long, w.done + dt * w.pace);
    if (w.fly) {
      const k = w.done / w.long, e = k * k * (3 - 2 * k), { a, b } = w.legs[0], x = a[0] + (b[0] - a[0]) * e, z = a[1] + (b[1] - a[1]) * e; travel.position.set(x, w.from + (heightAt(...b) + 1 - w.from) * e + Math.sin(e * Math.PI) * 34, z);
      SPOTS.road.at = [x, travel.position.y * .7 + 16, z]; aboard(Math.atan2(b[0] - a[0], b[1] - a[1]));
      if (k === 1) { walking = null; figure.position.set(b[0], heightAt(...b), b[1]); catState.from = catState.to = [b[0] - 9, heightAt(...b), b[1] - 4]; catState.t = 1; cat.visible = petted; w.arrived(); } return;
    } let left = w.done, i = 0;
    while (i < w.legs.length - 1 && left > w.legs[i].long) left -= w.legs[i++].long;
    const { a, b, long } = w.legs[i], k = long ? left / long : 1, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k, face = Math.atan2(b[0] - a[0], b[1] - a[1]);
    let off = face - figure.rotation.y; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2;
    figure.position.set(x, -3.5, z); figure.rotation.y += off * Math.min(1, dt * 12); SPOTS.road.at = [x, 12, z]; figure.position.y = heightAt(x, z);
    // Whoever is near sees the way there too, not only the arrival.
    if (roam) Object.assign(roam, { x, z, turn:figure.rotation.y, moving:true });
    // The cat trots a little behind.
    catState.from = catState.to = [x - Math.sin(figure.rotation.y) * 15, -4, z - Math.cos(figure.rotation.y) * 15]; catState.t = 1; momo.face(figure.rotation.y);
    if (w.done >= w.long) { walking = null; if (here !== 'home') figure.placed = false; w.arrived(); }
  }
  function step(now) { raf = requestAnimationFrame(step); if (now - last < 31) return; draw(Math.min(.1, (now - last) / 1000)); last = now; }
  function run() {
    cancelAnimationFrame(raf);
    // Without pictures a journey would never end, so it is over at once.
    if (walking && (!shown || still?.matches)) { walking.done = walking.long; stride(0); }
    if (!peeking) ahead();
    if (!shown || document.hidden) return; last = performance.now(); draw(0, true); if (!still?.matches) raf = requestAnimationFrame(step);
  }
  addEventListener('resize', run); document.addEventListener('visibilitychange', run); still?.addEventListener?.('change', run);
  function people(on) {
    if (peopled !== on) { peopled = on; furnish(wanted); }
    for (const mesh of [guests, face, things.eyes.glow, things.filby.glow]) mesh.visible = on;
  }
  people(false);
  scene.add(weather.mesh);
  for (const child of scene.children) if (![...sky, gems, frames, cat, weather.mesh].includes(child)) onLayer(child, child === land ? LAND : child === town || child === clouds ? TOWN : 1);

  let inside = null, done = '', wanted = null, set = '', den = '';
  function stands(part) { return part === 'lantern' ? !den || extra(den, part) > 0 : !set || fixed(set, part) > 0; }
  function clean(group) { scene.remove(group); group.traverse(one => { if (one.isMesh) { one.dispose?.(); if (one.material !== shape) one.material.dispose(); } }); }
  function furnish(value) {
    wanted = value; const style = roomOf(value); if (peopled) { style.set = forGuests(style.set); style.den = putExtra(style.den, 'lantern', 1); }
    const key = Object.values(style).join(); if (key === done) return; done = key; set = style.set; if (den.slice(0, LARGE_SPOTS.length) !== style.den.slice(0, LARGE_SPOTS.length)) rest = null; den = style.den;
    for (const [part, meshes] of upon) for (const mesh of meshes) mesh.visible = stands(part);
    things.lamps.lights[2][0].userData.off = !stands('lamp'); things.bubbles.lights[0][0].userData.off = !stands('table'); things.lantern.lights[0][0].userData.off = !stands('lantern');
    if (inside) clean(inside);
    inside = room(style); footing = null; onLayer(inside, 1); scene.add(inside); if (still?.matches && view) draw(0, true);
  }
  furnish(null);

  return {
    furnish,
    // The living room as its owner has done it up, and the pet that lives there if it is a friend's, in what it wears.
    // Its door stands ajar for as long as others can come in.
    host(value, pet, worn, open = false) {
      if (open !== ajar) { ajar = open; if (door) hang(); }
      const style = roomOf(value), old = built.get('parlour');
      if (Object.values(style).join() !== Object.values(hosting).join()) { hosting = style; if (old) { clean(old); built.delete('parlour'); footing = null; } }
      friend.group.visible = Boolean(pet); if (pet) { friend.become(pet); friend.dress(worn || ''); onLayer(friend.group, layerOf('parlour')); }
    },
    show(value) { if (shown === value) return; shown = value; run(); },
    // Goes to a part of the world; aside leaves room for a text.
    go(name) {
      if (!SPOTS[name] || name === 'town' && !roam) return; open(name); const was = spot; spot = name; if (was !== name && name !== 'home') rest = null; if (was !== name && (name === 'map' || was === 'map' && !walking || name === 'home' && abroad)) smoothly(1.5); if (was === 'map' && name === 'home' && figure && !walking) { const [x, y, z, turn] = own(); figure.position.set(x, y, z); figure.rotation.y = turn; } if (was !== name) look3(1, 0, 0);
      const place = GROUNDS[name] || name === 'town' ? name : name === 'map' ? here : 'home';
      if (!walking && (here !== place || was === 'map')) { here = place; seated = false; if (name === 'town') figure && (figure.placed = false); else if (name !== 'map' && !(GROUNDS[name] && was === 'town')) { catState.from = catState.to = this.beside(null); catState.t = 1; momo.face(0); } }
      stand3(); cloud(); settle();
    },
    // By balloon to another place, or back home; a second call hurries here too.
    fly(name) {
      if (walking) { walking.pace *= 6; return walking.promise; }
      look3(1, 0, 0); open('map'); open(name); if (!figure || still?.matches || !shown || name === 'home') { here = name; return Promise.resolve(); }
      const { x, y, z } = travel.position, b = gather(name), long = Math.max(1, Math.hypot(b[0] - x, b[1] - z)); SPOTS.road.at = [x, y * .7 + 16, z]; smoothly(1.3);
      const w = walking = { fly:true, from:y, legs:[{ a:[x, z], b, long }], long, done:0, pace:long / Math.max(2.4, Math.min(3.8, long / 110)) }; figure.visible = true; seated = false; w.promise = new Promise(done => { w.arrived = () => { here = name; done(); }; }); return w.promise;
    },
    // Along the road to another place; the promise is kept on arrival. A second call hurries.
    walk(name) {
      if (walking) { walking.pace *= 6; return walking.promise; }
      look3(1, 0, 0); open('map'); open(name); const points = here === 'town' ? [[roam.x, roam.z], ...ways().path([roam.x, roam.z], front(name))] : route(here, name), legs = points.slice(1).map((b, i) => ({ a:points[i], b, long:Math.hypot(b[0] - points[i][0], b[1] - points[i][1]) })), long = legs.reduce((sum, leg) => sum + leg.long, 0);
      if (!figure || still?.matches || !shown) { here = name; return Promise.resolve(); }
      const w = walking = { legs, long, done:0, pace:Math.max(90, long / 5.5) }; figure.visible = true; seated = false; w.promise = new Promise(done => { w.arrived = () => { here = name; done(); }; }); return w.promise;
    },
    walking:() => Boolean(walking), get gliding() { return Boolean(glide); },
    // Out of the house, or up from a seat, to walk about from there.
    out(seat = null) {
      open('town'); const from = GROUNDS[here] ? seat === null ? gather(here) : seatAt(here, seat).filter((_, i) => i !== 1) : figure && here === 'home' && !aside ? [figure.position.x, figure.position.z + 8] : HOME, [x, z] = ways().near(...from);
      roam = { x, z, turn:figure?.rotation.y || 0, way:[], moving:false, run:false, doing:'' }; lit = undefined; hearth = homelike(x, z);
    },
    // The arrow keys: right and up as they are seen, until they are let go.
    steer(x, y, run) { if (!roam) return; keys[0] = x; keys[1] = y; roam.run = run; if (x || y) { look3(eyeGoal.scale, 0, 0); if (still?.matches) { wander(.2); draw(0, true); } } },
    // Walks to a point of the window, or beside a thing. The way there leads round whatever is in between.
    stroll(to, run = false) {
      if (!roam) return; const point = Array.isArray(to) ? to : (([a, b]) => [(a[0] + b[0]) / 2, b[2] + 4])(boxOf(to));
      rest = null; roam.way = ways().path([roam.x, roam.z], point); roam.run = run; look3(eyeGoal.scale, 0, 0); if (still?.matches && roam.way.length) { [roam.x, roam.z] = roam.way.at(-1); roam.way = []; surroundings(); draw(0, true); }
    },
    // The ground under a point of the window.
    ground(x, y) {
      const area = canvas.getBoundingClientRect(); ray.origin.set((x - area.left) / area.width * 2 - 1, 1 - (y - area.top) / area.height * 2, -1).unproject(camera); ray.direction.set(...dir).negate();
      const k = (-3.5 - ray.origin.y) / ray.direction.y, point = [ray.origin.x + ray.direction.x * k, ray.origin.z + ray.direction.z * k]; return point.every(value => Math.abs(value) < EDGE) ? point : null;
    },
    // Whether the reader on foot has not left the house and its garden, and whether somebody else is in there too.
    get homely() { return spot === 'town' && hearth; }, homelike,
    // The same, whatever is looked at meanwhile, such as the chair beside a text.
    get hearth() { return hearth; },
    at() { return roam && { x:Math.round(roam.x * 10) / 10, z:Math.round(roam.z * 10) / 10, turn:Math.round(roam.turn * 100) / 100, moving:roam.moving }; },
    // To the bed, the desk or the table, or up again with null.
    rest(i) { rest = i === null ? null : restOf(den, i); if (roam && spot === 'town') { roam.way = []; roam.moving = false; } stand3(); if (still?.matches) draw(0, true); }, get resting() { return rest ? rest.i : null; },
    act(status) { if (roam) roam.doing = status === 'book' ? '' : status; },
    // How far the reader is from the edge of a thing.
    far(id, at = roam) { if (!at) return Infinity; const [a, b] = boxOf(id); return Math.hypot(Math.max(a[0] - at.x, 0, at.x - b[0]), Math.max(a[2] - at.z, 0, at.z - b[2])); },
    // Goes to a place by itself, by the road and over the bridges.
    lead(name) { if (!roam) return; rest = null; roam.way = ways().path([roam.x, roam.z], gather(name)); roam.run = true; look3(eyeGoal.scale, 0, 0); if (still?.matches && roam.way.length) { [roam.x, roam.z] = roam.way.at(-1); roam.way = []; surroundings(); draw(0, true); } },
    seatAt(name, seat) { const [x, , z] = seatAt(name, seat); return { x, z, turn:seatTurn(name, seat) }; },
    // Everyone else who is on foot, with whoever goes along with them.
    walkers(list) {
      for (const id of [...others.keys()]) { const one = list.find(one => one.id === id); if (!one || others.get(id).look !== lookOf(one) || others.get(id).kind !== one.pet) forget(id); }
      for (const one of list) {
        if (!others.has(one.id)) {
          const group = buildReader(one.look, one.color || bookColor(one.title), AWAY), pet = one.pet ? createCat(AWAY) : null; group.position.set(one.x, heightAt(one.x, one.z), one.z); group.rotation.y = one.turn;
          if (pet) { pet.become(one.pet); pet.group.position.set(one.x - 9, -4, one.z - 4); scene.add(pet.group); onLayer(pet.group, TOWN); } scene.add(group); onLayer(group, TOWN); others.set(one.id, { group, pet, kind:one.pet, look:lookOf(one) });
        }
        // Someone who comes into a room is seen by whoever reads in it.
        const at = placeAt(one.x, one.z), layer = at ? layerOf(at) : homelike(one.x, one.z) ? 1 : TOWN, it = others.get(one.id); if (it.layer !== layer) { it.layer = layer; onLayer(it.group, layer); if (it.pet) onLayer(it.pet.group, layer); }
        Object.assign(it, { x:one.x, z:one.z, turn:one.turn, status:one.status || 'book' });
      }
      if (still?.matches) draw(0, true);
    },
    // Where the cat sits when the reader has this seat, or has none.
    beside(seat) { if (here === 'home' || here === 'town') return REST; if (seat === null || !SEATS[here]?.[seat]) { const [x, z] = arrival(here); return [x + 13, -4, z]; } const [x, y, z] = seatAt(here, seat); return [x + 9, y < 3 ? -4 : 0, z + 1]; },
    sun(value) { daytime = value; if (!told) { told = true; day = null; } if (still?.matches) draw(0, true); }, // The world opens in the light there is, without a sunrise first.
    weather(name) { if (name === sky3) return; sky3 = name; cloud(); if (still?.matches) draw(0, true); },
    momo:{ dress:momo.dress, become(name) { momo.become(name); onLayer(cat, 0); if (still?.matches) draw(0, true); }, feel:momo.feel, show(value) { petted = value; cat.visible = value; } },
    stand(value) { if (aside === value) return; aside = value; look3(1, 0, 0); stand3(); cloud(); settle(); },
    // The readers in a place, each in their seat with the book they brought.
    seat(name, readers, also = []) {
      const mine = readers.find(reader => reader.mine), before = settled; readers = [[name, readers], ...also].flatMap(([place, list]) => list.map(reader => ({ ...reader, place }))); settled = new Set([name, ...also.map(([place]) => place)]);
      for (const [id, one] of figures) { const reader = readers.find(reader => reader.id === id && reader.place === one.place); if (!reader || one.look !== lookOf(reader)) { clean(one.group); figures.delete(id); if (reader) one.again = true; kept.set(id, one); } }
      for (const reader of readers) {
        const name = reader.place, first = !before?.has(name);
        if (!figures.has(reader.id)) {
          const old = kept.get(reader.id), group = buildReader(reader.look, reader.color || bookColor(reader.title), AWAY, { floor:onFloor(name) }), [x, z] = arrival(name);
          // Whoever was already here is found sitting; whoever comes in walks to the seat.
          if (old?.again) { group.position.copy(old.group.position); group.rotation.y = old.group.rotation.y; } else if (reader.mine && roam && here === name) { group.position.set(roam.x, heightAt(roam.x, roam.z), roam.z); group.rotation.y = roam.turn; } else if (first && !reader.mine) { group.position.set(...seatAt(name, reader.seat)); group.rotation.y = seatTurn(name, reader.seat); } else group.position.set(x, 0, z);
          onLayer(group, layerOf(name)); scene.add(group); figures.set(reader.id, { group, place:name, look:lookOf(reader) });
        }
        Object.assign(figures.get(reader.id), { seat:reader.seat, status:reader.status || 'book', to:reader.to, typing:reader.typing });
      }
      kept.clear();
      const sat = Boolean(mine); if (sat !== Boolean(seated) || sat && mine.seat !== seated.seat) { seated = sat && { seat:mine.seat }; if (here === name) send(this.beside(mine ? mine.seat : null)); }
      stand3(); if (still?.matches) draw(0, true);
    },
    away:() => Boolean(GROUNDS[spot]), cottages:town.homes.map((_, i) => `cottage:${i}`),
    // The reader's own figure, on the log by the house.
    me(look, title) { const key = `${look}${title}`; if (key === dressed) return; const old = figure; if (old) clean(old); dressed = key; figure = buildReader(look, bookColor(title) || '#d9604f', AWAY); shade(figure); figure.rotation.order = 'YXZ'; if (old) { figure.position.copy(old.position); figure.rotation.y = old.rotation.y; figure.placed = old.placed; } onLayer(figure, 1); scene.add(figure); stand3(); if (still?.matches) draw(0, true); },
    mark(ids, plain = [], empty = []) { marked = ids; bare = new Set(plain); low = new Set(empty); if (!ids.includes(pointed)) this.hover(null); },
    hover(id) {
      if ((id || null) === pointed) return; pointed = id || null;
      if (pointed) { const [, b] = boxOf(pointed); near.position.set(b[0] + 8, b[1] * .7 + 6, b[2] + 12); } near.intensity = pointed ? 500 : 0;
      if (still?.matches) draw(0, true);
    },
    // What is under the pointer: the first box a line from it into the world meets.
    pick(x, y) {
      const area = canvas.getBoundingClientRect(), box = new THREE.Box3(), hit = new THREE.Vector3(); let best = Infinity, found = null;
      ray.origin.set((x - area.left) / area.width * 2 - 1, 1 - (y - area.top) / area.height * 2, -1).unproject(camera); ray.direction.set(...dir).negate();
      for (const id of marked) { const [a, b] = boxOf(id); box.min.set(...a).addScalar(-1.5); box.max.set(...b).addScalar(1.5); if (low.has(id)) box.max.y -= 7; if (!ray.intersectBox(box, hit)) continue; const far = hit.distanceTo(ray.origin); if (far < best) { best = far; found = id; } }
      return found;
    },
    // Someone trying clothes on puts the book down and stands in some light.
    pose(name) { if (pose === name) return; pose = name; stand3(); near.position.set(40, 22, 112); near.intensity = pose ? 900 : 0; if (still?.matches) draw(0, true); },
    dock(value) { if (docked === value) return; docked = value; if (still?.matches) draw(0, true); },
    lift(value) { if (lifted === value) return; lifted = value; if (still?.matches) draw(0, true); },
    // Nearer or further by a factor, while what is at this point of the window stays there.
    zoom(factor, x, y) {
      const area = canvas.getBoundingClientRect(); if (!view || !area.width) return;
      const { scale, u, v } = eyeGoal, next = Math.max(.25, Math.min(1.3, scale * factor)), moved = scale - next, home = next > scale && next >= 1 ? .5 : 1; // all the way out, the view comes back to the middle
      look3(next, (u + ((x - area.left) / area.width - view.left) * view.across * moved) * home, (v + (view.rise - (y - area.top) / area.height) * view.across * area.height / area.width * moved) * home);
    },
    pan(dx, dy) { if (!view || !size[0]) return; const unit = view.across * eyeGoal.scale / size[0]; look3(eyeGoal.scale, eyeGoal.u - dx * unit, eyeGoal.v + dy * unit); },
    top(id) { const [a, b] = boxOf(id); return this.where([(a[0] + b[0]) / 2, b[1] + 1, (a[2] + b[2]) / 2]); },
    // Without motion nothing eases, so every change is drawn at once.
    light(id, goal) { const one = things[id]; if (!one) return; one.goal = goal; if (goal > 0) one.met = true; if (still?.matches) draw(0, true); },
    people,
    clear() { for (const one of Object.values(things)) { one.goal = one.level = 0; one.met = false; } for (const star of stars) { scene.remove(star.mesh); star.mesh.material.dispose(); } stars.length = 0; viewGoal = VIEWS.room; this.light('lantern', 1); if (here === 'home') this.cat(); },
    view(name) { viewGoal = VIEWS[name]; if (still?.matches) draw(0, true); },
    gust() { wind = 1.5; },
    // Something was tried out: light flies up from it, or water that falls back.
    spark(id, colors, falls = false) { if (still?.matches) return; const [a, b] = boxOf(id); burst = { t:0, at:[(a[0] + b[0]) / 2, Math.max(4, b[1] * .6), (a[2] + b[2]) / 2], falls }; for (let i = 0; i < SPARKS; i++) sparks.setColorAt(i, tint.set(colors[i % colors.length])); sparks.instanceColor.needsUpdate = true; const place = id.startsWith('sight:') ? id.slice(6) : ''; onLayer(sparks, GROUNDS[place] ? layerOf(place) : id === 'fire' ? 1 : TOWN); sparks.visible = true; },
    greet(i) { const at = roam || figure?.position; if (at) town.greet(i, [at.x, at.z]); },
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
