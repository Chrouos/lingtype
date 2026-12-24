import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTranslationCache } from '../site/translation-cache.mjs';

test('manual sentence translation survives a pending machine translation and storage reload', async () => {
  const saved = {}, storage = {getItem:k => saved[k], setItem:(k,v) => { saved[k]=v; }};
  let release;
  const service = createTranslationCache(storage, async () => { await new Promise(resolve => { release=resolve; }); return ['machine']; });
  const pending = service.translate(['Hello.'], 'zh');
  service.set('Hello.', 'zh', 'manual');
  release();
  assert.deepEqual(await pending, ['manual']);
  assert.equal(createTranslationCache(storage, () => []).get('Hello.', 'zh'), 'manual');
});

test('imported subtitles survive an older pending translation and preserve manual corrections', async () => {
  const saved = {}, storage = {getItem:k => saved[k], setItem:(k,v) => { saved[k]=v; }};
  let release;
  const service = createTranslationCache(storage, async () => { await new Promise(resolve => { release=resolve; }); return ['machine']; });
  service.set('Edited.', 'zh', 'My correction');
  const pending = service.translate(['Hello.'], 'zh');
  service.remember({zh:{'Hello.':'Imported subtitle', 'Edited.':'Different subtitle', 'Paris.':'Paris.'}});
  release();
  assert.deepEqual(await pending, ['Imported subtitle']);
  const reloaded = createTranslationCache(storage, () => []);
  assert.equal(reloaded.get('Hello.', 'zh'), 'Imported subtitle');
  assert.equal(reloaded.get('Edited.', 'zh'), 'My correction');
  assert.equal(reloaded.get('Paris.', 'zh'), 'Paris.');
});

test('a manually confirmed unchanged sentence remains usable', () => {
  const saved = {}, storage = {getItem:k => saved[k], setItem:(k,v) => {saved[k]=v;}};
  createTranslationCache(storage, () => []).set('Paris.', 'zh', 'Paris.');
  assert.equal(createTranslationCache(storage, () => []).get('Paris.', 'zh'), 'Paris.');
});

test('damaged translation cache does not prevent translations from loading', async () => {
  const storage = {getItem:() => 'null', setItem() {}};
  const service = createTranslationCache(storage, async sentences => sentences.map(s => `translated ${s}`));
  assert.deepEqual(await service.translate(['Hello.'], 'zh'), ['translated Hello.']);
});

test('a sentence over the server limit does not prevent valid sentences in its batch from being translated', async () => {
  const calls = [];
  const service = createTranslationCache(null, async sentences => {
    calls.push(sentences);
    if (sentences.some(sentence => sentence.length > 15000)) throw new Error('server rejected batch');
    return sentences.map(sentence => `translated ${sentence}`);
  });
  const long = 'x'.repeat(15001);
  assert.deepEqual(await service.translate([long, 'Valid.'], 'zh'), ['', 'translated Valid.']);
  assert.deepEqual(calls, [['Valid.']]);
});

test('prefetch continues after failures and retries only missing sentences', async () => {
  const calls = [];
  const service = createTranslationCache(null, async sentences => {
    calls.push(sentences);
    return sentences.map(s => s === 'S0' && calls.length === 1 ? '' : `translated ${s}`);
  });
  const sentences = Array.from({length:17}, (_, i) => `S${i}`);
  const progress = [];
  assert.equal(await service.prefetch(sentences, 'zh', state => progress.push(state)), false);
  assert.deepEqual(calls.map(batch => batch.length), [8, 8, 1]);
  assert.deepEqual(progress.at(-1), { done:17, total:17, failed:1 });
  assert.equal(await service.prefetch(sentences, 'zh'), true);
  assert.deepEqual(calls.at(-1), ['S0']);
});

