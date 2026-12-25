"""What readers leave at the margin of a public book: 「這句難」, 「喜歡」 and their own understanding of a sentence.

Also the book everyone reads a little of in the same week. Readers are seldom here
at the same time, so what one leaves waits for whoever reaches the sentence later."""
import hashlib
import json
import re
import sqlite3
import threading
import time
from contextlib import closing
from datetime import datetime, timezone

from public_library import CommentRemovedError, HIDE_SECONDS, REPORTS_TO_HIDE, VISITOR, _bytes, _check_capacity, _comment_owner, _fold, _printed, printable, reader_name, told


# The short stories every page has of its own (site/data.mjs). They are no books of the library, but the same for everyone.
STORIES = {
    'story-coffee':('At the coffee shop', 'Could I have a cup of coffee, please? I would like it with milk. Thank you for your help.'),
    'story-meeting':('A better meeting', 'Before the meeting, we shared a short agenda. Everyone asked questions, and we agreed on the next step.'),
    'story-library':('A new book', 'At the library, Sam found a book about the ocean. The photographs inspired him to learn more about marine life.'),
    'story-morning':('A quieter morning', 'The city was still quiet when Mia opened her window. A gentle breeze carried the scent of rain, and for a moment she simply watched the morning unfold.'),
    'story-garden':('A small garden', 'Every weekend, Noah tends a small garden behind his home. The seedlings grow slowly, but their progress reminds him that patience can be rewarding.'),
    'story-journey':('The long way home', 'Instead of rushing home, Lina chose a different path through the neighborhood. She discovered a tiny bookstore and promised herself to return on a rainy afternoon.'),
    'story-inner-voice':('Your inner voice', 'Our inner voice can help us reflect and plan. Sometimes, however, it can lead us into a loop of negative thoughts. Taking a step back may help us find a calmer perspective.'),
}
KINDS = ('hard', 'like')
LANGUAGES = ('zh', 'ja', 'ko', 'en')
SECTION = re.compile(r'all|0|[1-9][0-9]{0,3}')
FINGERPRINT = re.compile(r'[0-9a-f]{8}')
NOTE = 120
# Longer than any sentence of the books here, and the numbers of all that fit in one book.
MAX_SENTENCE, MAX_NUMBER = 6000, 1_000_000
# One answer holds the marks of a section, the best notes of each sentence and not much more.
MARKED_SENTENCES, NOTES_EACH, NOTES_IN_ALL = 600, 8, 150
# A week begins on Monday where most readers are (UTC+8); the first one here began on 21 December 2026.
WEEK_SECONDS, WEEK_ZERO = 7 * 86400, 1_797_782_400
WEEK_PARTS, PART_WORDS = 5, 90


def fingerprint(text):
    """FNV-1a of a sentence, as site/margin.mjs has it. It says whether the sentence is still the same one, and nothing more."""
    value = 0x811C9DC5
    for byte in ' '.join(text.split()).encode(): value = (value ^ byte) * 0x01000193 & 0xFFFFFFFF
    return f'{value:08x}'


def paragraphs(text):
    return [part for part in re.split(r'\n\s*\n', text) if part.strip()]


def week_parts(sections, turn):
    """About 600 words from the opening of a chapter, in five parts of whole paragraphs; each turn takes the next chapter.

    A part ends with a paragraph of a section, or with the section (None): the page
    counts a section of one paragraph by its sentences, which are not known here."""
    opens = [i for i, section in enumerate(sections) if not re.search(r' \((?!1\))\d+\)$', section['title'])]
    if not opens: return '', []
    first, parts, begun, words = opens[turn % len(opens)], [], None, 0
    for number in range(first, len(sections)):
        pieces = paragraphs(sections[number]['text'])
        for index, piece in enumerate(pieces):
            begun = begun or {'section':str(number), 'index':index}
            words += len(piece.split())
            if words < PART_WORDS: continue
            parts.append({**begun, 'words':words, 'until':{'section':str(number), 'index':None if index == len(pieces) - 1 else index}})
            begun, words = None, 0
            if len(parts) == WEEK_PARTS: break
        if len(parts) == WEEK_PARTS: break
    # The book is over before the part is full.
    if begun: parts.append({**begun, 'words':words, 'until':{'section':str(len(sections) - 1), 'index':None}})
    return re.sub(r' \(1\)$', '', sections[first]['title']), parts


def _check_visitor(visitor):
    if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('讀者資料無效。')


def _number(value):
    if type(value) is not int or not 0 <= value < MAX_NUMBER: raise ValueError('句子資料無效。')
    return value


