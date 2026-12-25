// The pavilion, the train and the market: each is come to, its things are used, one sits down and gets up again; also as a plain list.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { base, pause, shots } from './helpers/world.mjs';
const SLOT = 20 * 60000; let browser = null;
// The clock of the page can be set to any minute of the twenty.
const clock = `{ const real = Date.now.bind(Date), from = real(); globalThis.minute = 5; globalThis.turn = 1470001; Date.now = () => turn * ${SLOT} + minute * 60000 + real() - from; }`;
async function open(more = '', size = { width:1440, height:900 }) {
  // One after another, each in a browser of its own: a page behind another one draws nothing.
  await browser?.close(); browser = await Browser.launch(); const page = await browser.newPage(); await page.setViewport(size); await page.send('Page.addScriptToEvaluateOnNewDocument', { source:clock + more }); await page.goto(base, { settleMs:800 });
  const wait = async (check, what, ...args) => { for (let i = 0; i < 250; i++) { if (await page.eval(check, ...args)) return; await pause(100); } assert.fail(what); };
  const press = async id => { await wait(id => document.querySelector(`[data-thing="${id}"]`), id, id); await page.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id); };
  const leave = () => page.eval(() => document.getElementById('nav-world').click());
  return { page, wait, press, leave, tap:selector => page.eval(selector => document.querySelector(selector).click(), selector), text:selector => page.eval(selector => document.querySelector(selector)?.innerText ?? '', selector), shot:name => shots ? page.screenshot({ path:`${shots}/${name}.png` }) : null };
}
const signs = '#world-ring .notice';
async function readSigns({ page, press, tap, text, wait }) {
  await press('notice:0'); await wait(() => document.querySelector('#world-ring .notice'), 'the first sign');
  assert.equal(await page.eval(() => document.querySelector('#world-ring .notice').lang), 'en'); assert.doesNotMatch(await text(signs), /\p{Script=Han}/u, 'the sign itself is in English');
  assert.equal(await page.eval(() => document.querySelector('#world-ring details').open), false, 'the meaning waits to be asked for'); await tap('#world-ring summary'); assert.match(await text('#world-ring details'), /\p{Script=Han}/u);
  const first = await text(signs); await tap('[data-next-sign]'); await wait(old => { const now = document.querySelector('#world-ring .notice')?.innerText; return now && now !== old; }, 'the next sign', first); assert.match(await text('#world-ring'), /2／14/); assert.ok(await page.eval(() => document.activeElement.matches('[data-next-sign]')), 'the same key leads on');
  return first;
}
try {
  const one = await open(), { page, wait, press, leave, tap, text, shot } = one; await wait(() => document.documentElement.dataset.built, 'the world is built'); await pause(1500);
  const land = async name => { await press('balloon'); await press(`ground:${name}`); await wait(() => document.querySelector('[data-thing="self"]'), `on foot at ${name}`); await wait(name => document.querySelector(`.thing.seat[data-thing^="seat:${name}"]`), `the seats of ${name}`, name); await pause(1500); };
  // The first press shuts the panel, the second stands up.
  const rise = async name => { if (await page.eval(() => !document.getElementById('world-ring').hidden)) await leave(); await leave(); await wait(() => document.querySelector('[data-thing="self"]'), `up again at ${name}`); await wait(name => document.querySelector(`.thing.seat[data-thing^="seat:${name}"]`), `still at ${name}`, name); await pause(800); };
  // Signs are walked to and read one after another; twenty minutes later others hang there.
  await land('market'); const before = await readSigns(one); await shot('market'); await page.eval(() => { turn++; }); await tap('[data-next-sign]'); await pause(400);
  await wait(() => document.querySelector('#world-ring .notice'), 'a sign of the next twenty minutes'); assert.match(await text('#world-ring'), /1／14/, 'the count begins anew');
  await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', windowsVirtualKeyCode:27 }); await press('notice:0'); await wait(old => { const now = document.querySelector('#world-ring .notice')?.innerText; return now && now !== old; }, 'another text on the first sign', before);
  await page.eval(() => document.querySelector('.thing.seat[data-thing^="seat:market"]').click()); await wait(() => document.querySelector('#world-ring [data-read]'), 'sits at the market'); await rise('market');
  await leave(); await wait(() => !document.querySelector('[data-thing="self"]'), 'home'); await pause(600);
  // A table seats whoever chooses it.
  await land('pavilion'); assert.equal(await page.eval(() => document.querySelectorAll('[data-thing^="table:"]').length), 5); await press('table:4'); await wait(() => document.querySelector('#tables-dialog[open] .tables-desk'), 'sits down to play'); await tap('#tables-dialog [data-close]'); await wait(() => document.querySelector('#world-ring [data-read]'), 'sits at the table'); await shot('pavilion');
  assert.ok(await page.eval(() => [8, 9].some(seat => document.querySelector(`.thing.person[data-thing="seat:pavilion:${seat}"]`)?.innerText.includes('我'))), 'on a seat of that very table'); await rise('pavilion');
  await leave(); await wait(() => !document.querySelector('[data-thing="self"]'), 'home'); await pause(600);
  // The board counts the minutes; one gets on and off while the train rides.
  await land('train'); assert.match(await text('[data-thing="departures"]'), /Next stop in 11 minutes\s+11/); await page.eval(() => document.querySelector('.thing.seat[data-thing^="seat:train"]').click()); await wait(() => document.querySelector('#world-ring [data-read]'), 'gets on during the ride');
  await press('departures'); await wait(() => /Next stop in 11 minutes/.test(document.querySelector('#world-ring .notice')?.innerText), 'the timetable'); await shot('train'); await rise('train');
  await page.eval(() => { minute = 17; }); await page.eval(() => document.querySelector('.thing.seat[data-thing^="seat:train"]').click()); await wait(() => /Departs in 3 minutes/.test(document.querySelector('[data-thing="departures"]')?.innerText), 'the train stands at the station'); await rise('train');
  // A page that slept through the arrival tells the minutes there are, not those there would have been.
  await page.eval(() => { minute = 5; turn += 3; }); await wait(() => /Next stop/.test(document.querySelector('[data-thing="departures"]')?.innerText), 'the next ride'); await page.eval(() => { minute = 19 - (Date.now() % 1200000 / 60000 - minute); }); await wait(() => /到站了，1 分鐘後/.test(document.getElementById('home-message').textContent), 'how long it still stands');
  assert.deepEqual(page.consoleErrors, []);

  // On a phone the names of the signs keep clear of each other. A name without room is there, but not seen until its sign is pointed at.
  const phone = await open('', { width:375, height:667, mobile:true }); await phone.wait(() => document.documentElement.dataset.built, 'the world on a phone'); await pause(1500); await phone.press('balloon'); await phone.press('ground:market'); await phone.wait(() => document.querySelector('[data-thing="notice:0"]'), 'the market'); await pause(2500);
  // Whatever the signs say, whoever sits there and in every language: the hours are set, and one who comes alone always stands in the same spot.
  for (const night of [0, 6, 12]) for (const slot of [0, 1, 2]) for (const lang of ['ja', 'ko', 'zh']) {
    await phone.page.eval((ahead, lang) => { globalThis.first ??= turn; turn = first + ahead; const select = document.getElementById('language'); select.value = lang; select.dispatchEvent(new Event('change', { bubbles:true })); }, night + slot, lang); await pause(250);
    const boxes = await phone.page.eval(() => [...document.querySelectorAll('[data-thing^="notice:"]:not(.out)')].filter(node => getComputedStyle(node).visibility !== 'hidden').map(node => { const { left, right, top, bottom } = node.getBoundingClientRect(); return { left, right, top, bottom }; }));
    assert.ok(boxes.length >= 3, `${boxes.length} signs are named, ${night + slot} slots on in ${lang}`); boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, 'names lie over each other')));
  }
  await phone.shot('market-phone');
  assert.deepEqual(await phone.page.eval(() => { const button = document.getElementById('lead').getBoundingClientRect(); return !button.height ? ['no button'] : [...document.querySelectorAll('.thing')].filter(node => { const { visibility, opacity } = getComputedStyle(node), box = node.getBoundingClientRect(); return visibility !== 'hidden' && opacity > .4 && box.left < button.right && box.right > button.left && box.top < button.bottom && box.bottom > button.top; }).map(node => node.innerText); }), [], 'nor do they lie on the button above'); assert.deepEqual(phone.page.consoleErrors, []);

  // Without the drawn world the same can be done from the list.
  const plain = await open(`const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /webgl/.test(kind) ? null : get.call(this, kind, ...more); };`);
  await plain.wait(() => document.documentElement.dataset.plain === 'true', 'the plain list'); await plain.press('balloon'); await plain.press('ground:market'); await readSigns(plain); await plain.leave(); await pause(300); await plain.leave(); await pause(400);
  await plain.press('ground:train'); await plain.wait(() => /Next stop in/.test(document.querySelector('[data-thing="departures"]')?.innerText), 'the board in the list'); await plain.leave(); await pause(400);
  await plain.press('ground:pavilion'); await plain.press('table:2'); await plain.wait(() => document.querySelector('#tables-dialog[open] .tables-desk'), 'plays from the list'); await plain.tap('#tables-dialog [data-close]'); await plain.wait(() => document.querySelector('#world-ring [data-read]'), 'sits at a table from the list'); assert.deepEqual(plain.page.consoleErrors.filter(text => !/WebGL/.test(text)), []);
  console.log('new places checks passed');
} finally { await browser?.close(); }
