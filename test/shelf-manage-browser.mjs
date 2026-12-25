// Run against a running server (python server.py); set LINGTYPE_URL to change the address.
// A book of one's own is renamed and removed from its page; samples cannot be.
// Typing is counted as daily practice on the history page.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width:1280, height:900 });
  const wait = async (check, label) => {
    for (let i = 0; i < 100; i++) { if (await page.eval(check)) return; await sleep(100); }
    throw new Error(`Timed out: ${label} ${JSON.stringify(page.consoleErrors)}`);
  };
  const type = async text => {
    for (const char of text) {
      await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:char, text:char });
      await page.send('Input.dispatchKeyEvent', { type:'keyUp', key:char });
      await sleep(25);
    }
  };
  await page.goto(`${base}?manage=${Date.now()}`, { settleMs:300 });
  await page.eval('localStorage.clear(); indexedDB.deleteDatabase("lingtype")');
  await page.goto(`${base}?manage=${Date.now()}#shelf`, { settleMs:500 });
  await page.eval(() => { window.confirm = () => true; });

  // A sample's page offers neither.
  await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'At the coffee shop').click());
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'sample page');
  assert.equal(await page.eval(() => document.getElementById('book-manage').hidden), true);

  // Typing part of it, then leaving, counts today's practice.
  await page.eval(() => document.getElementById('preview-start').click());
  await wait(() => document.getElementById('typing'), 'reader');
  await page.eval(() => document.getElementById('typing-stage').click());
  await type('Could I have a cup');
  await page.eval(() => document.getElementById('nav-history').click());
  await wait(() => document.getElementById('view-history')?.hidden === false, 'history');
  const activity = await page.eval(() => JSON.parse(localStorage.getItem('lingtype-activity') || '{}'));
  const [today] = Object.values(activity);
  assert.equal(Object.keys(activity).length, 1);
  assert.ok(today.ms > 0 && today.chars === 18 && today.runs === 1, JSON.stringify(today));
  assert.match(await page.eval(() => document.getElementById('board-stats').textContent), /連續閱讀1\s*天/);
  assert.equal(await page.eval(() => document.querySelectorAll('#board-days .on').length > 0), true);
  // Finishing the same run later adds only what was typed since: it is still the same run.
  await page.eval(() => document.getElementById('nav-shelf').click());
  await page.eval(() => document.querySelector('[data-continue]').click());
  await wait(() => document.getElementById('typing')?.value === 'Could I have a cup', 'resumed');
  await page.eval(() => document.getElementById('typing-stage').click());
  await type(' of coffee, please? I would like it with milk. Thank you for your help.');
  await wait(() => document.getElementById('result')?.hidden === false, 'result');
  const after = Object.values(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-activity'))))[0];
  assert.equal(after.chars, 'Could I have a cup of coffee, please? I would like it with milk. Thank you for your help.'.length);
  assert.equal(after.runs, 1);
  // The chair of the house goes on to the next story, also on another visit, and after all of them to the first short book of the library.
  const chair = () => page.eval(() => document.querySelector('[data-thing="chair"]')?.textContent || '');
  const sits = async (title, label) => { for (let i = 0; i < 150; i++) { if ((await chair()).includes(title)) return; await sleep(100); } throw new Error(`${label}: ${await chair()}`); };
  await page.eval(() => { document.getElementById('nav-shelf').click(); document.getElementById('nav-world').click(); }); await sits('A better meeting', 'the next story');
  await page.goto(`${base}?manage=${Date.now()}`, { settleMs:500 }); await sits('A better meeting', 'the next story after a reload');
  assert.doesNotMatch(await page.eval(() => document.getElementById('home-message').textContent), /歡迎/);
  await page.eval(() => document.querySelector('[data-thing="chair"]').click()); await wait(() => document.getElementById('view-practice')?.hidden === false && /^Before the meeting/.test(document.getElementById('article-text')?.textContent || ''), 'the next story is open');
  const kept = await page.eval(async () => { const { lessons } = await import('./data.mjs'), { noteReading, readingSections } = await import('./reading.mjs'), { passageParts } = await import('./data.mjs'), kept = localStorage.getItem('lingtype-reading');
    for (const story of lessons) { const [section] = readingSections(story), read = passageParts(section.source).map((_, i) => i); noteReading(localStorage, story.id, { section:section.value, at:read.length, read }); } return kept; });
  await page.goto(`${base}?manage=${Date.now()}`, { settleMs:500 }); await sits('First Tales', 'the first book of the library');
  await page.eval(() => document.querySelector('[data-thing="chair"]').click()); await wait(() => document.getElementById('view-practice')?.hidden === false && document.getElementById('lesson-chooser').hidden && document.getElementById('reader-title').textContent.includes('First Tales'), 'the book is open');
  await page.eval(kept => localStorage.setItem('lingtype-reading', kept), kept);

  // A book of one's own: rename it, then remove it.
  await page.eval(() => {
    document.getElementById('nav-shelf').click();
    document.getElementById('nav-shelf').click(); document.getElementById('shelf-import').click();
    document.getElementById('import-title').value = 'Draft title';
    document.getElementById('import-text').value = 'A lighthouse stood on the cliff.\n\nIts keeper wrote every night.';
    document.getElementById('import-form').requestSubmit();
  });
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false && document.getElementById('choose-heading').textContent === 'Draft title', 'own book page');
  assert.equal(await page.eval(() => document.getElementById('book-manage').hidden), false);
  await page.eval(() => document.getElementById('book-rename').click());
  assert.equal(await page.eval(() => document.getElementById('rename-dialog').open), true);
  await page.eval(() => { document.getElementById('rename-input').value = '   '; document.getElementById('rename-form').requestSubmit(); });
  assert.equal(await page.eval(() => document.getElementById('rename-dialog').open), true, 'an empty title is refused');
  assert.match(await page.eval(() => document.getElementById('rename-error').textContent), /書名/);
  await page.eval(() => { document.getElementById('rename-input').value = '  The   Lighthouse  '; document.getElementById('rename-form').requestSubmit(); });
  assert.equal(await page.eval(() => document.getElementById('rename-dialog').open), false);
  assert.equal(await page.eval(() => document.getElementById('choose-heading').textContent), 'The Lighthouse');
  await page.goto(`${base}?manage=${Date.now()}#shelf`, { settleMs:500 });
  await page.eval(() => { window.confirm = () => true; });
  assert.ok(await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].some(node => node.textContent === 'The Lighthouse')), 'the new title is kept');
  await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'The Lighthouse').click());
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'renamed book page');
  // Shared, it is the book of its page in the library: no second copy, the reading and the cover go along, and its public title is what others see.
  const shelved = () => page.eval(async () => { const db = await new Promise((resolve, reject) => { const ask = indexedDB.open('lingtype-data', 1); ask.onsuccess = () => resolve(ask.result); ask.onerror = () => reject(ask.error); }); try { return await new Promise(resolve => { const ask = db.transaction('values').objectStore('values').get('lingtype-custom-lessons'); ask.onsuccess = () => resolve(JSON.parse(ask.result || '[]')); }); } finally { db.close(); } });
  const lighthouse = async () => (await shelved()).filter(item => item.text.startsWith('A lighthouse')), covers = [];
  page.socket.addEventListener('message', event => { const { method, params } = JSON.parse(event.data); if (method === 'Network.responseReceived' && params.response.url.endsWith('/cover') && params.response.status !== 200) covers.push(params.response.status); }); await page.send('Network.enable');
  await page.eval(() => document.getElementById('preview-start').click()); await wait(() => document.getElementById('typing'), 'own book reader'); await page.eval(() => document.getElementById('typing-stage').click()); await type('A light');
  const [{ id:localId }] = await lighthouse();
  await page.eval(() => { document.getElementById('publish-workbook').click(); document.getElementById('public-share-license').value = 'CC0 1.0'; document.querySelector('[name="share-category"][value="novel"]').checked = true; document.getElementById('public-share-rights').checked = true; document.getElementById('public-share-form').requestSubmit(); });
  await wait(() => document.getElementById('public-detail')?.hidden === false && !document.getElementById('share-dialog').open && document.getElementById('add-public-book'), 'the page of the shared book');
  assert.equal(await page.eval(() => document.getElementById('add-public-book').textContent), '已在書櫃，打開');
  let [linked, ...more] = await lighthouse(); assert.deepEqual([linked.id, linked.category, more.length], [localId, 'novel', 0]); assert.ok((await page.eval(() => location.hash)).endsWith(linked.publicId));
  await page.eval(() => document.getElementById('add-public-book').click()); await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'the same book'); assert.equal((await lighthouse()).length, 1);
  assert.equal(await page.eval(() => document.getElementById('typing').value), 'A light');
  // Taken along, others see its public title; before it was shared they saw only that it was the reader's own.
  await page.eval(() => { window.told = []; const send = window.fetch; window.fetch = (url, options) => { if (/\/sync$/.test(String(url))) told.push(JSON.parse(options.body)); return send(url, options); }; document.getElementById('preview-out').click(); });
  if (!await page.eval(() => document.documentElement.dataset.plain === 'true')) { for (let i = 0; i < 100 && !await page.eval(() => told.length); i++) await sleep(100); const told = await page.eval(() => window.told.map(one => one.bookId ?? one.book_id)); assert.ok(told.includes(linked.publicId), JSON.stringify(told)); }
  // On another visit no picture is asked for that is not there.
  await page.goto(`${base}?manage=${Date.now()}#shelf`, { settleMs:800 }); assert.deepEqual(covers, []); [linked] = await lighthouse(); assert.equal(linked.hasCover, false);
  // Taken down, it stays on the shelf, with its place, and can be shared again.
  await page.eval(() => { window.confirm = () => true; document.getElementById('nav-public').click(); document.getElementById('public-search').value = 'Lighthouse'; document.getElementById('public-search').dispatchEvent(new Event('input', { bubbles:true })); });
  await wait(() => document.querySelectorAll('#public-books [data-remove-book]').length === 1, 'the shared book in the library'); await page.eval(() => document.querySelector('[data-remove-book]').click());
  for (let i = 0; i < 100 && (await lighthouse())[0].publicId; i++) await sleep(100); [linked, ...more] = await lighthouse(); assert.deepEqual([linked.id, 'publicId' in linked, 'hasCover' in linked, more.length], [localId, false, false, 0]);
  await page.eval(() => document.getElementById('nav-shelf').click()); await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'The Lighthouse').click());
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false && document.getElementById('book-share').hidden === false, 'the book can be shared again');
  await page.eval(() => document.getElementById('preview-start').click()); assert.equal(await page.eval(() => document.getElementById('typing').value), 'A light'); await page.eval(() => document.getElementById('nav-shelf').click());
  await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'The Lighthouse').click()); await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'its page again');
  // Removed by somebody else, for the page does not know of it: the next visit finds out.
  await page.eval(() => { document.getElementById('book-share').click(); document.getElementById('public-share-license').value = 'CC0 1.0'; document.getElementById('public-share-rights').checked = true; document.getElementById('public-share-form').requestSubmit(); });
  for (let i = 0; i < 100 && !(await lighthouse())[0].publicId; i++) await sleep(100); await wait(() => !document.getElementById('share-dialog').open, 'shared again');
  assert.equal(await page.eval(async id => (await fetch(`/api/workbooks/${id}`, { method:'DELETE', headers:{ 'X-Owner-Key':JSON.parse(localStorage.getItem('lingtype-published-keys'))[id] } })).status, (await lighthouse())[0].publicId), 200);
  await page.goto(`${base}?manage=${Date.now()}#shelf`, { settleMs:500 }); for (let i = 0; i < 100 && (await lighthouse())[0].publicId; i++) await sleep(100); assert.equal('publicId' in (await lighthouse())[0], false);
  await page.eval(() => { window.confirm = () => true; [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'The Lighthouse').click(); }); await wait(() => document.getElementById('lesson-chooser')?.hidden === false && !document.getElementById('book-share').hidden && document.getElementById('book-link').hidden, 'it can be shared once more');
  await page.eval(() => document.getElementById('book-delete').click());
  await wait(() => document.getElementById('view-shelf')?.hidden === false, 'back on the shelf');
  assert.ok(!(await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].some(node => node.textContent === 'The Lighthouse'))), 'the book is gone');
  assert.ok(!(await page.eval(() => localStorage.getItem('lingtype-custom-lessons') || '')).includes('Lighthouse'));
  assert.deepEqual(page.consoleErrors, []);
  console.log('renaming and removing own books, and daily practice, passed');
} finally { await browser.close(); }
