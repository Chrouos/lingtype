"""Persistent, explicitly published Lingtype workbooks."""
import json
import hashlib
import math
import re
import secrets
import sqlite3
import threading
import time
import unicodedata
import uuid
from collections import Counter, OrderedDict
from contextlib import closing
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path

from measure import VERSION, measure

# From the short stories to the first whole book: the bundled books in the order a new reader is led through them.
PATH = ('first-tales', 'tales-from-many-lands', 'people-worth-knowing', 'short-fables', 'wizard-of-oz')
MAX_WORKBOOK_SECTIONS = 4000


class CoverConflictError(Exception):
    """A cover changed after the client read its version."""


def seed_id(name):
    """The shelf ID of a book bundled with the server, the same on every server."""
    return hashlib.sha256(f'lingtype-library:{name}'.encode()).hexdigest()[:32]


def validate_workbook(workbook):
    if not isinstance(workbook, dict) or workbook.get('format') != 'lingtype-workbook' or type(workbook.get('version')) is not int or workbook['version'] != 1:
        raise ValueError('練習冊格式不支援。')
    raw = json.dumps(workbook, ensure_ascii=False, allow_nan=False)
    if len(raw.encode('utf-8')) > 2_000_000:
        raise ValueError('練習冊超過 2 MB。')
    item = workbook.get('lesson')
    if not isinstance(item, dict) or not isinstance(item.get('title'), str) or not item['title'].strip() or len(item['title']) > 200:
        raise ValueError('練習冊名稱無效。')
    if not isinstance(item.get('text'), str) or not item['text'].strip() or len(item['text']) > 1_000_000:
        raise ValueError('練習冊文章無效。')
    words = item.get('words')
    if not isinstance(words, list) or len(words) > 5000:
        raise ValueError('練習冊單字格式無效。')
    authors = item.get('authors', [])
    if not isinstance(authors, list) or len(authors) > 5000 or any(not isinstance(author, str) or len(author) > 200 for author in authors):
        raise ValueError('練習冊作者格式無效。')
    for word in words:
        if not isinstance(word, list) or len(word) != 4 or any(not isinstance(v, str) or len(v) > 500 for v in word) or not re.fullmatch(r"[A-Za-z]+(?:['’][A-Za-z]+)*", word[0]):
            raise ValueError('練習冊單字格式無效。')
    translations = item.get('translations', {})
    if not isinstance(translations, dict) or any(not isinstance(translations.get(k, ''), str) or len(translations.get(k, '')) > 1_000_000 for k in ('zh', 'ja', 'ko')):
        raise ValueError('練習冊翻譯格式無效。')
    sections = item.get('sections', [])
    if not isinstance(sections, list) or len(sections) > MAX_WORKBOOK_SECTIONS or any(not isinstance(s, dict) or not isinstance(s.get('title'), str) or len(s['title']) > 200 or not isinstance(s.get('text'), str) or not s['text'].strip() or len(s['text']) > 1_000_000 for s in sections):
        raise ValueError('練習冊章節格式無效。')
    for key, limit in (('formulas', 6000), ('figures', 500)):
        values = item.get(key, [])
        if not isinstance(values, list) or len(values) > limit or any(not isinstance(v, dict) for v in values):
            raise ValueError('練習冊圖表或公式格式無效。')
    return raw


# What a reader may put on everyone's shelf: licences that let anyone copy, translate and sell a text.
OPEN_LICENSE = re.compile(r"(?:License: )?(?:Public domain(?: \([^()]*\))?|CC0(?: 1\.0)?|CC Zero(?: 1\.0)?|CC BY(?:-SA)?(?: \d\.\d)?|Shared by the author)", re.I)
ENGLISH_WORDS = frozenset('the of and to a in is was that it he she i you for on with as his her at be this had not but have from they are by we my'.split())


def check_publishable(workbook):
    """Refuse a book that may not be shared, or that is not in the language the library teaches."""
    lesson = workbook.get('lesson') if isinstance(workbook, dict) else None
    if not isinstance(lesson, dict): raise ValueError('練習冊格式不支援。')
    if not isinstance(lesson.get('license'), str) or not OPEN_LICENSE.fullmatch(lesson['license'].strip()):
        raise ValueError('圖書館只收公版、CC0、CC BY、CC BY-SA，或作者自己公開的書。')
    # The common words of English make up over a third of its prose; ten in a hundred leaves room for papers and lists.
    words = re.findall(r"[^\W\d_]+", str(lesson.get('text', ''))[:20000].lower())
    if lesson.get('language') != 'en' or (len(words) >= 100 and sum(word in ENGLISH_WORDS for word in words) < len(words) / 10):
        raise ValueError('圖書館目前只收英文書。')


VISITOR = re.compile(r'[0-9a-f]{32}')
# A character's look: one digit for each part of the figure.
# One digit for each part; tops and hats also have four from the shop (site/purse.mjs).
LOOK = re.compile(r'[0-7][0-9a-k][0-9a-f]{3}[0-9a-i]')
# A reader's pet and how their room is done up, as in site/decor.mjs and site/purse.mjs.
ROOM = {part:re.compile(allowed) for part, allowed in {
    'pet':'cat|shiba|rabbit|fox|penguin|owl', 'chairs':'chairs(-(forest|navy|honey))?', 'rug':'rug(-(ocean|moss|stars))?',
    'wall':'wall(-(rose|sage|dusk))?', 'place':'[0-9ab]{6}', 'paint':'[0-9a][0-5][0-4][0-5]',
    'set':'[0-6]{2}[1-6][0-4][0-3][0-4][01][0-6]'}.items()}
# What readers pass to each other to meet: a private room or a home.
MAX_REPORTS = 2000
CODE = re.compile(r'[a-z0-9]{8}')
WORN = ('', 'scarf', 'glasses', 'bow', 'nightcap', 'flower', 'crown')
# Beyond what anyone can type, so only nonsense is refused.
HOME_STATS = {'chars':1_000_000_000, 'minutes':10_000_000, 'days':36_500}
# What someone sitting in a place can be seen doing.
EMOTES = ('book', 'tea', 'think', 'write', 'music', 'stretch', 'wave', 'heart', 'laugh', 'cheer', 'dance', 'sleep')
CHARACTER = re.compile(r'[0-9a-f]{16}')
MAX_CHARACTERS = 5
CHARACTER_LINE = 60
# Characters change places when the clock enters the next slot, as the people out of books do (site/moment.mjs).
SLOT_SECONDS = 20 * 60
CHARACTERS_PER_PLACE = 2
# Readers at this many addresses have to object before a character stays away for a day.
REPORTS_TO_HIDE = 2
HIDE_SECONDS = 24 * 3600
REACTIONS = ('heart', 'clap', 'laugh', 'idea')
# Control characters, line breaks and text direction overrides would disturb
# everyone else's page, and an unpaired surrogate cannot be sent as UTF-8.
UNPRINTABLE = re.compile('[\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069\ud800-\udfff]')
# Faster than any sustained human typing: such a run was pasted or scripted and is kept out of rankings.
MAX_WPM = 250


def printable(text):
    return UNPRINTABLE.sub(' ', text)


def printable_lines(text):
    return '\n'.join(map(printable, text.splitlines()))


def _author(name):
    return printable(name).strip() or '匿名讀者'


def reader_name(name):
    name = printable(name).strip() if isinstance(name, str) else None
    if name is None or len(name) > 40: raise ValueError('名稱不能超過 40 字。')
    return name or '匿名讀者'


def _home_owner(owner_key):
    if not isinstance(owner_key, str) or not 32 <= len(owner_key) <= 200: raise ValueError('小屋識別資料無效。')
    return hashlib.sha256(owner_key.encode()).hexdigest()


def summarize(lesson):
    """What a shelf shows without loading the whole text: an opening excerpt, the category and the length."""
    text = lesson.get('text', '') if isinstance(lesson, dict) else ''
    excerpt = printable(' '.join(text.split())[:240])
    category = lesson.get('category') if isinstance(lesson, dict) and isinstance(lesson.get('category'), str) else ''
    return excerpt, category.strip()[:40], len(re.findall(r"[A-Za-z]+(?:['’][A-Za-z]+)*", text))


def difficulty(lesson):
    """How hard the English is (measure.py), as the shelf keeps it, with what it was counted by."""
    text = lesson.get('text', '') if isinstance(lesson, dict) else ''
    return json.dumps({**measure(text), 'by':VERSION}, separators=(',', ':'))


