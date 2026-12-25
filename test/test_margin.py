import contextlib
import io
import json
import re
import subprocess
import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import server as server_module
from margin import NOTES_EACH, STORIES, WEEK_SECONDS, WEEK_ZERO, Margin, fingerprint, paragraphs, week_parts
from public_library import HIDE_SECONDS, CommentRemovedError, PublicLibrary, StorageFullError
from server import RequestLimiter
from test_shared_reading import A, B, C, HttpTestCase, LibraryTestCase, workbook


ROOT = Path(__file__).resolve().parent.parent
KEY, OTHER = 'a1' * 32, 'b2' * 32
HARD, EASY = 'It’s a ﬁne café, she said.', 'Then we left.'
SHOWN = "It's a fine café, she said."  # as the page shows it, and types it


def book(*sections, title='A story', **more):
    return {'format':'lingtype-workbook', 'version':1, 'lesson':{'title':title, 'text':'\n\n'.join(sections), 'words':[], 'sections':[{'title':f'{i + 1}', 'text':text} for i, text in enumerate(sections)], **more}}


class MarginCase(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.margin = Margin(self.library)
        self.book, self.owner = self.library.publish(book(f'{HARD} {EASY}', 'Another chapter. Then we left.'))

    def mark(self, who=A, kind='hard', on=True, text=SHOWN, section='0', number=0, **more):
        return self.margin.mark(more.get('book', self.book), who, section, number, more['mark'] if 'mark' in more else fingerprint(text), text, kind, on)

    def note(self, who=A, identifier=A, note='她說這家不錯', key=KEY, language='zh', text=SHOWN, section='0', number=0, book=None):
        return self.margin.write(book or self.book, who, section, number, fingerprint(text), text, identifier, 'Ann', language, note, key)

    def seen(self, who=C, section='0', **more):
        return self.margin.read(more.pop('book', self.book), section, who, **more)['sentences']


class MarkTests(MarginCase):
    def test_others_are_counted_and_a_retry_changes_nothing(self):
        for who in (A, A, B): self.mark(who)
        self.mark(A, 'like')
        self.assertEqual(self.seen(), [{'number':0, 'mark':fingerprint(SHOWN), 'hard':2, 'like':1, 'count':0, 'notes':[]}])
        self.assertEqual(self.seen(A)[0]['hard'], 1, 'one\'s own is known to one\'s own page')
        used = self.used()
        self.mark(A)
        self.assertEqual(self.used(), used)
        for _ in range(2): self.mark(A, on=False)
        self.assertEqual((self.seen()[0]['hard'], self.seen()[0]['like']), (1, 1))
        self.assertNotIn(A, json.dumps(self.margin.read(self.book, '0', C)))

    def test_a_mark_is_only_left_at_words_of_that_section(self):
        self.mark(text=EASY, section='1', number=1)
        for refused in ({'text':'She never said this.'}, {'text':'Another chapter.'}, {'section':'2'}, {'section':'x'}, {'section':'00'}, {'section':None}, {'mark':'0' * 8}, {'mark':'zz'}, {'mark':None}, {'text':'…!'}, {'text':None, 'mark':'0' * 8}, {'number':-1}, {'number':True}, {'number':10 ** 9}, {'kind':'dull'}, {'on':1}, {'who':'x'}, {'who':None}, {'book':'f' * 32}, {'book':'story-none'}):
            with self.subTest(**refused), self.assertRaises(ValueError): self.mark(**refused)
        self.assertEqual(self.seen(), [])

    def test_a_changed_book_keeps_marks_by_the_sentence_and_not_the_place(self):
        self.mark()
        self.sql('UPDATE books SET payload = ? WHERE id = ?', (json.dumps(book('Something else. ' + EASY)), self.book))
        with self.assertRaises(ValueError): self.mark(B)
        self.assertEqual([one['mark'] for one in self.seen()], [fingerprint(SHOWN)], 'the page finds no sentence for it')
        self.mark(A, on=False)
        self.assertEqual(self.seen(), [])

    def test_a_sentence_with_a_formula_is_the_one_the_page_shows(self):
        paper = workbook('Paper', 'We minimise \ue000 over it.')
        paper['lesson']['formulas'] = [{'tex':'\\mathcal{L}(x_1)'}]
        identifier, _ = self.library.publish(paper)
        self.mark(book=identifier, section='all', text='We minimise \ue000 over it.')
        with self.assertRaises(ValueError): self.mark(book=identifier, section='all', text='We minimise \ue001 it.')

    def test_the_stories_of_every_page_can_be_marked(self):
        page = (ROOT / 'site' / 'data.mjs').read_text(encoding='utf-8')
        for identifier, (title, text) in STORIES.items():
            self.assertIn(f"id:'{identifier[6:]}', title:'{title}'", page)
            self.assertIn(f"text:'{text}'", page)
        self.assertEqual(len(STORIES), len(re.findall(r"^  \{ id:'", page, re.M)))
        self.mark(book='story-coffee', section='all', number=1, text='I would like it with milk.')
        self.assertEqual(self.seen(book='story-coffee', section='all')[0]['hard'], 1)
        with self.assertRaises(ValueError): self.mark(book='story-coffee', section='0', text='I would like it with milk.')


class NoteTests(MarginCase):
    def test_one_note_for_each_reader_and_sentence(self):
        self.assertEqual(self.note(note='  她說\n這家 不錯\u202e '), A)
        self.assertEqual(self.note(note='她說 這家 不錯'), A, 'the same again')
        with self.assertRaises(ValueError): self.note(note='別的話')
        self.margin.thank(self.book, B, A, True)
        self.assertEqual(self.note(identifier=B, note='改寫過'), B)
        found = self.seen()[0]
        self.assertEqual((found['count'], [(one['text'], one['helpful'], one['own']) for one in found['notes']]), (1, [('改寫過', 0, False)]))
        self.assertEqual(self.sql('SELECT COUNT(*) FROM margin_thanks'), [(0,)])
        with self.assertRaises(CommentRemovedError): self.note(note='她說 這家 不錯')
        with self.assertRaises(ValueError): self.note(identifier=C, key=OTHER)
        self.assertNotIn(A, json.dumps(self.margin.read(self.book, '0', C)).replace(f'"id": "{A}"', ''))

    def test_what_a_note_may_be(self):
        self.note(note='字' * 120)
        for refused in ({'note':'字' * 121}, {'note':' \n '}, {'note':None}, {'language':'fr'}, {'language':None}, {'identifier':'x'}, {'identifier':None}, {'key':''}, {'key':'x'}, {'text':'Not here.'}, {'who':None}, {'section':5}, {'book':'f' * 32}):
            with self.subTest(**refused), self.assertRaises(ValueError): self.note(**{'who':B, 'identifier':B, **refused})
        self.assertEqual(self.seen()[0]['count'], 1)

    def test_only_its_writer_takes_a_note_back(self):
        self.note()
        for key in (OTHER, ''): self.assertFalse(self.margin.remove(self.book, A, key))
        self.assertFalse(self.margin.remove('f' * 32, A, KEY))
        self.assertTrue(self.margin.remove(self.book, A, KEY))
        self.assertEqual(self.seen(), [])
        with self.assertRaises(CommentRemovedError): self.note()

    def test_helpful_notes_come_first_then_the_readers_language(self):
        for number, (language, helped) in enumerate((('ja', 0), ('ko', 0), ('zh', 0), ('ko', 2))):
            who = f'{number + 1:032x}'
            self.note(who, who, f'note {number}', language=language)
            for helper in range(helped): self.margin.thank(self.book, f'{helper + 50:032x}', who, True)
        texts = lambda **more: [one['text'] for one in self.seen(**more)[0]['notes']]
        self.assertEqual(texts(language='ja')[:2], ['note 3', 'note 0'])
        self.assertEqual(texts(language='zh')[:2], ['note 3', 'note 2'])
        for number in range(10, 30): self.note(f'{number:032x}', f'{number:032x}', f'more {number}')
        found = self.seen()[0]
        self.assertEqual((found['count'], len(found['notes'])), (24, NOTES_EACH))

    def test_thanks_count_once_and_not_for_oneself(self):
        self.note()
        for _ in range(2): self.assertEqual(self.margin.thank(self.book, B, A, True), 1)
        with self.assertRaises(ValueError): self.margin.thank(self.book, A, A, True)
        with self.assertRaises(ValueError): self.margin.thank('f' * 32, B, A, True)
        with self.assertRaises(ValueError): self.margin.thank(self.book, B, C, True)
        with self.assertRaises(ValueError): self.margin.thank(self.book, B, A, 1)
        self.assertEqual([(one['helpful'], one['helped']) for one in self.seen(B)[0]['notes']], [(1, True)])
        for _ in range(2): self.assertEqual(self.margin.thank(self.book, B, A, False), 0)

    def test_two_addresses_put_a_note_away_for_a_day_but_not_from_its_writer(self):
        self.note()
        self.margin.report(self.book, A, B, '10.0.0.1')
        self.margin.report(self.book, A, C, '10.0.0.1')
        self.assertEqual(self.seen()[0]['count'], 1, 'one address is one voice')
        self.margin.report(self.book, A, C, '10.0.0.2')
        self.assertEqual(self.seen(), [])
        self.assertEqual(self.seen(A, key=KEY)[0]['notes'][0]['own'], True)
        self.now += HIDE_SECONDS + 1
        self.assertEqual(self.seen()[0]['count'], 1)
        reports = self.library.moderation_reports()
        self.assertEqual([(one['kind'], one['id'], one['reports'], one['words']) for one in reports], [('note', A, 2, 'Ann：她說這家不錯')])
        with self.assertRaises(ValueError): self.margin.report('f' * 32, A, B)
        with self.assertRaises(ValueError): self.margin.report(self.book, B, B)

    def test_an_operator_reads_and_removes_a_note(self):
        self.note()
        def command(action, confirm=''): return subprocess.run([sys.executable, str(ROOT / 'moderate.py'), '--data-dir', str(self.path.parent), action, A], input=confirm, text=True, capture_output=True)
        self.path.rename(self.path.with_name('public.db'))
        self.library.path = self.path.with_name('public.db')
        shown = command('show-note')
        self.assertEqual((json.loads(shown.stdout)['text'], json.loads(shown.stdout)['bookId']), ('她說這家不錯', self.book), shown.stderr)
        self.assertNotIn('visitor', shown.stdout)
        self.assertEqual(command('remove-note', 'no\n').returncode, 1)
        self.assertEqual(command('remove-note', f'{A}\n').returncode, 0)
        self.assertEqual(self.seen(), [])


class KeepingTests(MarginCase):
    def counted(self):
        """What the rows come to when they are counted anew."""
        from public_library import _usage_expression
        tables = [row[0] for row in self.sql("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('content_usage', 'reports') AND name NOT LIKE 'sqlite%'")]
        return sum(self.sql(f'SELECT COALESCE(SUM({_usage_expression(table, table)}), 0) FROM {table}')[0][0] for table in tables)

    def test_everything_kept_is_counted_and_goes_with_the_book(self):
        before = self.used()
        self.mark(); self.mark(B, 'like'); self.note(); self.note(B, B, 'Second'); self.margin.thank(self.book, B, A, True)
        self.note(identifier=C, note='Changed')
        self.assertGreater(self.used(), before)
        self.assertEqual(self.used(), self.counted())
        self.assertTrue(self.library.unpublish(self.book, self.owner))
        for table in ('margin_marks', 'margin_notes', 'margin_thanks', 'retired_notes', 'week_reads'): self.assertEqual(self.sql(f'SELECT COUNT(*) FROM {table}'), [(0,)], table)
        self.assertEqual(self.used(), self.counted())
        with self.assertRaises(ValueError): self.mark()
        with self.assertRaises(ValueError): self.margin.read(self.book, '0')

    def test_no_more_is_kept_than_there_is_room_for(self):
        before = self.used()
        self.note()
        size = self.used() - before
        self.library.max_bytes = self.used() + 1
        for keep in (lambda: self.mark(), lambda: self.note(B, B), lambda: self.margin.thank(self.book, B, A, True)):
            with self.assertRaises(StorageFullError): keep()
        self.note()
        self.library.max_bytes = self.used() + size
        self.note(B, B)
        self.assertEqual(self.used(), before + 2 * size)

    def test_a_database_from_before_is_taken_over(self):
        for table in ('margin_marks', 'margin_notes', 'margin_thanks', 'retired_notes', 'week_reads'): self.sql(f'DROP TABLE {table}')
        used = self.used()
        self.library = PublicLibrary(self.path, clock=lambda: self.now)
        self.margin = Margin(self.library)
        self.assertEqual(self.used(), used)
        self.mark(); self.note()
        self.assertEqual(self.used(), self.counted())
        self.assertEqual(self.library.get(self.book)['lesson']['title'], 'A story')


class WeekTests(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.when = WEEK_ZERO
        self.margin = Margin(self.library, now=lambda: self.when)

    def seed(self, count=2):
        folder = self.path.parent / 'library'
        folder.mkdir()
        chapter = '\n\n'.join('word ' * 40 for _ in range(30))
        for number in range(count): (folder / f'{number}.json').write_text(json.dumps(book(chapter, chapter, title=f'Book {number}', license='Public domain (US)')), encoding='utf-8')
        (folder / 'paper.json').write_text(json.dumps(book(chapter, title='A paper', license='License: CC BY 4.0')), encoding='utf-8')
        self.library.seed(folder)
        self.library.publish(book(chapter, title='A copy', license='Public domain'))

    def test_books_take_turns_by_the_clock(self):
        self.assertEqual(self.margin.week(), {'week':None})
        self.seed()
        found = []
        for week in range(4):
            self.when = WEEK_ZERO + week * WEEK_SECONDS
            one = self.margin.week(A)
            self.when += WEEK_SECONDS - 1
            self.assertEqual(self.margin.week(A), one)
            self.assertEqual(set(one['measure']), {'sentence', 'new'})
            found.append((one['week'], one['title'], one['chapter']))
        self.assertEqual(found, [(0, 'Book 0', '1'), (1, 'Book 1', '1'), (2, 'Book 0', '2'), (3, 'Book 1', '2')])

    def test_a_part_read_counts_once_for_this_week_and_for_others(self):
        self.seed()
        for who in (A, A, B): self.margin.read_week(who, 0, 1)
        self.assertEqual(self.margin.week(C)['readers'], [0, 2, 0, 0, 0])
        self.assertEqual(self.margin.week(A)['readers'], [0, 1, 0, 0, 0])
        for refused in (lambda: self.margin.read_week('x', 0, 0), lambda: self.margin.read_week(A, '0', 0), lambda: self.margin.read_week(A, 0, True)):
            with self.assertRaises(ValueError): refused()
        self.margin.read_week(A, 0, 9); self.margin.read_week(A, 7, 0)
        self.assertEqual(self.sql('SELECT COUNT(*) FROM week_reads'), [(2,)])
        self.when += WEEK_SECONDS
        self.assertEqual(self.margin.week(C)['readers'], [0] * 5)
        self.margin.read_week(A, 0, 0)
        self.margin.read_week(A, 1, 0)
        self.assertEqual(self.sql('SELECT week, part FROM week_reads'), [(1, 0)], 'an earlier week is not kept')
        self.assertTrue(self.library.moderation_remove_book(self.library.moderation_book(self.margin.week()['bookId'])))
        self.assertEqual(self.margin.week(B)['title'], 'Book 0', 'a book taken down makes room for another')

    def test_five_parts_of_whole_paragraphs_from_the_books_here(self):
        for path in sorted((ROOT / 'library').glob('*.json')):
            lesson = json.loads(path.read_text(encoding='utf-8'))['lesson']
            if not lesson['license'].startswith('Public domain') or lesson['category'] == 'tales': continue
            for turn in range(40):
                chapter, parts = week_parts(lesson['sections'], turn)
                with self.subTest(book=lesson['title'], chapter=chapter):
                    self.assertTrue(chapter and not chapter.endswith(')'))
                    self.assertTrue(1 <= len(parts) <= 5)
                    if turn < 5: self.assertEqual(len(parts), 5)
                    if turn < 5: self.assertTrue(450 < sum(part['words'] for part in parts) < 1300, sum(part['words'] for part in parts))
                    self.assertEqual((parts[0]['index'], lesson['sections'][int(parts[0]['section'])]['title'].removesuffix(' (1)')), (0, chapter))
                    for part, after in zip(parts, parts[1:]):
                        until = part['until']
                        self.assertEqual((after['section'], after['index']), (until['section'], until['index'] + 1) if until['index'] is not None else (str(int(until['section']) + 1), 0))
                    for part in parts:
                        if len(paragraphs(lesson['sections'][int(part['section'])]['text'])) == 1: self.assertEqual(part['index'], 0)


class MarginHttpTests(HttpTestCase, MarginCase):
    def setUp(self):
        super().setUp()
        for name, limit in (('margin_limiter', 100), ('mark_limiter', 60), ('mark_day_limiter', 100)):
            limiter = patch.object(server_module, name, RequestLimiter(limit))
            limiter.start()
            self.addCleanup(limiter.stop)

    def post(self, action, payload, book=None, **headers):
        response, body = self.request('POST', f'/api/margins/{book or self.book}/{action}', payload, headers)
        return response.status, json.loads(body)

    def test_two_readers_over_http(self):
        at = {'section':'0', 'number':0, 'mark':fingerprint(SHOWN), 'text':SHOWN}
        self.assertEqual(self.post('mark', {**at, 'visitor':A, 'kind':'hard', 'on':True}), (200, {'saved':True}))
        self.assertEqual(self.post('note', {**at, 'visitor':A, 'id':A, 'author':'Ann', 'language':'zh', 'note':'不錯'}, **{'X-Comment-Key':KEY}), (200, {'id':A}))
        self.assertEqual(self.post('note', {**at, 'visitor':B, 'id':B, 'author':'Ben', 'language':'zh', 'note':'好'})[0], 400, 'without a key nobody could take it back')
        self.assertEqual(self.post('thank', {'visitor':B, 'id':A, 'on':True}), (200, {'helpful':1}))
        response, body = self.request('GET', f'/api/margins/{self.book}/0?visitor={B}&language=zh')
        found = json.loads(body)
        self.assertEqual((response.status, found['sentences'][0]['hard'], found['sentences'][0]['notes'][0]['helped']), (200, 1, True))
        self.assertEqual(json.loads(self.request('GET', f'/api/margins/{self.book}/0?visitor={B}&language=zh&have={found["version"]}')[1]), {'version':found['version'], 'same':True})
        self.assertEqual(self.post('report', {'visitor':B, 'id':A}), (200, {'reported':True}))
        self.assertEqual(self.post('mark', {**at, 'visitor':A, 'kind':'hard', 'on':True, 'mark':'00000000'})[0], 400)
        self.assertEqual(self.request('DELETE', f'/api/margins/{self.book}/notes/{A}', headers={'X-Comment-Key':OTHER})[0].status, 404)
        self.assertEqual(self.request('DELETE', f'/api/margins/{self.book}/notes/{A}', headers={'X-Comment-Key':KEY})[0].status, 200)
        self.assertEqual(self.post('note', {**at, 'visitor':A, 'id':A, 'author':'Ann', 'language':'zh', 'note':'不錯'}, **{'X-Comment-Key':KEY})[0], 410)
        self.assertEqual(self.post('mark', {'visitor':A, 'kind':'hard', 'on':False, 'section':'all', 'number':0, 'mark':'0' * 8}, book='story-garden')[0], 200)
        for path in (f'/api/margins/{"f" * 32}/0', '/api/margins/story-none/all', f'/api/margins/{self.book}/x'): self.assertEqual(self.request('GET', path)[0].status, 404)

    def test_other_sites_cannot_mark_and_nobody_can_flood(self):
        at = {'section':'0', 'number':0, 'mark':fingerprint(SHOWN), 'text':SHOWN, 'visitor':A, 'kind':'hard', 'on':True}
        response, _ = self.request('POST', f'/api/margins/{self.book}/mark', at, {'Origin':'http://elsewhere.example'})
        self.assertEqual(response.status, 403)
        with patch.object(server_module, 'mark_limiter', RequestLimiter(2)):
            self.assertEqual([self.post('mark', at)[0] for _ in range(3)], [200, 200, 429])
        with patch.object(server_module, 'mark_day_limiter', RequestLimiter(1)):
            self.assertEqual([self.post('mark', at)[0] for _ in range(2)], [200, 429])
        self.assertEqual(self.request('GET', f'/api/margins/{self.book}/0')[0].status, 200, 'reading goes on')

    def test_the_week_over_http_and_no_visitor_in_the_log(self):
        self.assertEqual(json.loads(self.request('GET', '/api/week')[1]), {'week':None})
        self.assertEqual(self.request('POST', '/api/week', {'visitor':'x', 'week':0, 'part':0})[0].status, 400)
        log = io.StringIO()
        with contextlib.redirect_stderr(log): self.request('GET', f'/api/margins/{self.book}/0?visitor={A}')
        self.assertNotIn(A, log.getvalue())


if __name__ == '__main__':
    unittest.main()
