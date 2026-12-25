import http.client
import json
import sqlite3
import tempfile
import threading
import unittest
from contextlib import closing
from datetime import datetime, timedelta, timezone
from functools import partial
from html.parser import HTMLParser
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

import public_library
import server as server_module
from public_library import Presence, PublicLibrary, StorageFullError
from server import Handler, RequestLimiter


A, B, C = 'a' * 32, 'b' * 32, 'c' * 32


def workbook(title='A story', text='Hello world.'):
    return {'format':'lingtype-workbook', 'version':1, 'lesson':{'title':title, 'text':text, 'words':[]}}


def days_ago(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


class LibraryTestCase(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'library.db'
        self.now = 1000
        self.library = PublicLibrary(self.path, clock=lambda: self.now)

    def used(self, path=None):
        return self.sql('SELECT bytes FROM content_usage', path=path)[0][0]

    def sql(self, statement, args=(), path=None):
        with closing(sqlite3.connect(path or self.path)) as db, db:
            return db.execute(statement, args).fetchall()


class QuoteTests(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.book, self.owner = self.library.publish(workbook(text='“It’s a ﬁne café,” she said…\n\nThen — at 3 × 4 — we left.'))

    def test_sentence_with_a_formula_is_quoted_as_the_page_shows_it(self):
        paper = workbook('Paper', 'We minimise \ue000 over \ue001 here.')
        paper['lesson']['formulas'] = [{'tex':'\\mathcal{L}(x_1)'}, {'tex':'\\theta'}]
        book, _ = self.library.publish(paper)
        self.assertTrue(self.library.add_comment(book, 'R', '', quote='We minimise $\\mathcal{L}(x_1)$ over $\\theta$ here.'))
        with self.assertRaises(ValueError): self.library.add_comment(book, 'R', '', quote='We minimise $\\phi$ over $\\theta$ here.')

    def test_quote_is_returned_wherever_the_comment_is(self):
        comment = self.library.add_comment(self.book, 'R', 'Nice', quote='  she said  ')
        self.assertEqual(self.library.community(self.book)['comments'][0]['quote'], 'she said')
        self.assertEqual(self.library.shelf()['comments'][0]['quote'], 'she said')
        self.assertEqual(self.library.moderation_comments(self.book)[0]['quote'], 'she said')
        record = self.library.moderation_comment(comment)
        self.assertEqual(record['quote'], 'she said')
        self.assertFalse(self.library.moderation_remove_comment({**record, 'quote':'changed'}))
        self.assertTrue(self.library.moderation_remove_comment(record))

    def test_comment_without_a_quote_has_an_empty_one(self):
        self.library.add_comment(self.book, 'R', 'Nice')
        self.assertEqual(self.library.community(self.book)['comments'][0]['quote'], '')

    def test_quote_matches_the_text_as_the_page_shows_it(self):
        for quote in ('"It\'s a fine cafe," she said...', 'IT’S A FINE CAFÉ', 'said... Then - at 3 x 4 - we left.', '3 × 4'):
            self.library.add_comment(self.book, '', '', quote=quote)
        self.assertEqual(len(self.library.community(self.book)['comments']), 4)

    def test_quote_must_be_words_from_the_book(self):
        for quote in ('She never said this', '…!', None, 5, 'she said ' * 60):
            with self.subTest(quote=quote), self.assertRaises(ValueError):
                self.library.add_comment(self.book, '', 'Text', quote=quote)
        with self.assertRaises(ValueError): self.library.add_comment(self.book, '', ' ', quote=' ')
        with self.assertRaises(ValueError): self.library.add_comment('f' * 32, '', '', quote='she said')
        self.assertEqual(self.library.community(self.book)['comments'], [])

    def test_quote_length_limit_applies_after_trimming(self):
        book, _ = self.library.publish(workbook(text='x' * 600))
        self.library.add_comment(book, '', '', quote=' ' * 50 + 'x' * 500)
        with self.assertRaises(ValueError): self.library.add_comment(book, '', '', quote='x' * 501)

    def test_retry_compares_the_quote_and_survives_a_changed_book(self):
        for _ in range(2): self.assertEqual(self.library.add_comment(self.book, 'R', '', A, 'she said'), A)
        with self.assertRaises(ValueError): self.library.add_comment(self.book, 'R', '', A, 'we left')
        with self.assertRaises(ValueError): self.library.add_comment(self.book, 'R', 'Text', A)
        self.sql('UPDATE books SET payload = ? WHERE id = ?', (json.dumps(workbook()), self.book))
        self.assertEqual(self.library.add_comment(self.book, 'R', '', A, 'she said'), A)
        self.assertEqual(len(self.library.community(self.book)['comments']), 1)

    def test_long_runs_of_combining_marks_do_not_stall_the_server(self):
        # Normalizing this text as a whole takes minutes.
        book, _ = self.library.publish(workbook(text='Start ' + '\u0301' * 400_000 + '\u0323' * 400_000 + ' end'))
        started = datetime.now()
        self.library.add_comment(book, '', '', quote='start end')
        self.assertLess((datetime.now() - started).total_seconds(), 5)

    def test_quote_counts_toward_storage_and_is_reclaimed(self):
        before = self.used()
        self.library.add_comment(self.book, 'R', 'Nice', A)
        plain = self.used() - before
        self.library.add_comment(self.book, 'R', 'Nice', B, 'café')
        self.assertEqual(self.used() - before - plain, plain + 5, 'é is two bytes')
        self.library.remove_comment(self.book, A, self.owner)
        self.library.remove_comment(self.book, B, self.owner)
        self.assertEqual(self.used(), before + 2 * (32 + 32 + 64), 'only the IDs of removed comments remain')
        self.library.max_bytes = self.used() + plain
        with self.assertRaises(StorageFullError): self.library.add_comment(self.book, 'R', 'Nice', C, 'café')
        self.library.add_comment(self.book, 'R', 'Nice', C)


class UpgradeTests(LibraryTestCase):
    def old_database(self):
        """Tables and usage accounting as they were before comments had quotes."""
        path = self.path.with_name('old.db')
        size = ' + '.join(f'LENGTH(CAST({{0}}.{column} AS BLOB))' for column in ('id', 'book_id', 'author', 'text', 'created')) + ' + 64'
        old, new = size.format('OLD'), size.format('NEW')
        payload = json.dumps(workbook())
        with closing(sqlite3.connect(path)) as db, db:
            db.execute('CREATE TABLE books (id TEXT PRIMARY KEY, title TEXT NOT NULL, created TEXT NOT NULL, payload TEXT NOT NULL, owner_hash TEXT)')
            db.execute('CREATE TABLE comments (id TEXT PRIMARY KEY, book_id TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL)')
            db.execute('CREATE TABLE content_usage (id INTEGER PRIMARY KEY CHECK(id = 1), bytes INTEGER NOT NULL)')
            db.execute('INSERT INTO content_usage VALUES (1, ?)', (len(payload),))
            db.execute(f'CREATE TRIGGER usage_comments_insert AFTER INSERT ON comments BEGIN UPDATE content_usage SET bytes = bytes + {new} WHERE id = 1; END')
            db.execute(f'CREATE TRIGGER usage_comments_delete AFTER DELETE ON comments BEGIN UPDATE content_usage SET bytes = bytes - ({old}) WHERE id = 1; END')
            db.execute(f'CREATE TRIGGER usage_comments_update AFTER UPDATE ON comments BEGIN UPDATE content_usage SET bytes = bytes + {new} - ({old}) WHERE id = 1; END')
            db.execute("INSERT INTO books VALUES (?, 'A story', '2026-01-01', ?, NULL)", (A, payload))
            db.execute("INSERT INTO comments VALUES (?, ?, 'Past', 'Kept', '2026-01-02')", (B, A))
        return path, len(payload) + 32 + 32 + 4 + 4 + 10 + 64

    def test_old_comments_are_kept_and_quotes_are_counted_from_then_on(self):
        path, used = self.old_database()
        for _ in range(2): library = PublicLibrary(path)
        self.assertEqual(self.used(path), used)
        self.assertEqual([(c['text'], c['quote']) for c in library.community(A)['comments']], [('Kept', '')])
        library.add_comment(A, 'Past', 'Kept', C, 'Hello')
        created = library.moderation_comment(C)['created']
        self.assertEqual(self.used(path), used + 32 + 32 + 4 + 4 + len(created) + 5 + 64)
        library.moderation_remove_comment(library.moderation_comment(C))
        library.moderation_remove_comment(library.moderation_comment(B))
        self.assertEqual(self.used(path), used - (32 + 32 + 4 + 4 + 10 + 64) + 2 * (32 + 32 + 64))

    def test_two_servers_can_upgrade_the_same_database_at_once(self):
        path, used = self.old_database()
        barrier, libraries, errors = threading.Barrier(4), [], []
        def start():
            barrier.wait()
            try: libraries.append(PublicLibrary(path))
            except Exception as error: errors.append(error)
        threads = [threading.Thread(target=start) for _ in range(4)]
        for thread in threads: thread.start()
        for thread in threads: thread.join()
        self.assertEqual(errors, [])
        self.assertEqual(self.used(path), used)
        libraries[0].add_comment(A, 'R', '', C, 'Hello')
        libraries[1].moderation_remove_comment(libraries[1].moderation_comment(C))
        self.assertEqual(self.used(path), used + 32 + 32 + 64)


class PresenceTests(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.book, _ = self.library.publish(workbook())
        self.other, _ = self.library.publish(workbook('Other'))

    def shelf_readers(self):
        return {book['id']:book['readingNow'] for book in self.library.shelf()['books']}

    def test_other_readers_of_the_same_book_are_counted_once_each(self):
        self.assertEqual(self.library.touch_presence(self.book, A), 0)
        self.assertEqual(self.library.touch_presence(self.book, A), 0)
        self.assertEqual(self.library.touch_presence(self.book, B), 1)
        self.assertEqual(self.library.touch_presence(self.other, C), 0)
        self.assertEqual(self.library.community(self.book, A)['readingNow'], 1)
        self.assertEqual(self.library.community(self.book)['readingNow'], 2)
        self.assertEqual(self.shelf_readers(), {self.book:2, self.other:1})
        mine = {book['id']:book['readingNow'] for book in self.library.shelf(visitor=A)['books']}
        self.assertEqual(mine, {self.book:1, self.other:1}, 'readers do not count themselves')

    def test_reader_leaves_ninety_seconds_after_the_last_heartbeat(self):
        self.library.touch_presence(self.book, A)
        self.now += 60
        self.library.touch_presence(self.book, B)
        self.now += 29
        self.assertEqual(self.shelf_readers()[self.book], 2)
        self.now += 1
        self.assertEqual(self.shelf_readers()[self.book], 1)
        self.library.touch_presence(self.book, B)
        self.now += 89
        self.assertEqual(self.library.community(self.book, A)['readingNow'], 1)
        self.now += 1
        self.assertEqual(self.library.community(self.book, A)['readingNow'], 0)

    def test_invalid_visitor_or_missing_book_is_rejected(self):
        for book, visitor in ((self.book, 'bad'), (self.book, None), ('f' * 32, A)):
            with self.subTest(visitor=visitor), self.assertRaises(ValueError): self.library.touch_presence(book, visitor)
        self.assertEqual(sum(self.shelf_readers().values()), 0)

    def test_presence_is_not_stored(self):
        self.library.touch_presence(self.book, A)
        self.assertNotIn(A.encode(), self.path.read_bytes())
        self.assertEqual(PublicLibrary(self.path).community(self.book)['readingNow'], 0)

    def test_memory_is_bounded_by_forgetting_the_oldest_heartbeats(self):
        presence = Presence(clock=lambda: 0, limit=2)
        for visitor in (A, B, A, C): presence.touch('book', visitor)
        self.assertEqual(presence.readers()['book'], 2)
        self.assertEqual(presence.readers(without=B)['book'], 2, 'B had the oldest heartbeat')

    def test_heartbeats_from_many_threads_are_all_counted(self):
        def beat(start):
            for index in range(start, start + 100):
                self.library.presence.touch(self.book, f'{index:032x}')
                self.library.presence.readers()
        threads = [threading.Thread(target=beat, args=(start,)) for start in range(0, 800, 100)]
        for thread in threads: thread.start()
        for thread in threads: thread.join()
        self.assertEqual(self.library.community(self.book)['readingNow'], 800)


class WeekAndActivityTests(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.book, _ = self.library.publish(workbook())
        self.other, _ = self.library.publish(workbook('Other'))
        self.sql('UPDATE books SET created = ?', (days_ago(30),))

    def finish(self, book, author, visitor, days):
        self.library.record_attempt(book, author, 40, 95, visitor, attempt := f'{days:032x}')
        self.sql('UPDATE attempts SET created = ? WHERE id = ?', (days_ago(days), attempt))

    def test_week_counts_only_the_last_seven_days(self):
        self.assertEqual(self.library.shelf()['week'], {'readers':0, 'finished':0, 'comments':0})
        self.library.record_visit(self.book, A, 'starts')
        self.library.record_visit(self.other, A, 'starts')
        self.finish(self.book, 'B', B, 1)
        self.finish(self.book, 'B', B, 2)
        self.finish(self.other, 'B', B, 6)
        self.finish(self.other, 'C', C, 8)
        self.sql('UPDATE starts SET created = ? WHERE visitor = ?', (days_ago(8), C))
        self.library.record_attempt(self.book, 'Unknown reader', 40, 95)
        self.library.add_comment(self.book, '', 'Now')
        self.sql('UPDATE comments SET created = ? WHERE id = ?', (days_ago(8), self.library.add_comment(self.book, '', 'Old')))
        self.assertEqual(self.library.shelf()['week'], {'readers':2, 'finished':2, 'comments':1})

    def test_activity_merges_latest_finishes_and_shared_books(self):
        self.finish(self.book, 'Earlier name', A, 20)
        self.finish(self.book, 'Ann', A, 3)
        self.finish(self.other, 'Ann', A, 5)
        self.finish(self.book, 'Bob', B, 4)
        self.library.record_attempt(self.book, 'Unknown reader', 40, 95)
        activity = self.library.shelf()['activity']
        self.assertEqual([(e['kind'], e.get('author'), e['bookId'], e['title']) for e in activity[:3]],
                         [('finished', 'Ann', self.book, 'A story'), ('finished', 'Bob', self.book, 'A story'), ('finished', 'Ann', self.other, 'Other')])
        self.assertEqual([set(e) for e in activity[3:]], [{'kind', 'bookId', 'title', 'createdAt'}] * 2)
        self.assertEqual({(e['kind'], e['bookId']) for e in activity[3:]}, {('shared', self.book), ('shared', self.other)})
        self.assertEqual([e['createdAt'] for e in activity], sorted((e['createdAt'] for e in activity), reverse=True))

    def test_activity_keeps_the_latest_eight_and_skips_bundled_books(self):
        folder = self.path.parent / 'bundled'
        folder.mkdir()
        (folder / 'novel.json').write_text(json.dumps(workbook('Bundled')), encoding='utf-8')
        self.library.seed(folder)
        self.assertNotIn('Bundled', [e['title'] for e in self.library.shelf()['activity']])
        for index in range(9): self.library.publish(workbook(f'New {index}'))
        self.assertEqual([e['title'] for e in self.library.shelf()['activity']], [f'New {index}' for index in range(8, 0, -1)])

    def test_new_shelf_queries_read_only_recent_rows(self):
        statements, connect = [], sqlite3.connect
        def traced(path):
            db = connect(path)
            db.set_trace_callback(statements.append)
            return db
        with patch.object(public_library.sqlite3, 'connect', traced): self.library.shelf()
        week = [s for s in statements if 'created >=' in s]
        latest = [s for s in statements if 'LIMIT 8' in s]
        self.assertEqual((len(week), len(latest)), (3, 2))
        for statement in week + latest:
            plan = [row[3] for row in self.sql('EXPLAIN QUERY PLAN ' + statement)]
            with self.subTest(plan=plan):
                self.assertFalse([step for step in plan if 'ORDER BY' in step])
                for step in plan:
                    # A scan is fine only when it follows creation order and stops at the limit.
                    if step.startswith('SCAN') and '(' not in step:
                        self.assertIn(statement, latest)
                        self.assertRegex(step, 'USING INDEX (attempts_finished|books_shared)')


class Head(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.meta, self.links, self.tags, self.title = {}, [], [], ''
        self.feed(page)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append(tag)
        if tag == 'meta': self.meta[attrs.get('property') or attrs.get('name') or attrs.get('http-equiv')] = attrs.get('content')
        if tag == 'a': self.links.append(attrs['href'])

    def handle_data(self, data):
        if self.tags and self.tags[-1] == 'title' and not self.title: self.title = data


class HttpTestCase(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(self.path.parent)))
        self.server.library = self.library
        thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(lambda: (self.server.shutdown(), thread.join(), self.server.server_close()))
        for name, limit in (('request_limiter', 120), ('places_limiter', 400)):
            limiter = patch.object(server_module, name, RequestLimiter(limit))
            limiter.start()
            self.addCleanup(limiter.stop)

    def request(self, method, path, payload=None, headers={}):
        connection = http.client.HTTPConnection(*self.server.server_address, timeout=10)
        self.addCleanup(connection.close)
        connection.request(method, path, payload if payload is None or isinstance(payload, str) else json.dumps(payload), headers)
        response = connection.getresponse()
        return response, response.read().decode()


class HttpTests(HttpTestCase):
    def test_share_page_describes_the_book_and_opens_it(self):
        book, _ = self.library.publish(workbook('Night Train', 'A train at night. ' * 40))
        response, page = self.request('GET', f'/book/{book}')
        self.assertEqual((response.status, response.headers['Content-Type']), (200, 'text/html; charset=utf-8'))
        head = Head(page)
        self.assertIn('Night Train', head.title)
        self.assertEqual((head.meta['og:title'], head.meta['twitter:card']), ('Night Train', 'summary'))
        self.assertTrue(head.meta['og:type'])
        self.assertTrue(head.meta['og:description'].startswith('A train at night.'))
        self.assertLessEqual(len(head.meta['og:description']), 200)
        self.assertEqual(head.meta['refresh'], f'0; url=/#book-{book}')
        self.assertEqual(head.links, [f'/#book-{book}'])

    def test_share_page_escapes_everything_from_the_book(self):
        title, text = '</title><script>alert(1)</script>"\'&', '"><img src=x onerror=alert(1)> \'& end'
        book, _ = self.library.publish(workbook(title, text))
        _, page = self.request('GET', f'/book/{book}')
        head = Head(page)
        self.assertFalse({'script', 'img'} & set(head.tags))
        self.assertEqual((head.meta['og:title'], head.meta['og:description']), (title, text))

    def test_unknown_book_leads_to_where_the_page_says_so(self):
        response, _ = self.request('GET', '/book/' + 'f' * 32)
        self.assertEqual((response.status, response.headers['Location']), (302, '/#book-' + 'f' * 32))
        self.assertEqual(self.request('GET', '/book/not-an-id')[0].status, 404)

    def test_share_page_uses_the_request_limit(self):
        with patch.object(server_module, 'request_limiter', RequestLimiter(limit=1)):
            self.assertEqual(self.request('GET', '/book/' + 'f' * 32)[0].status, 302)
            self.assertEqual(self.request('GET', '/book/' + 'f' * 32)[0].status, 429)

    def test_quote_and_presence_over_http_never_reveal_visitors(self):
        book, _ = self.library.publish(workbook())
        community = f'/api/workbooks/{book}/community'
        self.assertEqual(self.request('POST', community + '/comments', {'author':'R', 'text':'', 'quote':'hello WORLD'})[0].status, 201)
        self.assertEqual(self.request('POST', community + '/comments', {'author':'R', 'text':'', 'quote':'absent'})[0].status, 400)
        self.assertEqual(self.request('POST', community + '/comments', {'author':'R', 'text':'Plain'})[0].status, 201)
        self.request('POST', community + '/attempts', {'author':'R', 'wpm':40, 'accuracy':95, 'visitor':A})
        self.assertEqual(json.loads(self.request('POST', community + '/presence', {'visitor':A})[1]), {'others':0})
        self.assertEqual(json.loads(self.request('POST', community + '/presence', {'visitor':B})[1]), {'others':1})
        self.assertEqual(self.request('POST', community + '/presence', {'visitor':'bad'})[0].status, 400)
        info, shelf = self.request('GET', community + '?visitor=' + B)[1], self.request('GET', '/api/workbooks')[1]
        self.assertEqual({c['quote'] for c in json.loads(info)['comments']}, {'hello WORLD', ''})
        self.assertEqual((json.loads(info)['readingNow'], json.loads(shelf)['books'][0]['readingNow']), (1, 2))
        for body in (info, shelf):
            self.assertNotIn(A, body)
            self.assertNotIn(B, body)


if __name__ == '__main__': unittest.main()