def told(kept):
    found = json.loads(kept or '{}')
    return {name:found[name] for name in ('sentence', 'new')} if found.get('words') else None


def completion_rate(starts, completions):
    return min(100, round(completions / starts * 100)) if starts else None


def _search_terms(query):
    # Every term is an AND condition, so repeats do not change the result.
    # Preserve first occurrence order for short-circuiting and predictable work.
    return list(dict.fromkeys(query.lower().split()))


def _fold(text):
    """Only the lowercase letters and digits of a text, so a quote copied from the page matches the original typography."""
    # Fold each distinct character once: normalizing a whole text takes
    # quadratic time on a long run of combining marks. The page types × as x.
    folded = {char: ''.join(filter(str.isalnum, unicodedata.normalize('NFKD', char).lower())) for char in set(text)}
    if '×' in folded: folded['×'] = 'x'
    return ''.join(map(folded.__getitem__, text))


def _printed(lesson):
    """The lesson's text as the page quotes it: each formula mark replaced by its TeX."""
    formulas = lesson.get('formulas')
    if not isinstance(formulas, list): return lesson['text']
    tex = {0xE000 + i: str(formula.get('tex', '')) for i, formula in enumerate(formulas[:0x1900]) if isinstance(formula, dict)}
    return lesson['text'].translate(tex)


class Presence:
    """Who is reading which book now, from heartbeats; kept only in memory."""

    def __init__(self, clock=time.monotonic, seconds=90, limit=10_000):
        self.clock, self.seconds, self.limit = clock, seconds, limit
        # Oldest heartbeat first, so both expiry and the limit remove from the front.
        self.seen = OrderedDict()
        self.lock = threading.Lock()

    def touch(self, identifier, visitor):
        with self.lock:
            self.seen[identifier, visitor] = self.clock()
            self.seen.move_to_end((identifier, visitor))
            if len(self.seen) > self.limit: self.seen.popitem(last=False)

    def readers(self, without=''):
        """Current readers of each book, leaving out one visitor."""
        with self.lock:
            now = self.clock()
            while self.seen and now - next(iter(self.seen.values())) >= self.seconds: self.seen.popitem(last=False)
            return Counter(identifier for identifier, visitor in self.seen if visitor != without)


# Count UTF-8 payloads and a conservative per-record allowance for community
# metadata. SQLite's file also has page/index overhead; this is a content quota.
def _bytes(value):
    return len(value.encode('utf-8'))


class StorageFullError(ValueError):
    """Capacity may become available after existing content is removed."""


class CommentRemovedError(ValueError):
    """A previously accepted comment was removed; its ID cannot be reused."""


def _usage_expression(table, row):
    columns = {
        'books': ('payload',), 'covers': ('data',), 'retired_books': ('id',),
        'likes': ('book_id', 'visitor'), 'reads': ('book_id', 'visitor', 'created'),
        'starts': ('book_id', 'visitor', 'created'),
        'comments': ('id', 'book_id', 'author', 'text', 'created', 'quote', 'look', 'parent', 'owner_hash'),
        'reactions': ('comment_id', 'visitor', 'kind'),
        'homes': ('code', 'owner_hash', 'name', 'look', 'worn', 'books', 'stats', 'updated', 'room'),
        'characters': ('id', 'owner_hash', 'name', 'look', 'line', 'does', 'book', 'updated'),
        'retired_comments': ('id', 'book_id'),
        'margin_marks': ('book_id', 'section', 'number', 'mark', 'visitor', 'kind', 'created'),
        'margin_notes': ('id', 'book_id', 'section', 'number', 'mark', 'visitor', 'author', 'language', 'text', 'created', 'owner_hash'),
        'margin_thanks': ('note_id', 'visitor'),
        'retired_notes': ('id', 'book_id'),
        'week_reads': ('week', 'part', 'visitor', 'book_id'),
        'attempts': ('id', 'book_id', 'author', 'created', 'visitor'),
    }[table]
    lengths = [f'LENGTH(CAST({row}.{column} AS BLOB))' for column in columns]
    if table not in ('books', 'covers'): lengths.append('64')
    return ' + '.join(lengths)


def _comment_owner(key):
    """What is kept of the key a comment was written with; comments from before there were keys have none."""
    if key == '': return ''
    if not isinstance(key, str) or not re.fullmatch(r'[0-9a-f]{64}', key): raise ValueError('留言識別資料無效。')
    return hashlib.sha256(key.encode()).hexdigest()


def _check_capacity(db, maximum, additional):
    if additional > 0 and db.execute('SELECT bytes FROM content_usage WHERE id = 1').fetchone()[0] + additional > maximum:
        raise StorageFullError('公開練習冊儲存空間已滿。')


def _delete_book_dependents(db, identifier):
    for table in ('likes', 'comments', 'attempts', 'covers', 'reads', 'starts', 'margin_marks', 'margin_notes', 'week_reads'):
        db.execute(f'DELETE FROM {table} WHERE book_id = ?', (identifier,))
    # The retired book ID already prevents any delayed comment being reposted
    # through a later reuse of that ID. Its individual comment tombstones can go.
    db.execute('DELETE FROM retired_comments WHERE book_id = ?', (identifier,))
    db.execute('DELETE FROM retired_notes WHERE book_id = ?', (identifier,))


