import { sentencePieces } from './data.mjs';

export function readTranslationCache(storage) {
  try {
    const value = JSON.parse(storage?.getItem('lingtype-translations') || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

// Sentences in one request: few while the reader waits for the first ones, more once the text is ahead of the reader.
const BATCH = 8, LARGE_BATCH = 20;
// A long text may ask this many times at once and then every two seconds, which is still far ahead of anyone typing. Several
// readers can share one address, and with it the server's 120 requests a minute.
const BURST = 15, PACE = 2000;
const MOST = 50; // the server takes no more in one request
const LIMITED = Symbol('limited');

export function createTranslationCache(storage, request, existing, { now = () => performance.now(), later = (run, ms) => setTimeout(run, ms) } = {}) {
  const cache = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : readTranslationCache(storage);
  const pending = new Map();
  const revisions = new Map();
  const key = (sentence, language) => `${language}\u0000${sentence}`;
  // A year or a row of stars reads the same in every language, so there is nothing to ask for or to try again.
  const same = sentence => typeof sentence === 'string' && !/\p{L}/u.test(sentence);
  const get = (sentence, language) => {
    const value = cache[key(sentence, language)];
    return typeof value === 'string' && value.trim() && (value.trim() !== sentence || cache[`manual\u0000${key(sentence, language)}`]) ? value : same(sentence) ? sentence : ofPieces(sentence, language);
  };
  // What a reader wrote for the parts of a sentence, from when each counted as one, is not lost.
  function ofPieces(sentence, language) {
    if (typeof sentence !== 'string' || !/[.!?…]["'’”)\]]*\s+\S/.test(sentence)) return '';
    const parts = sentencePieces(sentence).map(part => part.trim()).filter(Boolean); if (parts.length < 2 || !parts.some(part => cache[`manual\u0000${key(part, language)}`])) return '';
    const values = parts.map(part => cache[key(part, language)]); return values.every(value => typeof value === 'string' && value.trim()) ? values.join(language === 'ko' ? ' ' : '') : '';
  }
  function set(sentence, language, value) {
    if (!sentence || !['zh', 'ja', 'ko'].includes(language) || typeof value !== 'string' || !value.trim()) return false;
    const id = key(sentence, language);
    revisions.set(id, (revisions.get(id) || 0) + 1);
    cache[id] = value.trim();
    cache[`manual\u0000${id}`] = '1';
    try { storage?.setItem('lingtype-translations', JSON.stringify(cache)); return true; } catch { return false; }
  }
  function remember(byLanguage) {
    if (!byLanguage || typeof byLanguage !== 'object') return;
    let changed = false;
    for (const language of ['zh', 'ja', 'ko']) {
      const entries = byLanguage[language];
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue;
      for (const [sentence, text] of Object.entries(entries)) {
        const id = key(sentence, language);
        if (!sentence || typeof text !== 'string' || !text.trim() || cache[`manual\u0000${id}`]) continue;
        revisions.set(id, (revisions.get(id) || 0) + 1);
        cache[id] = text;
        if (text.trim() === sentence) cache[`manual\u0000${id}`] = '1';
        changed = true;
      }
    }
    if (changed) try { storage?.setItem('lingtype-translations', JSON.stringify(cache)); } catch { /* kept for this visit */ }
  }
  const wanting = (sentences, language) => [...new Set(sentences.filter(sentence => sentence && [...sentence].length <= 15000 && !get(sentence, language) && !pending.has(key(sentence, language))))];
  // Whoever waits to ask. Those who are reading come before a text being prepared, and the latest of them first.
  const waiting = [];
  let turns = BURST, counted = now(), quietUntil = 0, timer = null, prefetches = 0;
  function next() {
    const time = now();
    if (time > counted) { turns = Math.min(BURST, turns + (time - counted) / PACE); counted = time; }
    const line = [...waiting].sort((a, b) => a.rank - b.rank || b.order - a.order);
    for (const one of line) {
      const useless = !one.wanted() || !wanting(one.sentences, one.language).length;
      if (!useless && (time < quietUntil || one.rank && turns < 1)) continue;
      waiting.splice(waiting.indexOf(one), 1);
      if (!useless) turns = Math.max(0, turns - 1);
      // One turn serves everyone waiting for theirs: the reader and the text being prepared often want the same sentences.
      if (!useless && one.rank) {
        const together = new Set(wanting(one.sentences, one.language));
        for (const other of line) if (other !== one && other.rank && waiting.includes(other) && other.language === one.language && other.wanted()) {
          const more = wanting(other.sentences, other.language).filter(sentence => !together.has(sentence));
          if (together.size + more.length <= MOST) more.forEach(sentence => together.add(sentence));
        }
        void ask([...together], one.language);
      }
      one.go();
    }
    // Looked at every second, so nobody goes on waiting for a text that was left.
    if (waiting.length && timer === null) timer = later(() => { timer = null; next(); }, Math.min(1000, Math.max(50, quietUntil - time, (1 - turns) * PACE)));
  }
  let order = 0;
  // Asks when it is time to. A full batch belongs to a long text and is paced; a word or a few sentences go at once, as does a
  // batch with ahead:false, for the sentences the reader is at. Once wanted() says no, nothing more is asked for.
  async function translate(sentences, language, { ahead = sentences.length >= BATCH, wanted = () => true, rank = ahead ? 1 : 0 } = {}) {
    for (;;) {
      const values = await new Promise(done => {
        waiting.push({ sentences, language, wanted, rank, order:order++, go:() => done(wanted() ? ask(sentences, language) : sentences.map(sentence => get(sentence, language))) });
        next();
      });
      if (!values.includes(LIMITED)) return values;
    }
  }
  function ask(sentences, language) {
    // Python counts Unicode code points; avoid rejecting valid neighbours of an oversized sentence.
    const missing = wanting(sentences, language);
    const resolvers = new Map();
    const started = new Map(missing.map(sentence => [sentence, revisions.get(key(sentence, language)) || 0]));
    for (const sentence of missing) {
      let resolve;
      const promise = new Promise(done => { resolve = done; });
      pending.set(key(sentence, language), promise);
      resolvers.set(sentence, resolve);
    }
    if (missing.length) {
      (async () => {
        let values = [], limited = false;
        try { values = await request(missing, language); }
        catch (error) {
          // Missing translations stay retryable. Too many requests: everyone waits, and then goes on at the slow pace.
          limited = error?.retryAfter > 0;
          if (limited) { quietUntil = Math.max(quietUntil, now() + error.retryAfter * 1000); turns = 1; counted = quietUntil; }
        }
        missing.forEach((sentence, i) => {
          const value = values?.[i];
          if ((revisions.get(key(sentence, language)) || 0) === started.get(sentence) && typeof value === 'string' && value.trim() && value.trim() !== sentence) cache[key(sentence, language)] = value;
          pending.delete(key(sentence, language));
          resolvers.get(sentence)(get(sentence, language) || (limited ? LIMITED : ''));
        });
        try { storage?.setItem('lingtype-translations', JSON.stringify(cache)); } catch { /* keep in memory */ }
      })();
    }
    return Promise.all(sentences.map(sentence => get(sentence, language) || pending.get(key(sentence, language)) || ''));
  }
  // Prepares a whole text. A later text, or wanted() saying no, stops it. True when nothing is left to try again.
  async function prefetch(sentences, language, onProgress = () => {}, wanted = () => true) {
    const unique = [...new Set(sentences.filter(Boolean))], run = ++prefetches, current = () => run === prefetches && wanted();
    let failed = 0, empty = 0;
    for (let i = 0, size; i < unique.length; i += size) {
      size = i < 3 * BATCH ? BATCH : LARGE_BATCH;
      const result = await translate(unique.slice(i, i + size), language, { rank:2, wanted:current });
      if (!current()) return true;
      failed += result.filter(value => !value).length;
      // Twice nothing at all: there is no translator to be had, and the rest is left for another try.
      empty = result.some(Boolean) ? 0 : empty + 1; const over = empty === 2; if (over) failed += Math.max(0, unique.length - i - size);
      onProgress({ done:over ? unique.length : Math.min(i + size, unique.length), total:unique.length, failed }); if (over) break;
    }
    return failed === 0;
  }
  return { get, set, remember, translate, prefetch };
}
