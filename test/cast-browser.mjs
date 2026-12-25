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
  await wait(() => /現在在/.test(document.getElementById('cast-status').textContent), 'where it is is told after a visit begins anew as well');
  await press('[data-cast="0"]'); await press('[data-cast-back]'); await wait(() => !document.querySelector('[data-cast-back]'), 'called back');
  assert.deepEqual(await out(), []); assert.equal(await page.eval(() => document.querySelector('#cast-form [name="name"]').value), one.name);
  // The numbers are those of whoever is shown, also before anything is pressed. Hats and hair say their names instead of a number.
  await page.eval(() => { const kept = JSON.parse(localStorage.getItem('lingtype-cast')); kept.list[0].look = '000000'; localStorage.setItem('lingtype-cast', JSON.stringify(kept)); localStorage.setItem('lingtype-look', '123321'); });
  await page.goto(`${base}?cast=count`, { settleMs:1500 }); await wait(() => document.querySelector('[data-thing="me"]'), 'the house once more'); await go('me'); await wait(() => document.querySelector('[data-cast="0"]'), 'both of them');
  const counts = () => page.eval(() => [...document.querySelectorAll('[data-of]')].map(node => /^\d/.test(node.textContent) ? parseInt(node.textContent, 10) : node.textContent).join()), mine = await counts(); assert.equal(mine, '紅色小帽,齊耳短髮,4,2,4,3');
  await press('[data-cast="0"]'); assert.equal(await counts(), '不戴,光頭,1,1,1,1', 'the numbers of the character'); await press('[data-cast="-1"]'); assert.equal(await counts(), mine, 'and of the reader again');
  // Deleting asks first, by name. No, by the button or by Escape, changes nothing; yes takes it out of the world too.
  await press('[data-cast="0"]'); await press('[data-cast-send]'); await wait(() => document.querySelector('[data-cast-back]'), 'out once more'); const saved = () => page.eval(() => localStorage.getItem('lingtype-cast')), before = await saved(), question = () => page.eval(() => document.getElementById('ask-dialog').open && document.getElementById('ask-text').textContent);
  await press('[data-cast-remove]'); assert.match(await question(), /<b>Mr\. Fog<\/b>.*無法復原.*也會跟著離開/s); assert.equal(await page.eval(() => document.getElementById('ask-yes').textContent), '刪除'); await pause(300); await shot('c4-delete'); await press('#ask-no'); await pause(200);
  await press('[data-cast-remove]'); await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', code:'Escape', windowsVirtualKeyCode:27 }); await page.send('Input.dispatchKeyEvent', { type:'keyUp', key:'Escape', code:'Escape', windowsVirtualKeyCode:27 }); await pause(300);
  assert.equal(await question(), false); assert.equal(await page.eval(() => document.getElementById('wardrobe').hidden), false, 'still at the wardrobe'); assert.equal(await saved(), before); assert.equal((await out()).length, 1);
  await press('[data-cast-remove]'); await press('#ask-yes'); await wait(() => !document.querySelector('[data-cast="0"]'), 'deleted'); assert.deepEqual(await out(), []); assert.equal(await counts(), mine);
  // While the door is open, friends find the pet in what it wears now.
  const ownerKey = 'p'.repeat(40), { code } = await (await fetch(`${base}api/homes`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ ownerKey, name:'Ann', look:'000000', worn:'', books:[], stats:{ chars:1, minutes:1, days:1 } }) })).json(), worn = async () => (await (await fetch(`${base}api/homes/${code}`)).json()).worn;
  await page.eval((ownerKey, code) => { localStorage.setItem('lingtype-home', JSON.stringify({ ownerKey, code })); localStorage.setItem('lingtype-companion', JSON.stringify({ chars:1000000, worn:'', goal:10 })); }, ownerKey, code);
  await page.goto(`${base}?cast=3#cat`, { settleMs:1500 }); await wait(() => document.querySelector('[data-wear="scarf"]'), 'the clothes'); await pause(2000); assert.equal(await worn(), '');
  await press('[data-wear="scarf"]'); let now; for (let i = 0; i < 40 && now !== 'scarf'; i++) { await pause(200); now = await worn(); } assert.equal(now, 'scarf');
  assert.deepEqual(page.consoleErrors, []);
  console.log('character checks passed');
} finally { await browser.close(); }
