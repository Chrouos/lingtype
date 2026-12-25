// Two readers at the margin of one book, at different times: what one leaves the other finds only after reading that far.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8766/', shots = process.env.MARGIN_SHOTS, pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const TEXT = ['The old clock had not struck for years. Nobody in the house could say why.', 'One night it began to tick again. Ann sat up and listened. She was not afraid.'], S = ['The old clock had not struck for years.', 'Nobody in the house could say why.', 'One night it began to tick again.', 'Ann sat up and listened.', 'She was not afraid.'];
const book = await (await fetch(new URL('api/workbooks', base), { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ format:'lingtype-workbook', version:1, lesson:{ title:'The clock', text:TEXT.join('\n\n'), words:[], translations:{}, language:'en', license:'CC0' } }) })).json();
const browser = await Browser.launch();
// The two names of this machine have a storage each, so one browser holds two readers.
async function reader(name, host, language = 'zh') {
  const page = await browser.newPage(), home = base.replace('127.0.0.1', host); await page.setViewport({ width:1280, height:900 });
  // No translations are asked for from outside.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`{ const real = window.fetch; window.fetch = (url, options) => String(url).includes('/api/translate') ? Promise.resolve(new Response(JSON.stringify({ translations:JSON.parse(options.body).sentences.map(() => '譯文') }), { headers:{ 'Content-Type':'application/json' } })) : real(url, options); }` });
  const wait = async (check, what, ...more) => { for (let i = 0; i < 150; i++) { try { if (await page.eval(check, ...more)) return; } catch { /* on its way */ } await pause(100); } if (shots) await page.screenshot({ path:`${shots}/fail-${name}.png` }); assert.fail(`${name}: ${what}`); };
  await page.goto(`${home}about.html`); await page.eval((name, language) => { localStorage.setItem('lingtype-reader-name', name); localStorage.setItem('lingtype-language', language); }, name, language);
  const text = part => page.eval(part => { const node = document.querySelector(part); return node && node.offsetParent ? node.textContent.trim() : ''; }, part);
  return { page, wait, text, home,
    async open(id = book.id) { await page.goto(`${home}?${Math.random()}#book-${id}`, { settleMs:300 }); await wait(() => document.getElementById('add-public-book'), 'the book is shown'); await page.eval(() => document.getElementById('add-public-book').click()); await wait(() => !document.getElementById('lesson-chooser').hidden && document.getElementById('preview-start'), 'the book is on the shelf'); await this.begin(); },
    async begin() { await page.eval(() => document.getElementById('preview-start').click()); await wait(() => document.getElementById('typing')?.offsetParent, 'the text is open'); await page.eval(() => document.getElementById('typing').focus()); },
    type:async letters => { for (const word of letters.match(/\S+\s*|\s+/g)) await page.send('Input.insertText', { text:word }); },
    async key(key, code = key, more = {}) { const number = { ArrowLeft:37, ArrowRight:39, Escape:27, Enter:13, Tab:9 }[key]; for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode:number, ...(key === 'Enter' && type === 'keyDown' ? { text:'\r' } : {}), ...more }); },
    // After typing the page glides on to keep the line in the window; nobody presses a button that quickly, so it is pressed once it stands still.
    async click(part) { const spot = () => page.eval(part => { const node = document.querySelector(part); node.scrollIntoView({ block:'center' }); const box = node.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; }, part); let at = await spot(); for (let still = 0, i = 0; still < 3 && i < 60; i++) { await pause(50); const now = await spot(); still = now[0] === at[0] && now[1] === at[1] ? still + 1 : 0; at = now; } for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x:at[0], y:at[1], button:'left', clickCount:1 }); await pause(60); },
    typing:() => page.eval(() => document.activeElement?.id === 'typing' && document.getElementById('typing').value), kept:() => page.eval(() => JSON.parse(localStorage.getItem('lingtype-margin') || '{"marks":[],"outbox":[]}')),
    async here() { await page.send('Page.bringToFront'); await wait(() => !document.hidden, 'the page is seen'); }, fresh:() => page.eval(() => { const real = Date.now; Date.now = () => real() + 40000; document.dispatchEvent(new Event('visibilitychange')); Date.now = real; }),
    shot:file => shots ? page.screenshot({ path:`${shots}/${file}.png` }) : null };
}
const server = async (visitor = '') => (await (await fetch(new URL(`api/margins/${book.id}/all?visitor=${visitor}`, base))).json()).sentences;
const until = async (check, what) => { for (let i = 0; i < 80; i++) { if (await check()) return; await pause(100); } assert.fail(what); };
try {
  const ann = await reader('小安', '127.0.0.1'); await ann.open();
  assert.equal(await ann.text('.margin-bar'), '', 'before a sentence is finished there is nothing to mark');
  await ann.key('ArrowLeft'); assert.equal((await ann.kept()).marks.length, 0);
  // One key marks it, and the typing goes on as if nothing had been.
  await ann.type(S[0]); await ann.wait(text => document.querySelector('.margin-now')?.textContent.includes(text), 'the sentence just finished is named', S[0]); assert.equal(await ann.text('.margin-others'), '', 'with nobody there nothing is said');
  await ann.key('ArrowLeft'); assert.equal(await ann.typing(), S[0]); assert.equal(await ann.page.eval(() => document.querySelector('[data-mark="hard"]').getAttribute('aria-pressed')), 'true'); assert.match(await ann.text('[data-part="said"]'), /記下了/);
  await ann.type(` ${S[1]}`); await ann.click('[data-mark="like"]'); assert.equal(await ann.typing(), `${S[0]} ${S[1]}`, 'a click leaves the keyboard in the text');
  assert.ok(await ann.page.eval(() => document.querySelector('.done-sentence.margin-hard')), 'the hard one is underlined'); assert.equal(await ann.page.eval(() => document.querySelectorAll('#typing-stage .incorrect').length), 0);
  // The note takes the keyboard and gives it back.
  await ann.click('[data-write]'); assert.equal(await ann.page.eval(() => document.activeElement.id), 'margin-text'); await ann.page.send('Input.insertText', { text:'家裡沒有人說得出原因' }); await ann.shot('1-note'); await ann.key('Enter'); assert.equal(await ann.typing(), `${S[0]} ${S[1]}`);
  // Only the text asks for typing, and only while nothing else is typed.
  await ann.click('[data-write]'); assert.equal(await ann.page.eval(() => getComputedStyle(document.querySelector('.focus-veil')).display), 'none', 'a note is not told to start typing');
  // Words begun are not lost when the reader first types on, marks the next sentence or opens another.
  await ann.page.send('Input.insertText', { text:'，真怪' }); await ann.click('#typing-stage'); assert.equal(await ann.page.eval(() => document.activeElement.id), 'typing'); await ann.key('ArrowRight'); await ann.key('ArrowRight'); assert.equal(await ann.page.eval(() => document.getElementById('margin-panel').hidden || document.getElementById('margin-text').value), '家裡沒有人說得出原因，真怪'); await ann.click('[data-close]'); await ann.click('[data-write]'); assert.equal(await ann.page.eval(() => document.getElementById('margin-text').value), '家裡沒有人說得出原因，真怪'); await ann.key('Escape');
  await until(async () => (await server()).reduce((n, one) => n + one.hard + one.like + one.count, 0) === 3, 'all three have reached the server'); assert.ok(!JSON.stringify(await server()).includes(await ann.page.eval(() => localStorage.getItem('lingtype-visitor'))));
  await until(async () => !(await ann.kept()).outbox.length, 'nothing is left waiting');
  await ann.click('[data-write]'); await ann.page.send('Input.insertText', { text:'x' }); await ann.key('Escape'); assert.equal(await ann.typing(), `${S[0]} ${S[1]}`); assert.equal((await ann.kept()).marks.find(one => one.note).note, '家裡沒有人說得出原因', 'Escape changes nothing');

  // Later another reader comes to the same book.
  const ben = await reader('ベン', 'localhost', 'ja'); await ben.open(); await pause(600); const quiet = () => ben.page.eval(() => document.querySelectorAll('.margin-dot').length + document.querySelectorAll('.margin-others:not([hidden])').length * !document.querySelector('.margin-bar').hidden);
  assert.equal(await quiet(), 0); await ben.type(S[0].slice(0, -1)); assert.equal(await quiet(), 0, 'one letter before its end nothing is shown'); await ben.type('.'); await ben.wait(() => document.querySelectorAll('.margin-dot').length === 1, 'the dot appears'); assert.match(await ben.text('.margin-others'), /1 人が難しい/);
  await ben.type(` ${S[1]}`); await ben.wait(() => /1 人が好き · 理解 1 件/.test(document.querySelector('.margin-others').textContent), 'what is left at the second'); await ben.shot('2-found');
  await ben.click('[data-margin-at="1"]');
  assert.equal(await ben.text('.margin-words'), '家裡沒有人說得出原因'); assert.match(await ben.text('.margin-by'), /小安/); assert.equal(await ben.typing(), `${S[0]} ${S[1]}`);
  await ben.click('[data-thank]'); await ben.shot('3-open'); await until(async () => (await server()).some(one => one.notes[0]?.helpful === 1), 'helpful once'); assert.equal(await ben.page.eval(() => document.querySelector('[data-thank]').getAttribute('aria-pressed')), 'true');
  await ben.type(` ${S[2]}`); assert.equal(await ben.text('.margin-panel'), '', 'typing on puts it away');
  // It does not get through at the first try, and arrives all the same.
  await ben.page.eval(() => { const real = window.fetch; window.fetch = (url, options) => /\/note$/.test(url) && options?.method === 'POST' && !window.lost ? (window.lost = true, Promise.reject(new TypeError('lost'))) : real(url, options); });
  await ben.click('[data-write]'); await ben.page.send('Input.insertText', { text:'時計がまた動き出した' }); await ben.click('[data-part="save"]'); await until(async () => (await server()).some(one => one.notes.some(note => note.author === 'ベン')), 'the second note'); assert.ok(await ben.page.eval(() => window.lost), 'the first try was lost');

  // The first reader goes on, and finds it.
  await ann.here(); await ann.type(` ${S[2]}`); await ann.fresh(); await ann.wait(() => /1 個理解/.test(document.querySelector('.margin-others').textContent), 'what came later is found'); await ann.click('.margin-others'); assert.equal(await ann.text('.margin-words'), '時計がまた動き出した');
  // Reported, it is gone here at once and stays gone after a reload.
  await ann.click('[data-report]'); await ann.wait(() => /已送出檢舉/.test(document.querySelector('[data-part="said"]').textContent), 'the report is confirmed'); assert.equal(await ann.text('.margin-words'), ''); await ann.key('Escape');
  await ann.page.goto(`${ann.home}#practice`, { settleMs:700 }); if (!(await ann.page.eval(() => document.getElementById('typing')?.offsetParent != null))) await ann.begin(); await ann.page.eval(() => { const button = document.getElementById('pause'); if (/繼續/.test(button?.textContent)) button.click(); document.getElementById('typing').focus(); });
  await ann.wait(text => document.getElementById('typing').value.includes(text), 'the text is where it was', S[2]); await pause(700); assert.equal(await ann.text('.margin-others'), ''); assert.ok(await ann.page.eval(() => document.querySelector('.done-sentence.margin-hard')), 'the marks are still there');
  assert.equal(await ann.page.eval(() => document.querySelectorAll('.margin-dot').length), 0, 'a dot only for what others left: none for one\'s own');
  // One's own note is taken back.
  await ben.here(); await ben.click('[data-write]'); await ben.click('[data-erase]'); await until(async () => !(await server()).some(one => one.notes.some(note => note.author === 'ベン')), 'the note is gone');

  // Offline a mark is kept, and sent when the line is back, also after a reload.
  await ann.here(); await ann.page.send('Network.enable'); await ann.page.send('Network.emulateNetworkConditions', { offline:true, latency:0, downloadThroughput:-1, uploadThroughput:-1 }); await ann.type(` ${S[3]}`); await ann.key('ArrowRight'); await pause(300); assert.equal((await ann.kept()).outbox.length, 1);
  await ann.page.send('Network.emulateNetworkConditions', { offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1 }); await ann.page.eval(() => dispatchEvent(new Event('online'))); await until(async () => !(await ann.kept()).outbox.length, 'sent when the line is back');
  // Typed to its end, the last sentence can still be marked.
  await ann.type(` ${S[4]}`); await ann.wait(() => !document.getElementById('result').hidden, 'the end'); await ann.click('[data-mark="hard"]'); assert.equal((await ann.kept()).marks.filter(one => one.hard).length, 2); await ann.shot('4-result');
  // Tomorrow's five minutes: in the notebook, and back into the book.
  await ann.page.eval(() => document.getElementById('nav-notebook').click()); await ann.wait(() => document.querySelectorAll('#margin-hard li').length === 2, 'both hard sentences are listed'); await ann.shot('5-list');
  await ann.click('#margin-hard li:nth-child(2) [data-hard-open]'); await ann.wait(() => document.getElementById('typing')?.offsetParent, 'back in the book'); assert.equal(await ann.text('.margin-bar'), '', 'a sentence further on has not just been read'); await ann.page.eval(() => document.getElementById('nav-notebook').click()); await ann.click('[data-hard-learn]'); assert.equal(await ann.page.eval(() => document.querySelectorAll('#margin-hard li').length), 1);

  // On a phone everything is in reach and nothing runs over the edge.
  await ben.here(); await ben.page.setViewport({ width:375, height:740, mobile:true, dsf:2 }); await ben.page.send('Emulation.setTouchEmulationEnabled', { enabled:true }); await pause(300); await ben.click('.margin-dot'); await ben.shot('6-phone');
  const sizes = await ben.page.eval(() => ({ over:document.documentElement.scrollWidth - innerWidth, low:[...document.querySelectorAll('.margin button')].filter(one => one.offsetParent && one.offsetHeight < 36).map(one => one.textContent), out:[...document.querySelectorAll('.margin *')].filter(one => one.offsetParent && one.getBoundingClientRect().right > innerWidth + 1).length })); assert.deepEqual(sizes, { over:0, low:[], out:0 });
  assert.match(await ben.page.eval(() => getComputedStyle(document.querySelector('.workspace-head')).backgroundColor), /^rgb\(/, 'text that scrolls under the row on top is not mixed with it');

  // A text of the reader's own is marked as well, and nothing of it leaves the browser.
  await ben.page.setViewport({ width:1280, height:900 }); await ben.page.eval(() => { window.asked = []; const real = window.fetch; window.fetch = (url, options) => { window.asked.push(`${url} ${options?.body || ''}`); return real(url, options); }; document.getElementById('import-title').value = 'Mine'; document.getElementById('import-text').value = 'My secret garden is green. Nobody knows it.'; document.getElementById('import-form').requestSubmit(); });
  await ben.wait(() => !document.getElementById('lesson-chooser').hidden && /Mine/.test(document.getElementById('lesson-chooser').textContent), 'the own text is there'); await ben.begin(); await ben.type('My secret garden is green.'); await ben.key('ArrowLeft'); await ben.wait(() => document.querySelector('[data-mark="hard"]').getAttribute('aria-pressed') === 'true', 'marked');
  await ben.click('[data-write]'); assert.equal(await ben.text('#margin-help'), 'このブラウザーだけに残ります。'); await ben.page.send('Input.insertText', { text:'秘密' }); await ben.key('Enter'); await pause(500);
  assert.equal((await ben.kept()).outbox.length, 0); assert.ok((await ben.kept()).marks.some(one => one.title === 'Mine' && one.note === '秘密')); assert.deepEqual(await ben.page.eval(() => window.asked.filter(one => /secret|秘密/.test(one) && !one.startsWith('/api/translate') || one.includes('/api/margins'))), []);

  // The week: one line in the library and on the board, and its part opens where it begins.
  const week = await (await fetch(new URL('api/week', base))).json(); assert.equal(week.parts.length, 5); assert.deepEqual(week.readers, [0, 0, 0, 0, 0]);
  await ann.here(); await ann.page.goto(`${ann.home}?${Math.random()}#public`, { settleMs:500 }); await ann.wait(title => document.getElementById('week-line').textContent.includes(title), 'the line in the library', week.title); assert.doesNotMatch(await ann.text('#week-line'), /人讀到/); await ann.shot('7-week');
  await ann.click('[data-week]'); await ann.wait(() => document.getElementById('typing')?.offsetParent, 'the part is open'); await ann.wait(() => /第 1／5 份/.test(document.querySelector('[data-part="week"]').textContent), 'which part it is'); await ann.shot('8-part');
  const part = week.parts[0], lesson = (await (await fetch(new URL(`api/workbooks/${week.bookId}`, base))).json()).lesson, whole = lesson.sections[Number(part.section)].text; assert.equal(await ann.page.eval(() => document.getElementById('typing').value), '');
  await fetch(new URL('api/week', base), { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:'e'.repeat(32), week:week.week, part:0 }) });
  // The page holds what is to be typed; it is given as fast as the page takes it.
  const paragraphs = whole.split(/\n+/).map(one => one.trim()).filter(Boolean); if (part.until.index !== null) for (const one of paragraphs.slice(0, part.until.index + 1)) await ann.page.send('Input.insertText', { text:`${one.replace(/[ \t]+/g, ' ')}\n` });
  if (part.until.index !== null) { await ann.wait(() => JSON.parse(localStorage.getItem('lingtype-margin')).week.done.includes(0), 'the first part is read'); await until(async () => (await (await fetch(new URL('api/week', base))).json()).readers[0] === 2, 'and counted'); await ann.page.eval(() => document.getElementById('nav-public')?.click()); await ann.wait(() => /本週 1 人讀到這裡/.test(document.getElementById('week-line').textContent), 'the one other reader is told of'); await pause(2500); await ann.shot('9-read'); }
  assert.deepEqual([...ann.page.consoleErrors, ...ben.page.consoleErrors].filter(one => !/Failed to fetch|ERR_INTERNET/.test(one)), []);
  console.log('Two readers met at the margin.');
} finally { await browser.close(); }
