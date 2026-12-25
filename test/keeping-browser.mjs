// What a reader has typed, and where they are in a book, is still there after a part of the week, another beginning, the words and a reload.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', browser = await Browser.launch(), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  const page = await browser.newPage(), wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(what); };
  const press = selector => page.eval(selector => { const node = document.querySelector(selector); if (!node) throw new Error(`Not there: ${selector}`); node.click(); }, selector);
  const kept = id => page.eval(id => JSON.parse(localStorage.getItem('lingtype-reading') || '{}')[id], id), draft = (...key) => page.eval(key => JSON.parse(localStorage.getItem('lingtype-progress') || '{}')[key]?.input, JSON.stringify(key));
  const typed = () => page.eval(() => document.getElementById('typing').value), type = async text => { await page.eval(() => document.getElementById('typing').focus()); for (const char of text) await page.send('Input.insertText', { text:char }); await pause(600); };
  const open = async hash => { await page.goto(`${base}?${Math.random()}#${hash}`, { settleMs:500 }); await wait(() => document.getElementById('lesson').options.length > 0, 'the site'); };
  // The book of the week, in which this reader is at a place of their own, and a small book of three paragraphs.
  const para = name => `The ${name} ran down to the river. Then it slept there until night.`, text = ['dog', 'cat', 'fox'].map(para).join('\n\n');
  await open('public'); const week = await page.eval(async () => (await fetch(`/api/week?visitor=${'0'.repeat(32)}`)).json()), part = week.parts[0], away = part.section === '1' ? '2' : '1';
  await page.eval(async (week, away, text) => {
    const { lesson } = await (await fetch(`/api/workbooks/${week.bookId}`)).json();
    await new Promise(done => { const gone = indexedDB.deleteDatabase('lingtype-data'); gone.onsuccess = gone.onerror = gone.onblocked = done; });
    localStorage.setItem('lingtype-custom-lessons', JSON.stringify([{ ...lesson, id:'week', custom:true, publicId:week.bookId, words:[], translations:{} }, { id:'small', title:'Small', category:'x', custom:true, text, words:[['river', '河', '川', '강']], translations:{} }]));
    localStorage.setItem('lingtype-reading', JSON.stringify({ week:{ section:away, at:2, time:new Date().toISOString(), read:{ [away]:[0, 1] } } })); localStorage.setItem('lingtype-language', 'zh');
  }, week, away, text);
  await open('public'); const goWeek = async () => { await wait(() => document.querySelector('#week-line [data-week]'), 'the week'); await press('#week-line [data-week]'); await wait(() => document.querySelector('.current-sentence')?.checkVisibility(), 'the text'); await pause(200); }; await goWeek();
  const source = await page.eval(async (id, section) => { const { typeable } = await import('/sentences.mjs'); return typeable((await (await fetch(`/api/workbooks/${id}`)).json()).lesson.sections[section].text); }, week.bookId, part.section), { partOffsets } = await import('../site/reading.mjs'), offsets = partOffsets(source), begun = source.slice(offsets[part.index].start, offsets[part.index + 1].start + 9);
  // One paragraph and the beginning of the next; the reader's own place stays where it was, also when the browser is opened again.
  await type(begun); const place = async () => { const { section, at } = await kept('week'); return [section, at]; }; assert.deepEqual(await place(), [away, 2]); const there = await typed();
  assert.ok((await kept('week')).read[part.section].includes(part.index)); await open('practice'); assert.equal(await typed(), there); await page.goto(`${base}?${Math.random()}#public`, { settleMs:500 }); assert.deepEqual(await place(), [away, 2], 'the place after a reload');
  // Gone on with, the half paragraph is still typed.
  await goWeek(); assert.equal(await typed(), there, 'the half paragraph'); assert.deepEqual(await place(), [away, 2]);
  // The book's own page shows the reader's place, and its button opens that one, not the part of the week still open; what was typed there stays.
  await press('#nav-shelf'); await wait(() => document.querySelector('#shelf-books [data-lesson]'), 'the shelf'); await page.eval(title => [...document.querySelectorAll('#shelf-books [data-lesson]')].find(node => node.textContent.includes(title)).click(), week.title); await press('#preview-start'); await pause(200);
  const own = await page.eval(async (id, section) => { const { typeable } = await import('/sentences.mjs'); return typeable((await (await fetch(`/api/workbooks/${id}`)).json()).lesson.sections[section].text); }, week.bookId, away); assert.equal(await typed(), ''); assert.ok(own.slice(partOffsets(own)[2].start).startsWith((await page.eval(() => document.querySelector('.current-sentence').textContent)).trim()), 'the reader’s own page');
  await goWeek(); assert.equal(await typed(), there); assert.deepEqual(await place(), [away, 2]);
  // From a paragraph on, begun anew: it is still that paragraph, what is read counts, and what was typed from the beginning stays.
  await open('shelf'); const at = async n => { await press('#nav-shelf'); await wait(() => [...document.querySelectorAll('#shelf-books [data-lesson]')].some(node => node.textContent.includes('Small')), 'the shelf'); await page.eval(() => [...document.querySelectorAll('#shelf-books [data-lesson]')].find(node => node.textContent.includes('Small')).click()); await page.eval(() => { for (const node of document.querySelectorAll('#lesson-preview details')) node.open = true; }); await wait(n => document.querySelector(`#lesson-preview [data-index="${n}"]`), 'the contents', n); await press(`#lesson-preview [data-index="${n}"]`); await pause(200); };
  await at(0); await type('The dog'); await at(1); await type('The c'); await page.eval(() => { window.confirm = () => true; }); await press('#restart'); await type(`${para('cat')}\n\nThe`);
  assert.equal(await draft('small', 'article', 'all', 'full'), 'The dog', 'the other text'); assert.deepEqual((await kept('small')).read, { all:[1] });
  // Read to the end from there, and then the words: the text goes on where the reader is, not at its beginning.
  await type(` ${para('fox').slice(4)}`); assert.deepEqual((await kept('small')).read, { all:[1, 2] }); await press('#again-article'); await type(para('cat').slice(0, 5)); assert.equal(await draft('small', 'article', 'all', 'full'), 'The dog');
  // The words and back, with nothing typed yet on this page.
  await at(2); await press('#word-mode'); await press('#article-mode'); await pause(200); assert.equal(await page.eval(() => document.querySelector('.current-sentence').textContent.trim()), 'The fox ran down to the river.');
  // The same page after the words that went wrong were asked once more.
  await press('#word-mode'); await type('x'); await type('river '); await wait(() => document.getElementById('retry-errors'), 'the round of missed words'); await press('#retry-errors'); await type('river '); await wait(() => !document.getElementById('retry-errors') && document.getElementById('next-action'), 'the end of the round'); await press('#next-action'); await pause(200);
  assert.equal(await page.eval(() => document.querySelector('.current-sentence').textContent.trim()), 'The fox ran down to the river.', 'the page after the missed words');
  // A book taken along is still in hand after a few letters of the part of the week.
  await press('#nav-shelf'); await page.eval(() => [...document.querySelectorAll('#shelf-books [data-lesson]')].find(node => node.textContent.includes('Small')).click()); await press('#preview-out'); await pause(300);
  await press('#nav-public'); await goWeek(); await type(source[offsets[part.index].start + there.length] || ' '); await press('#nav-world'); await wait(() => document.getElementById('carried').textContent.trim(), 'the book in hand'); assert.match(await page.eval(() => document.getElementById('carried').textContent), /Small/);
  await at(2);
  // A text put on the shelf begins at its beginning, also when single passages were read before.
  await page.eval(() => { const select = document.getElementById('passage-mode'); select.value = 'random'; select.dispatchEvent(new Event('change', { bubbles:true })); });
  await page.eval(text => { document.getElementById('import-title').value = 'Fresh'; document.getElementById('import-text').value = text; document.getElementById('import-form').requestSubmit(); }, Array.from({ length:40 }, (_, i) => para(`dog number ${i}`)).join('\n\n'));
  await wait(() => document.getElementById('reader-title').textContent === 'Fresh', 'the new text'); await press('#preview-start'); await pause(200); assert.equal(await page.eval(() => document.querySelector('.current-sentence').textContent.trim()), 'The dog number 0 ran down to the river.');
  // Opened from the library, a book goes on where the reader is in it, though its first chapter was passed over.
  const long = await page.eval(async () => { for (const { id } of (await (await fetch('/api/workbooks')).json()).books) { const { lesson } = await (await fetch(`/api/workbooks/${id}`)).json(); if (lesson.sections?.length > 2 && lesson.text.length > 12000) return id; } });
  const fromLibrary = async () => { await open(`book-${long}`); await wait(() => document.getElementById('add-public-book')?.checkVisibility(), 'the book in the library'); await press('#add-public-book'); await wait(() => document.getElementById('preview-start')?.closest('#lesson-chooser')?.hidden === false, 'its page'); };
  await fromLibrary(); await page.eval(() => { for (const node of document.querySelectorAll('#lesson-preview details')) node.open = true; }); await wait(() => document.querySelector('#lesson-preview [data-section="2"][data-index="1"]'), 'its third chapter'); await press('#lesson-preview [data-section="2"][data-index="1"]'); await pause(200);
  const line = await page.eval(() => document.querySelector('.current-sentence').textContent), spot = await page.eval(() => document.getElementById('reader-crumb').textContent); await type(line.slice(0, 5));
  await at(0); await fromLibrary(); await press('#preview-start'); await pause(200); assert.deepEqual([await page.eval(() => document.getElementById('reader-crumb').textContent), await typed()], [spot, line.slice(0, 5)], 'the place of a book opened from the library');
  assert.deepEqual(page.consoleErrors, []);
} finally { await browser.close(); }