class Margin:
    """Kept in the library's database; a mark goes with its book."""

    def __init__(self, library, now=time.time):
        self.library, self.now = library, now
        # Who objected to which note, and until when it is put away; kept only in memory, as with characters.
        self.objections, self.hidden = {}, {}
        self.lock = threading.Lock()
        self._chosen = None

    def _connect(self):
        return closing(sqlite3.connect(self.library.path))

    def _exists(self, db, book):
        return book in STORIES or bool(db.execute('SELECT 1 FROM books WHERE id = ?', (book,)).fetchone())

    def _check_sentence(self, book, section, text, mark):
        """The page says which sentence it means, because it alone splits a text into sentences.

        What is checked is that the section holds these words and that the mark is of them, so
        nothing can be left at words that are not in the book. The number only tells apart
        sentences that are the same; a page finds a mark by its fingerprint."""
        if not isinstance(text, str) or not 0 < len(text) <= MAX_SENTENCE or not isinstance(mark, str) or fingerprint(text) != mark: raise ValueError('句子資料無效。')
        if book in STORIES: whole = STORIES[book][1] if section == 'all' else ''
        else:
            workbook = self.library.get(book)
            if not workbook: raise ValueError('找不到文章。')
            lesson = workbook['lesson']
            sections = lesson.get('sections') or []
            whole = _printed(lesson) if section == 'all' else _printed({**lesson, 'text':sections[int(section)]['text']}) if int(section) < len(sections) else ''
        wanted = _fold(_printed({**lesson, 'text':text}) if book not in STORIES else text)
        if not wanted or wanted not in _fold(whole): raise ValueError('這句話不在這本書裡。')

    def mark(self, book, visitor, section, number, mark, text, kind, on):
        """Set or take away one reader's mark. The same request again changes nothing."""
        _check_visitor(visitor)
        if not isinstance(section, str) or not SECTION.fullmatch(section) or kind not in KINDS or type(on) is not bool or not isinstance(mark, str) or not FINGERPRINT.fullmatch(mark): raise ValueError('記號資料無效。')
        row = (book, section, _number(number), mark, visitor, kind)
        if on: self._check_sentence(book, section, text, mark)
        with self._connect() as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not self._exists(db, book): raise ValueError('找不到文章。')
            if not on: db.execute('DELETE FROM margin_marks WHERE book_id = ? AND section = ? AND number = ? AND mark = ? AND visitor = ? AND kind = ?', row)
            elif not db.execute('SELECT 1 FROM margin_marks WHERE book_id = ? AND section = ? AND number = ? AND mark = ? AND visitor = ? AND kind = ?', row).fetchone():
                row = (*row, datetime.now(timezone.utc).isoformat())
                _check_capacity(db, self.library.max_bytes, sum(_bytes(str(value)) for value in row) + 64)
                db.execute('INSERT INTO margin_marks (book_id, section, number, mark, visitor, kind, created) VALUES (?, ?, ?, ?, ?, ?, ?)', row)

    def write(self, book, visitor, section, number, mark, text, identifier, author, language, note, key):
        """Leave what a sentence means to the reader. They have one note at each sentence; another takes its place."""
        _check_visitor(visitor)
        if not isinstance(section, str) or not SECTION.fullmatch(section) or not isinstance(identifier, str) or not VISITOR.fullmatch(identifier) or language not in LANGUAGES: raise ValueError('理解資料無效。')
        note = ' '.join(printable(note).split()) if isinstance(note, str) else ''
        if not 0 < len(note) <= NOTE: raise ValueError(f'理解需要 1 到 {NOTE} 字。')
        owner_hash = _comment_owner(key)
        if not owner_hash: raise ValueError('留言識別資料無效。')
        place, author = (book, section, _number(number), mark, visitor), reader_name(author)
        self._check_sentence(book, section, text, mark)
        with self._connect() as db, db:
            db.execute('BEGIN IMMEDIATE')
            if not self._exists(db, book): raise ValueError('找不到文章。')
            if db.execute('SELECT 1 FROM retired_notes WHERE id = ?', (identifier,)).fetchone(): raise CommentRemovedError('這則理解已被移除。')
            columns = 'book_id, section, number, mark, visitor'
            sent = db.execute(f'SELECT {columns}, text, owner_hash FROM margin_notes WHERE id = ?', (identifier,)).fetchone()
            if sent:
                if sent != (*place, note, owner_hash): raise ValueError('理解識別資料已使用。')
                return identifier
            old = db.execute(f'SELECT id, owner_hash FROM margin_notes WHERE ({columns}) = (?, ?, ?, ?, ?)', place).fetchone()
            # Whoever only knows a reader's ID cannot put other words in their mouth.
            if old and old[1] != owner_hash: raise ValueError('留言識別資料無效。')
            # The new words have not helped anybody yet, so the thanks for the old ones go with them.
            if old: db.execute('DELETE FROM margin_notes WHERE id = ?', (old[0],))
            row = (identifier, *place, author, language, note, datetime.now(timezone.utc).isoformat(), owner_hash)
            _check_capacity(db, self.library.max_bytes, sum(_bytes(str(value)) for value in row) + 64)
            db.execute(f'INSERT INTO margin_notes (id, {columns}, author, language, text, created, owner_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', row)
        return identifier

    def remove(self, book, identifier, key):
        owner_hash = _comment_owner(key)
        with self._connect() as db, db:
            return bool(owner_hash) and db.execute('DELETE FROM margin_notes WHERE id = ? AND book_id = ? AND owner_hash = ?', (identifier, book, owner_hash)).rowcount == 1

    def thank(self, book, visitor, identifier, on):
        """「有幫助」, once for each reader and not for one's own; returns how many said so."""
        _check_visitor(visitor)
        if not isinstance(identifier, str) or not VISITOR.fullmatch(identifier) or type(on) is not bool: raise ValueError('回應資料無效。')
        with self._connect() as db, db:
            db.execute('BEGIN IMMEDIATE')
            found = db.execute('SELECT visitor FROM margin_notes WHERE id = ? AND book_id = ?', (identifier, book)).fetchone()
            if not found or found[0] == visitor: raise ValueError('找不到這則理解。')
            if not on: db.execute('DELETE FROM margin_thanks WHERE note_id = ? AND visitor = ?', (identifier, visitor))
            elif not db.execute('SELECT 1 FROM margin_thanks WHERE note_id = ? AND visitor = ?', (identifier, visitor)).fetchone():
                _check_capacity(db, self.library.max_bytes, _bytes(identifier) + _bytes(visitor) + 64)
                db.execute('INSERT INTO margin_thanks (note_id, visitor) VALUES (?, ?)', (identifier, visitor))
            return db.execute('SELECT COUNT(*) FROM margin_thanks WHERE note_id = ?', (identifier,)).fetchone()[0]

    def read(self, book, section, visitor='', language='', key='', have=''):
        """What others left in a section. The reader's own marks are not counted: their page knows them.

        Without anything new since `have`, only that is said."""
        if not SECTION.fullmatch(section): raise ValueError('章節無效。')
        try: writer = _comment_owner(key)
        except ValueError: writer = ''
        with self._connect() as db:
            if not self._exists(db, book): raise ValueError('找不到文章。')
            sentences = {}
            def at(number, mark): return sentences.setdefault((number, mark), {'number':number, 'mark':mark, 'hard':0, 'like':0, 'count':0, 'notes':[]})
            for number, mark, kind, count in db.execute('SELECT number, mark, kind, COUNT(*) FROM margin_marks WHERE book_id = ? AND section = ? AND visitor != ? GROUP BY number, mark, kind ORDER BY number LIMIT ?', (book, section, visitor, MARKED_SENTENCES)):
                at(number, mark)[kind] = count
            rows = db.execute("""WITH seen AS (SELECT id, number, mark, author, language, text, created, owner_hash = ? AND owner_hash != '' AS own, visitor = ? AS mine,
                    (SELECT COUNT(*) FROM margin_thanks WHERE note_id = margin_notes.id) AS helpful, EXISTS (SELECT 1 FROM margin_thanks WHERE note_id = margin_notes.id AND visitor = ?) AS helped
                    FROM margin_notes WHERE book_id = ? AND section = ? AND (visitor = ? OR id NOT IN (SELECT value FROM json_each(?)))),
                ranked AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY number, mark ORDER BY own DESC, helpful DESC, language = ? DESC, created DESC, id) AS nth, SUM(NOT own AND NOT mine) OVER (PARTITION BY number, mark) AS others FROM seen)
                SELECT * FROM ranked WHERE nth <= ? ORDER BY nth, number LIMIT ?""", (writer, visitor, visitor, book, section, visitor, json.dumps(self._hidden()), language, NOTES_EACH, NOTES_IN_ALL)).fetchall()
        for identifier, number, mark, author, spoken, text, created, own, mine, helpful, helped, _, others in rows:
            place = at(number, mark)
            place['count'] = others
            place['notes'].append({'id':identifier, 'author':author, 'language':spoken, 'text':text, 'createdAt':created, 'helpful':helpful, 'helped':bool(helped), 'own':bool(own or mine)})
        found = sorted(sentences.values(), key=lambda one: (one['number'], one['mark']))
        version = hashlib.sha256(json.dumps(found, ensure_ascii=False).encode()).hexdigest()[:16]
        return {'version':version, 'same':True} if have == version else {'version':version, 'sentences':found}

    def _hidden(self):
        with self.lock:
            now = self.library.clock()
            self.hidden = {identifier:until for identifier, until in self.hidden.items() if until > now}
            return list(self.hidden)

    def report(self, book, identifier, visitor, address=''):
        """Keep the objection for the operator; objected to from two addresses, a note is out of sight for a day, except to its writer."""
        _check_visitor(visitor)
        found = self.note(identifier)
        if not found or found['bookId'] != book: raise ValueError('找不到這則理解。')
        self.library.report('note', identifier, visitor, f"{found['author']}：{found['text']}")
        with self.lock:
            now = self.library.clock()
            self.objections = {one:(until, who) for one, (until, who) in self.objections.items() if until > now}
            objected = self.objections.get(identifier, (0, set()))[1] | {address or visitor}
            self.objections[identifier] = now + HIDE_SECONDS, objected
            if len(objected) >= REPORTS_TO_HIDE:
                self.hidden[identifier] = now + HIDE_SECONDS
                del self.objections[identifier]

    def note(self, identifier):
        """One note, for the operator."""
        if not isinstance(identifier, str) or not VISITOR.fullmatch(identifier): raise ValueError('理解 ID 無效。')
        with self._connect() as db:
            row = db.execute('SELECT id, book_id, section, number, author, language, text, created FROM margin_notes WHERE id = ?', (identifier,)).fetchone()
        return dict(zip(('id', 'bookId', 'section', 'number', 'author', 'language', 'text', 'created'), row)) if row else None

    def moderation_remove(self, record):
        with self._connect() as db, db:
            return db.execute('DELETE FROM margin_notes WHERE id = ? AND author = ? AND text = ?', (record['id'], record['author'], record['text'])).rowcount == 1

    # The book of the week.

    def _week(self):
        """The public-domain books that come with the server take turns, week by week, the same for everyone."""
        week = max(0, int((self.now() - WEEK_ZERO) // WEEK_SECONDS))
        with self._connect() as db:
            # Looking into every book takes a while, so it is done once a week, or when the chosen one has been taken down.
            if self._chosen and self._chosen['week'] == week and self._exists(db, self._chosen['bookId']): return self._chosen
            books = db.execute("SELECT id, title, measure FROM books WHERE owner_hash IS NULL AND json_extract(payload, '$.lesson.license') LIKE 'Public domain%' AND COALESCE(category, '') != 'tales' ORDER BY title, id").fetchall()
        if not books: return None
        book, title, measured = books[week % len(books)]
        lesson = (self.library.get(book) or {}).get('lesson', {})
        chapter, parts = week_parts(lesson.get('sections') or [], week // len(books))
        self._chosen = {'week':week, 'bookId':book, 'title':title, 'measure':told(measured), 'chapter':chapter, 'parts':parts} if parts else None
        return self._chosen

    def week(self, visitor=''):
        """This week's reading, and how many others have read each part of it so far."""
        chosen = self._week()
        if not chosen: return {'week':None}
        with self._connect() as db:
            read = dict(db.execute('SELECT part, COUNT(*) FROM week_reads WHERE week = ? AND book_id = ? AND visitor != ? GROUP BY part', (chosen['week'], chosen['bookId'], visitor)).fetchall())
        return {**chosen, 'readers':[read.get(part, 0) for part in range(len(chosen['parts']))]}

    def read_week(self, visitor, week, part):
        """A reader has come to the end of a part. What was read in an earlier week is not kept, and does not count now."""
        _check_visitor(visitor)
        chosen = self._week()
        if type(week) is not int or type(part) is not int: raise ValueError('共讀資料無效。')
        if chosen and week == chosen['week'] and 0 <= part < len(chosen['parts']):
            with self._connect() as db, db:
                db.execute('BEGIN IMMEDIATE')
                db.execute('DELETE FROM week_reads WHERE week != ?', (week,))
                if not db.execute('SELECT 1 FROM week_reads WHERE week = ? AND part = ? AND visitor = ?', (week, part, visitor)).fetchone():
                    row = (week, part, visitor, chosen['bookId'])
                    _check_capacity(db, self.library.max_bytes, sum(_bytes(str(value)) for value in row) + 64)
                    db.execute('INSERT INTO week_reads (week, part, visitor, book_id) VALUES (?, ?, ?, ?)', row)
        return self.week(visitor)
