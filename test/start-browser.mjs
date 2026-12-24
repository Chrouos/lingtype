// The first thing seen is a hut being lit, then the world. The plain list is only for where the world cannot be drawn.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.START_SHOTS;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const visible = () => ({ hut:getComputedStyle(document.getElementById('world-waiting')).display !== 'none' && !document.getElementById('view-world').hidden,
  list:[...document.querySelectorAll('#world-things .thing')].filter(node => getComputedStyle(node).visibility === 'visible').length, built:document.documentElement.dataset.built === 'true', plain:document.documentElement.dataset.plain === 'true' });
for (const drawn of process.env.LINGTYPE_NO_3D === '1' ? [false] : [true, false]) {
  const browser = await Browser.launch();
  try {
    const page = await browser.newPage(); await page.setViewport({ width:1200, height:760, mobile:false });
    const until = async (key, what) => { for (let i = 0; i < 150; i++) { const now = await page.eval(visible); if (now[key]) return now; await pause(100); } throw new Error(`Timed out: ${what}`); };
    // Every painted frame is looked at, so that nothing can flash by.
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`window.seen = []; { const look = ${visible}; const each = () => { if (document.getElementById('world-waiting')) seen.push(look()); requestAnimationFrame(each); }; requestAnimationFrame(each); }
      ${drawn ? '' : "{ const own = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : own.call(this, kind, ...rest); }; }"}` });
    if (drawn) { await page.send('Network.enable'); await page.send('Network.emulateNetworkConditions', { offline:false, latency:400, downloadThroughput:-1, uploadThroughput:-1 }); }
    // The tab has a picture of its own, so none is asked for that is not there.
    const icons = []; page.socket.addEventListener('message', event => { const { method, params } = JSON.parse(event.data); if (method === 'Network.responseReceived' && /icon/.test(new URL(params.response.url).pathname)) icons.push([new URL(params.response.url).pathname, params.response.status]); });
    await page.goto(base);
    if (drawn) {
      await until('hut', 'the hut'); await pause(shots ? 450 : 0); if (shots) await page.screenshot({ path:`${shots}/start-hut.png` });
      const now = await until('built', 'the world'); assert.equal(now.hut, false); assert.equal(now.plain, false);
      const seen = await page.eval(() => window.seen);
      assert.ok(seen.some(frame => frame.hut)); assert.deepEqual(seen.filter(frame => !frame.built && frame.list), [], 'no list while the world is on its way');
      await pause(600); if (shots) await page.screenshot({ path:`${shots}/start-built.png` });
    } else {
      const now = await until('plain', 'the list'); assert.equal(now.hut, false); assert.ok(now.list > 5, 'everything can still be reached');
      if (shots) await page.screenshot({ path:`${shots}/start-list.png` });
      await page.eval(() => document.querySelector('[data-thing="shelf"]').click()); await pause(500);
      assert.equal(await page.eval(() => document.getElementById('view-shelf').hidden), false);
    }
    assert.deepEqual(await page.eval(async () => { const image = new Image(); image.src = document.querySelector('link[rel="icon"]').href; await image.decode(); return [image.naturalWidth > 0, (await fetch(image.src)).headers.get('Content-Type')]; }), [true, 'image/svg+xml']);
    assert.deepEqual(icons.filter(([path, status]) => path === '/favicon.ico' || status >= 400), []);
  } finally { await browser.close(); }
}
console.log('start browser checks passed');
