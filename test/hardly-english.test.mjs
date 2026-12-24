import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hardlyEnglish } from '../site/sentences.mjs';

test('only a text that can hardly be typed is one to warn about', () => {
  for (const text of ['今天天氣很好，我們去公園散步。', 'これは日本語の文章です。', '오늘은 날씨가 좋습니다.', 'Привет, как дела?', '\u{1f600}\u{1f389}\u{1f680}', `${'這是一篇很長的中文文章。'.repeat(20)} Apple`]) assert.equal(hardlyEnglish(text), true, text);
  for (const text of ['Hi.', 'OK', '1 2 3', '...', '', '\ue000 \ue001', 'E = mc\u00b2 \ue000 where \u03b1 is small', 'café déjà vu', 'apple 蘋果\nbanana 香蕉', '他說 "I would like a cup of coffee" 然後就走了。', 'Hi \u{1f44b}', '\u{1d400}\u{1d401}', 'It’s “fine”…']) assert.equal(hardlyEnglish(text), false, text);
});
