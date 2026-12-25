"""A typing relay: the readers seated in one place type a passage together, one sentence each in turn."""
import re
import secrets
import unicodedata

PLAYERS = 8
PIECES = 8
LONGEST = 200
# Whoever types no new letter for this long gives the turn to the next one, and is out the second time in a row.
AWAY_SECONDS = 40
# However steadily the letters come, a turn is over after this long.
TURN_SECONDS = 300
LOBBY_SECONDS = 300
SHOWN_SECONDS = 90
# What a keyboard types, once accents are left off, and the typographic marks the pages turn into keys (site/sentences.mjs).
ODD = re.compile('[^ -~\u2018-\u201f\u2032\u2033\u2012-\u2015\u2212\u2026\u00a0\u2009\u200a\u202f]')
LIGATURES = {'œ':'oe', 'Œ':'Oe', 'æ':'ae', 'Æ':'Ae', 'ß':'ss'}
ENDS = re.compile(r'([.!?]["”’\')]*)\s+(?=["“‘\'(]*[A-Z])')
SHORT = re.compile(r'\b(?:Mr|Mrs|Ms|Dr|St|Prof|Jr|Sr|Mme|Mlle|Messrs|Capt|Col|Gen|Rev|Hon|No|vs|etc|[A-Z])\.$')
SPOT = re.compile(r'(?:all|\d{1,4}):\d{1,6}')


def _short(sentence):
    """A long sentence in pieces, cut after a comma or the like where there is one."""
    while len(sentence) > LONGEST:
        cut = max(sentence.rfind(mark, 40, LONGEST - 20) for mark in (', ', '; ', ': '))
        cut = cut + 1 if cut > 0 else sentence.rfind(' ', 40, LONGEST - 20)
        if cut <= 0: cut = LONGEST - 20
        yield sentence[:cut].strip()
        sentence = sentence[cut:].strip()
    if sentence: yield sentence


def _sentences(paragraph):
    text = unicodedata.normalize('NFC', ' '.join(paragraph.split()))
    for joined, plain in LIGATURES.items(): text = text.replace(joined, plain)
    whole = ''
    for part in ENDS.sub('\\1\n', text).split('\n'):
        whole = f'{whole} {part}'.strip()
        # "Mr." ends no sentence, and a word or two is no turn.
        if not SHORT.search(whole) and len(whole) >= 8:
            yield whole
            whole = ''
    if whole: yield whole


def _typeable(sentence):
    plain = ''.join(char for char in unicodedata.normalize('NFD', sentence) if not unicodedata.combining(char))
    return bool(re.search('[A-Za-z]{2}', plain)) and not ODD.search(plain)


def passage(book, spot, skip=0):
    """The next sentences of a public book from a paragraph on, as the site counts sections and paragraphs, and how many were skipped before them."""
    lesson = book.get('lesson') or {}
    sections, (section, part) = lesson.get('sections') or [], spot.split(':')
    if sections:
        chosen = int(section) if section != 'all' and int(section) < len(sections) else 0
        text = sections[chosen].get('text') or ''
    else: text = lesson.get('text') or ''
    paragraphs = [one.strip() for one in re.split(r'\n\s*\n', text) if one.strip()]
    part = int(part) if int(part) < len(paragraphs) else 0
    # A sentence with a formula or a foreign letter would stop whoever has to type it.
    def turns(paragraph): return [piece for sentence in _sentences(paragraph) if _typeable(sentence) for piece in _short(sentence)]
    pieces = []
    for paragraph in paragraphs[part:]:
        pieces += turns(paragraph)
        if len(pieces) >= skip + PIECES: break
    # At the last lines of a section too little is left for two: then one begins a paragraph or more before.
    while len(pieces) < 2 and part > 0:
        part -= 1
        pieces = turns(paragraphs[part]) + pieces
    # Past the end of the section one begins again, and the game after that goes on from there.
    if len(pieces) < skip + 2: skip = 0
    return pieces[skip:skip + PIECES], skip


def _keys(piece):
    """How many letters a sentence takes to type: the pages turn an ellipsis into three dots."""
    return len(piece) + 2 * piece.count('…')


