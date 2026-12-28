// The town round the house: one piece of ground, paved streets, lit cottages, a square with a fountain, bridges to the other islands,
// and a few townsfolk out for a walk.
import { BERTH, GARDEN } from './decor.mjs';
import * as THREE from './vendor/three/three.mjs';
import { cube, scatter, stack as blocks, weathered } from './cubes.mjs';
import { GROUNDS, STREETS, onRing, streetAt } from './grounds.mjs';
import { FIGURE, buildReader } from './people.mjs';

const chance = scatter(41), pick = list => list[Math.floor(chance() * list.length)];
const WOOD = '#7a4a3a', OAK = '#a8683c', CREAM = '#efe4cf', IRON = '#3c3a52', LIT = '#ffd98a', STONE = '#8d86a5';
const GRASS = ['#3f7a5c', '#397253', '#46845f', '#356b52'], ROCK = ['#4a4468', '#544d75', '#413b5e'], COBBLE = ['#8f87a3', '#a59cb8', '#7a728f', '#b0a7bf', '#877d98', '#9b8f9c'];
const LEAVES = ['#4f9a5f', '#3f8458', '#6bb06a', '#2f6e50'], AUTUMN = ['#d98a4a', '#c9703f', '#e0a552', '#b85f3c'], BLOOM = ['#e6a3b8', '#d98aa8', '#f0bccb', '#c97a98'], PETALS = ['#ff9fb4', '#ffd36e', '#fff1dc', '#8fa8f2', '#e9695c'];
const PLAZA = [-92, 96, 23], [MX, MZ, RX, RZ] = [0, 15, 205, 146], HALF = 8;
const round = Math.round;

