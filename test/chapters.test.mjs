import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, saved, tick, open, type, read } from './helpers/page.mjs';
import { lessons } from '../site/data.mjs';

// The page makes each part when it is asked for, and tells the scene at once what is shown.
const Element = elements.get('lesson').constructor, watching = [];
Object.assign(Element.prototype, { replaceChildren() {}, prepend() {}, remove() {}, scrollIntoView() {}, select() {}, getBoundingClientRect:() => ({ left:0, right:0, top:0, bottom:0, width:0, height:0 }) });
Object.defineProperty(Element.prototype, 'firstChild', { get() { return this.first ??= new Element(); } });
Object.defineProperty(Element.prototype, 'children', { get:() => [] }); Object.defineProperty(Element.prototype, 'options', { get:() => [] });
elements.get = function (id) { if (!this.has(id)) this.set(id, Object.assign(new Element(), { id })); return Map.prototype.get.call(this, id); };
elements.get('session-toast').hidden = true;
globalThis.MutationObserver = class { constructor(run) { this.run = run; } observe() { if (!watching.includes(this.run)) watching.push(this.run); } };
const seen = () => { for (const run of watching) run(); };

const texts = ['The Time Traveller was expounding a recondite matter.', 'The laboratory was full of peculiar glittering machinery.', 'Nobody believed his extraordinary explanation that evening.', 'The psychologist whispered something incomprehensible afterwards.'];
const add = (id, title) => lessons.push({ id, custom:true, title, category:'custom', text:texts.join('\n\n'), sections:texts.map((text, i) => ({ title:`Chapter ${i + 1}`, text })), words:[], translations:{} }) - 1;
const novel = add('custom-novel', 'My Novel'), other = add('custom-other', 'Another');
Object.defineProperty(elements.get('section-mode'), 'options', { configurable:true, get:() => texts.map((_, i) => ({ value:String(i) })) });
const field = () => elements.get('typing'), page = () => elements.get('article-text').innerHTML, accuracy = () => elements.get('live-accuracy').textContent;
const click = (id, query, node) => { const event = new Event('click'); Object.defineProperty(event, 'target', { value:{ closest:one => one === query ? node : null, matches:() => false } }); elements.get(id).dispatchEvent(event); };
async function begin(index, n = 0) { elements.get('preview-lesson').value = String(index); click('lesson-preview', '[data-index]', { dataset:{ section:String(n), index:'0' } }); await tick(); seen(); }
const compose = (kind, value) => { if (value !== undefined) field().value = value; const event = Object.assign(new Event(kind), { isComposing:kind === 'input' }); field().dispatchEvent(event); };

saved['lingtype-mood'] = JSON.stringify({ scene:'train', recall:false, keys:'music', keyVolume:60, sceneVolume:40, sound:true, companion:true, around:true, voice:false });

test('the key meant for the end of a chapter is not the first of the next', async () => {
  await open('#practice', async words => words.map(() => '')); await begin(novel);
  for (const [n, last] of [[0, ' '], [1, '\n']]) {
    type(texts[n]); await tick(); assert.equal(field().value, '', 'the next chapter has begun');
    type(last); assert.equal(field().value, ''); assert.doesNotMatch(page(), /incorrect/); assert.equal(elements.get('live-time').textContent, '0:00');
    type(texts[n + 1].slice(0, 5)); assert.equal(field().value, texts[n + 1].slice(0, 5)); assert.equal(accuracy(), '100%'); assert.doesNotMatch(page(), /incorrect/);
    // Only that one key: whoever goes back to the beginning and types a space has mistyped.
    type(''); type(' '); assert.match(page(), /incorrect/); type('');
  }
});

