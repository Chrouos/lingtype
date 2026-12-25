// The world is the way in: things are gone up to with the pointer or the keyboard, and others are met at their seats.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { pause, world } from './helpers/world.mjs';
const browser = await Browser.launch();
try {
  const { page, shot, wait, hash, name, go, escape, click, spots } = await world(browser);

  // The world is the first thing seen: no page, no row of buttons.
  await shot('h0-world');
  assert.equal(await page.eval(() => [...document.querySelectorAll('main>.view')].filter(view => !view.hidden).map(view => view.id).join()), 'view-world');
  assert.equal(await page.eval(() => [...document.querySelectorAll('.nav button')].filter(button => button.offsetWidth > 1).length), 0);
  await wait(() => /At the coffee shop/.test(document.querySelector('[data-thing="chair"]')?.textContent), 'an easy first text');

  // The wheel brings the view nearer to what is under it, dragging moves it, and neither opens anything.
  const apart = at => Math.hypot(at.shelf[0] - at.board[0], at.shelf[1] - at.board[1]), wheel = (deltaY, [x, y]) => page.send('Input.dispatchMouseEvent', { type:'mouseWheel', x, y, deltaX:0, deltaY });
  const far = await spots(), aim = far.fire;
  for (let i = 0; i < 3; i++) await wheel(-120, aim); await pause(900);
  const close = await spots(); await shot('h0b-near');
  assert.ok(apart(close) > apart(far) * 1.6, `nearer: ${apart(far)} to ${apart(close)}`); assert.ok(Math.hypot(close.fire[0] - aim[0], close.fire[1] - aim[1]) < 40, `what is pointed at stays: ${aim} to ${close.fire}`);
  await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:700, y:500, button:'left', clickCount:1 });
  for (const x of [720, 760, 800]) await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x, y:500, button:'left', buttons:1 });
  await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:800, y:500, button:'left', clickCount:1 }); await pause(900);
  const moved = await spots(); assert.ok(Math.abs(moved.fire[0] - close.fire[0] - 100) < 30, `dragged: ${close.fire} to ${moved.fire}`); assert.equal(await page.eval(() => document.getElementById('view-world').hidden), false, 'a drag opens nothing');
  for (let i = 0; i < 6; i++) await wheel(120, aim); await wheel(-120, aim); await pause(900);
  assert.ok(apart(await spots()) < apart(far) * 1.1, 'and back again');

  // A click on empty ground leaves the view where it is, however often; only dragging moves it.
  const tap = async (x, y, from = [x, y]) => { await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:from[0], y:from[1], button:'left', clickCount:1 }); if (from[0] !== x) for (const k of [.3, .6, 1]) await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:from[0] + (x - from[0]) * k, y, button:'left', buttons:1 }); await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x, y, button:'left', clickCount:1 }); await pause(1800); };
  const still = await spots(), lawn = await page.eval(() => { const { left, bottom } = document.querySelector('[data-thing="me"]').getBoundingClientRect(); return [left - 190, bottom + 70]; });
  for (let i = 0; i < 3; i++) await tap(...lawn); const went = await spots(); assert.ok(Math.hypot(went.fire[0] - still.fire[0], went.fire[1] - still.fire[1]) < 3, `the view stayed: ${still.fire} to ${went.fire}`); assert.ok(await page.eval(() => document.querySelector('[data-thing="stall"]') && document.getElementById('world-ring').hidden), 'nothing opened');
  await tap(lawn[0] - 100, lawn[1], lawn); assert.ok(Math.abs((await spots()).fire[0] - went.fire[0] + 100) < 30, 'dragging works without coming nearer');
  for (let i = 0; i < 8; i++) await wheel(120, aim); await pause(300); for (let i = 0; i < 2; i++) await wheel(-120, aim); await pause(1200);

  // The book in hand is on show, and can be read or changed from there.
  assert.match(await page.eval(() => document.getElementById('carried').textContent), new RegExp(await page.eval(() => document.getElementById('carried').title)));
  assert.ok(await page.eval(() => document.getElementById('carried').title.length > 0 && document.getElementById('carried').getBoundingClientRect().width > 80), 'the book in hand is shown');
  await page.eval(() => document.getElementById('carried').click()); assert.ok(await page.eval(() => document.querySelector('#world-ring [data-read]') && document.querySelector('#world-ring [data-swap]')), 'read it or change it'); await pause(300); await shot('h1b-hand'); await page.eval(() => document.getElementById('carried').click()); assert.equal(await page.eval(() => document.getElementById('world-ring').hidden), true);
  // On a phone the whole card is in the window.
  for (const width of [360, 375, 390]) { await page.setViewport({ width, height:667, mobile:true }); await pause(300); await page.eval(() => document.getElementById('carried').click()); const box = await page.eval(() => { const box = document.getElementById('world-ring').getBoundingClientRect(); return { left:box.left, right:box.right }; }); assert.ok(box.left >= 0 && box.right <= width, `the card at ${width}: ${JSON.stringify(box)}`); await page.eval(() => document.getElementById('carried').click()); }
  await page.setViewport({ width:1440, height:900 }); await pause(300);

  // Going up to the bookcase opens it; Escape and a click on the world beside it both go back.
  await click('shelf'); await pause(500); assert.equal(await hash(), '#shelf'); await shot('h1-shelf');
  await escape(); await pause(200); assert.equal(await hash(), '#world');
  await go('slate'); await pause(500); assert.equal(await hash(), '#notebook');
  for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x:60, y:500, button:'left', clickCount:1 });
  await pause(1500); assert.equal(await hash(), '#world');

  // A double click opens a page and leaves it open. A press that began in the page and ends beside it does not close it.
  await go('shelf'); await escape(); await pause(1500); await click('shelf'); await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:60, y:500, button:'left', clickCount:2 }); await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:60, y:500, button:'left', clickCount:2 }); await pause(300); assert.equal(await hash(), '#shelf');
  await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:720, y:450, button:'left', clickCount:1 }); await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:60, y:500, button:'left', clickCount:1 }); await pause(300); assert.equal(await hash(), '#shelf');
  await escape(); await pause(1500); assert.equal(await hash(), '#world');

  // What looks like a way out is one: the balloon, and the signpost. The town is not in sight before that.
  const mouse = async (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button:type === 'mouseMoved' ? 'none' : 'left', clickCount:type === 'mouseMoved' ? 0 : 1 }), hit = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  await pause(6000); await shot('h5a-ways'); assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.thing:not(.person,.seat)')].filter(node => !node.matches(':hover,:focus-visible,.pointed,.near') && getComputedStyle(node).opacity !== '0').map(node => node.dataset.thing)), [], 'nothing says its name until it is pointed at');
  const [bx, by] = await page.eval(() => { const box = document.querySelector('[data-thing="balloon"]').getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 40]; });
  await hit(bx, by); await wait(() => document.querySelector('[data-thing="ground:beach"]'), 'the balloon leads out'); await escape(); await pause(2500);
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.thing')].map(node => node.dataset.thing).filter(id => id === 'library' || id.startsWith('cottage'))), [], 'at home there is only the house');
  const [sx, sy] = await page.eval(() => { const box = document.querySelector('[data-thing="road"]').getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 14]; });
  await hit(sx, sy); await wait(() => document.querySelector('[data-thing="self"]') && !document.getElementById('talk').hidden, 'the signpost is gone to on foot'); await wait(() => document.querySelector('[data-thing^="ground:"]'), 'and leads out to the town'); await pause(1500); await shot('h5a-out'); await page.eval(() => document.getElementById('nav-world').click()); await pause(300);
  assert.deepEqual(page.consoleErrors, []);
  console.log('home-browser: ok');
} finally { await browser.close(); }
