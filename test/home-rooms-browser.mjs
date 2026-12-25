// The bookstore, one's own house and living room and a friend's, the word waiting in the fire, and all of it on a phone.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { base, borrow, guest, guestLook, pause, place, world } from './helpers/world.mjs';
const browser = await Browser.launch();
try {
  const { page, shot, wait, name, go, escape, click, spots } = await world(browser);
  // Someone who has a name and a look, and a book begun.
  await page.eval(look => { localStorage.setItem('lingtype-reader-name', 'Mina'); localStorage.setItem('lingtype-look', look); }, '224103');
  const id = await borrow({ page, wait }); await page.eval(() => document.getElementById('nav-world').click()); await pause(500);

  // The bookstore has its own shelf, and leaving it leads back into the store.
  await go('balloon'); await pause(300); await go('ground:bookstore'); await wait(() => document.querySelector('[data-thing="shelves"]'), 'in the store'); await go('shelves'); await pause(700);
  assert.match(await page.eval(() => document.getElementById('public-heading').textContent), /書店/); await shot('h5b-store'); await escape(); await pause(300); assert.ok(await name('shelves')); await page.eval(() => document.getElementById('nav-world').click()); await pause(300);

  // Inside the house it can be painted, and the way back is one step at a time.
  const room = () => page.eval(() => JSON.parse(localStorage.getItem('lingtype-purse') || '{}').room);
  await go('room'); await wait(() => document.querySelector('[data-paint="8"]'), 'the paints'); await pause(1500); await page.eval(() => document.querySelector('[data-paint="8"]').click()); assert.equal((await room()).paint[0], '8');
  await page.eval(() => document.querySelector('[data-doing="floor"]').click()); await page.eval(() => document.querySelector('[data-paint="3"]').click()); assert.match((await room()).paint, /^8.3.$/); await pause(800); await shot('h5b-room');
  // Things are put in a place chosen in the room itself, or from the panel.
  const press = selector => page.eval(selector => document.querySelector(selector).click(), selector); await press('[data-doing="place"]'); await wait(() => document.querySelector('[data-thing="spot:4"]'), 'the places'); await go('spot:4'); await press('[data-piece="1"]'); assert.equal((await room()).place[4], '1'); await press('[data-spot="1"]'); await press('[data-piece="3"]'); assert.equal((await room()).place.slice(4), '13'); await pause(800); await shot('h5b-place');
  await press('[data-mix]'); assert.match((await room()).place, /^[0-5]{6}$/); await press('[data-doing="floor"]'); assert.ok(await name('shelf'), 'the room is as it was');
  await page.eval(() => document.querySelector('[data-furnish]').click()); await wait(() => document.querySelector('[data-counter="furniture"][aria-pressed="true"]'), 'furniture for sale'); await escape(); await pause(300);
  assert.ok(await page.eval(() => document.querySelector('[data-thing="room"]') !== null && !document.querySelector('[data-thing="me"]')), 'back inside'); await escape(); await pause(300); assert.ok(await name('me'), 'outside again');

  // The living room: shut it is one's own; open, whoever has the link comes in and finds the library books.
  await go('balloon'); await pause(300); await go('ground:parlour'); await wait(() => document.querySelector('[data-thing="door2"]'), 'in the living room'); await pause(800); await shot('h5c-parlour');
  // How much of the picture under the name of the door is the light behind it. Something may stand before a part of it. The canvas holds a picture only while it is being drawn.
  // A guest is not offered the door, so it is looked for where the host saw it, once the view has come to rest.
  await page.eval(async () => { const at = () => { const { left, top } = document.querySelector('[data-thing="door2"]').getBoundingClientRect(); return `${left},${top}`; }; for (let i = 0, still = 0, last = ''; i < 300 && still < 20; i++) { await new Promise(requestAnimationFrame); const now = at(); still = now === last ? still + 1 : 0; last = now; } });
  const door = await page.eval(() => { const { left, width, bottom } = document.querySelector('[data-thing="door2"]').getBoundingClientRect(); return { left, width, bottom }; });
  const light = () => page.eval(async at => {
    const view = document.getElementById('house'), area = view.getBoundingClientRect(), copy = document.createElement('canvas'); copy.width = 120; copy.height = 160; const pen = copy.getContext('2d', { willReadFrequently:true }), by = view.width / area.width;
    for (let i = 0; i < 120; i++) { await new Promise(requestAnimationFrame); pen.drawImage(view, (at.left + at.width / 2 - 60 - area.left) * by, (at.bottom - area.top) * by, 120 * by, 160 * by, 0, 0, 120, 160); const { data } = pen.getImageData(0, 0, 120, 160); let seen = 0, lit = 0; for (let j = 0; j < data.length; j += 4) { seen += data[j + 3]; if (data[j] > 250 && Math.abs(data[j + 1] - 217) < 6 && Math.abs(data[j + 2] - 138) < 8) lit++; } if (seen) return lit; }
    return -1;
  }, door);
  // The door is drawn anew a moment after it was opened or shut.
  const lightOf = async good => { let lit; for (let i = 0; i < 20; i++) { lit = await light(); if (good(lit)) break; await pause(200); } return lit; };
  const shut = await light(); assert.ok(shut >= 0 && shut < 200, `the door is shut before it was ever opened: ${shut}`);
  await go('seat:parlour:4'); await wait(() => !document.getElementById('world-ring').hidden, 'seated at home'); await escape();
  await go('door2'); await pause(200); await page.eval(() => document.querySelector('[data-invite]').click()); await wait(() => JSON.parse(localStorage.getItem('lingtype-home') || '{}').code, 'the door is open'); await pause(600); await shot('h5c-open'); { const lit = await lightOf(lit => lit > shut + 400); assert.ok(lit > shut + 400, `light behind the open door: ${lit}`); }
  const code = await page.eval(() => JSON.parse(localStorage.getItem('lingtype-home')).code), visiting = seat => place('home', 'sync', { visitor:guest, room:code, seat, name:'Weena', look:guestLook });
  await go('seat:parlour:5'); await wait(() => !document.getElementById('world-ring').hidden, 'seated with the door open'); await escape();
  assert.deepEqual((await visiting(1)).people.map(person => person.seat), [1, 5]); await wait(() => /Weena/.test(document.querySelector('[data-thing="seat:parlour:1"]')?.textContent), 'the guest is seen');
  assert.equal((await (await fetch(`${base}api/homes/${code}`)).json()).room.paint, (await room()).paint, 'guests find the paint');
  await go('door2'); await pause(200); await page.eval(() => document.querySelector('[data-shut]').click()); await wait(() => !JSON.parse(localStorage.getItem('lingtype-home')).code, 'the door is shut'); await pause(600); await shot('h5c-shut'); { const lit = await lightOf(lit => lit >= 0 && lit < 100); assert.ok(lit >= 0 && lit < 100, `and none behind the shut one: ${lit}`); }
  assert.equal((await fetch(`${base}api/homes/${code}`)).status, 404);
  // Someone else's, by link.
  const theirs = await fetch(`${base}api/homes`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ ownerKey:'k'.repeat(40), name:'Filby', look:guestLook, worn:'crown', books:[id], stats:{ chars:10, minutes:5, days:2 }, room:{ pet:'fox', chairs:'chairs-navy', rug:'rug-ocean', wall:'wall', place:'719b3a', paint:'7134' } }) }).then(response => response.json());
  await page.eval(code => { location.hash = `home-${code}`; }, theirs.code); await wait(() => /Filby.*1/.test(document.querySelector('[data-thing="case"]')?.textContent), "a friend's shelf");
  await pause(1500); await shot('h5d-friends-room'); { const lit = await lightOf(lit => lit > 400); assert.ok(lit > 400, `an open door for a guest: ${lit}`); }; assert.match(await name('friend'), /楓糖/); await go('friend'); assert.match(await page.eval(() => document.getElementById('home-message').textContent), /楓糖/);
  await go('case'); await pause(200); assert.match(await page.eval(() => document.getElementById('world-ring').textContent), /Filby.*The Time Machine/s); await shot('h5d-friend');
  await escape(); await escape(); await escape(); await pause(300);

  // Motion switched off in the middle of a flight ends it at once instead of leaving nothing to go to.
  await go('balloon'); await wait(() => !document.getElementById('world-things').classList.contains('waiting'), 'the map'); await go('ground:cafe'); await pause(400);
  await page.send('Emulation.setEmulatedMedia', { features:[{ name:'prefers-reduced-motion', value:'reduce' }] }); await wait(() => document.querySelector('[data-thing="self"]') && !document.getElementById('talk').hidden, 'landed');
  await page.send('Emulation.setEmulatedMedia', { features:[] });

  // A due word waits in the fire, and is brought back from memory.
  await page.eval(() => {
    const day = 86400000, words = [['paradox', '悖論'], ['radiance', '柔和的光輝'], ['geometry', '幾何學']];
    localStorage.setItem('lingtype-notebook', JSON.stringify(words.map(([word, zh], i) => ({ word, translations:{ zh }, sentences:[{ text:`A sentence with ${word}.`, source:'' }], added:i + 1, practiced:1, missed:0, recalled:1, last:Date.now() - 3 * day, reviewIntervalDays:3, reviewDue:Date.now() + (i ? 2 : -1) * day }))));
  });
  await page.goto(`${base}?due`, { settleMs:1200 }); await wait(() => document.documentElement.dataset.built, 'built again'); await pause(2200);
  assert.match(await name('fire'), /1/); await click('fire'); await wait(() => document.getElementById('recall-dialog').open, 'asked'); await pause(600);
  await page.send('Input.insertText', { text:'paradox' }); await pause(1500); await page.eval(() => document.getElementById('recall-skip').click()); await pause(300);
  assert.equal(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-notebook')).find(entry => entry.word === 'paradox').reviewIntervalDays), 7);
  await go('board'); await pause(500); assert.equal(await page.eval(() => document.querySelectorAll('#board-quests .stamp').length), 1); await shot('h6-board');

  // Closing the panel ends the furnishing, so everything of the house is there again and the road leads out.
  await escape(); await wait(() => document.querySelector('[data-thing="room"]'), 'back from the board'); await go('room'); await wait(() => document.querySelector('[data-paint="8"]'), 'the paints again'); await escape(); await wait(() => document.querySelector('[data-thing="road"]') && document.querySelector('[data-thing="balloon"]'), 'the house again');
  await go('road'); await wait(() => document.querySelector('[data-thing="self"]') && !document.getElementById('talk').hidden, 'out on foot');

  // On a phone names do not cover each other and every page fits.
  await page.setViewport({ width:390, height:844 }); await page.goto(`${base}?phone`, { settleMs:1200 }); await wait(() => document.documentElement.dataset.built, 'built on a phone'); await pause(2200);
  // Measured once the camera has come to rest, which takes a busy machine longer.
  { const at = () => page.eval(() => { const box = document.querySelector('[data-thing="balloon"]').getBoundingClientRect(); return `${Math.round(box.left)},${Math.round(box.top)}`; }); let still = 0, last = ''; for (let i = 0; i < 40 && still < 3; i++) { const now = await at(); still = now === last ? still + 1 : 0; last = now; await pause(400); } }
  await shot('h7-phone');
  const boxes = await page.eval(() => [...document.querySelectorAll('.thing:not(.seat)')].map(node => { const box = node.getBoundingClientRect(); return [box.left, box.top, box.right, box.bottom]; }));
  for (const [i, a] of boxes.entries()) { assert.ok(a[0] >= 0 && a[2] <= 390 && a[1] >= 0 && a[3] <= 844, `name ${i} is on the screen`); for (const b of boxes.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `name ${i} is clear`); }
  { const [left, top, right, bottom] = await page.eval(() => { const box = document.querySelector('[data-thing="balloon"]').getBoundingClientRect(); return [box.left, box.top, box.right, box.bottom]; }); assert.ok(left > 40 && right < 380 && top > 40, `the balloon is in the picture: ${[left, top, right, bottom]}`); }
  // Two fingers moving apart bring the view nearer.
  const touch = (type, points) => page.send('Input.dispatchTouchEvent', { type, touchPoints:points.map((x, id) => ({ x, y:420, id })) }), wide = at => Math.hypot(at.shelf[0] - at.fire[0], at.shelf[1] - at.fire[1]), before2 = wide(await spots());
  await touch('touchStart', [180]); await touch('touchStart', [180, 220]); for (const by of [5, 10, 15, 20]) await touch('touchMove', [180 - by, 220 + by]); await touch('touchEnd', []); await pause(900);
  const after2 = wide(await spots()); assert.ok(after2 > before2 * 1.3, `two fingers: ${before2} to ${after2}`);
  // From the balloon every place is in the picture with its name, and is what a finger finds there.
  await page.send('Emulation.setTouchEmulationEnabled', { enabled:true });
  for (const [width, height] of [[390, 844], [375, 667]]) {
    await page.setViewport({ width, height }); await page.goto(`${base}?map${width}`, { settleMs:1200 }); await wait(() => document.documentElement.dataset.built, 'built for the map'); await go('balloon'); await wait(() => document.querySelector('[data-thing="ground:parlour"]') && !document.getElementById('world-things').classList.contains('waiting'), 'the map on a phone'); await pause(1200); await shot(`h7-map-${width}`);
    const places = await page.eval(() => [...document.querySelectorAll('.thing')].map(node => { const box = node.getBoundingClientRect(); return { id:node.dataset.thing, seen:getComputedStyle(node).visibility === 'visible' && getComputedStyle(node).opacity === '1', whole:node.scrollWidth <= node.clientWidth, box:[box.left, box.top, box.right, box.bottom] }; }));
    assert.equal(places.length, 14);
    for (const [i, { id, seen, whole, box:a }] of places.entries()) {
      assert.ok(seen && whole && a[0] >= 0 && a[2] <= width && a[1] >= 0 && a[3] <= height, `${id} says its name at ${width}: ${a}`); for (const { box:b } of places.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `${id} is clear of the others at ${width}`);
      // A finger on the name finds the place, at its upper and its lower edge.
      for (const y of [a[1] + 1, a[3] - 2]) { await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:(a[0] + a[2]) / 2, y }); assert.equal(await page.eval(() => document.querySelector('.thing.near')?.dataset.thing), id, `${id} is found at its name at ${width}`); }
    }
    // Names move out of each other's way, so one may stand over a neighbour. Swept over in steps of 14 pixels, every place still has room for a finger.
    const room = {}, low = Math.min(...places.map(one => one.box[1])), high = Math.max(...places.map(one => one.box[3])) + 60;
    for (let y = low; y < high; y += 14) for (let x = 4; x < width; x += 14) { await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x, y }); const id = await page.eval(() => document.querySelector('.thing.near')?.dataset.thing); if (id) room[id] = (room[id] || 0) + 1; }
    for (const { id } of places) assert.ok(room[id] >= 8, `${id} has room for a finger at ${width}: ${room[id]} of ${JSON.stringify(room)}`);
  }
  { const [x, y] = await page.eval(() => { const box = document.querySelector('[data-thing="ground:parlour"]').getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 16]; }); await page.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y }] }); await page.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await wait(() => document.querySelector('[data-thing="door2"]'), 'one touch goes to the living room at the edge'); }
  for (const view of ['public', 'shelf', 'history', 'notebook', 'cat', 'import']) { await page.goto(`${base}?${view}#${view}`, { settleMs:500 }); assert.equal(await page.eval(() => document.documentElement.scrollWidth <= 390), true, `${view} fits a phone`); }
  assert.deepEqual(page.consoleErrors, []);
  console.log('home-rooms-browser: ok');
} finally { await browser.close(); }
