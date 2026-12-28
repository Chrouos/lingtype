// The far end of the house: a bed to lie on, a desk to read at, a wardrobe and a table, and all of it put away again.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { borrow, pause, world } from './helpers/world.mjs';
const browser = await Browser.launch();
try {
  const { page, shot, wait, name, go } = await world(browser);
  const press = selector => page.eval(selector => document.querySelector(selector).click(), selector), room = () => page.eval(() => JSON.parse(localStorage.getItem('lingtype-purse') || '{}').room), said = () => page.eval(() => document.getElementById('home-message').textContent);
  await borrow({ page, wait }); await press('#nav-world'); await pause(1500); await shot('large-home');
  // Whoever had a house already finds a desk, a bed and a table in it.
  assert.match(await name('large:0'), /書桌/); assert.match(await name('large:1'), /床/); assert.match(await name('large:2'), /餐桌/);
  await go('large:1'); await pause(4500); assert.match(await said(), /躺/); assert.equal(await name('large:1'), '起來'); await shot('large-bed');
  await go('cat'); await pause(300); await press('#nav-world'); await pause(300); await go('large:1'); await pause(400); await go('chair'); await pause(600); await press('#nav-world'); await pause(600); assert.doesNotMatch(await said(), /再點一次/, 'read in the chair, one is up');
  await go('large:2'); await pause(3000); assert.equal(await name('large:2'), '起來'); assert.match(await name('large:1'), /床/); await shot('large-table'); await go('large:2'); await pause(300); assert.doesNotMatch(await said(), /再點一次/, 'up again, it is not said any more'); assert.match(await name('large:2'), /餐桌/);
  await go('large:0'); await wait(() => !document.getElementById('view-practice').hidden, 'the book opens at the desk'); await pause(3500); await shot('large-desk'); await press('#nav-world'); await pause(800);
  // Every place can hold any of them, in another colour, or nothing.
  await go('room'); await wait(() => document.querySelector('[data-doing="large"]'), 'the tabs'); await press('[data-doing="large"]'); await wait(() => document.querySelector('[data-thing="large:2"]'), 'the places'); await pause(1500); await shot('large-room');
  await go('large:2'); await press('[data-large="8"]'); assert.equal((await room()).den, '41811'); await press('[data-large-spot="1"]'); await press('[data-large="0"]'); assert.equal((await room()).den, '01811'); await pause(700); await shot('large-wardrobe');
  await press('[data-clear]'); assert.equal((await room()).den, '00011');
  await press('[data-doing="furniture"]'); await press('[data-clear]'); assert.equal((await room()).den, '00000'); assert.match((await room()).set, /^00[1-6]00000$/); await press('[data-doing="place"]'); await press('[data-clear]'); await pause(700); await shot('large-bare');
  await press('[data-doing="large"]'); await press('[data-mix]'); assert.match((await room()).den, /^[1-9a-c]{3}00$/); await press('[data-large="7"]'); await press('[data-away]'); await pause(600);
  await press('#nav-world'); await pause(500); const id = await page.eval(() => [...document.querySelectorAll('[data-thing^="large:"]')].find(node => /衣櫃/.test(node.textContent)).dataset.thing); await go(id); await wait(() => document.querySelector('#wardrobe-parts [data-part]')?.offsetParent, 'the clothes');
  // On a phone the whole house fits as well.
  await page.setViewport({ width:390, height:844, mobile:true }); await page.eval(() => { const purse = JSON.parse(localStorage.getItem('lingtype-purse')); purse.room.den = '41a11'; purse.room.set = '01111101'; localStorage.setItem('lingtype-purse', JSON.stringify(purse)); location.reload(); });
  await pause(1500); await wait(() => document.documentElement.dataset.built, 'the phone'); await pause(2500); await shot('large-phone'); assert.ok(await page.eval(() => document.documentElement.scrollWidth <= innerWidth));
  const clear = () => page.eval(() => { const box = document.querySelector('[data-thing="balloon"]').getBoundingClientRect(), card = document.getElementById('carried').getBoundingClientRect(); return box.right <= innerWidth && (box.left >= card.right - 2 || box.top >= card.bottom); });
  assert.ok(await clear(), 'the name of the balloon is beside the book'); await page.setViewport({ width:360, height:640, mobile:true }); await pause(2500); await shot('large-phone-small'); assert.ok(await clear(), 'on a small phone too');
  await go('room'); await wait(() => document.querySelector('[data-doing="large"]'), 'the tabs on a phone'); await press('[data-doing="large"]'); await pause(1500); await shot('large-phone-room');
  for (const i of [0, 1, 2]) { assert.ok(await page.eval(i => { const name = document.querySelector(`[data-thing="large:${i}"]`).getBoundingClientRect(); return name.bottom + 14 < document.getElementById('world-ring').getBoundingClientRect().top; }, i), `place ${i} is in sight above the panel`); }
  assert.ok(await page.eval(() => { const box = document.getElementById('world-ring').getBoundingClientRect(); return [...document.querySelectorAll('#world-ring .ring-row button, #world-ring .ring-tabs button')].every(one => { const b = one.getBoundingClientRect(); return b.left >= box.left && b.right <= box.right && one.scrollWidth <= one.clientWidth + 1; }); }), 'every button is whole');
  await press('[data-large="c"]'); assert.ok(await page.eval(() => { const list = document.querySelector('.ring-choices').getBoundingClientRect(), one = document.querySelector('[data-large="c"]').getBoundingClientRect(); return one.left >= list.left && one.right <= list.right; }), 'what was chosen stays in sight');
} finally { await browser.close(); }
