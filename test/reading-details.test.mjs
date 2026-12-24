import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, saved, tick, open, key, type, read } from './helpers/page.mjs';

const today = () => Object.values(read('activity') || {})[0] || { runs:0, chars:0 }, history = () => read('practice-history') || [];
const book = { id:'custom-old', custom:true, title:'Old', text:'The end is here.\n\nAnd one more.', words:[], translations:{} };

test('keys in a dialog, pauses, results between words and deleted books', async () => {
  const kept = JSON.stringify(['custom-old', 'article', 'all', 'from', 'from:1']);
  saved['lingtype-custom-lessons'] = JSON.stringify([book]); saved['lingtype-progress'] = JSON.stringify({ [kept]:{ input:'And', articleText:'And one more.', elapsed:9 } });
  saved['lingtype-practice-history'] = JSON.stringify([{ lessonId:'coffee', title:'Coffee', mode:'article', passage:'x', wpm:40, accuracy:98, errors:1, elapsed:185000, date:new Date().toISOString() }]);
  await open('#practice', async words => words.map(() => ''));
  assert.match(elements.get('board').innerHTML, / · 3:05</, 'the time of a past practice is shown');

  type('T'); await tick(); elements.get('share-dialog').showModal();
  assert.equal(key('Escape').defaultPrevented, false, 'Escape in a dialog is left to the dialog'); assert.equal(history().length, 1);
  elements.get('share-dialog').close();

  for (const text of ['Th', 'The', 'The ']) { type(text); await tick(); elements.get('typing').dispatchEvent(new Event('blur')); }
  assert.deepEqual([today().runs, today().chars], [1, 4], 'pauses add characters to the one run');
  key('Escape'); assert.equal(elements.get('result').hidden, false); assert.equal(today().runs, 1); assert.equal(history().length, 2);

  elements.get('word-mode').click(); type('gentle'); await tick(); elements.get('typing').dispatchEvent(new Event('blur'));
  assert.equal(elements.get('typing').value, ''); key('Escape');
  assert.equal(elements.get('result').hidden, false, 'one word typed is a result, also before the next begins'); assert.equal(history()[0].mode, 'word');

  const index = String(JSON.parse(saved['lingtype-custom-lessons']).length && [...'0123456789'].find(i => { elements.get('lesson').value = i; elements.get('lesson').dispatchEvent(new Event('change')); return elements.get('delete-lesson').hidden === false; }));
  assert.ok(index, 'the reader\'s own book is open');
  // A browser without its question window asks nothing; a deletion that cannot be saved keeps the places in the book.
  globalThis.confirm = () => true; globalThis.alert = () => {};
  saved.full = 'lingtype-custom-lessons'; elements.get('delete-lesson').click(); await tick(30);
  assert.equal(read('custom-lessons').length, 1); assert.ok(kept in read('progress'), 'a failed deletion keeps the progress');
  delete saved.full; elements.get('delete-lesson').click(); await tick(30);
  assert.equal(read('custom-lessons').length, 0); assert.deepEqual(Object.keys(read('progress')).filter(id => id.includes('custom-old')), []);
});
