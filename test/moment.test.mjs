import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { answers, sights, residents, residentsIn, seated, slotOf, tomorrow, tonight, weatherOf } from '../site/moment.mjs';
import { PLACES } from '../site/home.mjs';
import { boardHtml, levelOf, medals, needed } from '../site/board.mjs';
import { longestStreak } from '../site/activity.mjs';

const texts = Object.fromEntries(readdirSync('library').filter(name => name.endsWith('.json')).map(name => { const book = JSON.parse(readFileSync(`library/${name}`, 'utf8')); return [(book.lesson ?? book).title, JSON.stringify(book)]; }));

test('what a person out of a book says is in that book', () => {
  for (const { id, title, line, look, name, means } of residents) {
    assert.ok(texts[title], `${id} comes from a book in the library`);
    assert.ok(texts[title].includes(line), `${id}: ${line}`);
    assert.match(look, /^[0-7]{6}$/); assert.equal(name.length, 3); assert.equal(means.length, 3);
    if (answers[id]) { assert.ok(texts[title].includes(answers[id][0]), `${id}: ${answers[id][0]}`); assert.equal(answers[id][1].length, 3); }
  }
  for (const { title, line, name, means } of Object.values(sights)) { assert.ok(texts[title].includes(line), line); assert.deepEqual([name.length, means.length], [3, 3]); }
  assert.ok(Object.keys(answers).every(id => residents.some(one => one.id === id)));
});
test('everyone is in one place at a time, on a seat of their own, and moves with the clock', () => {
  const whole = slot => PLACES.map(place => residentsIn(place, PLACES, 10, slot));
  for (const slot of [0, 1, 1470000]) {
    const all = whole(slot).flat().map(one => one.id); assert.equal(new Set(all).size, residents.length); assert.equal(all.length, residents.length);
    for (const here of whole(slot)) assert.equal(new Set(here.map(one => one.wish)).size, here.length);
  }
  assert.deepEqual(whole(5), whole(5)); assert.notDeepEqual(whole(5), whole(6));
  assert.equal(slotOf(20 * 60000 - 1), 0); assert.equal(slotOf(20 * 60000), 1);
});
test('a real reader keeps the seat, and some seats always stay free', () => {
  const guests = residentsIn('cafe', PLACES, 10, 3), wish = guests[0].wish;
  const moved = seated([{ seat:wish }], guests); assert.ok(moved.every(one => one.seat !== wish)); assert.equal(new Set(moved.map(one => one.seat)).size, moved.length);
  assert.equal(seated(Array.from({ length:8 }, (_, seat) => ({ seat })), guests).length, 0);
});
test('every kind of weather comes round', () => {
  const seen = new Set(Array.from({ length:300 }, (_, slot) => weatherOf(slot))); assert.deepEqual([...seen].sort(), ['clear', 'fireflies', 'meteors', 'petals', 'rain', 'snow']);
});
test('levels rise with typing and each asks for more', () => {
  assert.deepEqual(levelOf(0), { level:1, have:0, need:needed(2), rank:4 }); assert.equal(levelOf(needed(2)).level, 2); assert.equal(levelOf(needed(2) - 1).level, 1);
  for (let level = 2; level < 60; level++) assert.ok(needed(level + 1) - needed(level) > needed(level) - needed(level - 1), `level ${level}`);
  assert.equal(medals({ chars:1000, streak:2, words:0 }).filter(one => one.won).length, 1);
});
test('the longest streak counts days in a row, over the end of a month', () => {
  const day = ms => ({ ms, chars:1, runs:1 });
  assert.equal(longestStreak({ '2026-01-30':day(5), '2026-01-31':day(5), '2026-02-01':day(5), '2026-02-03':day(5), '2026-02-04':day(0) }), 3); assert.equal(longestStreak({}), 0);
});
test('a name on the board is shown as text', () => {
  const none = { ms:0, chars:0, wpm:null }, html = boardHtml({ t:key => key, number:String, name:'<img src=x>', chars:0, bestStreak:0, summary:{ week:none, previousWeek:none, streak:0, active:false, days:[] }, goal:10, known:0, words:0, quests:'', history:'', day:() => '', minutes:String });
  assert.ok(!html.includes('<img')); assert.ok(html.includes('&lt;img'));
});

test('a reader without a picture of the world sits where everyone else sees the place', async () => {
  const [{ AT, PLACES }, { GROUNDS }] = await Promise.all([import('../site/home.mjs'), import('../site/grounds.mjs')]);
  for (const name of PLACES) assert.deepEqual(AT[name], GROUNDS[name].at, name);
});
test('the place of the night changes every two hours, and the next one is known beforehand', () => {
  const places = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'], two = 2 * 3600000;
  for (let n = 0; n < 500; n++) { const now = n * two, next = tomorrow(places, now + two - 60000); assert.equal(tonight(places, now), tonight(places, now + two - 1)); assert.deepEqual(next, { name:tonight(places, now + two), minutes:1 }); assert.notEqual(next.name, tonight(places, now)); }
  assert.equal(tomorrow(places, 0).minutes, 120);
  for (let hour = 0; hour < 12; hour++) assert.equal(new Set(Array.from({ length:9 }, (_, day) => tonight(places, (day * 12 + hour) * two))).size, 9, 'the same hour each day leads everywhere in time');
  for (let hour = 0; hour < 12; hour++) assert.deepEqual(new Set(Array.from({ length:PLACES.length }, (_, day) => tonight(PLACES, (day * 12 + hour) * two))), new Set(PLACES), 'and so it does with the places there are');
  for (const n of [11, 12, 13, 14, 15]) for (let hour = 0; hour < 12; hour++) { const some = Array.from({ length:n }, (_, i) => `p${i}`), days = Array.from({ length:n }, (_, day) => tonight(some, (day * 12 + hour) * two)); assert.equal(new Set(days).size, n, `with ${n} places too`); }
});
