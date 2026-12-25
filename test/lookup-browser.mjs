// Any word on the page can be clicked, tapped or asked for by key, and kept, without losing the place in the text.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { pause, study } from './helpers/study.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.LINGTYPE_SHOTS;
const body = 'The farmer looked up at the gray prairie before the storm. His dog waited beside the cellar door. They went down together, and nobody spoke.';
const words = { farmer:'農夫', prairie:'大草原', cellar:'地窖', gray:'灰色的', 'looked up':'抬頭看', beside:'在旁邊', together:'一起' };
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:800 });
  const { wait, press, type, at, click, mouse, tap, open, centre, focus, typed, shot, text, notes, wrong } = await study(page, base, { shots, words, lesson:{ id:'own', title:'The prairie', text:body }, store:{ 'lingtype-mood':{ scene:'house', recall:false, keys:'off', keyVolume:0, sceneVolume:0, companion:true, told:true } } });
  const card = () => page.eval(() => { const node = document.getElementById('word-card'); if (!node || node.hidden) return null; const box = node.getBoundingClientRect(); return { word:node.querySelector('b').textContent, meaning:node.querySelector('.word-card-meaning').textContent, left:box.left, right:box.right, top:box.top, bottom:box.bottom }; });
  const shows = (word, meaning) => wait((word, meaning) => { const node = document.getElementById('word-card'); return node && !node.hidden && node.querySelector('b').textContent === word && node.querySelector('.word-card-meaning').textContent === meaning; }, `${word}: ${meaning}`, word, meaning);
  await open(); await type('The far');
  // A word far ahead of the caret, and one behind it. The place and the focus stay, and nothing is a mistake.
  let spot = await at('cellar'); await click(spot.x, spot.y); await shows('cellar', '地窖'); let box = await card(); assert.ok(box.top >= spot.y && box.top < spot.y + 40 && box.left <= spot.right && box.right >= spot.left, 'beside its word'); await shot('b1-card');
  assert.equal(await typed(), 'The far'); assert.equal(await focus(), 'typing'); assert.equal(await wrong(), 0);
  // Kept with its sentence and its book, by a click.
  await click(...await centre('[data-word-act="keep"]')); let kept = (await notes())[0]; assert.equal(kept.word, 'cellar'); assert.equal(kept.translations.zh, '地窖'); assert.deepEqual(kept.sentences, [{ text:'His dog waited beside the cellar door.', source:'The prairie' }]);
  assert.match(await text('.word-card-keep'), /已收進/); assert.equal((await card())?.word, 'cellar', 'it stays to be read'); assert.equal(await focus(), 'typing'); await shot('b2-kept');
  // Typing puts the card away and goes on.
  await type('mer '); assert.equal(await card(), null); assert.equal(await typed(), 'The farmer ');
  // By key: the word at the caret, the next, the one before, Enter to keep, Escape to close and not to stop reading.
  const held = key => press(key, { modifiers:8 }); await held('ArrowDown'); await shows('looked', '查不到意思'); await held('ArrowLeft'); await shows('farmer', '農夫'); await press('ArrowRight'); assert.equal((await card()).word, 'farmer', 'the bare arrows are for something else'); await press('Enter'); assert.equal((await notes()).length, 2); assert.match(await text('#reader-said'), /單字本|農夫/);
  await press('Escape'); assert.equal(await card(), null); assert.equal(await page.eval(() => document.getElementById('result').hidden), true); assert.equal(await typed(), 'The farmer '); assert.equal(await focus(), 'typing');
  // Between the words is no word, and a click elsewhere closes it.
  spot = await at('prairie'); await click(spot.x, spot.y); await shows('prairie', '大草原'); await click(spot.x, spot.y + 260); assert.equal(await card(), null);
  // Two words drawn over are kept as one.
  const from = await at('looked'), to = await at('up'); await mouse('mousePressed', from.left + 1, from.y); for (let i = 1; i < 6; i++) await mouse('mouseMoved', from.left + (to.right - from.left) * i / 5 - 1, from.y); await mouse('mouseReleased', to.right - 1, to.y);
  await shows('looked up', '抬頭看'); await pause(500); assert.equal((await card()).word, 'looked up'); assert.equal(await page.eval(() => getSelection().toString()), 'looked up', 'the selection stays'); await shot('b3-phrase');
  await click(...await centre('[data-word-act="keep"]')); assert.equal((await notes()).at(-1).word, 'looked up'); await press('l'); assert.equal(await focus(), 'typing', 'the next key goes back to the text'); if (await typed() === 'The farmer ') await press('l'); assert.equal(await card(), null);
  assert.match(await typed(), /^The farmer l$/); assert.equal(await wrong(), 0);
  // While an input method composes, the keys are its own.
  await page.send('Input.imeSetComposition', { text:'ㄋ', selectionStart:1, selectionEnd:1 }); await held('ArrowDown'); assert.equal(await card(), null); await page.send('Input.imeSetComposition', { text:'', selectionStart:0, selectionEnd:0 }); 
  // The notebook shows the phrase, and it is asked for from memory like any word.
  await page.eval(() => { location.hash = '#notebook'; }); await wait(() => document.querySelector('[data-review-word="looked up"]')?.checkVisibility(), 'the notebook'); await shot('b4-notebook');
  // A phone: a tap, large enough buttons, the card inside the window, the keyboard not shut.
  await page.setViewport({ width:375, height:720, mobile:true }); await page.send('Emulation.setTouchEmulationEnabled', { enabled:true }); await open(); await type('The ');
  await page.eval(() => { window.blurred = 0; document.getElementById('typing').addEventListener('blur', () => window.blurred++); });
  for (const word of ['together', 'beside', 'gray']) { spot = await at(word); await tap(spot.x, spot.y); await shows(word, words[word]); box = await card(); assert.ok(box.left >= 0 && box.right <= 375 && box.bottom <= 720, `${word}: in the window`); }
  assert.equal(await page.eval(() => window.blurred), 0); assert.ok(await page.eval(() => [...document.querySelectorAll('#word-card button')].filter(node => node.checkVisibility()).every(node => node.getBoundingClientRect().height >= 44))); await shot('b5-phone');
  await tap(...await centre('[data-word-act="keep"]')); await wait(() => JSON.parse(localStorage.getItem('lingtype-notebook')).some(entry => entry.word === 'gray'), 'kept by a tap'); assert.equal(await page.eval(() => window.blurred), 0);
  // Over the keyboard of a small phone there is little room: the card is neither under the head of the page nor under the keys.
  await page.setViewport({ width:375, height:340, mobile:true }); await open(); await type('The farmer looked up at the gray prairie before the storm. His ');
  for (const down of [60, 120]) {
    await page.eval(down => scrollTo(0, down), down); await pause(150); spot = await at('cellar'); await tap(spot.x, spot.y); await shows('cellar', '地窖'); await pause(200);
    box = await card(); const head = await page.eval(() => document.querySelector('.workspace-head').getBoundingClientRect().bottom), held = (await at('cellar')).y;
    assert.ok(box.top >= head && box.bottom <= 340 && held > head, `the card from ${box.top} to ${box.bottom}, its word at ${held}, the head to ${head}`);
  }
  assert.ok(await page.eval(() => document.documentElement.scrollWidth <= 375)); assert.deepEqual(page.consoleErrors, []);
  console.log('lookup-browser: ok');
} finally { await browser.close(); }