test('overlapping translations share requests and reuse saved translations by language', async () => {
  const saved = {}, calls = [];
  const storage = { getItem:k => saved[k], setItem:(k, v) => { saved[k] = v; } };
  let release;
  const request = async (sentences, language) => { calls.push([sentences, language]); await new Promise(resolve => { release = resolve; }); return sentences.map(s => `譯 ${s}`); };
  const service = createTranslationCache(storage, request);
  const first = service.translate(['One.', 'Two.'], 'zh');
  const second = service.translate(['Two.'], 'zh');
  assert.equal(calls.length, 1);
  release();
  assert.deepEqual(await first, ['譯 One.', '譯 Two.']);
  assert.deepEqual(await second, ['譯 Two.']);
  const again = createTranslationCache(storage, () => { throw new Error('should use cache'); });
  assert.deepEqual(await again.translate(['Two.'], 'zh'), ['譯 Two.']);
});

test('failed or empty translations can be retried', async () => {
  let calls = 0;
  const service = createTranslationCache(null, async () => ++calls === 1 ? [''] : ['譯文']);
  assert.deepEqual(await service.translate(['Hello'], 'zh'), ['']);
  assert.deepEqual(await service.translate(['Hello'], 'zh'), ['譯文']);
});

test('prefetch prepares all sentences once in bounded batches', async () => {
  const calls = [];
  const service = createTranslationCache(null, async sentences => { calls.push(sentences); return sentences.map(s => `譯 ${s}`); });
  const sentences = Array.from({length:18}, (_, i) => `Sentence ${i}.`);
  assert.equal(await service.prefetch(sentences, 'zh'), true);
  assert.deepEqual(calls.map(batch => batch.length), [8, 8, 2]);
  assert.deepEqual(await service.translate(sentences, 'zh'), sentences.map(s => `譯 ${s}`));
  assert.equal(calls.length, 3);
});
test('prefetch gives up after two batches without a single answer, and counts the rest as missing', async () => {
  let asked = 0; const service = createTranslationCache(null, async () => { asked++; return []; }), states = [];
  assert.equal(await service.prefetch(Array.from({ length:40 }, (_, i) => `Sentence ${i}.`), 'zh', state => states.push(state)), false);
  assert.equal(asked, 2); assert.deepEqual(states.at(-1), { done:40, total:40, failed:40 });
});

// A clock that only moves when told to, and a server that counts requests a minute as the real one does.
function clockwork() {
  let time = 0; const timers = [];
  const settle = async () => { for (let i = 0; i < 60; i++) await new Promise(setImmediate); };
  return { now:() => time, later:(run, ms) => { timers.push({ at:time + ms, run }); return timers.length; },
    async advance(ms) {
      await settle();
      for (const end = time + ms;;) {
        timers.sort((a, b) => a.at - b.at);
        if (!timers.length || timers[0].at > end) { time = end; break; }
        const timer = timers.shift(); time = Math.max(time, timer.at); timer.run(); await settle();
      }
    } };
}
const lines = (count, name = 'Sentence') => Array.from({ length:count }, (_, i) => `${name} ${i}.`), translated = sentences => sentences.map(sentence => `譯 ${sentence}`);

test('a long text is prepared at a pace that leaves room for others, the first of it at once', async () => {
  const clock = clockwork(), asked = [], service = createTranslationCache(null, async sentences => { asked.push({ at:clock.now(), sentences }); return translated(sentences); }, null, clock);
  const text = lines(1140), states = []; let whole = null;
  service.prefetch(text, 'zh', state => states.push(state)).then(value => { whole = value; });
  // The page asks for the sentences from the reader on by itself too, eight at a time.
  const reading = (async () => { for (let i = 0; i < text.length; i += 8) await service.translate(text.slice(i, i + 8), 'zh'); })();
  await clock.advance(0);
  assert.ok(text.slice(0, 100).every(sentence => service.get(sentence, 'zh')), 'the reader does not wait');
  await clock.advance(120_000); await reading;
  assert.equal(whole, true); assert.deepEqual(states.at(-1), { done:1140, total:1140, failed:0 });
  assert.equal(new Set(asked.flatMap(one => one.sentences)).size, asked.flatMap(one => one.sentences).length, 'no sentence is asked for twice');
  for (const { at } of asked) assert.ok(asked.filter(other => other.at >= at && other.at < at + 60_000).length <= 45, 'requests in a minute');
  assert.ok(asked.every(one => one.sentences.length <= 50));
});

