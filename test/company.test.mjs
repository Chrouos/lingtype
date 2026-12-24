import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompany } from '../site/company.mjs';

const company = () => createCompany({ visitor:'a'.repeat(32), name:() => 'R', look:() => '000000', carrying:() => ({}), changed() {} });

test('an invitation said twice keeps its one button', () => {
  const here = company(), id = 'b'.repeat(16);
  here.mention(id, '', 'Come in', false, 'home:abcd1234'); here.mention(id, '', 'Come in', false, 'home:abcd1234');
  assert.deepEqual(here.said().map(line => line.join), ['home:abcd1234']);
});

test('only the latest invitation of somebody can be answered', () => {
  const here = company(), id = 'b'.repeat(16);
  here.mention(id, '', 'Read along', false, `${'c'.repeat(32)}:0:1`); here.mention(id, '', 'Come in', false, 'home:abcd1234');
  assert.deepEqual(here.said().map(line => line.join), ['', 'home:abcd1234']);
});

// A server that answers as the test says, and a clock that is moved by hand.
async function meeting(context, answer) {
  context.mock.timers.enable({ apis:['setTimeout', 'Date'], now:1.76e12 }); const asked = [], real = globalThis.fetch; context.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (path, { body }) => { const [, , , at, action] = path.split('/'); asked.push(action); const { status = 200, ...data } = answer(action, JSON.parse(body), at); return { ok:status < 400, status, json:async () => data }; };
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
  return { here:company(), asked, settle, pass:async seconds => { for (let i = 0; i < seconds; i++) { context.mock.timers.tick(1000); await settle(); } } };
}
const news = (seat, more) => ({ you:'a'.repeat(16), seat, people:[], messages:[], last:1, relay:null, ...more });

test('a guest leaves when the door is shut, and only then', async context => {
  let status = 200; const { here, asked, settle, pass } = await meeting(context, (action, { seat }) => ({ status, ...news(seat) }));
  here.enter('home', 'abcd1234'); await settle(); here.sit(2); await settle(); assert.equal(here.seat, 2);
  status = 503; await pass(10); assert.deepEqual([here.place, here.seat, here.problem, here.shut], ['home', 2, 'place.offline', ''], 'the server may be back in a moment');
  status = 404; await pass(5); assert.deepEqual([here.place, here.seat, here.problem, here.shut], [null, null, '', 'abcd1234']);
  asked.length = 0; await pass(600); assert.deepEqual(asked, [], 'nothing more is asked'); here.enter('cafe'); assert.equal(here.shut, '');
});
test('a report says whether it was taken, and the words are put away either way', async context => {
  let status = 200; const { here, settle } = await meeting(context, (action, { seat }) => ({ status, ...news(seat) })), id = 'b'.repeat(16); here.enter('cafe'); await settle();
  assert.equal(await here.report(id), true); for (status of [404, 409, 429]) assert.equal(await here.report(id), false);
  globalThis.fetch = async () => { throw new TypeError('offline'); }; assert.equal(await here.report(id), false); assert.equal(here.hushed(id), true);
});
test('whoever gets up with the last letter still hears that the game is over', async context => {
  const over = { id:'g', version:9, phase:'done' }; const { here, settle } = await meeting(context, (action, { seat }) => action === 'relay' ? { relay:over } : news(seat ?? null)); here.enter('cafe'); await settle(); here.sit(1); await settle();
  const typed = here.relay('type'); here.leave(); assert.deepEqual(await typed, over); assert.equal(here.game, null);
});
test('an invitation has no button any more once it has lapsed', context => {
  context.mock.timers.enable({ apis:['Date', 'setTimeout'], now:1.76e12 });
  const here = company(), id = 'b'.repeat(16); here.mention(id, '', 'Come in', false, 'home:abcd1234'); assert.equal(here.history()[0].join, 'home:abcd1234');
  context.mock.timers.tick(180000); assert.deepEqual([here.said().length, here.history().map(line => line.join)], [0, ['']], 'kept to be read only');
  here.mention(id, '', 'Come in', false, 'home:abcd1234'); here.lapse(here.said()[0].key); assert.deepEqual([...here.said(), ...here.history()].map(line => line.join), ['', '', '']);
});

// The real count: everybody on a seat or beside a place, the reader too. Answers can be held back.
async function town(context, others) {
  const kept = globalThis.fetch, held = [], here = { near:'', at:'' }; context.after(() => { globalThis.fetch = kept; }); let holding = '';
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(resolve => setImmediate(resolve)); }; context.mock.timers.enable({ apis:['setTimeout', 'Date'], now:1.76e12 });
  globalThis.fetch = async (path, options) => {
    const [, , , at, action] = path.split('/'), body = options && JSON.parse(options.body), late = holding && (action || 'counts') === holding, wait = () => late && new Promise(resolve => held.push(resolve)); let data;
    if (!at) { const places = { ...others }; if (here.at) places[here.at]++; data = { places }; await wait(); }
    else { await wait(); here.at = action === 'leave' ? '' : at === 'town' ? body.near : at === 'home' || body.seat == null ? '' : at; data = news(body.seat ?? null); }
    return { ok:true, status:200, json:async () => data };
  };
  const walk = { x:0, z:0, turn:0, near:'' }, one = createCompany({ visitor:'a'.repeat(32), name:() => 'R', look:() => '000000', carrying:() => ({}), where:() => walk, changed() {} });
  return { one, walk, settle, hold(name) { holding = name; }, async free() { holding = ''; held.splice(0).forEach(run => run()); await settle(); } };
}
test('the reader is not among those counted, on a seat, on foot or at home', async context => {
  const { one, walk, settle } = await town(context, { cafe:0, library:2, aquarium:0 }), others = { cafe:0, library:2, aquarium:0 }, count = async () => (await one.counts()).places;
  one.enter('aquarium'); await settle(); assert.deepEqual(await count(), others, 'not seated yet'); one.sit(1); await settle(); assert.deepEqual(await count(), others);
  one.enter('library'); one.sit(0); await settle(); assert.deepEqual(await count(), others, 'another place'); walk.near = 'cafe'; one.enter('town'); await settle(); assert.deepEqual(await count(), others, 'beside one');
  walk.near = ''; one.sync(); await settle(); assert.deepEqual(await count(), others, 'on the road'); one.enter('home', 'abcd1234'); one.sit(0); await settle(); assert.deepEqual(await count(), others, 'in a living room'); one.leave(); assert.deepEqual(await count(), others, 'gone');
});
test('right after sitting down, getting up or leaving the count is still of the others', async context => {
  const others = { cafe:0, aquarium:0 }, { one, walk, settle, hold, free } = await town(context, others), count = async () => { const asking = one.counts(); await settle(); await free(); return (await asking).places; };
  one.enter('aquarium'); await settle(); hold('sync'); one.sit(1); assert.deepEqual(await count(), others, 'sitting down'); walk.near = 'aquarium'; hold('sync'); one.enter('town'); assert.deepEqual(await count(), others, 'getting up');
  hold('leave'); one.leave(); assert.deepEqual(await count(), others, 'leaving');
  // Counted on one side of sitting down and answered on the other: not used, and not asked again.
  one.enter('cafe'); await settle(); hold('counts'); const asking = one.counts(); await settle(); one.sit(0); await settle(); await free(); assert.equal((await asking).places, undefined);
});
