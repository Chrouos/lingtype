import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { python } from './helpers/python.mjs';
import { readFileSync } from 'node:fs';
import { cleanMeasure, createReader, estimate, familiesIn, familyOf, levelNamed, levelOf, measure, newWords, rank, START, STEPS } from '../site/measure.mjs';
import { createBridge } from '../site/bridge.mjs';
import { leaveBook, nextOnWay } from '../site/way.mjs';
import { BANDS, judge, MADE_UP, pickWords, readVocabulary, saveVocabulary, validVocabulary } from '../site/word-check.mjs';
import { createBackup, readBackup } from '../site/backup.mjs';
import { cleanShelf } from '../site/community.mjs';
import { lessons } from '../site/data.mjs';

const book = name => JSON.parse(readFileSync(new URL(`../library/${name}.json`, import.meta.url), 'utf8')).lesson;
const PATH = ['first-tales', 'tales-from-many-lands', 'people-worth-knowing', 'short-fables', 'wizard-of-oz'], path = PATH.map(name => ({ id:name, measure:measure(book(name).text) }));
const near = (a, b, about = .11) => assert.ok(Math.abs(a - b) <= about, `${a} is not ${b}`);

test('the page and the server measure alike', () => {
  const texts = ['', 'He saw Zzyzx. “Don’t!” said Zzyzx’s café-owner; she stopped the children’s walks.', 'the quokka '.repeat(50), book('first-tales').text, book('short-fables').text, book('sherlock-holmes').text, book('mistral-7b').text];
  const theirs = JSON.parse(execFileSync(python, ['-c', 'import json,sys\nfrom measure import measure\nprint(json.dumps([measure(one) for one in json.load(sys.stdin)]))'], { cwd:new URL('..', import.meta.url), input:JSON.stringify(texts), encoding:'utf8' }));
  texts.forEach((text, i) => { const ours = measure(text); assert.equal(ours.words, theirs[i].words); near(ours.sentence, theirs[i].sentence); ours.new.forEach((n, at) => near(n, theirs[i].new[at])); });
});

test('families, names and short texts', () => {
  for (const [form, word] of [['walked', 'walk'], ['stopped', 'stop'], ['went', 'go'], ['children', 'child']]) assert.equal(rank(form), rank(word), form);
  assert.equal(rank('zzyzx'), 0); assert.equal(familyOf('Zzyzx'), 'zzyzx');
  assert.equal(newWords({ text:'A few words.' }, createReader()), null, 'nothing is said of a few lines');
});

test('levels come from the text and not from its title', () => {
  for (const item of lessons.filter(one => !one.custom && !one.notebook)) assert.ok([1, 2].includes(levelOf(item)), item.title);
  assert.deepEqual(PATH.map(name => levelOf({ title:'Whatever', text:book(name).text })), [1, 2, 2, 3, 3]);
  for (const name of ['time-machine', 'llama', 'mistral-7b']) assert.equal(levelOf({ text:book(name).text }), 5, name);
  for (const step of path) assert.equal(levelOf(step), levelOf({ text:book(step.id).text }), 'unopened, by the measure of the server');
  assert.equal(levelNamed(lessons[0].title, lessons, []), levelOf(lessons[0]), 'a game of typing in turns tells the title only'); assert.equal(levelNamed('Nowhere', lessons), 0);
  assert.equal(levelOf({ notebook:true, text:'Some words.' }), 0); assert.equal(levelOf({ title:'Nothing known' }), 0); assert.equal(levelOf({ text:'沒有英文' }), 0);
  assert.equal(levelOf({ custom:true, text:'The mitochondrion synthesises adenosine triphosphate.' }), 0, 'no few lines of one’s own are called easy'); assert.equal(levelOf({ custom:true, text:book('first-tales').text }), 1);
  const item = { text:book('first-tales').text }; assert.equal(levelOf(item), 1); item.text = book('llama').text; assert.equal(levelOf(item), 5, 'an edited text is measured anew');
});