test('a long text opened again is paced as well, and what the reader is at goes before it', async () => {
  const clock = clockwork(), asked = [], service = createTranslationCache(null, async sentences => { asked.push(sentences); return translated(sentences); }, null, clock);
  const text = lines(400), read = async sentences => { for (let i = 0; i < sentences.length; i += 8) await service.translate(sentences.slice(i, i + 8), 'zh'); };
  read(text); await clock.advance(0);
  assert.equal(asked.length, 15);
  service.translate(['word'], 'zh'); service.translate(lines(8, 'Here'), 'zh', { ahead:false }); await clock.advance(0);
  assert.deepEqual(asked.slice(15).map(batch => batch[0]), ['word', 'Here 0.']);
  service.prefetch(lines(400, 'Prepared'), 'zh'); service.translate(lines(8, 'Newest'), 'zh'); await clock.advance(4000);
  assert.deepEqual(asked[17].map(sentence => sentence.split(' ')[0]), [...Array(8).fill('Newest'), ...Array(8).fill('Sentence'), ...Array(8).fill('Prepared')], 'one turn serves everyone who waits');
});

test('too many requests means wait and go on, without a failure or a second question meanwhile', async () => {
  const clock = clockwork(), asked = []; let refuse = 2, whole = null;
  const service = createTranslationCache(null, async sentences => { asked.push(clock.now()); if (asked.length > 3 && refuse-- > 0) throw Object.assign(new Error('busy'), { retryAfter:30 }); return translated(sentences); }, null, clock);
  const text = lines(100), states = []; service.prefetch(text, 'zh', state => states.push(state)).then(value => { whole = value; });
  await clock.advance(0); assert.equal(asked.length, 4);
  let word = null; service.translate(['word'], 'zh').then(([value]) => { word = value; });
  await clock.advance(29_000); assert.equal(asked.length, 4); assert.equal(word, null);
  await clock.advance(120_000);
  assert.equal(whole, true); assert.equal(word, '譯 word'); assert.ok(states.every(state => state.failed === 0));
  assert.ok(text.every(sentence => service.get(sentence, 'zh')));
});

test('a text that was left, or another one, stops the waiting', async () => {
  const clock = clockwork(), asked = []; let wanted = true, whole = null;
  const service = createTranslationCache(null, async sentences => { asked.push(sentences[0]); if (asked.length === 2) throw Object.assign(new Error('busy'), { retryAfter:60 }); return translated(sentences); }, null, clock);
  service.prefetch(lines(400), 'zh', undefined, () => wanted).then(value => { whole = value; });
  const kept = service.translate(lines(8, 'Read'), 'zh', { wanted:() => wanted });
  await clock.advance(0); const before = asked.length; wanted = false; await clock.advance(1000);
  assert.equal(whole, true, 'nothing is left to try again'); await kept;
  await clock.advance(120_000); assert.equal(asked.length, before);
  let first = null; service.prefetch(lines(900, 'First'), 'zh').then(value => { first = value; }); await clock.advance(0);
  service.prefetch(lines(20, 'Second'), 'zh'); await clock.advance(1000); assert.equal(first, true);
  await clock.advance(60_000); assert.equal(asked.at(-1), 'Second 16.');
});

test('text without letters needs no translation and never counts as failed', async () => {
  const asked = [], cache = createTranslationCache(null, async sentences => { asked.push(...sentences); return sentences.map(() => '譯文'); }, {});
  const seen = []; assert.equal(await cache.prefetch(['1914.', '* * *', 'She slept.'], 'zh', state => seen.push(state)), true);
  assert.deepEqual(asked, ['She slept.']); assert.equal(seen.at(-1).failed, 0);
  assert.equal(cache.get('1914.', 'ja'), '1914.');
  cache.set('1914.', 'zh', '一九一四年。'); assert.equal(cache.get('1914.', 'zh'), '一九一四年。');
});
