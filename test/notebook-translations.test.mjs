import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, saved, tick, open, read } from './helpers/page.mjs';

const entry = (word, added, translations = {}) => ({ word, translations, sentences:[], added, practiced:0, missed:0 });

test('an arriving meaning changes only its own word, and words that have none to be found do not hold up the rest', async () => {
  const names = Array.from({ length:12 }, (_, i) => `name${'abcdefghijkl'[i]}`), asked = []; let answer;
  saved['lingtype-notebook'] = JSON.stringify([...names.map((word, i) => entry(word, i + 1)), entry('lamp', 20, { zh:'舊的譯文', ja:'ランプ' }), entry('harbour', 21)]);
  await open('#notebook', async words => {
    asked.push(...words);
    if (words[0] === 'namea') return new Promise(resolve => { answer ??= () => resolve(['阿法']); });
    return words.map(word => word.startsWith('name') ? word : '港口');
  });
  // While the first word is still being asked for, the reader writes a meaning of another by hand.
  const event = new Event('click'); Object.defineProperty(event, 'target', { value:{ dataset:{ editNote:'lamp' }, closest:() => null } });
  elements.get('notebook-list').dispatchEvent(event);
  elements.get('translation-input').value = '我改的譯文'; elements.get('translation-form').dispatchEvent(new Event('submit', { cancelable:true }));
  answer(); await tick();
  const meaning = word => read('notebook').find(one => one.word === word).translations;
  assert.deepEqual(meaning('lamp'), { zh:'我改的譯文', ja:'ランプ' }); assert.equal(meaning('namea').zh, '阿法');
  elements.get('language').dispatchEvent(new Event('change')); await tick();
  assert.ok(asked.includes('harbour'), 'the words after the first twelve get their turn'); assert.equal(meaning('harbour').zh, '港口');
});
