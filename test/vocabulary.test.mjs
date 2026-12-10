import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeArticleWord, articleWords, practicedArticleWords, suggestWords, searchWords, nextWordFocus } from '../site/vocabulary.mjs';
import { readCustomLessons, addCustomLesson } from '../site/library.mjs';

test('arrow keys move the single word focus without leaving the text', () => {
  assert.equal(nextWordFocus(0, 3, 'ArrowRight'), 1);
  assert.equal(nextWordFocus(2, 3, 'ArrowRight'), 2);
  assert.equal(nextWordFocus(1, 3, 'Home'), 0);
  assert.equal(nextWordFocus(1, 3, 'End'), 2);
  assert.equal(nextWordFocus(1, 3, 'x'), null);
});

test('article words are unique case-insensitively and preserve contractions', () => {
  assert.deepEqual(articleWords("The garden, garden! Don't stop."), ['the', 'garden', "don't", 'stop']);
});

test('partial article practice credits only whole words, including contractions', () => {
  const text = "There, don't stop. There";
  assert.deepEqual(practicedArticleWords(text, 3), []); // 'the' is only a prefix of 'There'
  assert.deepEqual(practicedArticleWords(text, 5), ['there']);
  assert.deepEqual(practicedArticleWords(text, 10), ['there']); // 'don' is only part of "don't"
  assert.deepEqual(practicedArticleWords(text, 12), ['there', "don't"]);
  assert.deepEqual(practicedArticleWords(text, text.length), ['there', "don't", 'stop']);
});

test('suggestions exclude common words, stay bounded and search finds other article words', () => {
  const text = `the and ${Array.from({length: 25}, (_, i) => `unusual${String.fromCharCode(97+i)}`).join(' ')}`;
  assert.equal(suggestWords(text).length, 20);
  assert.ok(!suggestWords(text).includes('the'));
  assert.deepEqual(searchWords(text, 'unusualy'), ['unusualy']);
});

test('legacy custom lesson migrates and new imports do not replace it', () => {
  const legacy = { id:'custom', custom:true, title:'Old', text:'Old article', words:[] };
  const storage = { values: { 'lingtype-custom-lesson': JSON.stringify(legacy) }, getItem(k) { return this.values[k] ?? null; }, setItem(k,v) { this.values[k] = v; } };
  const existing = readCustomLessons(storage);
  const updated = addCustomLesson(existing, { id:'new', custom:true, title:'New', text:'New article', words:[] });
  assert.deepEqual(updated.map(item => item.title), ['Old', 'New']);
  assert.equal(existing.length, 1);
});

test('the article word follows the caret through contractions and separators', () => {
  const text = "Don't, stop.";
  assert.equal(activeArticleWord(text, 3), "don't");
  assert.equal(activeArticleWord(text, 5), '');
  assert.equal(activeArticleWord(text, 7), 'stop');
  assert.equal(activeArticleWord(text, text.length), '');
});
