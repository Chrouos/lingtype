// From the balloon every place says its name on a phone and is found under it, whichever place the night has chosen and in every language.
// At the foot of a phone the places are listed too, as buttons. A name that would fall under that list is left out, and its button stands for it.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { DAY, daylight } from '../site/daylight.mjs';
import { PLACES } from '../site/home.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms)), browser = await Browser.launch(), wrong = [];
const MIDNIGHT = 51 * 60000; assert.equal(daylight(MIDNIGHT).name, 'night');
try {
  const page = await browser.newPage(); await page.goto(base, { settleMs:300 }); await page.send('Emulation.setTouchEmulationEnabled', { enabled:true });
  const wait = async (check, what) => { for (let i = 0; i < 150; i++) { if (await page.eval(check)) return; await pause(80); } assert.fail(what); };
  for (let turn = 0; turn < PLACES.length; turn++) {
    const lang = ['zh', 'ja', 'ko'][(turn + Math.floor(turn / 3)) % 3];
    // A minute into the night, when the time left is longest to say.
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`{ const now = Date.now, by = ${(Math.floor(Date.now() / DAY) + turn) * DAY + MIDNIGHT + 60000} - now(); Date.now = () => now() + by; }` });
    await page.eval(lang => localStorage.setItem('lingtype-language', lang), lang); await page.setViewport({ width:390, height:844 }); await page.goto(`${base}?night${turn}`, { settleMs:300 }); await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await wait(() => document.documentElement.dataset.built && document.querySelector('[data-thing="balloon"]'), 'built'); await page.eval(() => document.querySelector('[data-thing="balloon"]').click());
    await wait(() => document.querySelector('[data-thing="ground:parlour"]') && !document.getElementById('world-things').classList.contains('waiting'), 'the map');
    for (const [width, height] of [[390, 844], [375, 667]]) {
    await page.setViewport({ width, height }); await pause(700);
    const places = await page.eval(() => [...document.querySelectorAll('.thing')].map(node => { const box = node.getBoundingClientRect(); return { id:node.dataset.thing, name:node.textContent, under:/今晚|今夜|오늘/.test(node.textContent), gone:node.style.visibility === 'hidden', whole:node.scrollWidth <= node.clientWidth, box:[box.left, box.top, box.right, box.bottom] }; }));
    const listed = await page.eval(() => [...document.querySelectorAll('#map-list button')].map(node => { const box = node.getBoundingClientRect(); return { id:`ground:${node.dataset.goto}`, high:box.height, wide:box.width, there:node.contains(document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2)) }; }));
    assert.equal(places.length, PLACES.length + 2); assert.equal(places.filter(one => one.under).length, 1, 'one place says it is tonight\'s');
    // A finger on a name finds its place, at the upper and the lower edge. Names make room for each other, so one may stand over
    // a neighbour's island; swept over in steps of 14 pixels, every place still has some 34 by 34 pixels for a finger.
    const found = await page.eval(places => {
      const at = (x, y) => { (document.elementFromPoint(x, y) || document.body).dispatchEvent(new PointerEvent('pointermove', { bubbles:true, clientX:x, clientY:y, pointerId:1, pointerType:'mouse' })); return document.querySelector('.thing.near')?.dataset.thing; }, found = { room:{} };
      for (const { id, box:[left, top, right, bottom] } of places) found[id] = [at((left + right) / 2, top + 1), at((left + right) / 2, bottom - 2)];
      // As a finger, which has a little more than the name itself above and below it.
      const by = (x, y) => places.find(({ box:[l, t, r, b] }) => x >= l && x <= r && y >= t - 8 && y <= b + 4)?.id;
      const low = Math.min(...places.map(one => one.box[1])), high = Math.max(...places.map(one => one.box[3])) + 60;
      for (let y = low; y < high; y += 14) for (let x = 4; x < innerWidth; x += 14) { const id = by(x, y) || at(x, y); if (id) found.room[id] = (found.room[id] || 0) + 1; }
      return found;
    }, places.filter(one => !one.gone));
    const said = places.filter(one => !one.gone); for (const { id, name } of places) if (!listed.some(one => one.id === id && one.high >= 40 && one.wide >= 40 && one.there)) wrong.push(`${lang} ${width} ${name}: has no button in the list`);
    if (said.length < 8) wrong.push(`${lang} ${width}: only ${said.length} names on the map`);
    for (const [i, { id, name, whole, box:a }] of said.entries()) {
      const say = what => wrong.push(`${lang} ${width} ${name}: ${what}`);
      if (!whole || a[0] < 0 || a[2] > width || a[1] < 0 || a[3] > height) say('is cut off'); if (said.slice(i + 1).some(({ box:b }) => a[2] > b[0] && b[2] > a[0] && a[3] > b[1] && b[3] > a[1])) say('lies over another');
      if (found[id][0] !== id || found[id][1] !== id) say(`${found[id]} is found at its name`); if (!(found.room[id] >= 6)) say(`has little room for a finger: ${found.room[id] || 0}`);
    }
    }
  }
  assert.deepEqual(wrong, []); assert.deepEqual(page.consoleErrors, []);
} finally { await browser.close(); }
