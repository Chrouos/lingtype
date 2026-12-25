// A round for one, and what is chosen for all rounds from the text of a book.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ahead, behind, findItems, mendItems, namesIn, orderItems, ordersOf, portions, withMeaning } from '../site/picking.mjs';
import { createAlone, mostPoints } from '../site/rounds.mjs';
import { usefulness } from '../site/useful.mjs';
import { partOffsets, readingSections } from '../site/reading.mjs';
import { splitSentences } from '../site/data.mjs';
import { fingerprint, sentencesOf } from '../site/margin.mjs';
import { passOver, typedTo } from '../site/together.mjs';
import { QUEUES, QUEUE_BOOKS, queuesFrom } from '../site/queues.mjs';
import { createTableBooks } from '../site/together-books.mjs';

const CLOCK = 'The old clock had not struck for years. Nobody in the house could say why. One night it began to tick again. Ann sat up and listened to the slow sound. She was not afraid of it at all.';
const TALE = 'Sam found a small key in the garden. Then he tried it in every door of the house. But no door would open for him. At last he saw a box under the stairs.';
const text = [CLOCK, '"Who is there?"', '"I am," said Sam.', TALE, 'It rained. '.repeat(40).trim()].join('\n\n'), item = { id:'b', title:'The clock', text };
const passage = (...texts) => ({ bookId:'x', title:'T', section:'all', sentences:texts.map((text, number) => ({ text, number, mark:'00000000' })) }), split = text => passage(...splitSentences(text).map(one => one.trim()));
const library = name => JSON.parse(readFileSync(new URL(`../library/${name}.json`, import.meta.url))).lesson;

