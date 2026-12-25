// Typing with an input method, a wandering selection and an open dialog, in a real browser.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
const base = new URL('#practice', process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/').href, sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage();
  await page.goto(base);
  for (let i = 0; i < 200 && !await page.eval(() => document.getElementById('lesson-chooser')?.hidden === false); i++) await sleep(100);
  // A book of one's own, to try accents, and pasted with a tab as from a table.
  await page.eval(() => { document.getElementById('import-title').value = 'Accents'; document.getElementById('import-text').value = 'Zoe\tsaid  the café was quiet. It cost £5 then.'; document.getElementById('import-form').requestSubmit(); });
  for (let i = 0; i < 50 && !await page.eval(() => document.getElementById('choose-heading').textContent === 'Accents'); i++) await sleep(100);
  await page.eval(() => { document.getElementById('preview-start').click(); document.getElementById('typing').focus(); });
  const state = () => page.eval(() => ({ value:document.getElementById('typing').value, wrong:document.querySelectorAll('#article-text .incorrect').length, accuracy:document.getElementById('live-accuracy').textContent, hint:document.getElementById('hint').textContent, active:document.activeElement.id, result:!document.getElementById('result').hidden }));
  const compose = text => page.send('Input.imeSetComposition', { text, selectionStart:text.length, selectionEnd:text.length }), commit = text => page.send('Input.insertText', { text });
  const press = async (key, code, windowsVirtualKeyCode, more = {}) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, ...(key.length === 1 && !more.modifiers && type === 'keyDown' ? { text:key } : {}), ...more }); };
  const mistyped = () => page.eval(() => { document.dispatchEvent(new Event('visibilitychange')); return Object.values(JSON.parse(localStorage.getItem('lingtype-progress') || '{}')).flatMap(one => one.wrongWords || []); });
  await commit('Zoe ');
  assert.equal((await state()).value, 'Zoe ');

  // Zhuyin, Korean, and pinyin whose first steps are plain letters: nothing of them is typed or counted.
  for (const [steps, end] of [[['ㄘ', 'ㄘㄨ', '粗'], '粗'], [['ㅅ', '사', '산'], '산'], [['x', 'xi', "xi'a"], '下']]) {
    for (const step of steps) await compose(step);
    await commit(end); await sleep(50);
    const after = await state();
    assert.deepEqual([after.value, after.wrong, after.accuracy, after.hint], ['Zoe ', 0, '100%', '請切換成英文輸入法再繼續打'], end);
  }
  assert.deepEqual(await mistyped(), []);
  // A phone keyboard composes English a word at a time, and the base letter types the accented one.
  for (const word of ['said', 'the', 'cafe']) { for (let i = 1; i <= word.length; i++) await compose(word.slice(0, i)); assert.equal((await state()).wrong, 0, `${word} as it is composed`); await commit(word); await commit(' '); }
  let now = await state();
  assert.deepEqual([now.value, now.wrong, now.accuracy], ['Zoe said the café ', 0, '100%']); assert.notEqual(now.hint, '請切換成英文輸入法再繼續打');
  // Escape drops what is being composed and the practice goes on.
  await compose('ㄅ'); await page.eval(() => document.getElementById('typing').dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', isComposing:true, bubbles:true, cancelable:true })));
  await compose(''); now = await state();
  assert.deepEqual([now.value, now.result, now.active], ['Zoe said the café ', false, 'typing']);

  // Wherever the selection has gone, the next letter comes at the end, and Backspace takes the last one.
  const all = { modifiers:4, commands:['selectAll'] };
  await press('ArrowLeft', 'ArrowLeft', 37); await press('ArrowLeft', 'ArrowLeft', 37); await press('w', 'KeyW', 87);
  assert.equal((await state()).value, 'Zoe said the café w', 'after ArrowLeft');
  await press('Home', 'Home', 36, { commands:['moveToBeginningOfDocument'] }); await press('a', 'KeyA', 65);
  assert.equal((await state()).value, 'Zoe said the café wa', 'after Home');
  await press('a', 'KeyA', 65, all);
  assert.equal(await page.eval(() => { const field = document.getElementById('typing'); return field.value.slice(field.selectionStart, field.selectionEnd); }), 'Zoe said the café wa', 'what is selected can be copied');
  await press('s', 'KeyS', 83); assert.equal((await state()).value, 'Zoe said the café was', 'after select all');
  await press('a', 'KeyA', 65, all); await press('Backspace', 'Backspace', 8, { commands:['deleteBackward'] });
  assert.equal((await state()).value, 'Zoe said the café wa', 'Backspace after select all');
  await press('Backspace', 'Backspace', 8, { modifiers:1, commands:['deleteWordBackward'] });
  assert.equal((await state()).value, 'Zoe said the café ', 'a word is deleted as one');
  // Without a key before it, as from an on-screen keyboard.
  await page.eval(() => document.getElementById('typing').setSelectionRange(0, 0)); await commit('w');
  assert.equal((await state()).value, 'Zoe said the café w'); await page.eval(() => document.getElementById('typing').setSelectionRange(3, 3));
  await page.eval(() => document.getElementById('typing').dispatchEvent(new KeyboardEvent('keydown', { key:'Process', keyCode:229, bubbles:true })));
  await compose('a'); await compose('as'); await commit('as'); assert.equal((await state()).value, 'Zoe said the café was', 'a composition begins at the end too');
  await commit(' quiet. It cost 5'); now = await state();
  assert.deepEqual([now.value, now.wrong, now.accuracy], ['Zoe said the café was quiet. It cost £5', 0, '100%']);
  assert.deepEqual(await mistyped(), []);

  // The share window over the reader keeps its keys to itself.
  await page.eval(() => { document.getElementById('publish-workbook').click(); document.activeElement.blur(); });
  assert.equal(await page.eval(() => document.getElementById('share-dialog').open), true);
  await press('t', 'KeyT', 84); assert.equal((await state()).value, 'Zoe said the café was quiet. It cost £5', 'letters do not reach the text');
  await press('Escape', 'Escape', 27); await sleep(100); now = await state();
  assert.equal(await page.eval(() => document.getElementById('share-dialog').open), false); assert.equal(now.result, false, 'the reading goes on'); assert.equal(await page.eval(() => location.hash), '#practice');
  assert.deepEqual(page.consoleErrors, []);
} finally { await browser.close(); }
