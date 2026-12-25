// Doing one's own things in the classroom: a task and a mood to show, one clock for all, and words that wait for the break.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', shots = process.env.STUDY_SHOTS, pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// The page's clock is set so that its round is where the check needs it.
const clock = { source:`{ const real = Date.now.bind(Date), round = 30 * 60000; let ahead = 0; window.roundTo = minutes => { ahead += (minutes * 60000 - (real() + ahead) % round + round) % round; }; Date.now = () => real() + ahead; roundTo(2); }
// A few coins from before: one more round is enough for the second level.
try { if (!localStorage.getItem('lingtype-purse')) localStorage.setItem('lingtype-purse', JSON.stringify({ coins:5, rest:0, owned:[], paid:[], pet:'cat', room:{ chairs:'chairs', rug:'rug', wall:'wall' } })); } catch { /* not a page yet */ }` };
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.send('Page.addScriptToEvaluateOnNewDocument', clock); await page.setViewport({ width:1280, height:800 });
  const wait = async (check, what, ...more) => { for (let i = 0; i < 100; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(what); };
  const shot = name => shots ? page.screenshot({ path:`${shots}/${name}.png` }) : null, click = selector => page.eval(selector => document.querySelector(selector).click(), selector), text = selector => page.eval(selector => document.querySelector(selector)?.textContent ?? '', selector);
  const friend = { level:7, visitor:'d'.repeat(32), room:'', seat:1, name:'Bea', look:'124103', task:'draw', mood:'happy', note:'a cat', x:308, z:-117, after:0 };
  const place = (action, body) => fetch(`${base}api/places/classroom/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }).then(response => response.json());
  const mine = state => state.people.find(person => person.id !== state.you);
  await place('sync', friend);
  await page.goto(base, { settleMs:1200 }); await wait(() => document.documentElement.dataset.built || document.documentElement.hasAttribute('data-plain'), 'the world is there'); await pause(1500);
  await click('[data-thing="balloon"]'); await wait(() => document.querySelector('[data-thing="ground:classroom"]'), 'the map'); await pause(1200); await click('[data-thing="ground:classroom"]');
  await wait(() => /Bea/.test(document.querySelector('[data-thing="seat:classroom:1"]')?.textContent), 'a friend at work');
  assert.equal(await text('[data-thing="seat:classroom:1"] .tag-level'), 'Lv 7'); assert.equal(await text('#plate small'), 'Lv 1');
  assert.match(await text('[data-thing="seat:classroom:1"] .tag-task'), /畫畫 · 0 分鐘/); assert.ok(await page.eval(() => document.querySelector('[data-thing="seat:classroom:1"] .tag-note svg')), 'with a mood');
  assert.equal(await page.eval(() => document.getElementById('focus-clock').hidden), true, 'no clock before one sits');
  await click('.thing.seat'); await wait(() => document.querySelector('[data-task]'), 'what to do today'); await wait(() => !document.getElementById('focus-clock').hidden, 'the clock');
  assert.match(await text('#focus-clock'), /專注中\d\d:\d\d 後休息/); assert.match(await text('#focus-clock'), /1 人一起/);

  await click('#focus-clock');
  { const [ring, talk, clock, wide] = await page.eval(() => [...['world-ring', 'talk', 'focus-clock'].map(id => { const { left, right, top, bottom } = document.getElementById(id).getBoundingClientRect(); return { left, right, top, bottom }; }), innerWidth]);
    if (wide > 900) { assert.ok(ring.left > wide / 2 && ring.right <= wide, 'at the side, not over the people'); assert.ok(ring.bottom <= talk.top && ring.top >= clock.bottom, 'clear of the talk and the clock'); }
    await click('[data-away]'); assert.ok(await page.eval(() => document.getElementById('world-ring').hidden && document.activeElement.id === 'focus-clock'), 'closed, back at the clock'); await click('#focus-clock'); }
  assert.match(await text('#world-ring'), /每個整點和半點/, 'the clock explains itself'); assert.match(await text('.ring-people'), /Bea/); await click('[data-give="cheer"]'); await wait(() => /送出了/.test(document.querySelector('.ring-people').textContent), 'given from the list'); await pause(300);
  assert.equal((await place('sync', { ...friend })).gifts[0].kind, 'cheer'); await place('sync', { ...friend, got:Date.now() + 1000 }); await shot('clock'); await click('#focus-clock'); assert.equal(await page.eval(() => document.getElementById('world-ring').hidden), true);
  await page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => /我/.test(node.textContent)).click());

  // A task and a mood are pressed, a line is written, and everybody sees all three.
  await page.eval(() => { document.querySelector('[data-note] input').value = 'the report'; }); await click('[data-task="work"]');
  assert.equal(await page.eval(() => document.querySelector('[data-note] input').value), 'the report', 'what was being written stays');
  await click('[data-mood="tired"]'); await pause(900); await shot('panel');
  let seen = mine(await place('sync', friend)); assert.deepEqual([seen.task, seen.mood, seen.note, seen.status], ['work', 'tired', 'the report', 'write']);
  await page.eval(() => document.querySelector('[data-note]').requestSubmit()); await wait(() => /2 人一起/.test(document.getElementById('focus-clock').textContent), 'two of them'); await pause(900); await shot('focus');

  // One press cheers a friend on; theirs is told here without a bubble.
  await click('[data-thing="seat:classroom:1"]'); await pause(500); await shot('friend'); await click('.world-ring .ring-row [data-status="tea"]'); await pause(700);
  const met = await place('sync', friend); seen = mine(met); assert.deepEqual([seen.status, seen.to], ['tea', met.you]);
  await place('sync', { ...friend, status:'cheer', to:seen.id }); await wait(() => /Bea 為你加油/.test(document.getElementById('home-message').textContent), 'cheered on');
  assert.deepEqual((await place('sync', friend)).gifts.map(gift => gift.kind), ['tea'], 'kept for whoever is not looking');

  // What is said in the meantime waits for the break, which everyone begins together.
  await place('say', { visitor:friend.visitor, room:'', kind:'say', text:'Done soon!', after:0 }); await pause(5500);
  assert.doesNotMatch(await text('#world-things'), /Done soon/); assert.doesNotMatch(await text('#talk-log'), /Done soon/);
  assert.match(await page.eval(() => document.getElementById('talk-text').placeholder), /專注中/);
  // An invitation is for the reader alone and would be over by the break, so it is told at once, in every tab, and nobody else's words with it.
  await place('sync', { ...friend, status:'invite', to:seen.id, invite:'home:abcd2345' }); await wait(() => /Bea/.test(document.querySelector('#talk-log .asks')?.textContent) && document.querySelector('#talk-log [data-join]')?.checkVisibility(), 'the invitation in the round'); assert.doesNotMatch(await text('#talk-log'), /Done soon/);
  if (await page.eval(() => document.querySelector('[data-tab="world"]')?.checkVisibility())) { await click('[data-tab="world"]'); assert.ok(await page.eval(() => document.querySelector('#talk-log [data-join]')?.checkVisibility()), 'in the tab of the world as well'); await click('[data-tab="all"]'); }
  await place('sync', friend); await page.eval(() => roundTo(24.96)); await wait(() => /休息/.test(document.getElementById('focus-clock').textContent), 'the break');
  await wait(() => /收到 1 個鼓勵.*休息 5 分鐘/.test(document.getElementById('home-message').textContent), 'said once, with what was given'); assert.match(await text('#talk-log'), /Done soon/, 'now it is heard'); await pause(900); await shot('rest');
  assert.equal(await text('#purse b'), '10', 'the round is paid for');
  await wait(() => document.querySelector('#plate small').textContent === 'Lv 2', 'and brings the next level'); await click('#plate'); assert.match(await text('#world-ring'), /等級 2 · 見習讀者.*經驗 50 \//); await click('[data-away]');
  assert.equal(await page.eval(() => document.activeElement.id), 'plate');
  assert.equal(mine(await place('sync', friend)).status, 'stretch');

  // Who sits down in the break is told when it goes on, and nobody is together with themselves alone.
  await click('[data-thing^="seat:"].self, .thing.person:has(.tag-task):not([data-thing="seat:classroom:1"])'); await wait(() => /休息時間，\d\d:[03]0 開始專注。/.test(document.getElementById('world-ring').textContent), 'when it begins'); await shot('rest-panel'); await page.eval(() => document.getElementById('focus-clock').click()); await page.eval(() => document.getElementById('focus-clock').click());
  await place('leave', { visitor:friend.visitor, room:'' }); await wait(() => !/人一起/.test(document.getElementById('focus-clock').textContent), 'alone'); await place('sync', friend); await wait(() => /2 人一起/.test(document.getElementById('focus-clock').textContent), 'together again');

  // On a phone everything has room, and getting up puts the task down.
  await page.setViewport({ width:390, height:844 }); await pause(900); await shot('phone');
  assert.equal(await page.eval(() => { const a = document.getElementById('focus-clock').getBoundingClientRect(), b = document.getElementById('carried').getBoundingClientRect(); return a.width > 0 && b.right <= a.left && a.right <= innerWidth; }), true, 'the clock stands beside the book in hand');
  // What the break brings is said clear of the last words, and of the button to answer them.
  await page.setViewport({ width:375, height:667 }); await page.eval(() => roundTo(24.9)); const host = mine(await place('sync', { ...friend, status:'heart', to:mine(await place('sync', friend)).id })); await place('sync', { ...friend, status:'invite', to:host.id, invite:'home:abcd2345' });
  await wait(() => document.querySelector('#talk-log .asks [data-join]') && /收到 1 個鼓勵.*休息 5 分鐘/.test(document.getElementById('home-message').textContent), 'the break, and an invitation'); await shot('phone-rest');
  { const [message, rows] = await page.eval(() => [document.getElementById('home-message'), document.querySelectorAll('#talk-log li')].map((one, i) => i ? [...one].filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect().bottom) : one.getBoundingClientRect().top)); assert.ok(Math.max(...rows) <= message, `${rows} above ${message}`); }
  await place('sync', friend); await page.setViewport({ width:390, height:844 });
  await page.eval(() => document.querySelector('.thing.person:not(.resident) .tag-task') && [...document.querySelectorAll('.thing.person')].find(node => /工作/.test(node.textContent)).click()); await pause(700); await shot('phone-panel');
  const box = await page.eval(() => { const { top, bottom, left, right } = document.getElementById('world-ring').getBoundingClientRect(); return { top, bottom, left, right, wide:document.getElementById('world-ring').scrollWidth - document.getElementById('world-ring').clientWidth }; });
  assert.ok(box.top > 0 && box.bottom <= 844 && box.left >= 0 && box.right <= 390 && box.wide <= 0, JSON.stringify(box));
  await click('[data-task="work"]'); await pause(700); assert.equal(mine(await place('sync', friend)).task, '', 'a second press takes it back');
  // On its side the phone has no height for all of the panel: it scrolls under the head of the page, and closes.
  await page.setViewport({ width:667, height:375, mobile:true }); await pause(500); await shot('phone-side');
  assert.deepEqual(await page.eval(() => ['[data-task="work"]', '[data-status]', '[data-away]'].map(selector => { const node = [...document.querySelectorAll(`#world-ring :is(${selector})`)].at(-1), fold = node.closest('details'); if (fold) fold.open = true; if (selector !== '[data-away]') node.scrollIntoView({ block:'nearest' }); const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)); })), [true, true, true], 'the first, the last and the way out can be pressed');
  // The open log keeps under the head of the page as well, with its tabs and the button to close it.
  await click('[data-away]'); await wait(() => !document.getElementById('talk-tabs').hidden, 'the log, still open from before'); await shot('phone-side-log');
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('#talk-tabs button')].map(node => { const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)); })), Array(5).fill(true), 'every tab and the way out');
  await click('.talk-less');
  // With many at work and the rules open the clock can still be closed on a low phone.
  // Which seat the reader found free depends on the hour, as the people out of books move about; the others sit elsewhere.
  const own = mine(await place('sync', friend)).seat, many = [2, 3, 4, 5, 6].filter(seat => seat !== own).slice(0, 4).map(seat => ({ ...friend, visitor:String(seat).repeat(32), seat, name:`Many ${seat}` })); await Promise.all(many.map(one => place('sync', one)));
  await page.setViewport({ width:375, height:667, mobile:true }); await click('#focus-clock'); await wait(() => document.querySelectorAll('.ring-people li').length >= 5, 'all at work'); await click('#world-ring summary'); await pause(300); await shot('phone-rules');
  assert.ok(await page.eval(() => { const node = document.querySelector('.ring-shut'), box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)); }), 'the button to close it');
  await click('[data-away]'); await Promise.all(many.map(({ visitor }) => place('leave', { visitor, room:'' })));
  await page.setViewport({ width:390, height:844 });
  assert.deepEqual(page.consoleErrors, []);

  // A full room on a phone: no name lies over another. The map lists what does not fit, and a link leads straight here.
  const crowd = Array.from({ length:8 }, (_, i) => ({ ...friend, visitor:`e${i}`.padEnd(32, '0'), seat:[0, 2, 3, 4, 5, 6, 7, 8][i], name:`Somebody ${i}`, note:i % 2 ? 'a rather long line about today' : '', x:308 + i }));
  await place('leave', { visitor:friend.visitor, room:'' });
  const late = page;
  const fill = () => Promise.all(crowd.map(one => place('sync', one))); await fill();
  await late.goto(`${base}?late#meet-classroom`, { settleMs:1500 }); const lateWait = async (check, what) => { for (let i = 0; i < 100; i++) { if (await late.eval(check)) return; await pause(100); } assert.fail(`${what}: ${await late.eval(() => JSON.stringify([location.href, document.documentElement.dataset.place, document.documentElement.dataset.built, document.visibilityState, document.getElementById('home-message')?.textContent ?? document.body.innerText.slice(0, 300), [...document.querySelectorAll('.thing')].map(node => node.className + node.textContent)]))}`); };
  await lateWait(() => document.querySelectorAll('.thing.person:not(.resident)').length >= 7, 'everyone, by the link'); await pause(3500);
  const covered = await late.eval(() => { const shown = [...document.querySelectorAll('.thing')].filter(node => Number(getComputedStyle(node).opacity) > .4 && getComputedStyle(node).visibility === 'visible').map(node => node.getBoundingClientRect()); return [shown.length, shown.flatMap((a, i) => shown.slice(i + 1).filter(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2)).length]; });
  assert.ok(covered[0] >= 4, `${covered[0]} names`); assert.equal(covered[1], 0, 'none over another');
  await fill(); await late.eval(() => document.getElementById('nav-world').click()); await lateWait(() => /9 人|8 人/.test(document.querySelector('#map-list .main')?.textContent) && document.querySelectorAll('#map-list button').length === 14, 'the liveliest place first');
  // On its side as well, the book in hand lies over none of the places.
  await late.setViewport({ width:667, height:375, mobile:true }); await pause(400); await shot('phone-side-map');
  assert.ok(await late.eval(() => document.getElementById('carried').getBoundingClientRect().bottom <= document.getElementById('map-list').getBoundingClientRect().top), 'the list below the book in hand'); await late.setViewport({ width:390, height:844 });
  await late.eval(() => document.querySelector('[data-goto="cafe"]').click()); await lateWait(() => document.getElementById('map-list').hidden, 'on the way'); assert.deepEqual(late.consoleErrors, []);
  console.log('Tasks, moods and the shared clock work in the classroom.');
} finally { await browser.close(); }
