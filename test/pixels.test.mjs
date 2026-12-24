import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PICTURES, inks, picture } from '../site/pixels.mjs';
import { STATUSES } from '../site/company.mjs';
import { MOODS } from '../site/studying.mjs';

test('everything that can be done has a picture, whole and in known colours', () => {
  for (const name of [...STATUSES, ...MOODS.map(name => `mood-${name}`), 'again', 'contents', 'door', 'hut', 'lamp', 'more', 'next', 'pause', 'play']) assert.ok(PICTURES[name], name);
  for (const [name, rows] of Object.entries(PICTURES)) for (const row of rows) { assert.equal(row.length, 11, `${name}: ${row}`); assert.ok([...row].every(dot => dot === '.' || inks.includes(dot)), `${name}: ${row}`); }
  assert.equal(picture('toString'), '');
});
