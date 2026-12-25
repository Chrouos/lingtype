// A library book is taken along to the classroom, where others are met at their seats.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { PLACES } from '../site/grounds.mjs';
import { borrow, guest, guestLook, pause, place, world } from './helpers/world.mjs';
const browser = await Browser.launch();
try {
  const { page, shot, wait, hash, name, go, escape, click } = await world(browser);

  // The reader's own figure can be dressed, and stays so.
  await go('me'); await pause(300);
  const before = await page.eval(() => localStorage.getItem('lingtype-look'));
  await page.eval(() => { document.querySelector('[data-part="hat"][data-step="1"]').click(); const name = document.getElementById('look-name'); name.value = 'Mina'; name.dispatchEvent(new Event('change', { bubbles:true })); });
  const look = await page.eval(() => localStorage.getItem('lingtype-look')); assert.match(look, /^[0-7][0-9a-k][0-9a-f]{3}[0-9a-i]$/); assert.notEqual(look, before); await pause(900); await shot('h2-me');
  await escape(); await pause(200); assert.equal(await page.eval(() => document.getElementById('wardrobe').hidden), true);

  // A library book, begun, is the one the chair goes on with.
  const id = await borrow({ page, wait });
  await page.eval(() => document.getElementById('nav-world').click()); await pause(500);
  assert.match(await name('chair'), /The Time Machine/);
  assert.match(await page.eval(() => { document.getElementById('nav-shelf').click(); return document.querySelector('#shelf-books .shelf-group:nth-child(2)').textContent; }), /The Time Machine/, 'a borrowed book has its own shelf');
  await escape(); await pause(1500);

  // Out on the road with the book in hand, and on foot to the classroom, where someone is reading.
  const other = { visitor:guest, seat:1, name:'Weena', look:guestLook, bookId:id, at:3, of:52, status:'tea', note:'So good!', x:308, z:-117 }, mineIn = state => state.people.find(person => person.name === 'Mina'), at = seat => `seat:classroom:${seat}`;
  await place('classroom', 'sync', other);
  await go('balloon'); await pause(500); assert.equal(await page.eval(() => document.getElementById('world-things').classList.contains('waiting')), true, 'the view is still on its way out, once and not in a jump'); await wait(() => !document.getElementById('world-things').classList.contains('waiting'), 'and stands still'); await wait(() => /1/.test(document.querySelector('[data-thing="ground:classroom"]')?.textContent), 'the map says who is where');
  assert.match(await page.eval(() => document.getElementById('home-message').textContent), /The Time Machine/); assert.equal(await page.eval(() => document.querySelectorAll('[data-thing^="ground:"]').length), PLACES.length + 1, 'home and every place'); await pause(4800); assert.equal(await page.eval(() => document.getElementById('world-things').dataset.quiet), undefined, 'the map keeps its names'); await shot('h3-map');
  await click('ground:classroom'); await pause(600); assert.equal(await page.eval(() => document.querySelectorAll('.thing').length), 0, 'on the way nothing is asked');
  await wait(() => /Weena/.test(document.querySelector('[data-thing="seat:classroom:1"]')?.textContent), 'the other reader'); await pause(2200);
  assert.match(await name(at(1)), /So good!.*Weena.*The Time Machine.*3.*52/);
  // Townsfolk passing by count as residents too while they are within reach. One of them rests on the road here for a while.
  for (let i = 0; i < 200 && await page.eval(() => document.querySelector('[data-thing^="folk:"]') !== null); i++) await pause(100);
  assert.ok(await page.eval(() => document.querySelectorAll('.thing.resident').length) <= 3);
  const seat = await page.eval(() => Number([...document.querySelectorAll('.thing.seat')].at(-1).dataset.thing.split(':')[2]));
  await click(at(seat)); await wait(() => !document.getElementById('world-ring').hidden, 'seated'); await pause(1500); await shot('h4-classroom');
  await page.eval(() => document.querySelector('[data-status="heart"]').click()); await pause(400);
  let mine = mineIn(await place('classroom', 'sync', other));
  assert.deepEqual([mine.seat, mine.look, mine.status], [seat, look, 'heart']);
  // One line for everyone to see, shown as text whatever is typed.
  await go(at(seat)); await page.eval(() => { const field = document.querySelector('[data-note] input'); field.value = '<b>Chapter one!</b>'; field.form.requestSubmit(); }); await pause(400);
  assert.equal(mineIn(await place('classroom', 'sync', other)).note, '<b>Chapter one!</b>'); await wait(seat => document.querySelector(`[data-thing="seat:classroom:${seat}"] .tag-note`)?.textContent === '<b>Chapter one!</b>', 'my line', seat);
  // A greeting is for someone, and one that comes back is said out loud.
  const pressed = () => page.eval(() => [...document.querySelectorAll('.world-ring [data-status]')].map(node => node.getAttribute('aria-pressed')));
  await go(at(seat)); assert.ok((await pressed()).includes('true') && (await pressed()).every(value => ['true', 'false'].includes(value)), 'what I do is on, the rest is off');
  await go(at(1)); assert.ok((await pressed()).length && (await pressed()).every(value => value === null), 'a greeting is not a switch');
  await page.eval(() => document.querySelector('.world-ring [data-status="wave"]').click()); await pause(400);
  const met = await place('classroom', 'sync', other); assert.deepEqual([mineIn(met).status, mineIn(met).to], ['wave', met.you]);
  await place('classroom', 'sync', { ...other, status:'cheer', to:mineIn(met).id }); await wait(() => /Weena.*加油/.test(document.getElementById('home-message').textContent), 'greeted'); await shot('h4b-greeting');
  // Words one would rather not see are put away.
  await go(at(1)); await page.eval(() => document.querySelector('[data-hush]').click()); await pause(200); assert.doesNotMatch(await name(at(1)), /So good|Weena/);
  await go(at(1)); await page.eval(() => document.querySelector('[data-hush]').click());
  // A report takes the words away here, and goes to the operator.
  await go(at(1)); await page.eval(() => document.querySelector('[data-report]').click()); await pause(400); assert.match(await page.eval(() => document.getElementById('home-message').textContent), /檢舉/); assert.doesNotMatch(await name(at(1)), /So good|Weena/);
  await go(at(1)); await page.eval(() => document.querySelector('[data-hush]').click());
  // Reading from the seat: the text comes first, and the others see how far it is. Their next page is seen here.
  await go(at(seat)); await page.eval(() => document.querySelector('[data-read]').click()); await pause(1800); await shot('h5-reading');
  // The book's own page covers the place, so nobody's name may lie over it.
  await page.eval(() => document.getElementById('choose-lesson').click()); await pause(600); await shot('h5-book-page');
  assert.equal(await page.eval(() => document.querySelectorAll('.thing').length), 0, 'no names over the book\'s page');
  await page.eval(() => document.getElementById('preview-start').click()); await pause(900);
  assert.equal(await hash(), '#practice'); assert.equal(await page.eval(() => document.documentElement.dataset.scene), 'house');
  await place('classroom', 'sync', { ...other, at:4 }); await wait(() => /4.*52/.test(document.querySelector('[data-thing="seat:classroom:1"] .tag-page')?.textContent), 'the page turns for everyone');
  mine = mineIn(await place('classroom', 'sync', other)); assert.deepEqual([mine.title, mine.at, mine.of], ['The Time Machine', 1, 52]);
  // Back in the classroom the seat is kept; leaving frees it.
  await page.eval(() => document.getElementById('nav-world').click()); await pause(400); assert.ok(await page.eval(seat => document.querySelector(`[data-thing="seat:classroom:${seat}"].person`) !== null, seat));
  await escape(); await pause(400); assert.equal((await place('classroom', 'sync', other)).people.length, 1);
  await escape(); await pause(300); assert.equal(await page.eval(() => document.getElementById('talk').hidden), false, 'on foot Escape takes nobody home'); await page.eval(() => document.getElementById('nav-world').click()); await pause(300); assert.ok(await name('shelf')); assert.equal(await page.eval(() => document.getElementById('nav-world').hidden), true);
  assert.deepEqual(page.consoleErrors, []);
  console.log('home-classroom-browser: ok');
} finally { await place('classroom', 'leave', { visitor:guest }).catch(() => {}); await browser.close(); }