// Cottages stand where their front, their lit windows and their door face both the street and the reader.
const STYLES = [
  { wall:'#e6d3b1', beam:'#6d4738', roof:['#a8503f', '#9a4638'], door:'#3f6d78' }, { wall:'#b9c9b4', beam:'#efe4cf', roof:['#4a5a86', '#42517a'], door:'#a8503f' },
  { wall:'#d9a88a', beam:'#efe4cf', roof:['#5a4668', '#513e5f'], door:'#5f8f63' }, { wall:'#c4b8d4', beam:'#57506f', roof:['#3f6d78', '#38626c'], door:'#e9b44f' }, { wall:'#ecdcc0', beam:'#8a5f48', roof:['#7a5a3a', '#6e5034'], door:'#7b5ea8' },
];
const ring = (x, side) => MZ + side * RZ * Math.sqrt(Math.max(0, 1 - ((x - MX) / RX) ** 2));
export function plots(shore) {
  const list = [], clear = ([x0, x1, z0, z1]) => {
    for (let x = x0; x <= x1; x += 4) for (let z = z0; z <= z1; z += 4) if (streetAt(x, z) < HALF + 3 || shore(x, z) < 1.02 || Math.hypot(x - PLAZA[0], z - PLAZA[1]) < PLAZA[2] + 3 || Math.hypot(x - BERTH[0], z - BERTH[1]) < 20) return false;
    return !list.some(({ box:[a0, a1, b0, b1] }) => x0 < a1 + 5 && x1 > a0 - 5 && z0 < b1 + 5 && z1 > b0 - 5);
  };
  const add = (x, z, turned) => { const wide = 30 + list.length * 7 % 9, half = wide / 2, deep = 22, box = turned ? [x - deep, x, z - half, z + half] : [x - half, x + half, z - deep, z]; if (clear(box.map(round))) list.push({ x:round(x), z:round(z), wide:round(half) * 2, deep, turned, box:box.map(round), style:STYLES[list.length % STYLES.length], high:24 + list.length * 5 % 7 }); };
  const front = (x, side) => Math.min(...[-19, 0, 19].map(off => ring(x + off, side))) - HALF - 5;
  for (let x = -160; x <= 168; x += 4) add(x, front(x, -1), false);
  for (let z = 60; z >= -40; z -= 4) add(MX - RX * Math.sqrt(1 - ((z - MZ) / RZ) ** 2) - HALF - 5 - ((z - MZ) / RZ) ** 2 * 8, z, true);
  for (let x = -166; x <= -60; x += 4) add(x, front(x, 1), false);
  return list;
}
function cottage(s, { x, z, wide, deep, turned, style:{ wall, beam, roof, door }, high }, index) {
  // u runs along the front, v goes back from it.
  const half = wide / 2, put = (u0, u1, y0, y1, v0, v1, color, lit) => turned ? s.fill(x - v1, x - v0, y0 - 4, y1 - 4, z - u1, z - u0, typeof color === 'function' ? (a, b, c) => color(z - c, b + 4, x - a) : color, lit) : s.fill(x + u0, x + u1, y0 - 4, y1 - 4, z - v1, z - v0, typeof color === 'function' ? (a, b, c) => color(a - x, b + 4, z - c) : color, lit);
  const ends = turned ? -half : half, out = turned ? -1 : 1;
  put(-half - 1, half + 1, 0, 2, -1, deep + 1, () => pick(['#7d7793', '#8d86a5', '#746e8a']));
  put(-half, half, 3, high, 0, deep, (u, y, v) => (Math.abs(u) === half && (v === 0 || v === deep)) || y === high || (index % 2 === 0 && y === 14 && v === 0) ? beam : wall);
  // The roof, in rows of tiles, with the gable filled in.
  const rise = Math.floor(deep / 2) + 2;
  for (let i = 0; i <= rise; i++) { put(-half, half, high + i, high + i, i - 1, deep + 1 - i, wall); for (const v of [i - 3, i - 2, deep + 2 - i, deep + 3 - i]) put(-half - 2, half + 2, high + i, high + i, v, v, u => roof[(Math.floor(u / 3) + i) & 1]); }
  put(-half - 2, half + 2, high + rise + 1, high + rise + 1, rise - 2, rise, roof[1]);
  // The door with its step, and a lamp beside it.
  const at = index % 3 - 1 ? (index % 3 - 1) * 8 : 0;
  put(at - 4, at + 4, 3, 21, -1, -1, beam); put(at - 3, at + 3, 3, 20, -2, -2, (u, y) => y > 15 && Math.abs(u - at) < 2 ? '#ffcf7a' : door); put(at + 2, at + 2, 10, 10, -3, -3, LIT, true); put(at - 5, at + 5, 0, 2, -5, -2, STONE); put(at + 6, at + 7, 15, 18, -2, -1, LIT, true);
  const pane = (u, y, dark) => { put(u - 4, u + 4, y - 1, y + 9, -1, -1, beam); put(u - 3, u + 3, y, y + 8, -2, -2, (a, b) => a === u || b === y + 4 ? beam : dark ? '#46507e' : LIT, !dark); if (!dark) { put(u, u, y, y + 8, -2, -2, beam); put(u - 3, u + 3, y + 4, y + 4, -2, -2, beam); } put(u - 4, u + 4, y - 3, y - 2, -4, -1, WOOD); for (let a = -4; a <= 4; a++) if (chance() > .25) put(u + a, u + a, y - 1, y - 1 + (chance() > .6 ? 1 : 0), -3, -3, chance() > .45 ? pick(PETALS) : pick(LEAVES)); };
  for (const u of at ? [at > 0 ? -half + 7 : half - 7] : [-half + 6, half - 6]) if (Math.abs(u - at) > 8) pane(u, 9, false);
  // A window in the side that can be seen, and a small round one in the gable.
  put(ends, ends, 9, 18, 7, 14, (u, y, v) => y === 9 || y === 18 || v === 7 || v === 14 ? beam : LIT); put(ends + out, ends + out, 10, 17, 8, 13, LIT, true); put(ends + out, ends + out, 13, 13, 8, 13, beam); put(ends + out, ends + out, 10, 17, 10, 11, beam);
  put(ends + out, ends + out, high + 3, high + 6, 9, 12, index % 2 ? LIT : '#46507e', index % 2 === 1);
  put(-half + 5, -half + 9, high + 4, high + rise + 7, 5, 9, () => pick(['#8d5a4c', '#7d4e42', '#99655a'])); put(-half + 4, -half + 10, high + rise + 7, high + rise + 7, 4, 10, '#6d6785');
  // Something of its own by each door: a barrel, a bench, a bicycle of sorts, firewood, a letter box.
  const side = at > 0 ? -half + 5 : half - 4, [a, b] = [side - 3, side + 3];
  if (index % 4 === 0) put(a, b, 0, 7, -8, -4, (u, y) => y === 2 || y === 6 ? IRON : OAK); if (index % 4 === 1) { put(a - 4, b, 4, 4, -8, -4, OAK); put(a - 4, b, 5, 9, -4, -4, OAK); for (const u of [a - 3, b - 1]) put(u, u, 0, 3, -7, -5, IRON); }
  if (index % 4 === 2) for (let i = 0; i < 4; i++) put(a - 2 + i, b - i, i * 2, i * 2 + 1, -7, -4, u => u % 3 ? OAK : '#dba768'); if (index % 4 === 3) { put(side, side, 0, 8, -8, -8, WOOD); put(side - 2, side + 2, 9, 12, -9, -6, '#d9604f'); put(side + 3, side + 3, 11, 13, -7, -7, LIT); }
}
const ball = (s, x, y, z, r, colors) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const d = Math.hypot(a, b * 1.15, c); if (d <= r && d > r - 1.7 && chance() > .12) s.set(x + a, y + b, z + c, colors[Math.min(colors.length - 1, Math.floor((r - b) / (2 * r + 1) * colors.length + chance() * .9))]); } };
const tree = (s, x, z, tall, colors) => { s.fill(x, x + 1, -4, tall - 5, z, z + 1, '#5a3a2e'); ball(s, x, tall, z, 7, colors); ball(s, x + 4, tall - 4, z + 3, 5, colors); };
const lampPost = (s, x, z) => s.fill(x - 1, x + 1, -4, -3, z - 1, z + 1, IRON).fill(x, x, -2, 19, z, z, IRON).fill(x - 1, x + 1, 6, 6, z - 1, z + 1, IRON).fill(x - 2, x + 2, 20, 20, z - 2, z + 2, IRON).fill(x - 1, x + 1, 21, 25, z - 1, z + 1, LIT, true).fill(x - 2, x + 2, 26, 26, z - 2, z + 2, IRON).fill(x - 1, x + 1, 27, 27, z - 1, z + 1, IRON).set(x, 28, z, IRON);

