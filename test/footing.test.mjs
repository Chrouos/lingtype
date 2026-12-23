import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUNDS, PLACES, SEATS, buildGround, seatAt } from '../site/grounds.mjs';
import { buildTown } from '../site/town.mjs';
import { shore, solidHill, solidRoom } from '../site/house.mjs';
import { roomOf } from '../site/decor.mjs';
import { HOME, createFooting, front, heightAt, placeAt } from '../site/footing.mjs';

const AWAY = [1, 1, 1], solids = [...solidHill(), ...solidRoom(), ...buildTown(AWAY, shore).userData.solid, ...PLACES.flatMap(name => buildGround(name, AWAY, roomOf(null)).userData.solid)], footing = createFooting(solids, shore);

test('every place can be walked to from the house, and every seat from near it', () => {
  for (const name of PLACES) {
    const [x, z] = front(name), way = footing.path(HOME, [x, z]), end = way.at(-1);
    assert.ok(way.length && Math.hypot(end[0] - x, end[1] - z) < 14, `${name}: ${way.at(-1)} is by ${[x, z]}`); assert.equal(placeAt(...end), name);
    SEATS[name].forEach((_, i) => { const [sx, , sz] = seatAt(name, i), [nx, nz] = footing.near(sx, sz); assert.ok(Math.hypot(nx - sx, nz - sz) < 18, `${name} seat ${i} is ${Math.hypot(nx - sx, nz - sz).toFixed(1)} away`); });
  }
});
test('a way never leads through anything', () => {
  for (const name of PLACES) { let from = footing.near(...HOME); for (const to of footing.path(from, front(name))) { const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1])); for (let i = 0; i <= n; i++) { const x = from[0] + (to[0] - from[0]) * i / (n || 1), z = from[1] + (to[1] - from[1]) * i / (n || 1); assert.ok([[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5]].some(([a, b]) => footing.free(x + a, z + b)), `${name} at ${x},${z}`); } from = to; } }
});
test('walls, water and the sky are not walked on, and a step slides along them', () => {
  assert.equal(footing.free(-114, -30), false, 'inside the library'); assert.equal(footing.free(470, 470), false, 'the sky');
  let [x, z] = footing.near(...HOME); for (let i = 0; i < 3000; i++) { const a = i * .37; [x, z] = footing.step(x, z, Math.cos(a * a) * 3, Math.sin(a) * 3); assert.ok(footing.free(x, z)); }
});
test('the floor of a room is above the grass', () => { const [x, z] = GROUNDS.cafe.at; assert.equal(heightAt(x, z), 0); assert.equal(heightAt(...HOME), -3.5); assert.equal(heightAt(56, 40), 0); });
