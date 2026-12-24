import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentenceAt, advanceSentenceInput, createSentenceInput, alignedTranslations, passageTranslations, separatorPositions, keyFor, MISSED } from '../site/sentences.mjs';
import { articleResult, typedCounts, sessionStats } from '../site/typing.mjs';

test('prepared sentence input preserves separator behaviour across edits', () => {
  const sentences = ['One.\n\n', 'Two. ', 'Three.'];
  const advance = createSentenceInput(sentences);
  assert.equal(advance('One.', 'One. '), 'One.\n\n');
  assert.equal(advance('One.\n\n', 'One.\n\nT'), 'One.\n\nT');
  assert.equal(advance('One.\n\n', 'One.\n'), 'One.');
  assert.equal(advance('One.', 'One.T'), `One.${MISSED}\nT`);
});

test('the space after a sentence is typed, and one space covers a paragraph break', () => {
  const sentences = ['The city was quiet. ', 'A gentle breeze.\n\n', 'Rain fell.'];
  const done = advanceSentenceInput(sentences, 'The city was quie', 'The city was quiet.');
  assert.equal(done, 'The city was quiet.');
  assert.equal(sentenceAt(sentences, done.length).text, 'The city was quiet.');
  const spaced = advanceSentenceInput(sentences, done, done + ' ');
  assert.equal(spaced, 'The city was quiet. ');
  assert.equal(sentenceAt(sentences, spaced.length).text, 'A gentle breeze.');
  const paragraph = advanceSentenceInput(sentences, spaced + 'A gentle breeze.', spaced + 'A gentle breeze. ');
  assert.equal(paragraph, 'The city was quiet. A gentle breeze.\n\n');
  assert.equal(advanceSentenceInput(sentences, paragraph, paragraph.slice(0, -1)), 'The city was quiet. A gentle breeze.');
});

test('a skipped space counts as one mistake without shifting the rest', () => {
  const sentences = ['Hi. ', 'Bye.'];
  const typed = advanceSentenceInput(sentences, 'Hi.', 'Hi.B');
  assert.equal(typed, `Hi.${MISSED}B`);
  const ignored = separatorPositions(sentences);
  assert.equal(sessionStats(typedCounts('Hi. Bye.', typed, ignored), 60000).accuracy, 80);
  assert.equal(articleResult('Hi. Bye.', 'Hi. Bye.', 60000, ignored).accuracy, 100);
});

test('translations align by sentence only when the counts match', () => {
  const sentences = ['First. ', 'Second.'];
  assert.deepEqual(alignedTranslations(sentences, '第一句。第二句。', 'zh'), ['第一句。', '第二句。']);
  assert.equal(alignedTranslations(sentences, '只有一句。', 'zh'), null);
});

test('a selected passage uses its own corresponding translation', () => {
  const full = ['First. ', 'Second.'];
  assert.deepEqual(passageTranslations(full, ['Second.'], '第一句。第二句。', 'zh'), ['第二句。']);
  assert.equal(passageTranslations(['Same. ', 'Same.'], ['Same.'], '一。二。', 'zh'), null);
});

test('a long separator counts as a single typed character', () => {
  const sentences = ['Hi.\n\n', 'Bye.'];
  const ignored = separatorPositions(sentences);
  assert.deepEqual([...ignored], [4]);
  assert.equal(articleResult('Hi.\n\nBye.', 'Hi.\n\nBye.', 60000, ignored).wpm, 1.6);
});

test('typographic punctuation becomes what a keyboard types', async () => {
  const { typeable } = await import('../site/sentences.mjs');
  assert.equal(typeable('\u201cDon\u2019t stop\u2014ever\u2026\u201d she said\u00a0softly.'), '"Don\'t stop-ever..." she said softly.');
  assert.equal(typeable('plain text'), 'plain text');
  assert.equal(typeable('a well\u2010known, non\u2011breaking one; it\u00b4s and it\u02bcs'), "a well-known, non-breaking one; it's and it's");
});

test('one letter left out or too many counts once, and what follows is right again', () => {
  const sentences = ['It was dark in the old house. ', 'The better letter came.'], text = sentences.join(''), advance = createSentenceInput(sentences);
  const type = keys => [...keys].reduce((value, key) => advance(value, value + key), ''), wrong = value => [...value].filter((char, i) => char !== text[i]).length;
  for (const [keys, slips] of [
    ['It was drk in the old house. The better letter came.', 1], ['It ws dark in the old house. The better letter came.', 1], ['It was dark inthe old house. The better letter came.', 1],
    ['It was dark in the old house The better letter came.', 1], ['It was dark in the old hous. The better letter came.', 1], ['It was dark in the old house. The beter leter came.', 2],
    ['It was darrk in the old house. The better letter came.', 0], ['It wwas dark in the old house. The betterr letter came.', 0],
  ]) { const value = type(keys); assert.equal(value.length, text.length, keys); assert.equal(wrong(value), slips, `${keys} -> ${JSON.stringify(value)}`); }
  assert.equal(wrong(type('It was dark in the old housee. The better letter came.')), 0, 'one too many before the full stop'); assert.equal(type('It was dark in the old house.. The better letter came.'), text);
  // Whoever notices late goes back as many letters as they typed, and is where they think they are.
  const back = 'It was drk <<<ark in the old house. The better letter came.'; assert.equal([...back].reduce((value, key) => key === '<' ? advance(value, value.slice(0, -1)) : advance(value, value + key), ''), text);
  // Several slips one after another cost those letters, and not the rest of the passage.
  assert.ok(wrong(type('It was drk inn te old huse. The better letter came.')) <= 6, 'many slips in one sentence');
  // A wrong letter, or two changed about, is only wrong where it is.
  assert.equal(wrong(type('It was dqrk in the old house. The better letter came.')), 1); assert.equal(wrong(type('It was dakr in teh old house. The better letter came.')), 4);
  assert.equal(type(text), text);
});

test('letters with accents are typed by their base letter, and what has no key is passed over', () => {
  const sentences = ['Café Cæsar paid £5½ to Zoë. ', '∎ ', 'Fin.'], text = sentences.join(''), advance = createSentenceInput(sentences), ignored = separatorPositions(sentences);
  const type = keys => [...keys].reduce((value, key) => advance(value, value + key), '');
  for (const keys of ['Cafe Csar paid 5 to Zoe. Fin.', 'Café Cæsar paid £5½ to Zoë. Fin.']) assert.equal(type(keys), text, keys);
  assert.deepEqual([articleResult(text, type('Cafe Csar paid 5 to Zoe. Fin.'), 60000, ignored).accuracy, typedCounts(text, text, ignored).total], [100, 29]);
  // Going back over a passed character reaches the letter before it; a wrong letter is still wrong.
  assert.equal(advance('Café Cæ', 'Café C'), 'Café C'); assert.equal(advance('Caf', 'Cafa'), 'Cafa');
  assert.equal(type('Caf Csar paid 5 to Zoe. Fin.').length, text.length, 'a letter left out is still brought back in step');
  assert.deepEqual(['É', 'ñ', 'ø', 'œ', '£', '½', '\u0301', 'a', '\t'].map(keyFor), ['E', 'n', 'o', '', '', '', '', 'a', ' ']);
});

test('spaces shown as one are typed as one, and a text in another script keeps its letters', () => {
  const type = (sentences, keys) => { const advance = createSentenceInput(sentences); return [...keys].reduce((value, key) => advance(value, value + key), ''); };
  assert.equal(type(['One\ttwo  three.'], 'One two three.'), 'One\ttwo  three.');
  assert.equal(separatorPositions(['Привет, мир. ', 'Да.']).size, 0);
});
