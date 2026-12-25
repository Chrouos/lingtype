"""Serve Lingtype and retrieve arXiv HTML on the local machine."""
import base64
import hashlib
import html
import ipaddress
import json
import math
import os
import re
import socket
import sqlite3
import sys
import threading
import time
from collections import deque
from pathlib import Path
from functools import lru_cache, partial
from http.client import HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from arxiv_import import canonical_url, parse_article
from importers import extract_file, fetch_article, youtube_id, youtube_transcript, PdfPageLimitError, EpubSpineError
from margin import STORIES, Margin
from places import PLACES, PUBLIC, PlaceError, Places
from public_library import SLOT_SECONDS, check_publishable, PublicLibrary, StorageFullError, CommentRemovedError, CoverConflictError
from tables import ACTIONS, Tables
sys.path.insert(0, str(Path(__file__).resolve().parent / '.deps'))
from translate import translate_sentences


class RequestLimiter:
    def __init__(self, limit=120, window=60):
        self.limit, self.window = limit, window
        self.clients = {}
        self.lock = threading.Lock()

    def allow(self, client, now=None):
        now = time.monotonic() if now is None else now
        with self.lock:
            if len(self.clients) >= 10000:
                self.clients = {key: times for key, times in self.clients.items() if times and now - times[-1] < self.window}
                if len(self.clients) >= 10000 and client not in self.clients:
                    return False
            times = self.clients.setdefault(client, deque())
            while times and now - times[0] >= self.window:
                times.popleft()
            if len(times) >= self.limit:
                return False
            times.append(now)
            return True

    def seconds_left(self, client, now=None):
        """How long until a client that was refused may ask again."""
        now = time.monotonic() if now is None else now
        with self.lock:
            times = self.clients.get(client)
            return max(1, math.ceil(self.window - (now - times[0]) if times else self.window))


request_limiter = RequestLimiter()
# Whoever walks among others asks about once a second, and friends may share one address.
places_limiter = RequestLimiter(limit=4000)
# Marks at the margin are asked for again and again while reading, and those left are kept: few in a minute from one address, and
# in a day no more than a whole class would leave.
margin_limiter, mark_limiter, mark_day_limiter = RequestLimiter(limit=600), RequestLimiter(limit=60), RequestLimiter(limit=3000, window=86400)
# A long text is translated over many requests, which must not use up those for the rest of the site.
translate_limiter = RequestLimiter()


# A book of the library, or a story every page has of its own.
MARGIN_BOOK = '[0-9a-f]{32}|' + '|'.join(STORIES)
# A little over the largest upload, so that a file just too large is still told so.
MAX_DISCARD = 24_000_000
# Small ones can unpack into something large, or take long to read.
DOCUMENTS = ('.docx', '.epub', '.pdf')
# Most are read in well under a second, so waiting a moment is better than asking the reader to try again.
DOCUMENT_WAIT_SECONDS = 5
ARXIV_SECONDS = 30


def client_key(address):
    """The address limits count by. One reader has a whole /64 of IPv6 addresses, and an IPv4 address may come written as IPv6."""
    try:
        try: found = ipaddress.ip_address(address)
        # Some proxies add the port.
        except ValueError: found = ipaddress.ip_address(urlsplit(f'//{address}').hostname or '')
    except ValueError: return None
    if found.version == 4: return str(found)
    return str(found.ipv4_mapped or ipaddress.IPv6Network((int(found), 64), strict=False))


def reason(error, otherwise='請求內容無效。'):
    """What to tell the reader. Our own messages are Chinese; one of Python's would mean nothing to them."""
    return otherwise if str(error).isascii() else str(error)


