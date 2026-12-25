// A book lies closed, opens at the reader's page, and is read from the page it is open at.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.BOOK_SHOTS;
const browser = await Browser.launch(), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  const page = await browser.newPage(); await page.setViewport({ width:1200, height:800, mobile:false });
  const wait = async (check, what) => { for (let i = 0; i < 100; i++) { if (await page.eval(check)) return; await pause(100); } throw new Error(`Timed out: ${what}`); };
  const press = id => page.eval(name => document.getElementById(name).click(), id);
  const shown = () => page.eval(() => [...document.querySelectorAll('#lesson-chooser :is(.btn,.book-front,.leaf,.book-list)')].filter(node => node.offsetParent && !(node.closest('.menu-list'))).map(node => node.id || node.className));
  const shot = async name => { if (shots) { await pause(600); await page.screenshot({ path:`${shots}/book-${name}.png` }); } };
  await page.goto(base, { settleMs:800 });
  await press('nav-public'); await wait(() => [...document.querySelectorAll('#public-books .book')].some(node => /Alice/.test(node.textContent)), 'library');
  await page.eval(() => [...document.querySelectorAll('#public-books .book')].find(node => /Alice/.test(node.textContent)).click());
  await wait(() => document.getElementById('add-public-book'), 'book'); await press('add-public-book');
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'on the shelf');
  assert.deepEqual(await shown(), ['book-open'], 'only the cover asks for anything'); await shot('closed');

  await press('book-open'); assert.deepEqual(await shown(), ['leaf-left', 'leaf-right', 'preview-start']); await shot('open');
  assert.equal(await page.eval(() => document.getElementById('leaf-back').disabled), true);
  const foot = () => page.eval(() => `${document.getElementById('leaf-on').offsetTop}/${document.getElementById('view-practice').offsetHeight}`), low = await foot();
  await press('leaf-on'); await press('leaf-on'); assert.equal(await foot(), low, 'the book keeps its size as it is turned');
  assert.deepEqual(await shown(), ['leaf-left', 'leaf-right', 'book-here'], 'elsewhere one reads from there'); await shot('further');
  const first = await page.eval(() => document.querySelector('#lesson-chooser .leaf p:not(.on)').textContent);
  await press('book-here'); await wait(() => document.getElementById('practice-content')?.hidden === false, 'reading');
  assert.ok(first.startsWith((await page.eval(() => document.getElementById('article-text').textContent)).trim().slice(0, 30)), 'the reading begins with the page');

  // Looked up from the text it is open at its contents; turned to the front it can be started over.
  await page.eval(() => document.getElementById('typing').focus());
  for (const char of first.slice(0, 12)) await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:char, text:char });
  await press('choose-lesson'); assert.deepEqual(await shown(), ['book-list']); await shot('contents');
  await press('book-contents'); assert.deepEqual(await shown(), ['leaf-left', 'leaf-right', 'preview-start'], 'open where one was');
  // Looking something up in the contents keeps the page, and the arrow keys go on past a button that has gone.
  const number = () => page.eval(() => document.querySelector('.leaf-number').textContent), key = async (key, code) => { await page.send('Input.dispatchKeyEvent', { type:'keyDown', key, code:key, windowsVirtualKeyCode:code }); await page.send('Input.dispatchKeyEvent', { type:'keyUp', key, code:key, windowsVirtualKeyCode:code }); };
  await press('leaf-first'); for (let i = 0; i < 3; i++) await key('ArrowRight', 39); assert.equal(await number(), '7', 'three turns with the keys');
  await press('book-contents'); await press('book-contents'); assert.equal(await number(), '7', 'the contents keep the page');
  await press('leaf-first'); assert.deepEqual(await shown(), ['leaf-left', 'leaf-right', 'book-restart']); await shot('front');
  await page.eval(() => { document.getElementById('book-menu').open = true; }); await shot('menu');
  await press('book-shut'); assert.deepEqual(await shown(), ['book-open']);
  assert.equal(await page.eval(() => document.getElementById('book-menu').open), false, 'the rest is put away again');
  // A move is a copy above the page: it is there at once, never two at a time, and leaves nothing behind.
  const moving = () => page.eval(() => document.querySelectorAll('.turn-stage').length);
  await page.eval(() => { document.getElementById('book-open').click(); }); assert.equal(await moving(), 1, 'the cover swings');
  await page.eval(() => { for (const id of ['leaf-on', 'leaf-on', 'leaf-back', 'book-shut', 'book-open', 'leaf-on']) document.getElementById(id).click(); }); assert.equal(await moving(), 1, 'a hurried reader sees the last move');
  await wait(() => !document.querySelector('.turn-stage'), 'the page lands'); assert.equal(await page.eval(() => getComputedStyle(document.getElementById('view-practice')).opacity), '1');
  await page.send('Emulation.setEmulatedMedia', { features:[{ name:'prefers-reduced-motion', value:'reduce' }] });
  await press('book-shut'); assert.equal(await moving(), 0, 'nothing moves for who asked for stillness');
  await page.send('Emulation.setEmulatedMedia', { features:[] });
  // The last two have no pointer, so the signs carry their names.
  for (const [width, height, mobile, touch] of [[390, 800, true], [1200, 640, false], [1024, 768, true, true], [390, 664, true, true]]) {
    await page.setViewport({ width, height, mobile }); await page.send('Emulation.setTouchEmulationEnabled', { enabled:Boolean(touch) }); await press('book-open'); await pause(300); await shot(`open-${width}-${height}`);
    assert.ok(await page.eval(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
    assert.ok(await page.eval(() => { const view = document.getElementById('view-practice'); return view.scrollHeight <= view.clientHeight + 1; }), 'the open book fits its window');
    // The dark ground that the text brings while it is typed over the scene is not laid on the paper.
    assert.equal(await page.eval(() => getComputedStyle(document.getElementById('view-practice'), '::before').content), 'none', 'the paper is light');
    await press('book-shut'); await pause(300); await shot(`closed-${width}-${height}`);
    assert.ok(await page.eval(() => { const box = document.querySelector('.book-tools').getBoundingClientRect(); return box.bottom <= innerHeight; }), 'the signs under the cover are in the window');
  }
  console.log('book browser checks passed');
} finally { await browser.close(); }