test('a book is cut into portions that can be read in some minutes, sentence by sentence as the margin counts them', () => {
  const found = portions(item, 'x', 'all'); assert.deepEqual(found.map(one => one.sentences.length).slice(0, 1), [5]);
  assert.ok(found[1].sentences[0].text === '"Who is there?"' && found[1].sentences.length > 4, 'single lines are joined to what follows'); assert.ok(found.every(one => one.sentences.length <= 11));
  assert.deepEqual(found.flatMap(one => one.sentences.map(({ number }) => number)), [...found.flatMap(one => one.sentences).keys()], 'nothing left out, nothing twice');
  assert.equal(found[0].sentences[1].mark, fingerprint('Nobody in the house could say why.')); assert.equal(text.slice(0, found[0].ends).endsWith('at all.'), true);
  // From a paragraph on, and into the next section.
  const book = { title:'B', sections:[{ title:'1', text }, { title:'2', text:CLOCK }] };
  assert.equal(ahead(book, 'x', { section:'0', index:3 })[0].sentences[0].text, 'Sam found a small key in the garden.'); assert.equal(ahead(book, 'x', { section:'0', index:3 }).at(-1).section, '1'); assert.equal(ahead(book, 'x', { section:'9', index:9 }).length > 0, true);
  const alice = library('alice'), some = ahead(alice, 'x', { section:readingSections(alice)[1].value, index:0 }); assert.equal(some.length, 8);
  for (const one of some) assert.ok(one.sentences.reduce((sum, { raw }) => sum + raw.length, 0) <= 3000 && one.sentences.length <= 12, 'what the server takes');
});
test('formulas are printed, and a line without letters is passed over', () => {
  const [one] = portions({ title:'P', text:'Let \ue000 be small. It is.\n\n* * *\n\nSo it goes on. And on.', formulas:[{ tex:'x^2' }] }, 'x', 'all');
  assert.equal(one.sentences[0].text, 'Let $x^2$ be small.'.replace(/\$/g, '$')); assert.equal(one.sentences[0].mark, fingerprint('Let \ue000 be small.')); assert.deepEqual(one.sentences.map(({ number }) => number), [0, 1, 3, 4]);
});
test('what was read last comes first, and only what was read', () => {
  assert.deepEqual(behind(item, 'x', undefined), []); assert.deepEqual(behind(item, 'x', { section:'all', at:0, read:{} }), []);
  const [near] = behind(item, 'x', { section:'all', at:4, read:{ all:[0, 3] } }, 1); assert.equal(near.sentences[0].text, 'Sam found a small key in the garden.'); assert.equal(near.sentences.length, 4);
  const all = behind(item, 'x', { section:'all', at:4, read:{ all:[0, 1, 2, 3] } }, 9), offsets = partOffsets(item.text); assert.ok(all.every(one => one.ends <= offsets[3].end)); assert.match(all.at(-1).sentences[0].text, /^The old clock/);
});
test('a sentence to be found has others of its length beside it, and no name gives it away', () => {
  const found = findItems([split(CLOCK)]); assert.equal(found.length, 2); for (const one of found) { assert.ok(one.pool.includes(one.target) && one.pool.length > 2); assert.notEqual(one.target, 3, 'Ann is only in one of them'); }
  assert.deepEqual(namesIn('Then Ann met Mr. Brown in 1865.'), ['ann', 'mr', 'brown', '1865']); assert.deepEqual(namesIn('Then I went home.'), []); assert.deepEqual(namesIn('Dorothy ran.', 'He saw Dorothy there.'), ['dorothy']); assert.deepEqual(namesIn('The dog ran.', 'He saw the dog.'), []);
  assert.deepEqual(findItems([passage('It was a very long night indeed for all of us who had to stay awake in the old house by the sea.', 'He left.', 'She stayed.')]), [], 'lengths tell them apart'); assert.deepEqual(findItems([split('One came home late. Two went out early.')]), [], 'too few');
  assert.equal(findItems([passage('The clock struck ten times.', 'The clock struck ten times.', 'Nobody came to see it.')]).length, 0, 'the same sentence twice');
});
test('neither a mark of speech nor a question gives a sentence away, and no other is nearly the same', () => {
  const one = ['The clock struck ten in the hall.', 'Nobody came to see the old man.', 'All the doors were shut again.'], asked = texts => findItems([passage(...texts)], { each:9 }).map(item => item.target);
  assert.deepEqual(asked(one), [0, 1, 2]); assert.deepEqual(asked([...one, '"Who is there in the hall?"']), [0, 1, 2], 'the only one that is said'); assert.deepEqual(asked([...one, 'Who was there in the hall?']), [0, 1, 2], 'the only question');
  assert.deepEqual(asked([...one, 'Then he took another stone and dropped it into the well.', 'Then he took another stone and dropped that into the well.']).filter(i => i > 2), []);
});
test('there is enough to mend in the easiest books too, and more for a full table', () => {
  for (const book of ['first-tales', 'short-fables', 'people-worth-knowing']) { const lesson = library(book), all = readingSections(lesson).flatMap(({ value }) => portions(lesson, 'x', value, 0, Infinity, 99));
    for (let i = 0; i + 5 <= all.length; i++) { const found = mendItems(all.slice(i, i + 5)); assert.ok(found.reduce((sum, { gaps }) => sum + gaps.length, 0) >= 8, `${book} ${i}`); for (const { p, gaps } of found) assert.ok(gaps.every(({ i:at, word }) => all[i + p].sentences[at].text.includes(word))); }
    const count = enough => mendItems(all, { most:99, enough }).reduce((sum, { gaps }) => sum + gaps.length, 0); assert.ok(count(12) > count(4)); }
});
test('the queues chosen by hand stand in the short books as they were read', () => {
  let left = 0; for (const [name, title] of [['first-tales', 'First Tales'], ['tales-from-many-lands', 'Tales from Many Lands'], ['short-fables', 'Short Fables of Aesop']]) {
    assert.ok(QUEUE_BOOKS.includes(title)); const { passages, items } = queuesFrom(library(name), 'x'); left += items.length;
    for (const { p, first, links } of items) { const four = passages[p].sentences; assert.equal(four.length, 4); assert.equal(first, 0); assert.ok(four.every((one, i) => one.number === four[0].number + i && one.mark)); links.forEach((span, i) => assert.ok(QUEUES.some(([, begins, words]) => begins === four[0].text && words[i] === four[i + 1].text.slice(...span)))); }
    assert.equal(queuesFrom(library(name), 'x', new Set(passages.map(one => one.sentences[0].mark))).items.length, 0, 'not the same ones again');
  }
  // A book may be mended or shortened; when many are gone, others have to be chosen.
  assert.ok(left >= QUEUES.length - 3, `${left} of ${QUEUES.length}`); assert.deepEqual(queuesFrom({ title:'First Tales', text:'Something else. Quite another book.' }, 'x').items, []);
});
test('what has no meaning, or the meaning of another, is not asked', async () => {
  const passages = [split(CLOCK)], items = [{ p:0, pool:[0, 1, 2], target:0 }, { p:0, pool:[0, 1, 2], target:1 }];
  const kept = async meanings => (await withMeaning(passages, items, async () => meanings)).map(one => one.target);
  assert.deepEqual(await kept(['一', '二', '三']), [0, 1]); assert.deepEqual(await kept(['', '二', '三']), [1]); assert.deepEqual(await kept(['三', '二', '三']), [1]); assert.deepEqual(await withMeaning(passages, items, async () => { throw new Error('off'); }), []);
});
test('a gap is a useful word that is to be read nowhere else in the passage', () => {
  const passages = portions(library('wizard-of-oz'), 'x', '1', 0, Infinity, 12), found = mendItems(passages, { most:12 }), words = new Set(); assert.ok(found.length > 6);
  for (const { p, gaps } of found) for (const { i, word } of gaps) {
    const all = passages[p].sentences.map(one => one.text).join(' '); assert.equal((all.match(new RegExp(`(?<![A-Za-z])${word}(?![A-Za-z])`, 'gi')) || []).length, 1, word); assert.match(word, /^[a-z]+$/i); assert.ok(!words.has(word.toLowerCase()), `${word} twice`); words.add(word.toLowerCase());
    assert.ok(passages[p].sentences[i].text.includes(word));
  }
  const worth = found.flatMap(({ gaps }) => gaps.map(({ word }) => usefulness(word))); assert.ok(worth.filter(one => one > 0).length > worth.length * .8, 'mostly words met often enough to be met again');
  assert.ok(!mendItems(passages, { most:12, skip:words }).some(({ gaps }) => gaps.some(({ word }) => words.has(word.toLowerCase()))), 'not the same ones again');
});
test('only four sentences tied to each other are put in a queue', () => {
  const four = split(TALE), [one] = orderItems([four]); assert.deepEqual([one.first, one.links.map((span, i) => four.sentences[i + 1].text.slice(...span))], [0, ['Then', 'But', 'At last']]);
  for (const bad of ['The sun was hot. The road was long. The grass was dry. The sky was blue.', 'She ran. She sang to them. She slept all day. She woke up again.', 'Then he came in. Then he sat down. But he was tired. So he slept.', 'He came home late. Dogs barked at him. But he went on. Then it rained.', TALE.split('. ').slice(0, 3).join('. ')]) assert.deepEqual(orderItems([split(bad)]), [], bad);
  // „a box” has to come before „the box”.
  const { ties, left } = ordersOf(['A man had a box.', 'But he had lost the key.', 'Then his wife broke the box.', 'So they saw the gold.']); assert.ok(ties[2].some(({ after }) => after === 0)); assert.ok(left <= 6);
  const gap = split(TALE); gap.sentences[2].number = 9; assert.deepEqual(orderItems([gap]), [], 'something was left out between them');
  for (const book of ['wizard-of-oz', 'grimm']) { const lesson = library(book), all = readingSections(lesson).slice(0, 12).flatMap(({ value }) => portions(lesson, 'x', value, 0, Infinity, 99)); for (const { p, first, links } of orderItems(all, { most:99 })) links.forEach((span, i) => { const said = all[p].sentences[first + i + 1].text.slice(...span); assert.ok(said.trim() === said && said.length > 1, said); }); }
});

