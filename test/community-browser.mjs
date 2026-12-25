// Shares two short books, each already finished once, then reads the shelf as a visitor and types the shortest book.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { Browser } from './helpers/browser.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8766/';
await mkdir('.taste-skill', { recursive:true });
async function post(path, body) {
  const response = await fetch(new URL(path, base), { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) });
  assert.equal(response.status, 201, `${path}: ${await response.clone().text()}`);
  return response.json();
}
for (const [title, text] of [['A quiet morning', 'The cat sat by the window and watched the rain.'], ['A long walk', 'We walked along the river until the sun went down.']]) {
  const { id } = await post('api/workbooks', { format:'lingtype-workbook', version:1, lesson:{ title, text, words:[], translations:{}, language:'en', license:'CC0' } });
  await post(`api/workbooks/${id}/community/attempts`, { author:'Reader', wpm:42.5, accuracy:95 });
}
const browser = await Browser.launch();
try {
  const page = await browser.newPage();
  await page.goto(base, { settleMs:300 });
  await page.eval('localStorage.clear()');
  await page.goto(`${base}?shelf=${Date.now()}#public`, { settleMs:800 });
  for (let i = 0; i < 80 && await page.eval(() => document.querySelectorAll('#public-books .shelf-book h3').length < 2 || !/WPM/.test(document.getElementById('public-ranking').textContent)); i++) await new Promise(resolve => setTimeout(resolve, 100));
  const shelf = await page.eval(() => ({ books:[...document.querySelectorAll('#public-books .shelf-book h3')].map(node => node.textContent), ranking:document.getElementById('public-ranking').textContent, filters:document.getElementById('public-filters').textContent }));
  assert.ok(shelf.books.length >= 2, 'the shelf lists shared books');
  assert.match(shelf.ranking, /WPM/);
  await page.screenshot({ path:'.taste-skill/community-shelf.jpg', fullPage:true });

  // Open the shortest book, like it, comment, then type it to the end.
  const before = await page.eval(async () => (await (await fetch('/api/workbooks')).json()).books);
  const target = before.reduce((a, b) => a.words <= b.words ? a : b);
  await page.eval(id => document.querySelector(`#public-books [data-book-id="${id}"].book`).click(), target.id);
  await new Promise(resolve => setTimeout(resolve, 600));
  assert.equal(await page.eval(() => document.getElementById('public-detail').hidden), false);
  await page.eval(() => document.getElementById('public-like').click());
  await new Promise(resolve => setTimeout(resolve, 400));
  assert.match(await page.eval(() => document.getElementById('public-like').textContent), /♥/);
  await page.eval(() => { document.getElementById('public-name').value = 'Browser test'; document.getElementById('public-comment').value = 'Typed it all.'; document.getElementById('public-comment-form').requestSubmit(); });
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.match(await page.eval(() => document.getElementById('public-comment-list').textContent), /Typed it all/);
  await page.screenshot({ path:'.taste-skill/community-detail.jpg', fullPage:true });

  await page.eval(() => document.getElementById('add-public-book').click());
  await new Promise(resolve => setTimeout(resolve, 400));
  await page.eval(() => document.getElementById('preview-start')?.click());
  await new Promise(resolve => setTimeout(resolve, 400));
  const text = await page.eval(async id => (await (await fetch(`/api/workbooks/${id}`)).json()).lesson.text.trim(), target.id);
  // The page's clock is moved on 4 seconds per 40 characters, about 120 WPM, so the run looks typed rather than pasted.
  await page.eval(() => { let offset = 0; const real = performance.now.bind(performance); performance.now = () => real() + offset; window.advanceClock = ms => { offset += ms; }; document.getElementById('typing').focus(); });
  // Start the clock with a first character even for a book shorter than 40 characters.
  await page.send('Input.insertText', { text:text.slice(0, 1) });
  for (let i = 1; i < text.length; i += 40) { await page.eval(() => window.advanceClock(4000)); await page.send('Input.insertText', { text:text.slice(i, i + 40) }); }
  await new Promise(resolve => setTimeout(resolve, 800));
  assert.equal(await page.eval(() => document.getElementById('result').hidden), false, 'the article was typed to its end');
  const after = await page.eval(async id => (await (await fetch(`/api/workbooks/${id}/community`)).json()), target.id);
  assert.equal(after.practiceCount, target.practiceCount + 1, 'the finished run is recorded');
  assert.ok(after.ranking.some(row => row.author === 'Browser test'), 'the run appears in the ranking under the chosen name');
  assert.ok(after.reads > target.reads || target.reads > 0);

  // A link to a book that is gone says so, over the books there are; the next search is about something else.
  await page.goto(`${base}?gone=${Date.now()}#book-${'e'.repeat(32)}`, { settleMs:300 });
  const gone = () => page.eval(() => ({ books:document.querySelectorAll('#public-books .shelf-book').length, note:document.getElementById('public-message').textContent, seen:document.getElementById('public-message').getBoundingClientRect().height > 0 }));
  for (let i = 0; i < 80 && !(await gone()).books; i++) await new Promise(resolve => setTimeout(resolve, 100));
  const under = await gone(); assert.ok(under.books >= 2 && under.seen); assert.match(under.note, /找不到/);
  await page.screenshot({ path:'.taste-skill/community-gone.jpg' });
  await page.eval(() => { document.getElementById('public-search').value = 'river'; document.getElementById('public-search').dispatchEvent(new Event('input', { bubbles:true })); });
  for (let i = 0; i < 80 && (await gone()).note; i++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal((await gone()).note, '');

  await page.setViewport({ width:390, height:844, mobile:true });
  await page.goto(`${base}?shelf=${Date.now()}#public`, { settleMs:800 });
  await page.screenshot({ path:'.taste-skill/community-mobile.jpg', fullPage:true });
  assert.ok(await page.eval('document.documentElement.scrollWidth <= 390'), 'no sideways scrolling on a phone');
  await page.eval(id => document.querySelector(`#public-books [data-book-id="${id}"].book`).click(), target.id);
  await new Promise(resolve => setTimeout(resolve, 600));
  await page.screenshot({ path:'.taste-skill/community-mobile-detail.jpg', fullPage:true });
  assert.ok(await page.eval('document.documentElement.scrollWidth <= 390'));
  // A comment reported is put away by itself, and stays away; the others by the same reader stay.
  const say = text => page.eval(async (id, text) => { const commentId = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join(''); return (await fetch(`/api/workbooks/${id}/community/comments`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ author:'Bob', text, commentId }) })).ok; }, target.id, text);
  assert.ok(await say('First words of Bob')); assert.ok(await say('More words of Bob'));
  const list = () => page.eval(() => document.getElementById('public-comment-list')?.textContent || ''), shown = async () => { for (let i = 0; i < 60 && !/More words of Bob/.test(await list()); i++) await new Promise(resolve => setTimeout(resolve, 100)); return list(); };
  await page.goto(`${base}?said=1#book-${target.id}`, { settleMs:600 }); assert.match(await shown(), /First words of Bob/);
  await page.eval(() => { [...document.querySelectorAll('#public-comment-list li')].find(node => /First words/.test(node.textContent)).querySelector('[data-report-comment]').click(); });
  for (let i = 0; i < 60 && !await page.eval(() => document.getElementById('public-detail-message').textContent); i++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(await page.eval(() => document.getElementById('public-detail-message').textContent), '已送出檢舉，這則留言不再顯示。'); assert.doesNotMatch(await list(), /First words/); assert.match(await list(), /More words/);
  await page.goto(`${base}?said=2#book-${target.id}`, { settleMs:600 }); assert.match(await shown(), /More words/); assert.doesNotMatch(await list(), /First words/, 'after a reload too');
  console.log('community browser checks passed');
  await page.close();
} finally { await browser.close(); }
