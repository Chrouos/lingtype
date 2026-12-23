import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAINT, PARTS, choiceOf, colours, firstPaint, painted, roomOf, swatch } from '../site/decor.mjs';
import { ROOM, WARES } from '../site/purse.mjs';

test('houses differ from the start, and the same reader always finds the same one', () => {
  const visitors = Array.from({ length:200 }, (_, i) => (BigInt(i + 1) * 0x9e3779b97f4a7c15f39cc0605cedc835n % (1n << 128n)).toString(16).padStart(32, '0'));
  const paints = visitors.map(firstPaint); for (const paint of paints) assert.match(paint, PAINT);
  assert.ok(new Set(paints).size > 150, `${new Set(paints).size} of 200`); assert.deepEqual(visitors.map(firstPaint), paints); assert.match(firstPaint(''), PAINT);
});
test('each part is painted without touching the others, and every choice is allowed and can be shown', () => {
  for (const [part, choices] of Object.entries(PARTS)) for (const i of choices.keys()) {
    const next = painted('1111', part, i); assert.match(next, PAINT); assert.equal(choiceOf(next, part), i);
    for (const other of Object.keys(PARTS)) if (other !== part) assert.equal(choiceOf(next, other), 1);
    assert.ok(!swatch(part, i).includes('undefined'), `${part} ${i}`);
  }
});
test('everything sold for a room can be drawn, and anything unknown becomes the plain room', () => {
  for (const { id, kind } of WARES) if (ROOM.includes(kind)) { const room = roomOf({ [kind]:id }); assert.equal(room[kind], id); assert.ok(Object.values(colours(room)).every(Boolean), id); }
  assert.deepEqual(roomOf({ wall:'<img>', rug:7, paint:'zzzz' }), roomOf(null));
});
