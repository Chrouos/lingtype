// Run against a local server with an isolated Chrome profile.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
// The reader opens at #practice; the home page is the library.
const base = new URL('#practice', process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/').href;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage();
  await page.goto(base);
  for (let i = 0; i < 100 && !await page.eval(() => document.getElementById('lesson-chooser')?.hidden === false); i++) await sleep(100);
  assert.equal(await page.eval(() => document.getElementById('lesson-chooser').hidden), false);
  await page.eval(() => { document.getElementById('preview-start').click(); document.getElementById('nav-shelf').focus(); });
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', {type, key:'T', code:'KeyT', ...(type === 'keyDown' ? {text:'T'} : {}), windowsVirtualKeyCode:84});
  assert.equal(await page.eval(() => document.getElementById('typing').value), 'T', 'a letter still starts practice');
  const space = async () => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', {type, key:' ', code:'Space', ...(type === 'keyDown' ? {text:' '} : {}), windowsVirtualKeyCode:32}); };
  await page.eval(() => document.getElementById('pause').focus());
  await space();
  assert.equal(await page.eval(() => document.getElementById('typing').disabled), true, 'Space activates pause');
  assert.equal(await page.eval(() => document.getElementById('typing').value), 'T');
  await page.eval(() => document.getElementById('pause').focus());
  await space();
  assert.equal(await page.eval(() => document.getElementById('typing').disabled), false, 'Space activates resume');
  await page.eval(() => document.querySelector('#more-menu summary').focus());
  await space();
  assert.equal(await page.eval(() => document.getElementById('more-menu').open), true, 'Space opens a disclosure');
  await page.eval(() => document.getElementById('nav-shelf').focus());
  await space();
  assert.equal(await page.eval(() => document.getElementById('view-shelf').hidden), false, 'Space activates navigation');

  // By keyboard one goes on from what has just opened, and comes back to where one was.
  const at = () => page.eval(() => { const node = document.activeElement; return node.id || node.dataset.thing || (node.matches('.book') ? `book ${node.dataset.lesson}` : node.tagName); });
  const lands = async (wanted, what) => { for (let i = 0; i < 80 && await at() !== wanted; i++) await sleep(50); assert.equal(await at(), wanted, what); };
  const press = async (key, code, text) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', {type, key, code:key, ...(text && type === 'keyDown' ? {text} : {}), windowsVirtualKeyCode:code}); }, enter = () => press('Enter', 13, '\r'), escape = () => press('Escape', 27);
  await page.eval(() => { document.getElementById('more-menu').open = false; }); await lands('nav-shelf', 'a button that is still there keeps the focus');
  const book = await page.eval(() => { const node = [...document.querySelectorAll('#shelf-books .book')].at(-1); node.focus(); return node.dataset.lesson; });
  await enter(); await lands('book-open', 'the cover of the book');
  await escape(); await lands(`book ${book}`, 'back at the same book');
  await escape(); await lands('shelf', 'home, at the shelf');
  await enter(); await sleep(300); assert.notEqual(await at(), 'BODY', 'something on the shelf'); await escape(); await lands('shelf', 'home again');
  await page.eval(() => document.querySelector('[data-thing="slate"]').focus()); await enter(); await sleep(300);
  assert.equal(await page.eval(() => document.activeElement.closest('#view-notebook')?.id), 'view-notebook', 'inside the notebook'); assert.equal(await page.eval(() => document.activeElement.matches('input,textarea,select')), false, 'and not in a field');
  await escape(); await lands('slate', 'home, at the notebook');
  // Whoever walks off has left the thing at home, so the next Enter is not for it.
  if (await page.eval(() => document.documentElement.dataset.built)) { await press('ArrowUp', 38); await sleep(200); assert.equal(await at(), 'BODY', 'nothing is held on a walk'); }
  // A pointer leaves the focus alone.
  await page.eval(() => document.activeElement.blur()); const press2 = async selector => { const [x, y] = await page.eval(selector => { const box = document.querySelector(selector).getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; }, selector); for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', {type, x, y, button:'left', clickCount:1}); };
  await press2('#nav-notebook'); await sleep(200); await press2('#nav-world'); await sleep(600); assert.ok(['BODY', 'main-content'].includes(await at()), 'nothing is focused after the mouse');
  assert.deepEqual(page.consoleErrors, []);
  await page.close();
  console.log('keyboard controls and quick typing passed');
} finally { await browser.close(); }
