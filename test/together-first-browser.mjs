// Whoever has read nothing yet has a game to play, a part of the week's book read at a table is ticked, and a table that breaks off gives nothing to read twice.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { guest } from './helpers/table.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', browsers = await Promise.all([Browser.launch(), Browser.launch()]);
try {
  const week = await (await fetch(`${base}api/week`)).json(), [part] = week.parts, size = { width:390, height:844, mobile:true };
  const [ann, ben] = await Promise.all([guest(browsers[0], 'Ann', { size }), guest(browsers[1], 'Ben', { book:week.bookId, read:{ taken:{ section:part.section, at:part.index, read:{} } }, seat:'camp', store:{ 'lingtype-together':'read' } })]);
  // Four sentences from a short book that is not on her shelf; one that was missed comes back with the hard ones.
  await ann.group(); assert.deepEqual(await ann.page.eval(() => [...document.querySelectorAll('#world-ring [data-round-open]:not(:disabled)')].map(node => node.dataset.roundOpen)), ['desk', 'order']);
  await ann.press('[data-round-open="order"]'); await ann.phase('order', 1); await ann.shot('f0-first'); assert.match(await ann.page.eval(() => document.querySelector('#together [data-is=head]').textContent), /First Tales/);
  await ann.act('next'); await ann.wait(() => document.querySelectorAll('#together mark').length === 3, 'the ties'); await ann.act('next'); await ann.phase('seen'); const missed = await ann.page.eval(() => !/排對了/.test(document.querySelector('#together [data-is=state]').textContent));
  await ann.act('quit'); if (missed) { await ann.phase('over'); assert.match(await ann.body(), /0／2 分/, 'only what was asked counts'); assert.equal((await ann.marks()).filter(mark => mark.hard).length, 1); }
  assert.equal(await ann.page.eval(() => JSON.parse(localStorage.getItem('lingtype-custom-lessons') || '[]').length), 0, 'the book was only looked into');
  // Ben reads on through the first part of the week.
  const done = () => ben.page.eval(() => JSON.parse(localStorage.getItem('lingtype-margin') || '{}').week?.done || []), phase = () => ben.page.eval(() => document.getElementById('together').dataset.phase);
  await ben.group(); await ben.press('[data-round-open="desk"]'); await ben.phase('read', 1); let turned = false;
  for (let i = 0; i < 150 && !(turned && (await done()).includes(0)); i++) {
    const now = await phase();
    if (now === 'read') await ben.act('line'); else if (now === 'pick') await ben.act('pick', turned ? -1 : 0); else if (now === 'over') { await ben.act('open', 'desk'); await ben.phase('read'); }
    // The server forgets the table once the paragraph has been talked over: the next one follows.
    else if (now === 'mean' && !turned) { await ben.act('next'); await ben.phase('shown'); turned = true; const text = await ben.page.eval(() => document.querySelector('.round-quote').textContent); await ben.page.eval(() => { window.forgot = true; }); await ben.wait(() => /中斷了/.test(document.querySelector('#together [data-is=state]').textContent), 'it is said'); await ben.shot('f1-broken'); assert.ok(!(await ben.body()).includes(text), 'another paragraph'); }
    else await ben.act('next');
    await ben.pause(60);
  }
  assert.ok(turned); assert.deepEqual(await done(), [0]); await ben.wait(async () => (await (await fetch('/api/week')).json()).readers[0] === 1, 'and the others hear of it');

} finally { await Promise.all(browsers.map(browser => browser.close())); }