// Clouds are blue by night, white by day, and warm while the sun is low.
const DUSKY = new THREE.Color('#343a6b'), WHITE = new THREE.Color('#8fa3c8'), ROSY = new THREE.Color('#a0606a');
const shining = meshes => (day, gold) => { for (const { material } of meshes) { material.emissive.copy(DUSKY).lerp(WHITE, day).lerp(ROSY, gold * .45); material.color.setScalar(1 + day * .35); } };
// Every island rests on a bank of cloud, so nothing hangs in the air. Two layers drift past each other.
// The ring of cloud around the garden at home. `wide` is how far it has drifted, as a share of the garden's own size.
export function buildMist() {
  const mesh = new THREE.Group(), puffs = [], low = new THREE.Color('#4c5088'), high = new THREE.Color('#c3c7ea'), matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (let i = 0; i < 44; i++) {
    const turn = (i + chance() * .6) / 44 * Math.PI * 2, r = 15 + chance() * 11, out = 1.03 + chance() * .1, cells = [];
    for (let x = -r; x <= r; x += 4) for (let z = -r; z <= r; z += 4) { const far = Math.hypot(x, z) / r; if (far <= 1) cells.push([x, z, 4 + Math.round(Math.sqrt(1 - far * far) * r * .16) * 4]); }
    const puff = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial({ emissive:'#343a6b' }), cells.length);
    cells.forEach(([x, z, tall], n) => { puff.setMatrixAt(n, matrix.makeScale(4, tall, 4).setPosition(x, tall / 2, z)); puff.setColorAt(n, color.copy(low).lerp(high, Math.min(1, tall / 22))); });
    puff.userData = { x:Math.cos(turn) * GARDEN.rx * out, z:Math.sin(turn) * GARDEN.rz * out, y:-27 - chance() * 5, beat:chance() * 9 }; mesh.add(puff); puffs.push(puff);
  }
  let wide = 1, open = 0;
  function place(time) { for (const puff of puffs) { const { x, z, y, beat } = puff.userData; puff.position.set(GARDEN.x + x * wide + Math.sin(time * .3 + beat) * 2, y + Math.sin(open * Math.PI) * 24 + Math.sin(time * .5 + beat) - Math.max(0, open - .75) * 160, GARDEN.z + z * wide); } }
  let last = 0;
  place(0);
  return Object.assign(mesh, {
    shine:shining(puffs),
    part(to, share) { wide = to; open = share; mesh.visible = share < 1; const size = to ** .85; for (const puff of puffs) puff.scale.setScalar(size); place(last); },
    animate(time) { last = time; if (mesh.visible) place(time); },
  });
}
export function buildClouds() {
  const root = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color(), low = new THREE.Color('#4c5088'), high = new THREE.Color('#c3c7ea'), islands = [[MX, MZ, RX + 42, RZ + 42], ...Object.entries(GROUNDS).filter(([name]) => name !== 'library').map(([, { at:[x, z], sea }]) => [x, z, sea ? 100 : 84, sea ? 78 : 66])];
  for (const layer of [0, 1]) {
    const heads = [], cells = new Map();
    for (const [x, z, a, b] of islands) { const n = Math.round((a + b) / 7); for (let i = 0; i < n; i++) { const turn = (i + chance() * .7) / n * Math.PI * 2, out = layer ? 1.02 + chance() * .28 : .9 + chance() * .2, r = (layer ? 13 : 17) + chance() * 15; heads.push([x + Math.cos(turn) * (a * out + layer * 8), z + Math.sin(turn) * (b * out + layer * 8), r, (layer ? -40 : -33) - chance() * 6]); } }
    for (const [x, z, r, y] of heads) for (let cx = Math.ceil((x - r) / 4); cx * 4 <= x + r; cx++) for (let cz = Math.ceil((z - r) / 4); cz * 4 <= z + r; cz++) { const far = Math.hypot(cx * 4 - x, cz * 4 - z) / r; if (far > 1) continue; const swell = Math.round(Math.sqrt(1 - far * far) * r * .58), key = `${cx},${cz}`, old = cells.get(key); cells.set(key, old ? [Math.max(old[0], y + swell), Math.min(old[1], y - swell * .5 - 2)] : [y + swell, y - swell * .5 - 2]); }
    const mesh = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial({ emissive:'#343a6b' }), cells.size); let i = 0;
    for (const [key, [top, foot]] of cells) { const [x, z] = key.split(',').map(Number); mesh.setMatrixAt(i, matrix.makeScale(4, top - foot, 4).setPosition(x * 4, (top + foot) / 2, z * 4)); mesh.setColorAt(i++, color.copy(low).lerp(high, Math.max(0, Math.min(1, (top + 46) / 30)))); }
    root.add(mesh);
  }
  return Object.assign(root, { shine:shining(root.children), animate(time) { root.children.forEach((mesh, i) => mesh.position.set(Math.sin(time * (i ? .05 : .035) + i * 2) * 7, Math.sin(time * .3 + i * 2) * .8, Math.cos(time * .04 + i) * 3)); } });
}