test('nor is it a mistake in a chapter begun earlier', async () => {
  for (const last of [' ', '\n']) {
    await begin(novel, 1); type('The lab'); await tick(); await begin(novel, 0); type(texts[0]); await tick(); assert.equal(field().value, 'The lab', 'gone on where it was left');
    type(`The lab${last}`); assert.equal(field().value, 'The lab'); assert.doesNotMatch(page(), /incorrect/); type('The labo'); assert.equal(field().value, 'The labo'); assert.equal(accuracy(), '100%');
    type('The lab'); type('The lab '); assert.match(page(), /incorrect/, 'only once'); type('');
  }
  // Where the text itself goes on with a space, it is typed.
  await begin(novel, 1); type('The'); await tick(); await begin(novel, 0); type(texts[0]); await tick(); type('The '); assert.equal(field().value, 'The '); assert.doesNotMatch(page(), /incorrect/); type('');
});

test('a second space is a mistake, and so is a space where nothing was finished', async () => {
  await begin(novel); type(' '); assert.match(page(), /incorrect/, 'a chapter opened by hand'); type('');
  type(texts[0]); await tick(); type(' '); type(' '); assert.match(page(), /incorrect/); type('');
  // Whoever went on at once has nothing left over.
  await begin(novel); type(texts[0]); await tick(); type('T'); type(''); type(' '); assert.match(page(), /incorrect/); type('');
});

test('a space and the next word may come together, and from an input method', async () => {
  await begin(novel); type(texts[0]); await tick(); type(` ${texts[1].slice(0, 3)}`); assert.equal(field().value, 'The'); assert.doesNotMatch(page(), /incorrect/); type('');
  await begin(novel); type(texts[0]); await tick();
  compose('compositionstart'); compose('input', ' '); compose('input', ' T'); compose('input', ' Th'); compose('compositionend'); field().dispatchEvent(new Event('input'));
  assert.equal(field().value, 'Th'); assert.doesNotMatch(page(), /incorrect/); assert.equal(accuracy(), '100%');
  type(''); type(' '); assert.match(page(), /incorrect/, 'only once'); type('');
});

test('reading by night lasts as long as the book, and is not kept', async () => {
  const asks = () => { type('T'); type(''); return /target/.test(page()); }, scene = () => document.documentElement.dataset.scene, pressed = {};
  const switches = ['recall', 'scene'].map(name => ({ dataset:{ mood:name, value:name === 'recall' ? 'true' : 'house' }, setAttribute(_, value) { pressed[name] = value; } })), press = name => click('mood-menu', '[data-mood]', switches.find(one => one.dataset.mood === name));
  elements.get('mood-menu').querySelectorAll = query => query === '[data-mood]' ? switches : [];
  const night = async index => { elements.get('preview-lesson').value = String(index); elements.get('preview-night').click(); await begin(index); }, before = saved['lingtype-mood'];
  await begin(novel); assert.equal(asks(), false);
  await night(novel); assert.ok(asks(), 'by night a word is marked'); assert.deepEqual([scene(), pressed.recall], ['house', 'true']); assert.equal(saved['lingtype-mood'], before, 'nothing is kept');
  type(texts[0]); await tick(); seen(); assert.ok(asks(), 'the next chapter is read by night too');
  // Looking at the book's own contents is not leaving it.
  elements.get('lesson-chooser').hidden = false; seen(); elements.get('lesson-chooser').hidden = true; seen(); await begin(novel, 1); assert.ok(asks());
  elements.get('nav-world').click(); elements.get('view-practice').hidden = true; seen(); elements.get('view-practice').hidden = false; await begin(novel, 1); assert.equal(asks(), false, 'the night is over'); assert.deepEqual([scene(), pressed.recall], ['train', 'false']);
  // Straight to another book.
  await night(novel); await begin(other); assert.equal(asks(), false);

  // The switch ends it at once, and what it says is kept.
  await night(novel); press('recall'); assert.equal(asks(), false); assert.equal(read('mood').recall, false); assert.equal(pressed.recall, 'false');
  press('recall'); assert.ok(asks()); assert.equal(read('mood').recall, true); press('scene'); assert.equal(read('mood').scene, 'house');
  elements.get('view-practice').hidden = true; seen(); elements.get('view-practice').hidden = false; await begin(other); assert.ok(asks(), 'whoever switched it on is asked in every book');
  await night(novel); assert.equal(read('mood').recall, true); press('recall'); assert.equal(read('mood').recall, false); await begin(other); assert.equal(asks(), false);
});
