import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVeil, meaningFor } from '../site/veil.mjs';
import { defaultMood, readMood, validMood } from '../site/mood.mjs';

const memory = data => ({ getItem:key => data[key] ?? null });
const veil = mode => createVeil({ t:key => key, mode:() => mode });

test('the easiest texts show their translation until the reader chooses; any other is read first', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(level => meaningFor('', level)), ['after', 'always', 'always', 'after', 'after', 'after']);
  assert.deepEqual([1, 5].map(level => meaningFor('ask', level)), ['ask', 'ask']);
  const { meaning, told, ...before } = defaultMood;
  assert.equal(validMood(before), true, 'a mood kept before there was a choice'); assert.equal(readMood(memory({ 'lingtype-mood':JSON.stringify(before) })).meaning, '');
  assert.equal(validMood({ ...defaultMood, meaning:'never' }), false); assert.equal(meaning, ''); assert.equal(told, false);
});
test('a hidden translation keeps its place, and is seen when the sentence is done or asked for', () => {
  const after = veil('after'), hidden = after.now('譯文<', 0, false);
  assert.match(hidden, /veiled/); assert.match(hidden, /class="now">譯文&lt;</); assert.match(hidden, /data-peek/);
  assert.doesNotMatch(after.now('譯文', 0, true), /veiled/);
  assert.equal(after.peek(0), true); assert.doesNotMatch(after.now('譯文', 0, false), /veiled/); assert.equal(after.peek(0), true); assert.match(after.now('譯文', 0, false), /veiled/);
  assert.equal(after.now('', 0, false), '', 'nothing stands where there is no translation');
  after.peek(0); after.clear(); assert.match(after.now('譯文', 0, false), /veiled/);
});
test('the sentence just finished keeps its translation while the next one is typed', () => {
  assert.match(veil('after').past('前一句', 0), /past.*前一句/); assert.equal(veil('always').past('前一句', 0), ''); assert.equal(veil('after').past(undefined, -1), '');
  const ask = veil('ask'); assert.equal(ask.past('前一句', 0), ''); ask.peek(0); assert.match(ask.past('前一句', 0), /前一句/);
  const after = veil('after'); after.part('The end.', '結束。'); assert.equal(after.parting().text, 'The end.'); assert.match(after.past('結束。', -1), /結束/);
  ask.part('The end.', '結束。'); assert.match(ask.past('結束。', -1), /結束/, 'asked for in the chapter before');
  after.clear(); assert.equal(after.parting(), null);
});
test('a translation of the whole text is behind one press, too', () => {
  const after = veil('after'); assert.equal(after.whole(), false); after.peekWhole(); assert.equal(after.whole(), true); assert.equal(veil('always').whole(), true);
});
