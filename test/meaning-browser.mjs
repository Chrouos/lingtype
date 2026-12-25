// The English is read first: when translations are seen, how one looks at them, and where that is set.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { pause, study } from './helpers/study.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.LINGTYPE_SHOTS;
const lines = ['The farmer walked across the gray prairie before the storm.', 'His dog waited beside the door.', 'They went down into the cellar together.'];
const chapters = [{ title:'One', text:lines.slice(0, 2).join(' ') }, { title:'Two', text:lines[2] }];
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:800 });
  const { wait, press, type, click, tap, open, centre, focus, typed, shot, text } = await study(page, base, { shots, lesson:{ id:'own', title:'The prairie', text:chapters.map(one => one.text).join('\n\n'), sections:chapters } });
  const state = () => page.eval(() => { const now = document.querySelector('.para .tr .now'); return { now:now && getComputedStyle(now).visibility === 'visible' ? now.textContent : '', veiled:Boolean(document.querySelector('.tr.veiled')), past:document.querySelector('.tr.past')?.innerText || '', top:document.querySelector('.beside.after')?.getBoundingClientRect().top }; });
  await open(); await page.eval(() => { const section = document.getElementById('section-mode'); section.value = '0'; section.dispatchEvent(new Event('change')); document.getElementById('typing').focus(); });
  await wait(() => document.querySelector('.tr.veiled'), 'a translation that is hidden');
  assert.match(await text('#session-toast'), /打完一句才會出現譯文/, 'said once where it is set'); await shot('a1-veiled');
  // One key looks at it and hides it again, and nothing moves.
  const before = await state(); assert.equal(before.now, ''); await type('The f'); await press('ArrowDown');
  let now = await state(); assert.match(now.now, /^譯文/); assert.equal(now.top, before.top, 'nothing moves'); assert.equal(await text('#reader-said') !== '', true, 'and it is read out'); await shot('a2-peek');
  await press('ArrowDown'); assert.equal((await state()).veiled, true); assert.equal(await typed(), 'The f'); assert.equal(await focus(), 'typing');
  // So does a click, and typing goes on where it was.
  await click(...await centre('.tr .peek')); assert.match((await state()).now, /^譯文/); assert.equal(await focus(), 'typing'); await press('ArrowDown');
  // Typed to its end the sentence shows what it means, and keeps it while the next one is typed.
  await type(lines[0].slice(5)); now = await state(); assert.match(now.now, /59/); await press('ArrowDown'); assert.match((await state()).now, /59/);
  await type(' His dog'); now = await state(); assert.match(now.past, /59/); assert.equal(now.veiled, true); await shot('a3-past');
  // The last sentence of a chapter has the first of the next one to stay beside.
  await type(lines[1].slice(7)); await wait(() => /They went/.test(document.querySelector('.current-sentence').textContent), 'the next chapter');
  await wait(() => /31/.test(document.querySelector('.tr.past')?.textContent), 'what the last sentence meant'); assert.match(await text('.beside.before'), /beside the door/); await shot('a4-chapter');
  await type('They'); assert.match((await state()).past, /31/);
  // Set for good in the menu, by its buttons.
  const choose = async value => { await page.eval(() => { document.getElementById('mood-menu').open = true; }); await pause(150); await click(...await centre(`[data-mood="meaning"][data-value="${value}"]`)); };
  await page.eval(() => { document.getElementById('mood-menu').open = true; }); assert.equal(await page.eval(() => document.querySelector('[data-mood="meaning"][aria-pressed="true"]').dataset.value), 'after'); await pause(200); await shot('a5-menu');
  await choose('ask'); now = await state(); assert.equal(now.veiled, true); assert.equal(now.past, ''); await choose('always'); assert.equal((await state()).veiled, false); await choose('ask');
  await press('Escape'); await press('ArrowDown'); assert.match((await state()).now, /40/); await press('ArrowDown');
  await type(lines[2].slice(4)); await wait(() => !document.getElementById('result').hidden, 'the result'); assert.equal(await text('.result-last'), null, 'who asks for each is not shown the last');
  // What was said the first time stays for nine seconds; only when it has gone can it be told from a second time.
  for (let i = 0; i < 100 && await text('#session-toast'); i++) await pause(120);
  await page.eval(() => { document.getElementById('mood-menu').open = true; document.querySelector('[data-mood="meaning"][data-value="after"]').click(); document.getElementById('again-article').click(); });
  await wait(() => document.querySelector('.tr.veiled'), 'once more'); await pause(200); assert.equal(await text('#session-toast') || '', '', 'it is not said twice');
  // The easiest texts show everything; so nothing changes for whoever begins.
  await page.eval(() => { const mood = JSON.parse(localStorage.getItem('lingtype-mood')); localStorage.setItem('lingtype-mood', JSON.stringify({ ...mood, meaning:'' })); localStorage.setItem('lingtype-last-practice', JSON.stringify({ id:'coffee', mode:'article', section:'all', passage:'full' })); });
  await open(); assert.equal((await state()).veiled, false); assert.match((await state()).now, /咖啡/);
  // A phone: the prompt is tapped, and nothing sticks out.
  await page.setViewport({ width:375, height:720, mobile:true }); await page.send('Emulation.setTouchEmulationEnabled', { enabled:true });
  await page.eval(() => localStorage.setItem('lingtype-last-practice', JSON.stringify({ id:'own', mode:'article', section:'0', passage:'full' })));
  await open(); await wait(() => document.querySelector('.tr.veiled'), 'hidden here too'); await shot('a6-phone');
  const [x, y] = await centre('.tr .peek'); await tap(x, y); await wait(() => !document.querySelector('.tr.veiled'), 'seen after a tap'); assert.equal(await focus(), 'typing'); await shot('a7-phone-peek');
  assert.ok(await page.eval(() => document.documentElement.scrollWidth <= 375)); assert.deepEqual(page.consoleErrors, []);
  console.log('meaning-browser: ok');
} finally { await browser.close(); }
