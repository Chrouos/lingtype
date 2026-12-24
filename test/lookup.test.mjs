import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phraseIn, wordAt, wordsIn } from '../site/lookup.mjs';
import { addWord, notebookLesson, readNotebook, wholeWordOffset } from '../site/notebook.mjs';
import { gap } from '../site/recall.mjs';
import { wordEdit } from '../site/typing.mjs';

const line = 'He didn’t look up at the well-known house, but went on.';
const span = text => [line.indexOf(text), line.indexOf(text) + text.length], phrase = text => phraseIn(line, ...span(text))?.word;

test('a word is found by any of its letters, and from a space the next one', () => {
  assert.deepEqual(wordsIn(line).map(one => one.word), ['he', "didn't", 'look', 'up', 'at', 'the', 'well', 'known', 'house', 'but', 'went', 'on']);
  assert.equal(wordAt(line, 0).word, 'he'); assert.equal(wordAt(line, 2), null); assert.equal(wordAt(line, 2, true).word, "didn't"); assert.equal(wordAt(line, 7).word, "didn't"); assert.equal(wordAt(line, line.length, true), null);
});
test('two to five words in a row can be kept as one', () => {
  assert.equal(phrase('look up'), 'look up'); assert.equal(phrase('ook up a'), 'look up', 'nearly the words'); assert.equal(phrase('well-known'), 'well-known'); assert.equal(phrase('house'), 'house');
  assert.equal(phrase('house, but'), undefined, 'not across a comma'); assert.equal(phrase('look up at the well-known'), undefined, 'six are a sentence'); assert.equal(phrase(' '), undefined);
});
test('a phrase in the notebook is stored, practised and asked for like a word', () => {
  const entries = addWord([], { word:'look up', sentence:line, source:'T', translations:{ zh:'抬頭看' } }), back = readNotebook({ getItem:() => JSON.stringify(entries) });
  assert.equal(back[0].word, 'look up'); assert.ok(wholeWordOffset(line, 'look up') > 0); assert.deepEqual(gap('They look up.', 'look up'), ['They ', '.']);
  assert.deepEqual(notebookLesson(back, 'N').words[0], ['look up', '抬頭看', '', '']);
  let typed = ''; for (const key of 'look up') typed = wordEdit('look up', typed + key).input; assert.equal(typed, 'look up');
});
