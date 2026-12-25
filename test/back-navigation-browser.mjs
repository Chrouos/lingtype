// The browser's own Back and Forward buttons, from every page to the house. They jump over entries a page has pushed without a click
// or a key, so they are pressed for real here and every click counts as the reader's.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// Where nothing is drawn there is no road to walk on: a place lies beyond the map, and one is there at once.
const drawn = process.env.LINGTYPE_NO_3D !== '1';
const browser = await Browser.launch({ buttons:true });
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:860 });
  const wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(80); } assert.fail(`${what} ${JSON.stringify([await at(), page.consoleErrors])}`); };
  const at = () => page.eval(() => [location.pathname + location.hash, history.state?.at, [...document.querySelectorAll('main>.view')].find(node => !node.hidden)?.id, document.querySelector('dialog[open]')?.id]);
  const entries = async () => { const { currentIndex, entries } = await page.send('Page.getNavigationHistory'); return [currentIndex, entries.length]; };
  const back = async (ms = 350) => { assert.equal(await browser.press(page), true, 'there is a page to go back to'); await pause(ms); }, forward = async () => { assert.equal(await browser.press(page, true), true, 'there is a page to go forward to'); await pause(350); };
  const press = async (selector, ms = 250) => { const { exceptionDetails } = await page.send('Runtime.evaluate', { expression:`document.querySelector(${JSON.stringify(selector)}).click()`, userGesture:true }); if (exceptionDetails) assert.fail(`${selector}: ${exceptionDetails.exception?.description}`); await pause(ms); }, shows = async (view, step, what) => { await wait((view, step) => document.getElementById(`view-${view}`)?.hidden === false && history.state?.at === step, `${what}: ${view} at ${step}`, view, step); };
  const type = async text => { for (const key of text) for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, ...(type === 'keyDown' ? { text:key } : {}) }); };

  // Something else was open before the site.
  await page.goto(`${base}about.html`); await page.goto(base, { settleMs:800 }); await wait(() => document.querySelector('[data-thing="shelf"]'), 'the house'); await shows('world', 0, 'at first'); const [start] = await entries();
  await press('[data-thing="shelf"]'); await press('#shelf-books .book'); await wait(() => !document.getElementById('lesson-chooser').hidden, 'the book'); await shows('practice', 2, 'a book');
  await press('#preview-start'); await shows('practice', 1, 'reading'); assert.equal(await page.eval(() => location.hash), '#practice');
  const line = await page.eval(() => document.querySelector('.para .en').textContent.slice(0, 9)); await page.eval(() => document.getElementById('typing').focus()); await type(line);
  await back(); await shows('world', 0, 'home from the book'); assert.equal((await entries())[0], start);
  await forward(); await shows('practice', 1, 'Forward'); assert.equal(await page.eval(() => document.getElementById('typing').value), line, 'what was typed is still there');
  // A window is closed before the page under it is left.
  await press('#publish-workbook'); await wait(() => document.getElementById('share-dialog').open && history.state.at === 2, 'a window'); await back(); assert.deepEqual((await at()).slice(1), [1, 'view-practice', null]);
  await back(); await shows('world', 0, 'home again');

  // One step at a time, whether by the button in the corner or by the browser's.
  await press('#nav-public'); await wait(() => document.querySelector('#public-books .book'), 'the library'); await press('#public-books .book'); await wait(() => !document.getElementById('public-detail').hidden && history.state.at === 2, 'a book there'); const link = await page.eval(() => location.hash); assert.match(link, /^#book-[0-9a-f]{32}$/);
  await press('#public-back'); await wait(() => location.hash === '#public' && history.state.at === 1, 'back at the shelves'); await forward(); await wait(link => location.hash === link && !document.getElementById('public-detail').hidden, 'the book again', link);
  await back(); assert.equal(await page.eval(() => document.getElementById('public-detail').hidden), true); await shows('public', 1, 'the library'); await back(); await shows('world', 0, 'home');
  // The map is a step too, and so is a place out in the world.
  await press('[data-thing="balloon"]'); await wait(() => document.querySelector('[data-thing="ground:cafe"]') && history.state.at === 1, 'the map'); await back(); await shows('world', 0, 'from the map'); await press('[data-thing="balloon"]'); await wait(() => document.querySelector('[data-thing="ground:cafe"]'), 'the map once more'); await press('[data-thing="ground:cafe"]'); await wait(() => document.querySelector('.thing.seat'), 'the cafe'); await pause(500);
  await press('#nav-shelf'); await pause(200); await back(); await shows('world', drawn ? 1 : 2, 'from the shelf to the cafe'); assert.ok(await page.eval(() => document.querySelector('.thing.seat')), 'still in the cafe');
  if (!drawn) { await back(); await shows('world', 1, 'the map again'); }
  await back(); await shows('world', 0, 'home from town'); await wait(() => document.querySelector('[data-thing="chair"]'), 'the chair');
  // However much is opened and shut, the way out stays as short.
  for (let i = 0; i < 6; i++) { await press('#nav-shelf'); await press('#shelf-books .book'); await press('#preview-start'); await press('#nav-world'); } await shows('world', 0, 'after many books'); assert.ok((await entries())[1] <= start + 3, `entries ${await entries()}`);
  await back(); assert.equal(await page.eval(() => location.pathname), '/about.html', 'from the house Back leaves the site');

  // A link to a book, and a page loaded again.
  await page.goto(`${base}?direct${link}`, { settleMs:600 }); await wait(() => !document.getElementById('public-detail').hidden && history.state?.at === 2, 'the linked book'); assert.equal(await page.eval(() => location.hash), link);
  await page.send('Page.reload'); await pause(1200); await wait(link => !document.getElementById('public-detail').hidden && history.state?.at === 2 && location.hash === link, 'the same after a reload', link); const [, all] = await entries();
  // Until the reader has done anything on the page, Chrome's Back button goes to where the link was, whatever the page does.
  await press('#public-comment');
  await back(); await shows('public', 1, 'its shelf'); await back(); await shows('world', 0, 'and home'); assert.equal((await entries())[1], all);
  // An address typed over the page.
  await page.send('Runtime.evaluate', { expression:`location.hash = '#notebook'`, userGesture:true }); await shows('notebook', 1, 'a typed address'); await back(); await shows('world', 0, 'home from there');
  await page.eval(() => document.querySelector('.skip-link').click()); await pause(150); assert.deepEqual(await page.eval(() => [history.state.at, document.activeElement.id]), [0, 'main-content']);

  // Whatever Back meets, it goes one step down and the next one another. First a flight: it ends nearer the house than it began.
  const fresh = async () => { await page.goto(`${base}about.html`); await page.goto(base, { settleMs:900 }); await wait(() => document.querySelector('[data-thing="shelf"]'), 'the house'); }, windows = () => page.eval(() => [...document.querySelectorAll('dialog[open]')].map(node => node.id));
  const left = async what => { await back(); assert.equal(await page.eval(() => location.pathname), '/about.html', what); };
  if (drawn) { await fresh(); await press('[data-thing="balloon"]', 500); await press('[data-thing="ground:cafe"]', 200); await back(200); await wait(() => document.querySelector('[data-thing="shelf"]') && document.getElementById('nav-world').hidden, 'home from the flight'); await shows('world', 0, 'turned back'); await left('and then out'); }

  // A round of words is closed at once, and keeps what was remembered.
  await page.goto(base, { settleMs:500 }); await page.eval(() => localStorage.setItem('lingtype-notebook', JSON.stringify(['harbour', 'lantern'].map(word => ({ word, sentences:[{ text:`The ${word} is old.`, source:'' }], translations:{ zh:'意思' }, added:1, practiced:0, missed:0, recognised:1, reviewDue:Date.now() - 1000 })))));
  await fresh(); await wait(() => /2/.test(document.querySelector('[data-thing="fire"]')?.textContent), 'words are due'); await press('[data-thing="fire"]', 100); await wait(() => document.getElementById('recall-dialog').open && history.state.at === 1, 'a round'); await pause(500); await type('harbour'); await pause(200); await back(); assert.deepEqual(await windows(), []); await shows('world', 0, 'the round is over');
  assert.deepEqual(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-notebook')).map(entry => entry.reviewDue > Date.now())), [true, false], 'what was remembered is written down, the rest is asked again'); await left('from the round and out');

  // A question goes before the window it was asked over, and takes nothing with it.
  await fresh(); await press('[data-thing="shelf"]'); await press('#shelf-books .book'); await press('#preview-start'); await press('#edit-lesson'); await page.eval(() => { document.getElementById('lesson-edit-text').value = '這是一段很長的中文內容，讀者打了很久。'; }); await press('#lesson-edit-save'); await wait(() => document.getElementById('ask-dialog').open && history.state.at === 3, 'the question');
  await back(); assert.deepEqual(await windows(), ['lesson-edit-dialog']); assert.match(await page.eval(() => document.getElementById('lesson-edit-text').value), /讀者打了很久/); await shows('practice', 2, 'the editor'); await back(); assert.deepEqual(await windows(), []); await shows('practice', 1, 'the book');

  // A window that is sending is closed as well; the sending goes on, and how it ended is told where the reader is.
  await page.eval(() => { const real = window.fetch; window.fetch = async (url, options) => { if (options?.method === 'POST' && window.hold && !url.startsWith('/api/tables/')) await new Promise(resolve => { window.release = resolve; }); return real(url, options); }; });
  const share = async () => { await press('#publish-workbook'); await page.eval(() => { window.hold = true; window.release = null; document.getElementById('public-share-license').value = 'Public domain'; document.getElementById('public-share-rights').checked = true; }); await press('#public-share-submit'); await wait(() => window.release, 'on its way'); };
  await share(); await back(); assert.deepEqual(await windows(), []); await shows('practice', 1, 'the book again');
  await press('#publish-workbook'); assert.deepEqual(await windows(), ['share-dialog']); assert.equal(await page.eval(() => document.getElementById('public-share-submit').disabled), true, 'the same one, still sending'); await back(); await back(); await shows('world', 0, 'home while it is sent');
  await page.eval(() => { window.hold = false; window.release(); }); await wait(() => /已分享到圖書館/.test(document.getElementById('session-toast').textContent), 'told at home'); await shows('world', 0, 'and still there'); const id = await page.eval(() => Object.keys(JSON.parse(localStorage.getItem('lingtype-published-keys'))).at(-1)); assert.ok(id);
  await page.send('Runtime.evaluate', { expression:`location.hash = '#book-${id}'`, userGesture:true }); await wait(() => document.getElementById('add-public-book'), 'the shared book'); await press('#add-public-book'); await wait(() => !document.getElementById('lesson-chooser').hidden, 'it is on the shelf'); await press('#preview-start'); await shows('practice', 1, 'reading it'); await wait(() => document.getElementById('share-quote'), 'a line to share');
  const quote = async text => { await press('#share-quote'); await page.eval(text => { if (text) document.getElementById('quote-thought').value = text; }, text); }, thought = () => page.eval(() => document.getElementById('quote-thought').value);
  await quote('What a line'); await page.eval(() => { window.hold = true; window.release = null; }); await press('#quote-form [type=submit]'); await wait(() => window.release, 'the quote is on its way'); await back(); assert.deepEqual(await windows(), []); await shows('practice', 1, 'the line is typed on');
  // It could not be sent: it is said, and the words are still there.
  await page.eval(() => { const real = window.fetch; window.fetch = (url, options) => options?.method === 'POST' ? Promise.reject(new TypeError('offline')) : real(url, options); window.hold = false; document.getElementById('session-toast').textContent = ''; }); await page.eval(() => window.release()); await pause(300);
  await quote('Another thought'); await press('#quote-cancel'); await page.eval(() => { window.fetch = (url, options) => options?.method === 'POST' ? new Promise((_, reject) => { window.release = () => reject(new TypeError('offline')); }) : Promise.reject(new TypeError('offline')); window.release = null; document.getElementById('session-toast').hidden = true; });
  await quote('My own words'); await press('#quote-form [type=submit]'); await wait(() => window.release, 'and another'); await back(); await page.eval(() => window.release()); await wait(() => !document.getElementById('session-toast').hidden, 'the failure is told'); await quote(''); assert.equal(await thought(), 'My own words'); await back(); await back(); await shows('world', 0, 'home'); await left('and out');

  // Back from a book that is still on its way stops at the shelves, and the book does not come after all.
  await fresh(); await press('#nav-public'); await wait(() => document.querySelector('#public-books .book'), 'the library'); await page.eval(() => { const real = window.fetch; window.fetch = async (url, options) => { if (/workbooks\/[0-9a-f]{32}$/.test(url)) await new Promise(resolve => { window.release = resolve; }); return real(url, options); }; });
  await press('#public-books .book'); await wait(() => window.release && history.state.at === 2, 'a book on its way'); await back(); await shows('public', 1, 'the shelves'); await page.eval(() => window.release()); await pause(400); await shows('public', 1, 'still the shelves'); assert.equal(await page.eval(() => document.getElementById('public-detail').hidden), true); await back(); await shows('world', 0, 'home');

  // Forward to a book that somebody has taken out of the library meanwhile.
  await page.goto(`${base}?gone#book-${id}`, { settleMs:600 }); await wait(() => !document.getElementById('public-detail').hidden && history.state?.at === 2, 'the shared book'); await press('#public-back'); await shows('public', 1, 'the shelves');
  assert.equal(await page.eval(async id => (await fetch(`/api/workbooks/${id}`, { method:'DELETE', headers:{ 'X-Owner-Key':JSON.parse(localStorage.getItem('lingtype-published-keys'))[id] } })).ok, id), true); page.consoleErrors.length = 0;
  await forward(); await pause(600); await shows('public', 1, 'no such book: its shelf'); assert.equal(await page.eval(() => document.getElementById('public-detail').hidden), true); assert.ok(await page.eval(() => document.getElementById('public-message').textContent)); await back(); await shows('world', 0, 'home');
  assert.deepEqual(page.consoleErrors, []); console.log('back-navigation-browser: ok');
} finally { await browser.close(); }
