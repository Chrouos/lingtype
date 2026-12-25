"""One world where readers walk about, sit down together and talk; kept only in memory."""
import math
import re
import secrets
import threading
import time
from collections import OrderedDict, deque
from dataclasses import dataclass, field

import relay
import rounds
from margin import STORIES
from public_library import CODE, EMOTES, LOOK, ROOM, VISITOR, printable, reader_name


PUBLIC = ('library', 'classroom', 'cafe', 'bookstore', 'beach', 'camp', 'stars', 'greenhouse', 'aquarium', 'pavilion', 'train', 'market')
# The streets and everything between the places. Nobody has a seat there, only a position.
TOWN = 'town'
WORLD = (*PUBLIC, TOWN)
# A home has no public room: its room code is the code of the home.
PLACES = (*WORLD, 'home')
SEATS = 10
# In the pavilion the seats belong to its tables, two by two (TABLES in site/signs.mjs).
GAMES_AT = 'pavilion'
# In place of a table's code: a game with somebody of the town, which is on the reader's own page alone.
TOWN_GAME = 'town'
NOTE = 60
SITTING = re.compile(r'[0-9a-f]{16}')
MAX_PARTS = 1_000_000
MAX_ROOMS = 500
SEAT_SECONDS = 75
MESSAGE_SECONDS = 600
SAY_SECONDS = 1.5
# Distances in the world, as the pages measure them (site/grounds.mjs): how far away people are seen and heard.
EDGE = 600
# An invitation to a living room; the code opens its door, so only the one invited is told.
HOME_INVITE = re.compile(r'home:[a-z0-9]{8}')
# The short stories are on every reader's shelf, so one can be read along by its name alone.
STORY_INVITE = re.compile(r'story-(?:coffee|library|meeting|morning|garden|journey|inner-voice):all:0')
# A seat at a table where something is read together.
ROUND_INVITE = re.compile(r'round:[0-9a-f]{16}')
# Which sentence of how many somebody is at, in which section of the book they show.
LINE = re.compile(r'(?:all|[0-9]{1,4}):[0-9]{1,6}:[0-9]{1,6}')
SIGHT = 280
HEARING = 130
MAX_AROUND = 40
MAX_WALKERS = 200
# A classroom may share one address, but one address cannot fill every seat.
SEATS_PER_ADDRESS = 24
PEOPLE_PER_ADDRESS = 60
# How many who have left are still known, so that a hush or a report outlives a short way home.
MAX_KNOWN = 5000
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
    game: relay.Relay | None = None
    rounds: dict = field(default_factory=dict)  # what is read together at a table, by its ID


@dataclass
class Sitter:
    id: str
    place: str
    room: Room
    seat: int | None  # None for whoever is walking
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
    x: float | None = None
    z: float | None = None
    turn: float = 0
    pet: str = ''
    invite: str = ''
    line: str = ''
    near: str = ''  # the place a walker is standing in
    board: dict | None = None  # the game on the table they sit at
    reports: set = field(default_factory=set)


def _number(value, most):
    # Not a number is within nothing, and a whole number of any length can be compared.
    return type(value) in (int, float) and abs(value) <= most


def _apart(one, other):
    """How far apart two people are, or None when either has not said where they are."""
    if one is None or other is None or one.x is None or other.x is None: return None
    return math.hypot(one.x - other.x, one.z - other.z)


def _check_visitor(visitor):
    if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('讀者資料無效。')


