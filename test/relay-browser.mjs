// Two readers at the long table: a typing relay sentence by sentence, and an invitation to read from the same page.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { reader } from './helpers/reader.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browsers = await Promise.all([Browser.launch(), Browser.launch()]);
try {
  const [ann, ben] = await Promise.all([reader(browsers[0], 'Ann', 'shiba'), reader(browsers[1], 'Ben', 'cat')]);
  const use = (who, id) => who.page.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id), press = (who, selector) => who.page.eval(selector => document.querySelector(selector).click(), selector);
  const type = (who, text) => who.page.send('Input.insertText', { text }), panel = who => who.page.eval(() => document.getElementById('relay').innerText);
  // People out of books change seats with the hour, so any free one will do.
  const sit = async (who, first) => {
    await use(who, 'balloon'); await who.wait(() => document.querySelector('[data-thing="ground:cafe"]'), 'the map'); if (first) assert.equal(await who.page.eval(() => [...document.querySelectorAll('.thing')].filter(node => /明天的讀書處/.test(node.textContent)).length), 1, 'the map says where people meet tomorrow');
    await use(who, 'ground:cafe'); await who.wait(() => document.querySelector('.thing.seat[data-thing^="seat:cafe"]'), 'a free seat'); await pause(first ? 0 : 1500); const id = await who.page.eval(() => { const node = document.querySelector('.thing.seat[data-thing^="seat:cafe"]'); node.click(); return node.dataset.thing; }); await who.wait(() => document.querySelector('#world-ring [data-relay]'), 'seated'); return id;
  };
  const hers = await sit(ann, true); await sit(ben);
  // Ben gets up again: on foot beside the table he is told of the game too, and one press finds him a seat and a turn.
  await press(ben, '#nav-world'); await pause(300); await ben.hold('KeyS', 250); await ben.wait(() => document.querySelector('[data-thing="self"]'), 'on foot');
  // One opens it, everyone in the place hears of it, and it starts with two.
  await press(ann, '#world-ring [data-relay]'); await ann.wait(() => !document.getElementById('relay').hidden, 'the panel'); assert.equal(await ann.page.eval(() => document.querySelector('[data-relay-act="start"]').disabled), true, 'not alone');
  await ben.wait(() => /Ann.*打字接力/.test(document.getElementById('lead').textContent) && !document.getElementById('lead').hidden, 'is told'); await ben.page.eval(() => document.getElementById('lead').click());
  await ann.wait(() => document.querySelector('[data-relay-act="start"]')?.disabled === false, 'Ben is in'); await ann.shot('r1-lobby'); await press(ann, '[data-relay-act="start"]');
  const at = await ben.page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => /我/.test(node.querySelector('.tag-name')?.textContent) && node.dataset.thing.startsWith('seat:cafe')).dataset.thing);
  const pieces = (await (await fetch(`${base}api/places/cafe/sync`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:'e'.repeat(32), look:'000000', seat:null }) })).json()).relay.pieces.map(piece => piece.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‒–—―]/g, '-').replace(/…/g, '...')); assert.ok(pieces.length > 2);
  // Whose turn it is can type at once; the other sees every letter, and cannot.
  await ann.wait(() => document.activeElement.id === 'relay-text', 'it is her turn'); await type(ann, pieces[0].slice(0, 6)); await ben.wait(text => document.querySelector('.relay-typed')?.textContent === text, 'sees her type', pieces[0].slice(0, 6));
  assert.equal(await ben.page.eval(() => document.getElementById('relay-text').getAttribute('aria-disabled')), 'true'); await ben.shot('r2-watching');
  await type(ann, '#'); assert.equal(await ann.page.eval(() => document.querySelector('.relay-typed').textContent.length), 6, 'a wrong letter stays out'); await ann.shot('r3-typing');
  await type(ann, pieces[0].slice(6)); await ben.wait(() => document.activeElement.id === 'relay-text', 'his turn');
  // Whoever is not on turn stays at the table whatever they type, and after a word to the others the next letter goes into the game.
  await ann.press('KeyW'); await pause(200); assert.equal(await ann.page.eval(() => document.getElementById('relay').hidden), false, 'nobody walks off by typing on');
  await ben.page.eval(() => { const field = document.getElementById('talk-text'); field.focus(); field.value = 'My turn!'; document.getElementById('talk').requestSubmit(); }); assert.equal(await ben.page.eval(() => document.activeElement.id), 'relay-text', 'back to the game after talking');
  // What is said in the middle of it does not disturb the game.
  await ann.say('Go Ben!'); await ben.wait(() => /Go Ben/.test(document.getElementById('talk-log').textContent), 'hears Ann');
  // On a phone the whole panel is on the window, above the line to speak.
  await ben.page.setViewport({ width:390, height:800, mobile:true }); await pause(800); await ben.shot('r4-phone');
  const [left, right, foot, talk] = await ben.page.eval(() => { const a = document.getElementById('relay').getBoundingClientRect(); return [a.left, a.right, a.bottom, document.getElementById('talk').getBoundingClientRect().top]; }); assert.ok(await ben.page.eval(() => [...document.querySelectorAll('#relay p')].every(node => node.getBoundingClientRect().right <= document.getElementById('relay').getBoundingClientRect().right)), 'no line runs out of the panel'); assert.ok(left >= 0 && right <= 390 && foot <= talk, `${[left, right, foot, talk]}`);
  // A keyboard that covers the foot of the window lifts both.
  await ben.page.eval(() => { Object.defineProperty(visualViewport, 'height', { configurable:true, get:() => 500 }); visualViewport.dispatchEvent(new Event('resize')); }); await pause(200);
  const over = await ben.page.eval(() => ['relay', 'talk'].map(id => document.getElementById(id).getBoundingClientRect().bottom)); assert.ok(Math.max(...over) <= 500, `above the keyboard: ${over}`); await ben.shot('r5-keyboard');
  await ben.page.eval(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); }); await ben.page.setViewport({ width:1440, height:900, mobile:false }); await pause(400);
  for (let i = 1; i < pieces.length; i++) { const who = i % 2 ? ben : ann; await who.wait(n => new RegExp(`第 ${n}／`).test(document.getElementById('relay-head').textContent) && document.getElementById('relay-text').getAttribute('aria-disabled') === 'false', `turn ${i + 1}`, i + 1); await who.page.eval(() => document.getElementById('relay-text').focus()); await type(who, pieces[i]); }
  await Promise.all([ann, ben].map(who => who.wait(() => /一起打完/.test(document.getElementById('relay').innerText), 'the end'))); assert.match(await panel(ann), /Ben/); await ann.shot('r6-done');
  assert.ok(await ann.page.eval(() => JSON.parse(localStorage.getItem('lingtype-purse')).coins) >= 10, 'paid once'); for (const who of [ann, ben]) await press(who, '[data-relay-act="close"]');
  // An invitation opens the same book at the same page on the other side.
  await ann.wait(at => /Ben/.test(document.querySelector(`[data-thing="${at}"]`)?.textContent), 'Ben across the table', at);
  await ann.page.eval(() => document.querySelector('.thing.seat, .thing.person')?.blur()); await use(ann, hers); await press(ann, '#world-ring [data-read]'); await ann.wait(() => location.hash === '#practice' && document.getElementById('typing'), 'Ann reads'); await pause(600);
  if (await ann.page.eval(() => document.getElementById('lesson-chooser').hidden === false)) await press(ann, '#preview-start'); await press(ann, '#nav-world'); await pause(500);
  await use(ann, at); await press(ann, '#world-ring [data-together]'); await ben.wait(() => document.querySelector('[data-join]'), 'is asked'); await ben.shot('r7-invited'); await press(ben, '[data-join]');
  await ben.wait(() => location.hash === '#practice' && document.getElementById('typing'), 'reads along'); await press(ann, '#nav-world'); const place = who => who.page.eval(() => document.getElementById('reader-crumb').textContent + document.getElementById('reader-title').textContent);
  assert.equal(await place(ben), await place(ann), 'the same page'); await ben.shot('r8-together');
  // Typing in turns counted as reading, and one press asks somebody home.
  assert.ok(await ann.page.eval(() => Object.values(JSON.parse(localStorage.getItem('lingtype-activity'))).some(day => day.ms > 1000 && day.chars > 0)), 'counted for today');
  await press(ben, '#nav-world'); await pause(500); await use(ann, at); assert.match(await ann.page.eval(() => document.querySelector('#world-ring .ring-from').textContent), /1／3/, 'how far he is is told'); await press(ann, '#world-ring [data-ask-home]'); await ben.wait(() => /客廳/.test([...document.querySelectorAll('[data-join]')].at(-1)?.closest('li').textContent), 'is asked home');
  await ben.page.eval(() => [...document.querySelectorAll('[data-join]')].at(-1).click()); await ben.wait(() => document.querySelector('[data-thing="case"]'), 'in her living room'); await ben.shot('r9-home');
  // The host follows by one press, and both are seen on arriving, without choosing a seat first.
  await ann.wait(() => document.querySelector('[data-join]') && [...document.querySelectorAll('[data-join]')].some(node => /門開著/.test(node.closest('li').textContent)), 'the way home is offered'); await ann.page.eval(() => [...document.querySelectorAll('[data-join]')].find(node => /門開著/.test(node.closest('li').textContent)).click());
  for (const [one, other] of [[ann, 'Ben'], [ben, 'Ann']]) await one.wait(name => [...document.querySelectorAll('[data-thing^="seat:parlour"]')].some(node => node.textContent.includes(name)), `sees ${other} in the living room`, other);
  // Whoever then goes is missed.
  await press(ben, '#nav-world'); await pause(400); if (await ben.page.eval(() => Boolean(document.querySelector('[data-thing="case"]')))) await press(ben, '#nav-world'); await ann.wait(() => /離開了/.test(document.getElementById('talk-log').textContent), 'notices that he has gone');
  assert.deepEqual([...ann.page.consoleErrors, ...ben.page.consoleErrors], []); console.log('relay checks passed');
} finally { await Promise.all(browsers.map(browser => browser.close())); }
