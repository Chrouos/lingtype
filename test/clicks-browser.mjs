// What a click, a double click, a finger and a still pointer do in the world: the thing that is named, once.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1440, height:900 });
  const wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(what); };
  const start = async query => { await page.goto(`${base}?${query}`, { settleMs:500 }); await wait(() => document.documentElement.dataset.built && document.querySelector('[data-thing="shelf"]'), 'the world is built'); await pause(1800); };
  const mouse = (type, x, y, clickCount = 0) => page.send('Input.dispatchMouseEvent', { type, x, y, button:clickCount ? 'left' : 'none', clickCount });
  const twice = async (x, y) => { await mouse('mouseMoved', x, y); for (const n of [1, 2]) { await mouse('mousePressed', x, y, n); await mouse('mouseReleased', x, y, n); await pause(90); } };
  const under = id => page.eval(id => { const box = document.querySelector(`[data-thing="${id}"]`).getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 34]; }, id);
  const hash = () => page.eval(() => location.hash), near = () => page.eval(() => document.querySelector('.thing.near')?.dataset.thing || null), ring = () => page.eval(() => !document.getElementById('world-ring').hidden);
  const escape = async () => { await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', windowsVirtualKeyCode:27 }); await pause(1500); };

  // A double click opens a thing, and presses nothing in what it opened.
  await start('mouse');
  await twice(...await under('shelf')); await pause(500); assert.equal(await hash(), '#shelf'); await escape();
  const pet = await page.eval(() => document.documentElement.dataset.pet || ''); await twice(...await under('stall')); await pause(500); assert.equal(await hash(), '#shop'); assert.equal(await page.eval(() => document.documentElement.dataset.pet || ''), pet); await escape();
  const paint = () => page.eval(() => localStorage.getItem('lingtype-purse') || ''), was = await paint();
  await twice(...await under('room')); await pause(1500); assert.equal(await ring(), true, 'decorating'); assert.equal(await paint(), was, 'nothing was painted');
  // Putting the panel away leaves the room where it is.
  await pause(900); const [, before] = await under('shelf'); await mouse('mousePressed', 60, 450, 1); await mouse('mouseReleased', 60, 450, 1); await pause(900); assert.equal(await ring(), false); const [, after] = await under('shelf'); assert.ok(Math.abs(after - before) < 3, `the room stays: ${before} to ${after}`); assert.ok(await page.eval(() => document.querySelector('[data-thing="road"]') && document.querySelector('[data-thing="balloon"]') && document.getElementById('nav-world').hidden), 'and everything of the house is there again'); await escape();
  const [x, y] = await page.eval(() => { const box = document.getElementById('carried').getBoundingClientRect(); return [box.left + 20, box.top + 20]; }); await twice(x, y); await pause(200); assert.equal(await ring(), true, 'the book in hand stays open'); await escape();

  // When the view moves under a pointer that keeps still, the name moves on with it.
  const [cx, cy] = await under('chair'); await mouse('mouseMoved', 60, 450);
  for (let i = 0; i < 4; i++) { await page.send('Input.dispatchMouseEvent', { type:'mouseWheel', x:60, y:450, deltaX:0, deltaY:-120 }); await pause(60); } await pause(700);
  const [nx, ny] = await under('chair'), inside = nx > 0 && nx < 1440 && ny > 80 && ny < 900 ? [nx, ny] : [cx, cy]; await mouse('mouseMoved', ...inside); await pause(100);
  for (let i = 0; i < 8; i++) { await page.send('Input.dispatchMouseEvent', { type:'mouseWheel', x:inside[0], y:inside[1], deltaX:0, deltaY:120 }); await pause(60); } await pause(1200);
  const shown = await near(); await mouse('mouseMoved', inside[0] + 1, inside[1]); await pause(60); await mouse('mouseMoved', ...inside); assert.equal(shown, await near(), 'the name is of what is there now');

  // A finger: while names show one tap is enough; later the first tap names a thing and the second goes to it.
  await page.setViewport({ width:390, height:844, mobile:true }); await page.send('Emulation.setTouchEmulationEnabled', { enabled:true });
  const tap = async (x, y) => { await page.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y }] }); await page.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await pause(600); };
  await start('finger'); await wait(() => document.getElementById('world-things').dataset.quiet, 'the names fade');
  const slate = await under('slate'); await tap(slate[0], slate[1] - 14); assert.equal(await near(), 'slate', 'named'); assert.notEqual(await hash(), '#notebook');
  await tap(slate[0], slate[1] - 14); assert.equal(await hash(), '#notebook', 'the second tap goes there');
  await start('names'); const cat = await page.eval(() => { const box = document.querySelector('[data-thing="cat"]').getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; });
  assert.equal(await page.eval(() => document.getElementById('world-things').dataset.quiet || ''), '', 'names still show'); await tap(...cat); assert.equal(await hash(), '#cat', 'a name can be tapped');
  assert.deepEqual(page.consoleErrors, []); console.log('click checks passed');
} finally { await browser.close(); }
