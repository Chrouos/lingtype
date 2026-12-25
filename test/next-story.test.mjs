import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, saved, tick, open, type, read } from './helpers/page.mjs';
import { noteReading, readingSections } from '../site/reading.mjs';
import { passageParts, lessons } from '../site/data.mjs';

// The whole page is here, the house without its pictures too: every part of it is made when it is asked for.
const Element = elements.get('lesson').constructor;
Object.assign(Element.prototype, { replaceChildren() {}, prepend() {}, remove() {}, scrollIntoView() {}, getBoundingClientRect:() => ({ left:0, right:0, top:0, bottom:0, width:0, height:0 }) });
Object.defineProperty(Element.prototype, 'firstChild', { get() { return this.first ??= new Element(); } });
Object.defineProperty(Element.prototype, 'children', { get:() => [] }); Object.defineProperty(Element.prototype, 'options', { get:() => [] });
elements.get = function (id) { if (!this.has(id)) this.set(id, Object.assign(new Element(), { id })); return Map.prototype.get.call(this, id); };
elements.get('session-toast').hidden = true;
elements.get('shelf-continue').querySelector = function () { const index = /data-continue="(\d+)"/.exec(this.innerHTML); if (!index) return null; const button = new Element(); return button; };


const STORIES = ['coffee', 'meeting', 'library', 'morning', 'garden', 'journey', 'inner-voice'];
const chair = () => /data-thing="chair"[^>]*>(.*?)<\/button>/.exec(elements.get('world-things').innerHTML)?.[1], hand = () => elements.get('carried').innerHTML, welcome = () => /^歡迎/.test(elements.get('home-message').textContent);
const home = async () => { elements.get('nav-history').click(); elements.get('nav-world').click(); await tick(); };
const sit = async () => { const box = new Element(); box.dataset.thing = 'chair'; const event = new Event('click'); Object.defineProperty(event, 'target', { value:{ closest:query => query === '.thing' || query.includes('data-thing') ? box : null } }); elements.get('world-things').dispatchEvent(event); await tick(); };
const reading = () => read('reading') || {}, title = id => lessons.find(item => item.id === id).title;
// Marks a story as read to its end, as finishing it does.
const finish = id => { const [section] = readingSections(lessons.find(item => item.id === id)), read = passageParts(section.source).map((_, index) => index); noteReading(localStorage, id, { section:section.value, at:read.length, read }); };

test('the chair goes on to the first story not read, and then to a whole book', async () => {
  await open('#world', async words => words.map(() => ''));
  assert.equal(chair(), `在小屋裡讀《${title('coffee')}》`); assert.ok(welcome()); assert.match(hand(), new RegExp(title('coffee')));

  await sit(); type(lessons.find(item => item.id === 'coffee').text); await tick(); assert.ok(reading().coffee, 'the story in the chair was read'); await home();
  assert.equal(chair(), `繼續讀 ${title('meeting')}`); assert.equal(welcome(), false, 'the welcome is for whoever has read nothing'); assert.match(hand(), new RegExp(title('meeting')));

  // The next story, opened from the result and left untouched, stays the one in the chair.
  elements.get('next-action').click(); await tick(); await home(); assert.equal(chair(), `繼續讀 ${title('meeting')}`);
  // Read to its end it is put down, though it was the one taken along.
  await sit(); type(lessons.find(item => item.id === 'meeting').text); await tick(); await home(); assert.equal(chair(), `繼續讀 ${title('library')}`);

  // The one offered next gives way to another text that is typed in instead.
  elements.get('next-action').click(); await tick(); elements.get('nav-practice').click(); elements.get('lesson').value = String(lessons.findIndex(item => item.id === 'garden')); elements.get('lesson').dispatchEvent(new Event('change')); await tick();
  type('Every weekend'); await tick(); await home(); assert.equal(chair(), `繼續讀 ${title('garden')}`); assert.match(hand(), new RegExp(title('garden')));

  // Stories read out of their order are passed over.
  finish('library'); finish('garden'); await home(); assert.equal(chair(), `繼續讀 ${title('morning')}`);

  // Without a library there is still something in the chair; with one it is a whole book.
  for (const id of STORIES) finish(id); await home(); assert.equal(chair(), `繼續讀 ${title('coffee')}`);
  const oz = 'a'.repeat(32), other = 'b'.repeat(32), books = [{ id:other, title:'Some book', hasCover:false }, { id:oz, title:'The Wonderful Wizard of Oz', hasCover:false }];
  globalThis.fetch = async url => ({ ok:true, status:200, json:async () => String(url).startsWith('/api/workbooks?') ? { total:2, books } : {} });
  elements.get('nav-public').click(); await tick(); await home(); assert.equal(chair(), '繼續讀 The Wonderful Wizard of Oz'); assert.match(hand(), /Wizard/);
  // A search in the library does not take it away.
  books.length = 0; elements.get('nav-public').click(); await tick(); await home(); assert.equal(chair(), '繼續讀 The Wonderful Wizard of Oz');

  // Where the library has short books that lead on to it, the easiest comes first, and the shelf offers it.
  const measure = { sentence:9, new:[12, 8, 5, 4, 3, 2, 1] }, first = 'd'.repeat(32), answer = globalThis.fetch;
  globalThis.fetch = async url => { const response = await answer(url); return String(url).startsWith('/api/workbooks?') ? { ...response, json:async () => ({ total:0, books:[], path:[{ id:first, title:'First Tales', measure }, { id:oz, title:'The Wonderful Wizard of Oz', measure }] }) } : response; };
  elements.get('nav-public').click(); await tick(); assert.match(elements.get('public-way').innerHTML, /First Tales[^]*每 100 字約 5 個生字[^]*接著讀這本/); assert.equal(elements.get('public-way').hidden, false);
  await home(); assert.equal(chair(), '繼續讀 First Tales'); assert.match(elements.get('shelf-continue').innerHTML, /下一本[^]*First Tales[^]*每 100 字約 5 個生字[^]*data-way/);
  // Whoever is reading the last of them is not sent back to the first.
  const novel = { id:'custom-oz', custom:true, publicId:oz, title:'The Wonderful Wizard of Oz', category:'novel', text:'One is here.\n\nTwo is here.', words:[], translations:{} };
  lessons.push(novel); noteReading(localStorage, novel.id, { section:'all', at:1, read:[0] }); await home(); assert.equal(chair(), '繼續讀 The Wonderful Wizard of Oz');
  lessons.pop(); noteReading(localStorage, novel.id, { section:'all', at:0, read:[] });
  globalThis.fetch = async () => ({ ok:true, status:200, json:async () => ({ total:0, books:[], path:[] }) }); elements.get('nav-public').click(); await tick();
});

