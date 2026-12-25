import http.client
import json
import socket
import sqlite3
import tempfile
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from email.message import Message
from pathlib import Path
from unittest.mock import patch

from public_library import PublicLibrary
import server as server_module
from server import BoundedHTTPServer, Handler, RequestLimiter


class ServerLimitsTests(unittest.TestCase):
    def start_server(self, **limits):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        Path(folder.name, 'index.html').write_text('ready')
        server = BoundedHTTPServer(('127.0.0.1', 0), partial(Handler, directory=folder.name), **limits)
        server.library = PublicLibrary(Path(folder.name) / 'books.db')
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(lambda: (server.shutdown(), thread.join(), server.server_close()))
        return server

    def test_pages_only_run_their_own_code_and_folders_are_not_listed(self):
        server = self.start_server()
        folder = Path(server.library.path).parent
        (folder / 'index.html').write_text('<script type="importmap">{}</script>')
        (folder / 'vendor').mkdir()
        connection = http.client.HTTPConnection(*server.server_address); self.addCleanup(connection.close)
        connection.request('GET', '/'); response = connection.getresponse(); response.read()
        policy = response.headers['Content-Security-Policy']
        self.assertIn("script-src 'self' 'wasm-unsafe-eval' 'sha256-RBNvo1WzZ4oRRq0W9+hknpT7T8If536DEMBg9hyq/4o='", policy)
        self.assertIn("frame-ancestors 'none'", policy)
        connection.request('GET', '/vendor/'); response = connection.getresponse(); response.read()
        self.assertEqual(response.status, 404)

    def test_only_a_trusted_proxy_can_name_the_reader(self):
        handler = Handler.__new__(Handler); handler.client_address = ('10.0.0.1', 1)
        def client(*lines):
            handler.headers = Message()
            for line in lines: handler.headers['X-Forwarded-For'] = line
            return handler.client()
        self.assertEqual(client('6.6.6.6, 1.2.3.4'), '10.0.0.1')
        with patch.dict('os.environ', {'LINGTYPE_TRUST_PROXY':'1'}):
            for lines, expected in ((['6.6.6.6, 1.2.3.4'], '1.2.3.4'), (['6.6.6.6', '1.2.3.4'], '1.2.3.4'), (['1.2.3.4:5678'], '1.2.3.4'),
                                    (['2001:db8:0:1::5'], '2001:db8:0:1::/64'), (['2001:db8:0:1:9::9'], '2001:db8:0:1::/64'), (['[2001:db8:0:1::5]:443'], '2001:db8:0:1::/64'), (['::ffff:1.2.3.4'], '1.2.3.4'),
                                    ([], '10.0.0.1'), (['unknown'], '10.0.0.1'), (['[::'], '10.0.0.1'), (['1.2.3.4,'], '10.0.0.1')):
                with self.subTest(lines=lines): self.assertEqual(client(*lines), expected)

    def test_a_page_can_ask_for_all_its_modules_at_once(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'index.html').write_text('ready')
            server = BoundedHTTPServer(('127.0.0.1', 0), partial(Handler, directory=folder))
            self.addCleanup(server.server_close)
            server.library = PublicLibrary(Path(folder) / 'books.db')
            # Everything arrives before the server accepts its first connection.
            waiting = [socket.create_connection(server.server_address, timeout=2) for _ in range(50)]
            for client in waiting: self.addCleanup(client.close)
            thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
            self.addCleanup(lambda: (server.shutdown(), thread.join()))
            for client in waiting:
                client.sendall(b'GET / HTTP/1.0\r\n\r\n')
                self.assertIn(b' 200 ', client.recv(1024))

    def wait_for_slots(self, server, expected):
        end = time.monotonic() + 4
        while server._slots._value != expected and time.monotonic() < end:
            time.sleep(.01)
        self.assertEqual(server._slots._value, expected)

    def test_stalled_connections_are_bounded_and_release_slots(self):
        server = self.start_server(max_workers=2, idle_timeout=.3, header_timeout=1, request_timeout=5)
        first = socket.create_connection(server.server_address, timeout=2)
        second = socket.create_connection(server.server_address, timeout=2)
        self.addCleanup(first.close); self.addCleanup(second.close)
        self.wait_for_slots(server, 0)
        with socket.create_connection(server.server_address, timeout=2) as extra:
            self.assertIn(b'503 Service Unavailable', extra.recv(1024))
        self.wait_for_slots(server, 2)
        connection = http.client.HTTPConnection(*server.server_address, timeout=2)
        self.addCleanup(connection.close)
        connection.request('GET', '/')
        self.assertEqual(connection.getresponse().status, 200)

    def test_partial_body_is_rejected_without_publishing(self):
        server = self.start_server(max_workers=2, idle_timeout=2, header_timeout=2, request_timeout=5)
        with socket.create_connection(server.server_address, timeout=2) as client:
            client.sendall(b'POST /api/workbooks HTTP/1.0\r\nHost: localhost\r\nContent-Length: 100\r\n\r\n{}')
            client.shutdown(socket.SHUT_WR)
            result = b''
            while True:
                chunk = client.recv(4096)
                if not chunk: break
                result += chunk
        self.assertIn(b'400 Bad Request', result)
        self.assertIn('請求內容不完整'.encode(), result)
        self.assertEqual(server.library.list_books(), [])

    def test_dripped_headers_and_body_have_total_deadlines(self):
        server = self.start_server(max_workers=1, idle_timeout=.5, header_timeout=.35, request_timeout=1)
        with socket.create_connection(server.server_address, timeout=2) as client:
            self.wait_for_slots(server, 0)
            for _ in range(8):
                try: client.sendall(b'G')
                except OSError: break
                time.sleep(.1)
            self.wait_for_slots(server, 1)
        with socket.create_connection(server.server_address, timeout=2) as client:
            client.sendall(b'POST /api/workbooks HTTP/1.0\r\nHost: localhost\r\nContent-Length: 1000\r\n\r\n')
            self.wait_for_slots(server, 0)
            for _ in range(16):
                try: client.sendall(b'x')
                except OSError: break
                time.sleep(.1)
            self.wait_for_slots(server, 1)
        self.assertEqual(server.library.list_books(), [])

    def test_full_20mb_upload_reaches_extractor(self):
        server = self.start_server(max_workers=2, idle_timeout=5, header_timeout=5, request_timeout=30)
        connection = http.client.HTTPConnection(*server.server_address, timeout=15)
        self.addCleanup(connection.close)
        with patch('server.extract_file', side_effect=lambda name, data: {'title':name, 'bytes':len(data)}):
            connection.request('POST', '/api/extract?name=large.txt', body=b'x' * 20_000_000)
            response = connection.getresponse()
            self.assertEqual(response.status, 200)
            self.assertEqual(json.loads(response.read())['bytes'], 20_000_000)

    def test_two_normal_uploads_can_run_concurrently(self):
        server = self.start_server(max_workers=2, idle_timeout=5, header_timeout=5, request_timeout=15)
        entered, release, guard = threading.Event(), threading.Event(), threading.Lock()
        count = 0
        def extract(name, data):
            nonlocal count
            with guard:
                count += 1
                if count == 2: entered.set()
            if not release.wait(5): raise RuntimeError('test did not release uploads')
            return {'bytes':len(data)}
        def upload():
            connection = http.client.HTTPConnection(*server.server_address, timeout=10)
            try:
                connection.request('POST', '/api/extract?name=test.txt', body=b'x' * 2_000_001)
                response = connection.getresponse()
                return response.status, json.loads(response.read())['bytes']
            finally: connection.close()
        with patch('server.extract_file', side_effect=extract), ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(upload) for _ in range(2)]
            try: self.assertTrue(entered.wait(5), 'both uploads should reach the handler')
            finally: release.set()
            self.assertEqual([future.result(timeout=10) for future in futures], [(200, 2_000_001), (200, 2_000_001)])

    def test_large_upload_limit_reports_busy_and_releases_after_failure(self):
        server = self.start_server(max_workers=3, max_large_uploads=1, idle_timeout=5, header_timeout=5, request_timeout=20)
        entered, release = threading.Event(), threading.Event()
        def extract(name, data):
            if name == 'wait.txt':
                entered.set()
                if not release.wait(10): raise RuntimeError('test did not release upload')
            if name == 'fail.txt': raise RuntimeError('extract failed')
            return {'bytes':len(data)}
        def upload(name):
            connection = http.client.HTTPConnection(*server.server_address, timeout=12)
            try:
                connection.request('POST', f'/api/extract?name={name}', body=b'x' * 2_000_001)
                response = connection.getresponse()
                return response.status, json.loads(response.read())
            finally: connection.close()
        with patch('server.extract_file', side_effect=extract), ThreadPoolExecutor(max_workers=1) as pool:
            running = pool.submit(upload, 'wait.txt')
            try:
                self.assertTrue(entered.wait(5))
                status, body = upload('busy.txt')
                self.assertEqual(status, 503)
                self.assertIn('稍後再試', body['error'])
            finally: release.set()
            self.assertEqual(running.result(timeout=10), (200, {'bytes':2_000_001}))
            self.assertEqual(upload('fail.txt')[0], 502)
            self.assertEqual(upload('again.txt'), (200, {'bytes':2_000_001}))

    def ask(self, server, method, path, body=None, headers={}):
        connection = http.client.HTTPConnection(*server.server_address, timeout=10)
        try:
            connection.request(method, path, body if body is None or isinstance(body, bytes) else json.dumps(body), headers)
            response = connection.getresponse()
            return response.status, response.read().decode()
        finally: connection.close()

    def busy_and_free(self, call, blocked, busy, others):
        """While one call is held up another is told to come back later, the rest goes on, and afterwards the slot is free."""
        with ThreadPoolExecutor(max_workers=1) as pool:
            running = pool.submit(call)
            try:
                self.assertTrue(blocked['entered'].wait(5))
                status, body = call()
                self.assertEqual((status, busy in body, '稍後再試' in body), (503, True, True))
                others()
            finally: blocked['release'].set()
            self.assertEqual(running.result(timeout=10)[0], 200)
        self.assertEqual(call()[0], 200)

    def held(self):
        gate = {'entered':threading.Event(), 'release':threading.Event()}
        def work(*_):
            gate['entered'].set()
            if not gate['release'].wait(10): raise RuntimeError('not released')
            return {'title':'', 'text':'Hi'}
        return gate, work

    def test_slow_addresses_leave_connections_for_everyone_else(self):
        server = self.start_server(max_workers=4, max_imports=1)
        gate, work = self.held()
        with patch('server.fetch_article', side_effect=work):
            self.busy_and_free(lambda: self.ask(server, 'GET', '/api/import?url=https://example.com/'), gate, '網址匯入忙碌中',
                               lambda: (self.assertEqual(self.ask(server, 'GET', '/api/places')[0], 200),
                                        self.assertEqual(self.ask(server, 'GET', '/api/arxiv?url=https://arxiv.org/abs/2610.32770')[0], 503)))
        self.assertEqual(self.start_server(max_workers=4).imports._value, 2, 'never more than half of the connections')

    def test_a_dripping_paper_has_a_total_deadline(self):
        server = self.start_server()
        class Paper:
            def __enter__(self): return self
            def __exit__(self, *_): pass
            def read1(self, _): return b'a'
        with patch('server.build_opener') as opener, patch('server.ARXIV_SECONDS', -1):
            opener.return_value.open.return_value = Paper()
            for path in ('arxiv', 'import'):
                status, body = self.ask(server, 'GET', f'/api/{path}?url=https://arxiv.org/abs/2610.32770')
                self.assertEqual((status, '逾時' in body), (502, True))

    def test_small_documents_are_bounded_but_plain_text_is_not(self):
        server = self.start_server(max_documents=1)
        gate, work = self.held()
        def extract(name, data): return {'title':'', 'text':'Hi'} if name.endswith('.txt') else work()
        with patch('server.extract_file', side_effect=extract), patch('server.DOCUMENT_WAIT_SECONDS', .05):
            self.busy_and_free(lambda: self.ask(server, 'POST', '/api/extract?name=Book.EPUB', b'zip'), gate, '文件匯入忙碌中',
                               lambda: self.assertEqual(self.ask(server, 'POST', '/api/extract?name=a.txt', b'text')[0], 200))

    def test_a_refusal_reaches_whoever_is_still_sending(self):
        server, big, book = self.start_server(), b'x' * 5_000_000, '/api/workbooks/' + 'a' * 32
        for path, body, headers, status, said in (('/api/extract?name=a.txt', b'x' * 21_000_000, {}, 400, '20 MB'), (book + '/cover', big, {}, 400, '2 MB'),
                                                  ('/api/nothing', big, {}, 404, ''), ('/api/homes', big, {'Origin':'https://elsewhere.example'}, 403, ''), ('/api/homes', b'{}', {'Origin':'http://['}, 403, '')):
            with self.subTest(path=path):
                answer = self.ask(server, 'POST', path, body, headers)
                self.assertEqual((answer[0], said in answer[1]), (status, True))
        with patch.object(server_module, 'request_limiter', RequestLimiter(0)):
            self.assertEqual([self.ask(server, method, path, big)[0] for method, path in (('POST', '/api/extract?name=a.txt'), ('DELETE', book))], [429, 429])

    def test_translating_a_long_text_leaves_the_rest_of_the_site_alone(self):
        server = self.start_server()
        def translate():
            connection = http.client.HTTPConnection(*server.server_address, timeout=10)
            try:
                connection.request('POST', '/api/translate', json.dumps({'sentences':['Hi.'], 'language':'zh'}))
                response = connection.getresponse(); response.read()
                return response.status, response.headers['Retry-After']
            finally: connection.close()
        with patch('server.translate_sentences', return_value=['嗨。']), patch.object(server_module, 'request_limiter', RequestLimiter(3)), patch.object(server_module, 'translate_limiter', RequestLimiter(4)):
            self.assertEqual([translate()[0] for _ in range(4)], [200] * 4)
            status, wait = translate()
            self.assertEqual(status, 429)
            self.assertIn(int(wait), range(1, 61))
            self.assertEqual([self.ask(server, 'GET', '/api/workbooks')[0] for _ in range(4)], [200, 200, 200, 429])
        self.assertLessEqual(server_module.translate_limiter.limit, 120)

    def test_a_refused_client_is_told_when_to_come_back(self):
        limiter = RequestLimiter(2, 60)
        self.assertEqual([limiter.allow('a', now) for now in (100, 130, 140)], [True, True, False])
        self.assertEqual((limiter.seconds_left('a', 140), limiter.seconds_left('a', 159.9), limiter.seconds_left('unknown', 140)), (20, 1, 60))
        self.assertTrue(limiter.allow('a', 160))

    def test_far_too_much_is_not_waited_for(self):
        server = self.start_server(idle_timeout=5)
        with socket.create_connection(server.server_address, timeout=2) as client:
            client.sendall(b'POST /api/extract HTTP/1.0\r\nContent-Length: 999999999\r\n\r\n')
            self.assertIn(b' 400 ', client.recv(1024))

    def test_values_of_the_wrong_kind_are_refused_in_words(self):
        server = self.start_server()
        book, _ = server.library.publish({'format':'lingtype-workbook', 'version':1, 'lesson':{'title':'Book', 'text':'Hello.', 'words':[]}})
        where = {'visitor':'a' * 32, 'look':'012345', 'x':10 ** 400, 'z':0}
        for path, body in (('/api/translate', {'sentences':['a'], 'language':[]}), ('/api/translate', b'[' * 100_000), ('/api/translate', b'[]'), ('/api/translate', b'\xff'), ('/api/homes', b'[' * 90_000),
                           ('/api/places/town/sync', where), (f'/api/workbooks/{book}/community/like', b'null'), (f'/api/workbooks/{book}/community/attempts', {'author':'', 'wpm':10 ** 400, 'accuracy':1})):
            with self.subTest(path=path, body=str(body)[:30]):
                status, answer = self.ask(server, 'POST', path, body)
                self.assertEqual((status, json.loads(answer)['error'].isascii()), (400, False), answer)
        for error in (TypeError("unhashable type: 'list'"), OverflowError('too large'), RecursionError('too deep'), ValueError('invalid literal')):
            with self.subTest(error=error), patch('server.translate_sentences', side_effect=error):
                self.assertEqual(self.ask(server, 'POST', '/api/translate', {}), (400, json.dumps({'error':'請求內容無效。'}, ensure_ascii=False)))

    def test_a_database_error_while_deleting_a_comment_is_answered(self):
        server = self.start_server()
        with patch.object(server.library, 'remove_comment', side_effect=sqlite3.OperationalError('locked')):
            status, body = self.ask(server, 'DELETE', f"/api/workbooks/{'a' * 32}/community/comments/{'b' * 32}")
        self.assertEqual((status, json.loads(body)), (500, {'error':'無法刪除留言。'}))


if __name__ == '__main__':
    unittest.main()
