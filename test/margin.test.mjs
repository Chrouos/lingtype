import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { python } from './helpers/python.mjs';
import { cleanMarks, createMargins, fingerprint, inOrder, languageOf, placeMarks, sentencesOf, tidyNote, validMargin } from '../site/margin.mjs';
import { whereIs } from '../site/margin-page.mjs';
import { cleanWeek, createWeek, partAt, partEnded } from '../site/week.mjs';
import { createBackup, readBackup } from '../site/backup.mjs';
import words from '../site/margin-words.mjs';

const BOOK = 'b'.repeat(32), ID = '1'.repeat(32), DAY = 86400000;
const memory = () => { const data = new Map(); return { data, getItem:key => data.get(key) ?? null, setItem:(key, value) => data.set(key, String(value)) }; };
const at = (more = {}) => ({ lesson:'one', title:'One', book:BOOK, section:'0', number:0, mark:fingerprint('A hard line.'), text:'A hard line.', shown:'A hard line.', ...more });

test('a sentence has the same fingerprint here and on the server', () => {
  const texts = ['A hard line.', 'It’s a café — naïve?', ' two  spaces\nand a line ', '難しい文 🙂'];
  const out = execFileSync(python, ['-c', 'import json,sys\nfrom margin import fingerprint\nprint(json.dumps([fingerprint(one) for one in json.loads(sys.argv[1])]))', JSON.stringify(texts)], { cwd:new URL('..', import.meta.url), env:{ ...process.env, PYTHONPATH:'.deps:.' }, encoding:'utf8' });
  assert.deepEqual(texts.map(fingerprint), JSON.parse(out));
});

test('sentences keep their numbers, and marks go to the sentence and never to a wrong one', () => {
  const list = sentencesOf('One here. Two here. ***\n\nOne here. Last.\n');
  assert.deepEqual(list.map(one => one.number), [...list.keys()]);
  assert.ok(list.every(one => 'One here. Two here. ***\n\nOne here. Last.\n'.slice(one.start, one.end) === one.text));
  assert.ok(list.filter(one => /^\*+$/.test(one.text)).every(one => one.mark === ''));
  const mark = (text, number) => ({ number, mark:fingerprint(text), hard:1, like:0, count:0, notes:[] });
  const placed = placeMarks(list, [mark('Two here.', 9), mark('Two here. ***', 9), mark('One here.', 0), mark('One here.', 7), mark('Gone.', 1)]);
  assert.equal(placed.get(0).hard, 1); assert.equal(placed.size, 2, 'one of two alike with a wrong number is left out');
  assert.equal(placeMarks(list, [mark('One here.', 0), mark('One here.', 0)]).get(0).hard, 2);
});

test('answers are kept to what can be shown', () => {
  assert.deepEqual(cleanMarks(null), []);
  const [one] = cleanMarks([{ number:1, mark:'0'.repeat(8), hard:-1, like:'x', count:1, notes:[{ id:ID, author:'Ann', text:'x', language:'xx', helpful:2 }, { id:'"', author:'', text:'' }, null] }, { number:'1' }]);
  assert.deepEqual(one, { number:1, mark:'0'.repeat(8), hard:0, like:0, count:1, notes:[{ id:ID, author:'Ann', text:'x', language:'en', helpful:2, helped:false, own:false }] });
  assert.deepEqual(inOrder([{ helpful:0, language:'ko' }, { helpful:0, language:'zh' }, { helpful:1, language:'ja' }], 'zh').map(one => one.language), ['ja', 'zh', 'ko']);
  assert.deepEqual([languageOf('어려워', 'zh'), languageOf('難しい', 'zh'), languageOf('困難', 'zh'), languageOf('困難', 'ja'), languageOf('hard', 'ko')], ['ko', 'ja', 'zh', 'ja', 'en']);
  assert.equal([...tidyNote(` ${'🙂'.repeat(130)} `)].length, 120); assert.equal(tidyNote(' a \n b '), 'a b');
});

