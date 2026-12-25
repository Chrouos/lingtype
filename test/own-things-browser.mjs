// A reader reports a book, takes back a comment of their own but not another's, and takes down the book they shared from its page.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8766/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const post = async (path, body, headers = {}) => { const response = await fetch(new URL(path, base), { method:'POST', headers:{ 'Content-Type':'application/json', ...headers }, body:JSON.stringify(body) }); assert.ok(response.ok, `${path}: ${response.status}`); return response.json(); };
const book = title => ({ format:'lingtype-workbook', version:1, lesson:{ title, text:'The cat sat by the window and watched the rain.', words:[], translations:{}, language:'en', license:'CC0' } });
const theirs = (await post('api/workbooks', book('Of somebody else'))).id, mine = 'd'.repeat(32), key = 'e'.repeat(64);
await post('api/workbooks', book('Of my own'), { 'X-Publication-Id':mine, 'X-Owner-Key':key });
await post(`api/workbooks/${theirs}/community/comments`, { author:'Other', text:'Written by another.' });
const browser = await Browser.launch();
try {
  const page = await browser.newPage(), errors = page.consoleErrors;
  const wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(`${what}: ${await page.eval(() => document.getElementById('public-detail-message')?.textContent)} ${JSON.stringify(errors)}`); };
  const press = async selector => { const [x, y] = await page.eval(selector => { const node = document.querySelector(selector); node.scrollIntoView({ block:'center' }); const { x, y, width, height } = node.getBoundingClientRect(); return [x + width / 2, y + height / 2]; }, selector); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button:type === 'mouseMoved' ? 'none' : 'left', clickCount:type === 'mouseMoved' ? 0 : 1 }); };
  const answer = async yes => { await wait(() => document.getElementById('ask-dialog').open, 'the question'); await press(yes ? '#ask-yes' : '#ask-no'); };
  await page.goto(base, { settleMs:300 }); await page.eval((id, key) => localStorage.setItem('lingtype-published-keys', JSON.stringify({ [id]:key })), mine, key);
  await page.goto(`${base}?theirs#book-${theirs}`, { settleMs:300 }); await wait(() => /Written by another/.test(document.getElementById('public-comment-list')?.textContent), 'their page');
  assert.equal(await page.eval(() => Boolean(document.getElementById('public-remove'))), false, 'nobody takes down the book of another');
  await page.eval(() => document.getElementById('public-report').focus()); await press('#public-report'); await wait(() => document.getElementById('public-report').disabled && /已送出檢舉/.test(document.getElementById('public-detail-message').textContent), 'the report is taken'); assert.equal(await page.eval(() => document.activeElement.id), 'public-link', 'the keyboard keeps a place');

  await page.eval(() => { document.getElementById('public-name').value = 'Me'; document.getElementById('public-comment').value = 'Written by me.'; }); await press('#public-comment-form [type=submit]');
  await wait(() => /Written by me/.test(document.getElementById('public-comment-list').textContent), 'my comment');
  const rows = () => page.eval(() => [...document.querySelectorAll('#public-comment-list li')].map(row => [row.textContent.includes('by me'), Boolean(row.querySelector('[data-remove-comment]')), Boolean(row.querySelector('[data-report-comment]'))]));
  assert.deepEqual((await rows()).sort(), [[false, false, true], [true, true, false]]);
  // Still theirs on another visit.
  await page.goto(`${base}?again#book-${theirs}`, { settleMs:300 }); await wait(() => document.querySelector('[data-remove-comment]'), 'my comment is known again');
  await press('[data-remove-comment]'); await answer(true); await wait(() => !/Written by me/.test(document.getElementById('public-comment-list').textContent), 'it is gone'); assert.deepEqual(await rows(), [[false, false, true]]);

  await page.goto(`${base}?mine#book-${mine}`, { settleMs:300 }); await wait(() => document.getElementById('public-remove'), 'my page'); assert.equal(await page.eval(() => Boolean(document.getElementById('public-report'))), false);
  await press('#public-remove'); await answer(false); await pause(300); assert.equal((await fetch(new URL(`api/workbooks/${mine}`, base))).status, 200, 'a no keeps it'); assert.equal(await page.eval(() => document.activeElement.id), 'public-remove', 'and the keyboard stays');
  await press('#public-remove'); await answer(true); await wait(() => !document.getElementById('public-shelf').hidden && document.getElementById('public-message').textContent.includes('已下架'), 'back on the shelf');
  assert.equal((await fetch(new URL(`api/workbooks/${mine}`, base))).status, 404); assert.equal(await page.eval(() => /Of my own/.test(document.getElementById('public-books').textContent)), false);
  assert.deepEqual(await page.eval(() => localStorage.getItem('lingtype-published-keys')), '{}');
  // On a phone the buttons still fit.
  await page.setViewport({ width:375, height:760 }); await page.goto(`${base}?phone#book-${theirs}`, { settleMs:500 }); await wait(() => document.getElementById('public-report'), 'on a phone'); assert.ok(await page.eval(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('public-report').getBoundingClientRect().right <= innerWidth));
} finally { await browser.close(); }
