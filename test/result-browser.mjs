// How it went and one thing to go on with come first. The words are further down.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.RESULT_SHOTS, pause = ms => new Promise(resolve => setTimeout(resolve, ms));
await Promise.all([['wide', 1280, 800, false], ['phone', 390, 800, true]].map(async ([name, width, height, mobile]) => {
  const browser = await Browser.launch();
  try {
    const page = await browser.newPage(); await page.setViewport({ width, height, mobile });
    const wait = async (check, what) => { for (let i = 0; i < 100; i++) { if (await page.eval(check)) return; await pause(100); } throw new Error(`Timed out: ${what}`); };
    const press = id => page.eval(i => document.getElementById(i).click(), id), shot = async n => { if (shots) { await pause(1100); await page.screenshot({ path:`${shots}/read-${name}-${n}.png` }); } };
    const type = async text => { for (const char of text) await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:char, text:char }); };
    const inView = selector => page.eval(s => { const box = document.querySelector(s).getBoundingClientRect(); return box.height > 0 && box.top >= 0 && box.bottom <= innerHeight; }, selector);
    const settled = async (selector, wanted, what) => { let now; for (let i = 0; i < 40; i++) { now = await inView(selector); if (now === wanted) return; await pause(60); } assert.equal(now, wanted, what); };
    const result = async what => { await wait(() => document.getElementById('result')?.hidden === false, what); await pause(100); };
    const first = async label => {
      assert.deepEqual(await page.eval(() => [...document.querySelectorAll('#result .result-first .btn')].map(node => node.id)).then(ids => ids.length), 1, `${label}: one main button`);
      await settled('#result .result-actions', true, `${label}: it is in the window`); await settled('.review-head', false, `${label}: the words are not`);
      assert.ok(await page.eval(() => document.documentElement.scrollWidth <= innerWidth), `${label}: nothing sticks out`);
    };
    await page.goto(new URL('#practice', base).href, { settleMs:800 });
    await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'a book'); await press('book-open'); await press('preview-start');
    await wait(() => document.getElementById('typing'), 'the text'); await page.eval(() => document.getElementById('typing').focus());
    await type('The cjty was'); await press('finish-now'); await result('stopped'); await first('stopped'); await shot('stopped');
    await press('result-down'); await settled('.review-head', true, 'the words are one step down'); await settled('#retry-errors', true, 'so are the mistakes'); await shot('words');
    await press('resume-early'); await wait(() => document.getElementById('result').hidden, 'on with it');
    await page.eval(() => document.getElementById('typing').focus());
    await type('The city was still quiet when Mia opened her window. A gentle breeze carried the scent of rain, and for a moment she simply watched the morning unfold.'.slice('The cjty was'.length));
    // A space typed out of habit after the last sentence leaves the result where it is; later on it scrolls as ever.
    await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:' ', code:'Space', text:' ', windowsVirtualKeyCode:32 }); await result('finished'); await pause(400); await first('finished'); await shot('finished');
    await press('result-down'); await settled('#retry-errors', true, 'the mistakes'); await press('retry-errors'); await wait(() => document.getElementById('word-text'), 'a round of them');
    await page.eval(() => document.getElementById('typing').focus()); await type('x'); await type(await page.eval(() => document.getElementById('word-text').textContent)); await result('the round'); await shot('round');
    assert.equal(await page.eval(() => document.querySelectorAll('#result .result-first .btn').length), 1);
    await press('replay-word'); assert.equal(await page.eval(() => document.activeElement.id), 'typing', 'once more, and typed at once');
  } finally { await browser.close(); }
}));
console.log('result browser checks passed');
