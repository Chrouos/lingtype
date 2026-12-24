"""Translate text with free, keyless services, asking the next one for whatever the last left out.

None of them promises to stay available. Each one that refuses is left alone
for a while, and what was translated is kept in memory so that readers of the
same book do not use up the allowance twice.
"""
import asyncio
import json
import re
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from urllib.parse import urlencode
from urllib.request import Request, urlopen

TARGETS = {'zh': 'zh-tw', 'ja': 'ja', 'ko': 'ko'}
MYMEMORY_TARGETS = {'zh': 'zh-TW', 'ja': 'ja', 'ko': 'ko'}
# A service that refuses is skipped for this long instead of adding its delay to every request.
PAUSE_SECONDS = 600
# The browser asks for at most this many at a time, and some services take one request for each.
MAX_SENTENCES = 50
_paused_until = {}
MAX_REMEMBERED = 10000
_remembered = OrderedDict()
_remembered_lock = threading.Lock()
# Every target is written in Han, kana or Hangul; output without any of them was not translated.
TARGET_SCRIPT = re.compile('[぀-ヿ㐀-鿿가-힯豈-﫿]')
# Numbers, initials and names may rightly come back as they were. Several lowercase words may not.
LOWERCASE_WORD = re.compile(r'\b[a-z]{3,}\b')


def is_prose(sentence):
    return len(LOWERCASE_WORD.findall(sentence)) >= 2


def is_translated(results):
    return any(TARGET_SCRIPT.search(text) for text in results)


def google_translate(sentences, language):
    from googletrans import Translator

    async def run():
        results = []
        async with Translator() as translator:
            for offset in range(0, len(sentences), 10):
                chunk = sentences[offset:offset + 10]
                translated = await translator.translate(chunk, src='en', dest=TARGETS[language])
                if len(translated) != len(chunk):
                    raise RuntimeError('翻譯服務回傳的句子數不符。')
                results.extend(unescape(item.text) for item in translated)
        return results

    return asyncio.run(run())


def google_web_translate(sentences, language, opener=urlopen):
    """The address Google's dictionary extension uses. It is limited separately from the one googletrans calls."""
    results, batch = [''] * len(sentences), []

    def send():
        query = urlencode([('client', 'dict-chrome-ex'), ('sl', 'en'), ('tl', TARGETS[language])] + [('q', sentences[i]) for i in batch])
        request = Request(f'https://clients5.google.com/translate_a/t?{query}', headers={'User-Agent': 'Mozilla/5.0'})
        with opener(request, timeout=15) as response:
            translated = json.load(response)
        if not isinstance(translated, list) or len(translated) != len(batch) or any(not isinstance(text, str) for text in translated):
            raise RuntimeError('翻譯服務回傳的句子數不符。')
        for i, text in zip(batch, translated):
            results[i] = unescape(text)

    # The sentences travel in the address, which has to stay short.
    for i, sentence in enumerate(sentences):
        if len(sentence) > LONGEST[google_web_translate]:
            continue
        if batch and sum(len(sentences[j]) for j in batch) + len(sentence) > 1500:
            send()
            batch = []
        batch.append(i)
    if batch:
        send()
    return results


def mymemory_translate(sentences, language, opener=urlopen):
    """Translate one sentence per request with the free, keyless MyMemory API (about 5000 characters a day)."""
    def one(sentence):
        if len(sentence) > LONGEST[mymemory_translate]:
            return ''
        query = urlencode({'q': sentence, 'langpair': f'en|{MYMEMORY_TARGETS[language]}'})
        request = Request(f'https://api.mymemory.translated.net/get?{query}', headers={'User-Agent': 'Lingtype'})
        with opener(request, timeout=15) as response:
            data = json.load(response)
        text = unescape(str((data.get('responseData') or {}).get('translatedText') or ''))
        if data.get('quotaFinished') or 'MYMEMORY WARNING' in text:
            raise RuntimeError('MyMemory 今日免費額度已用完。')
        return text if TARGET_SCRIPT.search(text) else ''
    with ThreadPoolExecutor(max_workers=4) as pool:
        return list(pool.map(one, sentences))


SERVICES = (google_translate, google_web_translate, mymemory_translate)
# Longer sentences are not sent there, so going without them says nothing about the service.
LONGEST = {google_web_translate: 1500, mymemory_translate: 500}


def _recall(sentence, language):
    with _remembered_lock:
        value = _remembered.get((language, sentence), '')
        if value:
            _remembered.move_to_end((language, sentence))
        return value


def _remember(sentence, language, value):
    if len(sentence) > 1000:
        return
    with _remembered_lock:
        _remembered[(language, sentence)] = value
        while len(_remembered) > MAX_REMEMBERED:
            _remembered.popitem(last=False)


def translate_sentences(sentences, language, services=SERVICES):
    """The translations in order. Text without a letter comes back as it is, and '' stands for what no service could translate."""
    if not isinstance(language, str) or language not in TARGETS:
        raise ValueError('不支援的翻譯語言。')
    if not isinstance(sentences, list) or not sentences or any(not isinstance(s, str) or not s.strip() for s in sentences):
        raise ValueError('沒有可翻譯的句子。')
    if len(sentences) > MAX_SENTENCES:
        raise ValueError(f'一次最多翻譯 {MAX_SENTENCES} 句。')
    if any(len(s) > 15000 for s in sentences):
        raise ValueError('單句超過 15000 字元，請先分段。')
    # Half of a surrogate pair cannot be sent, and the error would look like the service's.
    sentences = [sentence.encode('utf-8', 'replace').decode() for sentence in sentences]
    worded = [i for i, sentence in enumerate(sentences) if any(char.isalpha() for char in sentence)]
    results = list(sentences)
    for i in worded:
        results[i] = _recall(sentences[i], language)
    failure, answered = None, False
    for service in services:
        missing = [i for i in worded if not results[i] and len(sentences[i]) <= LONGEST.get(service, 15000)]
        if not missing or time.monotonic() < _paused_until.get(service, 0.0):
            continue
        try:
            translated = service([sentences[i] for i in missing], language)
            if len(translated) != len(missing):
                raise RuntimeError('翻譯服務回傳的句子數不符。')
            answered = True
        except Exception as error:
            failure, translated = error, []
        # A blocked service may answer with the English unchanged instead of an error.
        if not translated or not is_translated(translated) and any(is_prose(sentences[i]) for i in missing):
            _paused_until[service] = time.monotonic() + PAUSE_SECONDS
        for i, value in zip(missing, translated):
            if is_translated([value]):
                results[i] = value
                _remember(sentences[i], language, value)
    # When a service did answer and only names or numerals are left, they have no translation; asking again would not help.
    if worded and not any(results[i] for i in worded) and (not answered or any(is_prose(sentences[i]) for i in worded)):
        raise RuntimeError('翻譯服務暫時無法使用，請稍後重試。') from failure
    return results
