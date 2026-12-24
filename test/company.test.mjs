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
