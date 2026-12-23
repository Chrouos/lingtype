// Coins come from reading and writing; the shop shows a thing in the world before it is bought, and keeps only what is.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.SHOP_SHOTS;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:860 });
  const shot = name => shots ? page.screenshot({ path:`${shots}/${name}.png` }) : null;
  const wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(`${what} ${JSON.stringify(page.consoleErrors)}`); };
  const press = selector => page.eval(selector => document.querySelector(selector).click(), selector);
  const purse = () => page.eval(() => JSON.parse(localStorage.getItem('lingtype-purse'))), shown = () => page.eval(() => document.getElementById('purse').textContent);
  const state = id => page.eval(id => document.querySelector(`[data-ware="${id}"] small`).textContent, id);

  await page.goto(base, { settleMs:1200 }); await page.eval(() => { localStorage.clear(); localStorage.setItem('lingtype-companion', JSON.stringify({ chars:9000, worn:'', goal:10 })); localStorage.setItem('lingtype-look', '000000'); });
  // What was typed before there were coins counts.
  await page.goto(`${base}?shop=1`, { settleMs:1200 }); await wait(() => document.querySelector('[data-thing="stall"]'), 'the stall'); assert.equal(await shown(), '450'); await pause(1500); await shot('s1-world');
  await press('[data-thing="stall"]'); await wait(() => !document.getElementById('view-shop').hidden && document.querySelector('[data-ware="shiba"]'), 'the shop'); await pause(900);

  // Trying costs nothing and leaves nothing.
  await press('[data-ware="fox"]'); await pause(1200); await shot('s2-pet'); assert.equal((await purse()).pet, 'cat'); assert.equal(await shown(), '450');
  await press('#nav-world'); await pause(200); assert.equal((await purse()).pet, 'cat');
  // The coins themselves lead to the shop too.
  await press('#purse'); await wait(() => !document.getElementById('view-shop').hidden, 'back at the shop');
  await press('[data-ware="fox"]'); await press('[data-take]'); assert.equal(await shown(), '200'); assert.equal((await purse()).pet, 'fox'); assert.equal(await state('fox'), '使用中'); assert.equal(await state('cat'), '已擁有');
  // More than there is cannot be spent.
  await press('[data-ware="owl"]'); assert.equal(await page.eval(() => document.querySelector('[data-take]').disabled), true); assert.match(await page.eval(() => document.querySelector('.shop-foot p').textContent), /200/); await press('[data-take]'); assert.equal(await shown(), '200');
  await press('[data-counter="clothes"]'); await pause(300); await press('[data-ware="stripes"]'); await pause(1600); await shot('s3-clothes'); assert.equal(await page.eval(() => localStorage.getItem('lingtype-look')), '000000');
  await press('[data-take]'); assert.equal(await page.eval(() => localStorage.getItem('lingtype-look')), '000800'); assert.equal(await shown(), '120');
  await press('[data-counter="furniture"]'); await pause(300); await press('[data-ware="corner-tank"]'); await pause(1600); await shot('s4-furniture'); await press('[data-ware="chairs-navy"]'); await press('[data-take]'); assert.equal(await shown(), '0'); assert.equal((await purse()).room.chairs, 'chairs-navy');

  // It is all there on the next visit, and what was bought can be put on in front of the mirror.
  await page.goto(`${base}?shop=2`, { settleMs:1200 }); await wait(() => document.querySelector('[data-thing="cat"]'), 'the house'); assert.match(await page.eval(() => document.querySelector('[data-thing="cat"]').textContent), /楓糖/); await pause(1800); await shot('s5-home');
  await press('[data-thing="me"]'); await pause(300); await press('[data-part="top"][data-step="1"]'); assert.equal(await page.eval(() => localStorage.getItem('lingtype-look')), '000000', 'after the last top comes the first');
  await press('[data-part="top"][data-step="-1"]'); assert.equal(await page.eval(() => localStorage.getItem('lingtype-look')), '000800');

  // Reading earns, and is told on the way back into the world.
  await page.eval(() => document.getElementById('nav-public').click()); await wait(() => document.querySelector('#public-books .book'), 'library');
  await page.eval(() => [...document.querySelectorAll('#public-books .book')].find(node => node.textContent === 'The Time Machine').click()); await wait(() => document.getElementById('add-public-book'), 'the book');
  // A thought of one's own pays once for each book; a word or two does not.
  const comment = async text => { await page.eval(text => { const form = document.querySelector('.comment-form'); form.querySelector('textarea').value = text; form.requestSubmit(); }, text); await wait(text => [...document.querySelectorAll('.comment-list li')].some(node => node.textContent.includes(text)), `comment ${text}`, text); };
  await comment('Nice.'); assert.equal(await shown(), '0'); await comment('The dinner party is lovely.'); assert.equal(await shown(), '15'); await comment('And the clocks, all those clocks.'); assert.equal(await shown(), '15');
  await press('#add-public-book'); await pause(700); await press('#preview-start'); await pause(900); await page.eval(() => document.getElementById('typing').focus());
  await page.send('Input.insertText', { text:'The Time Traveller (for so it will be convenient to speak of him)' }); await pause(500); await press('#nav-world');
  await wait(() => /3/.test(document.getElementById('home-message').textContent), 'told what was earned'); assert.equal(await shown(), '18');

  // The shop fits a phone.
  await page.setViewport({ width:390, height:780, mobile:true }); await press('#purse'); await pause(500); await press('[data-counter="furniture"]'); await pause(1500); await shot('s6-phone');
  assert.ok(await page.eval(() => { const box = document.getElementById('view-shop').getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }));
  // Pages opened by their address are drawn, not blank.
  for (const [view, inside] of [['cat', '#companion-card button'], ['shop', '[data-ware]'], ['notebook', '#view-notebook']]) { await page.goto(`${base}?direct=${view}#${view}`, { settleMs:900 }); assert.ok(await page.eval(inside => document.querySelector(inside)?.textContent.trim(), inside), view); }
  assert.deepEqual(page.consoleErrors, []);
  console.log('shop checks passed');
} finally { await browser.close(); }
