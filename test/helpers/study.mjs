// A reader with one book of their own and a translator that never leaves the page, for checks of the reading itself.
export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const KEYS = { Enter:[13, '\r'], Escape:[27], Tab:[9], Backspace:[8], ArrowLeft:[37], ArrowUp:[38], ArrowRight:[39], ArrowDown:[40] };
export async function study(page, base, { lesson, store = {}, words = {}, shots = '', delay = 0 }) {
  // Sentences come back as 「譯」 and their length, words from the list, and what is not in it not at all.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`{ const real = window.fetch, words = ${JSON.stringify(words)}; window.asked = [];
    window.fetch = async (url, options) => { if (!String(url).endsWith('/api/translate')) return real(url, options); const { sentences } = JSON.parse(options.body); window.asked.push(sentences); await new Promise(done => setTimeout(done, ${delay}));
      return new Response(JSON.stringify({ translations:sentences.map(one => words[one.toLowerCase()] || (/\\s/.test(one) ? '譯文：' + one.length + '個字母的句子。' : '')) }), { headers:{ 'Content-Type':'application/json' } }); }; }` });
  await page.goto(new URL('style.css', base).href);
  await page.eval((lesson, store) => {
    localStorage.clear(); if (lesson) { localStorage.setItem('lingtype-custom-lessons', JSON.stringify([lesson])); localStorage.setItem('lingtype-last-practice', JSON.stringify({ id:lesson.id, mode:'article', section:lesson.sections ? '0' : 'all', passage:'full' })); }
    for (const [key, value] of Object.entries(store)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  }, lesson ? { custom:true, translations:{}, words:[], ...lesson } : null, store);
  const wait = async (check, what, ...args) => { for (let i = 0; i < 120; i++) { if (await page.eval(check, ...args)) return; await pause(60); } if (shots) await page.screenshot({ path:`${shots}/failed.png` }); throw new Error(`Timed out: ${what}`); };
  const press = async (key, more = {}) => { const [code, text] = KEYS[key] || [0, key]; const event = { key, code:KEYS[key] ? key : '', windowsVirtualKeyCode:code, ...more }; await page.send('Input.dispatchKeyEvent', { type:text ? 'keyDown' : 'rawKeyDown', ...event, ...(text ? { text } : {}) }); await page.send('Input.dispatchKeyEvent', { type:'keyUp', ...event }); };
  const type = async text => { for (const key of text) await press(key); };
  // The middle of a word as it stands on the page: `nth` counts those of the same spelling.
  const at = (word, nth = 0) => page.eval((word, nth) => {
    const walk = document.createTreeWalker(document.getElementById('article-text'), NodeFilter.SHOW_TEXT), nodes = []; let text = ''; for (let node; (node = walk.nextNode());) if (node.parentElement.closest('[lang=en],.en') && !node.parentElement.closest('.tr')) { nodes.push([node, text.length]); text += node.data; }
    const start = [...text.matchAll(new RegExp(`\\b${word}\\b`, 'g'))][nth].index, spot = place => { const [node, from] = nodes.findLast(([, from]) => from <= place); return [node, place - from]; }, range = document.createRange(); range.setStart(...spot(start)); range.setEnd(...spot(start + word.length)); const box = range.getBoundingClientRect(); return { left:box.left, right:box.right, x:(box.left + box.right) / 2, y:(box.top + box.bottom) / 2 };
  }, word, nth);
  const mouse = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button:'left', clickCount:1, buttons:type === 'mouseReleased' ? 0 : 1, ...more });
  const click = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  const tap = async (x, y) => { await page.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y }] }); await page.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); };
  const centre = selector => page.eval(selector => { const box = document.querySelector(selector).getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; }, selector);
  const open = async () => { await page.goto(new URL(`?${Math.random()}#practice`, base).href); await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'the book'); await page.eval(() => document.getElementById('preview-start').click()); await wait(() => document.getElementById('typing')?.getClientRects().length > 0, 'the text'); await page.eval(() => document.getElementById('typing').focus()); };
  return { page, wait, press, type, at, click, tap, mouse, open, centre, typed:() => page.eval(() => document.getElementById('typing').value), focus:() => page.eval(() => document.activeElement?.id || document.activeElement?.tagName),
    text:selector => page.eval(selector => document.querySelector(selector)?.innerText ?? null, selector), notes:() => page.eval(() => JSON.parse(localStorage.getItem('lingtype-notebook') || '[]')), wrong:() => page.eval(() => document.querySelectorAll('#article-text .incorrect').length),
    shot:async name => { if (shots) { await pause(350); await page.screenshot({ path:`${shots}/${name}.png` }); } } };
}
