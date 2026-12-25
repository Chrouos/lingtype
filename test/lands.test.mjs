import assert from 'node:assert/strict';
import test from 'node:test';
import { DRY, stack } from '../site/cubes.mjs';
import { GROUNDS, PLACES, SEATS, STREETS, buildGround, shelterOf } from '../site/grounds.mjs';
import { STANDS, lively, travelled } from '../site/lands.mjs';
import { LANGUAGES, RIDE, rideOf, slotOf } from '../site/moment.mjs';
import { NOTICES, TABLES, departure, noticeAt, signHtml, timetable } from '../site/signs.mjs';

const SLOT = 20 * 60000, islands = Object.entries(GROUNDS).filter(([name]) => name !== 'library'), ways = STREETS.filter(one => one.kind === 'way');
const apart = ([x, z], [a, b]) => Math.hypot((x - a) / 84, (z - b) / 66), along = ({ a, b }, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

test('no island lies over another', () => {
  for (const [name, one] of islands) for (const [other, two] of islands) if (name < other) assert.ok(apart(one.at, two.at) >= 2, `${name} and ${other}`);
});
test('the shader has room for every roof', () => { assert.ok(PLACES.map(shelterOf).filter(Boolean).length <= DRY, 'it snows in through the last roof'); });
test('the dark edge is drawn only where one can be seen', () => {
  const counts = group => { const list = []; group.traverse(one => { if (one.isInstancedMesh) list.push([Boolean(one.userData.away), one.count]); }); return list; }, slab = fixed => counts(stack(() => .5).fill(0, 9, 0, 0, 0, 9, '#fff').build(false, [-1, -1, -1], fixed));
  assert.deepEqual(slab(true), [[false, 100], [true, 36]]); assert.deepEqual(slab(false), [[false, 100], [true, 100]], 'what turns keeps all of it');
  const all = PLACES.filter(name => name !== 'parlour').flatMap(name => counts(buildGround(name, [-1, -1, -1]))), total = list => list.reduce((sum, [, n]) => sum + n, 0); assert.ok(total(all.filter(([edge]) => edge)) < total(all.filter(([edge]) => !edge)) / 2);
});
test('a bridge leads to its own island and past all others', () => {
  const [, ...roads] = ways, names = PLACES.filter(one => one !== 'library');
  assert.equal(roads.length, names.length);
  roads.forEach((road, i) => {
    for (let t = 0; t <= 1; t += .02) for (const [other, { at }] of islands) if (other !== names[i]) assert.ok(apart(along(road, t), at) > 1.08, `the road to ${names[i]} runs into ${other}`);
    roads.forEach((next, k) => { if (k > i) for (let t = .06; t <= 1; t += .02) for (let u = .06; u <= 1; u += .02) { const p = along(road, t), q = along(next, u); assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 12, `the roads to ${names[i]} and ${names[k]} meet`); } });
  });
});
test('every table has two seats of its own, and every sign a stand', () => {
  assert.deepEqual(TABLES.flatMap(one => one.seats).sort((a, b) => a - b), SEATS.pavilion.map((_, i) => i));
  TABLES.forEach(({ seats }, i) => { const [a, b] = STANDS.pavilion[`table:${i}`]; for (const seat of seats) assert.ok(Math.hypot(SEATS.pavilion[seat][0] - (a[0] + b[0]) / 2, SEATS.pavilion[seat][1] - (a[2] + b[2]) / 2) < 20); });
  assert.deepEqual(Object.keys(STANDS.market).filter(id => id.startsWith('notice:')), NOTICES.map((_, i) => `notice:${i}`));
});
test('the signs are plain English with a meaning in each language, and all change with the clock', () => {
  assert.ok(NOTICES.length >= 12);
  for (const text of NOTICES.flat()) for (const line of text) {
    assert.equal(line.length, 1 + LANGUAGES.length); assert.match(line[0], /^[\x20-\x7e]+$/); assert.ok(line[0].length <= 90, line[0]);
    line.slice(1).forEach((one, i) => { assert.ok(one.trim()); if (/[a-z]{4}/i.test(line[0])) assert.match(one, [/\p{Script=Han}/u, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, /\p{Script=Hangul}/u][i], line[0]); });
  }
  for (let slot = 100; slot < 110; slot++) NOTICES.forEach((_, i) => assert.notDeepEqual(noticeAt(i, slot), noticeAt(i, slot + 1)));
  assert.ok(!signHtml([['<b>', '', '', '']], text => text.replaceAll('<', '&lt;')).includes('<b>'));
});
test('the train leaves every twenty minutes, and everybody aboard is on the same ride', () => {
  const start = 1470001 * SLOT; let last = null;
  for (let now = start; now < start + 2 * SLOT; now += 15000) {
    const ride = rideOf(now); assert.ok(ride.minutes >= 1 && ride.minutes <= 16 && ride.left > 0); assert.equal(rideOf(now + ride.left).riding, !ride.riding);
    if (last) assert.ok(ride.number === last.number || ride.number === last.number + 1 && !ride.riding); last = ride;
    assert.equal(departure(ride).length, 4); assert.match(departure(ride)[0], ride.minutes === 1 ? /\b1 minute$/ : /\d+ minutes$/); for (const line of timetable(ride)) assert.equal(line.length, 4);
  }
  const riding = Array.from({ length:80 }, (_, i) => rideOf(start + i * 15000)).filter(one => one.riding).length; assert.equal(riding * 15000, RIDE);
  for (let now = start; now < start + SLOT * 2; now += 1000) assert.ok(Math.abs(travelled(rideOf(now + 1000)) - travelled(rideOf(now))) < 40 || rideOf(now).riding !== rideOf(now + 1000).riding, 'the country does not jump');
});

test('behind the windows of the train it is day by day and night by night', () => {
  const drawn = []; lively.train((mesh, move) => drawn.push([mesh, move]));
  const sky = drawn.map(([mesh]) => mesh).find(mesh => mesh.count === 3); for (const day of [0, 1, .5, 0]) { for (const [, move] of drawn) move(1, day); assert.deepEqual([sky.visible, sky.visible ? sky.material.opacity : 0], [day > 0, day]); }
});
