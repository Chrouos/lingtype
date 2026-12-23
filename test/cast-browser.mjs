// A reader makes a character and sends it out; it is met where it went, recommends its book, and can be called back.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.CAST_SHOTS;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:860 });
  const shot = name => shots ? page.screenshot({ path:`${shots}/${name}.png` }) : null;
  const wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(`${what} ${JSON.stringify(page.consoleErrors)}`); };
  const go = id => page.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id);
  const press = (selector, i = 0) => page.eval((selector, i) => document.querySelectorAll(selector)[i].click(), selector, i);
  const fill = (name, value, kind = 'input') => page.eval((name, value, kind) => { const field = document.querySelector(`#cast-form [name="${name}"]`); field.value = value; field.dispatchEvent(new Event(kind, { bubbles:true })); }, name, value, kind);
  const status = () => page.eval(() => document.getElementById('cast-status').textContent);
  const out = async () => Object.entries((await (await fetch(`${base}api/characters`)).json()).places).flatMap(([place, here]) => here.map(one => ({ place, ...one })));

  await page.goto(base, { settleMs:1500 }); await page.eval(() => { localStorage.clear(); });
  await page.goto(`${base}?cast=1`, { settleMs:1500 }); await wait(() => document.querySelector('[data-thing="me"]'), 'the house');
  await go('me'); await wait(() => !document.getElementById('wardrobe').hidden && document.querySelector('[data-cast-add]'), 'the wardrobe');
  assert.equal(await page.eval(() => document.getElementById('cast-form').hidden), true, 'nothing to fill in before there is a character');
  const own = await page.eval(() => localStorage.getItem('lingtype-look'));

  // Without a name it does not go out, and nothing is sent before the reader says so.
  await press('[data-cast-add]'); await press('[data-cast-send]'); await pause(200);
  assert.match(await status(), /名字/); assert.deepEqual(await out(), []);
  await fill('name', '<b>Mr. Fog</b>'); await fill('line', 'Read slowly, then again.'); await fill('often', 'tea', 'change'); await fill('sometimes', 'dance', 'change');
  const book = await page.eval(() => [...document.querySelectorAll('#cast-form [name="book"] option')].find(option => option.textContent === 'The Time Machine').value); await fill('book', book, 'change');
  await press('[data-part="hat"][data-step="1"]'); await pause(700); await shot('c1-editor');
  assert.equal(await page.eval(() => localStorage.getItem('lingtype-look')), own, 'dressing a character leaves the reader as they were');
  assert.deepEqual(await out(), []);
  await press('[data-cast-send]'); await wait(() => /現在在/.test(document.getElementById('cast-status').textContent), 'it is out');
  let [one] = await out();
  assert.deepEqual([one.name, one.line, one.does, one.title], ['<b>Mr. Fog</b>', 'Read slowly, then again.', ['tea', 'dance'], 'The Time Machine']);
  await fill('line', 'Read slowly.'); assert.match(await status(), /還沒更新/);
  await press('[data-cast-send]'); await wait(() => /現在在/.test(document.getElementById('cast-status').textContent), 'it is brought up to date'); [one] = await out(); assert.equal(one.line, 'Read slowly.');
  await page.setViewport({ width:390, height:780, mobile:true }); await pause(500); await shot('c2-phone');
  assert.ok(await page.eval(() => { const box = document.getElementById('wardrobe').getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; }), 'the editor fits a phone');
  assert.ok(await page.eval(() => { document.querySelector('[data-cast-back]').scrollIntoView({ block:'nearest' }); const box = document.querySelector('[data-cast-back]').getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; }), 'every button can be reached on a phone');
  await page.setViewport({ width:1280, height:860 });

  // Met in its place, by anyone who goes there.
  await page.eval(() => document.getElementById('nav-world').click()); await pause(300); await go('balloon'); await pause(400); await go(`ground:${one.place}`);
  await wait(name => [...document.querySelectorAll('.thing.resident .tag-name')].some(node => node.textContent.includes(name)), 'the character is there', one.name);
  await pause(2500); await shot('c3-place');
  assert.ok(await page.eval(() => document.querySelectorAll('.thing.resident').length) <= 4);
  const meet = () => page.eval(name => [...document.querySelectorAll('.thing.resident')].find(node => node.textContent.includes(name)).click(), one.name);
  await meet(); await pause(300); await shot('c4-meet');
  assert.match(await page.eval(() => document.getElementById('world-ring').textContent), /Read slowly\..*The Time Machine/s);
  assert.ok(await page.eval(() => { const box = document.getElementById('world-ring').getBoundingClientRect(); return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight; }), 'what can be done is seen whole');
  await press('#world-ring [data-open]'); await wait(() => !document.getElementById('public-detail').hidden && /The Time Machine/.test(document.getElementById('public-detail').textContent), 'its book opens');
  assert.equal(await page.eval(() => document.querySelectorAll('.thing').length), 0);

  // Called back, it is gone for everyone but kept here.
  await page.goto(`${base}?cast=2`, { settleMs:1500 }); await wait(() => document.querySelector('[data-thing="me"]'), 'the house again'); await go('me'); await wait(() => document.querySelector('[data-cast="0"]'), 'the character is kept');
  await press('[data-cast="0"]'); await press('[data-cast-back]'); await wait(() => !document.querySelector('[data-cast-back]'), 'called back');
  assert.deepEqual(await out(), []); assert.equal(await page.eval(() => document.querySelector('#cast-form [name="name"]').value), one.name);
  assert.deepEqual(page.consoleErrors, []);
  console.log('character checks passed');
} finally { await browser.close(); }
