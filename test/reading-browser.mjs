// While reading there is the text and little else. What else there is comes when it is looked for.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.READ_SHOTS, pause = ms => new Promise(resolve => setTimeout(resolve, ms));
await Promise.all([['wide', 1280, 800, false], ['phone', 390, 800, true]].map(async ([name, width, height, mobile]) => {
  const browser = await Browser.launch();
  try {
    const page = await browser.newPage(); await page.setViewport({ width, height, mobile });
    const wait = async (check, what) => { for (let i = 0; i < 100; i++) { if (await page.eval(check)) return; await pause(100); } throw new Error(`Timed out: ${what}`); };
    const press = id => page.eval(i => document.getElementById(i).click(), id), shot = async n => { if (shots) { await pause(500); await page.screenshot({ path:`${shots}/read-${name}-${n}.png` }); } };
    const clear = selector => page.eval(s => Number(getComputedStyle(document.querySelector(s)).opacity), selector);
    const settles = async (selector, wanted, what) => { let now; for (let i = 0; i < 30; i++) { now = await clear(selector); if (now === wanted) return; await pause(60); } assert.equal(now, wanted, what); };
    const inside = async (selector, what) => assert.ok(await page.eval(s => { const box = document.querySelector(s).getBoundingClientRect(); return box.width > 0 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }, selector), what);
    await page.goto(new URL('#practice', base).href, { settleMs:800 });
    await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'a book'); await press('book-open'); await press('preview-start');
    await wait(() => document.getElementById('typing'), 'the text'); await page.eval(() => document.getElementById('typing').focus());
    await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:width - 4, y:height - 4 });
    for (const char of 'The city') await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:char, text:char });
    await settles('.metrics', 0, 'numbers do not ask for attention while typing'); await shot('typing');
    assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.workspace-head :is(button,summary)')].filter(node => node.checkVisibility() && !node.closest('.menu-list')).map(node => node.getAttribute('aria-label'))), ['目錄', '暫停', '氛圍', '更多']);
    if (!mobile) {
      const { x, y } = await page.eval(() => { const box = document.getElementById('reader-title').getBoundingClientRect(); return { x:box.x + 20, y:box.y + 10 }; });
      await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x, y }); await settles('.metrics', 1, 'they come when one looks up'); await shot('look');
      await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:width - 4, y:height - 4 }); await settles('.metrics', 0, 'and go again');
    }
    await press('pause'); await settles('.metrics', 1, 'a pause shows them'); await inside('.metrics', 'the numbers fit'); await shot('paused');
    assert.ok(await page.eval(() => document.getElementById('hint').getBoundingClientRect().height < 30), 'the hint keeps to its line');
    assert.equal(await page.eval(() => document.getElementById('pause').getAttribute('aria-label')), '繼續練習'); await press('pause');
    await page.eval(() => document.activeElement.blur());
    for (const id of ['mood-menu', 'more-menu']) { await page.eval(i => { document.getElementById(i).open = true; }, id); await pause(150); await inside(`#${id} .menu-list`, `${id} fits`); await shot(id); await page.eval(i => { document.getElementById(i).open = false; }, id); }
    for (const scene of ['train', 'paper']) { await page.eval(s => document.querySelector(`[data-mood="scene"][data-value="${s}"]`).click(), scene); await shot(scene); }
    await page.eval(() => { document.getElementById('more-menu').open = true; document.getElementById('finish-now').click(); });
    await wait(() => document.getElementById('result')?.hidden === false, 'the result'); assert.equal(await page.eval(() => document.getElementById('more-menu').open), false);
  } finally { await browser.close(); }
}));
console.log('reading browser checks passed');
