import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, tick, open, key, type } from './helpers/page.mjs';
import { lessons } from '../site/data.mjs';

// The page makes each part when it is asked for. The translator answers when it is let.
const Element = elements.get('lesson').constructor;
Object.assign(Element.prototype, { replaceChildren() {}, prepend() {}, remove() {}, scrollIntoView() {}, getBoundingClientRect:() => ({ left:0, right:0, top:0, bottom:0, width:0, height:0 }) });
Object.defineProperty(Element.prototype, 'firstChild', { get() { return this.first ??= new Element(); } });
Object.defineProperty(Element.prototype, 'children', { get:() => [] }); Object.defineProperty(Element.prototype, 'options', { get:() => [] });
elements.get = function (id) { if (!this.has(id)) this.set(id, Object.assign(new Element(), { id })); return Map.prototype.get.call(this, id); };
elements.get('translation-progress').hidden = true;
const asked = [], held = []; let let_go = false, failing = false;
const translator = sentences => { if (failing) throw new Error('down'); asked.push(...sentences); const answer = sentences.map(one => `譯${one}`); return let_go ? answer : new Promise(resolve => held.push(() => resolve(answer))); };
const answer = async () => { for (const one of held.splice(0)) one(); await tick(30); }, panel = () => elements.get('translation-progress'), told = () => elements.get('translation-progress-text').textContent;
const text = name => Array.from({ length:60 }, (_, i) => `The ${name} number ${'abcdefghijklmnopqrstuvwxyz'[i % 26]}${'xyz'[Math.floor(i / 26)]} was here.`).join(' ');
async function bring(name) { elements.get('import-title').value = name; elements.get('import-text').value = text(name); elements.get('import-form').dispatchEvent(new Event('submit', { cancelable:true })); await tick(30); return lessons.findIndex(one => one.title === name); }
const choose = async index => { elements.get('lesson').value = String(index); elements.get('lesson').dispatchEvent(new Event('change')); await tick(30); }, of = name => asked.filter(one => one.includes(`The ${name} `)).length;

test('leaving a text ends its preparation without a word of failure, and opening it again goes on', async () => {
  await open('#world', translator); const harbour = await bring('harbour'); await answer(); const before = of('harbour'); assert.ok(before > 0 && before < 60, `${before}`); assert.equal(panel().hidden, false);
  await choose(0); await answer(); await answer(); await tick(1100); const left = of('harbour'); await answer(); await tick(1100); assert.equal(of('harbour'), left, 'nothing more is asked for'); assert.ok(left < 60);
  assert.equal(panel().hidden, true); assert.doesNotMatch(told(), /失敗|未能|沒有/); assert.notEqual(elements.get('translation-retry').hidden, false);
  let_go = true; await choose(harbour); await answer(); await tick(300); assert.equal(new Set(asked.filter(one => one.includes('The harbour '))).size, 60, 'all of it in the end'); assert.equal(panel().hidden, true);
});

test('another language ends it too', async () => {
  let_go = false; await bring('lantern'); await answer(); elements.get('language').value = 'ja'; elements.get('language').dispatchEvent(new Event('change')); await answer(); assert.equal(panel().hidden, true); assert.notEqual(elements.get('translation-retry').hidden, false);
  let_go = true; await answer(); await tick(300); elements.get('language').value = 'zh'; elements.get('language').dispatchEvent(new Event('change')); await tick(300);
});

test('news of a failure is not left standing in another language, and going back goes on', async () => {
  const speak = async code => { elements.get('language').value = code; elements.get('language').dispatchEvent(new Event('change')); await tick(30); };
  failing = true; await speak('ja'); await bring('meadow'); for (let i = 0; i < 100 && elements.get('translation-retry').hidden !== false; i++) await tick(100);
  assert.equal(panel().hidden, false); assert.equal(elements.get('translation-retry').hidden, false, 'it failed');
  let_go = true; failing = false; await speak('zh'); assert.equal(panel().hidden, true, 'nothing is said of the other language');
  const before = of('meadow'); await speak('ja'); for (let i = 0; i < 200 && of('meadow') - before < 60; i++) await tick(100); assert.ok(of('meadow') - before >= 60, 'the rest is asked for again'); await tick(300); assert.equal(panel().hidden, true); await speak('zh');
});

test('going on from a result goes on with what was not translated yet', async () => {
  // A text that is on the shelf already is translated as it is read.
  let_go = false; const index = lessons.push({ id:'custom-garden', custom:true, title:'garden', category:'custom', text:text('garden'), words:[], translations:{} }) - 1;
  await choose(index); await answer(); type('The'); key('Escape'); await answer(); await tick(1100); const left = of('garden'); assert.ok(left > 0 && left < 60, `${left}`);
  let_go = true; elements.get('resume-early').click(); for (let i = 0; i < 100 && of('garden') < 60; i++) await tick(200); assert.equal(of('garden'), 60);
});