test('marks are kept, sent once in their last state, and a private book sends nothing', async () => {
  const storage = memory(), margins = createMargins(storage, { now:() => 5 * DAY }); let sent = [], status = 200;
  const send = async errand => { if (!status) throw new Error('offline'); sent.push(errand); return { status }; };
  margins.set(at({ book:null, lesson:'mine' }), 'hard', true); margins.write(at({ book:null, lesson:'mine' }), 'secret', 'en'); margins.erase(at({ book:null, lesson:'mine' }));
  assert.equal(margins.waiting(), 0); assert.equal(margins.hard().length, 1);
  margins.set(at(), 'hard', true); margins.set(at(), 'hard', false); margins.set(at(), 'hard', true); margins.set(at(), 'like', true); margins.write(at(), '我懂了', 'zh');
  assert.equal(margins.waiting(), 3);
  status = 0; assert.deepEqual(await margins.drain(send), { retry:true, sent:0 }); status = 503; await margins.drain(send); assert.equal(margins.waiting(), 3); sent = [];
  const again = createMargins(storage, { now:() => 5 * DAY }); status = 200;
  assert.equal(again.pending(at()), true); assert.deepEqual(await again.drain(send), { retry:false, sent:3 });
  assert.deepEqual(sent.map(one => [one.do, one.kind, one.on, one.note]), [['mark', 'hard', true, undefined], ['mark', 'like', true, undefined], ['note', undefined, undefined, '我懂了']]);
  assert.ok(sent.every(one => !JSON.stringify(one).includes('mine') && !('lesson' in one)));
  const { id } = again.find(at()); again.erase(at()); status = 404; sent = []; await again.drain(send); assert.deepEqual([sent[0].do, sent[0].id, again.waiting()], ['remove', id, 0]);
  assert.ok(validMargin(JSON.parse(storage.data.get('lingtype-margin'))));
});

test('a wish changed while the last one is under way is sent as well', async () => {
  const margins = createMargins(memory()), sent = []; margins.set(at(), 'hard', true);
  await margins.drain(async errand => { sent.push(errand.on); if (sent.length === 1) margins.set(at(), 'hard', false); return { status:200 }; });
  assert.deepEqual(sent, [true, false]);
});

test('a note taken back is gone from the server, however often it was rewritten offline', async () => {
  const margins = createMargins(memory()), server = new Set(); let line = true, answered = true;
  const send = async errand => { if (!line) throw new Error('offline'); const known = errand.do === 'remove' ? server.delete(errand.id) : (server.clear(), server.add(errand.id)); if (!answered) throw new Error('cut off'); return { status:known ? 200 : 404 }; };
  margins.write(at(), 'One', 'en'); await margins.drain(send); line = false; margins.write(at(), 'Two', 'en'); await margins.drain(send); margins.write(at(), 'Three', 'en'); margins.erase(at());
  assert.equal(margins.pending(at()), true); line = true; await margins.drain(send); assert.deepEqual([server.size, margins.waiting(), margins.find(at())], [0, 0, undefined]);
  // It arrived, but the answer did not.
  answered = false; margins.write(at(), 'Four', 'en'); await margins.drain(send); assert.equal(server.size, 1); line = false; answered = true; margins.write(at(), 'Five', 'en'); margins.erase(at()); line = true; await margins.drain(send); assert.equal(server.size, 0);
  // Rewritten once more, only the last one is left, and nothing is remembered of those before.
  margins.write(at(), 'Six', 'en'); margins.erase(at()); margins.write(at(), 'Seven', 'en'); await margins.drain(send); margins.write(at(), 'Eight', 'en'); await margins.drain(send); assert.deepEqual([...server], [margins.find(at()).id]); assert.equal(margins.find(at()).before, undefined);
});

test('hard sentences wait for tomorrow, and leave the list when understood', () => {
  const storage = memory(); let now = 10 * DAY; const margins = createMargins(storage, { now:() => now });
  margins.set(at({ text:'Old.', mark:fingerprint('Old.') }), 'hard', true); now += DAY; margins.set(at({ text:'Older by day.', mark:fingerprint('Older by day.') }), 'hard', true); now += DAY; margins.set(at(), 'hard', true);
  assert.deepEqual(margins.hard().map(one => one.text), ['Old.', 'Older by day.', 'A hard line.']);
  margins.learn(margins.hard()[0]); assert.equal(margins.hard().length, 2); assert.equal(margins.find(at({ text:'Old.', mark:fingerprint('Old.') })).hard, true);
  margins.forget('one'); assert.equal(margins.hard().length, 0);
  const full = createMargins({ getItem:() => null, setItem() { throw new Error('full'); } }); assert.equal(full.set(at(), 'hard', true), false); assert.equal(full.hard().length, 1);
  assert.deepEqual(createMargins({ getItem:() => '{"marks":[3]}', setItem() {} }).hard(), []);
});