test('new words are counted for this reader', () => {
  const tales = { text:book('first-tales').text }, plain = newWords(tales, createReader());
  near(plain, measure(tales.text).new[STEPS.indexOf(START)]);
  assert.ok(newWords(tales, createReader({ size:3000 })) < plain && newWords(tales, createReader({ size:300 })) > plain);
  const word = 'giant'; assert.ok(familyOf(word) > START, 'a word beyond the start');
  const looked = { word, sentences:[] };
  assert.ok(createReader({ words:[word] }).knows(familyOf(word)));
  assert.ok(createReader({ notebook:[{ ...looked, recalled:1 }] }).knows(familyOf(word)));
  assert.ok(!createReader({ size:4500, notebook:[looked] }).knows(familyOf(word)), 'a word being learnt is not known yet');
  const typed = Array(3).fill(familiesIn('The giants slept.'));
  assert.ok(createReader({ typed }).knows(familyOf(word)) && !createReader({ typed:typed.slice(1) }).knows(familyOf(word)));
  assert.ok(!createReader({ typed, notebook:[looked] }).knows(familyOf(word)), 'typed often, but looked up');
});

test('a book nobody has opened is estimated between the steps', () => {
  const measured = { sentence:10, new:[20, 12, 8, 6, 4, 2, 1] };
  assert.equal(estimate(measured, 300), 20); assert.equal(estimate(measured, 800), 10); assert.equal(estimate(measured, 4500), 1);
  for (const { id, measure:found } of path) near(estimate(found, 1000), newWords({ text:book(id).text }, createReader({ size:1000 })), .2);
  assert.equal(cleanMeasure({ sentence:10, new:[1] }), null); assert.equal(cleanMeasure({ sentence:0, new:measured.new }), null); assert.deepEqual(cleanMeasure(measured), measured);
  const id = 'a'.repeat(32), shelf = cleanShelf({ books:[{ id, title:'A', measure:measured }], path:[{ id, title:'A', measure:{ new:'x' } }] });
  assert.deepEqual(shelf.books[0].measure, measured); assert.equal(shelf.path[0].measure, null); assert.deepEqual(cleanShelf().path, []);
});

test('the way goes from the easiest book to Oz and never back', () => {
  const next = (steps, more) => nextOnWay(path, one => steps[one.id] || 'new', more)?.id;
  assert.equal(next({}), 'first-tales'); assert.equal(next({ 'first-tales':'begun' }), 'first-tales'); assert.equal(next({ 'first-tales':'read' }), 'tales-from-many-lands');
  assert.equal(next({ 'wizard-of-oz':'begun' }), 'wizard-of-oz', 'a reader of Oz stays there'); assert.equal(next({ 'short-fables':'read' }), 'wizard-of-oz');
  assert.equal(next({ 'wizard-of-oz':'read' }), undefined); assert.equal(next({}, { far:true }), 'wizard-of-oz');
  assert.equal(next({}, { reach:1000 }), 'first-tales'); assert.equal(next({}, { reach:4500 }), 'wizard-of-oz'); assert.equal(nextOnWay([], () => 'new'), null);
  // Somebody who opened the first book and then turns out to know far more is told of a harder one, and goes on where they were otherwise.
  assert.equal(next({ 'first-tales':'begun' }, { reach:4500 }), 'first-tales'); assert.equal(next({ 'first-tales':'begun' }, { reach:4500, ahead:true }), 'wizard-of-oz'); assert.equal(next({ 'short-fables':'begun' }, { reach:300, ahead:true }), 'short-fables');
});

