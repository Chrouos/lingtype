import io
import json
import sys
import unittest
from urllib.parse import parse_qs, urlsplit
from types import SimpleNamespace
from unittest.mock import patch
import translate
from translate import google_translate, google_web_translate, mymemory_translate, translate_sentences


def fake_googletrans(transform):
    class FakeTranslator:
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def translate(self, sentences, src, dest):
            return [SimpleNamespace(text=transform(sentence)) for sentence in sentences]
    return patch.dict(sys.modules, {'googletrans': SimpleNamespace(Translator=FakeTranslator)})


def no_fallback(sentences, language):
    raise AssertionError('fallback should not run')


class TranslateTests(unittest.TestCase):
    def setUp(self):
        translate._paused_until.clear()
        translate._remembered.clear()

    def test_uses_googletrans_without_api_key_and_preserves_order(self):
        with fake_googletrans(lambda sentence: '譯文 ' + sentence):
            self.assertEqual(translate_sentences(['Hello.', 'World.'], 'zh', services=(google_translate, no_fallback)), ['譯文 Hello.', '譯文 World.'])

    def test_untranslated_echo_uses_the_fallback(self):
        with fake_googletrans(lambda sentence: sentence):
            self.assertEqual(translate_sentences(['Library.'], 'zh', services=(google_translate, lambda s, l: ['圖書館。'])), ['圖書館。'])

    def test_partial_google_response_retries_only_missing_sentences(self):
        calls = []
        def fallback(sentences, language):
            calls.append(sentences)
            return ['世界。']
        with fake_googletrans(lambda sentence: '你好。' if sentence == 'Hello.' else sentence):
            self.assertEqual(translate_sentences(['Hello.', 'World.'], 'zh', services=(google_translate, fallback)), ['你好。', '世界。'])
        self.assertEqual(calls, [['World.']])

    def test_echo_with_failing_fallback_is_reported_as_a_failure(self):
        def broken(sentences, language): raise OSError('offline')
        with fake_googletrans(lambda sentence: sentence):
            with self.assertRaises(RuntimeError): translate_sentences(['Boats returned before dusk.'], 'ja', services=(google_translate, broken))
        with fake_googletrans(lambda sentence: sentence):
            with self.assertRaises(RuntimeError): translate_sentences(['Boats returned before dusk.'], 'ja', services=(google_translate, lambda s, l: list(s)))

    def test_google_is_skipped_for_a_while_after_it_refuses(self):
        calls = []
        def fallback(sentences, language): calls.append(sentences); return ['圖書館']
        with fake_googletrans(lambda sentence: sentence):
            translate_sentences(['the quiet library'], 'zh', services=(google_translate, fallback))
        translate._remembered.clear()
        with fake_googletrans(lambda sentence: '不該使用'):
            self.assertEqual(translate_sentences(['the quiet library'], 'zh', services=(google_translate, fallback)), ['圖書館'])
        self.assertEqual(len(calls), 2)

    def test_mymemory_reads_translations_and_reports_quota(self):
        requests = []
        def opener(payload):
            def open_(request, timeout):
                requests.append(request.full_url)
                return io.BytesIO(json.dumps(payload).encode())
            return open_
        self.assertEqual(mymemory_translate(['library'], 'ko', opener=opener({'responseData': {'translatedText': '도서관'}})), ['도서관'])
        self.assertIn('langpair=en%7Cko', requests[0])
        self.assertEqual(mymemory_translate(['x' * 501], 'ja', opener=opener({})), [''])
        with self.assertRaises(RuntimeError):
            mymemory_translate(['library'], 'ja', opener=opener({'quotaFinished': True, 'responseData': {'translatedText': ''}}))

    def test_every_service_is_asked_only_for_what_is_still_missing(self):
        asked = []
        def service(name, answers):
            def run(sentences, language):
                asked.append((name, sentences))
                return [answers.get(sentence, '') for sentence in sentences]
            return run
        services = (service('first', {'One.': '一。'}), service('second', {'Two.': '二。'}), service('third', {'Three.': '三。'}))
        self.assertEqual(translate_sentences(['One.', 'Two.', 'Three.'], 'zh', services), ['一。', '二。', '三。'])
        self.assertEqual(asked, [('first', ['One.', 'Two.', 'Three.']), ('second', ['Two.', 'Three.']), ('third', ['Three.'])])

    def test_a_name_left_in_english_does_not_stop_the_service(self):
        service = lambda sentences, language: ['一。' if sentence == 'One.' else sentence for sentence in sentences]
        self.assertEqual(translate_sentences(['Alice'], 'zh', (service,)), [''])
        self.assertEqual(translate_sentences(['One.'], 'zh', (service,)), ['一。'])

    def test_a_translated_sentence_is_not_asked_for_again(self):
        self.assertEqual(translate_sentences(['One.'], 'zh', (lambda s, l: ['一。'],)), ['一。'])
        self.assertEqual(translate_sentences(['One.'], 'zh', (no_fallback,)), ['一。'])
        self.assertEqual(translate_sentences(['One.'], 'ja', (lambda s, l: ['一つ。'],)), ['一つ。'])

    def test_google_web_sends_long_text_in_several_requests_and_keeps_the_order(self):
        sent = []
        def opener(request, timeout):
            sentences = parse_qs(urlsplit(request.full_url).query)['q']
            sent.append(len(sentences))
            return io.BytesIO(json.dumps([f'譯{sentence[:1]}' for sentence in sentences]).encode())
        sentences = ['a' * 900, 'b' * 500, 'c' * 900, 'd' * 1600]
        self.assertEqual(google_web_translate(sentences, 'zh', opener), ['譯a', '譯b', '譯c', ''])
        self.assertEqual(sent, [2, 1])

    def test_text_that_stays_as_it_is_does_not_stop_a_service(self):
        asked = []
        def service(sentences, language):
            asked.extend(sentences)
            return ['中文。' if translate.is_prose(sentence) else sentence for sentence in sentences]
        for text in ('1914.', '* * *', '\ue000', '1914 — 18'):
            self.assertEqual(translate_sentences([text], 'zh', (service,)), [text])
        self.assertEqual(asked, [])
        for text in ('IV.', 'WPM', 'Alice Liddell', 'wpm'):
            self.assertEqual(translate_sentences([text], 'zh', (service,)), [''])
        self.assertEqual(translate._paused_until, {})
        self.assertEqual(translate_sentences(['1914.', 'She was born then.', 'IV.'], 'zh', (service,)), ['1914.', '中文。', ''])

    def test_numbers_do_not_hide_that_no_service_answers(self):
        with self.assertRaises(RuntimeError): translate_sentences(['1914.', 'She was born then.'], 'zh', (lambda s, l: list(s),))
        self.assertEqual(len(translate._paused_until), 1)
        def broken(sentences, language): raise OSError('offline')
        with self.assertRaises(RuntimeError): translate_sentences(['WPM'], 'zh', (broken,))
        self.assertEqual(len(translate._paused_until), 2)

    def test_a_sentence_too_long_for_a_service_is_not_sent_and_does_not_stop_it(self):
        with patch.dict(translate.LONGEST, {no_fallback: 500}):
            with self.assertRaises(RuntimeError): translate_sentences(['The quiet hills. ' * 40], 'zh', (no_fallback,))
        self.assertEqual(translate._paused_until, {})

    def test_half_a_surrogate_pair_does_not_look_like_a_broken_service(self):
        def service(sentences, language):
            for sentence in sentences: sentence.encode()
            return ['中文。' for _ in sentences]
        self.assertEqual(translate_sentences(['The quiet hills \ud83d'], 'zh', (service,)), ['中文。'])

    def test_one_request_holds_a_limited_number_of_sentences(self):
        echo = lambda sentences, language: ['句' for _ in sentences]
        most = [f'Sentence {i}.' for i in range(translate.MAX_SENTENCES)]
        self.assertEqual(len(translate_sentences(most, 'zh', (echo,))), translate.MAX_SENTENCES)
        with self.assertRaises(ValueError): translate_sentences(most + ['One more.'], 'zh', (no_fallback,))

    def test_rejects_unknown_language_and_empty_input(self):
        with self.assertRaises(ValueError): translate_sentences(['Hello'], [])
        with self.assertRaises(ValueError): translate_sentences(['Hello'], 'zz')
        with self.assertRaises(ValueError): translate_sentences([], 'zh')

if __name__ == '__main__':
    unittest.main()
