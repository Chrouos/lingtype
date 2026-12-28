import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK, WARES, createPurse, validPurse } from '../site/purse.mjs';
import { put } from '../site/decor.mjs';
import { GOODS, picture } from '../site/pixels.mjs';
import { languages, messages } from '../site/i18n.mjs';

const memory = (data = {}) => ({ data, getItem:key => data[key] ?? null, setItem(key, value) { data[key] = value; } });
const open = (storage = memory(), chars = 0, day = '2026-12-23') => createPurse({ storage, chars, today:() => day });

test('typing pays by the character, and nothing is lost between sittings', () => {
  const storage = memory(); let purse = open(storage);
  assert.equal(purse.typed(19), 0); purse = open(storage); assert.equal(purse.typed(1), 1); assert.equal(purse.typed(45), 2); assert.equal(purse.coins, 3);
  assert.equal(purse.typed(-9), 0); assert.equal(purse.typed(NaN), 0); assert.equal(purse.coins, 3);
});
test('earlier reading is paid once, up to a limit', () => {
  const storage = memory(); assert.equal(open(storage, 2000).coins, 100); assert.equal(open(storage, 9000).coins, 100); assert.equal(open(memory(), 1e6).coins, 500);
});
test('sharing and writing pay once for each book and a few times a day', () => {
  const storage = memory(), purse = open(storage);
  assert.equal(purse.reward('share', 'a'), 50); assert.equal(purse.reward('share', 'a'), 0);
  assert.equal(purse.reward('share', 'b'), 50); assert.equal(purse.reward('share', 'c'), 50); assert.equal(purse.reward('share', 'd'), 0); assert.equal(purse.reward('note', 'a'), 15);
  const later = open(storage, 0, '2026-12-24'); assert.equal(later.reward('share', 'd'), 50); assert.equal(later.reward('share', 'a'), 0);
});
test('a thing is bought once, used only when owned, and never on credit', () => {
  const storage = memory(), purse = open(storage, 3200);
  assert.equal(purse.coins, 160); assert.equal(purse.use('fox'), false); assert.equal(purse.buy('fox'), false); assert.equal(purse.buy('shiba'), true); assert.equal(purse.buy('shiba'), false); assert.equal(purse.coins, 10);
  assert.equal(purse.pet, 'cat'); assert.equal(purse.use('shiba'), true); assert.equal(open(storage).pet, 'shiba'); assert.equal(purse.use('cat'), true); assert.equal(purse.buy('nothing'), false);
  assert.deepEqual(purse.choices('top'), [...'01234567cdef']);
  const rich = open(memory(), 1e6); rich.buy('robe'); assert.deepEqual(rich.choices('top'), [...'01234567cdefb']); assert.deepEqual(rich.choices('hat'), [...'07gh4i1c26f53ed']);
});
test('a damaged or invented purse is not believed', () => {
  const storage = memory(); open(storage, 2000); const good = JSON.parse(storage.data['lingtype-purse']); assert.ok(validPurse(good));
  for (const change of [{ coins:-1 }, { coins:1.5 }, { rest:20 }, { pet:'fox' }, { pet:'rug' }, { owned:['gold'] }, { owned:'fox' }, { room:null }, { room:{ ...good.room, wall:'wall-rose' } }, { paid:[5] }]) assert.equal(validPurse({ ...good, ...change }), false, JSON.stringify(change));
  assert.ok(validPurse({ ...good, owned:['fox'], pet:'fox' })); assert.equal(open(memory({ 'lingtype-purse':'{' })).coins, 0);
});
test('everything for sale has a picture, a name in each language, and a look that is allowed', () => {
  for (const { id, kind, digit } of WARES) {
    assert.ok(picture(id), id); for (const language of languages) assert.ok(messages[language][`ware.${id}`], `${language} ${id}`);
    if (digit) assert.match(kind === 'top' ? `000${digit}00` : `00000${digit}`, LOOK);
  }
  for (const [id, [rows]] of Object.entries(GOODS)) assert.equal(new Set(rows.map(row => row.length)).size, 1, id);
  for (const id of Object.keys(GOODS)) assert.ok(!picture(id).includes('undefined'), id);
  for (const language of languages) for (const part of ['hair', 'hat']) for (const digit of [...open(memory(), 0).choices(part), ...WARES.filter(ware => ware.kind === part).map(ware => ware.digit)]) { assert.ok(messages[language][`${part}.${digit}`], `${language} ${part} ${digit}`); assert.match(part === 'hair' ? `0${digit}0000` : `00000${digit}`, LOOK); }
  assert.doesNotMatch('0l0000', LOOK); assert.doesNotMatch('00000j', LOOK);
  assert.doesNotMatch('800000', LOOK); assert.doesNotMatch('000g00', LOOK);
});
test('paint is free, goes over a wallpaper that stays owned, and earlier purses get their own', () => {
  const storage = memory(), purse = open(storage, 1e6); purse.buy('wall-rose'); purse.use('wall-rose'); const { coins } = purse;
  purse.paint('5120'); assert.deepEqual([purse.room.paint, purse.room.wall], ['5120', 'wall-rose']); purse.paint('6120', true); assert.equal(purse.room.wall, 'wall'); assert.ok(purse.owns('wall-rose')); purse.paint('9999'); assert.equal(purse.room.paint, '6120'); assert.equal(purse.coins, coins);
  const saved = JSON.parse(storage.data['lingtype-purse']); assert.ok(validPurse(saved)); assert.equal(validPurse({ ...saved, room:{ ...saved.room, paint:'x' } }), false);
  delete saved.room.paint; assert.ok(validPurse(saved)); assert.equal(createPurse({ storage:memory({ 'lingtype-purse':JSON.stringify(saved) }), today:() => '', paint:'3210' }).room.paint, '3210');
});
test('furniture put away stays away, and a purse from before that has the plain set', () => {
  const storage = memory(), purse = open(storage, 1e6); assert.equal(purse.room.set, '01111101'); purse.fit('00100000'); purse.fit('00000000'); assert.equal(purse.room.set, '00100000');
  const saved = JSON.parse(storage.data['lingtype-purse']); assert.ok(validPurse(saved)); assert.equal(validPurse({ ...saved, room:{ ...saved.room, set:'9' } }), false);
  delete saved.room.set; assert.ok(validPurse(saved)); assert.equal(open(memory({ 'lingtype-purse':JSON.stringify(saved) })).room.set, '01111101');
});
test('a thing stands only where it is put, once, and only when it is owned', () => {
  const storage = memory(), purse = open(storage, 1e6); purse.arrange('600000'); assert.equal(purse.room.place, '000000'); purse.buy('corner-globe'); purse.use('corner-globe'); assert.equal(purse.room.place, '600000');
  purse.arrange(put(purse.room.place, '6', 3)); assert.equal(purse.room.place, '000600'); purse.arrange('600600'); assert.equal(purse.room.place, '000600'); purse.arrange(put(purse.room.place, '1', 0)); purse.arrange(put(purse.room.place, '1', 5)); assert.equal(purse.room.place, '100601');
  assert.equal(put('111111', '7'), '711111'); assert.equal(put('100000', '1', 2), '101000');
  const saved = JSON.parse(storage.data['lingtype-purse']); assert.ok(validPurse(saved)); assert.equal(validPurse({ ...saved, room:{ ...saved.room, place:'000070' } }), false);
  // A globe bought when only the window had room is still there.
  delete saved.room.place; saved.room.corner = 'corner-globe'; assert.ok(validPurse(saved)); assert.equal(createPurse({ storage:memory({ 'lingtype-purse':JSON.stringify(saved) }), today:() => '', place:'012345' }).room.place, '612345');
});
test('what cannot be kept is neither bought nor changed, and letters typed meanwhile are counted later', () => {
  let full = false; const storage = memory(), keep = storage.setItem; storage.setItem = function (key, value) { if (full) throw new Error('quota'); keep.call(this, key, value); };
  const purse = open(storage, 10000), before = storage.data['lingtype-purse']; assert.equal(purse.coins, 500); full = true;
  assert.equal(purse.buy('shiba'), false); assert.equal(purse.owns('shiba'), false); assert.equal(purse.reward('share', 'x'), 0); assert.equal(purse.use('cat'), false); assert.equal(purse.arrange('111111'), false); assert.equal(purse.paint('5120'), false); assert.equal(purse.typed(50), 0);
  assert.equal(purse.coins, 500); assert.equal(storage.data['lingtype-purse'], before); full = false;
  assert.equal(purse.typed(10), 3); assert.equal(purse.coins, 503); assert.equal(purse.reward('share', 'x'), 50); assert.equal(purse.buy('shiba'), true); assert.equal(purse.use('shiba'), true); assert.equal(JSON.parse(storage.data['lingtype-purse']).pet, 'shiba');
});

test('a purse kept by the first published version opens unchanged', () => {
  const kept = '{"coins":250,"rest":0,"owned":["shiba","corner-globe"],"paid":["share:x@2026-12-01"],"pet":"shiba","room":{"chairs":"chairs","rug":"rug","wall":"wall","paint":"0000","place":"123456"}}';
  const purse = createPurse({ storage:memory({ 'lingtype-purse':kept }), chars:10000, today:() => '2026-12-02' }); assert.equal(purse.coins, 250); assert.equal(purse.pet, 'shiba'); assert.ok(purse.owns('corner-globe')); assert.equal(purse.room.place, '123456');
});

test('a purse from before there was a bed gets one, and what was put away stays away', () => {
  const storage = memory(), purse = open(storage, 1e6); assert.equal(purse.fill('00000'), true); assert.equal(purse.fill('d0000'), false); assert.equal(open(storage).room.den, '00000');
  const saved = JSON.parse(storage.data['lingtype-purse']); assert.equal(validPurse({ ...saved, room:{ ...saved.room, den:'0' } }), false); delete saved.room.den; assert.ok(validPurse(saved));
  assert.equal(open(memory({ 'lingtype-purse':JSON.stringify(saved) })).room.den, '41a11');
});