class BoundedHTTPServer(ThreadingHTTPServer):
    """Bound active connections and close clients that stall or drip data."""
    daemon_threads = True
    # A page asks for about 40 modules at once. The default of 5 waiting
    # connections resets the rest, and one missing module stops the whole site.
    request_queue_size = 128

    def __init__(self, address, handler, *, max_workers=64, max_large_uploads=4, max_documents=6, max_imports=8, idle_timeout=15, header_timeout=30, request_timeout=300):
        if min(max_workers, max_large_uploads, max_documents, max_imports) < 1 or any(not math.isfinite(value) or value <= 0 for value in (idle_timeout, header_timeout, request_timeout)):
            raise ValueError('Server limits must be positive')
        self._slots = threading.BoundedSemaphore(max_workers)
        self.large_uploads = threading.BoundedSemaphore(max_large_uploads)
        self.documents = threading.BoundedSemaphore(max_documents)
        # An import waits for somebody else's server, so most connections stay free for everyone else.
        self.imports = threading.BoundedSemaphore(min(max_imports, max(1, max_workers // 2)))
        self.idle_timeout = idle_timeout
        self.header_timeout = header_timeout
        self.request_timeout = request_timeout
        super().__init__(address, handler)

    def get_request(self):
        connection, address = super().get_request()
        connection.settimeout(self.idle_timeout)
        return connection, address

    def process_request(self, request, client_address):
        if not self._slots.acquire(blocking=False):
            try:
                request.settimeout(0.25)
                body = json.dumps({'error':'伺服器忙碌中，請稍後再試。'}, ensure_ascii=False).encode('utf-8')
                header = f'HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {len(body)}\r\nRetry-After: 5\r\n\r\n'.encode('ascii')
                request.sendall(header + body)
            except OSError:
                pass
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self._slots.release()
            raise

    def process_request_thread(self, request, client_address):
        def expire():
            try: request.shutdown(socket.SHUT_RDWR)
            except OSError: pass
        deadline = threading.Timer(self.request_timeout, expire)
        deadline.daemon = True
        try:
            deadline.start()
            super().process_request_thread(request, client_address)
        finally:
            deadline.cancel()
            self._slots.release()


class ArxivRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        try:
            safe_url = canonical_url(newurl)
        except ValueError:
            return None
        return super().redirect_request(req, fp, code, msg, headers, safe_url)


def fetch_error_message(error):
    if isinstance(error, HTTPError):
        return f'arXiv 回應 HTTP {error.code}，無法取得論文 HTML。'
    if isinstance(error, URLError):
        return f'連線 arXiv 失敗：{error.reason}'
    if isinstance(error, TimeoutError):
        return '連線 arXiv 逾時，請稍後重試。'
    return f'讀取 arXiv 失敗：{error}'


def share_page(identifier, title, summary):
    """What a chat app reads from a shared link; a browser goes on to the book."""
    title, url = html.escape(title), f'/#book-{identifier}'
    description = html.escape(summary if len(summary) <= 200 else summary[:199].rstrip() + '…')
    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · Lingtype</title>
<meta name="description" content="{description}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta property="og:type" content="book">
<meta name="twitter:card" content="summary">
<meta http-equiv="refresh" content="0; url={url}">
</head>
<body><p><a href="{url}">在 Lingtype 閱讀《{title}》</a></p></body>
</html>
"""


def content_policy(directory):
    """Only this site's own code runs. The one inline script, the import map, is named by its hash."""
    page = Path(directory) / 'index.html'
    try: return _content_policy(page, page.stat().st_mtime_ns)
    except OSError: return "default-src 'self'"


@lru_cache(maxsize=8)
def _content_policy(page, _changed):
    inline = re.findall(r'<script type="importmap">(.*?)</script>', page.read_text(encoding='utf-8'), re.DOTALL)
    hashes = ''.join(f" 'sha256-{base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()}'" for text in inline)
    return ("default-src 'self'; "
            f"script-src 'self' 'wasm-unsafe-eval'{hashes}; "
            "style-src 'self' 'unsafe-inline'; "
            # Figures of imported papers are shown from arXiv.
            "img-src 'self' data: blob: https://arxiv.org; font-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; "
            "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")


class Handler(SimpleHTTPRequestHandler):
    # How much of the request's body has not been read yet.
    unread = 0

    def end_headers(self):
        # The page and its modules are checked with the server on every load
        # (unchanged files answer 304), so after an update a browser never
        # combines the new page with modules it kept from the old version.
        if self.command in ('GET', 'HEAD') and not urlsplit(self.path).path.startswith('/api/'):
            self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
        self.send_header('Content-Security-Policy', content_policy(self.directory))
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)

    def log_message(self, format, *args):
        # Some addresses carry the reader's visitor ID, which is a credential in the places.
        super().log_message('%s', re.sub(r'(visitor=)[^&\s]*', r'\1-', format % args))

    def handle_one_request(self):
        def expire():
            try: self.connection.shutdown(socket.SHUT_RDWR)
            except OSError: pass
        self._header_timer = threading.Timer(getattr(self.server, 'header_timeout', 30), expire)
        self._header_timer.daemon = True
        self._header_timer.start()
        try: return super().handle_one_request()
        except (BrokenPipeError, ConnectionResetError):
            self.close_connection = True
        finally: self._header_timer.cancel()

    def parse_request(self):
        try: return super().parse_request()
        finally: self._header_timer.cancel()

    def body_length(self):
        # Anything that is not a plain number counts as an empty body, which every path refuses.
        length = self.headers.get('Content-Length', '')
        return int(length) if re.fullmatch(r'[0-9]{1,15}', length) else 0

    def read_body(self, length):
        self.unread = 0
        data = self.rfile.read(length)
        if len(data) != length:
            raise ValueError('請求內容不完整。')
        return data

    def discard_body(self):
        # Drain a refused upload without buffering it, or the connection is
        # reset before the browser can read the answer. Socket and total
        # deadlines still apply, and far too much is not waited for.
        length, self.unread = self.unread, 0
        if not length: return
        self.close_connection = True
        if length > MAX_DISCARD: return
        try:
            while length:
                data = self.rfile.read(min(length, 65536))
                if not data: return
                length -= len(data)
        except OSError: pass

    def client(self):
        # Behind the operator's own proxy every request comes from the proxy,
        # which adds the real address last; earlier entries can be made up.
        # A proxy may also add a line of its own instead of extending the reader's.
        if os.environ.get('LINGTYPE_TRUST_PROXY') == '1':
            forwarded = client_key(','.join(self.headers.get_all('X-Forwarded-For', [])).split(',')[-1].strip())
            if forwarded: return forwarded
        return client_key(self.client_address[0]) or self.client_address[0]

    def allowed_request(self, limiter=None):
        limiter, client = limiter or request_limiter, self.client()
        if limiter.allow(client):
            return True
        self.send_json({'error': '請求過於頻繁，請稍後再試。'}, 429, {'Retry-After': str(limiter.seconds_left(client))})
        return False

    def send_error(self, *args, **more):
        self.discard_body()
        super().send_error(*args, **more)

    def send_json(self, data, status=200, headers={}):
        self.discard_body()
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        for name, value in headers.items(): self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def same_origin(self):
        origin = self.headers.get('Origin')
        if not origin:
            return True
        try: parsed = urlsplit(origin)
        except ValueError: return False
        return parsed.scheme in ('http', 'https') and parsed.netloc == self.headers.get('Host') and not parsed.path and not parsed.query and not parsed.fragment

    def read_json(self, length, limit):
        if not 0 < length <= limit: raise ValueError('請求內容過大或空白。')
        data = self.read_body(length)
        try: payload = json.loads(data)
        except (ValueError, RecursionError): payload = None
        if not isinstance(payload, dict): raise ValueError('請求內容無效。')
        return payload

    def places(self):
        # Made on first use, so a server only needs a library. Two first
        # requests at once still share one: setdefault keeps the earlier.
        server = self.server
        return vars(server).get('places') or vars(server).setdefault('places', Places(
            lambda book: (server.library.heading(book) or (None,))[0], homes=lambda code: server.library.has_home(code), books=server.library.get, boards=lambda visitor, code: self.tables().laid(visitor, code)))

    def tables(self):
        server = self.server
        return vars(server).get('tables') or vars(server).setdefault('tables', Tables(server.library.path.with_name('tables.db'), hidden=lambda visitor: self.places().hides(visitor)))

    def post_table(self, action, payload):
        visitor, code = payload.get('visitor'), payload.get('code')
        if action == 'list': return self.tables().list(visitor)
        if action == 'open': return self.tables().open(visitor, payload.get('game'), payload.get('name', ''), payload.get('listed', True), self.client(),
                                                       self.places().across(visitor) if payload.get('seated') is True else '')
        if action == 'report':
            self.server.library.report('table', *self.tables().report(visitor, code, payload.get('person'), self.client()))
            return {'reported':True}
        return self.tables().act(action, visitor, code, payload.get('version', 0), payload.get('move', ''), payload.get('word', ''), payload.get('name', ''), payload.get('news', 0))

    def margin(self):
        server = self.server
        return vars(server).get('margin') or vars(server).setdefault('margin', Margin(server.library))

    def post_margin(self, book, action, payload):
        visitor, section, number, mark, text, identifier = map(payload.get, ('visitor', 'section', 'number', 'mark', 'text', 'id'))
        if action == 'mark':
            self.margin().mark(book, visitor, section, number, mark, text, payload.get('kind'), payload.get('on'))
            return {'saved':True}
        if action == 'note': return {'id':self.margin().write(book, visitor, section, number, mark, text, identifier, payload.get('author', ''), payload.get('language'), payload.get('note'), self.headers.get('X-Comment-Key', ''))}
        if action == 'thank': return {'helpful':self.margin().thank(book, visitor, identifier, payload.get('on'))}
        self.margin().report(book, identifier, visitor, self.client())
        return {'reported':True}

    def characters(self):
        slot = int(time.time() // SLOT_SECONDS)
        return {'slot':slot, 'places':self.server.library.characters(PUBLIC, slot)}

    def _reported(self, place, visitor, room, person):
        target, words = self.places().report(place, visitor, room, person, self.client())
        return target, visitor, words

    def post_place(self, place, action, payload):
        visitor, room, after = payload.get('visitor'), payload.get('room', ''), payload.get('after', 0)
        if action == 'leave': return self.places().leave(place, visitor)
        if action == 'report':
            self.server.library.report('place', *self._reported(place, visitor, room, payload.get('person')))
            return {'reported':True}
        if action == 'relay': return self.places().relay(place, visitor, room, payload.get('action'), payload.get('bookId', ''), payload.get('spot', 'all:0'), payload.get('turn', 0), payload.get('typed', 0), payload.get('done', False))
        if action == 'gather': return self.places().gather(place, visitor, room, payload.get('action'), payload.get('kind', ''), payload.get('passages'), payload.get('items'), payload.get('wait', False), payload.get('round', ''))
        if action == 'round': return self.places().round(place, visitor, room, payload.get('action'), payload.get('round', ''), payload.get('step', 0), payload.get('do', ''), payload.get('value'))
        if action == 'say': return self.places().say(place, visitor, room, payload.get('kind'), payload.get('text'), after, payload.get('wide', 0))
        return self.places().sync(place, visitor, room, payload.get('seat'), payload.get('name', ''), payload.get('look'), payload.get('bookId'), payload.get('typing', False), after, payload.get('at', 0), payload.get('of', 0), payload.get('status', ''), payload.get('note', ''), payload.get('to', ''), self.client(),
                                  payload.get('x'), payload.get('z'), payload.get('turn', 0), payload.get('pet', ''), payload.get('invite', ''), payload.get('near', ''), payload.get('line', ''), payload.get('board', ''),
                                  task=payload.get('task', ''), mood=payload.get('mood', ''), got=payload.get('got', 0), level=payload.get('level', 0), wide=payload.get('wide', 0))

    def extract(self, length):
        """An uploaded document arrives as raw bytes, its file name in the query string."""
        if not 0 < length <= 20_000_000:
            raise ValueError('檔案超過 20 MB 或是空的。')
        name = parse_qs(urlsplit(self.path).query).get('name', [''])[0]
        slots = getattr(self.server, 'large_uploads', None) if length > 2_000_000 else None
        if slots and not slots.acquire(blocking=False): return {'error':'大型檔案匯入忙碌中，請稍後再試。'}, 503
        try:
            data = self.read_body(length)
            # Taken once the file is here, so a slow upload holds up nobody.
            documents = getattr(self.server, 'documents', None) if not slots and name.lower().endswith(DOCUMENTS) else None
            if documents and not documents.acquire(timeout=DOCUMENT_WAIT_SECONDS): return {'error':'文件匯入忙碌中，請稍後再試。'}, 503
            try: return extract_file(name, data), 200
            finally:
                if documents: documents.release()
        finally:
            if slots: slots.release()

    def do_POST(self):
        self.unread = length = self.body_length()
        path = urlsplit(self.path).path
        community = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})/community/(like|comments|react|report|attempts|read|start|presence)', path)
        cover = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})/cover', path)
        margin = re.fullmatch(rf'/api/margins/({MARGIN_BOOK})/(mark|note|thank|report)', path)
        place = re.fullmatch(rf'/api/places/({"|".join(PLACES)})/(sync|say|leave|report|relay|round|gather)', path)
        table = re.fullmatch(rf'/api/tables/(list|open|report|{"|".join(ACTIONS)})', path)
        if path not in ('/api/translate', '/api/workbooks', '/api/extract', '/api/homes', '/api/homes/close', '/api/characters', '/api/characters/report', '/api/week') and not community and not cover and not place and not margin and not table:
            self.send_error(404)
            return
        if not self.same_origin():
            self.send_error(403)
            return
        # Reports are kept, so they are not as frequent as the news of who sits where.
        if not self.allowed_request(places_limiter if place and place[2] not in ('report', 'gather') or table and table[1] not in ('open', 'report') else translate_limiter if path == '/api/translate' else mark_limiter if path == '/api/week' or margin and margin[2] != 'report' else None): return
        if margin and margin[2] != 'report' and not self.allowed_request(mark_day_limiter): return
        try:
            if margin:
                self.send_json(self.post_margin(*margin.groups(), self.read_json(length, 50_000)))
                return
            if path == '/api/week':
                read = self.read_json(length, 1000)
                self.send_json(self.margin().read_week(read.get('visitor'), read.get('week'), read.get('part')))
                return
            if place:
                self.send_json(self.post_place(*place.groups(), self.read_json(length, 100_000 if place[2] == 'gather' else 10_000)))
                return
            if table:
                self.send_json(self.post_table(table[1], self.read_json(length, 10_000)))
                return
            if path == '/api/homes':
                home = self.read_json(length, 100_000)
                self.send_json({'code':self.server.library.save_home(home.get('ownerKey'), home.get('name', ''), home.get('look'), home.get('worn', ''), home.get('books', []), home.get('stats'), home.get('room'))})
                return
            if path == '/api/characters':
                made = self.read_json(length, 10_000)
                ids = self.server.library.save_characters(made.get('ownerKey'), made.get('characters'), made.get('chosen'))
                self.send_json({'ids':ids, **self.characters()})
                return
            if path == '/api/characters/report':
                objection = self.read_json(length, 10_000)
                self.server.library.report_character(objection.get('id'), objection.get('visitor'), self.client())
                self.send_json({'reported':True})
                return
            if path == '/api/homes/close':
                code = self.server.library.close_home(self.read_json(length, 10_000).get('ownerKey'))
                if code: self.places().close_home(code)
                self.send_json({'closed':True})
                return
            if cover:
                # A cover arrives as the raw image; only the owner of the workbook may set it.
                if not 0 < length <= 2_000_000:
                    raise ValueError('封面必須小於 2 MB。')
                version = self.headers.get('X-Cover-Revision')
                if version is not None and not re.fullmatch(r'[0-9]{1,18}', version): raise ValueError('封面版本無效。')
                saved = self.server.library.set_cover(cover.group(1), self.headers.get('X-Owner-Key', ''), self.read_body(length), int(version) if version is not None else None)
                self.send_json({'saved':True} if saved else {'error':'找不到練習冊或沒有修改權限。'}, 200 if saved else 404)
                return
            if path == '/api/extract':
                self.send_json(*self.extract(length))
                return
            payload = self.read_json(length, 2_000_000)
            if community:
                identifier, action = community.groups()
                if action == 'like': self.send_json({'likes':self.server.library.set_like(identifier, payload.get('visitor'), payload.get('liked'))})
                elif action == 'comments': self.send_json({'id':self.server.library.add_comment(identifier, payload.get('author', ''), payload.get('text'), payload.get('commentId'), payload.get('quote', ''), payload.get('look', ''), payload.get('parent', ''), self.headers.get('X-Comment-Key', ''))}, 201)
                elif action == 'react': self.send_json(self.server.library.react(identifier, payload.get('visitor'), payload.get('commentId'), payload.get('kind'), payload.get('on')))
                elif action == 'report':
                    # Without a comment it is the book itself.
                    if 'commentId' in payload: self.server.library.report_comment(identifier, payload['commentId'], payload.get('visitor'))
                    else: self.server.library.report_book(identifier, payload.get('visitor'))
                    self.send_json({'reported':True})
                elif action == 'presence': self.send_json({'others':self.server.library.touch_presence(identifier, payload.get('visitor'))})
                elif action in ('read', 'start'): self.send_json({'count':self.server.library.record_visit(identifier, payload.get('visitor'), action + 's')})
                else:
                    self.server.library.record_attempt(identifier, payload.get('author', ''), payload.get('wpm'), payload.get('accuracy'), payload.get('visitor', ''), payload.get('attemptId'), payload.get('completionOnly', False))
                    self.send_json({'saved':True}, 201)
                return
            if path == '/api/workbooks':
                check_publishable(payload)
                identifier, owner_key = self.server.library.publish(payload, self.headers.get('X-Publication-Id'), self.headers.get('X-Owner-Key'))
                self.send_json({'id':identifier, 'ownerKey':owner_key}, 201)
                return
            translated = translate_sentences(payload.get('sentences'), payload.get('language'))
            result, status = {'translations': translated}, 200
        except PlaceError as error:
            result, status = {'error': str(error)}, error.status
        except StorageFullError as error:
            result, status = {'error': str(error)}, 507
        except CommentRemovedError as error:
            result, status = {'error': str(error)}, 410
        except CoverConflictError as error:
            result, status = {'error': str(error)}, 409
        except PdfPageLimitError as error:
            result, status = {'error': str(error), 'code':'pdf_page_limit'}, 400
        except EpubSpineError as error:
            result, status = {'error': str(error), 'code':'epub_spine_invalid'}, 400
        except (ValueError, AttributeError) as error:
            result, status = {'error': reason(error)}, 400
        # A value of the wrong kind, a number out of range, or something nested too deeply.
        except (TypeError, OverflowError, RecursionError):
            result, status = {'error': '請求內容無效。'}, 400
        except RuntimeError as error:
            result, status = {'error': str(error)}, 502
        except TimeoutError:
            self.close_connection = True
            result, status = {'error': '讀取請求逾時，請重試。'}, 408
        except (URLError, OSError, KeyError):
            result, status = {'error': '無法連線 Google 翻譯，請檢查網路。'}, 502
        except sqlite3.Error:
            result, status = {'error':'無法儲存公開練習冊。'}, 500
        self.send_json(result, status)

    def do_DELETE(self):
        self.unread = self.body_length()
        comment = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})/community/comments/([0-9a-f]{32})', urlsplit(self.path).path)
        if comment:
            if not self.same_origin(): return self.send_error(403)
            if not self.allowed_request(): return
            try: removed = self.server.library.remove_comment(*comment.groups(), self.headers.get('X-Owner-Key', ''), self.headers.get('X-Comment-Key', ''))
            except sqlite3.Error: return self.send_json({'error':'無法刪除留言。'}, 500)
            return self.send_json({'removed':True} if removed else {'error':'找不到留言或沒有刪除權限。'}, 200 if removed else 404)
        note = re.fullmatch(rf'/api/margins/({MARGIN_BOOK})/notes/([0-9a-f]{{32}})', urlsplit(self.path).path)
        if note:
            if not self.same_origin(): return self.send_error(403)
            if not self.allowed_request(mark_limiter): return
            try: removed = self.margin().remove(*note.groups(), self.headers.get('X-Comment-Key', ''))
            except ValueError: removed = False
            except sqlite3.Error: return self.send_json({'error':'無法刪除理解。'}, 500)
            return self.send_json({'removed':True} if removed else {'error':'找不到這則理解或沒有刪除權限。'}, 200 if removed else 404)
        match = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})', urlsplit(self.path).path)
        if not match:
            self.send_error(404)
            return
        if not self.same_origin():
            self.send_error(403)
            return
        if not self.allowed_request(): return
        try:
            removed = self.server.library.unpublish(match.group(1), self.headers.get('X-Owner-Key', ''))
            self.send_json({'removed':True} if removed else {'error':'找不到練習冊或沒有刪除權限。'}, 200 if removed else 404)
        except sqlite3.Error:
            self.send_json({'error':'無法刪除公開練習冊。'}, 500)

    def do_GET(self):
        request = urlsplit(self.path)
        shared = re.fullmatch(r'/book/([0-9a-f]{32})', request.path)
        if request.path == '/api/places':
            if self.allowed_request(places_limiter): self.send_json(self.places().counts())
            return
        margin = re.fullmatch(rf'/api/margins/({MARGIN_BOOK})/(all|[0-9]{{1,4}})', request.path)
        if margin or request.path == '/api/week':
            if not self.allowed_request(margin_limiter): return
            asked = {name:values[0] for name, values in parse_qs(request.query).items()}
            try: return self.send_json(self.margin().read(*margin.groups(), asked.get('visitor', ''), asked.get('language', ''), self.headers.get('X-Comment-Key', ''), asked.get('have', '')) if margin else self.margin().week(asked.get('visitor', '')))
            except ValueError as error: return self.send_json({'error':reason(error)}, 404)
            except sqlite3.Error: return self.send_json({'error':'無法讀取頁邊記號。'}, 500)
        if (shared or request.path.startswith('/api/')) and not self.allowed_request(): return
        if shared:
            try: found = self.server.library.heading(shared.group(1))
            except sqlite3.Error: return self.send_json({'error':'無法讀取公開練習冊。'}, 500)
            body = share_page(shared.group(1), found[0], found[1] or '').encode('utf-8') if found else b''
            self.send_response(200 if found else 302)
            if found: self.send_header('Content-Type', 'text/html; charset=utf-8')
            # The page says that the book is gone, above those there are.
            else: self.send_header('Location', f'/#book-{shared.group(1)}')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        cover_revision = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})/cover-revision', request.path)
        if cover_revision:
            try:
                revision = self.server.library.cover_revision(cover_revision.group(1))
                return self.send_json({'revision':revision} if revision is not None else {'error':'找不到文章。'}, 200 if revision is not None else 404)
            except sqlite3.Error: return self.send_json({'error':'無法讀取封面版本。'}, 500)
        cover = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})/cover', request.path)
        if cover:
            try: found = self.server.library.get_cover(cover.group(1))
            except sqlite3.Error: return self.send_json({'error':'無法讀取封面。'}, 500)
            if not found: return self.send_json({'error':'這本練習冊沒有封面。'}, 404)
            mime, data = found
            self.send_response(200)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-cache')
            self.end_headers()
            self.wfile.write(data)
            return
        community = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})/community', request.path)
        if community:
            try: self.send_json(self.server.library.community(community.group(1), parse_qs(request.query).get('visitor', [''])[0], self.headers.get('X-Comment-Key', '')))
            except ValueError as error: self.send_json({'error':str(error)}, 404)
            except sqlite3.Error: self.send_json({'error':'無法讀取社群資料。'}, 500)
            return
        if request.path == '/api/characters':
            try: return self.send_json(self.characters())
            except sqlite3.Error: return self.send_json({'error':'無法讀取角色。'}, 500)
        home = re.fullmatch(r'/api/homes/([a-z0-9]{8})', request.path)
        if home:
            try: found = self.server.library.home(home.group(1))
            except sqlite3.Error: return self.send_json({'error':'無法讀取小屋。'}, 500)
            return self.send_json(found or {'error':'找不到這間小屋。'}, 200 if found else 404)
        if request.path == '/api/workbooks':
            try:
                params = parse_qs(request.query, keep_blank_values=True)
                page = int(params.get('page', ['1'])[0])
                self.send_json(self.server.library.shelf(query=params.get('query', [''])[0], category=params.get('category', [''])[0], sort=params.get('sort', ['likes'])[0], page=page, visitor=params.get('visitor', [''])[0]))
            except ValueError: self.send_json({'error':'書架查詢無效。'}, 400)
            except sqlite3.Error: self.send_json({'error':'無法讀取公開練習冊。'}, 500)
            return
        match = re.fullmatch(r'/api/workbooks/([0-9a-f]{32})', request.path)
        if match:
            try:
                workbook = self.server.library.get(match.group(1))
                self.send_json(workbook if workbook else {'error':'找不到這本練習冊。'}, 200 if workbook else 404)
            except sqlite3.Error: self.send_json({'error':'無法讀取公開練習冊。'}, 500)
            return
        if request.path not in ('/api/import', '/api/arxiv'):
            return super().do_GET()
        slots = getattr(self.server, 'imports', None)
        if slots and not slots.acquire(blocking=False): return self.send_json({'error':'網址匯入忙碌中，請稍後再試。'}, 503)
        try:
            url = parse_qs(request.query).get('url', [''])[0]
            answer = self.import_arxiv(url) if request.path == '/api/arxiv' else self.import_url(url)
        finally:
            if slots: slots.release()
        self.send_json(*answer)

    def import_arxiv(self, url):
        try:
            url = canonical_url(url)
            req = Request(url, headers={'User-Agent': 'Lingtype/1.0 (personal reading tool)', 'Accept': 'text/html'})
            deadline = time.monotonic() + ARXIV_SECONDS
            with build_opener(ArxivRedirect).open(req, timeout=20) as response:
                content = b''
                # The timeout is for each wait alone, so the time in all is watched here.
                while len(content) <= 5_000_000 and (part := response.read1(65536)):
                    content += part
                    if time.monotonic() > deadline: raise TimeoutError
                if len(content) > 5_000_000:
                    raise ValueError('論文 HTML 超過 5 MB，無法匯入。')
            return parse_article(content.decode('utf-8', errors='replace'), url), 200
        except ValueError as error:
            return {'error': reason(error, '無法讀取這個網址。')}, 400
        except (HTTPError, URLError, TimeoutError, OSError, HTTPException) as error:
            return {'error': fetch_error_message(error)}, 502

    def import_url(self, url):
        """One address box for everything: arXiv papers keep their sections, YouTube gives its subtitles, other pages their article."""
        try:
            if (urlsplit(url.strip()).hostname or '').lower() == 'arxiv.org': return self.import_arxiv(url)
            return youtube_transcript(url) if youtube_id(url) else fetch_article(url), 200
        except ValueError as error:
            return {'error': reason(error, '無法讀取這個網址。')}, 400
        except RuntimeError as error:
            return {'error': str(error)}, 502
        except (HTTPError, URLError, TimeoutError, OSError) as error:
            return {'error': f'無法讀取這個網址：{getattr(error, "reason", error)}'}, 502


