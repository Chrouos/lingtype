import test from 'node:test';
import assert from 'node:assert/strict';
import { createEchoes, gap, hint, judge, targetWords, thingFor } from '../site/recall.mjs';
import { usefulness } from '../site/useful.mjs';

test('a sentence offers words worth remembering, those the house can show first, and no names', () => {
  const words = targetWords('Filby and the others watched the fire with recondite expressions.');
  assert.deepEqual(words.slice(0, 2).sort(), ['fire', 'recondite']); assert.equal(words[2], 'expressions');
  assert.ok(!words.includes('filby') && !words.includes('with'));
  assert.ok(!targetWords('The recondite fire.', { skip:new Set(['fire']) }).includes('fire'));
});

test('useful words are neither the commonest nor the rarest', () => {
  for (const word of ['running', 'country', 'said', 'children', 'goes', 'looked']) assert.equal(usefulness(word), -1, word);
  for (const word of ['cyclone', 'cellar', 'shining', 'injured', 'gowns', 'eagerly']) assert.ok(usefulness(word) > 0, word);
  for (const word of ['recondite', 'dorothy', 'sherlock', 'constructor']) assert.equal(usefulness(word), 0, word);
  const oz = 'Dorothy ran running through the country when the cyclone whirled over the cottage and the farthingale.';
  assert.deepEqual(targetWords(oz, { title:'The Wonderful Wizard of Oz' }).filter(word => ['running', 'country', 'dorothy', 'farthingale'].includes(word)), []);
  assert.equal(targetWords('A farthingale is worn beneath the gown.')[0], 'gown', 'what is met again comes before what is rare');
  assert.ok(targetWords(oz).includes('farthingale'), 'in a book of one\'s own what is not counted may still be the subject of it');
});

test('people belong to The Time Machine only', () => {
  assert.equal(thingFor('argumentative', 'The Time Machine'), 'filby');
  assert.equal(thingFor('argumentative', 'Alice'), null);
  assert.equal(thingFor('constructor', 'Alice'), null);
});

test('the missing word is cut out as a whole word', () => {
  assert.deepEqual(gap('The firefly saw the fire.', 'fire'), ['The firefly saw the ', '.']);
  assert.equal(gap('The firefly.', 'fire'), null);
});

test('an answer is right, nearly right or wrong, and help grows to the whole word', () => {
  assert.equal(judge(' Paradox ', 'paradox'), 'right');
  assert.equal(judge('paradx', 'paradox'), 'near');
  assert.equal(judge('geometry', 'paradox'), 'wrong');
  assert.equal(judge('pa', 'paradox'), 'wrong');
  assert.deepEqual([0, 1, 2].map(level => hint('paradox', level)), ['', 'p', 'paradox']);
});

test('a word comes back only after other sentences, and questions keep their distance', () => {
  const echoes = createEchoes(), asked = [];
  for (let i = 0; i < 12; i++) { echoes.met({ word:`w${i}` }); const item = echoes.passed(); if (item) asked.push([i, item.word]); }
  assert.ok(asked.length >= 3);
  for (const [i, word] of asked) assert.ok(i - Number(word.slice(1)) >= 2, `${word} at ${i}`);
  for (let k = 1; k < asked.length; k++) assert.ok(asked[k][0] - asked[k - 1][0] >= 3);
});

test('a word that needed help is asked once more the same night, and due words get their turn', () => {
  const echoes = createEchoes({ reviews:[{ word:'old' }] }), asked = [];
  echoes.met({ word:'new' });
  for (let i = 0; i < 20; i++) { const item = echoes.passed(); if (item) { asked.push(item.word); echoes.answered(item, item.word === 'new'); } }
  assert.deepEqual(asked.sort(), ['new', 'new', 'old']);
});

test('the words asked for in the first chapter of The Time Machine are explained in every language', async () => {
  const { readFileSync } = await import('node:fs');
  const { splitSentences } = await import('../site/data.mjs'), { glossed } = await import('../site/glossary.mjs');
  const { title, sections } = JSON.parse(readFileSync(new URL('../library/time-machine.json', import.meta.url))).lesson, asked = new Set();
  for (const sentence of splitSentences(sections[0].text)) {
    const [word] = targetWords(sentence.trim(), { title, skip:asked });
    if (sentence.trim().split(/\s+/).length > 4 && word) asked.add(word);
  }
  assert.ok(asked.size > 60);
  assert.deepEqual([...asked].filter(word => !['zh', 'ja', 'ko'].every(code => glossed(title, word, code))), []);
  assert.equal(glossed('Another book', 'radiance', 'zh'), '');
});

test('a word used twice in a sentence is not asked for, and either apostrophe is accepted', () => {
  assert.ok(!targetWords('The lamp beside the other lamp went out.').includes('lamp'));
  assert.equal(judge('don’t', "don't"), 'right');
});

test('a question that could not be put comes at the next sentence', () => {
  const echoes = createEchoes(); echoes.met({ word:'late' });
  let item; while (!item) item = echoes.passed();
  echoes.back(item);
  assert.equal(echoes.passed().word, 'late');
});
