import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestTranslation } from '../site/translation-request.mjs';
import { translateOnDevice } from '../site/browser-translator.mjs';
import { createTranslationCache } from '../site/translation-cache.mjs';

test('a stalled fetch times out, aborts, and can be retried', async () => {
  let signal, calls = 0;
  const fetcher = async (_url, options) => {
    signal = options.signal;
    if (++calls === 1) return new Promise(() => {});
    return {ok:true, json:async () => ({translations:['譯文']})};
  };
  const service = createTranslationCache(null, (sentences, language) => requestTranslation(sentences, language, {fetcher, timeoutMs:10}));
  assert.deepEqual(await service.translate(['Hello.'], 'zh'), ['']);
  assert.equal(signal.aborted, true);
  assert.deepEqual(await service.translate(['Hello.'], 'zh'), ['譯文']);
  assert.equal(calls, 2);
});

test('a stalled response body does not block later batches or overwrite manual edits', async () => {
  let release, calls = 0;
  const fetcher = async (_url, options) => {
    const {sentences} = JSON.parse(options.body);
    if (++calls === 1) return {ok:true, json:() => new Promise(resolve => { release = resolve; })};
    return {ok:true, json:async () => ({translations:sentences.map(sentence => `譯 ${sentence}`)})};
  };
  const service = createTranslationCache(null, (sentences, language) => requestTranslation(sentences, language, {fetcher, timeoutMs:10}));
  const sentences = Array.from({length:9}, (_, i) => `Sentence ${i}.`);
  assert.equal(await service.prefetch(sentences, 'zh'), false);
  assert.equal(calls, 2, 'the next batch continues after a stalled response');
  assert.equal(service.get(sentences[8], 'zh'), `譯 ${sentences[8]}`);
  assert.deepEqual(await service.translate([sentences[0]], 'zh'), [`譯 ${sentences[0]}`]);
  service.set(sentences[0], 'zh', '手動譯文');
  release({translations:Array(8).fill('過期譯文')});
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(service.get(sentences[0], 'zh'), '手動譯文');
});

test('the browser translates what the server could not', async () => {
  const fetcher = async () => ({ok:true, json:async () => ({translations:['一。', '']})});
  const asked = [];
  const onDevice = async sentences => { asked.push(sentences); return sentences.map(text => text && `裝置 ${text}`); };
  assert.deepEqual(await requestTranslation(['One.', 'Two.'], 'zh', {fetcher, onDevice}), ['一。', '裝置 Two.']);
  assert.deepEqual(asked, [['', 'Two.']]);
  const offline = async () => { throw new Error('offline'); };
  assert.deepEqual(await requestTranslation(['One.'], 'zh', {fetcher:offline, onDevice}), ['裝置 One.']);
  await assert.rejects(requestTranslation(['One.'], 'zh', {fetcher:offline, onDevice:async () => null}), /offline/);
});

test('too many requests says how long to wait, and is no failure to a whole text', async () => {
  const limited = header => async () => ({ ok:false, status:429, headers:new Headers(header === undefined ? {} : { 'Retry-After':header }), json:async () => { throw new Error('a proxy answers in HTML'); } });
  for (const [header, seconds] of [['7', 7], ['0', 20], ['9999', 300], ['Wed, 21 Oct 2026 07:28:00 GMT', 20], [undefined, 20]]) {
    await assert.rejects(requestTranslation(['One.'], 'zh', { fetcher:limited(header), onDevice:async () => null }), error => error.retryAfter === seconds);
  }
  assert.deepEqual(await requestTranslation(['One.'], 'zh', { fetcher:limited('7'), onDevice:async () => ['裝置'] }), ['裝置']);
});

test('translating on the device waits for nothing but a ready translator', async () => {
  const api = state => ({ availability:async () => state, create:async pair => ({ translate:async text => `${pair.targetLanguage} ${text}` }) });
  assert.equal(await translateOnDevice(['One.'], 'zh', undefined), null);
  assert.equal(await translateOnDevice(['One.'], 'zh', api('unavailable')), null);
  assert.equal(await translateOnDevice(['One.'], 'ja', api('downloadable')), null);
  assert.deepEqual(await translateOnDevice(['One.', ''], 'zh', api('available')), ['zh-Hant One.', '']);
});