const me = () => ({ id:'me', name:'A', look:'000000' });
function played(game) { return (deed, value) => { game.act(game.state().step, deed, value); return game.state(); }; }
test('alone the paragraph has the same steps, and nothing is hurried', () => {
  const game = createAlone({ kind:'desk', passages:[split(CLOCK), split(TALE)], me }), act = played(game); let state = game.state(); assert.deepEqual([state.phase, state.left, state.total], ['read', null, 2]);
  act('at', 2); assert.equal(act('at', 1).players[0].at, 2); assert.equal(act('at', 5).phase, 'pick'); state = act('pick', 2); assert.deepEqual([state.phase, state.chosen], ['mean', 2]);
  assert.equal(act('write', '   ').phase, 'mean'); state = act('write', ' 鐘 又\n走了 '); assert.deepEqual([state.phase, state.notes[0].text], ['shown', '鐘 又 走了']); assert.equal(act('next').question, 'word'); assert.equal(act('word', 'absent').phase, 'ask');
  assert.equal(act('word', 'Tick').answers[0].text, 'tick'); state = act('next'); assert.deepEqual([state.phase, state.n, state.question], ['read', 2, 'happened']);
  const stale = game.state(); act('next'); game.act(stale.step, 'next'); assert.equal(game.state().phase, 'pick', 'a second click does not skip a step'); assert.equal(act('pick', -1).phase, 'ask', 'nothing was hard'); act('next'); assert.equal(act('next').phase, 'done');
});
test('alone a sentence counts two at the first try and one at the second', () => {
  const items = [{ p:0, pool:[0, 1, 2], target:1 }, { p:0, pool:[2, 3, 4], target:4 }, { p:0, pool:[0, 1, 2], target:0 }], act = played(createAlone({ kind:'find', passages:[split(CLOCK)], items, me }));
  assert.equal(act('bring', ['零', '一', '二']).meaning, '一'); let state = act('choose', 1); assert.deepEqual([state.phase, state.points, state.answer], ['talk', 2, 1]); act('next');
  state = act('choose', 0); assert.deepEqual([state.phase, state.right, 'answer' in state], ['choose', false, false]); assert.equal(act('choose', 0).tries.length, 1); assert.equal(act('choose', 2).points, 3); act('next');
  act('choose', 1); assert.equal(act('choose', 2).points, 3); assert.equal(act('next').phase, 'done'); assert.equal(mostPoints('find', items), 6);
});
test('alone a gap is heard, helped with and filled', () => {
  const act = played(createAlone({ kind:'mend', passages:[split(CLOCK)], items:[{ p:0, gaps:[{ i:0, word:'struck' }, { i:2, word:'tick' }, { i:3, word:'listened' }] }], me })); let state = act('hint', 9);
  assert.doesNotMatch(JSON.stringify(state), /struck|listened/); assert.equal(act('hear', 0).gaps[0].say, 'The old clock had not struck for years.'); assert.equal(act('hint', 0).gaps[0].hint, 's');
  assert.deepEqual([act('fill', [0, 'struk']).gaps[0].last, act('fill', [0, 'STRUCK']).gaps[0].word], ['near', 'struck']); for (let i = 0; i < 3; i++) state = act('fill', [1, 'zzz']); assert.equal(state.gaps[1].state, 'given');
  assert.equal(act('next').phase, 'mend', 'not over by itself'); state = act('fill', [2, 'listened']); assert.deepEqual([state.phase, state.points], ['whole', 2]); assert.equal(act('next').phase, 'done');
});
test('alone a story is ordered in two tries, and may be objected to', () => {
  const passages = [split(TALE)], items = orderItems(passages); let act = played(createAlone({ kind:'order', passages, items, me })), state = act('none'); assert.notDeepEqual(state.queue.map(one => one.card), [0, 1, 2, 3]); assert.ok(state.queue.every(one => !one.link)); assert.ok(!('answer' in state));
  state = act('next'); assert.deepEqual([state.phase, state.tries], ['order', 1]); assert.deepEqual(state.queue.find(one => one.card === 1).link, [0, 4]);
  for (const card of [0, 1, 2, 3]) act('move', [card, card]); state = act('next'); assert.deepEqual([state.phase, state.right, state.points], ['seen', true, 1]); assert.equal(act('fine').fine, 0);
  act = played(createAlone({ kind:'order', passages, items, me })); act('next'); assert.equal(act('next').right, false); assert.equal(act('fine').fine, 1); assert.equal(act('next').phase, 'done');
});

