// Out at the board tables: a book chosen there is read there, whoever one plays against sits across, and a seat asks no more than it must.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:800 });
  const wait = async (check, what, ...more) => { for (let i = 0; i < 150; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(what); };
  const press = async selector => { await wait(selector => document.querySelector(selector), selector, selector); await page.eval(selector => document.querySelector(selector).click(), selector); };
  const seats = () => page.eval(() => [...document.querySelectorAll('.thing.person')].map(node => [node.dataset.thing, node.textContent]));
  await page.goto(base, { settleMs:1200 }); await wait(() => document.documentElement.dataset.built, 'the world');
  await press('[data-thing="balloon"]'); await wait(() => document.querySelector('[data-thing="ground:pavilion"]'), 'the map'); await pause(1200); await press('[data-thing="ground:pavilion"]'); await wait(() => document.querySelector('.thing[data-thing="table:2"]') && document.querySelector('[data-thing="self"]'), 'on foot at the tables'); await pause(800);

  // On foot: the shelf, a book, its first line, and up again, all without leaving the place.
  await press('#carried'); await press('[data-swap]'); await press('#shelf-books .book'); await wait(() => !document.getElementById('lesson-chooser').hidden, 'the book'); await press('#preview-start');
  await wait(() => document.documentElement.dataset.place === 'reading' && document.querySelector('.thing.person[data-thing^="seat:pavilion:"]'), 'reads on a seat there'); assert.equal(await page.eval(() => document.getElementById('world-ring').hidden), true, 'nothing lies over the text');
  await press('#nav-world'); await wait(() => document.querySelector('.thing[data-thing="table:2"]'), 'still at the tables'); await press('#nav-world'); await wait(() => document.querySelector('[data-thing="self"]') && document.querySelector('.thing[data-thing="table:2"]'), 'on foot there again');

  // With every seat taken one reads standing there, and the place stays in sight beside the text: the reader is drawn within the window, and so is the pavilion.
  // One address may not fill a place, so the page is told of ten readers there.
  await page.eval(() => { const plain = window.fetch; window.full = true; window.fetch = async (address, ...more) => { const response = await plain(address, ...more); if (!/places\/town\/sync/.test(String(address))) return response; const data = await response.json(); if (window.full) data.around = Array.from({ length:10 }, (_, seat) => ({ id:`f${seat}`.padEnd(16, '0'), seat, place:'pavilion', name:`Guest ${seat}`, look:'124103', status:'book', to:'', note:'', title:'', at:0, of:0, level:1, x:0, z:0, turn:0 })); return new Response(JSON.stringify(data), { status:response.status, headers:{ 'Content-Type':'application/json' } }); }; });
  await wait(() => document.querySelectorAll('.thing.person:not(.resident)').length >= 8, 'a full house'); await press('#carried'); await press('[data-swap]'); await press('#shelf-books .book'); await press('#preview-start');
  await wait(() => document.documentElement.dataset.place === 'reading', 'reads standing'); await pause(1500); assert.equal(await page.eval(() => document.querySelectorAll('.thing.person[data-thing^="seat:"]').length), 0, 'on nobody\'s seat'); if (process.env.SEAT_SHOTS) await page.screenshot({ path:`${process.env.SEAT_SHOTS}/full.png` });
  await page.eval(() => { window.full = false; }); await press('#nav-world'); await wait(() => document.querySelector('[data-thing="self"]') && document.querySelectorAll('.thing.person:not(.resident)').length < 3, 'up again, and the others have gone');

  // Written anew in another language, a panel keeps what was typed, what was unfolded and where the keyboard is.
  const speak = async code => { await page.eval(code => { const choice = document.getElementById('language'); choice.focus(); choice.value = code; choice.dispatchEvent(new Event('change', { bubbles:true })); }, code); await pause(200); return page.eval(() => document.activeElement.id); };
  await press('#carried'); assert.equal(await speak('ja'), 'language'); assert.match(await page.eval(() => document.getElementById('world-ring').textContent), /席を探して読む/); await speak('zh'); await press('#carried');

  // At a table the game comes first; the rest is one press away, one thing at a time.
  await press('[data-thing="table:2"]'); await wait(() => document.querySelector('#tables-dialog[open] [data-rival="easy"]'), 'who to play with'); await page.eval(() => document.getElementById('tables-dialog').close()); await wait(() => document.querySelector('#world-ring [data-tables]'), 'what to do on the seat');
  const seen = () => page.eval(() => [...document.querySelectorAll('#world-ring :is(button,input):not(.ring-shut)')].filter(node => node.checkVisibility()).length);
  assert.ok(await seen() <= 3, `${await seen()} things to press at once`); assert.ok(await page.eval(() => document.querySelector('#world-ring [data-tables]').matches('.main:first-child')), 'the game first');
  await press('[data-fold="task"] summary'); await press('[data-mood="happy"]'); await pause(200); assert.ok(await page.eval(() => document.querySelector('[data-fold="task"]').open && document.querySelector('[data-fold="task"] summary .pixels')), 'stays open, and tells how one feels');
  await page.eval(() => { const field = document.querySelector('#world-ring [data-note] input'); field.value = 'half a li'; const choice = document.getElementById('language'); choice.value = 'ja'; choice.dispatchEvent(new Event('change', { bubbles:true })); }); await wait(() => /今の気分/.test(document.querySelector('[data-fold="task"] summary').textContent), 'the panel in the new language'); assert.equal(await page.eval(() => document.querySelector('#world-ring [data-note] input').value), 'half a li');
  await page.eval(() => { const choice = document.getElementById('language'); choice.value = 'zh'; choice.dispatchEvent(new Event('change', { bubbles:true })); }); await wait(() => /心情/.test(document.querySelector('[data-fold="task"] summary').textContent), 'and back');
  await press('[data-fold="acts"] summary'); await pause(100); assert.deepEqual(await page.eval(() => [...document.querySelectorAll('#world-ring details[open]')].map(node => node.dataset.fold)), ['acts']);

  await press('#world-ring [data-rounds]'); await wait(() => document.querySelector('#world-ring [data-round-open]') && document.querySelector('#world-ring [data-tables]')?.checkVisibility(), 'the board games are among what is played together'); assert.equal(await speak('ja'), 'language'); assert.ok(await page.eval(() => Boolean(document.querySelector('#world-ring [data-tables]')))); await speak('zh'); await press('.ring-shut'); await page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => /我/.test(node.textContent)).click());

  await page.eval(() => document.querySelector('.thing.person.resident').click()); await wait(() => document.getElementById('echo-text'), 'somebody out of a book'); await page.eval(() => { document.getElementById('echo-text').value = 'Hel'; document.querySelector('#world-ring .echo details').open = true; });
  assert.equal(await speak('ja'), 'language'); assert.deepEqual(await page.eval(() => [document.getElementById('echo-text').value, document.querySelector('#world-ring .echo details').open]), ['Hel', true]); await speak('zh'); await press('.ring-shut'); await page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => /我/.test(node.textContent)).click());

  // The baker sits down across from the reader, once, and gets up when the game is given up.
  const own = Number((await seats()).find(([, text]) => /我/.test(text))[0].split(':')[2]), facing = `seat:pavilion:${own ^ 1}`, baker = async () => (await seats()).filter(([, text]) => /麵包師傅/.test(text)).map(([id]) => id); assert.deepEqual(await baker(), []);
  await press('#world-ring [data-tables]'); await press('[data-rival="easy"]'); await wait(() => document.querySelector('#tables-dialog[open] .tables-board'), 'the board'); await page.eval(() => document.getElementById('tables-dialog').close()); await wait(id => /麵包師傅/.test(document.querySelector(`.thing.person[data-thing="${id}"]`)?.textContent), 'the baker across', facing);
  assert.deepEqual(await baker(), [facing]); const all = (await seats()).map(([id]) => id); assert.equal(new Set(all).size, all.length, 'one to a seat');
  await press(`[data-thing="${facing}"]`); await wait(() => document.querySelector('#tables-dialog[open] .tables-board'), 'pressing them leads to the game');
  await page.eval(() => { window.confirm = () => true; }); await press('[data-resign]'); await pause(300); if (await page.eval(() => document.getElementById('ask-dialog')?.open)) await page.eval(() => document.querySelector('#ask-dialog button.primary, #ask-dialog button:last-child').click());
  await wait(() => document.querySelector('#tables-dialog[open] [data-rival]'), 'given up'); await page.eval(() => document.getElementById('tables-dialog').close()); await pause(500); assert.deepEqual(await baker(), [], 'nobody sits on at a table without a game');
  assert.deepEqual(page.consoleErrors.filter(text => !/WebGL/.test(text)), []);
} finally { await browser.close(); }