class PublicLibrary:
    def __init__(self, path, max_bytes=100_000_000, clock=time.monotonic):
        self.path = Path(path)
        self.max_bytes = max_bytes
        self.presence = Presence(clock)
        self.clock = clock
        # Who objected to which character, and until when it stays away; kept only in memory.
        self.objections, self.hidden = {}, {}
        self.characters_lock = threading.Lock()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            db.execute('CREATE TABLE IF NOT EXISTS books (id TEXT PRIMARY KEY, title TEXT NOT NULL, created TEXT NOT NULL, payload TEXT NOT NULL, owner_hash TEXT)')
            db.execute('CREATE TABLE IF NOT EXISTS retired_books (id TEXT PRIMARY KEY)')
            columns = {row[1] for row in db.execute('PRAGMA table_info(books)')}
            if 'owner_hash' not in columns: db.execute('ALTER TABLE books ADD COLUMN owner_hash TEXT')
            db.execute('CREATE TABLE IF NOT EXISTS likes (book_id TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY (book_id, visitor))')
            db.execute('CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, book_id TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL)')
            missing = {'quote', 'look', 'parent', 'owner_hash'} - {row[1] for row in db.execute('PRAGMA table_info(comments)')}
            for column in missing: db.execute(f"ALTER TABLE comments ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
            if missing:
                # The older triggers do not count these columns; they are created again
                # below in this transaction. Usage so far stays right: all are empty.
                for event in ('insert', 'delete', 'update'): db.execute(f'DROP TRIGGER IF EXISTS usage_comments_{event}')
            db.execute('CREATE TABLE IF NOT EXISTS reactions (comment_id TEXT NOT NULL, visitor TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (comment_id, kind, visitor))')
            db.execute('CREATE TABLE IF NOT EXISTS homes (code TEXT PRIMARY KEY, owner_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, look TEXT NOT NULL, worn TEXT NOT NULL, books TEXT NOT NULL, stats TEXT NOT NULL, updated TEXT NOT NULL)')
            if 'room' not in {row[1] for row in db.execute('PRAGMA table_info(homes)')}:
                db.execute("ALTER TABLE homes ADD COLUMN room TEXT NOT NULL DEFAULT ''")
                # Created again below, counting the new column.
                for event in ('insert', 'delete', 'update'): db.execute(f'DROP TRIGGER IF EXISTS usage_homes_{event}')
            # Every character with out = 1 may be the one its maker sends into the world.
            db.execute('CREATE TABLE IF NOT EXISTS characters (id TEXT PRIMARY KEY, owner_hash TEXT NOT NULL, name TEXT NOT NULL, look TEXT NOT NULL, line TEXT NOT NULL, does TEXT NOT NULL, book TEXT NOT NULL, out INTEGER NOT NULL, updated TEXT NOT NULL)')
            db.execute('CREATE INDEX IF NOT EXISTS characters_owner ON characters (owner_hash)')
            db.execute('CREATE TABLE IF NOT EXISTS reports (kind TEXT NOT NULL, target TEXT NOT NULL, visitor TEXT NOT NULL, words TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (kind, target, visitor))')
            # What margin.py keeps: marks and notes at the sentences of a book, and who has read which part of the week's reading.
            db.execute('CREATE TABLE IF NOT EXISTS margin_marks (book_id TEXT NOT NULL, section TEXT NOT NULL, number INTEGER NOT NULL, mark TEXT NOT NULL, visitor TEXT NOT NULL, kind TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (book_id, section, number, mark, kind, visitor)) WITHOUT ROWID')
            db.execute('CREATE TABLE IF NOT EXISTS margin_notes (id TEXT PRIMARY KEY, book_id TEXT NOT NULL, section TEXT NOT NULL, number INTEGER NOT NULL, mark TEXT NOT NULL, visitor TEXT NOT NULL, author TEXT NOT NULL, language TEXT NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL, owner_hash TEXT NOT NULL, UNIQUE (book_id, section, number, mark, visitor))')
            db.execute('CREATE TABLE IF NOT EXISTS margin_thanks (note_id TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY (note_id, visitor)) WITHOUT ROWID')
            db.execute('CREATE TABLE IF NOT EXISTS retired_notes (id TEXT PRIMARY KEY, book_id TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS week_reads (week INTEGER NOT NULL, part INTEGER NOT NULL, visitor TEXT NOT NULL, book_id TEXT NOT NULL, PRIMARY KEY (week, part, visitor)) WITHOUT ROWID')
            db.execute('CREATE TABLE IF NOT EXISTS retired_comments (id TEXT PRIMARY KEY, book_id TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, book_id TEXT NOT NULL, author TEXT NOT NULL, wpm REAL NOT NULL, accuracy REAL NOT NULL, created TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS covers (book_id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL)')
            cover_columns = {row[1] for row in db.execute('PRAGMA table_info(covers)')}
            if 'revision' not in cover_columns: db.execute('ALTER TABLE covers ADD COLUMN revision INTEGER NOT NULL DEFAULT 0')
            if 'protected' not in cover_columns: db.execute('ALTER TABLE covers ADD COLUMN protected INTEGER NOT NULL DEFAULT 0')
            # A reader is counted once per book when they open it, and once more when they start typing it.
            db.execute('CREATE TABLE IF NOT EXISTS reads (book_id TEXT NOT NULL, visitor TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (book_id, visitor))')
            db.execute('CREATE TABLE IF NOT EXISTS starts (book_id TEXT NOT NULL, visitor TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (book_id, visitor))')
            if 'visitor' not in {row[1] for row in db.execute('PRAGMA table_info(attempts)')}: db.execute("ALTER TABLE attempts ADD COLUMN visitor TEXT NOT NULL DEFAULT ''")
            if 'ranked' not in {row[1] for row in db.execute('PRAGMA table_info(attempts)')}: db.execute('ALTER TABLE attempts ADD COLUMN ranked INTEGER NOT NULL DEFAULT 1')
            db.execute('CREATE INDEX IF NOT EXISTS comments_book_created ON comments (book_id, created DESC)')
            # Finds a book's top-level comments, and the replies to one of them.
            db.execute('CREATE INDEX IF NOT EXISTS comments_thread ON comments (book_id, parent, created DESC)')
            # The shelf's latest comments span all books; the per-book index
            # cannot provide that order and otherwise requires a full sort.
            db.execute('CREATE INDEX IF NOT EXISTS comments_created ON comments (created DESC)')
            # Also finds a reader's latest run of a book without reading the others.
            db.execute('CREATE INDEX IF NOT EXISTS attempts_reader_latest ON attempts (book_id, visitor, created)')
            db.execute('DROP INDEX IF EXISTS attempts_book_visitor')
            # The shelf's last seven days and latest events read only recent rows.
            db.execute("CREATE INDEX IF NOT EXISTS attempts_finished ON attempts (created DESC, book_id, visitor) WHERE visitor != ''")
            db.execute('CREATE INDEX IF NOT EXISTS starts_created ON starts (created, visitor)')
            # Match the ranking's reader grouping so SQLite can group in index
            # order; unranked completion-only records need not occupy this index.
            db.execute("CREATE INDEX IF NOT EXISTS attempts_ranked_reader ON attempts (book_id, (CASE WHEN visitor != '' THEN visitor ELSE id END), wpm DESC, created ASC) WHERE ranked = 1")
            for column, kind in (('summary', 'TEXT'), ('category', 'TEXT'), ('words', 'INTEGER'), ('authors', 'TEXT'), ('measure', 'TEXT')):
                if column not in columns: db.execute(f'ALTER TABLE books ADD COLUMN {column} {kind}')
            for identifier, payload in db.execute('SELECT id, payload FROM books WHERE summary IS NULL').fetchall():
                db.execute('UPDATE books SET summary = ?, category = ?, words = ? WHERE id = ?', (*summarize(json.loads(payload).get('lesson', {})), identifier))
            for identifier, payload in db.execute('SELECT id, payload FROM books WHERE authors IS NULL').fetchall():
                authors = json.loads(payload).get('lesson', {}).get('authors', [])
                if not isinstance(authors, list): authors = []
                authors = [author.strip() for author in authors if isinstance(author, str) and 0 < len(author.strip()) <= 200][:4]
                db.execute('UPDATE books SET authors = ? WHERE id = ?', (json.dumps(authors, ensure_ascii=False), identifier))
            for identifier, payload in db.execute('SELECT id, payload FROM books WHERE measure IS NULL OR substr(measure, -11) != ?', (f'"{VERSION}"}}',)).fetchall():
                db.execute('UPDATE books SET measure = ? WHERE id = ?', (difficulty(json.loads(payload).get('lesson', {})), identifier))
            db.execute('CREATE INDEX IF NOT EXISTS books_shared ON books (created DESC) WHERE owner_hash IS NOT NULL')
            # Triggers keep accounting correct across inserts, updates, deletions,
            # retries and multiple server processes, without scanning every table
            # on each community request. Existing databases are counted once.
            tables = ('books', 'retired_books', 'covers', 'likes', 'reads', 'starts', 'comments', 'reactions', 'retired_comments', 'attempts', 'homes', 'characters', 'margin_marks', 'margin_notes', 'margin_thanks', 'retired_notes', 'week_reads')
            db.execute('CREATE TABLE IF NOT EXISTS content_usage (id INTEGER PRIMARY KEY CHECK(id = 1), bytes INTEGER NOT NULL)')
            if not db.execute('SELECT 1 FROM content_usage WHERE id = 1').fetchone():
                used = sum(db.execute(f'SELECT COALESCE(SUM({_usage_expression(table, table)}), 0) FROM {table}').fetchone()[0] for table in tables)
                db.execute('INSERT INTO content_usage VALUES (1, ?)', (used,))
            for table in tables:
                old, new = _usage_expression(table, 'OLD'), _usage_expression(table, 'NEW')
                db.execute(f'CREATE TRIGGER IF NOT EXISTS usage_{table}_insert AFTER INSERT ON {table} BEGIN UPDATE content_usage SET bytes = bytes + {new} WHERE id = 1; END')
                db.execute(f'CREATE TRIGGER IF NOT EXISTS usage_{table}_delete AFTER DELETE ON {table} BEGIN UPDATE content_usage SET bytes = bytes - ({old}) WHERE id = 1; END')
                db.execute(f'CREATE TRIGGER IF NOT EXISTS usage_{table}_update AFTER UPDATE ON {table} BEGIN UPDATE content_usage SET bytes = bytes + {new} - ({old}) WHERE id = 1; END')
            # Keep the decision even if a timed-out POST arrives after an owner
            # or operator deletes the comment, including on book deletion.
            db.execute('CREATE TRIGGER IF NOT EXISTS comments_retire AFTER DELETE ON comments BEGIN INSERT OR IGNORE INTO retired_comments (id, book_id) VALUES (OLD.id, OLD.book_id); END')
            # However a comment is removed, its replies and reactions go with it. These
            # are two triggers because one does not run again for the replies it removes.
            db.execute('CREATE TRIGGER IF NOT EXISTS comments_reactions AFTER DELETE ON comments BEGIN DELETE FROM reactions WHERE comment_id = OLD.id; END')
            db.execute('CREATE TRIGGER IF NOT EXISTS comments_replies AFTER DELETE ON comments BEGIN DELETE FROM comments WHERE book_id = OLD.book_id AND parent = OLD.id; END')
            db.execute('CREATE TRIGGER IF NOT EXISTS notes_retire AFTER DELETE ON margin_notes BEGIN DELETE FROM margin_thanks WHERE note_id = OLD.id; INSERT OR IGNORE INTO retired_notes (id, book_id) VALUES (OLD.id, OLD.book_id); END')
            db.execute('CREATE TRIGGER IF NOT EXISTS books_retire AFTER DELETE ON books BEGIN INSERT OR IGNORE INTO retired_books (id) VALUES (OLD.id); END')

    def publish(self, workbook, identifier=None, owner_key=None):
        raw = validate_workbook(workbook)
        # What the shelf shows to everyone; the text itself stays as it was shared.
        lesson = workbook['lesson']
        shown = {**lesson, 'title':printable(lesson['title'])}
        if 'authors' in lesson: shown['authors'] = list(map(printable, lesson['authors']))
        if isinstance(lesson.get('category'), str): shown['category'] = printable(lesson['category'])
        if shown != lesson:
            workbook = {**workbook, 'lesson':shown}
            raw = validate_workbook(workbook)
        if identifier is None and owner_key is None:
            identifier = uuid.uuid4().hex
            owner_key = secrets.token_urlsafe(32)
        elif not isinstance(identifier, str) or not VISITOR.fullmatch(identifier) or not isinstance(owner_key, str) or not re.fullmatch(r'[0-9a-f]{64}', owner_key):
            raise ValueError('公開練習冊識別資料無效。')
        owner_hash = hashlib.sha256(owner_key.encode()).hexdigest()
        created, hard = datetime.now(timezone.utc).isoformat(), difficulty(workbook['lesson'])
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if db.execute('SELECT 1 FROM retired_books WHERE id = ?', (identifier,)).fetchone():
                raise ValueError('這本公開練習冊已下架，請使用新的分享連結。')
            existing = db.execute('SELECT payload, owner_hash FROM books WHERE id = ?', (identifier,)).fetchone()
            if existing:
                if existing != (raw, owner_hash): raise ValueError('公開練習冊識別資料已使用。')
                return identifier, owner_key
            _check_capacity(db, self.max_bytes, _bytes(raw))
            authors = [author.strip() for author in workbook['lesson'].get('authors', []) if author.strip()][:4]
            db.execute('INSERT INTO books (id, title, created, payload, owner_hash, summary, category, words, authors, measure) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', (identifier, workbook['lesson']['title'].strip(), created, raw, owner_hash, *summarize(workbook['lesson']), json.dumps(authors, ensure_ascii=False), hard))
        return identifier, owner_key

    def seed(self, directory):
        """Publish the books that come with the server (see build_library.py).

        Each file keeps the same ID on every server. A book has no owner key, so
        only an operator can remove it, and a removed book is not restored. A
        changed file replaces the earlier text while keeping readers' likes,
        comments and rankings. Returns the IDs of the books on the shelf."""
        directory = Path(directory)
        published = []
        for path in sorted(directory.glob('*.json')) if directory.is_dir() else []:
            workbook = json.loads(path.read_text(encoding='utf-8'))
            raw = validate_workbook(workbook)
            identifier = seed_id(path.stem)
            lesson = workbook['lesson']
            authors = json.dumps([author.strip() for author in lesson.get('authors', []) if author.strip()][:4], ensure_ascii=False)
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute('BEGIN IMMEDIATE')
                if db.execute('SELECT 1 FROM retired_books WHERE id = ?', (identifier,)).fetchone(): continue
                existing = db.execute('SELECT payload, owner_hash FROM books WHERE id = ?', (identifier,)).fetchone()
                if existing and existing[1] is not None: continue
                if not existing or existing[0] != raw:
                    _check_capacity(db, self.max_bytes, _bytes(raw) - (_bytes(existing[0]) if existing else 0))
                if not existing:
                    db.execute('INSERT INTO books (id, title, created, payload, owner_hash, summary, category, words, authors, measure) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)', (identifier, lesson['title'].strip(), datetime.now(timezone.utc).isoformat(), raw, *summarize(lesson), authors, difficulty(lesson)))
                elif existing[0] != raw:
                    db.execute('UPDATE books SET title = ?, payload = ?, summary = ?, category = ?, words = ?, authors = ?, measure = ? WHERE id = ?', (lesson['title'].strip(), raw, *summarize(lesson), authors, difficulty(lesson), identifier))
            published.append(identifier)
        return published

    def _page_books(self, query='', category='', sort='likes', page=1, page_size=24, visitor=''):
        """Filter and sort the whole library before returning a bounded page."""
        if (not isinstance(query, str) or len(query) > 200 or not isinstance(category, str) or len(category) > 40
                or sort not in ('likes', 'reads', 'completion', 'new') or type(page) is not int or not 1 <= page <= 1_000_000
                or type(page_size) is not int or not 1 <= page_size <= 100):
            raise ValueError('書架查詢無效。')
        words = _search_terms(query)
        filters, args = [], []
        if category:
            filters.append('b.category = ?')
            args.append(category)
        if words:
            filters.append('book_matches(b.title, b.summary, b.category, b.payload)')
        where = ' WHERE ' + ' AND '.join(filters) if filters else ''
        order = {
            'likes':'likes DESC, reads DESC, created DESC, id DESC',
            'reads':'reads DESC, likes DESC, created DESC, id DESC',
            'completion':'COALESCE(rate, -1) DESC, starts DESC, created DESC, id DESC',
            'new':'created DESC, id DESC',
        }[sort]
        with closing(sqlite3.connect(self.path)) as db:
            def book_matches(title, summary, category, payload):
                # Most matches can be decided from the already-stored excerpt;
                # parse the workbook only when a term may occur later in it.
                head = f'{title} {summary or ""} {category or ""}'.lower()
                missing = [word for word in words if word not in head]
                if not missing: return True
                text = json.loads(payload)['lesson']['text'].lower()
                return all(word in text for word in missing)
            db.create_function('book_matches', 4, book_matches)
            db.create_function('completion_rate', 2, completion_rate)
            total = db.execute('SELECT COUNT(*) FROM books b' + where, args).fetchone()[0]
            all_categories = [row[0] for row in db.execute("SELECT DISTINCT category FROM books WHERE category IS NOT NULL AND category != '' ORDER BY category")]
            rows = db.execute("""WITH stats AS (SELECT b.id, b.title, b.created, b.summary, b.category, b.words,
                (SELECT COUNT(*) FROM likes WHERE book_id = b.id) AS likes,
                (SELECT COUNT(*) FROM reads WHERE book_id = b.id) AS reads,
                (SELECT COUNT(*) FROM starts WHERE book_id = b.id) AS starts,
                (SELECT COUNT(DISTINCT visitor) FROM attempts WHERE book_id = b.id AND visitor != '') AS completions,
                (SELECT COUNT(*) FROM attempts WHERE book_id = b.id) AS practice_count,
                (SELECT COUNT(*) FROM comments WHERE book_id = b.id) AS comments,
                EXISTS (SELECT 1 FROM covers WHERE book_id = b.id) AS has_cover, b.authors, b.measure
                FROM books b""" + where + """), rated AS (SELECT *, completion_rate(starts, completions) AS rate FROM stats)
                SELECT * FROM rated ORDER BY """ + order + ' LIMIT ? OFFSET ?', [*args, page_size, (page - 1) * page_size]).fetchall()
        reading = self.presence.readers(without=visitor)
        books = [{'id':r[0], 'title':r[1], 'createdAt':r[2], 'summary':r[3] or '', 'category':r[4] or '', 'words':r[5] or 0, 'likes':r[6], 'reads':r[7], 'starts':r[8], 'completions':r[9], 'practiceCount':r[10], 'comments':r[11], 'hasCover':bool(r[12]), 'authors':json.loads(r[13] or '[]'), 'measure':told(r[14]), 'completionRate':r[15], 'readingNow':reading[r[0]]} for r in rows]
        return books, total, all_categories

    def list_books(self):
        return self._page_books()[0]

    def shelf(self, query='', category='', sort='likes', page=1, visitor=''):
        """A page of books plus the global ranking, recent comments, the last week and latest events."""
        books, total, all_categories = self._page_books(query, category, sort, page, visitor=visitor)
        since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
        with closing(sqlite3.connect(self.path)) as db:
            ranking = db.execute("""SELECT a.author, MAX(a.wpm), a.accuracy, a.book_id, b.title FROM attempts a JOIN books b ON b.id = a.book_id WHERE a.ranked = 1
                GROUP BY a.book_id, CASE WHEN a.visitor != '' THEN a.visitor ELSE a.id END ORDER BY MAX(a.wpm) DESC, a.created ASC LIMIT 10""").fetchall()
            comments = db.execute('SELECT c.author, c.text, c.created, c.book_id, b.title, c.quote, c.look FROM comments c JOIN books b ON b.id = c.book_id ORDER BY c.created DESC LIMIT 5').fetchall()
            readers = db.execute("SELECT COUNT(*) FROM (SELECT visitor FROM starts WHERE created >= ? UNION SELECT visitor FROM attempts WHERE created >= ? AND visitor != '')", (since, since)).fetchone()[0]
            # Left to itself, SQLite walks every attempt in reader order to skip sorting this week's.
            finished = db.execute("SELECT COUNT(*) FROM (SELECT DISTINCT book_id, visitor FROM attempts INDEXED BY attempts_finished WHERE created >= ? AND visitor != '')", (since,)).fetchone()[0]
            commented = db.execute('SELECT COUNT(*) FROM comments WHERE created >= ?', (since,)).fetchone()[0]
            latest_finished = db.execute("""SELECT a.author, a.book_id, b.title, a.created FROM attempts a JOIN books b ON b.id = a.book_id
                WHERE a.visitor != '' AND NOT EXISTS (SELECT 1 FROM attempts later WHERE later.book_id = a.book_id AND later.visitor = a.visitor AND (later.created, later.rowid) > (a.created, a.rowid))
                ORDER BY a.created DESC LIMIT 8""").fetchall()
            latest_shared = db.execute('SELECT id, title, created FROM books WHERE owner_hash IS NOT NULL ORDER BY created DESC LIMIT 8').fetchall()
        activity = [{'kind':'finished', 'author':r[0], 'bookId':r[1], 'title':r[2], 'createdAt':r[3]} for r in latest_finished]
        activity += [{'kind':'shared', 'bookId':r[0], 'title':r[1], 'createdAt':r[2]} for r in latest_shared]
        activity.sort(key=lambda event: event['createdAt'], reverse=True)
        return {'books':books, 'path':self.path_books(), 'total':total, 'page':page, 'pageSize':24, 'categories':all_categories,
                'ranking':[{'author':r[0], 'wpm':r[1], 'accuracy':r[2], 'bookId':r[3], 'title':r[4]} for r in ranking],
                'comments':[{'author':r[0], 'text':r[1], 'createdAt':r[2], 'bookId':r[3], 'title':r[4], 'quote':r[5], 'look':r[6]} for r in comments],
                'week':{'readers':readers, 'finished':finished, 'comments':commented}, 'activity':activity[:8]}

    def path_books(self):
        """The books that lead a new reader on, easiest first, whatever the shelf shows. One that was taken down is left out."""
        wanted = [seed_id(stem) for stem in PATH]
        with closing(sqlite3.connect(self.path)) as db:
            found = {row[0]:row for row in db.execute(f"SELECT id, title, measure, words, EXISTS (SELECT 1 FROM covers WHERE book_id = books.id) FROM books WHERE id IN ({', '.join('?' * len(wanted))})", wanted)}
        return [{'id':found[one][0], 'title':found[one][1], 'measure':told(found[one][2]), 'words':found[one][3] or 0, 'hasCover':bool(found[one][4])} for one in wanted if one in found]

    def touch_presence(self, identifier, visitor):
        """Note that a reader has this book open; returns how many others do."""
        if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('閱讀資料無效。')
        if not self.heading(identifier): raise ValueError('找不到文章。')
        self.presence.touch(identifier, visitor)
        return self.presence.readers(without=visitor)[identifier]

    def record_visit(self, identifier, visitor, kind):
        """Remember that a reader opened (reads) or began typing (starts) a book; repeats by the same reader count once."""
        if kind not in ('reads', 'starts') or not isinstance(visitor, str) or not VISITOR.fullmatch(visitor):
            raise ValueError('閱讀資料無效。')
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not db.execute('SELECT 1 FROM books WHERE id = ?', (identifier,)).fetchone(): raise ValueError('找不到文章。')
            if not db.execute(f'SELECT 1 FROM {kind} WHERE book_id = ? AND visitor = ?', (identifier, visitor)).fetchone():
                created = datetime.now(timezone.utc).isoformat()
                _check_capacity(db, self.max_bytes, _bytes(identifier) + _bytes(visitor) + _bytes(created) + 64)
                db.execute(f'INSERT INTO {kind} (book_id, visitor, created) VALUES (?, ?, ?)', (identifier, visitor, created))
            return db.execute(f'SELECT COUNT(*) FROM {kind} WHERE book_id = ?', (identifier,)).fetchone()[0]

    def get(self, identifier):
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute('SELECT payload FROM books WHERE id = ?', (identifier,)).fetchone()
        return json.loads(row[0]) if row else None

    def heading(self, identifier):
        """The title and opening excerpt of a book, without loading its text."""
        with closing(sqlite3.connect(self.path)) as db:
            return db.execute('SELECT title, summary FROM books WHERE id = ?', (identifier,)).fetchone()

    def unpublish(self, identifier, owner_key):
        if not isinstance(owner_key, str) or len(owner_key) > 200:
            return False
        owner_hash = hashlib.sha256(owner_key.encode()).hexdigest()
        with closing(sqlite3.connect(self.path)) as db, db:
            cursor = db.execute('DELETE FROM books WHERE id = ? AND owner_hash = ?', (identifier, owner_hash))
            if cursor.rowcount == 1:
                _delete_book_dependents(db, identifier)
                return True
            return False

    def moderation_book(self, identifier):
        if not isinstance(identifier, str) or not VISITOR.fullmatch(identifier): raise ValueError('文章 ID 無效。')
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute('SELECT created, payload FROM books WHERE id = ?', (identifier,)).fetchone()
        return {'id':identifier, 'created':row[0], 'workbook':json.loads(row[1])} if row else None

    def moderation_comment(self, identifier):
        if not isinstance(identifier, str) or not VISITOR.fullmatch(identifier): raise ValueError('留言 ID 無效。')
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute('SELECT book_id, author, text, created, quote, look, parent FROM comments WHERE id = ?', (identifier,)).fetchone()
        return {'id':identifier, 'bookId':row[0], 'author':row[1], 'text':row[2], 'created':row[3], 'quote':row[4], 'look':row[5], 'parent':row[6]} if row else None

    def moderation_comments(self, identifier):
        if not isinstance(identifier, str) or not VISITOR.fullmatch(identifier): raise ValueError('文章 ID 無效。')
        with closing(sqlite3.connect(self.path)) as db:
            if not db.execute('SELECT 1 FROM books WHERE id = ?', (identifier,)).fetchone(): return None
            rows = db.execute('SELECT id, author, text, created, quote, look, parent FROM comments WHERE book_id = ? ORDER BY created DESC, id DESC', (identifier,)).fetchall()
        return [{'id':row[0], 'bookId':identifier, 'author':row[1], 'text':row[2], 'created':row[3], 'quote':row[4], 'look':row[5], 'parent':row[6]} for row in rows]

    def report(self, kind, target, visitor, words):
        """Keep what a reader objected to for the operator, up to a limit.

        Visitor IDs can be made up, so the target with the most reports loses its
        oldest first: many reports of a few cannot push out those of others."""
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('INSERT OR IGNORE INTO reports (kind, target, visitor, words, created) VALUES (?, ?, ?, ?, ?)', (kind, target, visitor, words, datetime.now(timezone.utc).isoformat()))
            extra = db.execute('SELECT COUNT(*) FROM reports').fetchone()[0] - MAX_REPORTS
            if extra > 0:
                db.execute("""DELETE FROM reports WHERE rowid IN (SELECT number FROM
                    (SELECT rowid AS number, ROW_NUMBER() OVER (PARTITION BY kind, target ORDER BY rowid DESC) AS nth FROM reports) ORDER BY nth DESC, number LIMIT ?)""", (extra,))

    def report_comment(self, identifier, comment, visitor):
        if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('讀者資料無效。')
        found = self.moderation_comment(comment)
        if not found or found['bookId'] != identifier: raise ValueError('找不到這則留言。')
        self.report('comment', comment, visitor, f"{found['author']}：{found['text'] or found['quote']}")

    def report_book(self, identifier, visitor):
        if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('讀者資料無效。')
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute('SELECT title, authors FROM books WHERE id = ?', (identifier,)).fetchone()
        if not row: raise ValueError('找不到文章。')
        self.report('book', identifier, visitor, '：'.join(filter(None, (row[0], ', '.join(json.loads(row[1] or '[]'))))))

    def moderation_reports(self):
        with closing(sqlite3.connect(self.path)) as db:
            rows = db.execute('SELECT kind, target, COUNT(*), MAX(created), words FROM reports GROUP BY kind, target ORDER BY COUNT(*) DESC, MAX(created) DESC').fetchall()
        return [{'kind':row[0], 'id':row[1], 'reports':row[2], 'latest':row[3], 'words':row[4]} for row in rows]

    def moderation_remove_book(self, record):
        # Confirm the exact record displayed to the operator, within the write
        # transaction, before removing it and all associated community data.
        identifier = record['id']
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT created, payload FROM books WHERE id = ?', (identifier,)).fetchone()
            if not row or row[0] != record['created'] or json.loads(row[1]) != record['workbook']: return False
            db.execute('DELETE FROM books WHERE id = ?', (identifier,))
            _delete_book_dependents(db, identifier)
            return True

    def moderation_remove_comment(self, record):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            cursor = db.execute('DELETE FROM comments WHERE id = ? AND book_id = ? AND author = ? AND text = ? AND created = ? AND quote = ? AND look = ? AND parent = ?',
                                (record['id'], record['bookId'], record['author'], record['text'], record['created'], record['quote'], record['look'], record['parent']))
            return cursor.rowcount == 1

    def set_like(self, identifier, visitor, liked):
        if not isinstance(visitor, str) or not re.fullmatch(r'[0-9a-f]{32}', visitor) or type(liked) is not bool:
            raise ValueError('按讚資料無效。')
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not db.execute('SELECT 1 FROM books WHERE id = ?', (identifier,)).fetchone():
                raise ValueError('找不到文章。')
            if liked:
                if not db.execute('SELECT 1 FROM likes WHERE book_id = ? AND visitor = ?', (identifier, visitor)).fetchone():
                    _check_capacity(db, self.max_bytes, _bytes(identifier) + _bytes(visitor) + 64)
                    db.execute('INSERT INTO likes (book_id, visitor) VALUES (?, ?)', (identifier, visitor))
            else: db.execute('DELETE FROM likes WHERE book_id = ? AND visitor = ?', (identifier, visitor))
            return db.execute('SELECT COUNT(*) FROM likes WHERE book_id = ?', (identifier,)).fetchone()[0]

    def add_comment(self, identifier, author, text, comment_id=None, quote='', look='', parent='', key=''):
        if not isinstance(author, str) or len(author) > 40 or not isinstance(text, str) or len(text) > 1000 or not isinstance(quote, str):
            raise ValueError('留言內容無效。')
        author, text, quote = _author(author), printable_lines(text).strip(), printable_lines(quote).strip()
        if not text and not quote: raise ValueError('留言內容無效。')
        if len(quote) > 500: raise ValueError('引用的句子不能超過 500 字。')
        if comment_id is not None and (not isinstance(comment_id, str) or not VISITOR.fullmatch(comment_id)):
            raise ValueError('留言識別資料無效。')
        if not isinstance(look, str) or look and not LOOK.fullmatch(look): raise ValueError('人物外觀無效。')
        if not isinstance(parent, str) or parent and not VISITOR.fullmatch(parent): raise ValueError('找不到要回覆的留言。')
        owner_hash = _comment_owner(key)
        comment_id = comment_id or uuid.uuid4().hex
        quoted = True
        if quote:
            # Read and fold the whole book before taking the write lock.
            wanted, book = _fold(quote), self.get(identifier)
            quoted = bool(wanted and book and wanted in _fold(_printed(book['lesson'])))
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not db.execute('SELECT 1 FROM books WHERE id = ?', (identifier,)).fetchone():
                raise ValueError('找不到文章。')
            if db.execute('SELECT 1 FROM retired_comments WHERE id = ?', (comment_id,)).fetchone():
                raise CommentRemovedError('這則留言已被移除。')
            previous = db.execute('SELECT book_id, author, text, quote, parent FROM comments WHERE id = ?', (comment_id,)).fetchone()
            if previous:
                # The look is not compared: the reader may have changed it before retrying.
                # Comments from before names and text were cleaned are cleaned here.
                book, name, words, cited, above = previous
                if (book, _author(name), printable_lines(words).strip(), printable_lines(cited).strip(), above) != (identifier, author, text, quote, parent): raise ValueError('留言識別資料已使用。')
                return comment_id
            # Checked after a retry, which stays valid if the book has changed since.
            if not quoted: raise ValueError('引用的句子不在這本書裡。')
            if parent and not db.execute("SELECT 1 FROM comments WHERE id = ? AND book_id = ? AND parent = ''", (parent, identifier)).fetchone():
                raise ValueError('找不到要回覆的留言。')
            row = (comment_id, identifier, author, text, datetime.now(timezone.utc).isoformat(), quote, look, parent, owner_hash)
            _check_capacity(db, self.max_bytes, sum(map(_bytes, row)) + 64)
            db.execute('INSERT INTO comments (id, book_id, author, text, created, quote, look, parent, owner_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', row)
        return comment_id

    def _reactions(self, db, comments, visitor):
        """For each comment, the number of reactions of each kind and the visitor's own."""
        found = {comment:{'reactions':{}, 'mine':[]} for comment in comments}
        rows = db.execute('SELECT comment_id, kind, COUNT(*), MAX(visitor = ?) FROM reactions WHERE comment_id IN (SELECT value FROM json_each(?)) GROUP BY comment_id, kind', (visitor, json.dumps(comments)))
        for comment, kind, count, mine in sorted(rows, key=lambda row: REACTIONS.index(row[1])):
            found[comment]['reactions'][kind] = count
            if mine: found[comment]['mine'].append(kind)
        return found

    def react(self, identifier, visitor, comment_id, kind, on):
        if (not isinstance(visitor, str) or not VISITOR.fullmatch(visitor) or not isinstance(comment_id, str)
                or not VISITOR.fullmatch(comment_id) or kind not in REACTIONS or type(on) is not bool):
            raise ValueError('回應資料無效。')
        reaction = (comment_id, visitor, kind)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not db.execute('SELECT 1 FROM comments WHERE id = ? AND book_id = ?', (comment_id, identifier)).fetchone(): raise ValueError('找不到這則留言。')
            if not on: db.execute('DELETE FROM reactions WHERE comment_id = ? AND visitor = ? AND kind = ?', reaction)
            elif not db.execute('SELECT 1 FROM reactions WHERE comment_id = ? AND visitor = ? AND kind = ?', reaction).fetchone():
                _check_capacity(db, self.max_bytes, sum(map(_bytes, reaction)) + 64)
                db.execute('INSERT INTO reactions (comment_id, visitor, kind) VALUES (?, ?, ?)', reaction)
            return self._reactions(db, [comment_id], visitor)[comment_id]

    def save_home(self, owner_key, name, look, worn, books, stats, room=None):
        """Open a reader's home, or update it; returns the code others visit it by."""
        owner_hash, name = _home_owner(owner_key), reader_name(name)
        if not isinstance(look, str) or not LOOK.fullmatch(look) or worn not in WORN: raise ValueError('人物外觀無效。')
        if not isinstance(books, list) or any(not isinstance(book, str) for book in books): raise ValueError('藏書資料無效。')
        if not isinstance(stats, dict) or any(type(stats.get(key)) is not int or not 0 <= stats[key] <= most for key, most in HOME_STATS.items()):
            raise ValueError('閱讀紀錄無效。')
        # Pages from before rooms could be done up send none, and those from before the furniture could be put away send no set.
        if room is not None and (not isinstance(room, dict) or {*room, 'set'} != set(ROOM) or any(not isinstance(room[part], str) or not ROOM[part].fullmatch(room[part]) for part in room)):
            raise ValueError('小屋布置無效。')
        room = json.dumps({part:room[part] for part in ROOM if part in room}) if room else ''
        stats = json.dumps({key:stats[key] for key in HOME_STATS})
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            books = json.dumps([row[0] for row in db.execute('SELECT b.id FROM json_each(?) wanted JOIN books b ON b.id = wanted.value ORDER BY wanted.key LIMIT 60', (json.dumps(list(dict.fromkeys(books))),))])
            code, used = db.execute(f'SELECT code, {_usage_expression("homes", "homes")} FROM homes WHERE owner_hash = ?', (owner_hash,)).fetchone() or (None, 0)
            code = code or ''.join(secrets.choice('abcdefghijklmnopqrstuvwxyz0123456789') for _ in range(8))
            row = (code, owner_hash, name, look, worn, books, stats, datetime.now(timezone.utc).isoformat(), room)
            _check_capacity(db, self.max_bytes, sum(map(_bytes, row)) + 64 - used)
            db.execute('INSERT INTO homes (code, owner_hash, name, look, worn, books, stats, updated, room) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(owner_hash) DO UPDATE SET name = excluded.name, look = excluded.look, worn = excluded.worn, books = excluded.books, stats = excluded.stats, updated = excluded.updated, room = excluded.room', row)
        return code

    def has_home(self, code):
        with closing(sqlite3.connect(self.path)) as db:
            return bool(db.execute('SELECT 1 FROM homes WHERE code = ?', (code,)).fetchone())

    def home(self, code):
        if not isinstance(code, str) or not CODE.fullmatch(code): raise ValueError('小屋代碼無效。')
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute('SELECT name, look, worn, books, stats, updated, room FROM homes WHERE code = ?', (code,)).fetchone()
            if not row: return None
            books = db.execute("SELECT b.id, b.title, b.authors, b.category, EXISTS (SELECT 1 FROM covers WHERE book_id = b.id) FROM json_each(?) kept JOIN books b ON b.id = kept.value ORDER BY kept.key", (row[3],)).fetchall()
        return {'code':code, 'name':row[0], 'look':row[1], 'worn':row[2],
                'books':[{'id':b[0], 'title':b[1], 'authors':json.loads(b[2] or '[]'), 'category':b[3] or '', 'hasCover':bool(b[4])} for b in books],
                'stats':json.loads(row[4]), 'updatedAt':row[5], 'room':json.loads(row[6]) if row[6] else None}

    def close_home(self, owner_key):
        """Remove a reader's home; returns the code it had, or None when there was none."""
        owner_hash = _home_owner(owner_key)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT code FROM homes WHERE owner_hash = ?', (owner_hash,)).fetchone()
            db.execute('DELETE FROM homes WHERE owner_hash = ?', (owner_hash,))
        return row[0] if row else None

    def moderation_remove_home(self, record):
        # The numbers change while the owner reads; the name is the only text they wrote.
        with closing(sqlite3.connect(self.path)) as db, db:
            return db.execute('DELETE FROM homes WHERE code = ? AND name = ?', (record['code'], record['name'])).rowcount == 1

    def save_characters(self, owner_key, characters, chosen=None):
        """Replace everything a reader made. One goes out: the chosen one, or without a choice another each time. Returns their IDs in order."""
        owner_hash, now = _home_owner(owner_key), datetime.now(timezone.utc).isoformat()
        if not isinstance(characters, list) or len(characters) > MAX_CHARACTERS: raise ValueError(f'最多 {MAX_CHARACTERS} 個角色。')
        if chosen is not None and (type(chosen) is not int or not 0 <= chosen < len(characters)): raise ValueError('角色資料無效。')
        rows, numbers = [], set()
        for index, one in enumerate(characters):
            if not isinstance(one, dict): raise ValueError('角色資料無效。')
            number = one.get('number', index)
            if type(number) is not int or not 0 <= number < MAX_CHARACTERS or number in numbers: raise ValueError('角色資料無效。')
            numbers.add(number)
            name, line, does, book = one.get('name'), one.get('line', ''), one.get('does'), one.get('bookId') or ''
            if not isinstance(name, str) or not printable(name).strip(): raise ValueError('角色需要名字。')
            line = ' '.join(printable(line).split()) if isinstance(line, str) else None
            if line is None or len(line) > CHARACTER_LINE: raise ValueError(f'座右銘最多 {CHARACTER_LINE} 字。')
            if not isinstance(one.get('look'), str) or not LOOK.fullmatch(one['look']): raise ValueError('人物外觀無效。')
            if not isinstance(does, list) or not 1 <= len(does) <= 2 or any(kind not in EMOTES for kind in does): raise ValueError('角色動作無效。')
            if not isinstance(book, str) or book and not VISITOR.fullmatch(book): raise ValueError('書籍資料無效。')
            # The same number keeps its ID, so an edit does not escape earlier reports and nobody else inherits them.
            # There are only a few numbers, so making a character anew does not shake reports off for long either.
            identifier = hashlib.sha256(f'{owner_hash}:{number}'.encode()).hexdigest()[:16]
            rows.append((identifier, owner_hash, reader_name(name), one['look'], line, ' '.join(does), book, now, int(chosen in (None, index))))
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            used = db.execute(f'SELECT COALESCE(SUM({_usage_expression("characters", "characters")}), 0) FROM characters WHERE owner_hash = ?', (owner_hash,)).fetchone()[0]
            _check_capacity(db, self.max_bytes, sum(sum(map(_bytes, row[:-1])) + 64 for row in rows) - used)
            db.execute('DELETE FROM characters WHERE owner_hash = ?', (owner_hash,))
            db.executemany('INSERT INTO characters (id, owner_hash, name, look, line, does, book, updated, out) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', rows)
        return [row[0] for row in rows]

    def characters(self, places, slot):
        """Who is out in this slot, by place. It follows from the slot, so everyone sees the same."""
        def draw(*seed): return hashlib.sha256(':'.join(map(str, (slot, *seed))).encode()).digest()
        with self.characters_lock:
            now = self.clock()
            self.hidden = {identifier:until for identifier, until in self.hidden.items() if until > now}
            hidden = set(self.hidden)
        with closing(sqlite3.connect(self.path)) as db:
            mine = {}
            for identifier, owner in db.execute('SELECT id, owner_hash FROM characters WHERE out = 1'):
                if identifier not in hidden: mine.setdefault(owner, []).append(identifier)
            out = sorted((min(own, key=draw) for own in mine.values()), key=lambda identifier: draw('out', identifier))[:len(places) * CHARACTERS_PER_PLACE]
            # Places take turns in an order of their own, so a few characters are not always found in the same ones.
            order, found = sorted(places, key=lambda place: draw('place', place)), {place:[] for place in places}
            rows = {row[0]:row for row in db.execute('SELECT c.id, c.name, c.look, c.line, c.does, b.id, b.title FROM json_each(?) chosen JOIN characters c ON c.id = chosen.value LEFT JOIN books b ON b.id = c.book', (json.dumps(out),))}
        for turn, identifier in enumerate(out):
            if identifier not in rows: continue
            _, name, look, line, does, book, title = rows[identifier]
            found[order[turn % len(order)]].append({'id':identifier, 'name':name, 'look':look, 'line':line, 'does':does.split(), 'bookId':book, 'title':title or ''})
        return found

    def character(self, identifier):
        if not isinstance(identifier, str) or not CHARACTER.fullmatch(identifier): raise ValueError('角色 ID 無效。')
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute('SELECT id, name, look, line, does, book, out, updated FROM characters WHERE id = ?', (identifier,)).fetchone()
        return dict(zip(('id', 'name', 'look', 'line', 'does', 'bookId', 'out', 'updatedAt'), row)) if row else None

    def report_character(self, identifier, visitor, address=''):
        """Keep the objection for the operator; after enough of them the character stays away for a day."""
        if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('讀者資料無效。')
        found = self.character(identifier)
        if not found: raise ValueError('找不到這個角色。')
        self.report('character', identifier, visitor, f"{found['name']}：{found['line']}")
        with self.characters_lock:
            now = self.clock()
            self.objections = {one:(until, who) for one, (until, who) in self.objections.items() if until > now}
            objected = self.objections.get(identifier, (0, set()))[1] | {address or visitor}
            self.objections[identifier] = now + HIDE_SECONDS, objected
            if len(objected) >= REPORTS_TO_HIDE:
                self.hidden[identifier] = now + HIDE_SECONDS
                del self.objections[identifier]

    def moderation_remove_character(self, record):
        with closing(sqlite3.connect(self.path)) as db, db:
            return db.execute('DELETE FROM characters WHERE id = ? AND name = ? AND line = ?', (record['id'], record['name'], record['line'])).rowcount == 1

    def community(self, identifier, visitor='', key=''):
        try: writer = _comment_owner(key)
        except ValueError: writer = ''
        with closing(sqlite3.connect(self.path)) as db:
            if not db.execute('SELECT 1 FROM books WHERE id = ?', (identifier,)).fetchone():
                raise ValueError('找不到文章。')
            likes = db.execute('SELECT COUNT(*) FROM likes WHERE book_id = ?', (identifier,)).fetchone()[0]
            liked = bool(db.execute('SELECT 1 FROM likes WHERE book_id = ? AND visitor = ?', (identifier, visitor)).fetchone())
            def newest(parent, limit):
                return db.execute('SELECT id, author, text, created, quote, look, parent, owner_hash FROM comments WHERE book_id = ? AND parent = ? ORDER BY created DESC LIMIT ?', (identifier, parent, limit)).fetchall()
            rows = newest('', 100)
            # A long conversation keeps its newest replies, so a reader always sees their own arrive.
            room = 200  # replies in all, so one busy book cannot make a huge answer
            for comment in list(rows):
                replies = newest(comment[0], min(50, room))
                room -= len(replies)
                rows += reversed(replies)
            reactions = self._reactions(db, [row[0] for row in rows], visitor)
            count = db.execute('SELECT COUNT(*) FROM attempts WHERE book_id = ?', (identifier,)).fetchone()[0]
            # Each reader's best run only, so one person practising many times does not fill the table.
            ranking = db.execute("""SELECT author, MAX(wpm), accuracy FROM attempts WHERE book_id = ? AND ranked = 1
                GROUP BY CASE WHEN visitor != '' THEN visitor ELSE id END ORDER BY MAX(wpm) DESC, created ASC LIMIT 10""", (identifier,)).fetchall()
            reads = db.execute('SELECT COUNT(*) FROM reads WHERE book_id = ?', (identifier,)).fetchone()[0]
            starts = db.execute('SELECT COUNT(*) FROM starts WHERE book_id = ?', (identifier,)).fetchone()[0]
            completions = db.execute("SELECT COUNT(DISTINCT visitor) FROM attempts WHERE book_id = ? AND visitor != ''", (identifier,)).fetchone()[0]
            has_cover = bool(db.execute('SELECT 1 FROM covers WHERE book_id = ?', (identifier,)).fetchone())
        return {'likes':likes, 'liked':liked, 'comments':[{'id':r[0], 'author':r[1], 'text':r[2], 'createdAt':r[3], 'quote':r[4], 'look':r[5], 'parent':r[6], 'own':bool(writer) and r[7] == writer, **reactions[r[0]]} for r in rows], 'practiceCount':count, 'ranking':[{'author':r[0], 'wpm':r[1], 'accuracy':r[2]} for r in ranking],
                'reads':reads, 'starts':starts, 'completions':completions, 'completionRate':completion_rate(starts, completions), 'hasCover':has_cover, 'readingNow':self.presence.readers(without=visitor)[identifier]}

    def record_attempt(self, identifier, author, wpm, accuracy, visitor='', attempt_id=None, completion_only=False):
        if not isinstance(visitor, str) or (visitor and not VISITOR.fullmatch(visitor)): raise ValueError('練習成績無效。')
        if attempt_id is not None and (not isinstance(attempt_id, str) or not VISITOR.fullmatch(attempt_id)): raise ValueError('練習成績無效。')
        if type(completion_only) is not bool: raise ValueError('練習成績無效。')
        if not isinstance(author, str) or len(author) > 40 or any(type(value) not in (int, float) or not math.isfinite(value) for value in (wpm, accuracy)) or not 0 <= wpm <= MAX_WPM or not 0 <= accuracy <= 100:
            raise ValueError('練習成績無效。')
        author = _author(author)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not db.execute('SELECT 1 FROM books WHERE id = ?', (identifier,)).fetchone(): raise ValueError('找不到文章。')
            if attempt_id:
                previous = db.execute('SELECT book_id, visitor, author, wpm, accuracy, ranked FROM attempts WHERE id = ?', (attempt_id,)).fetchone()
                if previous:
                    # A name from before names were cleaned is cleaned here.
                    if (*previous[:2], _author(previous[2]), *previous[3:]) != (identifier, visitor, author, wpm, accuracy, int(not completion_only)): raise ValueError('練習成績無效。')
                    return
            now = datetime.now(timezone.utc).isoformat()
            attempt_id = attempt_id or uuid.uuid4().hex
            start_needed = bool(visitor and not db.execute('SELECT 1 FROM starts WHERE book_id = ? AND visitor = ?', (identifier, visitor)).fetchone())
            extra = sum(map(_bytes, (attempt_id, identifier, author, now, visitor))) + 64
            if start_needed: extra += sum(map(_bytes, (identifier, visitor, now))) + 64
            _check_capacity(db, self.max_bytes, extra)
            db.execute('INSERT INTO attempts (id, book_id, author, wpm, accuracy, created, visitor, ranked) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', (attempt_id, identifier, author, wpm, accuracy, now, visitor, int(not completion_only)))
            # Finishing counts as having started, even when the start was not recorded (an older page, a lost request).
            if start_needed: db.execute('INSERT INTO starts (book_id, visitor, created) VALUES (?, ?, ?)', (identifier, visitor, now))

    def remove_comment(self, identifier, comment_id, owner_key, key=''):
        """Whoever shared the book may remove any comment on it, and a writer their own."""
        if not isinstance(owner_key, str) or len(owner_key) > 200: return False
        owner_hash = hashlib.sha256(owner_key.encode()).hexdigest()
        try: writer = _comment_owner(key)
        except ValueError: writer = ''
        with closing(sqlite3.connect(self.path)) as db, db:
            cursor = db.execute('DELETE FROM comments WHERE id = ? AND book_id = ? AND (? AND owner_hash = ? OR EXISTS (SELECT 1 FROM books WHERE id = ? AND owner_hash = ?))', (comment_id, identifier, bool(writer), writer, identifier, owner_hash))
            return cursor.rowcount == 1

    def set_cover(self, identifier, owner_key, data, revision=None):
        if not isinstance(owner_key, str) or len(owner_key) > 200: return False
        owner_hash = hashlib.sha256(owner_key.encode()).hexdigest()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not db.execute('SELECT 1 FROM books WHERE id = ? AND owner_hash = ?', (identifier, owner_hash)).fetchone(): return False
            current = db.execute('SELECT revision, protected FROM covers WHERE book_id = ?', (identifier,)).fetchone()
            actual, protected = current or (0, 0)
            if revision is None:
                if protected: raise CoverConflictError('封面已使用新版更新，請重新整理頁面後再試。')
            elif type(revision) is not int or revision < 0:
                raise ValueError('封面版本無效。')
            elif revision != actual:
                raise CoverConflictError('封面已變更，請重新嘗試。')
            if not isinstance(data, bytes) or not 0 < len(data) <= 2_000_000: raise ValueError('封面必須小於 2 MB。')
            from PIL import Image
            try:
                with Image.open(BytesIO(data)) as image:
                    mime = {'PNG':'image/png', 'JPEG':'image/jpeg', 'WEBP':'image/webp'}.get(image.format)
                    if not mime or image.width * image.height > 16_000_000: raise ValueError('封面格式或尺寸不支援。')
                    image.verify()
            except Image.DecompressionBombError as error:
                raise ValueError('封面格式或尺寸不支援。') from error
            except (OSError, SyntaxError) as error:
                raise ValueError('封面圖片無法讀取。') from error
            previous = db.execute('SELECT LENGTH(data) FROM covers WHERE book_id = ?', (identifier,)).fetchone()
            _check_capacity(db, self.max_bytes, len(data) - (previous[0] if previous else 0))
            db.execute('INSERT INTO covers (book_id, mime, data, revision, protected) VALUES (?, ?, ?, ?, ?) ON CONFLICT(book_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, revision = excluded.revision, protected = excluded.protected', (identifier, mime, data, actual + 1, int(protected or revision is not None)))
            return True

    def cover_revision(self, identifier):
        with closing(sqlite3.connect(self.path)) as db:
            if not db.execute('SELECT 1 FROM books WHERE id = ?', (identifier,)).fetchone(): return None
            row = db.execute('SELECT revision FROM covers WHERE book_id = ?', (identifier,)).fetchone()
            return row[0] if row else 0

    def get_cover(self, identifier):
        with closing(sqlite3.connect(self.path)) as db:
            return db.execute('SELECT mime, data FROM covers WHERE book_id = ?', (identifier,)).fetchone()
