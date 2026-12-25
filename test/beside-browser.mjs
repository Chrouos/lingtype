// Reading the same story side by side in the library: how far the other one is stands at the margin.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { reader } from './helpers/reader.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms)), browser = await Browser.launch();
const friend = (more = {}) => fetch(`${base}api/places/library/sync`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:'f'.repeat(32), look:'123456', name:'Weena', seat:9, x:-78, z:6, at:1, of:1, typing:true, ...more }) }).then(response => response.json());
try {
  const ann = await reader(browser, 'Ann', 'cat');
  await ann.page.eval(() => document.getElementById('lead')?.offsetParent); await ann.page.eval(() => localStorage.setItem('lingtype-language', 'zh'));
  await ann.page.goto(`${base}?library`, { settleMs:500 }); await ann.wait(() => document.documentElement.dataset.built, 'the world is built'); await ann.hold('KeyS', 900);
  await ann.wait(() => document.querySelector('[data-thing="ground:library"]'), 'the library is in sight'); await ann.page.eval(() => document.querySelector('[data-thing="ground:library"]').click());
  await ann.wait(() => document.querySelector('.thing.seat[data-thing^="seat:library"]'), 'comes to the library'); await pause(2500); await ann.page.eval(() => document.querySelector('.thing.seat[data-thing^="seat:library"]').click());
  await ann.wait(() => document.querySelector('#world-ring [data-read]'), 'sits'); await ann.page.eval(() => document.querySelector('#world-ring [data-read]').click()); await ann.wait(() => document.getElementById('typing')?.offsetParent, 'reads');
  await pause(4500); const seen = (await friend()).people.find(one => one.name === 'Ann'); assert.match(seen.bookId, /^story-/); assert.ok(seen.title, 'a story has its title'); assert.match(seen.line, /^all:1:\d+$/);
  const [, , total] = seen.line.split(':'); await friend({ bookId:seen.bookId, line:`all:2:${total}` });
  await ann.wait(total => document.querySelector('[data-part="beside"]').textContent === `Weena 讀到第 2／${total} 句`, 'how far Weena is', total); await ann.shot('beside');
  await friend({ bookId:seen.bookId, line:'' }); await ann.wait(() => document.querySelector('[data-part="beside"]').textContent === 'Weena 也在讀這本書', 'the book only');
  await friend({ bookId:null, line:'all:2:3' }); await ann.wait(() => document.querySelector('[data-part="beside"]').hidden, 'nothing of another book');
  assert.deepEqual(ann.page.consoleErrors, []); console.log('Two read side by side.');
} finally { await browser.close(); }
