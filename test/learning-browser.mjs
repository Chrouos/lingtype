// Start the local server before running this browser check.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
// The reader opens at #practice; the home page is the library.
const base = new URL('#practice', process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/').href;
const browser = await Browser.launch();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const ready = async page => {
  for (let i = 0; i < 100; i++) {
    if (await page.eval(`document.getElementById('lesson-chooser')?.hidden === false`)) return;
    await pause(100);
  }
  throw new Error('Lesson chooser did not become ready');
};
try {
  const page = await browser.newPage();
  await page.goto(new URL('style.css', base).href, {settleMs:300});
  await page.eval(`(() => {
    localStorage.setItem('lingtype-custom-lessons', JSON.stringify([{id:'sample',custom:true,title:'Example',text:'A quiet harbour.',translations:{},words:[['harbour','港口','','']]}]));
    localStorage.setItem('lingtype-notebook', JSON.stringify([{word:'harbour',translations:{zh:'港口'},sentences:[{text:'A quiet harbour.',source:'Example'}],added:1,practiced:0,missed:0,recognised:1}]));
    localStorage.setItem('lingtype-last-practice', JSON.stringify({id:'sample',mode:'article',section:'all',passage:'full'}));
  })()`);
  await page.goto(base, {settleMs:1200});
  await ready(page);
  await page.eval(`(() => { document.getElementById('preview-start').click(); document.getElementById('edit-translation').click(); })()`);
  assert.equal(await page.eval(`document.getElementById('translation-original').textContent`), 'A quiet harbour.');
  await page.screenshot({path:'.taste-skill/check-e2e/translation-dialog.jpg',fullPage:true});
  await page.send('Input.dispatchKeyEvent', {type:'keyDown', key:'Escape', code:'Escape', windowsVirtualKeyCode:27});
  await page.send('Input.dispatchKeyEvent', {type:'keyUp', key:'Escape', code:'Escape', windowsVirtualKeyCode:27});
  assert.equal(await page.eval(`document.getElementById('translation-dialog').open`), false);
  assert.equal(await page.eval(`document.getElementById('result').hidden`), true);
  await page.eval(`document.getElementById('edit-translation').click()`);
  await page.eval(`(() => { document.getElementById('translation-input').value='安靜的海港。'; document.getElementById('translation-form').requestSubmit(); })()`);
  assert.match(await page.eval(`document.getElementById('article-text').textContent`), /安靜的海港/);
  await page.goto(base, {settleMs:1000});
  await ready(page);
  await page.eval(`document.getElementById('preview-start').click()`);
  assert.match(await page.eval(`document.getElementById('article-text').textContent`), /安靜的海港/);
  await page.eval(`(() => { document.getElementById('nav-notebook').click(); document.querySelector('[data-edit-note="harbour"]').click(); document.getElementById('translation-input').value='海港'; document.getElementById('translation-form').requestSubmit(); })()`);
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook'))[0].translations.zh`), '海港');
  assert.match(await page.eval(`document.getElementById('notebook-message').textContent`), /已更新/);
  await pause(200);
  const lessons = await page.eval(`new Promise((resolve,reject)=>{ const open=indexedDB.open('lingtype-data'); open.onsuccess=()=>{ const r=open.result.transaction('values').objectStore('values').get('lingtype-custom-lessons'); r.onsuccess=()=>{open.result.close(); resolve(r.result)}; r.onerror=()=>reject(r.error) }; open.onerror=()=>reject(open.error) })`);
  assert.equal(JSON.parse(lessons)[0].words[0][1], '海港');
  assert.match(await page.eval(`document.getElementById('notebook-due').textContent`), /1/);
  assert.equal(await page.eval(`document.querySelector('[data-review-word="harbour"]').dataset.reviewState`), 'due');
  await page.eval(`document.getElementById('notebook-due').click()`);
  assert.equal(await page.eval(`document.getElementById('recall-dialog').open`), true);
  await pause(500);
  await page.eval(`(() => { const input=document.getElementById('recall-answer'); input.value='harbour'; input.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await pause(1500);
  await page.eval(`document.getElementById('recall-skip').click()`);
  await pause(300);
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook'))[0].reviewIntervalDays`), 1);
  await page.eval(`document.getElementById('nav-notebook').click()`);
  assert.equal(await page.eval(`document.getElementById('notebook-due').disabled`), true);
  assert.match(await page.eval(`document.getElementById('notebook-review-note').textContent`), /下次複習/);
  assert.equal(await page.eval(`document.querySelector('[data-review-word="harbour"]').dataset.reviewState`), 'scheduled');
  await page.screenshot({path:'.taste-skill/check-e2e/learning-notebook.jpg',fullPage:true});
  await page.setViewport({width:390,height:844,mobile:true});
  await pause(200);
  assert.equal(await page.eval(`document.documentElement.scrollWidth <= 390`), true);
  await page.screenshot({path:'.taste-skill/check-e2e/learning-notebook-mobile.jpg',fullPage:true});
  await page.eval(`document.querySelector('[data-edit-note="harbour"]').click()`);
  assert.equal(await page.eval(`document.getElementById('translation-dialog').open`), true);
  await page.screenshot({path:'.taste-skill/check-e2e/translation-dialog-mobile.jpg',fullPage:true});
  await page.eval(`document.getElementById('translation-cancel').click()`);
  await page.eval(`(() => { window.confirm=()=>false; document.querySelector('[data-remove-note="harbour"]').click(); })()`);
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook')).length`), 1);
  await page.eval(`(() => { window.confirm=()=>true; document.querySelector('[data-remove-note="harbour"]').focus(); })()`);
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key:'Enter', code:'Enter', windowsVirtualKeyCode:13, ...(type === 'keyDown' ? { text:'\r' } : {}) });
  assert.equal(await page.eval(`document.activeElement.id`), 'notebook-undo');
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook')).length`), 0);
  const remaining = await page.eval(`new Promise((resolve,reject)=>{ const open=indexedDB.open('lingtype-data'); open.onsuccess=()=>{const r=open.result.transaction('values').objectStore('values').get('lingtype-custom-lessons'); r.onsuccess=()=>{open.result.close(); resolve(r.result)}; r.onerror=()=>reject(r.error)}; open.onerror=()=>reject(open.error) })`);
  assert.equal(JSON.parse(remaining)[0].words[0][0], 'harbour');
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key:'Enter', code:'Enter', windowsVirtualKeyCode:13, ...(type === 'keyDown' ? { text:'\r' } : {}) });
  assert.equal(await page.eval(`document.activeElement.dataset.removeNote`), 'harbour');
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook'))[0].word`), 'harbour');
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook'))[0].reviewIntervalDays`), 1);
  await page.eval(`(() => { document.querySelector('[data-remove-note="harbour"]').click(); (location.hash = 'practice'); const s=document.getElementById('lesson'); s.value=[...s.options].find(o=>o.textContent==='Example').value; s.dispatchEvent(new Event('change')); document.getElementById('finish-now').click(); })()`);
  const count = await page.eval(`document.querySelectorAll('#review-text .pick[tabindex="0"]').length`);
  assert.equal(count, 1);
  assert.equal(await page.eval(`document.querySelector('#review-text [data-pick="harbour"]').getAttribute('aria-pressed')`), 'false');
  await page.eval(`document.querySelector('#review-text [data-pick="harbour"]').click()`);
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook'))[0].word`), 'harbour');
  await page.eval(`(() => { window.confirm=()=>false; document.querySelector('#review-text [data-pick="harbour"]').click(); })()`);
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('lingtype-notebook'))[0].word`), 'harbour');
  assert.equal(await page.eval(`document.querySelector('#review-text [data-pick="harbour"]').getAttribute('aria-pressed')`), 'true');
  await page.eval(`document.querySelector('#review-text .pick').focus()`);
  await page.send('Input.dispatchKeyEvent', {type:'keyDown', key:'ArrowRight', code:'ArrowRight', windowsVirtualKeyCode:39});
  await page.send('Input.dispatchKeyEvent', {type:'keyUp', key:'ArrowRight', code:'ArrowRight', windowsVirtualKeyCode:39});
  assert.equal(await page.eval(`document.activeElement.textContent`), 'quiet');
  assert.equal(await page.eval(`document.querySelectorAll('#review-text .pick[tabindex="0"]').length`), 1);
  // On a phone the book's contents replace the range settings.
  assert.ok(await page.eval(`document.getElementById('choose-lesson').getBoundingClientRect().height > 0`));
  assert.equal(await page.eval(`document.getElementById('passage-mode').getBoundingClientRect().height`), 0);
  await page.close();
  process.stdout.write('Sentence and word edits and review schedule passed in browser\n');
} finally { await browser.close(); }
