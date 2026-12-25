// The world as one reader has it on screen, for the checks of the house, the classroom and the rooms.
import assert from 'node:assert/strict';
export const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', shots = process.env.HOME_SHOTS;
export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
export const guest = 'c'.repeat(32), guestLook = '124103';
export const place = (name, action, body) => fetch(`${base}api/places/${name}/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }).then(response => response.json());
// A fresh reader in front of the house, with the ways to look at things and go up to them.
export async function world(browser) {
  const page = await browser.newPage(); await page.setViewport({ width:1440, height:900 });
  const shot = name => shots ? page.screenshot({ path:`${shots}/${name}.png` }) : null;
  const wait = async (check, what, ...more) => { for (let i = 0; i < 80; i++) { if (await page.eval(check, ...more)) return; await pause(100); } assert.fail(what); };
  const hash = () => page.eval(() => location.hash);
  const name = id => page.eval(id => document.querySelector(`[data-thing="${id}"]`)?.textContent ?? null, id);
  const go = id => page.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id);
  const escape = () => page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', windowsVirtualKeyCode:27 });
  // Clicks the thing itself, just under its name, as a reader would.
  async function click(id) {
    const [x, y] = await page.eval(id => { const box = document.querySelector(`[data-thing="${id}"]`).getBoundingClientRect(); return [box.left + box.width / 2, box.bottom + 34]; }, id);
    await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x, y });
    assert.equal(await page.eval(() => document.querySelector('.thing.near')?.dataset.thing), id, `${id} is under the pointer`);
    await pause(260); assert.ok(await page.eval(() => Number(getComputedStyle(document.querySelector('.thing.near')).opacity) > .5), `${id} says its name`);
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button:'left', clickCount:1 });
  }
  const spots = () => page.eval(() => Object.fromEntries(['shelf', 'fire', 'board'].map(id => [id, (box => [box.left + box.width / 2, box.bottom])(document.querySelector(`[data-thing="${id}"]`).getBoundingClientRect())])));
  await page.goto(base, { settleMs:1200 }); await wait(() => document.documentElement.dataset.built, 'the world is built');
  await page.eval(() => { window.confirm = () => true; }); await pause(2200);
  return { page, shot, wait, hash, name, go, escape, click, spots };
}
// Takes The Time Machine out of the library and begins it. The page of the book is left open.
export async function borrow({ page, wait }) {
  await page.eval(() => document.getElementById('nav-public').click()); await wait(() => [...document.querySelectorAll('#public-books .book')].some(node => node.textContent === 'The Time Machine'), 'the library');
  const id = await page.eval(() => { const book = [...document.querySelectorAll('#public-books .book')].find(node => node.textContent === 'The Time Machine'); book.click(); return book.dataset.bookId; }); await pause(600);
  await page.eval(() => document.getElementById('add-public-book').click()); await pause(700);
  await page.eval(() => document.getElementById('preview-start').click()); await pause(900); await page.eval(() => document.getElementById('typing').focus());
  await page.send('Input.insertText', { text:'The Time Traveller' }); await pause(300);
  return id;
}
