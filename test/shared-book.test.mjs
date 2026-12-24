import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, saved, tick, open, type, read } from './helpers/page.mjs';

const Element = elements.get('lesson').constructor, server = new Map(), calls = [], covered = new Set(), hex = letter => letter.repeat(32);
for (const id of ['view-public', 'publish-workbook', 'public-detail', 'public-message', 'public-books', 'public-search', 'shelf-books', 'session-toast', 'unpublish-form', 'unpublish-id', 'unpublish-key', 'unpublish-message', 'workspace-notice', 'view-shelf', 'nav-shelf', 'nav-public', 'book-share', 'book-link', 'preview-lesson']) elements.set(id, new Element());
elements.get('session-toast').hidden = true;
const own = { id:'custom-own', custom:true, title:'My own', category:'custom', text:'The end is here.\n\nAnd one more.', words:[], translations:{} };
const copy = (id, letter) => ({ ...own, id, title:id, text:`${id} is here.`, publicId:hex(letter) });
const books = () => read('custom-lessons'), book = id => books().find(item => item.id === id), lessonFile = item => ({ format:'lingtype-workbook', version:1, lesson:{ title:item.title, text:item.text, words:[], translations:{}, language:'en' } });
let broken = 0;
const answer = (data, status = 200) => ({ ok:status < 400, status, json:async () => data });
async function look(id) { elements.get('public-books').dataset.bookId = id; elements.get('public-books').click(); await tick(); }
const asked = id => calls.filter(([url, method]) => method === 'GET' && url.startsWith(`/api/workbooks/${id}/community`)).length;

test('a book shared from the shelf stays one book, with its own id, places and cover', async () => {
  saved['lingtype-custom-lessons'] = JSON.stringify([own, copy('Plain', 'b'), copy('Pictured', 'c'), copy('Gone', 'd')]); server.set(hex('b'), copy('Plain', 'b')); server.set(hex('c'), copy('Pictured', 'c')); covered.add(hex('c'));
  globalThis.confirm = () => true;
  await open('#practice', async words => words.map(() => ''));
  globalThis.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    calls.push([url, method]); const [, id, rest = ''] = /^\/api\/workbooks\/([0-9a-f]{32})(.*)/.exec(url) || [];
    if (url === '/api/workbooks') { server.set(headers['X-Publication-Id'], JSON.parse(body).lesson); return answer({ id:headers['X-Publication-Id'], ownerKey:headers['X-Owner-Key'] }); }
    if (url.startsWith('/api/workbooks?')) return answer({ total:1, books:[{ id:hex('b'), title:'Plain', hasCover:false }] });
    if (broken) { if (broken === 1) throw new Error('offline'); return answer({ error:'broken' }, broken); }
    // As the server does: what is sent to a book that is not there is a mistake in the request.
    if (method === 'POST' && !server.has(id)) return answer({ error:'找不到文章。' }, 400);
    if (!id || !server.has(id)) return answer({ error:'找不到這本練習冊。' }, 404);
    if (method === 'DELETE') { server.delete(id); return answer({ removed:true }); }
    return answer(rest.startsWith('/community') ? { likes:0, comments:[], ranking:[], hasCover:covered.has(id) } : lessonFile(server.get(id)));
  };
  elements.get('lesson').value = [...'0123456789'].find(i => { elements.get('lesson').value = i; elements.get('lesson').dispatchEvent(new Event('change')); return elements.get('delete-lesson').hidden === false; }); await tick();
  type('The end'); await tick(); const places = Object.keys(read('progress') || {});

  elements.get('publish-workbook').click(); await tick(30);
  const id = book('custom-own').publicId; assert.match(id, /^[0-9a-f]{32}$/); assert.ok(read('published-keys')[id]);
  assert.equal(elements.get('typing').value, 'The end', 'the reading goes on'); assert.deepEqual(Object.keys(read('progress') || {}), places);
  await look(id); assert.match(elements.get('public-detail').innerHTML, /已在書櫃，打開/);
  assert.equal(book('custom-own').hasCover, false, 'the library said there is no picture');
  elements.get('add-public-book').click(); assert.equal(books().length, 4, 'no second copy'); assert.equal(elements.get('typing').value, 'The end');

  // A later snapshot is another book; the first link stays.
  elements.get('publish-workbook').click(); await tick(30); assert.equal(book('custom-own').publicId, id);

  // Taken down, the book stays on the shelf and can be shared again.
  Object.assign(elements.get('unpublish-id'), { value:`https://lingtype.example/book/${id}` }); elements.get('unpublish-form').dispatchEvent(new Event('submit', { cancelable:true })); await tick(30);
  assert.equal(server.has(id), false); assert.deepEqual([book('custom-own').title, 'publicId' in book('custom-own'), 'hasCover' in book('custom-own')], ['My own', false, false]);

  // Shared before the two were kept as one: its sharer opening the page puts that right.
  const [later] = Object.keys(read('published-keys')); await look(later); assert.equal(book('custom-own').publicId, later);
  // Taken down from another browser.
  server.delete(later); await look(later); await tick(); assert.equal('publicId' in book('custom-own'), false);
});

