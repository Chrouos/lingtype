// Two readers at one table: the same paragraph at their own pace, the hardest sentence, what each took it to mean, and on.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { guest } from './helpers/table.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', browsers = await Promise.all([Browser.launch(), Browser.launch()]);
try {
  const oz = (await (await fetch(`${base}api/workbooks?q=Wizard`)).json()).books.find(book => /Oz/.test(book.title)).id;
  const [ann, ben] = await Promise.all([guest(browsers[0], 'Ann', { book:oz, read:{ taken:{ section:'1', at:2, read:{ 1:[0, 1] } } } }), guest(browsers[1], 'Ben')]);
  const dataset = who => who.page.eval(() => document.getElementById('together').dataset.phase), html = who => who.page.eval(() => document.getElementById('together').innerHTML);
  await ann.group(); await ann.press('[data-round-open="desk"]'); await ann.phase('read', 1);
  // The other one hears of it once, and one press puts him at the table.
  await ben.wait(() => /Ann.*同桌/.test(document.getElementById('lead').textContent) && !document.getElementById('lead').hidden, 'told of the table'); assert.equal(await ben.page.eval(() => [...document.querySelectorAll('#talk-log li')].filter(node => /同桌/.test(node.textContent)).length), 1); await ben.shot('t0-told');
  await ben.page.eval(() => document.querySelector('.thing.person')?.blur()); await ben.press('#lead'); await ben.phase('read', 1); await ann.wait(() => document.querySelectorAll('#together [data-is=players] li').length === 2, 'both are there');
  // Each at their own pace, one typing and one only reading; a small face shows where the other one is.
  const line = await ann.page.eval(() => document.querySelector('.round-s.now').dataset.line); await ann.type(line); await ben.act('way'); await ben.act('line'); await ben.pause(300); await ben.act('line');
  await ann.wait(() => document.querySelectorAll('.round-at').length === 1, 'his face'); await ann.wait(() => /Ben 讀到這裡/.test(document.querySelector('.round-at').title), 'at his sentence'); await ann.shot('t1-faces');
  // Ben is through first. He waits, and nobody is hurried on.
  await ben.act('line'); await ben.pause(300); await ben.act('line'); await ben.wait(() => /等 Ann/.test(document.querySelector('#together [data-is=state]').textContent), 'waits for her'); await ben.shot('t2-waits'); assert.equal(await dataset(ann), 'read');
  await ann.act('way'); for (let i = 0; i < 3; i++) { await ann.act('line'); await ann.pause(300); }
  await Promise.all([ann.phase('pick'), ben.phase('pick')]);
  // Which sentence somebody picked is not told, and neither is what they wrote until all have written.
  await ann.act('pick', 1); await ben.pause(1800); assert.equal(await ben.page.eval(() => document.querySelectorAll('#together [aria-pressed="true"]').length), 0); await ben.act('pick', 1); await Promise.all([ann.phase('mean'), ben.phase('mean')]); assert.match(await ann.body(), /2 人選了這句/);
  await ben.page.setViewport({ width:375, height:667, mobile:true }); await ben.pause(400); await ben.page.eval(() => document.getElementById('round-write').focus()); await ben.page.eval(() => { Object.defineProperty(visualViewport, 'height', { configurable:true, get:() => 400 }); visualViewport.dispatchEvent(new Event('resize')); }); await ben.pause(300); await ben.shot('t3-phone-writing');
  const over = await ben.page.eval(() => { const box = document.getElementById('together').getBoundingClientRect(), input = document.getElementById('round-write').getBoundingClientRect(); return [box.top >= 0, box.bottom <= 400, input.top >= box.top && input.bottom <= box.bottom, box.left >= 0 && box.right <= innerWidth]; }); assert.deepEqual(over, [true, true, true, true], 'above the keyboard');
  await ann.write('到處都是漂亮的草地'); await ann.wait(() => /寫好了/.test(document.querySelector('#together [data-is=state]').textContent), 'written'); await ben.pause(1800); assert.doesNotMatch(await html(ben), /漂亮的草地/, 'not before all have written');
  await ben.write('草原很美，樹上有果子'); await Promise.all([ann.phase('shown'), ben.phase('shown')]); await ben.page.eval(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); document.activeElement.blur(); }); await ben.wait(() => /漂亮的草地[\s\S]*機器翻譯，可能有錯[\s\S]*這一句的意思/.test(document.getElementById('together').innerText), 'all of it at once'); await ben.shot('t4-phone-shown');
  await ben.act('thank'); await ann.wait(() => /有幫助 1/.test(document.getElementById('together').innerText), 'thanked'); await ann.shot('t5-shown');
  // A word to each other is seen at the table on a narrow window too.
  await ann.page.eval(() => { const field = document.getElementById('talk-text'); field.focus(); field.value = 'greensward 是草地嗎'; document.getElementById('talk').requestSubmit(); }); await ben.wait(() => /greensward 是草地嗎/.test([...document.querySelectorAll('.round-talk')].filter(node => node.checkVisibility()).map(node => node.textContent).join()), 'the question beside the sentence');
  // Left for later readers only because she asks for it.
  assert.equal((await (await fetch(`${base}api/margins/${oz}/1?visitor=${'f'.repeat(32)}&language=zh`)).json()).sentences.flatMap(one => one.notes).length, 0); await ann.act('leave-note'); await ann.wait(() => /留在這一句旁邊了/.test(document.getElementById('together').innerText), 'left there'); await ann.pause(600);
  assert.deepEqual((await (await fetch(`${base}api/margins/${oz}/1?visitor=${'f'.repeat(32)}&language=zh`)).json()).sentences.flatMap(one => one.notes.map(note => note.text)), ['到處都是漂亮的草地']);
  await ann.act('next'); await ben.act('next'); await Promise.all([ann.phase('ask'), ben.phase('ask')]); await ann.page.eval(() => document.querySelector('#together [data-do="word"]').click()); await ben.act('next'); await Promise.all([ann.phase('told'), ben.phase('told')]);
  // Ben stops here and sees what he keeps; Ann goes on. When the server forgets the table, she reads the paragraph to its end alone.
  await ben.act('quit'); await ben.phase('over'); assert.match(await ben.body(), /今天一起讀了 1 段[\s\S]*讀過的難句/); await ben.shot('t6-phone-over'); assert.equal((await ben.marks())[0].hard, true); await ann.act('next'); await ann.phase('read', 2); await ann.act('line');
  await ann.page.eval(() => { window.forgot = true; }); await ann.wait(() => /中斷了/.test(document.querySelector('#together [data-is=state]').textContent), 'it is said'); assert.equal(await dataset(ann), 'read'); assert.equal(await ann.page.eval(() => document.querySelectorAll('.round-s.past').length), 1, 'from the sentence she was at'); await ann.shot('t7-broken');
  await ann.act('line'); await ann.wait(() => document.querySelectorAll('.round-s.past').length === 2 || document.getElementById('together').dataset.phase === 'pick', 'goes on');
} finally { await Promise.all(browsers.map(browser => browser.close())); }
