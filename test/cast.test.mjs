import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCast } from '../site/cast.mjs';
import { guestsIn, residents, seated } from '../site/moment.mjs';
import { PLACES } from '../site/home.mjs';

const made = id => ({ id, name:id, look:'012345', line:'', does:['tea'], bookId:null, title:'' });

test('half of those about are out of books when readers have sent characters', () => {
  const told = new Set(residents.map(one => one.id));
  for (let slot = 0; slot < 50; slot++) for (const place of PLACES) {
    const guests = guestsIn(place, PLACES, 10, slot, [made('a'), made('b')]);
    assert.equal(guests.filter(one => told.has(one.id)).length, 2); assert.equal(guests.filter(one => one.made).length, 2);
    assert.equal(new Set(guests.map(one => one.wish)).size, 4, 'each has a seat of its own');
    assert.equal(seated([], guests).length, 4);
    assert.ok(guestsIn(place, PLACES, 10, slot).length >= 2, 'without any, the people out of books are all there');
  }
});
test('readers keep their seats when characters are about', () => {
  const guests = guestsIn('cafe', PLACES, 10, 3, [made('a'), made('b')]), people = guests.map(one => ({ seat:one.wish }));
  assert.ok(seated(people, guests).every(one => !people.some(person => person.seat === one.seat)));
});
test('a damaged record is repaired, and nothing unknown is kept', () => {
  assert.deepEqual(cleanCast(null), { ownerKey:'', list:[], chosen:null, ids:[], sent:'' });
  const cleaned = cleanCast({ ownerKey:'short', chosen:4, ids:['x'], list:[null, { look:'9' }, { look:'012345', name:5, line:'x'.repeat(99), does:['fly', 'toString'], bookId:'<img>' }] });
  assert.deepEqual(cleaned, { ownerKey:'', chosen:null, ids:[], sent:'', list:[{ look:'012345', name:'', line:'x'.repeat(60), does:['book'], bookId:null }] });
  assert.equal(cleanCast({ list:Array.from({ length:9 }, () => made('a')) }).list.length, 5);
});