test('a marked sentence is found again in its book', () => {
  const item = { text:'First one. Second one.\n\nThird one here. A hard line.', sections:[{ title:'1', text:'Nothing.' }, { title:'2', text:'First one. Second one.\n\nThird one here. A hard line.' }] };
  assert.deepEqual(whereIs(item, at({ section:'1', number:3 })), { section:'1', index:1 });
  assert.equal(whereIs(item, at({ section:'0', number:3 })), null); assert.equal(whereIs(item, at({ section:'7' })), null);
});

test('the week: its parts, what is read, and only true numbers', () => {
  const data = { week:3, bookId:BOOK, title:'<Alice>', chapter:'I', parts:[{ section:'0', index:0, words:90, until:{ section:'0', index:1 } }, { section:'0', index:2, words:90, until:{ section:'1', index:null } }], readers:[2, 'x'] };
  assert.equal(cleanWeek({ week:null }), null); assert.equal(cleanWeek({ ...data, bookId:'"' }), null); assert.equal(cleanWeek({ ...data, parts:[{ section:'0' }] }), null); assert.deepEqual(cleanWeek(data).readers, [2, 0]);
  const offsets = [{ start:0, end:10 }, { start:12, end:20 }, { start:22, end:30 }];
  assert.equal(partEnded(data, BOOK, '0', offsets, 19, 20), 0); assert.equal(partEnded(data, BOOK, '0', offsets, 20, 21), -1); assert.equal(partEnded(data, BOOK, '1', offsets, 29, 30), 1); assert.equal(partEnded(data, 'c'.repeat(32), '0', offsets, 19, 20), -1);
  assert.deepEqual([partAt(data, BOOK, '0', 1), partAt(data, BOOK, '0', 2), partAt(data, BOOK, '1', 9), partAt(data, BOOK, '2', 0)], [0, 1, 1, -1]);
  const margins = createMargins(memory()), week = createWeek({ t:(key, values = {}) => `${key}${Object.values(values).join(',')}`, visitor:ID, margins, hard:book => book.measure ? `hard${book.measure.new}` : '' });
  assert.equal(week.line(), ''); week.take(data); assert.ok(!week.text().includes('week.others')); assert.ok(week.line().includes('&lt;Alice&gt;')); assert.ok(!week.text(true).includes('week.of') && week.text(true).startsWith('<Alice>'));
  assert.equal(margins.finish(3, 0), true); assert.equal(margins.finish(3, 0), false); assert.equal(margins.waiting(), 1); assert.equal(week.next(), 1); assert.ok(week.text().includes('week.others2'));
  margins.finish(3, 1); assert.equal(week.next(), null); assert.ok(!week.text().includes('week.others')); assert.ok(week.line().includes('week.again'));
  week.take({ ...data, measure:{ sentence:9, new:7 } }); assert.ok(week.text().includes('hard7'), 'says how hard the book is');
  assert.deepEqual(margins.done(4), []);
});

test('marks travel in a backup, and older backups still load', async () => {
  const storage = memory(), margins = createMargins(storage); margins.set(at(), 'hard', true); margins.write(at(), 'x', 'en'); margins.finish(1, 0);
  const text = JSON.stringify(await createBackup(storage)); assert.ok(text.includes('lingtype-margin'));
  const read = value => readBackup(value); const back = await read(text); assert.ok(JSON.stringify(back).includes('lingtype-margin'));
  const old = JSON.parse(text); delete (old.data || old.values || old)['lingtype-margin']; assert.ok(await read(JSON.stringify(old)));
  const bad = text.replace(/\\"marks\\":\[/, '\\"marks\\":[3,'); assert.notEqual(bad, text); await assert.rejects(async () => read(bad));
});

test('each language says all of it', () => { for (const language of ['ja', 'ko']) assert.deepEqual(Object.keys(words[language]), Object.keys(words.zh)); });
