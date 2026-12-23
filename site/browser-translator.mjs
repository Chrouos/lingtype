// Some browsers can translate on the device, free and without a daily limit.
// It steps in for whatever the server's services could not translate.
const TARGETS = { zh:'zh-Hant', ja:'ja', ko:'ko' };
const translators = {};

export async function translateOnDevice(sentences, language, api = globalThis.Translator) {
  if (!api?.create || !TARGETS[language]) return null;
  const pair = { sourceLanguage:'en', targetLanguage:TARGETS[language] };
  try {
    const state = await api.availability(pair);
    if (state === 'unavailable') return null;
    // The first use downloads the language; the reader goes on without it until then.
    // The browser may ask for a click first, so a refused start is tried again next time.
    translators[language] ??= api.create(pair).catch(() => { delete translators[language]; return null; });
    if (state !== 'available') return null;
    const translator = await translators[language];
    if (!translator) return null;
    const results = [];
    for (const sentence of sentences) results.push(sentence ? await translator.translate(sentence) : '');
    return results;
  } catch { return null; }
}
