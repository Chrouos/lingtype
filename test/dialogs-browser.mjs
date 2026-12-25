// Every window over the page fits the screen, whatever is in it: its top is in sight, and the rest is scrolled to.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', shots = process.env.DIALOG_SHOTS, pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.goto(base, { settleMs:800 });
  const names = await page.eval(() => [...document.querySelectorAll('dialog')].map(one => one.id)); assert.ok(names.length > 6);
  for (const [width, height] of [[1280, 800], [1280, 600], [390, 844], [375, 667]]) for (const id of names) for (const scene of id === 'recall-dialog' ? ['house', ''] : ['']) {
    await page.setViewport({ width, height, mobile:width < 700 });
    const { top, bottom, end, foot } = await page.eval((id, scene) => {
      const root = document.documentElement, box = document.getElementById(id), body = document.getElementById('recall-body'); if (scene) root.dataset.scene = scene; else delete root.dataset.scene;
      // The summary of a night with ten words, and a page of text in the others.
      const filling = document.createElement('div'); filling.innerHTML = Array.from({ length:10 }, (_, i) => `<p>${i} He sat and watched the fire, and the soft light of the lamps was caught in the glasses and passed on from one to the other until late in the night.</p><br>`).join('');
      if (id === 'recall-dialog') { document.getElementById('recall-title').textContent = 'Tonight'; document.getElementById('recall-answer').hidden = true; filling.className = 'recall-end'; body.replaceChildren(filling); document.getElementById('recall-skip').textContent = 'Close'; } else box.append(filling);
      box.showModal(); if (id === 'recall-dialog') document.getElementById('recall-skip').focus();
      const at = box.getBoundingClientRect(), foot = document.getElementById('recall-skip').getBoundingClientRect(), told = { top:document.getElementById('recall-title').getBoundingClientRect().top }; const scrolls = id === 'recall-dialog' ? body : box; scrolls.scrollTop = 1e6;
      return { top:id === 'recall-dialog' ? Math.min(at.top, told.top) : at.top, bottom:at.bottom, end:scrolls.scrollHeight - scrolls.clientHeight - scrolls.scrollTop, foot:id === 'recall-dialog' ? foot.bottom : 0 };
    }, id, scene);
    const what = `${id}${scene} at ${width}x${height}: ${[top, bottom, end, foot]}`; assert.ok(top >= 0 && bottom <= height, what); assert.ok(end < 2, `scrolls to its end: ${what}`); assert.ok(foot <= bottom, `its way out is in sight: ${what}`);
    if (shots && id === 'recall-dialog' && scene) { await page.eval(id => { document.getElementById('recall-body').scrollTop = 0; }); await pause(150); await page.screenshot({ path:`${shots}/night-${width}x${height}.png` }); }
    await page.eval(id => { const box = document.getElementById(id); if (id !== 'recall-dialog') box.lastElementChild.remove(); box.close(); }, id);
  }
  // The page about privacy brings its own icon, so nothing is asked for that is not there.
  const icon = await page.eval(async () => { const page = new DOMParser().parseFromString(await (await fetch('/about.html')).text(), 'text/html'), link = page.querySelector('link[rel="icon"]')?.getAttribute('href'); return [link, link === document.querySelector('link[rel="icon"]').getAttribute('href'), link && (await fetch(link)).status]; });
  assert.deepEqual(icon, ['icon.svg', true, 200]);
  assert.deepEqual(page.consoleErrors.filter(text => !/WebGL/.test(text)), []); console.log('dialogs-browser: ok');
} finally { await browser.close(); }
