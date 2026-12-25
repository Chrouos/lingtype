import { translateOnDevice } from './browser-translator.mjs';

// Bound the whole request, including JSON parsing: a stalled server should not
// block later batches or leave a word's retry button waiting forever.
export async function requestTranslation(sentences, language, { onDevice = translateOnDevice, ...options } = {}) {
  let translations = sentences.map(() => ''), failure = null;
  try { translations = await askServer(sentences, language, options); } catch (error) { failure = error; }
  if (translations.some(text => !text)) {
    const own = await onDevice(sentences.map((sentence, i) => translations[i] ? '' : sentence), language);
    if (own) translations = translations.map((text, i) => text || own[i]);
  }
  if (failure && !translations.some(Boolean)) throw failure;
  return translations;
}
async function askServer(sentences, language, { fetcher = globalThis.fetch, timeoutMs = 60000 }) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller?.abort(); reject(new Error('Translation timed out')); }, timeoutMs);
  });
  try {
    return await Promise.race([deadline, (async () => {
      const response = await fetcher('/api/translate', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ language, sentences }), ...(controller ? {signal:controller.signal} : {}),
      });
      // Too many requests is no failure: the same sentences can be asked for again after this many seconds.
      if (response.status === 429) throw Object.assign(new Error('Too many requests'), { retryAfter:Math.min(300, Math.max(1, Number(response.headers?.get('Retry-After')) || 20)) });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.translations) || data.translations.length !== sentences.length) throw new Error(data.error || 'translate');
      return data.translations;
    })()]);
  } finally { clearTimeout(timer); }
}
