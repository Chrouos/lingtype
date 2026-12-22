"""Small places where readers sit down together; kept only in memory."""
import re
import secrets
import threading
import time
from collections import OrderedDict, deque
from dataclasses import dataclass, field

from public_library import CODE, LOOK, VISITOR, printable, reader_name


PUBLIC = ('library', 'classroom', 'cafe', 'bookstore', 'beach', 'camp', 'stars', 'greenhouse', 'aquarium')
# A home has no public room: its room code is the code of the home.
PLACES = (*PUBLIC, 'home')
EMOTES = ('book', 'tea', 'think', 'write', 'music', 'stretch', 'wave', 'heart', 'laugh', 'cheer', 'dance', 'sleep')
SEATS = 10
NOTE = 60
SITTING = re.compile(r'[0-9a-f]{16}')
MAX_PARTS = 1_000_000
MAX_ROOMS = 500
SEAT_SECONDS = 75
MESSAGE_SECONDS = 600
SAY_SECONDS = 1.5
# A classroom may share one address, but one address cannot fill every seat.
SEATS_PER_ADDRESS = 24
# People at this many addresses have to object before someone's words are put away.
REPORTS_TO_MUTE = 2
MUTE_SECONDS = 3600


class PlaceError(ValueError):
    """A request a place refuses, with the HTTP status that says why."""

    def __init__(self, message, status):
        super().__init__(message)
        self.status = status


@dataclass
class Room:
    code: str
    seats: dict = field(default_factory=dict)
    messages: deque = field(default_factory=lambda: deque(maxlen=50))
    last: int = 0


@dataclass
class Sitter:
    id: str
    place: str
    room: Room
    seat: int
    name: str
    look: str
    book: str | None
    title: str
    typing: bool
    at: int
    of: int
    status: str
    note: str
    to: str
    address: str
    seen: float
    reports: set = field(default_factory=set)


def _check_visitor(visitor):
    if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('讀者資料無效。')


