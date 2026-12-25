// A table of the pavilion is where one plays: two readers meet at it, a third looks on, and nobody who gets up loses a game.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { base, pause, shots } from './helpers/world.mjs';
const open = [], post = (path, body) => fetch(`${base}api/${path}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }).then(response => response.json());
// The people out of books sit elsewhere every twenty minutes: here at the table nobody else needs, so each other seat stays free.
const clock = '{ const real = Date.now.bind(Date), from = real(); Date.now = () => 1470047 * 1200000 + 60000 + real() - from; }';
async function reader(name, size = { width:1440, height:900 }, more = '') {
  const browser = await Browser.launch(); open.push(browser); const page = await browser.newPage(); await page.setViewport(size);
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`${clock} localStorage.setItem('lingtype-reader-name', '${name}'); localStorage.setItem('lingtype-language', 'zh'); window.confirm = () => true; ${more}` }); await page.goto(base, { settleMs:800 });
  const wait = async (check, what, ...args) => { for (let i = 0; i < 250; i++) { if (await page.eval(check, ...args)) return; await pause(100); } assert.fail(`${name}: ${what}`); };
  const one = { page, wait, tap:async selector => { await wait(selector => document.querySelector(selector), selector, selector); await page.eval(selector => document.querySelector(selector).click(), selector); }, thing:id => one.tap(`[data-thing="${id}"]`), text:selector => page.eval(selector => document.querySelector(selector)?.innerText ?? '', selector),
    has:(selector, what) => wait(selector => document.querySelector(selector), what, selector), close:async () => { await one.tap('#tables-dialog [data-close]'); await wait(() => !document.getElementById('tables-dialog').open, 'the window is shut'); }, shot:file => shots ? page.screenshot({ path:`${shots}/${file}.png` }) : null };
  if (!more) { await wait(() => document.documentElement.dataset.built, 'the world is built'); await pause(1200); } else await wait(() => document.documentElement.dataset.plain === 'true', 'the plain list');
  await one.thing('balloon'); await one.thing('ground:pavilion'); await one.has('[data-thing="table:0"]', 'the tables'); return one;
}
const board = '#tables-dialog[open] .tables-board', label = (one, i, text) => one.wait((i, text) => document.querySelector(`[data-thing="table:${i}"]`)?.innerText.includes(text), `table ${i} says ${text}`, i, text);
try {
  const ann = await reader('Ann');
  // To sit down at a table is to play its game: with one of the town at once, or with whoever comes.
  await ann.thing('table:0'); await ann.has('#tables-dialog[open] .tables-desk', 'what can be done here'); assert.match(await ann.text('#tables-dialog[open] .tables-desk'), /五子棋|連成五個/); assert.equal(await ann.page.eval(() => document.querySelectorAll('.tables-desk [data-rival]').length), 2); await ann.shot('pavilion-desk');
  await ann.tap('#tables-dialog[open] .tables-desk [data-rival="easy"]'); await ann.has(board, 'the baker plays at once'); await ann.tap('.tables-head [data-go]'); await ann.has('#tables-dialog[open] .tables-desk [data-go="solo"]', 'the game with the baker is kept');
  await ann.tap('#tables-dialog[open] .tables-desk [data-open="true"]'); await ann.has('#tables-dialog[open] .tables-wait [data-meanwhile]', 'Ann waits'); await ann.close(); assert.match(await ann.text('#world-ring'), /讀《/, 'reading comes first again'); assert.match(await ann.text('#world-ring [data-tables]'), /下五子棋/);

  // Whoever comes by sees that she waits, and is offered her game on sitting down.
  const ben = await reader('Ben'); await label(ben, 0, '有人在等'); await ben.shot('pavilion-waits'); await ben.thing('table:0'); await ben.has('#tables-dialog[open] .tables-wait [data-act="join"]', 'is offered her game'); assert.match(await ben.text('#tables-dialog[open] .tables-wait'), /Ann/);
  assert.deepEqual(await ben.page.eval(() => [0, 1].map(seat => document.querySelector(`.thing.person[data-thing="seat:pavilion:${seat}"]`)?.innerText.includes('我') || false)).then(list => list.filter(Boolean).length), 1, 'he sits at that very table');
  // So is whoever takes the seat across without a thought of playing, and may read there all the same.
  const across = await ben.page.eval(() => [0, 1].find(seat => document.querySelector(`.thing.person[data-thing="seat:pavilion:${seat}"]`)?.innerText.includes('我'))); await ben.close(); await ben.has('#world-ring [data-read]', 'may read instead'); await ben.tap('#nav-world'); await ben.tap('#nav-world'); await ben.thing(`seat:pavilion:${across}`); await ben.has('#tables-dialog[open] .tables-wait [data-act="join"]', 'is offered it on the plain seat too');
  await ben.tap('#tables-dialog[open] .tables-wait [data-act="join"]'); await ben.has(board, 'the two play'); await ann.wait(() => /Ben來和你下棋了/.test(document.getElementById('session-toast').textContent), 'Ann is told'); await ann.thing('table:0'); await ann.has(board, 'her own table opens the game');
  // One move by whoever begins.
  const first = await ann.page.eval(() => document.querySelector('.tables-board').dataset.free === 'true') ? ann : ben; await first.wait(() => document.querySelector('.tables-board').dataset.free === 'true', 'the first to move'); await first.tap('.cell[data-name="h8"]');
  await (first === ann ? ben : ann).wait(() => document.querySelector('.tables-board').dataset.free === 'true', 'the move is seen across the table');

  // A third one sees that they play and looks on without taking a seat; here from the list, where nothing is drawn.
  const cleo = await reader('Cleo', undefined, `const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /webgl/.test(kind) ? null : get.call(this, kind, ...more); };`);
  await label(cleo, 0, '正在下棋'); await cleo.thing('table:0'); await cleo.has(board, 'looks on'); await cleo.wait(() => /你在旁邊看/.test(document.querySelector('.tables-note, [data-part="note"]')?.innerText), 'only looks on'); assert.equal(await cleo.page.eval(() => document.querySelector('.tables-board').dataset.free === 'true'), false); await cleo.close(); assert.equal(await cleo.page.eval(() => [...document.querySelectorAll('.thing.person')].some(node => node.innerText.includes('我'))), false, 'has no seat');

  // Getting up leaves the game as it is; the table is free for others, and the game goes on from anywhere.
  await ben.close(); await ben.tap('#nav-world'); await ben.tap('#nav-world'); await ben.has('[data-thing="self"]', 'Ben is on foot'); await ann.close(); await ann.tap('#nav-world'); await ann.tap('#nav-world'); await ann.has('[data-thing="self"]', 'Ann is on foot');
  await cleo.wait(() => { const text = document.querySelector('[data-thing="table:0"]')?.innerText; return text && !/正在下棋/.test(text); }, 'the table is free again');
  await ben.thing('table:0'); await ben.has('#tables-dialog[open] .tables-desk [data-go]', 'his game is listed'); assert.match(await ben.text('#tables-dialog[open] .tables-desk ul'), /Ann/); await ben.tap('#tables-dialog[open] .tables-desk ul [data-go]'); await ben.has(board, 'and goes on'); assert.equal(await ben.page.eval(() => document.querySelectorAll('.tables-board .cell > .pixels').length), 1, 'with the stone on it');
  // Ann comes back to the same table: she sits down across from him and is in her own game, not looking on at it.
  await label(ann, 0, '正在下棋'); await ann.thing('table:0'); await ann.has(board, 'her game goes on'); assert.equal(await ann.page.eval(() => [0, 1].some(seat => document.querySelector(`.thing.person[data-thing="seat:pavilion:${seat}"]`)?.innerText.includes('我'))), true, 'Ann has her seat again');
  // Shut and opened again in one go, before the browser has told of the closing.
  await ann.page.eval(() => { document.querySelector('#tables-dialog [data-close]').click(); document.querySelector('#world-ring [data-tables]').click(); }); await pause(300); await ann.has(board, 'the button on the seat leads to it too');
  assert.deepEqual([ann, ben, cleo].flatMap(one => one.page.consoleErrors).filter(text => !/WebGL/.test(text)), []);

  // Two who press for somebody at the same moment, across one table, get each other. Zed is on his seat already.
  await open.shift().close(); await open.shift().close(); const zed = 'd'.repeat(32), sit = code => post('places/pavilion/sync', { visitor:zed, seat:4, look:'012345', name:'Zed', x:80, z:479, board:code }); await sit('');
  await cleo.thing('table:2'); await cleo.has('#tables-dialog[open] .tables-desk', 'a desk'); assert.equal(await cleo.page.eval(() => document.querySelectorAll('.tables-desk [data-join]').length), 0); const waits = await post('tables/open', { visitor:zed, game:'chess', name:'Zed', seated:true });
  await cleo.tap('#tables-dialog[open] .tables-desk [data-open="true"]'); await cleo.has(board, 'they play each other'); assert.equal((await post('tables/look', { visitor:zed, code:waits.code, news:0 })).phase, 'play');
  // A table for a friend stays when its owner plays with whoever waits here: the link has been given away.
  const friend = await post('tables/open', { visitor:await cleo.page.eval(() => localStorage.getItem('lingtype-visitor')), game:'gomoku', listed:false }), next = await post('tables/open', { visitor:zed, game:'gomoku', name:'Zed' }); await cleo.close(); await pause(600);
  await post('places/pavilion/sync', { visitor:zed, seat:8, look:'012345', name:'Zed', x:80, z:479, board:next.code }); await label(cleo, 4, '有人在等'); await cleo.thing('table:4'); await cleo.tap('#tables-dialog[open] .tables-wait [data-act="join"]'); await cleo.has(board, 'plays Zed'); await pause(600);
  assert.equal((await post('tables/look', { visitor:zed, code:friend.code, news:0 })).phase, 'open', 'the friend can still come');

  // On a phone the window has room for everything there is to press.
  await open.shift().close(); const phone = await reader('Dan', { width:375, height:667, mobile:true }); await phone.thing('table:3'); await phone.has('#tables-dialog[open] .tables-desk', 'the desk on a phone'); await pause(400); await phone.shot('pavilion-phone');
  const wide = await phone.page.eval(() => { const box = document.getElementById('tables-dialog'); return [box.scrollWidth - box.clientWidth, ...[...box.querySelectorAll('button')].map(node => node.getBoundingClientRect()).map(({ left, right, height }) => left >= 0 && right <= innerWidth && height >= 44)]; }); assert.equal(wide[0], 0); assert.ok(wide.slice(1).every(Boolean), 'each button is on the page and large enough');
  assert.deepEqual(phone.page.consoleErrors, []); console.log('pavilion checks passed');
} finally { for (const browser of open) await browser.close(); }