test('only the right letter goes on, and what no keyboard has is passed over', () => {
  assert.equal(typedTo('Hello there', 'Hexlo'), 2); assert.equal(typedTo('Hello', 'He', 4), 4, 'never back'); assert.equal(typedTo('caf\u00e9', 'cafe'), 4); assert.equal(typedTo('It costs \u00a35 now', 'It costs '), 10); assert.equal(passOver('$x^2$ is', 0), 5); assert.equal(passOver('$5 and $6', 0), 0);
});
test('what is read at a table counts on the shelf, and the bookmark goes along only if it lay there', () => {
  const map = new Map(), storage = { getItem:key => map.get(key) ?? null, setItem:(key, value) => map.set(key, value) }, item = { id:'mine', title:'T', text:['clock', 'bell', 'radio', 'lamp'].map(one => CLOCK.replaceAll('clock', one)).join('\n\n') }, entry = () => JSON.parse(map.get('lingtype-reading')).mine;
  let notebook = []; const marks = [], books = createTableBooks({ storage, lessons:() => [item], stories:() => [], inHand:() => item, shared:() => 'a'.repeat(32), find:() => item, translate:async list => list, meaning:() => '', words:{ all:() => notebook, save(next) { notebook = next; } }, rewarded() {}, margins:() => ({ set:(...one) => marks.push(one), reported:() => false }), visitor:'v', language:() => 'zh' });
  const parts = books.next(); assert.equal(parts.length, 4); books.read(parts[0]); assert.deepEqual([entry().at, entry().read.all], [1, [0]]); books.read(parts[1]); assert.deepEqual([entry().at, entry().read.all], [2, [0, 1]]); assert.equal(books.place(parts[1]).index, 2);
  map.set('lingtype-reading', JSON.stringify({ mine:{ section:'all', at:0, time:'', read:{} } })); books.read(parts[3]); assert.deepEqual([entry().at, entry().read.all], [0, [3]], 'the reader was elsewhere');
  // A paragraph cut in two is read when its second half is.
  const long = { ...item, id:'long', text:Array.from({ length:14 }, (_, i) => `This is the long sentence number ${i} of the same old paragraph here.`).join(' ') + '\n\nThe end.' }, cut = portions(long, 'x', 'all'), read = () => JSON.parse(map.get('lingtype-reading')).long.read.all; assert.equal(cut.length, 2); assert.equal(sentencesOf(long.text).length, 15);
  const other = createTableBooks({ storage, lessons:() => [long], find:() => long, shared:() => 'x', stories:() => [], margins:() => ({}) }); other.read(cut[0]); assert.equal(read(), undefined); other.read(cut[1]); assert.deepEqual(read(), [0, 1]);
  // Until then the page left in the middle of that paragraph is still the one to go on with.
  const scope = { section:'all', passage:'full', start:null }, seen = [], half = createTableBooks({ storage, lessons:() => [long], find:() => long, shared:() => 'x', stories:() => [], margins:() => ({}), moved:(one, goes, before) => seen.push([goes, before?.scope]) }), kept = () => JSON.parse(map.get('lingtype-reading')).long.scope;
  map.set('lingtype-reading', JSON.stringify({ long:{ section:'all', at:0, time:'', read:{}, scope } })); half.read(cut[0]); assert.deepEqual(kept(), scope); half.read(cut[1]); assert.equal(kept(), undefined); assert.deepEqual(seen, [[true, scope], [true, scope]]);
  books.hard(parts[0], parts[0].sentences[1]); assert.deepEqual([marks[0][0].lesson, marks[0][0].book, marks[0][0].number], ['mine', null, 1], 'told to nobody'); books.keep('Tick', 'It began to tick.', 'T', true); assert.equal(notebook[0].word, 'tick');
});
test('a paragraph left in the middle keeps what was read of it, and a week\'s part read at a table is told', async () => {
  const map = new Map(), storage = { getItem:key => map.get(key) ?? null, setItem:(key, value) => map.set(key, value) }, item = { id:'mine', title:'T', text:['clock', 'bell', 'lamp'].map(one => CLOCK.replaceAll('clock', one)).join('\n\n') }, entry = () => JSON.parse(map.get('lingtype-reading')).mine, told = [];
  const books = createTableBooks({ storage, lessons:() => [item], stories:() => [], inHand:() => item, shared:() => 'a'.repeat(32), find:() => item, margins:() => ({ ended:(...one) => told.push(one) }), language:() => 'zh' }), [first, second, third] = books.next(), upTo = (one, n) => ({ ...one, sentences:one.sentences.slice(0, n) });
  for (let n = 1; n <= 5; n++) books.read(upTo(first, n)); assert.deepEqual([entry().at, entry().read.all], [1, [0]]);
  books.read(upTo(second, 2)); assert.deepEqual([entry().at, entry().read.all], [1, [0]], 'the bookmark waits in the paragraph that is not finished');
  // The table went on without them: the next paragraph counts, but the place stays where something is unread.
  for (let n = 1; n <= 5; n++) books.read(upTo(third, n)); assert.deepEqual([entry().at, entry().read.all], [1, [0, 2]]);
  assert.equal(books.next()[0].sentences[0].text, second.sentences[0].text, 'and there it goes on');
  const [book, section, offsets, from, to] = told[4]; assert.deepEqual([book, section, from, to], ['a'.repeat(32), 'all', 0, offsets[0].end]);
});
test('whoever has read nothing yet can put a story in order, from a book that is not on their shelf', async () => {
  let asked = 0; const books = createTableBooks({ storage:null, lessons:() => [], stories:() => [], find:() => null, margins:() => ({}), online:() => true, async library(title) { asked++; return title === 'First Tales' ? { id:'c'.repeat(32), item:library('first-tales') } : null; } });
  assert.equal(books.queued(), true); const { passages, items } = await books.queues(new Set(), 3); assert.equal(items.length, 3); assert.equal(new Set(passages.map(one => one.sentences[0].mark)).size, 3); assert.ok(passages.every(one => one.title === 'First Tales' && one.bookId === 'c'.repeat(32)));
  await books.queues(new Set(), 3); assert.equal(asked, 1, 'looked up once'); assert.deepEqual((await createTableBooks({ lessons:() => [], library:async () => { throw new Error('off'); } }).queues(new Set(), 3)).items, []);
});
