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

test('encouragement is told once, however often the server repeats it', async t => {
  const real = globalThis.fetch, told = [], sent = []; t.after(() => { globalThis.fetch = real; });
  const gifts = [{ n:5, id:'b'.repeat(16), name:'Bea', kind:'tea' }, { n:6, id:'c'.repeat(16), name:'Cid', kind:'cheer' }];
  globalThis.fetch = async (url, { body }) => { sent.push(JSON.parse(body).got); return { ok:true, status:200, json:async () => ({ you:'a'.repeat(16), seat:0, taken:false, people:[], messages:[], last:0, relay:null, around:[], gifts }) }; };
  const here = createCompany({ visitor:'a'.repeat(32), name:() => 'R', look:() => '000000', carrying:() => ({}), given:gift => told.push(gift.name), changed() {} });
  await here.enter('classroom'); await here.sync(); assert.deepEqual(told, ['Bea', 'Cid']); assert.deepEqual(sent, [0, 6]); here.leave();
});

test('what is said to the world is told once, in its own channel, and never from whoever is hushed', async t => {
  const real = globalThis.fetch, sent = [], bea = 'b'.repeat(16), cid = 'c'.repeat(16); let wide = [{ n:5, id:bea, name:'Bea', kind:'world', text:'hello all' }]; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url, { body }) => { sent.push([url, JSON.parse(body)]); return { ok:true, status:200, json:async () => ({ you:'a'.repeat(16), seat:0, taken:false, people:[], messages:[], last:0, relay:null, around:[], wide }) }; };
  const here = createCompany({ visitor:'a'.repeat(32), name:() => 'R', look:() => '000000', carrying:() => ({}), changed() {} });
  await here.enter('classroom'); await here.sync(); assert.deepEqual(here.history().map(line => [line.wide, line.text]), [['world', 'hello all']]); assert.equal(sent.at(-1)[1].wide, 5);
  here.hush(cid); wide = [...wide, { n:6, id:cid, name:'Cid', kind:'world', text:'no' }, { n:7, id:bea, name:'Bea', kind:'level', text:'3' }]; await here.sync();
  assert.deepEqual(here.history().map(line => line.text), ['hello all', '3']); assert.equal(here.saying(bea), '', 'nothing over a head');
  await here.speak('hi', true); assert.match(sent.at(-1)[0], /say$/); assert.equal(sent.at(-1)[1].kind, 'world'); await here.speak('hi'); assert.equal(sent.at(-1)[1].kind, 'say'); here.leave();
});

test('a request nobody answers does not end the news for good', async t => {
  const real = { fetch:globalThis.fetch, timeout:AbortSignal.timeout }; let asked = 0;
  t.after(() => { globalThis.fetch = real.fetch; AbortSignal.timeout = real.timeout; });
  AbortSignal.timeout = () => real.timeout.call(AbortSignal, 30);
  globalThis.fetch = (url, { signal } = {}) => { asked++; return new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason))); };
  const here = company(), entered = here.enter('classroom'); const kept = setTimeout(() => {}, 1000);
  const ended = await Promise.race([entered.then(() => true), new Promise(done => setTimeout(done, 500, false))]); clearTimeout(kept);
  assert.equal(ended, true); assert.equal(asked, 1); assert.equal(here.problem, 'place.offline');
  here.leave();
});
