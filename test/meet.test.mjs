import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choicesFor, kindOf, meaningsMeet, wordsToMeet } from '../site/meet.mjs';
import { glossedWords } from '../site/glossary.mjs';
import { lessons } from '../site/data.mjs';
import { addWord, dueWords, mayMeet, nextReviewTime, notebookLesson, readKnown, readNotebook, recordMeeting, recordRecall, saveKnown, setKnown, toRecognise, validKnown } from '../site/notebook.mjs';
import { readBackup } from '../site/backup.mjs';

const DAY = 86400000, rows = [...lessons.flatMap(item => item.words), ...glossedWords()], codes = ['zh', 'ja', 'ko'];
const pool = code => rows.map(row => ({ word:row[0], meaning:row[codes.indexOf(code) + 1], kind:kindOf(row[0], row[codes.indexOf(code) + 1], code, row) })), bare = text => text.replace(/ ?[（(].*[)）]$/, '');

test('meanings written with the same signs are never offered together', () => {
  assert.equal(meaningsMeet('承認', '認為', 'zh'), true); assert.equal(meaningsMeet('奇特的', '明亮的', 'zh'), false); assert.equal(meaningsMeet('草原（大片）', '大草原', 'zh'), true);
  assert.equal(meaningsMeet('光る', '日光', 'ja'), true); assert.equal(meaningsMeet('輝いた', '驚いた', 'ja'), false); assert.equal(meaningsMeet('이론', '이론적', 'ko'), true); assert.equal(meaningsMeet('반짝였다', '무너졌다', 'ko'), false);
});
test('every glossed word has one right meaning among three or four, in each language', () => {
  for (const code of codes) for (const { word, meaning } of pool(code)) {
    const quiz = choicesFor(word, meaning, pool(code), code); assert.ok(quiz, `${code} ${word}`);
    assert.ok(quiz.choices.length >= 3 && quiz.choices.length <= 4); assert.equal(quiz.choices[quiz.answer], bare(meaning)); assert.ok(quiz.choices.every(one => !/[()（）]/.test(one)), `a note would tell: ${quiz.choices}`); assert.equal(new Set(quiz.choices).size, quiz.choices.length);
    quiz.choices.forEach((one, i) => quiz.choices.forEach((two, j) => { if (i < j) assert.equal(meaningsMeet(one, two, code), false, `${code} ${word}: ${one} / ${two}`); }));
  }
});
test('wrong choices are the same sort of word as the right one', () => {
  for (const [word, code, kind] of [['frozen', 'zh', 'like'], ['pond', 'zh', 'thing'], ['ocean', 'ko', 'thing'], ['starve', 'ja', 'do'], ['frowned', 'ko', 'did'], ['politely', 'ja', 'how'], ['servant', 'ko', 'thing'], ['regarded', 'zh', 'do'], ['charred', 'ja', 'did']])
    assert.equal(pool(code).find(one => one.word === word).kind, kind, word);
  // A meaning that came from a dictionary is told by its own form.
  assert.deepEqual([kindOf('gloomy', '陰暗的', 'zh'), kindOf('walked', '歩いた', 'ja'), kindOf('walk', '걷다', 'ko'), kindOf('attic', '다락', 'ko'), kindOf('attic', '屋根裏', 'ja')], ['like', 'did', 'do', 'thing', 'thing']);
  let same = 0, all = 0; for (const code of codes) for (const { word, meaning, kind } of pool(code)) { const { choices, answer } = choicesFor(word, meaning, pool(code), code); choices.forEach((one, i) => { if (i !== answer) { all++; same += Number(pool(code).some(other => bare(other.meaning) === one && (other.kind === kind || [other.kind, kind].every(sort => ['do', 'did'].includes(sort))))); } }); }
  assert.ok(same / all > .97, `${same} of ${all}`);
});
test('near synonyms, other known meanings and English are left out; too few choices make no question', () => {
  const few = [{ word:'murmured', meaning:'低語' }, { word:'cellar', meaning:'地窖' }, { word:'prairie', meaning:'草原' }, { word:'barn', meaning:'barn' }, { word:'candle', meaning:'蠟燭' }];
  for (let i = 0; i < 20; i++) assert.deepEqual(choicesFor('whispered', '悄悄說', few, 'zh').choices.toSorted(), ['地窖', '悄悄說', '草原', '蠟燭'].toSorted());
  assert.equal(choicesFor('whispered', '悄悄說', few, 'zh', { known:['地下的'] }).choices.includes('地窖'), false);
  assert.equal(choicesFor('whispered', '悄悄說', few.slice(0, 2), 'zh'), null); assert.equal(choicesFor('whispered', 'whispered', few, 'zh'), null);
});
test('words the reader kept come first, and those put away do not come', () => {
  const lines = ['The farmer crossed the prairie slowly.', 'A cyclone lifted the wooden cottage.'];
  assert.equal(wordsToMeet(lines, { kept:['prairie'] })[0].word, 'prairie'); assert.equal(wordsToMeet(lines, { kept:['prairie'] })[0].sentence, lines[0]);
  assert.ok(!wordsToMeet(lines, { skip:word => word === 'cyclone' }).some(one => one.word === 'cyclone')); assert.deepEqual(wordsToMeet([]), []);
});
test('recognising a word has its own days, apart from spelling it, and one evening counts once', () => {
  const start = 1e12; let entries = addWord([], { word:'harbour' }, start), now = start; assert.equal(toRecognise(entries[0]), true); assert.equal(dueWords(entries, now).length, 1);
  for (const days of [1, 3, 7]) {
    entries = recordMeeting(entries, 'harbour', true, now); assert.equal(entries[0].metDue, now + days * DAY); assert.deepEqual(recordMeeting(entries, 'harbour', true, now + 60000), entries); assert.equal(mayMeet(entries[0], now + 60000), false);
    now = entries[0].metDue;
  }
  assert.equal(entries[0].reviewIntervalDays, undefined); assert.equal(entries[0].recalled || 0, 0, 'spelling is not touched');
  // Spelled another day than it was recognised on.
  const met = recordMeeting(addWord([], { word:'harbour' }, start), 'harbour', true, start); assert.equal(dueWords(met, start + 1000).length, 0); assert.equal(nextReviewTime(met, start), start + DAY / 2); assert.equal(dueWords(met, start + DAY).length, 1); assert.equal(toRecognise(met[0]), false);
  const missed = recordMeeting(met, 'harbour', false, start + DAY); assert.equal(toRecognise(missed[0]), true); assert.equal(dueWords(missed, start + 2 * DAY).length, 1); assert.equal(recordMeeting(missed, 'harbour', true, start + 2 * DAY)[0].metIntervalDays, 1);
  assert.equal(recordRecall(met, 'harbour', false, start + DAY)[0].metIntervalDays, 1, 'nor recognising by spelling');
});
test('a word put away as known is not reviewed or practised, and comes back whole', () => {
  let entries = addWord(addWord([], { word:'harbour', sentence:'The harbour slept.' }, 1), { word:'cellar' }, 2); const before = entries[0];
  entries = setKnown(entries, 'harbour', true); assert.deepEqual(dueWords(entries).map(entry => entry.word), ['cellar']); assert.deepEqual(notebookLesson(entries, 'N').words.map(row => row[0]), ['cellar']); assert.equal(nextReviewTime(entries.slice(0, 1)), null);
  assert.deepEqual(setKnown(entries, 'harbour', false)[0], before);
});
test('known words are kept, limited and backed up; older backups and notebooks still load', () => {
  const data = {}, storage = { getItem:key => data[key] ?? null, setItem:(key, value) => { data[key] = value; } };
  assert.equal(readKnown(storage).size, 0); saveKnown(storage, new Set(['harbour'])); assert.deepEqual([...readKnown(storage)], ['harbour']); saveKnown(storage, Array.from({ length:4000 }, (_, i) => `w${i}`)); assert.equal(readKnown(storage).size, 3000);
  assert.equal(validKnown(['a', 1]), false); const backup = values => JSON.stringify({ format:'lingtype-backup', version:1, data:values });
  assert.ok(readBackup(backup({ 'lingtype-known':'["harbour"]' }))); assert.throws(() => readBackup(backup({ 'lingtype-known':'{}' }))); assert.throws(() => readBackup(backup({ 'lingtype-known':'[1]' }))); assert.ok(readBackup(backup({ 'lingtype-notebook':'[]' })));
  data['lingtype-notebook'] = JSON.stringify([{ word:'harbour', sentences:[], translations:{}, metDue:'soon', recognised:-1 }]); const [entry] = readNotebook(storage); assert.equal(entry.metDue, undefined); assert.equal(toRecognise(entry), true);
});