test('a link to a book that is gone says so above the books of the library', async () => {
  await look(hex('e')); await tick();
  assert.equal(elements.get('public-message').textContent, '找不到這本練習冊。'); assert.match(elements.get('public-books').innerHTML, /Plain/);
});

test('books on the shelf ask for a cover only where there is one', async () => {
  for (const [title, letter, has] of [['Plain', 'b', false], ['Pictured', 'c', true]]) { await look(hex(letter)); await tick(); assert.equal(book(title).hasCover, has); }
  covered.add(hex('b')); await look(hex('b')); await tick(); assert.equal(book('Plain').hasCover, true, 'a picture added later is found');
});

const shelf = async () => { elements.get('nav-public').click(); elements.get('nav-shelf').click(); await tick(30); };
const share = async () => { elements.get('publish-workbook').click(); await tick(30); return book('custom-own').publicId; };
const at = title => String(7 + books().findIndex(item => item.title === title)), reading = title => { elements.get('lesson').value = at(title); elements.get('lesson').dispatchEvent(new Event('change')); };

test('a book of one\'s own removed elsewhere is no longer tied to the library, but only the library can say so', async () => {
  reading('My own'); const id = await share(); assert.ok(id); server.delete(id);
  for (broken of [1, 500, 503, 429]) { await shelf(); assert.equal(book('custom-own').publicId, id, `kept after ${broken}`); }
  broken = 0; await shelf(); assert.equal('publicId' in book('custom-own'), false, 'asked again once the library answers');
  // Asked once on each visit, not each time the shelf is shown.
  const again = await share(); await shelf(); const before = asked(again); await shelf(); assert.equal(asked(again), before);
  // Found out by the reading itself: a start that is refused.
  server.delete(again); reading('My own'); type('T'); await tick(50); assert.equal('publicId' in book('custom-own'), false);
  assert.equal(elements.get('book-share').hidden, false); assert.equal(elements.get('book-link').hidden, true);
});

test('a borrowed book that left the library is still there to read, and leads nowhere', async () => {
  await look(hex('d')); await tick(); const gone = book('Gone'); assert.deepEqual([gone.publicId, gone.gone, 'hasCover' in gone], [hex('d'), true, false]);
  elements.get('preview-lesson').value = at('Gone');
  server.delete(hex('b')); await look(hex('b')); await tick();
  assert.equal(elements.get('book-share').hidden, true, 'somebody else shared it'); assert.equal(elements.get('book-link').hidden, true);
  calls.length = 0; reading('Gone'); type('G'); await tick(30); assert.equal(elements.get('typing').value, 'G'); assert.deepEqual(calls.filter(([url]) => url.includes(hex('d'))), []);
  await shelf(); assert.match(elements.get('shelf-books').innerHTML, /從圖書館借來的書(?:(?!shelf-group).)*Gone/s); assert.doesNotMatch(elements.get('shelf-books').innerHTML, new RegExp(`${hex('d')}/cover`));
  // Back in the library, it is one of its books again.
  server.set(hex('d'), copy('Gone', 'd')); await look(hex('d')); await tick(); assert.equal('gone' in book('Gone'), false);
});
