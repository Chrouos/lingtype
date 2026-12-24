import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrail } from '../site/trail.mjs';

// A browser's history, as slow to go back as a real one. `outside` counts how often the reader left the site.
function browser(hash = '', kept = null) {
  const heard = {}, scope = { addEventListener:(name, act) => { heard[name] = act; }, location:{ hash }, outside:0 }, entries = [{ state:kept, hash }]; let i = 0;
  const go = by => { const from = scope.location.hash; if (i + by < 0) { scope.outside++; return; } if (i + by >= entries.length) return; i += by; scope.location.hash = entries[i].hash; heard.popstate({ state:entries[i].state }); if (from !== scope.location.hash) heard.hashchange(); };
  scope.history = { get state() { return entries[i].state; }, pushState(state, _, hash) { entries.length = ++i; entries.push({ state, hash }); scope.location.hash = hash; }, replaceState(state, _, hash = scope.location.hash) { entries[i] = { state, hash }; scope.location.hash = hash; }, go:by => setTimeout(go, 5, by) };
  return { scope, entries, press:by => go(by), click:() => heard.click(), follow(hash, late = false) { entries.length = ++i; entries.push({ state:null, hash }); scope.location.hash = hash; heard.popstate({ state:null }); if (late) setTimeout(heard.hashchange, 5); else heard.hashchange(); }, get at() { return i; } };
}
const PARENT = { page:'shelf', book:'public' }, settle = () => new Promise(resolve => setTimeout(resolve, 30));
async function site(window, first = 'world') {
  let path = first === 'world' ? [] : PARENT[first] ? [PARENT[first], first] : [first]; const opened = [];
  const show = next => { path = next; trail.to(path.at(-1) ?? 'world'); };
  const trail = createTrail({ scope:window.scope, steps:() => path.length, back:() => show(path.slice(0, -1)), open(hash) { opened.push(hash); if (['shelf', 'page', 'public', 'book', 'reader'].includes(hash)) show(PARENT[hash] ? [PARENT[hash], hash] : [hash]); } });
  trail.start(first); await settle(); return { show, opened, trail, path:() => path };
}

test('Back goes one step at a time and leaves only from the house', async () => {
  const window = browser(), { show, path } = await site(window); assert.equal(window.scope.location.hash, '', 'the address of the house is left alone');
  show(['shelf']); await settle(); show(['shelf', 'page']); await settle(); assert.deepEqual(window.entries.map(one => one.hash), ['', '#shelf', '#page']);
  window.press(-1); await settle(); assert.deepEqual(path(), ['shelf']); window.press(-1); await settle(); assert.deepEqual(path(), []); assert.equal(window.scope.outside, 0);
  window.press(1); await settle(); assert.deepEqual(path(), ['shelf'], 'Forward opens it again'); window.press(-1); await settle(); window.press(-1); assert.equal(window.scope.outside, 1);
});
test('the entries never outgrow the way back to the house', async () => {
  const window = browser(), { show, path } = await site(window);
  for (let i = 0; i < 20; i++) { show(['shelf']); await settle(); show(['shelf', 'page']); await settle(); show(['reader']); await settle(); show(['reader']); show([]); await settle(); }
  assert.equal(window.at, 0); assert.ok(window.entries.length <= 3); show(['shelf', 'page']); show(['reader']); await settle(); assert.equal(window.at, 1); assert.equal(window.scope.location.hash, '#reader');
  // From far in to the house in one go.
  show(['shelf', 'page']); await settle(); show([]); await settle(); assert.equal(window.at, 0); window.press(-1); assert.equal(window.scope.outside, 1); assert.deepEqual(path(), []);
});
test('a link to a page has the house behind it, and a reload changes nothing', async () => {
  const window = browser('#book'), first = await site(window, 'book'); assert.deepEqual(window.entries.map(one => one.hash), ['#book', '#book', '#book']);
  const again = await site(window, 'book'); assert.equal(window.entries.length, 3); assert.equal(window.at, 2); window.press(-1); await settle(); assert.deepEqual(again.path(), ['public']); assert.equal(window.scope.location.hash, '#public'); assert.ok(first);
});
test('a typed address opens its page and leaves no entry too many', async () => {
  const window = browser(), { show, opened, path } = await site(window); show(['shelf']); await settle();
  window.follow('#reader'); await settle(); assert.deepEqual(opened, ['reader']); assert.deepEqual(path(), ['reader']); assert.equal(window.at, 1); assert.equal(window.scope.location.hash, '#reader');
  window.follow('#nonsense'); await settle(); assert.equal(window.at, 1); assert.equal(window.scope.location.hash, '#reader');
});
test('nothing is pushed in answer to Back, whatever it leaves open', async () => {
  const window = browser(), { scope } = window; let far = 2, by = 0, backs = 0, pushed = 0; const push = scope.history.pushState; scope.history.pushState = (...entry) => { pushed++; push(...entry); };
  const trail = createTrail({ scope, steps:() => far, back() { backs++; far += by; }, open() {} }); trail.start('book'); await settle(); assert.equal(window.at, 2); pushed = 0;
  for (by of [0, 1]) { window.press(-1); await settle(); trail.soon(); await settle(); assert.equal(pushed, 0); }
  assert.equal(backs, 2, 'one Back is one step'); assert.equal(window.at, 0);
  // The next thing the reader does makes up for it.
  window.click(); await settle(); assert.equal(window.at, far); by = -1; window.press(-2); await settle(); assert.equal(backs, 4, 'two at once are two steps');
});
test('an address followed while something else opens or shuts is not written over', async () => {
  const window = browser(), { trail, show, opened, path } = await site(window); show(['shelf']); await settle();
  window.follow('#reader', true); trail.soon(); await settle(); assert.deepEqual(opened, ['reader']); assert.deepEqual(path(), ['reader']); assert.equal(window.at, 1); assert.equal(window.scope.location.hash, '#reader');
  // The same address again makes no hashchange, and is no reason to stand still.
  window.scope.history.replaceState(null, ''); show([]); await settle(); assert.equal(window.at, 0);
});
test('an address given while the page was loading is not lost', async () => {
  const window = browser('#reader'), { path } = await site(window, 'world'); assert.deepEqual(path(), ['reader']); assert.equal(window.scope.location.hash, '#reader');
});
test('where there is no history to speak of nothing happens', () => { const trail = createTrail({ scope:{}, steps:() => 0, back() {}, open() {} }); trail.start('world'); trail.to('shelf'); trail.soon(); });