test('a book from the library shows its own cover in the hand, and gives way when it is taken down', async () => {
  const oz = 'a'.repeat(32), next = 'c'.repeat(32); let books = [{ id:oz, title:'The Wonderful Wizard of Oz', hasCover:true }, { id:next, title:'Another book', hasCover:false }];
  globalThis.fetch = async url => String(url).startsWith('/api/workbooks?') ? { ok:true, status:200, json:async () => ({ total:books.length, books }) } : { ok:false, status:404, json:async () => ({ error:'gone' }) };
  elements.get('nav-public').click(); await tick(); await home(); assert.match(hand(), new RegExp(`/api/workbooks/${oz}/cover`));
  books = [books[1]]; await sit(); await tick(30); await home(); assert.equal(chair(), '繼續讀 Another book');
  books = []; await sit(); await tick(30); await home(); assert.equal(chair(), `繼續讀 ${title('coffee')}`);
});

test('a book taken along to be read again is kept until its last chapter', async () => {
  const texts = ['One is here now.', 'Two is here now.', 'Three is here now.'], novel = { id:'custom-novel', custom:true, title:'My Novel', category:'custom', text:texts.join('\n\n'), sections:texts.map((text, i) => ({ title:`Chapter ${i + 1}`, text })), words:[], translations:{} };
  const index = lessons.push(novel) - 1; Object.defineProperty(elements.get('section-mode'), 'options', { configurable:true, get:() => ['0', '1', '2'].map(value => ({ value })) });
  const chapter = async (n, again) => { const row = { dataset:{ section:String(n), index:'0' } }, event = new Event('click'); Object.defineProperty(event, 'target', { value:{ closest:query => query === '[data-index]' ? row : null } }); elements.get('preview-lesson').value = String(index); elements.get('lesson-preview').dispatchEvent(event); type(texts[n]); await tick(); };
  elements.get('preview-lesson').value = String(index); elements.get('preview-out').click(); await tick();
  // The first time it is put down once nothing is left, whichever chapter that is.
  await chapter(0); await chapter(2); await home(); assert.match(hand(), /My Novel/); await chapter(1); await home(); assert.doesNotMatch(hand(), /My Novel/);
  elements.get('preview-lesson').value = String(index); elements.get('preview-out').click(); await tick(); await home(); assert.match(hand(), /My Novel/);
  await chapter(0); await home(); assert.match(hand(), /My Novel/, 'still in hand after the first chapter'); await chapter(2); await home(); assert.doesNotMatch(hand(), /My Novel/);
  delete elements.get('section-mode').options; lessons.splice(index, 1);
});

