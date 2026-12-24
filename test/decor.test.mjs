import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIXTURES, HOUSE_SPOTS, PAINT, PARLOUR_SPOTS, PARTS, PLACE, PLAIN_SET, SET, choiceOf, codeOf, colours, firstPaint, firstPlace, fixed, fixtureLook, forGuests, furniture, mixedSet, optionsOf, painted, pieceOf, refit, roomOf, swatch } from '../site/decor.mjs';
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
test('everything that can stand in a room keeps to its place, on the floor', () => {
  for (const { id, kind } of WARES) if (kind === 'piece') assert.equal(pieceOf(codeOf(id)), id);
  for (let code = 0; code < 12; code++) {
    const cells = [], s = { set(x, y, z, color) { if (color) cells.push([x, y, z]); return s; }, fill(x0, x1, y0, y1, z0, z1, color) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) s.set(x, y, z, typeof color === 'function' ? color(x, y, z) : color); return s; } };
    furniture(s, `000${code.toString(16)}00`, HOUSE_SPOTS); const [cx, cz] = HOUSE_SPOTS[3]; assert.equal(cells.length > 0, code > 0);
    for (const [x, y, z] of cells) assert.ok(Math.abs(x - cx) <= 7 && Math.abs(z - cz) <= 6 && y >= 0, `${code}: ${x - cx} ${y} ${z - cz}`);
  }
  assert.match(firstPlace('0123456789abcdef0123456789abcdef'), PLACE); assert.equal(PARLOUR_SPOTS.length, HOUSE_SPOTS.length);
});
test('the furniture of the house is put away or coloured piece by piece, and the own chair stays', () => {
  assert.match(PLAIN_SET, SET); assert.equal(PLAIN_SET.length, Object.keys(FIXTURES).length);
  for (const part of Object.keys(FIXTURES)) for (const i of optionsOf(part)) {
    const set = refit(PLAIN_SET, part, i), room = roomOf({ set }); assert.match(set, SET); assert.equal(room.set, set); assert.equal(fixed(set, part), i);
    for (const other of Object.keys(FIXTURES)) if (other !== part) assert.equal(fixed(set, other), fixed(PLAIN_SET, other));
    if (i) assert.ok(!fixtureLook(part, i, room).includes('undefined'), `${part} ${i}`); assert.ok(colours(room).seats[2] && colours(room).rug.every(Boolean));
  }
  assert.ok(!optionsOf('own').includes(0)); assert.doesNotMatch(refit(PLAIN_SET, 'own', 0), SET); assert.equal(roomOf({ set:'x' }).set, PLAIN_SET);
  for (let i = 0; i < 50; i++) assert.match(mixedSet(), SET); assert.equal(forGuests('00100001'), '11111001'); assert.equal(forGuests('23423404'), '23423404');
});
