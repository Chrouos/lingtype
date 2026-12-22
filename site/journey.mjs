// The reading train: a small world stacked from cubes, lit in three dimensions and
// shown in coarse pixels. The train runs while the reader types and coasts to a stop after.
import * as THREE from './vendor/three/three.mjs';
import { cube, scatter, stack as blocks } from './cubes.mjs';

const chance = scatter(7), stack = () => blocks(chance);
const TEAL = '#2f7f86', DEEP = '#22626b', CREAM = '#f1dfb8', COPPER = '#d0804f', IRON = '#3c3a52', DARK = '#29283d';
const BOOKS = ['#d9604f', '#e9b44f', '#5b86c4', '#7fae6a', '#a27bc0', '#f0dcb4', '#c97a4a'];

// A passenger in a window: head and shoulders with an open book, facing the way the train goes.
function passenger(s, x, y, { skin, hair, top, bun, scarf, cap }) {
  const z = 4;
  s.fill(x, x + 5, y, y + 3, z, z + 3, top, true).fill(x + 1, x + 4, y + 4, y + 8, z, z + 3, skin, true);
  s.fill(x, x + 4, y + 8, y + 9, z, z + 3, hair, true).fill(x, x + 1, y + 5, y + 8, z, z + 3, hair, true);
  if (bun) s.fill(x - 1, x, y + 9, y + 11, z + 1, z + 3, hair, true);
  if (cap) s.fill(x, x + 5, y + 9, y + 10, z, z + 3, cap, true).fill(x + 5, x + 6, y + 9, y + 9, z, z + 3, cap, true);
  if (scarf) s.fill(x, x + 5, y + 3, y + 4, z, z + 3, scarf, true);
  s.set(x + 4, y + 6, z + 3, '#3a2730', true).set(x + 3, y + 5, z + 3, '#f29a86', true);
  s.fill(x + 6, x + 7, y + 1, y + 1, z + 2, z + 3, skin, true).fill(x + 8, x + 8, y + 1, y + 5, z, z + 3, '#fff6de', true).fill(x + 9, x + 9, y + 1, y + 5, z, z + 3, '#b9504a', true);
}
function cat(s, x, y) {
  const z = 4, fur = '#33303f', white = '#fff3e0';
  s.fill(x, x + 4, y, y + 3, z, z + 2, fur, true).fill(x + 3, x + 7, y + 3, y + 6, z, z + 3, fur, true).fill(x + 3, x + 3, y + 7, y + 7, z, z + 3, fur, true).fill(x + 7, x + 7, y + 7, y + 7, z, z + 3, fur, true);
  s.fill(x + 5, x + 7, y + 3, y + 3, z + 3, z + 3, white, true).set(x + 4, y + 5, z + 3, '#cdea6e', true).set(x + 6, y + 5, z + 3, '#cdea6e', true).fill(x + 3, x + 5, y, y + 1, z, z + 2, white, true).fill(x - 2, x - 1, y, y, z, z + 1, fur, true).fill(x - 2, x - 2, y + 1, y + 4, z, z + 1, fur, true);
}
function carriage(inside) {
  const s = stack(), L = 58;
  s.fill(0, L, 6, 7, -8, 8, IRON).fill(0, L, 8, 27, -8, 8, (x, y) => y < 9 || y > 25 ? CREAM : y < 14 ? TEAL : DEEP);
  s.fill(-1, L + 1, 28, 28, -9, 9, CREAM).fill(0, L, 29, 30, -8, 8, DEEP).fill(1, L - 1, 31, 31, -7, 7, DEEP).fill(3, L - 3, 32, 32, -5, 5, TEAL);
  for (const x of [14, 42]) s.fill(x, x + 3, 33, 34, -1, 2, COPPER);
  for (const x0 of [3, 21, 39]) {
    s.fill(x0, x0 + 16, 12, 25, 8, 8, CREAM).fill(x0 + 1, x0 + 15, 13, 24, -7, 8, null);
    for (const [x, y] of [[x0 + 1, 24], [x0 + 15, 24]]) s.set(x, y, 8, CREAM);
    s.fill(x0 + 1, x0 + 15, 12, 12, -7, 8, '#a8683c', true).fill(x0 + 1, x0 + 15, 13, 24, -7, -7, '#e39a4a', true);
    // Two shelves of books against the far wall.
    for (const y of [13, 19]) { s.fill(x0 + 1, x0 + 15, y - 1, y - 1, -6, -5, '#a8683c', true); for (let x = x0 + 1; x <= x0 + 15; x++) if (chance() > .12) s.fill(x, x, y, y + 2 + Math.floor(chance() * 2.6), -6, -5, BOOKS[Math.floor(chance() * 7)], true); }
    s.fill(x0 + 7, x0 + 9, 23, 24, 0, 2, '#fff2b8', true);
  }
  for (const x of [7, 25, 43]) s.fill(x, x + 9, 10, 10, 8, 8, CREAM);
  inside(s); s.fill(L + 1, L + 5, 7, 8, -1, 1, DARK);
  return s.build();
}
function engine() {
  const s = stack();
  s.fill(0, 50, 6, 8, -7, 7, IRON).fill(0, 50, 9, 9, -8, 8, CREAM).fill(0, 16, 10, 28, -8, 8, (x, y) => y < 15 ? TEAL : DEEP).fill(-2, 18, 29, 29, -9, 9, CREAM).fill(-1, 17, 30, 31, -8, 8, DEEP).fill(2, 14, 32, 32, -6, 6, TEAL);
  s.fill(4, 12, 17, 25, 8, 8, CREAM).fill(5, 11, 18, 24, 8, 8, '#ffcf73', true).fill(8, 8, 18, 24, 8, 8, CREAM);
  for (let x = 17; x <= 48; x++) for (let y = -7; y <= 7; y++) for (let z = -7; z <= 7; z++) if (y * y + z * z <= 52) s.set(x, 18 + y, z, x === 24 || x === 36 ? CREAM : x > 46 ? IRON : TEAL);
  s.fill(26, 31, 25, 28, -2, 3, COPPER).fill(27, 30, 29, 29, -1, 2, COPPER).fill(40, 44, 25, 32, -2, 2, DARK).fill(39, 45, 33, 34, -3, 3, COPPER);
  s.fill(49, 50, 16, 20, -2, 2, COPPER).fill(51, 51, 17, 19, -1, 1, '#fff2b8', true).fill(20, 44, 12, 12, 8, 8, COPPER);
  for (let i = 0; i < 6; i++) s.fill(50 + i, 50 + i, 3, 8 - i, -6, 6, i % 2 ? COPPER : IRON);
  return s.build();
}
function wheel(r) {
  const s = stack();
  for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) { const d = Math.hypot(x, y); if (d <= r + .3) if (d > r - 1.5) s.set(x, y, 0, '#8b8aa6'); else if (d < 1.6) s.set(x, y, 0, COPPER); else if (Math.abs(x) < .6 || Math.abs(y) < .6) s.set(x, y, 0, '#6a6887'); }
  return s.build();
}