test('nobody is led back to a book they have taken off their shelf', () => {
  const ids = path.map((_, i) => String(i).repeat(32)), books = path.map((book, i) => ({ ...book, id:ids[i] })), data = {}, storage = { getItem:key => data[key] ?? null, setItem(key, value) { data[key] = value; } };
  const bridge = createBridge({ get:() => null, t:key => key, storage, lessons:[], notebook:() => [], knownWords:new Set(), path:() => books, open() {}, read() {}, changed() {} });
  assert.equal(bridge.next().id, ids[0]); assert.ok(leaveBook(storage, ids[4], 'left')); assert.equal(bridge.next().id, ids[0], 'Oz was too hard: the easy ones are still there');
  leaveBook(storage, ids[0], 'left'); assert.equal(bridge.next().id, ids[1]); leaveBook(storage, ids[2], 'read'); assert.equal(bridge.next().id, ids[3], 'after the last one read to its end');
  leaveBook(storage, ids[3], 'read'); assert.equal(bridge.next(), null); assert.equal(leaveBook(storage, 'x', 'left'), false);
  const file = createBackup(storage); readBackup(JSON.stringify(file)); file.data['lingtype-left'] = '{"x":"read"}'; assert.throws(() => readBackup(JSON.stringify(file)));
  const all = ['mistral-7b', 'time-machine', 'alice', 'peter-pan'].map(name => ({ id:name, measure:measure(book(name).text) })); assert.equal(bridge.easiest([{ id:'unmeasured' }, ...all]).id, 'alice', 'not the first, but the easiest'); assert.equal(bridge.easiest([{ id:'unmeasured' }]).id, 'unmeasured'); assert.equal(bridge.easiest([]), undefined);
  data['lingtype-left'] = '['; assert.equal(bridge.next().id, ids[0]);
});

test('the word check asks for twenty words and does not believe a guess', () => {
  for (const { from, to, words } of BANDS) for (const word of words) assert.ok(rank(word) > from && rank(word) <= to, `${word} ${rank(word)}`);
  for (const word of MADE_UP) assert.equal(rank(word), 0, word);
  const asked = pickWords(); assert.equal(asked.length, 20); assert.equal(new Set(asked.map(one => one.word)).size, 20); assert.equal(asked.filter(one => one.band < 0).length, 4); assert.equal(asked[0].band, 0);
  const all = answer => judge(asked.map(one => ({ ...one, known:answer(one) })));
  assert.deepEqual(all(one => one.band >= 0), { size:4500, guessed:0 }); assert.deepEqual(all(() => false), { size:300, guessed:0 });
  assert.deepEqual(all(() => true), { size:300, guessed:4 }); assert.equal(all(one => one.band >= 0 && one.band < 3).size, 1500);
});

test('what was found is kept, and goes into a backup', () => {
  const data = {}, storage = { getItem:key => data[key] ?? null, setItem(key, value) { data[key] = value; } };
  assert.equal(readVocabulary(storage), null); assert.ok(saveVocabulary(storage, 1900, '2026-12-25')); assert.deepEqual(readVocabulary(storage), { size:1900, at:'2026-12-25' });
  const file = createBackup(storage); assert.ok(file.data['lingtype-vocabulary']); readBackup(JSON.stringify(file));
  file.data['lingtype-vocabulary'] = '{"size":9e9,"at":""}'; assert.throws(() => readBackup(JSON.stringify(file)));
  delete file.data['lingtype-vocabulary']; readBackup(JSON.stringify(file)); assert.equal(validVocabulary({ size:1.5, at:'' }), false);
  data['lingtype-vocabulary'] = '{'; assert.equal(readVocabulary(storage), null);
});

test('the words explained by hand stand in their book', async () => {
  const { glossed } = await import('../site/glossary.mjs'), tales = await import('../site/glossary-tales.mjs');
  for (const [name, list] of [['first-tales', tales.firstTales], ['tales-from-many-lands', tales.manyLands], ['people-worth-knowing', tales.worthKnowing], ['short-fables', tales.shortFables]]) {
    const { title, text } = book(name), there = new Set(text.toLowerCase().match(/[a-z]+/g)), rows = list.trim().split('\n').map(line => line.split('|'));
    assert.equal(new Set(rows.map(([word]) => word)).size, rows.length); assert.ok(rows.length > 40);
    for (const row of rows) { assert.equal(row.length, 4, row[0]); assert.ok(row.every(one => one && !/[()（）]/.test(one) && (row[0] === 'gods' || !/(?:們|たち|들)$/.test(one))), `${row}`); assert.ok(there.has(row[0]), row[0]); assert.equal(glossed(title, row[0], 'ko'), row[3]); }
  }
});
