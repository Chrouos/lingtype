import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUNDS, PLACES, SEATS, buildDoor, buildGround, seatAt } from '../site/grounds.mjs';
import { buildTown } from '../site/town.mjs';
import { shore, solidHill, solidRoom } from '../site/house.mjs';
import { HOUSE_SPOTS, LARGE, LARGE_SPOTS, furniture, largeThings, restOf, roomOf } from '../site/decor.mjs';
import { scatter, stack } from '../site/cubes.mjs';
import { HOME, clearOf, createFooting, front, heightAt, placeAt, roomFor } from '../site/footing.mjs';

const AWAY = [1, 1, 1], solids = [...solidHill(), ...solidRoom(), ...buildTown(AWAY, shore).userData.solid, ...PLACES.flatMap(name => buildGround(name, AWAY, roomOf(null)).userData.solid), ...buildDoor(false, AWAY).userData.solid], footing = createFooting(solids, shore);

test('every place can be walked to from the house, and every seat from near it', () => {
  for (const name of PLACES) {
    const [x, z] = front(name), way = footing.path(HOME, [x, z]), end = way.at(-1);
    assert.ok(way.length && Math.hypot(end[0] - x, end[1] - z) < 14, `${name}: ${way.at(-1)} is by ${[x, z]}`); assert.equal(placeAt(...end), name);
    SEATS[name].forEach((_, i) => { const [sx, , sz] = seatAt(name, i), [nx, nz] = footing.near(sx, sz); assert.ok(Math.hypot(nx - sx, nz - sz) < 18, `${name} seat ${i} is ${Math.hypot(nx - sx, nz - sz).toFixed(1)} away`); });
  }
});
test('whoever comes to a place alone stands in front of it, and others beside them, still within it', () => {
  for (const name of PLACES) {
    assert.deepEqual(roomFor(name, footing.near), front(name));
    const [x, z] = front(name), [cx, cz] = GROUNDS[name].at, first = { x, z };
    for (const a of [0, .2, .5, .8, .999]) for (const b of [0, .3, .6, .999]) {
      let turn = 0; const at = roomFor(name, footing.near, [first], () => turn++ % 2 ? b : a), out = Math.hypot(Math.max(cx - 62 - at[0], 0, at[0] - cx - 62), Math.max(cz - 42 - at[1], 0, at[1] - cz - 48));
      assert.ok(out < 12, `${name}: ${at} is ${out} outside`);
    }
    let seed = 7; const people = [first]; for (let i = 0; i < 4; i++) { const at = roomFor(name, footing.near, people, () => (seed = seed * 16807 % 2147483647) / 2147483647); assert.ok(people.every(one => Math.hypot(one.x - at[0], one.z - at[1]) > 3), `${name}: two on one spot`); people.push({ x:at[0], z:at[1] }); }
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
test('whoever stands where furniture is put afterwards is moved beside it and can walk on', () => {
  const moves = (ground, x, z) => Array.from({ length:8 }, (_, i) => i * Math.PI / 4 + .52).filter(a => { const [nx, nz] = ground.step(x, z, Math.sin(a) * 1.9, Math.cos(a) * 1.9); return nx !== x || nz !== z; }).length;
  // Up from a seat in a friend's bare living room, which is the reader's own with its furniture by then.
  const others = PLACES.filter(name => name !== 'parlour').flatMap(name => buildGround(name, AWAY, roomOf(null)).userData.solid), base = [...solidHill(), ...solidRoom(), ...buildTown(AWAY, shore).userData.solid, ...others, ...buildDoor(true, AWAY).userData.solid], parlour = place => buildGround('parlour', AWAY, roomOf({ place })).userData.solid;
  const [sx, , sz] = seatAt('parlour', 0), [x, z] = createFooting([...base, ...parlour('000000')], shore).near(sx, sz), own = createFooting([...base, ...parlour('234512')], shore);
  assert.equal(moves(own, x, z), 0, 'shut in as it was'); const one = { x, z, way:[HOME] }; clearOf(own, one);
  assert.ok(own.free(one.x, one.z) && moves(own, one.x, one.z) > 0); assert.ok(Math.hypot(one.x - x, one.z - z) < 18, 'not far off'); assert.ok(one.way.length && Math.hypot(one.way.at(-1)[0] - HOME[0], one.way.at(-1)[1] - HOME[1]) < 8, 'and still on the way');
  // Something bought for the house, wherever it is put.
  for (let spot = 0; spot < 6; spot++) {
    const s = stack(scatter(1)); furniture(s, [...'000000'].map((code, i) => i === spot ? 'b' : code).join(''), HOUSE_SPOTS); const filled = createFooting([...solids, ...s.solid(1, 4)], shore); let shut = 0;
    for (let x = 0; x < 160; x += 4) for (let z = 0; z < 64; z += 4) if (footing.free(x, z) && !filled.free(x, z)) { shut++; const one = { x, z, way:[] }; clearOf(filled, one); assert.ok(moves(filled, one.x, one.z) > 0, `spot ${spot} at ${x},${z}`); assert.ok(one.x > 0 && one.x < 160 && one.z > 0 && one.z < 66, `still indoors: ${one.x},${one.z}`); }
    assert.ok(shut, `something stands at spot ${spot}`);
  }
});
test('every large thing can be gone up to, whatever stands in the other two places', () => {
  const bare = [...solidHill(), ...solidRoom('00011'), ...buildTown(AWAY, shore).userData.solid];
  LARGE.forEach((_, kind) => {
    const s = stack(scatter(1)), den = `${String((kind * 3 + 1).toString(16)).repeat(3)}11`; largeThings(s, den); const ground = createFooting([...bare, ...s.solid(1, 6)], shore);
    LARGE_SPOTS.forEach(([x, z], i) => {
      const goal = [x, z + 13], way = ground.path(HOME, goal), [ex, ez] = way.at(-1) || HOME; assert.ok(way.length && Math.hypot(Math.max(0, Math.abs(ex - x) - 13), Math.max(0, Math.abs(ez - z) - 9)) < 12, `${LARGE[kind]} at ${i}: ${ex},${ez}`);
      const rest = restOf(den, i); if (rest) { const [ux, uz] = ground.beside(rest.at[0], rest.at[2]); assert.ok(ux > 0 && ux < 160 && uz > 0 && uz < 66, 'up again indoors'); }
    });
  });
});
test('the door of the living room lights the room only while it is ajar, and whoever it opens on steps aside', () => {
  const [open, shut] = [true, false].map(ajar => buildDoor(ajar, AWAY)), lit = group => group.children.some(one => one.material.isMeshBasicMaterial && !one.userData.away), room = [...solids.filter(([x, z]) => !shut.userData.solid.some(([a, b]) => a === x && b === z))];
  assert.deepEqual([lit(open), lit(shut)], [true, false]);
  const [before, after] = [shut, open].map(door => createFooting([...room, ...door.userData.solid], shore)), [x0, z0] = GROUNDS.parlour.at; let met = 0;
  // Nobody gets out through the wall there either way.
  for (const ground of [before, after]) assert.equal(ground.free(x0 - 60, z0 + 14), false);
  for (let x = x0 - 59; x < x0 - 40; x++) for (let z = z0; z < z0 + 26; z++) if (before.free(x, z) && !after.free(x, z)) { met++; const one = { x, z, way:[] }; clearOf(after, one); assert.ok(after.free(one.x, one.z) && one.x > x0 - 60 && Math.hypot(one.x - x, one.z - z) < 12, `${x},${z}`); }
  assert.ok(met, 'the leaf stands where one could stand before');
});

test('whoever walks straight on from the house reaches the road', () => {
  for (const from of [-6, 0, 6]) { let [x, z] = footing.near(31 + from, 98); for (let i = 0; i < 60; i++) [x, z] = footing.step(x, z, Math.sin(.52), Math.cos(.52)); assert.ok(z > 146, `from ${31 + from} one gets to ${x},${z}`); }
});