if __name__ == '__main__':
    handler = partial(Handler, directory=str(Path(__file__).resolve().parent / 'site'))
    host = os.environ.get('LINGTYPE_HOST', '127.0.0.1')
    port = int(os.environ.get('LINGTYPE_PORT', '8765'))
    server = BoundedHTTPServer((host, port), handler,
        max_workers=int(os.environ.get('LINGTYPE_MAX_CONNECTIONS', '64')),
        max_large_uploads=int(os.environ.get('LINGTYPE_MAX_LARGE_UPLOADS', '4')),
        max_documents=int(os.environ.get('LINGTYPE_MAX_DOCUMENTS', '6')),
        max_imports=int(os.environ.get('LINGTYPE_MAX_IMPORTS', '8')),
        idle_timeout=float(os.environ.get('LINGTYPE_IDLE_TIMEOUT', '15')),
        header_timeout=float(os.environ.get('LINGTYPE_HEADER_TIMEOUT', '30')),
        request_timeout=float(os.environ.get('LINGTYPE_REQUEST_TIMEOUT', '300')))
    server.library = PublicLibrary(Path(os.environ.get('LINGTYPE_DATA_DIR', Path(__file__).resolve().parent / '.lingtype')) / 'public.db')
    # The bundled novels and papers; an empty LINGTYPE_LIBRARY_DIR starts with an empty shelf.
    library = os.environ.get('LINGTYPE_LIBRARY_DIR', str(Path(__file__).resolve().parent / 'library'))
    if library:
        try:
            print(f'Lingtype: {len(server.library.seed(library))} bundled books on the shelf', flush=True)
        except StorageFullError as error:
            print(f'Lingtype: bundled books were not added: {error}', flush=True)
    print(f'Lingtype: http://{host}:{port}', flush=True)
    server.serve_forever()
