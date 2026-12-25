// What was read is met once more by its meaning: over the next chapter, on the result, and first of all in a review.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { pause, study } from './helpers/study.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/', shots = process.env.LINGTYPE_SHOTS;
const one = 'The farmer crossed the prairie. A cyclone lifted the wooden cottage. Dorothy hid inside the cellar.', two = 'Kansas was silent after the thunder. Her kitten slept beside the chimney.';
const words = { farmer:'農夫', prairie:'大草原', cellar:'地窖', cyclone:'龍捲風', wooden:'木造的', cottage:'小屋', crossed:'穿越', lifted:'舉起', silent:'寂靜的', thunder:'雷聲', kitten:'小貓', chimney:'煙囪', harbour:'港口', lantern:'提燈' };
const browser = await Browser.launch();
try {
  const page = await browser.newPage(); await page.setViewport({ width:1280, height:800 });
  const day = 86400000, note = (word, sentence, more = {}) => ({ word, translations:{ zh:words[word] }, sentences:[{ text:sentence, source:'' }], added:1, practiced:0, missed:0, ...more });
  const { wait, press, type, click, tap, open, centre, focus, typed, shot, text, notes, wrong } = await study(page, base, { shots, words, lesson:{ id:'own', title:'The prairie', text:`${one}\n\n${two}`, sections:[{ title:'One', text:one }, { title:'Two', text:two }] },
    store:{ 'lingtype-mood':{ scene:'house', recall:false, keys:'off', keyVolume:0, sceneVolume:0, companion:true, told:true }, 'lingtype-notebook':[note('prairie', 'The farmer crossed the prairie.')] } });
  const card = box => page.eval(box => { const node = document.querySelector(box), word = node?.querySelector('.meet-line b')?.textContent; return node?.checkVisibility() && word ? { word, choices:[...node.querySelectorAll('.meet-choices button span')].map(one => one.textContent) } : null; }, box);
  const coins = () => page.eval(() => localStorage.getItem('lingtype-purse'));
  const right = async box => { const now = await card(box); return now.choices.indexOf(words[now.word]) + 1; };
  const chapter = async () => { await page.eval(() => { const section = document.getElementById('section-mode'); section.value = '0'; section.dispatchEvent(new Event('change')); document.getElementById('typing').focus(); }); await wait(() => /farmer/.test(document.querySelector('.current-sentence')?.textContent), 'chapter one'); };
  // Between two chapters: the word the reader kept first, its meaning among others, and the text left alone.
  await open(); await chapter(); await type(one); await wait(() => document.querySelector('#meet-float .meet-line b'), 'a word over the new chapter'); await shot('c1-between'); const paid = await coins();
  // What the cat says stands clear of the sound button, and on a phone, where the cat is under the text, it is not said over it.
  const cat = () => page.eval(() => { const said = document.getElementById('cat-says').cloneNode(); said.hidden = false; said.removeAttribute('style'); said.textContent = '連續 60 鍵沒打錯！'; document.body.append(said); const box = said.getBoundingClientRect(), sound = document.querySelector('.sound-toggle').getBoundingClientRect(), seen = said.checkVisibility(); said.remove(); return { seen, clear:!sound.width || box.bottom <= sound.top }; });
  assert.deepEqual(await cat(), { seen:true, clear:true });
  let now = await card('#meet-float'); assert.equal(now.word, 'prairie'); assert.ok(now.choices.length >= 3 && now.choices.includes('大草原')); assert.equal(await focus(), 'typing');
  await press(String(await right('#meet-float'))); let entry = (await notes())[0]; assert.equal(entry.recognised, 1); assert.equal(entry.reviewIntervalDays, undefined, 'spelling is kept apart'); assert.equal(await typed(), ''); await shot('c2-right');
  // A wrong one shows the right meaning, waits to be read, and is kept for a review.
  await wait(() => /2／/.test(document.querySelector('#meet-float .meet-head small')?.textContent), 'the second'); now = await card('#meet-float'); await press(String((await right('#meet-float')) % now.choices.length + 1)); await shot('c3-wrong');
  entry = (await notes()).find(entry => entry.word === now.word); assert.equal(entry.recognised, 0); assert.ok(entry.sentences[0].text.includes(now.word)); await pause(1500); assert.equal((await card('#meet-float')).word, now.word, 'it stays');
  await press(' '); await wait(() => /3／/.test(document.querySelector('#meet-float .meet-head small')?.textContent), 'the third'); assert.equal(await typed(), '');
  // The first letter of the chapter puts the cards away and counts.
  await type('Kan'); assert.equal(await card('#meet-float'), null); assert.equal(await typed(), 'Kan'); assert.equal(await wrong(), 0); assert.equal(await coins(), paid, 'no coins for it');
  // On the result, before speed and accuracy. Known puts away; Enter goes on whatever is left.
  await type(two.slice(3)); await wait(() => document.querySelector('#result-meet .meet-line b')?.checkVisibility(), 'words on the result'); await shot('c4-result');
  assert.ok(await page.eval(() => document.getElementById('result-meet').getBoundingClientRect().top < document.querySelector('#result .stats').getBoundingClientRect().top && document.querySelector('#result .result-actions').getBoundingClientRect().bottom <= innerHeight), 'and going on is in the window');
  now = await card('#result-meet'); await press('0'); assert.deepEqual(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-known'))), [now.word]);
  await click(...await centre(`#result-meet .meet-choices button:nth-child(${await right('#result-meet')})`)); await wait(() => /3／/.test(document.querySelector('#result-meet .meet-head small')?.textContent), 'by a click, too'); await press(String(await right('#result-meet')));
  await wait(() => document.querySelector('#result-meet .meet-list'), 'what was met'); await shot('c5-met'); const before = (await notes()).length; await click(...await centre('#result-meet [data-meet="keep"]')); assert.equal((await notes()).length, before + 1);
  await press('Enter'); await wait(() => document.getElementById('result').hidden || !document.getElementById('lesson-chooser').hidden, 'on with Enter');
  // A review asks for the meaning of what was never recognised, and spells only what was.
  await page.eval((entries) => { localStorage.setItem('lingtype-notebook', JSON.stringify(entries)); }, [note('harbour', 'The harbour slept.'), note('lantern', 'He raised the lantern.', { recognised:1, metAt:Date.now() - 2 * day, metIntervalDays:1, metDue:Date.now() - day }), note('chimney', 'The chimney smoked.')]);
  await page.goto(new URL(`?${Math.random()}#notebook`, base).href); await wait(() => /\(3\)/.test(document.getElementById('notebook-due')?.textContent), 'three are due');
  await page.eval(() => document.getElementById('notebook-due').click()); await wait(() => document.querySelector('#meet-dialog[open] .meet-line b'), 'cards first'); await pause(300); await shot('c6-review');
  await press(String(await right('#meet-review'))); await wait(() => /2／2/.test(document.querySelector('#meet-review .meet-head small')?.textContent), 'the next'); await press('0');
  await wait(() => document.querySelector('#meet-review .meet-list'), 'the end of them'); await press('Enter'); await wait(() => document.getElementById('recall-dialog').open, 'then spelling'); assert.equal(await page.eval(() => document.querySelectorAll('.recall-list li').length), 1, 'only the one met before');
  await pause(600); await page.send('Input.insertText', { text:'lantern' }); await wait(() => /1/.test(document.getElementById('recall-title').textContent) && document.querySelector('.recall-end'), 'remembered'); await pause(700); await press('Escape'); await wait(() => !document.querySelector('dialog[open]'), 'done');
  entry = (await notes()).find(entry => entry.word === 'lantern'); assert.equal(entry.recalled, 1); assert.equal(entry.metIntervalDays, 1);
  assert.match(await text('[data-review-state="known"]'), /知道/); await shot('c7-notebook'); await page.eval(() => document.querySelector('[data-review-state="known"]~[data-known-note]').click()); assert.equal((await notes()).some(entry => entry.known), false, 'and back again');
  // Escape leaves the cards, and nothing is asked after them.
  await page.eval(() => document.getElementById('notebook-due').click()); await wait(() => document.getElementById('meet-dialog').open, 'again'); await press('Escape'); await wait(() => !document.querySelector('dialog[open]'), 'left at once');
  // A phone.
  await page.setViewport({ width:375, height:720, mobile:true }); await page.send('Emulation.setTouchEmulationEnabled', { enabled:true }); await page.eval(() => { localStorage.setItem('lingtype-last-practice', JSON.stringify({ id:'own', mode:'article', section:'0', passage:'full' })); localStorage.removeItem('lingtype-progress'); localStorage.setItem('lingtype-notebook', '[]'); });
  await open(); await chapter(); await type(one); await wait(() => document.querySelector('#meet-float .meet-line b'), 'on a phone'); await shot('c8-phone');
  assert.ok(await page.eval(() => { const box = document.getElementById('meet-float').getBoundingClientRect(), line = document.querySelector('.current-sentence').getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && box.top > line.bottom; }), 'under the first sentence');
  await tap(...await centre(`#meet-float .meet-choices button:nth-child(${await right('#meet-float')})`)); await wait(() => /2／/.test(document.querySelector('#meet-float .meet-head small')?.textContent), 'by a tap'); assert.equal(await focus(), 'typing');
  await tap(...await centre('#meet-float [data-meet="skip"]')); assert.equal(await card('#meet-float'), null); await type(two); await wait(() => document.querySelector('#result-meet .meet-line b')?.checkVisibility(), 'the result on a phone'); await shot('c9-phone-result');
  // A long last sentence, a night that lights its words, and a new chapter that begins with a figure: the figures are for the text, its
  // first line can be read above the cards, and no light tells the answer.
  const long = `The farmer crossed the prairie. ${'Far away the wind went over the hills and '.repeat(4)}the kitten slept beside the chimney.`, figure = `1 lantern burned in the harbour. ${'The road went on between the hills. '.repeat(6)}`.trim();
  await page.goto(new URL('style.css', base).href);
  await page.eval(async (one, two) => { await new Promise((done, fail) => { const gone = indexedDB.deleteDatabase('lingtype-data'); gone.onsuccess = done; gone.onerror = fail; }); const own = { id:'own', custom:true, title:'The prairie', translations:{}, words:[] }; own.text = `${one}\n\n${two}`; own.sections = [{ title:'One', text:one }, { title:'Two', text:two }]; localStorage.setItem('lingtype-custom-lessons', JSON.stringify([own])); localStorage.setItem('lingtype-last-practice', JSON.stringify({ id:'own', mode:'article', section:'0', passage:'full' }));
    for (const key of ['progress', 'known', 'notebook', 'reading']) localStorage.removeItem(`lingtype-${key}`); localStorage.setItem('lingtype-mood', JSON.stringify({ ...JSON.parse(localStorage.getItem('lingtype-mood')), recall:true })); }, long, figure);
  await open(); await chapter(); await wait(() => document.querySelector('.current-sentence .target'), 'a word to light'); await type(long); await wait(() => document.querySelector('#meet-float .meet-line b'), 'cards over a figure'); await shot('c10-figure');
  assert.equal((await cat()).seen, false);
  assert.equal(await page.eval(() => document.getElementById('house-label').checkVisibility()), false, 'the light keeps quiet'); assert.equal(await page.eval(() => document.querySelectorAll('#meet-float .meet-choices kbd').length), 0);
  await wait(() => { const caret = document.querySelector('.current-sentence .cursor').getBoundingClientRect(); return caret.top > 0 && caret.bottom < document.getElementById('meet-float').getBoundingClientRect().top; }, 'the first line above the cards');
  const language = async code => page.eval(code => { const select = document.getElementById('language'); select.value = code; select.dispatchEvent(new Event('change', { bubbles:true })); document.getElementById('typing').focus({ preventScroll:true }); }, code);
  await language('ja'); await wait(() => /単語/.test(document.querySelector('#meet-float .meet-head')?.textContent), 'in the language of the page'); await language('zh'); await wait(() => /這個字/.test(document.querySelector('#meet-float .meet-head')?.textContent), 'and back');
  await type('1 lan'); assert.equal(await typed(), '1 lan'); assert.equal(await wrong(), 0); assert.equal(await card('#meet-float'), null);
  assert.ok(await page.eval(() => document.documentElement.scrollWidth <= 375)); assert.deepEqual(page.consoleErrors, []);
  console.log('meet-browser: ok');
} finally { await browser.close(); }
