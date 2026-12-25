// Run against a running server with the bundled library; set LINGTYPE_URL to change the address.
// The reading page's scene, sounds and companion, and reading a shared book in company:
// another reader is seen, a sentence is quoted on the book's page, and its link is shared.
// Set LINGTYPE_SHOTS to a folder to keep screenshots.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.LINGTYPE_SHOTS;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width:1360, height:850 });
  const shot = async name => { if (shots) await page.screenshot({ path:`${shots}/${name}.png` }); };
  const wait = async (check, label) => {
    for (let i = 0; i < 100; i++) { if (await page.eval(check)) return; await sleep(100); }
    throw new Error(`Timed out: ${label} ${JSON.stringify(page.consoleErrors)}`);
  };
  const press = async key => {
    await page.send('Input.dispatchKeyEvent', { type:'keyDown', key, text:key });
    await page.send('Input.dispatchKeyEvent', { type:'keyUp', key });
    await sleep(15);
  };
  const click = async selector => {
    const { x, y } = await page.eval(target => { const node = document.querySelector(target); node.scrollIntoView({ block:'nearest' }); const box = node.getBoundingClientRect(); return { x:box.x + box.width / 2, y:box.y + box.height / 2 }; }, selector);
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button:'left', clickCount:1 });
    await sleep(60);
  };
  const scene = () => page.eval(() => document.documentElement.dataset.scene);

  await page.goto(`${base}?mood=${Date.now()}`, { settleMs:300 });
  await page.eval('localStorage.clear(); indexedDB.deleteDatabase("lingtype")');
  await page.goto(`${base}?mood=${Date.now()}#public`, { settleMs:300 });
  // Counts the sounds that are really started, by kind.
  await page.eval(() => {
    window.heard = { tones:0, noises:0, loops:0 };
    const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...args) { window.heard.tones++; return start.apply(this, args); };
    const play = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...args) { window.heard[this.loop ? 'loops' : 'noises']++; return play.apply(this, args); };
  });
  await wait(() => document.querySelector('#public-books .book'), 'library');
  assert.equal(await page.eval(() => document.documentElement.dataset.place), 'world', 'only the reader has a scene');
  await shot('library');

  const title = 'The Time Machine';
  await page.eval(name => [...document.querySelectorAll('#public-books .book')].find(node => node.textContent === name).click(), title);
  await wait(() => document.getElementById('public-link'), 'book page');
  const id = (await page.eval(() => location.hash)).match(/^#book-([0-9a-f]{32})$/)[1];
  // Without the clipboard permission the link is shown to copy by hand; either way it is on the page.
  await click('#public-link');
  await wait(() => document.getElementById('public-detail-message').textContent.includes('/book/'), 'share link');
  const landing = await (await fetch(`${base}book/${id}`)).text();
  assert.match(landing, /og:title" content="The Time Machine"/);
  await page.goto(`${base}book/${id}`, { settleMs:200 });
  await wait(() => document.getElementById('add-public-book'), 'a shared link opens the book');

  await page.eval(() => {
    window.heard = { tones:0, noises:0, loops:0 };
    const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...args) { window.heard.tones++; return start.apply(this, args); };
    const play = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...args) { window.heard[this.loop ? 'loops' : 'noises']++; return play.apply(this, args); };
  });
  await click('#add-public-book');
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false && !document.getElementById('book-link').hidden, 'book on the shelf');
  assert.equal(await page.eval(() => document.documentElement.dataset.place), 'world', 'a book\'s page is not the reader');

  // Another reader has the same book open.
  const friend = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const post = (action, body) => fetch(`${base}api/workbooks/${id}/community/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) });
  assert.equal((await post('presence', { visitor:friend })).status, 200);

  await click('#book-open'); await click('#preview-start');
  await wait(() => document.getElementById('typing'), 'reader');
  assert.equal(await scene(), 'house');
  const text = await page.eval(() => document.querySelector('.para .en').textContent);
  for (const key of text.slice(0, 40)) await press(key);
  await wait(() => window.heard.loops >= 1, 'the place is heard');
  const { tones, noises, typed } = await page.eval(() => ({ ...window.heard, typed:document.getElementById('typing').value.length }));
  assert.ok(tones >= 40 && noises >= 40, `every key is heard: ${tones} tones and ${noises} noises for ${typed} characters`);
  await wait(() => !document.getElementById('reading-friends').hidden, 'company');
  assert.match(await page.eval(() => document.getElementById('reading-friends').textContent), /1/);
  await shot('reading');
  await press('#');
  await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Backspace', windowsVirtualKeyCode:8 });
  await page.send('Input.dispatchKeyEvent', { type:'keyUp', key:'Backspace', windowsVirtualKeyCode:8 });
  assert.equal(await page.eval(() => document.getElementById('typing').value), text.slice(0, 40), 'the mistake is corrected');

  // Scenes and sounds are chosen in the reader and typing carries on afterwards.
  await click('#mood-menu > summary');
  await shot('menu');
  // On its side a phone has no height for the whole menu, which scrolls to its last button.
  { const [width, height] = await page.eval(() => [innerWidth, innerHeight]); await page.setViewport({ width:844, height:390 }); await sleep(300); await shot('menu-side');
    assert.ok(await page.eval(() => { const node = [...document.querySelectorAll('.mood-list button')].filter(one => one.checkVisibility()).at(-1); node.scrollIntoView({ block:'nearest' }); const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)); }), 'the last of the menu'); await page.setViewport({ width, height }); }
  for (const name of ['train', 'paper', 'house']) {
    await click(`[data-mood="scene"][data-value="${name}"]`);
    assert.equal(await scene(), name);
    if (shots) { await page.eval(() => { document.getElementById('mood-menu').open = false; document.getElementById('typing').focus(); }); await sleep(350); await shot(name); await click('#mood-menu > summary'); }
  }
  await click('[data-mood="scene"][data-value="train"]');
  await click('[data-mood="keys"][data-value="off"]');
  await sleep(500);
  const before = await page.eval(() => window.heard.tones);
  await press(text[40]);
  assert.equal(await page.eval(() => document.getElementById('typing').value), text.slice(0, 41), 'typing continues from the menu');
  assert.equal(await page.eval(() => document.getElementById('mood-menu').open), false);
  assert.equal(await page.eval(() => window.heard.tones), before, 'silent when turned off');

  await click('#mood-menu > summary');
  await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', windowsVirtualKeyCode:27 });
  assert.deepEqual(await page.eval(() => [document.getElementById('mood-menu').open, document.getElementById('result').hidden, document.activeElement.id]), [false, true, 'typing'], 'Esc closes the menu, not the run');

  // Quote the sentence being typed on the book's page, without a comment of one's own.
  await click('#share-quote');
  await wait(() => document.getElementById('quote-dialog').open, 'quote dialog');
  assert.equal(await page.eval(() => document.getElementById('quote-text').textContent), text.trim());
  await page.eval(() => { document.getElementById('quote-name').value = 'Weena'; });
  await shot('quote');
  await click('#quote-form [type=submit]');
  await wait(() => !document.getElementById('quote-dialog').open, 'quote sent');
  assert.equal(await page.eval(() => document.getElementById('typing').value), text.slice(0, 41));
  const community = await (await fetch(`${base}api/workbooks/${id}/community`)).json();
  assert.equal(community.comments[0].author, 'Weena');
  assert.equal(community.comments[0].quote, text.trim());

  // Enough typing brings the first present.
  await page.eval(() => localStorage.setItem('lingtype-companion', JSON.stringify({ chars:299, worn:'', goal:5 })));
  await press(text[41]);
  await click('#pause');
  assert.equal(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-companion')).worn), 'scarf');
  assert.match(await page.eval(() => document.getElementById('session-toast').textContent), /紅圍巾/);

  // Leaving the reader leaves the scene; the cat wears its present.
  await page.eval(() => document.getElementById('nav-cat').click());
  await wait(() => document.querySelector('#companion-card [data-wear="scarf"][aria-pressed="true"]'), 'the cat by the fire');
  assert.equal(await scene(), 'house');
  assert.equal(await page.eval(() => document.querySelector('[data-wear="crown"]').disabled), true);
  await shot('shelf');
  await click('[data-wear=""]');
  assert.equal(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-companion')).worn), '');

  await post('attempts', { visitor:friend, author:'Filby', wpm:42, accuracy:97 });
  await page.goto(`${base}?mood=${Date.now()}#public`, { settleMs:300 });
  await wait(() => /Filby/.test(document.getElementById('public-activity').textContent), 'activity');
  assert.match(await page.eval(() => document.getElementById('public-activity').textContent), /Filby/);
  assert.match(await page.eval(() => document.getElementById('public-comments').textContent), /Weena/);
  await shot('community');
  await page.eval(name => [...document.querySelectorAll('#public-books .book')].find(node => node.textContent === name).click(), title);
  await wait(() => document.querySelector('#public-comment-list .quoted'), 'the quote on the book\'s page');
  await shot('detail');

  // The choice of scene is kept, also on a phone.
  await page.setViewport({ width:390, height:844, mobile:true });
  await page.goto(`${base}?mood=${Date.now()}#shelf`, { settleMs:400 });
  assert.equal(await page.eval(() => document.documentElement.scrollWidth <= innerWidth), true, 'the shelf fits a phone');
  await shot('phone-shelf');
  await click('[data-continue]');
  await wait(() => document.documentElement.dataset.scene === 'train', 'the scene is remembered');
  await sleep(300); await shot('phone-reader');
  assert.equal(await page.eval(() => document.documentElement.scrollWidth <= innerWidth), true, 'the reader fits a phone');
  await click('#mood-menu > summary'); await shot('phone-menu');
  assert.deepEqual(page.consoleErrors, []);
  console.log('scenes, sounds, the companion and reading in company passed');
} finally { await browser.close(); }
