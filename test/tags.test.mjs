import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIFT, arrange, spread, turns } from '../site/tags.mjs';

const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clash = (a, b) => Math.abs(a.left - b.left) < a.half + b.half && a.foot > b.foot - b.high && a.foot - a.high < b.foot;
test('no name lies over another, however many there are', () => {
  for (let seed = 1; seed < 60; seed++) {
    const roll = dice(seed * 7919), tags = Array.from({ length:25 }, (_, i) => ({ left:roll() * 390, half:20 + roll() * 50, foot:150 + roll() * 300, high:18 + roll() * 40, roof:120, person:i > 3, first:i === 5 })), put = arrange(tags);
    const shown = tags.map((tag, i) => ({ ...tag, foot:put[i].foot, out:put[i].out })).filter(tag => !tag.out);
    shown.forEach((a, i) => shown.slice(i + 1).forEach(b => assert.ok(!clash(a, b), `seed ${seed}`)));
    assert.ok(shown.some(tag => tag.first)); assert.equal(shown.filter(tag => !tag.person).length, 4, 'things keep their names');
    tags.forEach((tag, i) => { if (tag.person && !tag.first && !put[i].out) assert.ok(tag.foot - put[i].foot <= LIFT, 'near its owner'); });
  }
});
test('in a crowd everybody has a turn', () => {
  const ids = [...'abcdefg'], seen = new Set(); for (let i = 0; i < 7; i++) { const now = turns(ids, 2, i * 6000); assert.equal(now.size, 2); for (const id of now) seen.add(id); }
  assert.equal(seen.size, 7); assert.deepEqual([...turns(['a'], 2)], ['a']);
});
test('people on one spot stand beside each other, the same way each time', () => {
  const people = [...'hgfedcba'].map(id => ({ id, x:10, z:10, name:id })), put = spread(people, { x:10, z:10 });
  assert.deepEqual(put.map(one => one.name), people.map(one => one.name)); assert.deepEqual(put, spread(people, { x:10, z:10 }));
  put.forEach((a, i) => { assert.ok(Math.hypot(a.x - 10, a.z - 10) > 12.9); put.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 12.9, `${a.id} ${b.id}`)); });
  const apart = [{ id:'a', x:0, z:0 }, { id:'b', x:50, z:0 }]; assert.deepEqual(spread(apart), apart);
});