class Places(rounds.Gatherings):
    """Who sits where, and what they said in the last minutes.

    Visitor IDs are credentials: whoever has one can move or speak as that
    reader. They stay in here, and others see a random ID made for the sitting."""

    refusal = PlaceError

    def __init__(self, titles, clock=time.monotonic, homes=lambda code: False, books=lambda book: None, boards=lambda visitor, code: None):
        self.titles, self.clock, self.homes, self.books, self.boards = titles, clock, homes, books, boards
        # Public rooms always exist, so private rooms can never use up their space.
        self.rooms = {(place, ''):Room('') for place in WORLD}
        # One entry per visitor, which is what makes a seat exclusive across
        # rooms. Oldest sync first, so expiry removes from the front.
        self.sitters = OrderedDict()
        # Kept apart from the sitters: standing up must not reset the pause.
        self.said = {}
        # Until when each reader's name and line stay hidden.
        self.muted = {}
        # The open-world ID and the objections of whoever left, oldest first.
        self.known = OrderedDict()
        self.lock = threading.Lock()

    def counts(self):
        with self.lock:
            self._expire()
            # Whoever stands about counts too, but where anyone is on the ground is only for those near them.
            afoot = [self.sitters[who].near for who in self.rooms[TOWN, ''].seats.values()]
            return {'places':{place:len(self.rooms[place, ''].seats) + afoot.count(place) for place in PUBLIC}}

    def sync(self, place, visitor, room='', seat=None, name='', look='', book_id=None, typing=False, after=0, at=0, of=0, status='', note='', to='', address='', x=None, z=None, turn=0, pet='', invite='', near='', line='', board=''):
        """Heartbeat and poll in one: sit, walk or go away, and see who is about."""
        _check_visitor(visitor)
        if seat is not None and (type(seat) is not int or not 0 <= seat < SEATS): raise ValueError('座位無效。')
        name = reader_name(name)
        if not isinstance(look, str) or not LOOK.fullmatch(look): raise ValueError('人物外觀無效。')
        if book_id is not None and not isinstance(book_id, str): raise ValueError('書籍資料無效。')
        if type(typing) is not bool: raise ValueError('輸入狀態無效。')
        if type(at) is not int or type(of) is not int or not 0 <= at <= of <= MAX_PARTS: raise ValueError('閱讀進度無效。')
        if status and status not in (*EMOTES, 'invite'): raise ValueError('狀態無效。')
        note = ' '.join(printable(note).split()) if isinstance(note, str) else None
        if note is None or len(note) > NOTE: raise ValueError(f'一句話最多 {NOTE} 字。')
        if not isinstance(to, str) or to and not SITTING.fullmatch(to): raise ValueError('對象無效。')
        if (x is None) != (z is None) or x is not None and not (_number(x, EDGE) and _number(z, EDGE)) or not _number(turn, 1000): raise ValueError('位置無效。')
        if not isinstance(pet, str) or pet and not ROOM['pet'].fullmatch(pet): raise ValueError('寵物無效。')
        # Where in which book someone is asked to come and read along.
        if not isinstance(invite, str) or invite and not (VISITOR.fullmatch(invite[:32]) and invite[32:33] == ':' and relay.SPOT.fullmatch(invite[33:])) and not HOME_INVITE.fullmatch(invite) and not STORY_INVITE.fullmatch(invite) and not ROUND_INVITE.fullmatch(invite): raise ValueError('邀請無效。')
        if not isinstance(line, str) or line and not LINE.fullmatch(line): raise ValueError('閱讀進度無效。')
        if not isinstance(board, str) or board and board != TOWN_GAME and not CODE.fullmatch(board): raise ValueError('桌號無效。')
        self._check_room(place, room, after)
        walking = place == TOWN
        if walking and (seat is not None or x is None): raise ValueError('位置無效。')
        # Reads the database, so it must not hold up everyone else's sync.
        title = STORIES[book_id][0] if book_id in STORIES else self.titles(book_id) if book_id and VISITOR.fullmatch(book_id) else None
        # Of a book nobody else can open, nothing is told.
        if title is None: book_id, title, line = None, '', ''
        # So does this. The tables also ask in here whose name is put away, so it is never done with the lock held.
        if place != GAMES_AT or room or seat is None: board = ''
        board = {'code':'', 'game':'', 'phase':TOWN_GAME} if board == TOWN_GAME else self.boards(visitor, board) if board else None
        with self.lock:
            now = self._expire()
            if seat is None and not walking:
                self._stand(visitor)
                return self._state(place, room, visitor, after)
            if visitor in self.muted: name, note = reader_name(''), ''
            sitter = self.sitters.get(visitor)
            if address and (not sitter or sitter.seat is None and not walking):
                theirs = [one for who, one in self.sitters.items() if one.address == address and who != visitor]
                if len(theirs) >= PEOPLE_PER_ADDRESS or not walking and sum(one.seat is not None for one in theirs) >= SEATS_PER_ADDRESS:
                    raise PlaceError('這個網路位址已有太多人坐下。', 429)
            here = self._open(place, room)
            if walking and visitor not in here.seats and len(here.seats) >= MAX_WALKERS: raise PlaceError('路上已有太多人，請稍後再試。', 429)
            # Whoever walks holds a key of their own, so only seats can be taken.
            key = visitor if walking else seat
            taken = here.seats.get(key, visitor) != visitor
            if not taken:
                if sitter and sitter.room is here:
                    del here.seats[visitor if walking else sitter.seat]
                    sitter.seat = seat
                else:
                    # In the open world the ID stays the same, also after a while at home: whoever
                    # was hushed or reported stays so. A private room gives a new one.
                    self._stand(visitor)
                    same, objections = self.known[visitor][:2] if not room and visitor in self.known else (secrets.token_hex(8), set())
                    sitter = self.sitters[visitor] = Sitter(same, place, here, seat, name, look, book_id, title, typing, at, of, status, note, to, address, now, reports=objections)
                here.seats[key] = visitor
            if sitter:
                sitter.name, sitter.look, sitter.book, sitter.title, sitter.typing, sitter.at, sitter.of, sitter.status, sitter.note, sitter.to, sitter.seen = name, look, book_id, title, typing, at, of, status, note, to, now
                sitter.x, sitter.z, sitter.turn, sitter.pet, sitter.invite, sitter.line, sitter.near, sitter.board = x, z, turn, pet, invite, line, near if near in PUBLIC else '', board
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
            if visitor in self.muted: raise PlaceError('有人檢舉了你的話，請一小時後再說。', 403)
            self.said = {who:when for who, when in self.said.items() if now - when < SAY_SECONDS}
            if visitor in self.said: raise PlaceError('說得太快了，請稍等一下。', 429)
            self.said[visitor] = now
            # Numbered by wall clock: after a restart, or in a room opened again,
            # numbers continue above every one a page has already seen.
            here.last = max(self._last(here) + 1, int(time.time() * 1000))
            here.messages.append((now, {'n':here.last, 'id':sitter.id, 'name':sitter.name, 'kind':kind, 'text':text}, (sitter.x, sitter.z)))
            return self._state(place, room, visitor, after)

    def report(self, place, visitor, room='', person='', address=''):
        """Object to what someone shows; returns their sitting ID and words for the operator."""
        _check_visitor(visitor)
        if not isinstance(person, str) or not SITTING.fullmatch(person): raise ValueError('對象無效。')
        self._check_room(place, room, 0)
        with self.lock:
            now = self._expire()
            # In the open world the person may have got up, or be just outside.
            rooms = [one for one in (self._streets() if not room else [self.rooms.get((place, room))]) if one]
            found = next(((who, self.sitters[who]) for one in rooms for who in one.seats.values() if self.sitters[who].id == person), None)
            if not found: raise PlaceError('這個人已經離開了。', 404)
            who, sitter = found
            if who == visitor: raise ValueError('對象無效。')
            # Only somebody who is there can object, and only to what could reach them.
            by = self.sitters.get(visitor)
            def reached(one, x, z, far=SIGHT): return one is by.room if by.x is None or x is None else math.hypot(by.x - x, by.z - z) <= far
            def heard(one, x, z): return one is by.room and by.seat is not None or reached(one, x, z, HEARING)
            if not by or not any(by.room is one for one in rooms) or not reached(sitter.room, sitter.x, sitter.z): raise PlaceError('你不在這個人附近。', 409)
            said = [message['text'] for one in rooms for _, message, (x, z) in one.messages if message['id'] == person and message['kind'] == 'say' and heard(one, x, z)]
            # What they wrote at a table counts only for whoever sits there and has been shown it.
            written = [text for one in sitter.room.rounds.values() if one.reads(visitor) for text in one.said(who)]
            words = f'{sitter.name}：' + ' / '.join(text for text in (sitter.note, *said[-5:], *written) if text)
            # What somebody hushed shows is no longer theirs, so it cannot count against them later.
            if who not in self.muted: sitter.reports.add(address or visitor)
            if len(sitter.reports) >= REPORTS_TO_MUTE:
                self.muted[who] = now + MUTE_SECONDS
                # After the hush two addresses have to object anew, also to whoever was reported before they went into a private room.
                sitter.reports.clear()
                if who in self.known: self.known[who][1].clear()
                sitter.name, sitter.note = reader_name(''), ''
                for one in sitter.room.rounds.values(): one.silence(who)
                for one in rooms:
                    for kept in [kept for kept in one.messages if kept[1]['id'] == person]: one.messages.remove(kept)
            return person, words

    def relay(self, place, visitor, room='', action='look', book_id='', spot='all:0', turn=0, typed=0, done=False):
        """The typing relay of a place: whoever has a seat there can open one, join it and type when it is their turn."""
        _check_visitor(visitor)
        self._check_room(place, room, 0)
        if action not in ('open', 'join', 'start', 'type', 'quit', 'look'): raise ValueError('接力動作無效。')
        if type(turn) is not int or type(typed) is not int or type(done) is not bool or not 0 <= typed <= 1000: raise ValueError('接力進度無效。')
        pieces = title = None
        if action == 'open':
            if not isinstance(book_id, str) or not VISITOR.fullmatch(book_id) or not isinstance(spot, str) or not relay.SPOT.fullmatch(spot): raise ValueError('書籍資料無效。')
            # Splitting a whole book takes a while, so only for somebody who could play it.
            with self.lock:
                self._expire()
                sitter, here = self.sitters.get(visitor), self.rooms.get((place, room))
                if not sitter or sitter.room is not here or sitter.seat is None: raise PlaceError('請先坐下再玩。', 409)
                if here.game and here.game.phase != 'done': raise PlaceError('這裡已經有人在玩。', 409)
            # Reads the database, so it must not hold up everyone else.
            title, book = self.titles(book_id), self.books(book_id)
            with self.lock: last = self._last_game(place, room, (book_id, spot))
            skip = last.skip + len(last.pieces) if last else 0
            pieces, skip = relay.passage(book, spot, skip) if title and book else ([], 0)
            if len(pieces) < 2: raise PlaceError('這本書不能玩接力。', 409)
        with self.lock:
            now = self._expire()
            sitter, here = self.sitters.get(visitor), self.rooms.get((place, room))
            if not sitter or sitter.room is not here or sitter.seat is None: raise PlaceError('請先坐下再玩。', 409)
            if action == 'open':
                if here.game and here.game.phase != 'done': raise PlaceError('這裡已經有人在玩。', 409)
                last, here.game = self._last_game(place, room, (book_id, spot)), relay.Relay(title, pieces, visitor, now, (book_id, spot), skip)
                # Whoever has just played and is still looking at the result plays on.
                for who in last.stay if last else ():
                    if who in here.seats.values(): here.game.join(who, now)
            elif self._game(here, visitor, now):
                if action == 'join' and not here.game.join(visitor, now): raise PlaceError('接力的人數已滿。', 409)
                if action == 'start': here.game.start(visitor, now)
                if action == 'type': here.game.type(visitor, turn, typed, done, now)
                if action == 'quit': here.game.quit(visitor, now)
            return {'relay':self._game(here, visitor, now)}

    def hides(self, visitor):
        """Whether what this reader calls themselves is put away for now; asked by the game tables too."""
        with self.lock: return self.muted.get(visitor, 0) > self.clock()

    def across(self, visitor):
        """Who sits on the other side of a reader's table in the pavilion, if anyone does."""
        with self.lock:
            self._expire()
            sitter = self.sitters.get(visitor)
            if not sitter or sitter.place != GAMES_AT or sitter.room.code or sitter.seat is None: return ''
            return sitter.room.seats.get(sitter.seat ^ 1, '')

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

    def _check(self, place, visitor, room):
        _check_visitor(visitor)
        self._check_room(place, room, 0)

    def _check_room(self, place, room, after):
        if not isinstance(room, str) or room and not CODE.fullmatch(room): raise ValueError('房間代碼無效。')
        if type(after) is not int or after < 0: raise ValueError('訊息位置無效。')
        # Asked every time: an operator removes a home without telling the server.
        if place not in PLACES or place == TOWN and room or place == 'home' and not (room and self.homes(room)): raise PlaceError('找不到這個地方。', 404)

    # The methods below expect the lock to be held.

    def _expire(self):
        now = self.clock()
        while self.sitters:
            visitor, sitter = next(iter(self.sitters.items()))
            if now - sitter.seen < SEAT_SECONDS: break
            self._stand(visitor)
        while self.known and next(iter(self.known.values()))[2] <= now: self.known.popitem(last=False)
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
        if not sitter: return
        if sitter.room.game: sitter.room.game.quit(visitor, self.clock())
        for one in sitter.room.rounds.values(): one.quit(visitor, self.clock())
        del sitter.room.seats[visitor if sitter.seat is None else sitter.seat]
        if sitter.room.code: return
        self.known[visitor] = (sitter.id, sitter.reports, self.clock() + MUTE_SECONDS)
        self.known.move_to_end(visitor)
        if len(self.known) > MAX_KNOWN: self.known.popitem(last=False)

    def _last_game(self, place, code, source):
        room = self.rooms.get((place, code))
        return room.game if room and room.game and room.game.phase == 'done' and room.game.source == source else None

    def _game(self, room, visitor, now):
        if room.game and not room.game.alive(now): room.game = None
        def person(who):
            sitter = self.sitters.get(who)
            # Whoever went on to another room keeps the name they had here: the one there is not for these players.
            return {'id':sitter.id, 'name':sitter.name} if sitter and sitter.room is room else {'id':'', 'name':reader_name('')} if who in self.muted else None
        return room.game.state(visitor, person, now) if room.game else None

    def _calls(self, you):
        """The relays somebody on foot is near enough to join."""
        calls, now = [], self.clock()
        for place in PUBLIC:
            game = self.rooms[place, ''].game
            if not game or not game.alive(now) or game.phase == 'done': continue
            host = self.sitters.get(game.players[0])
            far = _apart(you, host)
            if far is not None and far <= HEARING: calls.append({'place':place, 'id':host.id, 'name':host.name})
        return calls

    def _streets(self):
        return [self.rooms[place, ''] for place in WORLD]

    def _last(self, room):
        # The open world counts its messages together, so a page that walks on misses none.
        return room.last if room.code else max(one.last for one in self._streets())

    def _heard(self, room, you, after):
        for one in [room] if room.code else self._streets():
            for _, message, (x, z) in one.messages:
                if message['n'] <= after: continue
                if one is not room and (you is None or you.x is None or x is None or math.hypot(you.x - x, you.z - z) > HEARING): continue
                if room is one and you and you.seat is None and x is not None and math.hypot(you.x - x, you.z - z) > HEARING: continue
                yield message

    def _around(self, room, you):
        """Whoever is near in the open world but not on a seat in this place, nearest first."""
        near = [(far, p) for one in self._streets() if one is not room or you.seat is None for p in map(self.sitters.get, one.seats.values()) if p is not you and (far := _apart(you, p)) is not None and far <= SIGHT]
        return [p for _, p in sorted(near, key=lambda pair: pair[0])[:MAX_AROUND]]

    def _state(self, place, code, visitor, after, taken=False):
        # Watching a private room nobody has sat down in does not create it.
        room = self.rooms.get((place, code)) or Room(code)
        you = self.sitters.get(visitor)
        if you and you.room is not room: you = None
        last = self._last(room)
        # A number above the last one is from before a restart.
        if after > last: after = 0
        def shown(p): return {'id':p.id, 'seat':p.seat, 'name':p.name, 'look':p.look, 'bookId':p.book, 'title':p.title, 'typing':p.typing, 'at':p.at, 'of':p.of, 'line':p.line, 'status':p.status, 'note':p.note, 'to':p.to, 'invite':p.invite if you and (p is you or p.to == you.id) else '', **({'board':p.board} if p.board else {})}
        state = {'you':you.id if you else None, 'seat':you.seat if you else None, 'taken':taken,
                 'people':[] if place == TOWN else [shown(self.sitters[who]) for _, who in sorted(room.seats.items())],
                 'messages':sorted(self._heard(room, you, after), key=lambda message: message['n']), 'last':last}
        if place == TOWN: state['calls'], state['rounds'] = self._calls(you), self._near(you, _apart, HEARING, PUBLIC)
        else: state.update(relay=self._game(room, visitor, self.clock()), **self._rounds(room, visitor, self.clock()))
        if not code: state['around'] = [{**shown(p), 'place':p.place, 'x':p.x, 'z':p.z, 'turn':p.turn, 'pet':p.pet} for p in self._around(room, you)] if you and you.x is not None else []
        return state
