// With no room left in the browser, what is typed on a page stays there while the same book is read on at a table.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { guest } from './helpers/table.mjs';
const browser = await Browser.launch();
try {
  const part = n => `The dog of page ${n} ran down to the river. Then it slept there until the night came. In the morning it went home again.`, sections = [1, 2].map(n => ({ title:`Chapter ${n}`, text:[1, 2, 3, 4].map(i => part(n * 10 + i)).join('\n\n') }));
  const own = { id:'own', title:'The dog', custom:true, sections, text:sections.map(one => one.text).join('\n\n'), words:[], translations:{} }, cat = await guest(browser, 'Cat', { seat:null, read:{ own:{ section:'0', at:0, read:{} } }, store:{ 'lingtype-custom-lessons':JSON.stringify([own]) } }), look = (check, ...more) => cat.page.eval(check, ...more);
  await cat.sit(); await cat.press('#world-ring [data-read]'); await cat.wait(() => document.querySelector('.current-sentence')?.getClientRects().length, 'the text');
  // The whole text, of which no page is ever counted as read at the table.
  await look(() => { const pick = document.getElementById('section-mode'); pick.value = 'all'; pick.dispatchEvent(new Event('change', { bubbles:true })); document.getElementById('typing').focus(); });
  await look(() => { const keep = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === 'lingtype-progress') throw new DOMException('full', 'QuotaExceededError'); return keep.call(this, key, value); }; });
  await cat.type('The dog of page 11 ran'); await cat.pause(600); await cat.press('#nav-world');
  await cat.wait(() => [...document.querySelectorAll('.thing.person')].some(node => node.querySelector('.tag-name')?.textContent.trim().replace(/Lv \d+$/, '') === '我'), 'the reader on the seat'); await look(() => { if (!document.querySelector('#world-ring [data-read]')) [...document.querySelectorAll('.thing.person')].find(node => node.querySelector('.tag-name')?.textContent.trim().replace(/Lv \d+$/, '') === '我').click(); });
  await cat.group(); await cat.press('[data-round-open="desk"]'); await cat.phase('read', 1); await cat.act('way'); while (await look(() => document.getElementById('together').dataset.phase === 'read')) { await look(() => document.querySelector('#together [data-do="line"]')?.click()); await cat.pause(150); }
  await cat.phase('pick'); assert.ok(await look(() => JSON.parse(localStorage.getItem('lingtype-reading')).own.at) > 0, 'the book has gone on');
  assert.equal(await look(() => document.getElementById('typing').value), 'The dog of page 11 ran', 'what could not be kept is still on its page');
  assert.deepEqual(cat.page.consoleErrors, []);
} finally { await browser.close(); }
