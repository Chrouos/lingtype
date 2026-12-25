// A new reader goes from the last story into the first short book, and does the word check or leaves it.
// Run against a running server (python server.py); set LINGTYPE_URL to change the address, BRIDGE_SHOTS for pictures.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.BRIDGE_SHOTS;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1200, height:860 });
  const wait = async (check, label) => { for (let i = 0; i < 150; i++) { if (await page.eval(check)) return; await sleep(100); } throw new Error(`Timed out: ${label} ${JSON.stringify(page.consoleErrors)}`); };
  const picture = async name => { if (shots) { await sleep(500); await page.screenshot({ path:`${shots}/${name}.png` }); } };
  const press = async (key, code = key) => { const text = key === 'Enter' ? '\r' : undefined; await page.send('Input.dispatchKeyEvent', { type:'keyDown', key, code, windowsVirtualKeyCode:{ ArrowLeft:37, ArrowRight:39, Enter:13, Escape:27, Tab:9 }[key], text }); await page.send('Input.dispatchKeyEvent', { type:'keyUp', key, code }); };
  const wide = () => page.eval(() => document.documentElement.scrollWidth <= innerWidth);
  await page.goto(`${base}?bridge`, { settleMs:300 });
  // All the stories but the last have been read.
  await page.eval(async () => {
    localStorage.clear(); const { lessons, passageParts } = await import('./data.mjs'), { noteReading, readingSections } = await import('./reading.mjs');
    for (const story of lessons.filter(item => item.id !== 'inner-voice')) { const [section] = readingSections(story), read = passageParts(section.source).map((_, i) => i); noteReading(localStorage, story.id, { section:section.value, at:read.length, read }); }
  });
  await page.goto(`${base}?bridge=2#shelf`, { settleMs:500 });
  await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'Your inner voice').click());
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'the page of the last story');
  await page.eval(() => document.getElementById('preview-start').click()); await wait(() => document.getElementById('typing'), 'the last story');
  await page.eval(() => document.getElementById('typing-stage').click());
  for (const char of await page.eval(async () => (await import('./data.mjs')).lessons.find(item => item.id === 'inner-voice').text)) { await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:char, text:char }); await page.send('Input.dispatchKeyEvent', { type:'keyUp', key:char }); await sleep(12); }
  await wait(() => document.getElementById('result')?.hidden === false, 'the result'); 
  assert.match(await page.eval(() => document.getElementById('next-action').textContent), /First Tales/);
  assert.equal(await page.eval(() => document.getElementById('word-check').open), false, 'the check waits to be asked for'); await picture('1-last-story');

  // Left at the second word, it changes nothing, and the keyboard is back where it was.
  await page.eval(() => { const button = document.querySelector('#result [data-word-check]'); button.focus(); button.click(); }); await wait(() => document.getElementById('word-check').open, 'the word check');
  assert.deepEqual(await page.eval(() => [document.activeElement.dataset.check, document.querySelector('.check-count').textContent, document.getElementById('check-word').lang]), ['yes', '1／20', 'en']); await picture('2-check');
  await press('ArrowRight'); assert.equal(await page.eval(() => document.querySelector('.check-count').textContent), '2／20'); await press('Escape');
  await wait(() => !document.getElementById('word-check').open, 'the check is left'); assert.deepEqual(await page.eval(() => [localStorage.getItem('lingtype-vocabulary'), document.activeElement.hasAttribute('data-word-check')]), [null, true]);

  // A key held down answers one word only, and whoever knows even the made-up words is told nothing that is not so.
  await press('Enter'); await wait(() => document.getElementById('word-check').open, 'the check once more');
  for (const autoRepeat of [false, true, true]) await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Enter', code:'Enter', windowsVirtualKeyCode:13, text:'\r', autoRepeat }); await page.send('Input.dispatchKeyEvent', { type:'keyUp', key:'Enter', code:'Enter' });
  assert.equal(await page.eval(() => document.querySelector('.check-count').textContent), '2／20'); for (let i = 1; i < 20; i++) await press('ArrowRight');
  await wait(() => document.querySelector('[data-check="again"]'), 'all known'); assert.match(await page.eval(() => document.getElementById('word-check').textContent), /估不出來/); assert.equal(await page.eval(() => localStorage.getItem('lingtype-vocabulary')), null); await picture('2-unsure');
  await press('Enter'); await wait(() => document.querySelector('.check-count')?.textContent === '1／20', 'from the beginning'); await press('Escape'); await wait(() => !document.getElementById('word-check').open && document.activeElement.hasAttribute('data-word-check'), 'back on the button');

  // Done by keys alone: the easier half is known.
  await press('Enter'); await wait(() => document.getElementById('word-check').open, 'the check again');
  for (let i = 0; i < 20; i++) { const known = await page.eval(async () => { const { BANDS } = await import('./word-check.mjs'), word = document.getElementById('check-word').textContent; return BANDS.slice(0, 3).some(band => band.words.includes(word)); }); await press(known ? 'ArrowRight' : 'ArrowLeft'); }
  await wait(() => document.querySelector('[data-check="go"]'), 'what was found'); assert.deepEqual(await page.eval(() => [JSON.parse(localStorage.getItem('lingtype-vocabulary')).size, document.activeElement.dataset.check]), [1500, 'go']);
  assert.match(await page.eval(() => document.getElementById('check-body').textContent), /1,500[^]*First Tales/); await picture('3-found');
  await press('Enter'); await wait(() => document.getElementById('view-practice')?.hidden === false && document.getElementById('lesson-chooser').hidden && /First Tales/.test(document.getElementById('reader-title').textContent), 'the first book is open');
  assert.match(await page.eval(() => document.getElementById('article-text').textContent), /^A little pine tree/); await picture('4-first-book');

  // On a narrow page: the way in the library, the shelf with it, and a page of a book.
  await page.setViewport({ width:375, height:760, mobile:true });
  await page.eval(() => document.getElementById('nav-public').click()); await wait(() => document.querySelectorAll('#public-way li').length === 5, 'the way');
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('#public-way b')].map(node => node.textContent)), ['First Tales', 'Tales from Many Lands', 'People Worth Knowing', 'Short Fables of Aesop', 'The Wonderful Wizard of Oz']);
  const counts = await page.eval(() => [...document.querySelectorAll('#public-way small')].map(node => Number(/約 (\d+) 個生字/.exec(node.textContent)?.[1]))); assert.ok(counts.every(n => n > 1 && n < 9) && counts[0] <= counts[4], counts.join());
  assert.match(await page.eval(() => document.querySelector('#public-way .check-line').textContent), /1,500/); assert.ok(await wide()); await picture('5-library-375');
  await page.eval(() => document.querySelector('#public-books').scrollIntoView()); await picture('6-books-375');
  await page.eval(() => document.querySelectorAll('#public-way [data-book-id]')[1].click()); await wait(() => document.getElementById('public-detail')?.hidden === false && /Tales from Many Lands/.test(document.getElementById('public-detail').textContent), 'its page');
  assert.match(await page.eval(() => document.querySelector('#public-detail .eyebrow').textContent), /每 100 字約 \d 個生字/); assert.ok(await wide()); await picture('7-detail-375');
  await page.eval(() => document.getElementById('nav-shelf').click()); await wait(() => /First Tales/.test(document.querySelector('#shelf-books')?.textContent), 'the shelf'); assert.ok(await wide()); await picture('8-shelf-375');
  // When it has been read, the shelf offers the next one, and another visit begins there.
  await page.eval(async () => { const { lessons, passageParts } = await import('./data.mjs'), { noteReading, readingSections } = await import('./reading.mjs'), item = lessons.find(one => one.title === 'First Tales');
    for (const section of readingSections(item)) { const read = passageParts(section.source).map((_, i) => i); noteReading(localStorage, item.id, { section:section.value, at:read.length, read }); } });
  await page.goto(`${base}?bridge=3#shelf`, { settleMs:500 }); await wait(() => /Tales from Many Lands/.test(document.querySelector('#shelf-continue')?.textContent || ''), 'the next book on the shelf');
  assert.ok(await page.eval(() => document.querySelector('#shelf-continue [data-way]'))); await picture('9-next-375');
  // A check on a narrow page, in Korean.
  await page.eval(() => { const language = document.getElementById('language'); language.value = 'ko'; language.dispatchEvent(new Event('change')); document.querySelector('#shelf-check [data-word-check]').click(); }); await wait(() => document.getElementById('word-check').open, 'the check on a phone');
  assert.ok(await page.eval(() => { const box = document.getElementById('word-check').getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && [...document.querySelectorAll('#check-foot button')].every(node => node.getBoundingClientRect().height >= 43 && node.getBoundingClientRect().right <= innerWidth); })); await picture('10-check-ko-375');
  assert.deepEqual(page.consoleErrors || [], []);
} finally { await browser.close(); }
console.log('bridge browser checks passed');
