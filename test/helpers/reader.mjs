// A reader in a browser of their own, moved by keys and the mouse as a person would.
import assert from 'node:assert/strict';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', shots = process.env.WALK_SHOTS, pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const CODES = { KeyD:['d', 68], KeyW:['w', 87], KeyS:['s', 83], KeyA:['a', 65], KeyE:['e', 69], Enter:['Enter', 13] };
export async function reader(browser, name, pet) {
  const page = await browser.newPage(); await page.setViewport({ width:1440, height:900 });
  const wait = async (check, what, ...more) => { for (let i = 0; i < 120; i++) { if (await page.eval(check, ...more)) return; await pause(100); } if (shots) await page.screenshot({ path:`${shots}/fail-${name}.png` }); assert.fail(`${name}: ${what}`); };
  await page.goto(base, { settleMs:500 });
  await page.eval((name, pet) => { localStorage.setItem('lingtype-reader-name', name); localStorage.setItem('lingtype-purse', JSON.stringify({ coins:0, rest:0, owned:pet === 'cat' ? [] : [pet], paid:[], pet, room:{ chairs:'chairs', rug:'rug', wall:'wall' } })); }, name, pet);
  await page.goto(`${base}?again`, { settleMs:500 }); await wait(() => document.documentElement.dataset.built, 'the world is built');
  const key = (type, code) => page.send('Input.dispatchKeyEvent', { type, code, key:CODES[code][0], windowsVirtualKeyCode:CODES[code][1] });
  return { page, name, wait, key,
    hold:async (code, ms) => { await key('keyDown', code); await pause(ms); await key('keyUp', code); await pause(150); },
    press:async code => { await key('keyDown', code); await key('keyUp', code); },
    click:async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button:type === 'mouseMoved' ? 'none' : 'left', clickCount:type === 'mouseMoved' ? 0 : 1 }); },
    things:() => page.eval(() => [...document.querySelectorAll('.thing')].map(node => node.dataset.thing)),
    text:id => page.eval(id => document.querySelector(`[data-thing="${id}"]`)?.innerText ?? null, id), message:() => page.eval(() => document.getElementById('home-message').textContent),
    say:async text => { await key('keyDown', 'Enter'); await pause(80); assert.equal(await page.eval(() => document.activeElement.id), 'talk-text', 'Enter opens the line to speak'); await page.send('Input.insertText', { text }); await key('keyDown', 'Enter'); await page.eval(() => { const form = document.getElementById('talk'); if (document.getElementById('talk-text').value) form.requestSubmit(); }); },
    shot:file => shots ? page.screenshot({ path:`${shots}/${file}.png` }) : null };
}
