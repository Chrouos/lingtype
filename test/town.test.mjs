import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUNDS, onRing, onRoad, route, streetAt } from '../site/grounds.mjs';
import { shore } from '../site/house.mjs';
import { plots } from '../site/town.mjs';

const homes = plots(shore), inside = ([x, z], [x0, x1, z0, z1], room = 0) => x > x0 - room && x < x1 + room && z > z0 - room && z < z1 + room;

test('there are enough cottages for a town, and none stands in the street, the house or another', () => {
  assert.ok(homes.length >= 8, `${homes.length} cottages`);
  homes.forEach(({ box }, i) => {
    for (let x = box[0]; x <= box[1]; x += 2) for (let z = box[2]; z <= box[3]; z += 2) { assert.ok(streetAt(x, z) > 8, `cottage ${i} is in the street`); assert.ok(shore(x, z) > 1, `cottage ${i} is in the garden`); }
    homes.forEach((other, k) => { if (k !== i) assert.ok(box[0] > other.box[1] || box[1] < other.box[0] || box[2] > other.box[3] || box[3] < other.box[2], `${i} and ${k} overlap`); });
  });
});
test('nobody walks through a cottage on the way from one place to another', () => {
  const names = ['home', ...Object.keys(GROUNDS)];
  for (const from of names) for (const to of names) if (from !== to) route(from, to).forEach((b, i, way) => {
    if (!i) return; const a = way[i - 1];
    for (let k = 0; k <= 1; k += .02) { const at = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; for (const { box } of homes) assert.ok(!inside(at, box, 2), `${from} to ${to}`); }
  });
});
test('any stone of the street leads out, and the lawn does not', () => {
  for (let a = 0; a < 6.28; a += .2) assert.ok(onRoad(...onRing(a)));
  assert.ok(!onRoad(56, 30)); assert.ok(!onRoad(-92, 60));
});
