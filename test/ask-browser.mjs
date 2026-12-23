// Questions come in the game's own window, never the browser's.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', browser = await Browser.launch(), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  const page = await browser.newPage(); let native = 0; page.socket.addEventListener('message', event => { if (event.data.includes('javascriptDialogOpening')) { native++; page.send('Page.handleJavaScriptDialog', { accept:false }); } });
  await page.setViewport({ width:1240, height:720 }); await page.goto(base, { settleMs:800 });
  await page.eval(() => localStorage.setItem('lingtype-notebook', JSON.stringify(['except', 'grow'].map((word, i) => ({ word, translations:{}, sentences:[], added:i, practiced:0, missed:0 })))));
  await page.goto(`${base}?n#notebook`, { settleMs:1500 }); await page.eval(() => document.getElementById('nav-notebook').click());
  const words = () => page.eval(() => [...document.querySelectorAll('[data-remove-note]')].map(node => node.dataset.removeNote).sort().join()), asked = () => page.eval(() => document.getElementById('ask-dialog').open), remove = async word => { await page.eval(word => { const node = document.querySelector(`[data-remove-note="${word}"]`); node.focus(); node.click(); }, word); await pause(400); assert.equal(await asked(), true); };
  const key = async (name, code) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key:name, code:name, windowsVirtualKeyCode:code, ...(name === 'Enter' && type === 'keyDown' ? { text:'\r' } : {}) }); await pause(400); };
  assert.equal(await words(), 'except,grow');
  await remove('except'); assert.match(await page.eval(() => document.getElementById('ask-text').textContent), /except/); if (process.env.ASK_SHOT) await page.screenshot({ path:process.env.ASK_SHOT });
  await key('Escape', 27); assert.equal(await asked(), false); assert.equal(await words(), 'except,grow', 'Escape keeps the word'); assert.equal(await page.eval(() => location.hash), '#notebook', 'and closes only the question');
  await remove('except'); await page.eval(() => document.getElementById('ask-no').click()); assert.equal(await words(), 'except,grow', 'no keeps it');
  await remove('except'); await key('Enter', 13); assert.equal(await words(), 'grow', 'Enter says yes'); assert.equal(await page.eval(() => document.activeElement.id), 'notebook-undo', 'the keyboard goes on from the undo button');
  assert.equal(native, 0); assert.deepEqual(page.consoleErrors, []);
} finally { await browser.close(); }
