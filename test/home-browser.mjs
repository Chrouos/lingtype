// The world is the way in: things are gone up to with the pointer or the keyboard, and others are met at their seats.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', shots = process.env.HOME_SHOTS;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const guest = 'c'.repeat(32), guestLook = '124103';
const place = (name, action, body) => fetch(`${base}api/places/${name}/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }).then(response => response.json());
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1440, height:900 });
  const shot = name => shots ? page.screenshot({ path:`${shots}/${name}.png` }) : null;
  const wait = async (check, what, ...more) => { for (let i = 0; i < 80; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(what); };
  const hash = () => page.eval(() => location.hash);
  const name = id => page.eval(id => document.querySelector(`[data-thing="${id}"]`)?.textContent ?? null, id);
  const go = id => page.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id);
  const escape = () => page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', windowsVirtualKeyCode:27 });
  // Clicks the thing itself, just under its name, as a reader would.
  async function click(id) {
    const [x, y] = await page.eval(id => { const box = document.querySelector(`[data-thing="${id}"]`).getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 34]; }, id);
    await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x, y });
    assert.equal(await page.eval(() => document.querySelector('.thing.near')?.dataset.thing), id, `${id} is under the pointer`);
    await pause(260); assert.ok(await page.eval(() => Number(getComputedStyle(document.querySelector('.thing.near')).opacity) > .5), `${id} says its name`);
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button:'left', clickCount:1 });
  }

  // The world is the first thing seen: no page, no row of buttons.
  await page.goto(base, { settleMs:1200 }); await wait(() => document.documentElement.dataset.built, 'the world is built');
  await page.eval(() => { window.confirm = () => true; }); await pause(2200); await shot('h0-world');
  assert.equal(await page.eval(() => [...document.querySelectorAll('main>.view')].filter(view => !view.hidden).map(view => view.id).join()), 'view-world');
  assert.equal(await page.eval(() => [...document.querySelectorAll('.nav button')].filter(button => button.offsetWidth > 1).length), 0);
  await wait(() => /At the coffee shop/.test(document.querySelector('[data-thing="chair"]')?.textContent), 'an easy first text');

  // The wheel brings the view nearer to what is under it, dragging moves it, and neither opens anything.
  const spots = () => page.eval(() => Object.fromEntries(['shelf', 'fire', 'board'].map(id => [id, (box => [box.left + box.width / 2, box.bottom])(document.querySelector(`[data-thing="${id}"]`).getBoundingClientRect())])));
  const apart = at => Math.hypot(at.shelf[0] - at.board[0], at.shelf[1] - at.board[1]), wheel = (deltaY, [x, y]) => page.send('Input.dispatchMouseEvent', { type:'mouseWheel', x, y, deltaX:0, deltaY });
  const far = await spots(), aim = far.fire;
  for (let i = 0; i < 3; i++) await wheel(-120, aim); await pause(900);
  const close = await spots(); await shot('h0b-near');
  assert.ok(apart(close) > apart(far) * 1.6, `nearer: ${apart(far)} to ${apart(close)}`); assert.ok(Math.hypot(close.fire[0] - aim[0], close.fire[1] - aim[1]) < 40, `what is pointed at stays: ${aim} to ${close.fire}`);
  await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:700, y:500, button:'left', clickCount:1 });
  for (const x of [720, 760, 800]) await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x, y:500, button:'left', buttons:1 });
  await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:800, y:500, button:'left', clickCount:1 }); await pause(900);
  const moved = await spots(); assert.ok(Math.abs(moved.fire[0] - close.fire[0] - 100) < 30, `dragged: ${close.fire} to ${moved.fire}`); assert.equal(await page.eval(() => document.getElementById('view-world').hidden), false, 'a drag opens nothing');
  for (let i = 0; i < 6; i++) await wheel(120, aim); await wheel(-120, aim); await pause(900);
  assert.ok(apart(await spots()) < apart(far) * 1.1, 'and back again');

  // A click on empty ground leaves the view where it is, however often; only dragging moves it.
  const tap = async (x, y, from = [x, y]) => { await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:from[0], y:from[1], button:'left', clickCount:1 }); if (from[0] !== x) for (const k of [.3, .6, 1]) await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:from[0] + (x - from[0]) * k, y, button:'left', buttons:1 }); await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x, y, button:'left', clickCount:1 }); await pause(1800); };
  const still = await spots(), lawn = await page.eval(() => { const { left, bottom } = document.querySelector('[data-thing="me"]').getBoundingClientRect(); return [left - 190, bottom + 70]; });
  for (let i = 0; i < 3; i++) await tap(...lawn); const went = await spots(); assert.ok(Math.hypot(went.fire[0] - still.fire[0], went.fire[1] - still.fire[1]) < 3, `the view stayed: ${still.fire} to ${went.fire}`); assert.ok(await page.eval(() => document.querySelector('[data-thing="stall"]') && document.getElementById('world-ring').hidden), 'nothing opened');
  await tap(lawn[0] - 100, lawn[1], lawn); assert.ok(Math.abs((await spots()).fire[0] - went.fire[0] + 100) < 30, 'dragging works without coming nearer');
  for (let i = 0; i < 8; i++) await wheel(120, aim); await pause(300); for (let i = 0; i < 2; i++) await wheel(-120, aim); await pause(1200);

  // The book in hand is on show, and can be read or changed from there.
  assert.match(await page.eval(() => document.getElementById('carried').textContent), new RegExp(await page.eval(() => document.getElementById('carried').title)));
  assert.ok(await page.eval(() => document.getElementById('carried').title.length > 0 && document.getElementById('carried').getBoundingClientRect().width > 80), 'the book in hand is shown');
  await page.eval(() => document.getElementById('carried').click()); assert.ok(await page.eval(() => document.querySelector('#world-ring [data-read]') && document.querySelector('#world-ring [data-swap]')), 'read it or change it'); await pause(300); await shot('h1b-hand'); await page.eval(() => document.getElementById('carried').click()); assert.equal(await page.eval(() => document.getElementById('world-ring').hidden), true);

  // Going up to the bookcase opens it; Escape and a click on the world beside it both go back.
  await click('shelf'); await pause(500); assert.equal(await hash(), '#shelf'); await shot('h1-shelf');
  await escape(); await pause(200); assert.equal(await hash(), '#world');
  await go('slate'); await pause(500); assert.equal(await hash(), '#notebook');
  for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x:60, y:500, button:'left', clickCount:1 });
  await pause(1500); assert.equal(await hash(), '#world');

  // A double click opens a page and leaves it open. A press that began in the page and ends beside it does not close it.
  await go('shelf'); await escape(); await pause(1500); await click('shelf'); await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:60, y:500, button:'left', clickCount:2 }); await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:60, y:500, button:'left', clickCount:2 }); await pause(300); assert.equal(await hash(), '#shelf');
  await page.send('Input.dispatchMouseEvent', { type:'mousePressed', x:720, y:450, button:'left', clickCount:1 }); await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:60, y:500, button:'left', clickCount:1 }); await pause(300); assert.equal(await hash(), '#shelf');
  await escape(); await pause(1500); assert.equal(await hash(), '#world');

  // The reader's own figure can be dressed, and stays so.
  await go('me'); await pause(300);
  const before = await page.eval(() => localStorage.getItem('lingtype-look'));
  await page.eval(() => { document.querySelector('[data-part="hat"][data-step="1"]').click(); const name = document.getElementById('look-name'); name.value = 'Mina'; name.dispatchEvent(new Event('change', { bubbles:true })); });
  const look = await page.eval(() => localStorage.getItem('lingtype-look')); assert.match(look, /^[0-7][0-9a-k][0-9a-f]{3}[0-9a-i]$/); assert.notEqual(look, before); await pause(900); await shot('h2-me');
  await escape(); await pause(200); assert.equal(await page.eval(() => document.getElementById('wardrobe').hidden), true);

  // A library book, begun, is the one the chair goes on with.
  await page.eval(() => document.getElementById('nav-public').click()); await wait(() => [...document.querySelectorAll('#public-books .book')].some(node => node.textContent === 'The Time Machine'), 'the library');
  const id = await page.eval(() => { const book = [...document.querySelectorAll('#public-books .book')].find(node => node.textContent === 'The Time Machine'); book.click(); return book.dataset.bookId; }); await pause(600);
  await page.eval(() => document.getElementById('add-public-book').click()); await pause(700);
  await page.eval(() => document.getElementById('preview-start').click()); await pause(900); await page.eval(() => document.getElementById('typing').focus());
  await page.send('Input.insertText', { text:'The Time Traveller' }); await pause(300);
  await page.eval(() => document.getElementById('nav-world').click()); await pause(500);
  assert.match(await name('chair'), /The Time Machine/);
  assert.match(await page.eval(() => { document.getElementById('nav-shelf').click(); return document.querySelector('#shelf-books .shelf-group:nth-child(2)').textContent; }), /The Time Machine/, 'a borrowed book has its own shelf');
  await escape(); await pause(1500);

  // Out on the road with the book in hand, and on foot to the classroom, where someone is reading.
  const other = { visitor:guest, seat:1, name:'Weena', look:guestLook, bookId:id, at:3, of:52, status:'tea', note:'So good!', x:308, z:-117 }, mineIn = state => state.people.find(person => person.name === 'Mina'), at = seat => `seat:classroom:${seat}`;
  await place('classroom', 'sync', other);
  await go('balloon'); await pause(500); assert.equal(await page.eval(() => document.getElementById('world-things').classList.contains('waiting')), true, 'the view is still on its way out, once and not in a jump'); await wait(() => !document.getElementById('world-things').classList.contains('waiting'), 'and stands still'); await wait(() => /1/.test(document.querySelector('[data-thing="ground:classroom"]')?.textContent), 'the map says who is where');
  assert.match(await page.eval(() => document.getElementById('home-message').textContent), /The Time Machine/); assert.equal(await page.eval(() => document.querySelectorAll('[data-thing^="ground:"]').length), 11); await pause(4800); assert.equal(await page.eval(() => document.getElementById('world-things').dataset.quiet), undefined, 'the map keeps its names'); await shot('h3-map');
  await click('ground:classroom'); await pause(600); assert.equal(await page.eval(() => document.querySelectorAll('.thing').length), 0, 'on the way nothing is asked');
  await wait(() => /Weena/.test(document.querySelector('[data-thing="seat:classroom:1"]')?.textContent), 'the other reader'); await pause(2200);
  assert.match(await name(at(1)), /So good!.*Weena.*The Time Machine.*3.*52/);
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
  await go(at(1)); await page.eval(() => document.querySelector('.world-ring [data-status="wave"]').click()); await pause(400);
  const met = await place('classroom', 'sync', other); assert.deepEqual([mineIn(met).status, mineIn(met).to], ['wave', met.you]);
  await place('classroom', 'sync', { ...other, status:'cheer', to:mineIn(met).id }); await wait(() => /Weena.*歡呼/.test(document.getElementById('home-message').textContent), 'greeted'); await shot('h4b-greeting');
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
  // What looks like a way out is one: the balloon, and the signpost. The town is not in sight before that.
  const mouse = async (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button:type === 'mouseMoved' ? 'none' : 'left', clickCount:type === 'mouseMoved' ? 0 : 1 }), hit = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  await pause(6000); await shot('h5a-ways'); assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.thing:not(.person,.seat)')].filter(node => !node.matches(':hover,:focus-visible,.pointed,.near') && getComputedStyle(node).opacity !== '0').map(node => node.dataset.thing)), [], 'nothing says its name until it is pointed at');
  const [bx, by] = await page.eval(() => { const box = document.querySelector('[data-thing="balloon"]').getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 40]; });
  await hit(bx, by); await wait(() => document.querySelector('[data-thing="ground:beach"]'), 'the balloon leads out'); await escape(); await pause(2500);
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.thing')].map(node => node.dataset.thing).filter(id => id === 'library' || id.startsWith('cottage'))), [], 'at home there is only the house');
  const [sx, sy] = await page.eval(() => { const box = document.querySelector('[data-thing="road"]').getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 14]; });
  await hit(sx, sy); await wait(() => document.querySelector('[data-thing="self"]') && !document.getElementById('talk').hidden, 'the signpost is gone to on foot'); await wait(() => document.querySelector('[data-thing^="ground:"]'), 'and leads out to the town'); await pause(1500); await shot('h5a-out'); await page.eval(() => document.getElementById('nav-world').click()); await pause(300);
  // The bookstore has its own shelf, and leaving it leads back into the store.
  await go('balloon'); await pause(300); await go('ground:bookstore'); await wait(() => document.querySelector('[data-thing="shelves"]'), 'in the store'); await go('shelves'); await pause(700);
  assert.match(await page.eval(() => document.getElementById('public-heading').textContent), /書店/); await shot('h5b-store'); await escape(); await pause(300); assert.ok(await name('shelves')); await page.eval(() => document.getElementById('nav-world').click()); await pause(300);

  // Inside the house it can be painted, and the way back is one step at a time.
  const room = () => page.eval(() => JSON.parse(localStorage.getItem('lingtype-purse') || '{}').room);
  await go('room'); await wait(() => document.querySelector('[data-paint="8"]'), 'the paints'); await pause(1500); await page.eval(() => document.querySelector('[data-paint="8"]').click()); assert.equal((await room()).paint[0], '8');
  await page.eval(() => document.querySelector('[data-doing="floor"]').click()); await page.eval(() => document.querySelector('[data-paint="3"]').click()); assert.match((await room()).paint, /^8.3.$/); await pause(800); await shot('h5b-room');
  // Things are put in a place chosen in the room itself, or from the panel.
  const press = selector => page.eval(selector => document.querySelector(selector).click(), selector); await press('[data-doing="place"]'); await wait(() => document.querySelector('[data-thing="spot:4"]'), 'the places'); await go('spot:4'); await press('[data-piece="1"]'); assert.equal((await room()).place[4], '1'); await press('[data-spot="1"]'); await press('[data-piece="3"]'); assert.equal((await room()).place.slice(4), '13'); await pause(800); await shot('h5b-place');
  await press('[data-mix]'); assert.match((await room()).place, /^[0-5]{6}$/); await press('[data-clear]'); assert.equal((await room()).place, '000000');
  // The furniture of the house can be put away and coloured, piece by piece or all at once.
  await press('[data-doing="furniture"]'); await press('[data-fit="4"]'); assert.equal((await room()).set[0], '4'); await press('[data-fitting="1"]'); await press('[data-fit="0"]'); assert.equal((await room()).set.slice(0, 2), '40'); await pause(800); await shot('h5b-fit');
  await press('[data-clear]'); assert.equal((await room()).set, '00100001'); await pause(800); await shot('h5b-clear'); await press('[data-doing="floor"]'); assert.ok(await name('shelf'), 'the room is as it was');
  await page.eval(() => document.querySelector('[data-furnish]').click()); await wait(() => document.querySelector('[data-counter="furniture"][aria-pressed="true"]'), 'furniture for sale'); await escape(); await pause(300);
  assert.ok(await page.eval(() => document.querySelector('[data-thing="room"]') !== null && !document.querySelector('[data-thing="me"]')), 'back inside'); await escape(); await pause(300); assert.ok(await name('me'), 'outside again');

  // The living room: shut it is one's own; open, whoever has the link comes in and finds the library books.
  await go('balloon'); await pause(300); await go('ground:parlour'); await wait(() => document.querySelector('[data-thing="door2"]'), 'in the living room'); await pause(800); await shot('h5c-parlour');
  await go('seat:parlour:4'); await wait(() => !document.getElementById('world-ring').hidden, 'seated at home'); await escape();
  await go('door2'); await pause(200); await page.eval(() => document.querySelector('[data-invite]').click()); await wait(() => JSON.parse(localStorage.getItem('lingtype-home') || '{}').code, 'the door is open');
  const code = await page.eval(() => JSON.parse(localStorage.getItem('lingtype-home')).code), visiting = seat => place('home', 'sync', { visitor:guest, room:code, seat, name:'Weena', look:guestLook });
  await go('seat:parlour:5'); await wait(() => !document.getElementById('world-ring').hidden, 'seated with the door open'); await escape();
  assert.deepEqual((await visiting(1)).people.map(person => person.seat), [1, 5]); await wait(() => /Weena/.test(document.querySelector('[data-thing="seat:parlour:1"]')?.textContent), 'the guest is seen');
  assert.equal((await (await fetch(`${base}api/homes/${code}`)).json()).room.paint, (await room()).paint, 'guests find the paint');
  await go('door2'); await pause(200); await page.eval(() => document.querySelector('[data-shut]').click()); await wait(() => !JSON.parse(localStorage.getItem('lingtype-home')).code, 'the door is shut');
  assert.equal((await fetch(`${base}api/homes/${code}`)).status, 404);
  // Someone else's, by link.
  const theirs = await fetch(`${base}api/homes`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ ownerKey:'k'.repeat(40), name:'Filby', look:guestLook, worn:'', books:[id], stats:{ chars:10, minutes:5, days:2 }, room:{ pet:'fox', chairs:'chairs-navy', rug:'rug-ocean', wall:'wall', place:'719b3a', paint:'7134' } }) }).then(response => response.json());
  await page.eval(code => { location.hash = `home-${code}`; }, theirs.code); await wait(() => /Filby.*1/.test(document.querySelector('[data-thing="case"]')?.textContent), "a friend's shelf");
  await pause(1500); await shot('h5d-friends-room'); assert.match(await name('friend'), /楓糖/); await go('friend'); assert.match(await page.eval(() => document.getElementById('home-message').textContent), /楓糖/);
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
  for (const view of ['public', 'shelf', 'history', 'notebook', 'cat', 'import']) { await page.goto(`${base}?${view}#${view}`, { settleMs:500 }); assert.equal(await page.eval(() => document.documentElement.scrollWidth <= 390), true, `${view} fits a phone`); }
  assert.deepEqual(page.consoleErrors, []);
  console.log('home-browser: ok');
} finally { await place('classroom', 'leave', { visitor:guest }).catch(() => {}); await browser.close(); }