// One stretch of country, which follows itself without a seam.
const LONG = 384, STEP = 3;
const wave = (x, n, shift) => Math.sin(x / LONG * Math.PI * 2 * n + shift);
const heightAt = (x, z) => z > -16 ? 0 : Math.max(0, Math.min(1, (-16 - z) / 60)) * (7 + wave(x, 2, 1) * 4 + wave(x, 5, z * .05) * 2 + wave(x, 3, 4 + z * .03) * 3) + Math.max(0, (-70 - z) / 60) * (7 + wave(x, 3, 2) * 6);
function country() {
  const ground = [], group = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (let x = 0; x < LONG; x += STEP) for (let z = -132; z <= 45; z += STEP) {
    const lake = z < -26 && z > -58 && wave(x, 1, 0) + wave(x, 3, 1) * .25 > .5, h = lake ? .6 : Math.round(heightAt(x, z) / 1.5) * 1.5 + 1, near = Math.abs(z) < 11;
    ground.push([x, z, h, near ? '#6d6785' : lake ? (chance() > .93 ? '#8fb4e2' : '#3f62a6') : ['#4f8f6b', '#478564', '#589a70', '#43805f'][Math.floor(chance() * 4)]]);
  }
  const mesh = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), ground.length);
  ground.forEach(([x, z, h, hex], i) => { matrix.makeScale(STEP, h + 9, STEP).setPosition(x, (h - 9) / 2, z); mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color.set(hex).multiplyScalar(.95 + chance() * .1)); });
  mesh.receiveShadow = mesh.castShadow = true; group.add(mesh);
  const s = stack(), top = (x, z) => Math.round(Math.round(heightAt(x, z) / 1.5) * 1.5 + 1);
  s.fill(0, LONG - 1, 3, 3, 4, 5, '#c9c6dc').fill(0, LONG - 1, 3, 3, -5, -4, '#c9c6dc');
  for (let x = 0; x < LONG; x += 6) s.fill(x, x + 2, 2, 2, -8, 8, '#8a5a44');
  const pine = (x, y, z, h) => { s.fill(x, x + 1, y, y + 3, z, z + 1, '#6d4738'); for (let i = 0; i < h; i++) { const r = Math.round((h - i) / h * 5.5 - (i % 4) * .55); s.fill(x - r, x + 1 + r, y + 3 + i, y + 3 + i, z - r, z + 1 + r, (a, b, c) => Math.abs(a - x - .5) + Math.abs(c - z - .5) > r * 1.5 + 1 ? null : i > h - 3 ? '#5aa583' : ['#2f6f5c', '#37795f', '#2a6555'][Math.floor(chance() * 3)]); } };
  for (let i = 0; i < 58; i++) { const x = 6 + Math.floor(chance() * (LONG - 14)), z = -24 - Math.floor(chance() * 88); if (!(z < -22 && z > -62 && wave(x, 1, 0) + wave(x, 3, 1) * .25 > .4)) pine(x, top(x, z), z, 10 + Math.floor(chance() * 9)); }
  for (let i = 0; i < 90; i++) { const x = Math.floor(chance() * LONG), z = chance() > .4 ? 14 + Math.floor(chance() * 28) : -13 - Math.floor(chance() * 6), y = top(x, z), bloom = ['#ff9fb4', '#ffd36e', '#fff1dc', '#b9a2f2'][Math.floor(chance() * 4)]; s.fill(x, x, y, y + 1 + Math.floor(chance() * 2), z, z, '#6fb57d'); if (i % 3 === 0) s.set(x, y + 3, z, bloom); }
  const house = (x, z, wall, roof) => { const y = Math.max(...[-6, 0, 6].flatMap(b => [0, 8, 15].map(a => top(x + a, z + b)))); s.fill(x - 1, x + 16, y - 8, y - 1, z - 6, z + 7, '#7d7793').fill(x, x + 15, y, y + 10, z - 5, z + 5, wall); for (let i = 0; i < 7; i++) s.fill(x - 1, x + 16, y + 11 + i, y + 11 + i, z - 6 + i, z + 6 - i, roof); s.fill(x + 2, x + 5, y + 4, y + 7, z + 5, z + 5, '#ffd07a', true).fill(x + 10, x + 13, y + 4, y + 7, z + 5, z + 5, '#ffd07a', true).fill(x + 7, x + 8, y, y + 6, z + 5, z + 5, '#7a4a3a').fill(x + 11, x + 13, y + 14, y + 20, z - 3, z - 1, '#8d86a5'); };
  house(228, -36, '#e8d3b5', '#b0564f'); house(262, -54, '#cfd6de', '#5b6fa8'); house(338, -40, '#e6c9a8', '#6f8a5a');
  // A platform with a lamp, where chapters will stop.
  s.fill(292, 332, 1, 5, -22, -13, '#a59bb5').fill(292, 332, 6, 6, -22, -12, '#d8cdbb');
  for (const x of [296, 328]) s.fill(x, x, 7, 21, -18, -18, DARK).fill(x - 1, x + 1, 22, 25, -19, -17, '#ffe39a', true).fill(x - 2, x + 2, 26, 26, -20, -16, DARK);
  s.fill(306, 318, 9, 10, -18, -15, '#a86f4a').fill(306, 318, 11, 15, -19, -19, '#a86f4a').fill(307, 307, 7, 8, -17, -16, DARK).fill(317, 317, 7, 8, -17, -16, DARK);
  group.add(s.build()); return group;
}

