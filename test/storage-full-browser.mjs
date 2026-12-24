// A browser that is full: nothing is said to be bought or changed that was not kept. And what is said before a text nobody can type.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:860 });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`{ const keep = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (this === localStorage && window.full) throw new DOMException('full', 'QuotaExceededError'); return keep.call(this, key, value); }; }` });
  const wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(`${what} ${JSON.stringify(page.consoleErrors)}`); };
  const press = selector => page.eval(selector => document.querySelector(selector).click(), selector), toast = () => page.eval(() => { const node = document.getElementById('session-toast'); return node.checkVisibility() ? node.textContent : ''; }), hush = () => page.eval(() => { const node = document.getElementById('session-toast'); node.hidden = true; node.textContent = ''; });
  await page.goto(base, { settleMs:800 }); await page.eval(() => { localStorage.clear(); localStorage.setItem('lingtype-companion', JSON.stringify({ chars:8000, worn:'', goal:10 })); localStorage.setItem('lingtype-look', '000000'); localStorage.setItem('lingtype-reader-name', 'Ann'); });
  await page.goto(`${base}?full`, { settleMs:800 }); await wait(() => document.querySelector('[data-thing="stall"]'), 'the stall'); const kept = () => page.eval(() => JSON.stringify(localStorage)); const before = await kept(); await page.eval(() => { window.full = true; });

  await press('[data-thing="stall"]'); await wait(() => document.querySelector('[data-ware="shiba"]'), 'the shop'); await press('[data-ware="shiba"]'); await press('[data-take]');
  const foot = () => page.eval(() => document.querySelector('.shop-foot p').textContent); assert.match(await foot(), /沒有買成/); assert.doesNotMatch(await foot(), /買下麻糬/); assert.equal(await page.eval(() => document.getElementById('purse').textContent), '400');
  await press('[data-ware="cat"]'); await press('#nav-world'); await wait(() => document.querySelector('[data-thing="cat"]'), 'home'); assert.match(await page.eval(() => document.querySelector('[data-thing="cat"]').textContent), /墨墨/);
  // In front of the mirror and in the room it is said over the world.
  await hush(); await press('[data-thing="me"]'); await pause(300); await press('[data-part="top"][data-step="1"]'); assert.match(await toast(), /換回原樣/); await hush();
  await page.eval(() => { const name = document.getElementById('look-name'); name.value = 'Bea'; name.dispatchEvent(new Event('change', { bubbles:true })); }); assert.equal(await page.eval(() => document.getElementById('look-name').value), 'Ann'); assert.match(await toast(), /換回原樣/); await hush();
  await press('#nav-cat'); await press('[data-wear="scarf"]'); assert.equal(await page.eval(() => document.querySelector('[data-wear="scarf"]').getAttribute('aria-pressed')), 'false'); assert.match(await toast(), /換回原樣/);
  assert.equal(await kept(), before, 'nothing has changed'); assert.deepEqual(page.consoleErrors, []);

  // Where only a setting is lost it is said once.
  await page.goto(`${base}?once`, { settleMs:800 }); await page.eval(() => { window.full = true; }); await wait(() => document.querySelector('[data-thing="stall"]'), 'home again'); await hush();
  await press('#sound-toggle'); await wait(() => /無法儲存/.test(document.getElementById('session-toast').textContent), 'said in the world'); await hush(); await press('#sound-toggle'); await pause(200); assert.equal(await toast(), '');

  // A text without English is asked about, kept if wanted, and a mixed one is not asked about.
  await page.goto(`${base}?text#import`, { settleMs:800 }); const put = text => page.eval(text => { document.getElementById('import-text').value = text; document.getElementById('import-form').requestSubmit(); }, text), shelf = () => page.eval(() => document.querySelectorAll('#lesson option').length), many = await shelf();
  const asking = () => page.eval(() => document.getElementById('ask-dialog').open ? document.getElementById('ask-text').textContent : '');
  await put('今天天氣很好，我們去公園散步。'); await wait(() => document.getElementById('ask-dialog').open, 'the question'); assert.match(await asking(), /沒有英文字母/); assert.equal(await shelf(), many, 'nothing is saved yet');
  await press('#ask-no'); await pause(150); assert.equal(await shelf(), many); assert.equal(await page.eval(() => document.getElementById('import-text').value), '今天天氣很好，我們去公園散步。', 'the text is still there');
  await put('今天天氣很好，我們去公園散步。'); await press('#ask-yes'); await wait(() => !document.getElementById('lesson-chooser').hidden && !document.getElementById('view-practice').hidden, 'the book'); assert.equal(await shelf(), many + 1);
  await press('#nav-shelf'); await press('#shelf-import'); await put('apple 蘋果'); await pause(200); assert.equal(await asking(), ''); assert.equal(await shelf(), many + 2);
  assert.deepEqual(page.consoleErrors, []); console.log('storage-full-browser: ok');
} finally { await browser.close(); }
