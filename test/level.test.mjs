import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOST, levelOf } from '../site/level.mjs';
import { createPurse } from '../site/purse.mjs';

test('levels come quickly at first and take longer each time', () => {
  assert.deepEqual(levelOf(0), { level:1, have:0, need:150, rank:4 }); assert.equal(levelOf(149).level, 1); assert.equal(levelOf(150).level, 2);
  for (let xp = 0, last = 1; xp < 60000; xp += 7) { const { level, have, need } = levelOf(xp); assert.ok(level >= last && level - last <= 1 && have >= 0 && have < need, `${xp}`); last = level; }
  assert.equal(levelOf(1e12).level, MOST); assert.equal(levelOf(NaN).level, 1); assert.equal(levelOf(-5).level, 1);
});
test('experience is all that was ever earned: every letter counts, and shopping costs none', () => {
  const data = {}, storage = { getItem:key => data[key] ?? null, setItem:(key, value) => { data[key] = value; } }, purse = createPurse({ storage, chars:4000, today:() => '2026-01-01' });
  assert.equal(purse.xp, 4000); purse.typed(7); assert.equal(purse.xp, 4007); purse.typed(20); assert.equal(purse.xp, 4027);
  assert.ok(purse.buy('shiba')); assert.equal(purse.xp, 4027); purse.reward('goal', 'a'); assert.equal(purse.xp, 4427);
});