test('a book taken along is kept through a look into another, until a page of that is read to its end', async () => {
  const texts = ['One is here now.', 'Two is here now.'], book = (id, title) => ({ id, custom:true, title, category:'custom', text:texts.join('\n\n'), sections:texts.map((text, i) => ({ title:`Chapter ${i + 1}`, text })), words:[], translations:{} });
  const index = lessons.push(book('custom-taken', 'Taken Book'), book('custom-other', 'Other Book')) - 2; Object.defineProperty(elements.get('section-mode'), 'options', { configurable:true, get:() => ['0', '1'].map(value => ({ value })) });
  const open = async (at, n) => { const row = { dataset:{ section:String(n), index:'0' } }, event = new Event('click'); Object.defineProperty(event, 'target', { value:{ closest:query => query === '[data-index]' ? row : null } }); elements.get('preview-lesson').value = String(at); elements.get('lesson-preview').dispatchEvent(event); await tick(); };
  elements.get('preview-lesson').value = String(index); elements.get('preview-out').click(); await tick();
  await open(index + 1, 0); type('One'); await tick(); await home(); assert.match(hand(), /Taken Book/, 'a few letters elsewhere');
  await open(index + 1, 0); type(texts[0]); await tick(); await home(); assert.match(hand(), /Other Book/, 'a page read to its end');
  // With nothing left to read in the other one, there is nothing to make way for.
  elements.get('preview-lesson').value = String(index); elements.get('preview-out').click(); await tick(); await open(index + 1, 1); type(texts[1]); await tick(); await home(); assert.match(hand(), /Taken Book/, 'the other book read to its end');
  delete elements.get('section-mode').options; lessons.splice(index, 2);
});

test('a story offered next takes the place of no book taken along, only of one that is gone', async () => {
  const before = saved['lingtype-reading'], garden = lessons.findIndex(item => item.id === 'garden'), own = { id:'custom-gone', custom:true, title:'Gone Book', category:'custom', text:'One is here now.', words:[], translations:{} };
  const take = async index => { saved['lingtype-reading'] = '{}'; elements.get('preview-lesson').value = String(index); elements.get('preview-out').click(); await tick(); };
  const pick = async index => { elements.get('nav-practice').click(); elements.get('lesson').value = String(index); elements.get('lesson').dispatchEvent(new Event('change')); elements.get('article-mode').click(); await tick(); };
  const goOn = async () => { elements.delete('next-action'); const index = lessons.findIndex(item => item.id === 'coffee'); await pick(index); type(lessons[index].text); await tick(); elements.get('next-action').click(); await tick(); assert.equal(elements.get('lesson').value, String(lessons.findIndex(item => item.id === 'meeting'))); await home(); };
  await take(garden); await goOn(); assert.match(hand(), new RegExp(title('garden')), 'the next story was only opened');
  const index = lessons.push(own) - 1; await take(index); await pick(index); elements.get('delete-lesson').click(); await tick(); elements.get('ask-yes').click(); await tick(30); assert.equal(lessons.includes(own), false);
  noteReading(localStorage, 'garden', { section:'all', at:0 }); await goOn(); assert.match(hand(), new RegExp(title('meeting')), 'nothing is held by a book that was deleted'); saved['lingtype-reading'] = before;
});

test('news told together keeps to its own lines', async () => {
  const toast = elements.get('session-toast'); toast.hidden = true; toast.textContent = '';
  // A present for the letters typed, and then coins for sharing the story.
  saved['lingtype-companion'] = JSON.stringify({ chars:299, worn:'', goal:5 });
  globalThis.fetch = async (url, { headers } = {}) => ({ ok:true, status:200, json:async () => ({ id:headers?.['X-Publication-Id'], ownerKey:headers?.['X-Owner-Key'] }) });
  const index = lessons.findIndex(item => item.id === 'coffee'); elements.get('nav-practice').click(); elements.get('lesson').value = String(index); elements.get('lesson').dispatchEvent(new Event('change'));
  type(lessons[index].text); await tick(); elements.get('share-dialog').showModal = undefined; elements.get('publish-workbook').click(); await tick(); elements.get('ask-yes').click(); await tick(30);
  // Letters and coins count towards the reader's level as well, and that is told among the rest.
  const said = toast.textContent.split('\n'), lines = said.filter(line => !/^升到 \d+ 級了！$/.test(line)); assert.ok(said.length > lines.length, toast.textContent); assert.equal(lines.length, 2, toast.textContent); assert.match(lines[0], /收到禮物：紅圍巾$/); assert.match(lines[1], /^上傳一本書，得到 \d+ 枚錢幣。$/);
});
