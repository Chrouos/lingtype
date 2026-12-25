// From the balloon every place says its name on a phone and is found under it, whichever place the night has chosen and in every language.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { NIGHT } from '../site/moment.mjs';
import { PLACES } from '../site/home.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms)), browser = await Browser.launch(), wrong = [];
try {
  const page = await browser.newPage(); await page.goto(base, { settleMs:300 }); await page.send('Emulation.setTouchEmulationEnabled', { enabled:true });
  const wait = async (check, what) => { for (let i = 0; i < 150; i++) { if (await page.eval(check)) return; await pause(80); } assert.fail(what); };
  for (let turn = 0; turn < PLACES.length; turn++) {
    const lang = ['zh', 'ja', 'ko'][(turn + Math.floor(turn / 3)) % 3];
    // A minute into the night, when the time left is longest to say.
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`{ const now = Date.now, by = ${(Math.floor(Date.now() / NIGHT) + turn) * NIGHT + 60000} - now(); Date.now = () => now() + by; }` });
    await page.eval(lang => localStorage.setItem('lingtype-language', lang), lang); await page.setViewport({ width:390, height:844 }); await page.goto(`${base}?night${turn}`, { settleMs:300 }); await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await wait(() => document.documentElement.dataset.built && document.querySelector('[data-thing="balloon"]'), 'built'); await page.eval(() => document.querySelector('[data-thing="balloon"]').click());
    await wait(() => document.querySelector('[data-thing="ground:parlour"]') && !document.getElementById('world-things').classList.contains('waiting'), 'the map');
    for (const [width, height] of [[390, 844], [375, 667]]) {
    await page.setViewport({ width, height }); await pause(700);
    const places = await page.eval(() => [...document.querySelectorAll('.thing')].map(node => { const box = node.getBoundingClientRect(); return { id:node.dataset.thing, name:node.textContent, whole:node.scrollWidth <= node.clientWidth, box:[box.left, box.top, box.right, box.bottom] }; }));
    assert.equal(places.filter(one => /119/.test(one.name)).length, 1, 'one place says it is next');
    for (const [i, { id, name, whole, box:a }] of places.entries()) {
      const say = what => wrong.push(`${lang} ${width} ${name}: ${what}`);
      if (!whole || a[0] < 0 || a[2] > width || a[1] < 0 || a[3] > height) say('is cut off'); if (places.slice(i + 1).some(({ box:b }) => a[2] > b[0] && b[2] > a[0] && a[3] > b[1] && b[3] > a[1])) say('lies over another');
      for (const y of [a[1] + 1, a[3] + 16]) { await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:(a[0] + a[2]) / 2, y }); const found = await page.eval(() => document.querySelector('.thing.near')?.dataset.thing); const x = (a[0] + a[2]) / 2, over = places.find(({ box:b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]); if (found !== (over?.id || id)) say(`${found} is found at ${Math.round(x)},${Math.round(y)}; ${JSON.stringify(places.map(({ id, box }) => [id.slice(7), ...box.map(Math.round)]).filter(([, l, t, r, b]) => l < x + 60 && r > x - 60 && t < y + 60 && b > y - 60))}`); }
    }
    }
  }
  assert.deepEqual(wrong, []); assert.deepEqual(page.consoleErrors, []);
} finally { await browser.close(); }