// Straight on from the front of the house nothing stands in the way as far as the road.
export const doorway = (x, z) => z > 90 && z < 165 && Math.abs(x - 31 - (z - 98) * Math.tan(.52)) < 13;
export function buildTown(away, shore) {
  const root = new THREE.Group(), s = blocks(chance), homes = plots(shore), lights = [], color = new THREE.Color(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  const [px, pz, pr] = PLAZA, inTown = (x, z) => Math.hypot((x - MX) / (RX + 42), (z - MZ) / (RZ + 42)), taken = (x, z, room) => homes.some(({ box:[x0, x1, z0, z1] }) => x > x0 - room && x < x1 + room && z > z0 - room && z < z1 + room);
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + .06, [x, z] = onRing(a), out = i % 2 ? 1 : -1, nx = Math.cos(a) / RX, nz = Math.sin(a) / RZ, long = Math.hypot(nx, nz), lx = round(x + nx / long * out * (HALF + 3)), lz = round(z + nz / long * out * (HALF + 3)); if (streetAt(lx, lz) > HALF + 1 && !taken(lx, lz, 5) && shore(lx, lz) > 1) { lampPost(s, lx, lz); lights.push([lx, lz, 1]); } }
  homes.forEach((home, i) => { cottage(s, home, i); lights.push(home.turned ? [home.x + 6, home.z, .7] : [home.x, home.z + 6, .7]); });

  // The square: a fountain, benches, a tree hung with lights, and a cart of flowers.
  for (let a = 0; a < 48; a++) { const x = round(px + Math.cos(a * .131) * 9), z = round(pz + Math.sin(a * .131) * 9); s.fill(x, x + 1, -4, 0, z, z + 1, '#a59bb5'); }
  s.fill(px - 8, px + 8, -3, -2, pz - 8, pz + 8, (x, y, z) => Math.hypot(x - px, z - pz) > 8.2 ? null : pick(['#5fa8c4', '#6fb6cf', '#4f97b6'])).fill(px - 1, px + 1, -3, 7, pz - 1, pz + 1, '#b3a9c2').fill(px - 4, px + 4, 8, 8, pz - 4, pz + 4, (x, y, z) => Math.hypot(x - px, z - pz) > 4.3 ? null : '#b3a9c2').fill(px - 3, px + 3, 9, 9, pz - 3, pz + 3, (x, y, z) => Math.hypot(x - px, z - pz) > 3.3 ? null : '#7fc2d8').fill(px, px, 9, 13, pz, pz, '#b3a9c2');
  for (const [x, z] of [[px + 14, pz - 12], [px - 14, pz - 12]]) s.fill(x - 6, x + 6, 0, 1, z, z + 4, OAK).fill(x - 6, x + 6, 3, 7, z - 1, z - 1, OAK).fill(x - 5, x - 5, -4, -1, z, z + 3, IRON).fill(x + 5, x + 5, -4, -1, z, z + 3, IRON);
  tree(s, px - 1, pz - 20, 20, LEAVES); for (let i = 0; i < 16; i++) s.set(round(px + Math.cos(i * 2.4) * 8), 14 + i % 9, round(pz - 19 + Math.sin(i * 2.4) * 8), pick([LIT, '#ff9f8a', '#9fe0c8']), true);
  const [cx, cz] = [px + 17, pz + 9]; s.fill(cx - 6, cx + 6, 0, 3, cz - 3, cz + 3, OAK).fill(cx - 5, cx - 3, -4, -1, cz + 4, cz + 4, IRON).fill(cx + 3, cx + 5, -4, -1, cz + 4, cz + 4, IRON); for (let x = -6; x <= 6; x++) for (let z = -3; z <= 3; z++) s.fill(cx + x, cx + x, 4, 4 + Math.floor(chance() * 3), cz + z, cz + z, chance() > .5 ? pick(PETALS) : pick(LEAVES));
  lights.push([px, pz, 1.1]);
  // Where the balloon is tied up: a round of boards, pegs, and a small sign.
  const [bx, bz] = BERTH; s.fill(bx - 13, bx + 13, -4, -4, bz - 13, bz + 13, (x, y, z) => Math.hypot(x - bx, z - bz) > 13 ? null : Math.floor(z / 3) % 2 ? OAK : '#8f5a38'); for (const [x, z] of [[bx - 12, bz], [bx + 12, bz], [bx, bz + 12], [bx, bz - 12]]) s.fill(x, x, -3, 1, z, z, WOOD); lights.push([bx, bz + 5, .8]);

  // Trees and bushes where nothing else stands, low ones on the near side so they hide nothing.
  const rooted = [];
  for (let i = 0; i < 900 && rooted.length < 60; i++) {
    const x = round((chance() * 2 - 1) * (RX + 38)), z = round(MZ + (chance() * 2 - 1) * (RZ + 38)), low = z > 70 && x > -60 || Math.hypot(x - BERTH[0], z - BERTH[1]) < 45; if (inTown(x, z) > .95 || streetAt(x, z) < HALF + (low ? 5 : 10) || shore(x, z) < (low ? 1.04 : 1.12) || taken(x, z, 8) || Math.hypot(x - px, z - pz) < pr + 6 || Math.hypot(x - BERTH[0], z - BERTH[1]) < 20 || doorway(x, z) || lights.some(([a, b]) => Math.hypot(x - a, z - b) < 7) || rooted.some(([a, b]) => Math.hypot(x - a, z - b) < (low ? 15 : 17))) continue;
    rooted.push([x, z]); if (low) { ball(s, x, -2, z, 3 + i % 2, LEAVES); for (let k = 0; k < 4; k++) s.set(x + round(chance() * 5) - 2, 1, z + round(chance() * 5) - 2, pick(PETALS)); } else tree(s, x, z, 13 + i % 8, i % 5 === 0 ? BLOOM : i % 4 === 0 ? AUTUMN : LEAVES);
  }
  for (let i = 0; i < 420; i++) { const x = round((chance() * 2 - 1) * (RX + 36)), z = round(MZ + (chance() * 2 - 1) * (RZ + 36)); if (inTown(x, z) > .97 || streetAt(x, z) < HALF + 3 || shore(x, z) < 1 || taken(x, z, 2) || Math.hypot(x - px, z - pz) < pr) continue; s.fill(x, x, -4, -3 + (i & 1), z, z, '#5aa172'); if (i % 3 === 0) s.set(x, -1, z, pick(PETALS)); }
  root.add(s.build(true, away, true)); root.userData.solid = s.solid(0, 3);

  // Lamplight lies on the ground round every lamp; it is painted in, so it costs nothing.
  const lamplit = (x, z, hex) => { let k = 0; for (const [a, b, power] of lights) k = Math.max(k, power * Math.max(0, 1 - Math.hypot(x - a, z - b) / 34) ** 1.6); color.set(hex).multiplyScalar(.92 + chance() * .14); color.r *= 1 + k * 2.4; color.g *= 1 + k * 1.45; color.b *= 1 + k * .35; return color; };
  const slabs = (list, shadow) => { const mesh = new THREE.InstancedMesh(cube, weathered(new THREE.MeshLambertMaterial()), list.length); list.forEach(([x, y, z, w, h, d, angle, hex], i) => { mesh.setMatrixAt(i, matrix.compose(at.set(x, y, z), turn.setFromAxisAngle(UP, angle), size.set(w, h, d))); mesh.setColorAt(i, lamplit(x, z, hex)); }); mesh.receiveShadow = true; mesh.castShadow = Boolean(shadow); root.add(mesh); };
  const land = [], stones = [], wood = [];
  for (let x = -252; x <= 252; x += 4) for (let z = -176; z <= 208; z += 4) {
    const d = inTown(x, z) + chance() * .025; if (d > 1 || shore(x, z) < .93) continue;
    land.push([x, -5.75, z, 4, 3, 4, 0, pick(GRASS)]); if (d > .8) { const deep = 8 + (1 - d) * 190 * (.75 + chance() * .4); land.push([x, -7.25 - deep / 2, z, 4, deep, 4, 0, pick(ROCK)]); }
  }
  // Setts laid across the street in courses, a kerb along both sides.
  const course = (x, z, angle, half, i, kerb) => { const nx = Math.cos(angle), nz = -Math.sin(angle), n = Math.round(half * 2 / 4); for (let k = 0; k < n; k++) { const off = -half + 2 + k * 4 + (i % 2 ? 1 : -1); stones.push([x + nx * off, -4.15 + chance() * .4, z + nz * off, 2.9 + chance() * .5, 1.2, 3.1, angle, pick(COBBLE)]); } if (kerb) for (const side of [-1, 1]) stones.push([x + nx * side * (half + 1.6), -3.7, z + nz * side * (half + 1.6), 1.8, 1.6, 3.6, angle, '#bdb4c9']); };
  let i = 0; for (const { a, b, kind } of STREETS) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), angle = Math.atan2(b[0] - a[0], b[1] - a[1]);
    for (let d = 2; d < long; d += 3.8, i++) {
      const x = a[0] + (b[0] - a[0]) * d / long, z = a[1] + (b[1] - a[1]) * d / long, nx = Math.cos(angle), nz = -Math.sin(angle);
      if (kind === 'way' && inTown(x, z) > .985) {
        // Off the edge of the town the street goes on as a bridge.
        wood.push([x, -4.4, z, 15, 1.2, 3.3, angle, i % 2 ? '#a8683c' : '#96603a']); for (const side of [-1, 1]) { wood.push([x + nx * side * 7, 1.5, z + nz * side * 7, 1.2, 1.2, 3.9, angle, '#8f5a38']); if (i % 3 === 0) wood.push([x + nx * side * 7, -2, z + nz * side * 7, 1.8, 9, 1.8, angle, WOOD]); }
      } else if (kind === 'way' && streetAt(x, z, 'ring') < HALF + 2) continue; else course(x, z, angle, kind === 'path' ? 4 : kind === 'way' ? 6 : HALF, i, kind === 'way');
    }
  }
  // The ring's kerb is left open where another street comes in.
  for (let a = 0; a < Math.PI * 2; a += .0205) { const [x, z] = onRing(a), nx = Math.cos(a) / RX, nz = Math.sin(a) / RZ, far = Math.hypot(nx, nz); for (const side of [-1, 1]) { const kx = x + nx / far * side * (HALF + 1.6), kz = z + nz / far * side * (HALF + 1.6); if (streetAt(kx, kz, 'way') > 8 && Math.hypot(kx - px, kz - pz) > pr) stones.push([kx, -3.7, kz, 1.8, 1.6, 3.6, Math.atan2(-Math.sin(a) * RX, Math.cos(a) * RZ), '#bdb4c9']); } }
  for (let x = -pr; x <= pr; x += 3.9) for (let z = -pr; z <= pr + 24; z += 3.9) { const far = Math.hypot(x, z); if (far < 8 || far > pr && (Math.abs(x) > 9 || z < 0) || streetAt(px + x, pz + z) < HALF - 1) continue; stones.push([px + x, -4, pz + z, 3.5, 1.2, 3.5, 0, Math.floor(far / 5) % 2 ? '#a99fb8' : '#8a82a0']); }
  slabs(land); slabs(stones); slabs(wood, true);

  // Smoke from the chimneys, water in the fountain, and people out for a walk.
  const puffs = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial({ color:'#a9a4c4', transparent:true, opacity:.55 }), homes.length * 4), drops = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color:'#a9dcf0' }), 24); puffs.frustumCulled = drops.frustumCulled = false; root.add(puffs, drops);
  const folk = ['022100', '731602', '154310', '415520', '260435'].map((look, i) => { const one = buildReader(look, i % 2 ? '#d9604f' : null, away); one.scale.setScalar(FIGURE * .95); root.add(one); return { one, from:i * 1.31 + .4, way:i % 2 ? 1 : -1, pace:.036 + i * .004, pause:i * 9, until:0, to:null }; }); let clock = 0;
  function animate(time) {
    homes.forEach(({ x, z, wide, turned, high }, i) => { for (let k = 0; k < 4; k++) { const t = (time * .16 + k / 4 + i * .13) % 1, u = -wide / 2 + 7, sway = Math.sin(t * 5 + i) * 1.5 + t * 6, scale = i % 3 === 1 ? 0 : 1.2 + t * 3.2 * (1 - t * .5); puffs.setMatrixAt(i * 4 + k, matrix.makeScale(scale, scale, scale).setPosition((turned ? x - 7 : x + u) + sway, high + 17 + t * 24, turned ? z - u : z - 7)); } }); puffs.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < 24; k++) { const t = (time * .8 + k / 24 * 3) % 1, a = k * .785, r = 1 + t * 6; drops.setMatrixAt(k, matrix.makeScale(.9, .9, .9).setPosition(px + Math.cos(a) * r, 13 + t * 7 - t * t * 23, pz + Math.sin(a) * r)); } drops.instanceMatrix.needsUpdate = true;
    const passed = Math.max(0, time - clock); clock = time;
    for (const it of folk) {
      // Spoken to, one stops and turns round, and goes on later from the same step.
      if (time < it.until) { it.pause -= passed; it.one.rotation.y = Math.atan2(it.to[0] - it.one.position.x, it.to[1] - it.one.position.z); it.one.animate('wave', time); continue; }
      const { one, from, way, pace, pause } = it;
      // Each walks a while, stops to look about, and goes on.
      const t = time + pause, gone = Math.floor(t / 26) * 20 + Math.min(20, t % 26), a = from + way * gone * pace, [x, z] = onRing(a), nx = Math.cos(a) / RX, nz = Math.sin(a) / RZ, far = Math.hypot(nx, nz);
      one.position.set(x + nx / far * way * 4, -3.5, z + nz / far * way * 4); one.rotation.y = Math.atan2(-Math.sin(a) * RX * way, Math.cos(a) * RZ * way); one.animate(t % 26 < 20 ? 'walk' : 'stand', time);
    }
  }
  animate(0); return Object.assign(root, { animate, homes, folk:folk.map(({ one }) => one), greet(i, to) { folk[i].until = clock + 7; folk[i].to = to; } });
}
