// One reader who goes from the page to a table and back, and who comes back the next day: what the parts of the site leave to each other.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { guest } from './helpers/table.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', browser = await Browser.launch(), others = await Browser.launch();
try {
  const tales = (await (await fetch(`${base}api/workbooks?q=First%20Tales`)).json()).books.find(book => book.title === 'First Tales').id, day = 86400000;
  const word = { word:'pine', translations:{ zh:'松樹' }, sentences:[{ text:'A little pine tree was in the woods.', source:'First Tales' }], added:Date.now() - 3 * day, practiced:0, missed:0, recognised:0, metAt:Date.now() - 2 * day, metIntervalDays:0, metDue:Date.now() - day };
  const ann = await guest(browser, 'Ann', { book:tales, read:{ taken:{ section:'0', at:0, read:{} } }, seat:null, store:{ 'lingtype-notebook':JSON.stringify([word]) } }), look = (check, ...more) => ann.page.eval(check, ...more), now = () => look(() => document.querySelector('.current-sentence')?.textContent.trim());
  const seat = async () => { await ann.wait(() => [...document.querySelectorAll('.thing.person')].some(node => node.querySelector('.tag-name')?.textContent.trim() === '我'), 'the reader on the seat'); if (!await look(() => document.querySelector('#world-ring [data-read]'))) await look(() => [...document.querySelectorAll('.thing.person')].find(node => node.querySelector('.tag-name')?.textContent.trim() === '我').click()); await ann.wait(() => document.querySelector('#world-ring [data-read]'), 'what to do there'); };
  // Words that are due are said at home, where one decides what to do.
  await ann.wait(() => /1 個字該複習了，點壁爐開始/.test(document.getElementById('home-message').textContent), 'what is due');
  await ann.sit();
  // Two sentences on the page, which is then left open.
  await ann.press('#world-ring [data-read]'); await ann.wait(() => document.querySelector('.current-sentence')?.getClientRects().length, 'the text');
  for (let i = 0; i < 2; i++) { const line = await now(); await look(() => document.getElementById('typing').focus()); await ann.type(`${line} `); await ann.wait(line => document.querySelector('.current-sentence')?.textContent.trim() !== line, 'the next sentence', line); }
  // What the page has to say while a text is prepared is plain, not one of the signs of the night market.
  assert.equal(await look(() => getComputedStyle(document.getElementById('translation-progress')).boxShadow), 'none');
  await ann.press('#nav-world'); await seat();
  // The first portion at a table. The space after a sentence is typed as on the page, and is no slip.
  await ann.group(); await ann.press('[data-round-open="desk"]'); await ann.phase('read', 1); const lines = await look(() => [...document.querySelectorAll('.round-s')].map(node => node.dataset.line));
  await ann.type(lines[0]); await ann.wait(line => document.querySelector('.round-s.now').dataset.line !== line, 'the second sentence', lines[0]); await ann.type(' '); await ann.pause(200); assert.equal(await look(() => document.querySelectorAll('.round-caret.slip').length), 0);
  for (const line of lines.slice(1)) { await ann.type(line); await ann.pause(150); }
  await ann.phase('pick'); const place = await look(() => JSON.parse(localStorage.getItem('lingtype-reading')).taken); assert.ok(place.at > 1, 'the portion is counted');
  // Those who sit there see the same page as the corner does.
  await ann.wait(n => document.querySelector('.tag-page')?.textContent.includes(`第 ${n}／`), 'the page over the head', place.at + 1);
  await ann.act('pick', 1); await ann.phase('mean'); await ann.act('quit'); await ann.wait(() => document.querySelector('#together [data-do="close"]'), 'what was read'); await ann.press('#together [data-do="close"]');
  // The book goes on after what was read there, not where the page had been left; also when the browser was closed in between.
  const text = await look(async id => (await (await fetch(`/api/workbooks/${id}`)).json()).lesson.sections[0].text, tales), next = text.split(/\n\s*\n/)[place.at].trim();
  const goOn = async () => { await ann.press('#world-ring [data-read]'); await ann.wait(() => document.querySelector('.current-sentence')?.getClientRects().length, 'the text again'); assert.ok(next.startsWith((await now()).slice(0, 20)), `${await now()} / ${next}`); };
  await seat(); await goOn(); await ann.page.goto(`${base}?later`, { settleMs:800 }); await ann.wait(() => document.documentElement.dataset.built, 'the world again'); await ann.sit(); await goOn();
  // What was hard is read again whenever there is time, not always tomorrow.
  await ann.press('#nav-notebook'); await ann.wait(() => document.querySelector('#margin-hard li'), 'the hard sentences'); assert.match(await look(() => document.getElementById('margin-hard').textContent), /讀過的難句 1花五分鐘，再讀一次。/);
  assert.deepEqual(ann.page.consoleErrors, []);
  // A story read to its end at a table is done: the next one is in hand, in the corner and at the seat.
  const ben = await guest(others, 'Ben'); await ben.group(); await ben.press('[data-round-open="desk"]'); await ben.phase('read', 1); await ben.act('way'); for (let i = 0; i < 3; i++) { await ben.act('line'); await ben.pause(150); }
  await ben.phase('pick'); assert.match(await ben.page.eval(() => document.getElementById('carried').innerText), /^A better meeting\s+第 1／2 段$/); await ben.act('quit'); await ben.press('#together [data-do="close"]');
  await ben.page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => node.querySelector('.tag-name')?.textContent.trim() === '我').click()); await ben.wait(() => /讀《A better meeting》/.test(document.querySelector('#world-ring [data-read]')?.textContent), 'the next story');
} finally { await browser.close(); await others.close(); }