export function createJourney(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), still = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)');
  scene.fog = new THREE.Fog('#2b2c5c', 300, 480);
  const moon = new THREE.DirectionalLight('#b8c4ff', 1.9); moon.position.set(-70, 120, 95); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.normalBias = .7;
  Object.assign(moon.shadow.camera, { left:-190, right:190, top:120, bottom:-120, near:10, far:420 });
  scene.add(new THREE.HemisphereLight('#a9b4f5', '#4a4468', 1.75), moon);
  const lands = [country()]; lands.push(lands[0].clone()); scene.add(...lands);
  const train = new THREE.Group(), wheels = [];
  const first = carriage(s => { cat(s, 27, 13); passenger(s, 43, 13, { skin:'#f3bd92', hair:'#8d4f34', top:'#d9604f', cap:'#e9b44f' }); });
  const second = carriage(s => { passenger(s, 6, 13, { skin:'#f7cfa8', hair:'#4a2f33', top:'#5f8f63', bun:true, scarf:'#e9b44f' }); passenger(s, 42, 13, { skin:'#b87a52', hair:'#2f2530', top:'#5b86c4' }); });
  const front = engine(); first.position.x = -92; second.position.x = -28; front.position.x = 37; train.add(first, second, front);
  const small = wheel(4), big = wheel(5);
  for (const [from, list, model, y] of [[-92, [8, 17, 41, 50], small, 7], [-28, [8, 17, 41, 50], small, 7], [37, [7, 20, 33], big, 8], [37, [44], small, 7]]) for (const x of list) { const one = model.clone(); one.position.set(from + x, y, 9); wheels.push(one); train.add(one); }
  // The windows' light on the ground beside the train, and the engine's lamp ahead of it.
  for (const [x, z, power] of [[-64, 22, 520], [0, 22, 520], [104, 10, 900]]) { const lamp = new THREE.PointLight('#ffb55e', power, 90, 1.7); lamp.position.set(x, 13, z); train.add(lamp); }
  scene.add(train);
  const puffs = Array.from({ length:12 }, () => { const mesh = new THREE.Mesh(cube, new THREE.MeshLambertMaterial({ color:'#f3efff', transparent:true, opacity:0 })); mesh.visible = false; scene.add(mesh); return { mesh, age:9 }; });
  let speed = 0, way = 0, frame = 0, last = 0, next = 0, shown = false;
  function resize() {
    const { clientWidth:w, clientHeight:h } = canvas; if (!w || !h) return;
    const wide = w > 900 ? 300 : w > 600 ? 230 : 150, high = wide * h / w;
    renderer.setPixelRatio(1); renderer.setSize(Math.round(w / 2), Math.round(h / 2), false);
    // On a narrow page the camera follows the readers rather than the whole train.
    camera.position.set((w > 600 ? 0 : 22) - 52, 98, 250); camera.lookAt(w > 600 ? 0 : 22, 14, 0);
    Object.assign(camera, { left:-wide / 2, right:wide / 2, bottom:-27, top:high - 27, near:1, far:700 }); camera.updateProjectionMatrix();
  }
  function draw(dt) {
    speed *= Math.exp(-dt * .55); if (speed < .3) speed = 0; way += speed * dt;
    const at = way % LONG; lands[0].position.x = -at - LONG / 2; lands[1].position.x = lands[0].position.x + LONG;
    for (const one of wheels) one.rotation.z = -way / 5;
    train.position.y = speed ? Math.round(Math.sin(way * .16)) * .25 : 0;
    next -= speed * dt; if (speed && next < 0) { next = 13; const free = puffs.find(p => p.age > 3); if (free) { free.age = 0; free.mesh.visible = true; free.mesh.position.set(79, 38, 0); } }
    for (const p of puffs) if (p.age <= 3) { p.age += dt; p.mesh.position.x -= (speed * .8 + 3) * dt; p.mesh.position.y += (9 - p.age * 2) * dt; p.mesh.scale.setScalar(3 + p.age * 3.4); p.mesh.material.opacity = Math.max(0, .55 * (1 - p.age / 3)); p.mesh.visible = p.age <= 3; }
    renderer.render(scene, camera);
  }
  function step(now) { frame = requestAnimationFrame(step); if (now - last < 31) return; draw(Math.min(.1, (now - last) / 1000)); last = now; }
  function run() { cancelAnimationFrame(frame); if (!shown || document.hidden) return; resize(); last = performance.now(); draw(0); if (!still?.matches) frame = requestAnimationFrame(step); }
  addEventListener('resize', run); document.addEventListener('visibilitychange', run); still?.addEventListener?.('change', run);
  return { show(value) { shown = value; run(); }, drive() { speed = Math.min(52, speed + 7); }, speed:() => speed };
}
