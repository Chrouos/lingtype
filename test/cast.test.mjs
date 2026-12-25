import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCast, createCast } from '../site/cast.mjs';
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
  assert.deepEqual(cleaned, { ownerKey:'', chosen:null, ids:[], sent:'', list:[{ look:'012345', name:'', line:'x'.repeat(60), does:['book'], bookId:null, number:0 }] });
  assert.equal(cleanCast({ list:Array.from({ length:9 }, () => made('a')) }).list.length, 5);
});
test('a report about a character says whether it was taken', async () => {
  let ok = true; const cast = createCast({ get:() => null, t:key => key, look:{}, visitor:'a'.repeat(32), books:() => [], changed() {}, fetch:async () => ({ ok, json:async () => ({}) }) });
  assert.equal(await cast.report('x'), true); ok = false; assert.equal(await cast.report('y'), false);
});

// The editor as far as deleting goes: two tabs to press, a question that is answered as told, and a server that may be down.
async function wardrobe(saved, { yes = true, up = true } = {}) {
  const nodes = {}, node = id => nodes[id] ||= { on:{}, innerHTML:'', textContent:'', addEventListener(name, run) { this.on[name] = run; }, querySelector:() => null }, posts = [], asked = [], server = { up, yes }; let kept = JSON.stringify({ ownerKey:'k'.repeat(40), ids:[], ...saved });
  const cast = createCast({ get:node, t:(key, values) => values?.name ? `${key}:${values.name}` : key, storage:{ getItem:() => kept, setItem(_, value) { kept = value; } }, look:{ read:() => '111111' }, visitor:'a'.repeat(32), books:() => [], changed() {}, ask:async (...all) => { asked.push(all); return server.yes; },
    fetch:async (_, { body }) => { posts.push(JSON.parse(body)); return { ok:server.up, json:async () => ({ places:{}, ids:[] }) }; } });
  const press = (id, query, dataset = {}) => node(id).on.click({ target:{ closest:one => one === query ? { dataset } : null } }), settle = () => new Promise(resolve => setImmediate(resolve));
  return { cast, posts, asked, server, node, read:() => JSON.parse(kept), async remove(index) { press('cast-tabs', '[data-cast]', { cast:String(index) }); press('cast-form', '[data-cast-remove]'); await settle(); await settle(); } };
}
const npc = (name, line = '', number) => ({ name, look:'012345', line, does:['tea'], bookId:null, number }), names = ({ list }) => list.map(one => one.name);
test('deleting a character asks by name first, and a no changes nothing', async () => {
  const one = await wardrobe({ list:[npc('Fog'), npc(' ')], chosen:0, sent:'' }, { yes:false }), before = one.read(); await one.remove(0);
  assert.deepEqual(one.asked, [['cast.removeAsk:Fog', 'cast.remove']]); assert.deepEqual([one.read(), one.posts], [before, []]); assert.equal(one.cast.look(), '012345', 'still the one shown');
  one.server.yes = true; await one.remove(1); assert.equal(one.asked[1][0], 'cast.removeAsk:cast.nameless'); assert.deepEqual([names(one.read()), one.posts], [['Fog'], []], 'what was never sent needs no server');
});
test('a character that is out leaves the world with it, and only it', async () => {
  const sent = [npc('Fog'), npc('Rain'), npc('Snow')], list = [npc('Fog', 'edited'), npc('Rain'), npc('Snow', 'not sent yet'), npc('New')], one = await wardrobe({ list, chosen:2, sent:JSON.stringify({ characters:sent, chosen:2 }) });
  await one.remove(0); assert.match(one.asked[0][0], /removeAsk:Fog\ncast\.removeOut/); assert.deepEqual(one.posts, [{ ownerKey:'k'.repeat(40), characters:[{ ...sent[1], number:1 }, { ...sent[2], number:2 }], chosen:1 }]); assert.deepEqual([names(one.read()), one.read().chosen, one.cast.look()], [['Rain', 'Snow', 'New'], 1, '111111']);
  await one.remove(1); assert.deepEqual([one.posts[1].characters, one.posts[1].chosen, one.read().chosen], [[{ ...sent[1], number:1 }], null, null], 'whoever was chosen is gone'); await one.remove(1); assert.equal(one.posts.length, 2); assert.doesNotMatch(one.asked[2][0], /removeOut/);
  one.server.up = false; const before = one.read(); await one.remove(0); assert.deepEqual(one.read(), before, 'kept while it cannot be called back'); assert.equal(one.node('cast-status').textContent, 'cast.removeFail');
  one.server.up = true; await one.remove(0); assert.deepEqual([one.posts.at(-1).characters, one.read().sent, one.read().list], [[], '', []]);
});
test('every character keeps its own number, and a new one takes a free one', async () => {
  const numbers = ({ list }) => list.map(one => one.number), old = [npc('A'), npc('B'), npc('C')];
  // What was kept before there were numbers is still what was sent.
  const before = cleanCast({ list:old, sent:JSON.stringify({ characters:old, chosen:null }) }); assert.deepEqual(numbers(before), [0, 1, 2]); assert.equal(before.sent, JSON.stringify({ characters:before.list, chosen:null }));
  assert.deepEqual(numbers(cleanCast({ list:[npc('A', '', 1), npc('B', '', 1), npc('C'), npc('D', '', 9), npc('E', '', 0)] })).sort(), [0, 1, 2, 3, 4]); assert.equal(cleanCast({ sent:'{' }).sent, '');
  const one = await wardrobe({ list:old, sent:JSON.stringify({ characters:old, chosen:null }) }); await one.remove(0); assert.deepEqual(numbers(one.read()), [1, 2]);
  one.node('cast-form').querySelector = () => ({ focus() {} }); one.node('cast-tabs').on.click({ target:{ closest:query => query === '[data-cast-add]' ? {} : null } }); assert.deepEqual(numbers(one.read()), [1, 2, 0]);
});
test('whoever was deleted before there were numbers does not lend theirs to somebody else', async () => {
  // Earlier versions deleted a character here and left it in what was sent.
  const sent = [npc('A'), npc('B'), npc('C')], one = await wardrobe({ list:[npc('B', 'edited'), npc('C')], sent:JSON.stringify({ characters:sent, chosen:null }) });
  await one.remove(0); assert.deepEqual([one.posts.at(-1).characters.map(each => each.name), names(one.read())], [['A', 'C'], ['C']], 'B is out no longer');
  await one.remove(0); assert.deepEqual([one.posts.at(-1).characters.map(each => each.name), one.read().list], [['A'], []]);
});
test('where a character is is asked for, and not guessed before the answer', async () => {
  const id = 'a'.repeat(16), list = [{ ...npc('Fog', '', 0) }]; let places = { cafe:[{ id, name:'Fog' }] }, up = false; const nodes = {}, node = name => nodes[name] ||= { querySelector:() => null, addEventListener() {} };
  let time = 0; const cast = createCast({ get:node, t:(key, values) => values?.place ? `${key}:${values.place}` : key, storage:{ getItem:() => JSON.stringify({ ownerKey:'k'.repeat(40), ids:[id], list, chosen:null, sent:JSON.stringify({ characters:list, chosen:null }) }) }, look:{ read:() => '111111' }, visitor:'a'.repeat(32), books:() => [], changed() {}, now:() => time, fetch:async () => ({ ok:up, json:async () => ({ places }) }) });
  const told = async () => { time += 60001; cast.paint(); await cast.refresh(); return node('cast-status').textContent; };
  assert.equal(await told(), ''); up = true; assert.equal(await told(), 'cast.now:place.cafe'); places = { cafe:[] }; assert.equal(await told(), 'cast.away');
});
