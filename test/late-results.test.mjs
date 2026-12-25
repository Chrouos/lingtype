import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, tick, open, type } from './helpers/page.mjs';
import { lessons } from '../site/data.mjs';

// The page makes each part when it is asked for.
const Element = elements.get('lesson').constructor;
Object.assign(Element.prototype, { replaceChildren() {}, prepend() {}, remove() {}, scrollIntoView() {}, getBoundingClientRect:() => ({ left:0, right:0, top:0, bottom:0, width:0, height:0 }) });
Object.defineProperty(Element.prototype, 'firstChild', { get() { return this.first ??= new Element(); } });
Object.defineProperty(Element.prototype, 'children', { get:() => [] }); Object.defineProperty(Element.prototype, 'options', { get:() => [] });
elements.get = function (id) { if (!this.has(id)) this.set(id, Object.assign(new Element(), { id })); return Map.prototype.get.call(this, id); };

// The server answers an import when it is let.
let arrive; await open('#world', async sentences => sentences.map(one => `譯${one}`));
const others = globalThis.fetch; globalThis.fetch = (url, options) => String(url).includes('/api/import?') ? new Promise(resolve => { arrive = (title, text) => resolve({ ok:true, json:async () => ({ title, text, sourceUrl:'https://example.com/a' }) }); }) : others(url, options);
const ask = async () => { elements.get('nav-import').click(); await tick(); elements.get('arxiv-url').value = 'https://example.com/a'; elements.get('arxiv-form').dispatchEvent(new Event('submit', { cancelable:true })); await tick(); };
const shown = () => lessons[Number(elements.get('lesson').value)]?.title, has = title => lessons.some(one => one.title === title);

test('an import opens its text for whoever has waited for it', async () => {
  await ask(); arrive('Waited for', 'The harbour was quiet in the morning.'); await tick(30); assert.equal(has('Waited for'), true); assert.equal(shown(), 'Waited for');
});
test('whoever has gone on meanwhile keeps the text they are at, and finds the new one on the shelf', async () => {
  await ask(); elements.get('nav-world').click(); await tick(); elements.get('lesson').value = '0'; elements.get('lesson').dispatchEvent(new Event('change')); await tick(); const at = shown(); type('Cou');
  arrive('Came late', 'The lantern was still burning at night.'); await tick(30);
  assert.equal(has('Came late'), true); assert.equal(shown(), at); assert.equal(elements.get('typing').value, 'Cou'); assert.match(elements.get('session-toast').textContent, /Came late/);
  // Nor is a question put to them.
  await ask(); elements.get('nav-world').click(); await tick(); arrive('幾乎沒有英文', '今天天氣很好，我們去公園散步，看見很多花。'); await tick(30); assert.equal(has('幾乎沒有英文'), true);
});
