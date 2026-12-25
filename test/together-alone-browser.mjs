// A reader alone at a table: a paragraph of the book in hand with all its steps, then the games made from what was read.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { guest } from './helpers/table.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/'; let browser = await Browser.launch();
try {
  const oz = (await (await fetch(`${base}api/workbooks?q=Wizard`)).json()).books.find(book => /Oz/.test(book.title)).id;
  let ann = await guest(browser, 'Ann', { book:oz, read:{ taken:{ section:'1', at:2, read:{ 1:[0, 1] } } } }); const look = check => ann.page.eval(check);
  // One way in, which says what each thing is.
  assert.equal(await look(() => document.querySelectorAll('#world-ring [data-relay]').length), 0); await ann.shot('a0-seat'); await ann.group(); await ann.shot('a1-group');
  assert.deepEqual(await look(() => [...document.querySelectorAll('#world-ring .round-menu b')].map(node => node.textContent)), ['同桌', '打字接力', '找出這一句', '聽了再補', '故事排隊']);
  await ann.press('[data-round-open="desk"]'); await ann.phase('read', 1); assert.equal(await look(() => document.activeElement.id), 'together-text'); await ann.shot('a2-read');
  // Typed like everywhere: only the right letter goes on.
  const first = await look(() => document.querySelector('.round-s.now').dataset.line); await ann.type(first.slice(0, 5)); await ann.type('#'); assert.equal(await look(() => document.querySelector('.round-typed').textContent), first.slice(0, 5)); assert.ok(await look(() => document.querySelector('.round-caret.slip')));
  await ann.type(first.slice(5)); await ann.wait(text => document.querySelector('.round-s.now').dataset.line !== text, 'the next sentence', first);
  // A word is asked about where it stands, and kept.
  await look(() => [...document.querySelectorAll('#together [data-word]')].find(node => node.textContent.length > 6).click()); await ann.wait(() => /意思\d/.test(document.querySelector('.round-word')?.textContent), 'its meaning'); await ann.shot('a3-word'); await ann.act('keep'); await ann.wait(() => JSON.parse(localStorage.getItem('lingtype-notebook') || '[]').length === 1, 'kept');
  // From here on it is only read.
  await ann.act('way'); await ann.shot('a4-only-read'); for (const _ of [2, 3, 4]) { await ann.act('line'); await ann.pause(150); }
  await ann.phase('pick'); await ann.shot('a5-pick'); await ann.act('pick', 1); await ann.phase('mean'); assert.equal((await ann.marks()).filter(mark => mark.hard).length, 1); await ann.shot('a6-mean');
  await ann.write('她 看 不到 樹'); await ann.phase('shown'); await ann.wait(() => /這一句的意思/.test(document.getElementById('together').innerText), 'the translation'); assert.match(await ann.body(), /她 看 不到 樹[\s\S]*機器翻譯，可能有錯/); await ann.shot('a7-shown');
  await ann.act('next'); await ann.phase('ask'); await ann.shot('a8-word'); await look(() => [...document.querySelectorAll('#together [data-do="word"]')].at(-1).click()); await ann.phase('told'); await ann.shot('a9-told'); assert.equal((await ann.notes()).length, 2);
  // The next part, and Back lets it wait.
  await ann.act('next'); await ann.phase('read', 2); await ann.press('#nav-world'); await ann.wait(() => document.getElementById('together').hidden, 'put away'); assert.equal(await look(() => JSON.parse(localStorage.getItem('lingtype-reading')).taken.read[1].length) > 2, true, 'what was read counts');
  await ann.shot('b0-away');
  // A book nobody else can open is read on this page alone: the server hears nothing of it, and what was put away waits.
  await browser.close(); browser = await Browser.launch(); ann = await guest(browser, 'Ann', { book:oz, shared:false, read:{ taken:{ section:'1', at:2, read:{ 1:[0, 1] } } } });
  await look(() => { const real = window.fetch; window.told = []; window.fetch = (url, options) => { if (/\/(round|gather)$/.test(url)) window.told.push(url); return real(url, options); }; }); await ann.group(); await ann.press('[data-round-open="desk"]'); await ann.phase('read', 1); const reading = () => look(() => document.querySelector('.round-s.now').dataset.line);
  await ann.act('way'); await ann.act('line'); await ann.wait(() => document.querySelectorAll('.round-s.past').length === 1, 'one sentence on'); const here = await reading(); await ann.press('#nav-world'); await ann.wait(() => document.getElementById('together').hidden, 'put away');
  await look(() => [...document.querySelectorAll('.thing.person')].find(node => node.querySelector('.tag-name')?.textContent.trim().replace(/Lv \d+$/, '') === '我').click()); await ann.group(); await ann.press('[data-round-resume]'); await ann.phase('read', 1); assert.equal(await reading(), here); assert.deepEqual(await look(() => window.told), []); await ann.shot('b1-resumed');
  // A story taken along to be read again is the one on the table too.
  await browser.close(); browser = await Browser.launch(); ann = await guest(browser, 'Ann', { read:{ coffee:{ section:'all', at:0, read:{ all:Array.from({ length:40 }, (_, i) => i) } } } }); await ann.press('#nav-shelf'); await ann.pause(300);
  const taken = await look(async () => { const { lessons } = await import('/data.mjs'), select = document.getElementById('preview-lesson'), index = lessons.findIndex(one => one.id === 'coffee'); select.value = String(index); select.dispatchEvent(new Event('change', { bubbles:true })); document.getElementById('preview-out').click(); return lessons[index].title; });
  await ann.wait(title => document.getElementById('carried').title === title, 'in hand', taken); await look(() => { if (!document.querySelector('#world-ring [data-rounds]')?.checkVisibility()) [...document.querySelectorAll('.thing.person')].find(node => node.querySelector('.tag-name')?.textContent.trim().replace(/Lv \d+$/, '') === '我').click(); });
  await ann.group(); await ann.press('[data-round-open="desk"]'); await ann.phase('read', 1); assert.ok((await ann.body()).includes(taken), 'the same one is read there');
} finally { await browser.close(); }
