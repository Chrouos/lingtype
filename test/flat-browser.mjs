// A reader whose window cannot draw the world is still in it, and people coming and going leave nothing behind in the graphics memory.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const sync = (place, visitor, more) => fetch(`${base}api/places/${place}/sync`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor, look:'123456', ...more }) }).then(response => response.json());
const browsers = [];
// Each in a browser of its own: a page behind another one draws nothing.
const open = async source => { const browser = await Browser.launch(); browsers.push(browser); const page = await browser.newPage(); await page.setViewport({ width:1280, height:800 }); await page.send('Page.addScriptToEvaluateOnNewDocument', { source }); await page.goto(base, { settleMs:800 }); return page; };
const until = async (page, check, what) => { for (let i = 0; i < 150; i++) { if (await page.eval(check)) return; await pause(100); } assert.fail(what); };
try {
  const page = await open(`const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /webgl/.test(kind) ? null : get.call(this, kind, ...more); };`);
  await until(page, () => document.documentElement.dataset.plain === 'true', 'the plain list');
  await until(page, () => /從清單/.test(document.getElementById('home-message').textContent), 'a welcome that does not speak of walking');
  const press = id => page.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id);
  await press('balloon'); await until(page, () => document.querySelector('[data-thing="ground:cafe"]'), 'the places'); await press('ground:cafe'); await until(page, () => document.querySelector('.thing.seat[data-thing^="seat:cafe"]'), 'the seats'); const seat = await page.eval(() => { const node = document.querySelector('.thing.seat[data-thing^="seat:cafe"]'); node.click(); return Number(node.dataset.thing.split(':')[2]); }); await until(page, () => !document.getElementById('talk').hidden, 'seated, with a line to speak'); await pause(500);
  // Somebody walking by sees the reader, hears them, and is heard.
  const walker = { x:308, z:150, name:'Walker' }, first = await sync('town', 'a'.repeat(32), walker), seen = first.around.find(one => one.place === 'cafe' && one.seat === seat); assert.ok(seen, 'the reader is seen from the street');
  await page.eval(() => { document.getElementById('talk-text').value = 'Hello out there'; document.getElementById('talk').requestSubmit(); }); await pause(400);
  assert.ok((await sync('town', 'a'.repeat(32), { ...walker, after:first.last })).messages.some(one => one.text === 'Hello out there'), 'and heard');
  await fetch(`${base}api/places/town/say`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:'a'.repeat(32), kind:'say', text:'Hello in there' }) });
  await until(page, () => /Hello in there/.test(document.getElementById('talk-log').textContent), 'hears the street'); assert.deepEqual(page.consoleErrors.filter(text => !/WebGL/.test(text)), []);

  // Four readers sit down and leave, again and again: the buffers held afterwards stay the same.
  const world = await open(`globalThis.held = 0; for (const type of [WebGL2RenderingContext, WebGLRenderingContext]) { const { createBuffer, deleteBuffer } = type.prototype; type.prototype.createBuffer = function () { held++; return createBuffer.call(this); }; type.prototype.deleteBuffer = function (one) { if (one) held--; return deleteBuffer.call(this, one); }; }`);
  await until(world, () => document.documentElement.dataset.built, 'the world is built'); const tap = id => world.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id);
  await tap('balloon'); await until(world, () => document.querySelector('[data-thing="ground:cafe"]'), 'the map'); await tap('ground:cafe'); await until(world, () => document.querySelector('.thing.seat[data-thing^="seat:cafe"]'), 'the cafe'); await pause(1500); const own = await world.eval(() => { const node = document.querySelector('.thing.seat[data-thing^="seat:cafe"]'); node.click(); return Number(node.dataset.thing.split(':')[2]); }); await until(world, () => !document.getElementById('talk').hidden, 'a seat');
  const crowd = [2, 3, 4, 5, 6, 7].filter(one => one !== own && one !== seat).slice(0, 4), held = [];
  for (let round = 0; round < 4; round++) {
    await Promise.all(crowd.map(seat => sync('cafe', String(seat).repeat(32), { seat, name:'Crowd', x:308, z:136 }))); await until(world, () => [...document.querySelectorAll('.thing.person')].filter(node => /Crowd/.test(node.textContent)).length === 4, 'four more'); await pause(500);
    await Promise.all(crowd.map(seat => fetch(`${base}api/places/cafe/leave`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:String(seat).repeat(32) }) }))); await until(world, () => ![...document.querySelectorAll('.thing.person')].some(node => /Crowd/.test(node.textContent)), 'gone again'); await pause(700); held.push(await world.eval(() => held));
  }
  console.log('buffers held after each round', held.join(' ')); /* A leak of figures adds about a hundred every round. */ assert.ok(held.at(-1) - held[0] <= 20, `buffers grow: ${held}`);
  // The door of the living room is hung anew each time it is opened or shut, and the old one is let go.
  await world.goto(`${base}?door`, { settleMs:800 }); await until(world, () => document.documentElement.dataset.built, 'the world again'); await tap('balloon'); await until(world, () => document.querySelector('[data-thing="ground:parlour"]'), 'the map again'); await tap('ground:parlour'); await until(world, () => document.querySelector('[data-thing="door2"]'), 'the living room');
  const press2 = selector => world.eval(selector => document.querySelector(selector).click(), selector), doors = [];
  for (let round = 0; round < 4; round++) { await tap('door2'); await press2('[data-invite]'); await until(world, () => JSON.parse(localStorage.getItem('lingtype-home') || '{}').code, 'open'); await pause(700); await tap('door2'); await press2('[data-shut]'); await until(world, () => !JSON.parse(localStorage.getItem('lingtype-home')).code, 'shut'); await pause(700); doors.push(await world.eval(() => held)); }
  console.log('buffers held with the door shut again', doors.join(' ')); assert.ok(doors.at(-1) - doors[0] <= 6, `doors pile up: ${doors}`);
  console.log('flat checks passed');
} finally { await Promise.all(browsers.map(browser => browser.close())); }
