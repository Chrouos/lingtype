// A night in the reading house, played with real keys: words are asked for from memory, the
// review dates follow, and the keyboard always returns to the book.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', shots = process.env.NIGHT_SHOTS;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1440, height:900 });
  const special = { Enter:{ code:'Enter', windowsVirtualKeyCode:13, text:'\r' }, Tab:{ code:'Tab', windowsVirtualKeyCode:9 }, Escape:{ code:'Escape', windowsVirtualKeyCode:27 } };
  const press = async key => { await page.send('Input.dispatchKeyEvent', { type:'keyDown', key, ...(special[key] || { text:key }) }); await page.send('Input.dispatchKeyEvent', { type:'keyUp', key, ...(special[key] ? { code:special[key].code } : {}) }); };
  const type = async text => { for (const key of text) await press(key); };
  const shot = name => shots ? page.screenshot({ path:`${shots}/${name}.png` }) : null;
  const state = () => page.eval(() => ({ open:document.getElementById('recall-dialog').open, kind:document.getElementById('recall-dialog').dataset.kind, line:document.querySelector('.recall-line')?.textContent, note:document.getElementById('recall-note').textContent, meaning:document.querySelector('.recall-meaning')?.textContent, focus:document.activeElement.id, text:document.querySelector('.para .en')?.textContent.trimEnd(), target:[...document.querySelectorAll('.target')].map(node => node.textContent).join('') }));
  const notes = () => page.eval(() => JSON.parse(localStorage.getItem('lingtype-notebook') || '[]'));
  const until = async (check, what, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await pause(80)) { const value = await state(); if (check(value)) return value; } assert.fail(what); };

  await page.goto(`${base}#public`, { settleMs:900 });
  for (let i = 0; i < 60 && !await page.eval(() => document.querySelector('#public-books .book')); i++) await pause(100);
  await page.eval(() => [...document.querySelectorAll('#public-books .book')].find(node => node.textContent === 'The Time Machine').click());
  // Each button is pressed once it can be seen, however long a busy machine takes to bring it.
  const ready = async id => { for (const end = Date.now() + 15000; Date.now() < end; await pause(80)) if (await page.eval(id => { const node = document.getElementById(id); return Boolean(node && !node.disabled && node.getClientRects().length); }, id)) return pause(150); assert.fail(`${id} never came`); };
  await ready('add-public-book'); await page.eval(() => document.getElementById('add-public-book').click());
  await ready('preview-night'); await page.eval(() => document.getElementById('preview-night').click());
  await until(value => value.target === 'recondite', 'the first word is marked', 15000);
  assert.equal(await page.eval(() => document.documentElement.dataset.scene), 'house');
  await pause(1200); await shot('1-start');

  // Read six sentences; the first one comes back without its word.
  const read = [];
  async function sentence() { const { text, target } = await state(); read.push({ text, target }); await type(`${text} `); }
  for (let i = 0; i < 6; i++) await sentence();
  let asked = await until(value => value.open, 'the sentence comes back');
  assert.ok(!asked.line.includes('recondite')); assert.equal(asked.meaning, '深奧難懂的'); assert.equal(asked.focus, 'recall-answer');
  await pause(600); await shot('2-echo');
  await type('recondits'); await press('Enter'); assert.match((await state()).note, /很接近/);
  await press('Tab'); await press('Tab');
  assert.equal(await page.eval(() => document.getElementById('recall-answer').placeholder), 'recondite');
  await type('recondite');
  let now = await until(value => !value.open, 'the question closes');
  assert.equal(now.focus, 'typing');
  let [entry] = await notes(); assert.equal(entry.word, 'recondite'); assert.equal(entry.recalled, 0); assert.equal(entry.reviewIntervalDays, 1);
  assert.equal(entry.sentences[0].text, read[0].text);

  // The next one is remembered without help.
  await page.eval(() => {
    const dialog = document.getElementById('recall-dialog'), field = document.getElementById('recall-answer'); let last;
    const press = () => { const event = new InputEvent('beforeinput', { data:'a', inputType:'insertText', cancelable:true, bubbles:true }), now = performance.now(); field.dispatchEvent(event); window.spilled.push([event.defaultPrevented, now - last]); last = now; if (window.spilled.length < 9) setTimeout(press, 100); };
    new MutationObserver((_, watch) => { if (!dialog.open) return; watch.disconnect(); window.spilled = []; last = performance.now(); press(); }).observe(dialog, { attributes:true, attributeFilter:['open'] });
  });
  for (let i = 0; i < 6; i++) await sentence();
  asked = await until(value => value.open, 'another sentence comes back');
  const item = read.find(({ text, target }) => target && target !== 'recondite' && text.replace(target, '') === asked.line);
  // Keys that come without a pause still belong to the book, however long that lasts; after one, the answer is heard.
  for (let i = 0; i < 80 && await page.eval(() => (window.spilled?.length || 0) < 9); i++) await pause(80);
  assert.deepEqual((await page.eval(() => window.spilled)).filter(([, gap]) => gap < 440).filter(([taken]) => !taken), [], 'kept out of the answer');
  assert.ok(item, asked.line); await pause(500); await type(item.target);
  await until(value => !value.open, 'the question closes');
  entry = (await notes()).find(value => value.word === item.target); assert.equal(entry.recalled, 1);
  assert.equal(await page.eval(() => document.querySelectorAll('.incorrect').length), 0, 'no key was lost to a question');

  // Stopping offers the dark room. Escape there leaves the round, not the book.
  await press('Escape'); await pause(500); await shot('3-result');
  await page.eval(() => document.getElementById('night-round').click()); await pause(1500); await shot('4-dark');
  assert.equal((await state()).kind, 'round');
  await type('paradox'); await pause(300);
  assert.equal(await page.eval(() => document.querySelectorAll('.recall-list [data-lit]').length), 1);
  await press('Escape'); assert.equal((await state()).kind, 'end'); await pause(shots ? 3600 : 600); await shot('5-end');
  // What is behind this window is the result, not the book. It counts the words just kept, and Enter goes on from it as it says.
  assert.equal(await page.eval(() => document.getElementById('recall-skip').textContent), '結束這一輪');
  await press('Enter'); await pause(300); now = await state(); assert.equal(now.open, false); assert.equal(await page.eval(() => document.getElementById('result').hidden), false);
  assert.deepEqual(await page.eval(() => [Number(document.getElementById('pick-count').textContent), document.querySelectorAll('#review-text .pick.picked').length > 0]), [(await notes()).length, true], 'the count is up to date');
  await press('Enter'); await until(value => value.focus === 'typing' && !value.open, 'Enter goes on with the book'); assert.equal(await page.eval(() => document.getElementById('result').hidden), true);
  assert.notEqual(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-mood') || '{}').recall), true, 'one night does not change what is kept');
  const all = await notes(); assert.equal(all.find(value => value.word === 'paradox').recalled, 1);
  assert.ok(all.every(value => value.reviewDue > Date.now()));
  assert.equal(all.find(value => value.word === item.target).recalled, 1);

  // A due word is reviewed from memory on the notebook page.
  await page.eval(() => { const list = JSON.parse(localStorage.getItem('lingtype-notebook')); for (const value of list) if (value.word === 'paradox') value.reviewDue = 1; localStorage.setItem('lingtype-notebook', JSON.stringify(list)); });
  await page.goto(`${base}?again#notebook`, { settleMs:900 });
  await page.eval(() => document.getElementById('notebook-due').click()); await pause(600); await shot('6-review');
  const before = (await notes()).find(value => value.word === 'paradox');
  await press('Escape'); await press('Escape'); await pause(200);
  assert.deepEqual((await notes()).find(value => value.word === 'paradox'), before, 'leaving early changes no review');
  await page.eval(() => document.getElementById('notebook-due').click()); await pause(600);
  await type('paradox'); await press('Escape'); assert.equal((await state()).kind, 'end'); await pause(1400); assert.equal((await state()).kind, 'end');
  entry = (await notes()).find(value => value.word === 'paradox'); assert.equal(entry.reviewIntervalDays, 3); assert.equal(entry.recalled, 2);
  await press('Escape');

  // On a phone the house is under the text and nothing scrolls sideways.
  await page.setViewport({ width:390, height:844 });
  await page.goto(`${base}?phone#practice`, { settleMs:1200 });
  await page.eval(() => document.getElementById('preview-night').click()); await pause(1500); await shot('7-phone');
  assert.equal(await page.eval(() => document.documentElement.scrollWidth <= 390), true);
  assert.deepEqual(page.consoleErrors, []);
  console.log('night-browser: ok');
} finally { await browser.close(); }