class Relay:
    """One game. Players are visitor IDs, which never leave the server; the methods expect the lock of the places to be held."""

    def __init__(self, title, pieces, host, now, source=None, skip=0):
        # Where the passage came from, so that the next game goes on from there.
        self.source, self.skip, self.missed, self.stay = source, skip, set(), set()
        # How each player was last called, so that what somebody typed still counts once they have left.
        self.names = {}
        self.id, self.title, self.pieces, self.players, self.letters = secrets.token_hex(8), title, pieces, [host], {host:0}
        self.phase, self.who, self.turn, self.typed, self.version = 'lobby', 0, 0, 0, 0
        self.touched = self.started = self.begun = now
        self.seconds = 0

    def _changed(self, now):
        self.touched, self.version = now, self.version + 1

    def join(self, visitor, now):
        if visitor in self.players or self.phase == 'done': return visitor in self.players
        if len(self.players) >= PLAYERS: return False
        self.players.append(visitor)
        self.letters.setdefault(visitor, 0)
        # Someone coming in does not give the one whose turn it is more time.
        if self.phase == 'lobby': self.touched = now
        self.version += 1
        return True

    def quit(self, visitor, now):
        self.stay.discard(visitor)
        # Whoever comes back starts afresh.
        self.missed.discard(visitor)
        if visitor not in self.players or self.phase == 'done': return
        at = self.players.index(visitor)
        self.players.remove(visitor)
        # Whoever typed nothing leaves no trace.
        if not self.letters.get(visitor): self.letters.pop(visitor, None); self.names.pop(visitor, None)
        if at < self.who: self.who -= 1
        elif at == self.who: self.typed, self.begun = 0, now
        if self.players: self.who %= len(self.players)
        self._changed(now)

    def start(self, visitor, now):
        if self.phase != 'lobby' or len(self.players) < 2 or self.players[0] != visitor: return False
        self.phase, self.started, self.begun = 'play', now, now
        self._changed(now)
        return True

    def type(self, visitor, turn, typed, done, now):
        """How far the sentence is. What comes late, or from someone whose turn it is not, changes nothing."""
        if self.phase != 'play' or not self.players or turn != self.turn or self.players[self.who] != visitor: return
        if done:
            self.missed.discard(visitor)
            self.letters[visitor] += len(self.pieces[self.turn])
            self.turn, self.typed, self.who, self.begun = self.turn + 1, 0, (self.who + 1) % len(self.players), now
            if self.turn == len(self.pieces): self.phase, self.seconds, self.stay = 'done', max(1, round(now - self.started)), set(self.players)
            self._changed(now)
        elif self.typed < typed <= _keys(self.pieces[self.turn]):
            self.typed = typed
            self.missed.discard(visitor)
            self._changed(now)

    def _skip(self, now):
        quiet = self.players[self.who]
        if quiet in self.missed: return self.quit(quiet, now)
        self.missed.add(quiet)
        self.typed, self.who, self.begun = 0, (self.who + 1) % len(self.players), now
        self._changed(now)

    def _left(self, now):
        return min(AWAY_SECONDS - (now - self.touched), TURN_SECONDS - (now - self.begun))

    def alive(self, now):
        """Moves the game on when somebody has gone quiet; False once there is nothing left to show."""
        while self.phase == 'play' and self.players and self._left(now) <= 0: self._skip(now)
        return bool(self.players) and now - self.touched < {'lobby':LOBBY_SECONDS, 'play':AWAY_SECONDS, 'done':SHOWN_SECONDS}[self.phase]

    def state(self, visitor, person, now):
        self.names.update({who:person(who) for who in self.letters if person(who)})
        def shown(who): return {**self.names.get(who, {'id':'', 'name':'—'}), 'letters':self.letters[who]}
        seconds = self.seconds or (round(now - self.started) if self.phase == 'play' else 0)
        return {'id':self.id, 'version':self.version, 'title':self.title, 'phase':self.phase, 'pieces':self.pieces, 'turn':self.turn, 'typed':self.typed,
                'who':self.who, 'me':self.players.index(visitor) if visitor in self.players else None, 'seconds':seconds,
                'left':max(0, round(self._left(now))) if self.phase == 'play' else None,
                'players':[shown(who) for who in self.players], 'gone':[shown(who) for who, letters in self.letters.items() if letters and who not in self.players][-PLAYERS:]}