class Places:
    """Who sits where, and what they said in the last minutes.

    Visitor IDs are credentials: whoever has one can move or speak as that
    reader. They stay in here, and others see a random ID made for the sitting."""

    def __init__(self, titles, clock=time.monotonic, homes=lambda code: False):
        self.titles, self.clock, self.homes = titles, clock, homes
        # Public rooms always exist, so private rooms can never use up their space.
        self.rooms = {(place, ''):Room('') for place in PUBLIC}
        # One entry per visitor, which is what makes a seat exclusive across
        # rooms. Oldest sync first, so expiry removes from the front.
        self.sitters = OrderedDict()
        # Kept apart from the sitters: standing up must not reset the pause.
        self.said = {}
        # Until when each reader's name and line stay hidden.
        self.muted = {}
        self.lock = threading.Lock()

    def counts(self):
        with self.lock:
            self._expire()
            return {'places':{place:len(self.rooms[place, ''].seats) for place in PUBLIC}}

    def sync(self, place, visitor, room='', seat=None, name='', look='', book_id=None, typing=False, after=0, at=0, of=0, status='', note='', to='', address=''):
        """Heartbeat and poll in one: sit, move or stand up, and see the room."""
        _check_visitor(visitor)
        if seat is not None and (type(seat) is not int or not 0 <= seat < SEATS): raise ValueError('座位無效。')
        name = reader_name(name)
        if not isinstance(look, str) or not LOOK.fullmatch(look): raise ValueError('人物外觀無效。')
        if book_id is not None and not isinstance(book_id, str): raise ValueError('書籍資料無效。')
        if type(typing) is not bool: raise ValueError('輸入狀態無效。')
        if type(at) is not int or type(of) is not int or not 0 <= at <= of <= MAX_PARTS: raise ValueError('閱讀進度無效。')
        if status and status not in EMOTES: raise ValueError('狀態無效。')
        note = ' '.join(printable(note).split()) if isinstance(note, str) else None
        if note is None or len(note) > NOTE: raise ValueError(f'一句話最多 {NOTE} 字。')
        if not isinstance(to, str) or to and not SITTING.fullmatch(to): raise ValueError('對象無效。')
        self._check_room(place, room, after)
        # Reads the database, so it must not hold up everyone else's sync.
        title = self.titles(book_id) if book_id and VISITOR.fullmatch(book_id) else None
        if title is None: book_id, title = None, ''
        with self.lock:
            now = self._expire()
            if seat is None:
                self._stand(visitor)
                return self._state(place, room, visitor, after)
            if visitor in self.muted: name, note = reader_name(''), ''
            if address and visitor not in self.sitters and sum(one.address == address for one in self.sitters.values()) >= SEATS_PER_ADDRESS:
                raise PlaceError('這個網路位址已有太多人坐下。', 429)
            here, sitter = self._open(place, room), self.sitters.get(visitor)
            taken = here.seats.get(seat, visitor) != visitor
            if not taken:
                if sitter and sitter.room is here:
                    del here.seats[sitter.seat]
                    sitter.seat = seat
                else:
                    self._stand(visitor)
                    # A new ID in each room, so nobody can be followed between them.
                    sitter = self.sitters[visitor] = Sitter(secrets.token_hex(8), place, here, seat, name, look, book_id, title, typing, at, of, status, note, to, address, now)
                here.seats[seat] = visitor
            if sitter:
                sitter.name, sitter.look, sitter.book, sitter.title, sitter.typing, sitter.at, sitter.of, sitter.status, sitter.note, sitter.to, sitter.seen = name, look, book_id, title, typing, at, of, status, note, to, now
                self.sitters.move_to_end(visitor)
            return self._state(place, room, visitor, after, taken)

    def say(self, place, visitor, room='', kind='say', text='', after=0):
        _check_visitor(visitor)
        if kind == 'say':
            text = printable(text).strip() if isinstance(text, str) else ''
            if not 0 < len(text) <= 120: raise ValueError('一則訊息需要 1 到 120 字。')
        elif kind != 'emote' or text not in EMOTES: raise ValueError('訊息內容無效。')
        self._check_room(place, room, after)
        with self.lock:
            now = self._expire()
            sitter, here = self.sitters.get(visitor), self.rooms.get((place, room))
            if not sitter or sitter.room is not here: raise PlaceError('請先坐下再說話。', 409)
            self.said = {who:when for who, when in self.said.items() if now - when < SAY_SECONDS}
            if visitor in self.said: raise PlaceError('說得太快了，請稍等一下。', 429)
            self.said[visitor] = now
            # Numbered by wall clock: after a restart, or in a room opened again,
            # numbers continue above every one a page has already seen.
            here.last = max(here.last + 1, int(time.time() * 1000))
            here.messages.append((now, {'n':here.last, 'id':sitter.id, 'name':sitter.name, 'kind':kind, 'text':text}))
            return self._state(place, room, visitor, after)

    def report(self, place, visitor, room='', person='', address=''):
        """Object to what someone shows; returns their sitting ID and words for the operator."""
        _check_visitor(visitor)
        if not isinstance(person, str) or not SITTING.fullmatch(person): raise ValueError('對象無效。')
        self._check_room(place, room, 0)
        with self.lock:
            now = self._expire()
            here = self.rooms.get((place, room))
            found = next(((who, self.sitters[who]) for who in here.seats.values() if self.sitters[who].id == person), None) if here else None
            if not found: raise PlaceError('這個人已經離開了。', 404)
            who, sitter = found
            if who == visitor: raise ValueError('對象無效。')
            words = f'{sitter.name}：{sitter.note}'
            sitter.reports.add(address or visitor)
            if len(sitter.reports) >= REPORTS_TO_MUTE:
                self.muted[who] = now + MUTE_SECONDS
                sitter.name, sitter.note = reader_name(''), ''
            return person, words

    def leave(self, place, visitor):
        _check_visitor(visitor)
        with self.lock:
            self._expire()
            sitter = self.sitters.get(visitor)
            # The goodbye may arrive after the reader sat down somewhere else.
            if sitter and sitter.place == place: self._stand(visitor)
        return {'left':True}

    def close_home(self, code):
        with self.lock:
            room = self.rooms.pop(('home', code), None)
            for visitor in list(room.seats.values()) if room else (): self._stand(visitor)

    def _check_room(self, place, room, after):
        if not isinstance(room, str) or room and not CODE.fullmatch(room): raise ValueError('房間代碼無效。')
        if type(after) is not int or after < 0: raise ValueError('訊息位置無效。')
        # Asked every time: an operator removes a home without telling the server.
        if place not in PLACES or place == 'home' and not (room and self.homes(room)): raise PlaceError('找不到這個地方。', 404)

    # The methods below expect the lock to be held.

    def _expire(self):
        now = self.clock()
        while self.sitters:
            visitor, sitter = next(iter(self.sitters.items()))
            if now - sitter.seen < SEAT_SECONDS: break
            self._stand(visitor)
        self.muted = {who:until for who, until in self.muted.items() if until > now}
        for key, room in list(self.rooms.items()):
            while room.messages and now - room.messages[0][0] >= MESSAGE_SECONDS: room.messages.popleft()
            if room.code and not room.seats and not room.messages: del self.rooms[key]
        return now

    def _open(self, place, code):
        if (place, code) not in self.rooms:
            if len(self.rooms) >= MAX_ROOMS: raise PlaceError('房間已滿，請稍後再試。', 503)
            self.rooms[place, code] = Room(code)
        return self.rooms[place, code]

    def _stand(self, visitor):
        sitter = self.sitters.pop(visitor, None)
        if sitter: del sitter.room.seats[sitter.seat]

    def _state(self, place, code, visitor, after, taken=False):
        # Watching a private room nobody has sat down in does not create it.
        room = self.rooms.get((place, code)) or Room(code)
        people = [(seat, self.sitters[who]) for seat, who in sorted(room.seats.items())]
        you = self.sitters.get(visitor)
        if you and you.room is not room: you = None
        # A number above the last one is from before a restart.
        if after > room.last: after = 0
        return {'you':you.id if you else None, 'seat':you.seat if you else None, 'taken':taken,
                'people':[{'id':p.id, 'seat':seat, 'name':p.name, 'look':p.look, 'bookId':p.book, 'title':p.title, 'typing':p.typing, 'at':p.at, 'of':p.of, 'status':p.status, 'note':p.note, 'to':p.to} for seat, p in people],
                'messages':[message for _, message in room.messages if message['n'] > after], 'last':room.last}
