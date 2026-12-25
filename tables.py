"""Board-game tables for two, kept in SQLite: a game goes on over days and restarts, and does not need both to be there at once."""
import json
import re
import secrets
import sqlite3
import threading
import time
from contextlib import closing
from pathlib import Path

from boards import GAMES, replay
from places import PlaceError
from public_library import CODE, VISITOR, reader_name

DAY = 86400
# How long a table waits for somebody, a move may take, and a finished game can still be looked at.
WAIT_SECONDS, MOVE_SECONDS, KEPT_SECONDS = DAY, 3 * DAY, 3 * DAY
# Not seen at the table for this long, the other one may end the game; nobody has lost it then.
AWAY_SECONDS = 60
HERE_SECONDS = 15
SAY_SECONDS = 1.5
# Waiting tables and running games of one reader, waiting tables from one address, and everything together.
WAITING, HELD, WAITING_PER_ADDRESS, LIVE, KEPT = 2, 6, 12, 500, 2000
SHOWN = 30
# What can be said at a table: phrases the pages know in English (site/tables.mjs), and nothing else.
WORDS = ('hello', 'turn', 'nice', 'think', 'oops', 'later', 'good')
REPORTS_TO_HIDE = 2
ACTIONS = ('join', 'look', 'move', 'say', 'resign', 'draw', 'refuse', 'claim', 'rematch', 'leave', 'end')
COLUMNS = ('code', 'game', 'listed', 'phase', 'version', 'news', 'round', 'moves', 'host', 'guest', 'ids', 'names', 'first', 'turn', 'offer', 'asked', 'again', 'result', 'words', 'changed')
PACKED = ('ids', 'names', 'asked', 'result', 'words')


class Tables:
    """Visitor IDs are credentials and stay in here: others see an ID made for the table, and a name."""

    def __init__(self, path, hidden=lambda visitor: False, clock=time.time):
        self.path, self.hidden, self.clock, self.lock = Path(path), hidden, clock, threading.Lock()
        # Who was last seen at which table, when they last said something, from where a waiting table was opened, and who
        # objected to a name. Only in memory: no address is written down.
        self.seen, self.said, self.addresses, self.objections, self.swept, self.began = {}, {}, {}, {}, 0, clock()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("""CREATE TABLE IF NOT EXISTS tables (code TEXT PRIMARY KEY, game TEXT NOT NULL, listed INTEGER NOT NULL, phase TEXT NOT NULL,
                version INTEGER NOT NULL, news INTEGER NOT NULL, round INTEGER NOT NULL, moves TEXT NOT NULL, host TEXT NOT NULL, guest TEXT NOT NULL, ids TEXT NOT NULL, names TEXT NOT NULL,
                first INTEGER NOT NULL, turn INTEGER, offer INTEGER, asked TEXT NOT NULL, again INTEGER, result TEXT NOT NULL, words TEXT NOT NULL, changed REAL NOT NULL)""")
            for column in ('host', 'guest', 'phase'): db.execute(f'CREATE INDEX IF NOT EXISTS tables_{column} ON tables ({column})')

    def open(self, visitor, game, name='', listed=True, address='', across=''):
        """A new table with one reader at it. If the one who sits across waits for somebody at the same game, the two play it instead."""
        self._check(visitor)
        if not isinstance(game, str) or game not in GAMES or type(listed) is not bool: raise ValueError('棋種無效。')
        name = reader_name(name)
        with self.lock, closing(sqlite3.connect(self.path)) as db, db:
            now = self._sweep(db)
            waits = self._rows(db, "phase = 'open' AND listed = 1 AND host = ? AND game = ? ORDER BY changed DESC LIMIT 1", (across, game)) if listed and across and across != visitor else []
            for table in waits:
                self._join(db, table, visitor, None, name, now)
                table['news'] += 1
                self._save(db, table)
                return self._state(table, visitor, now)
            self._room(db, visitor)
            if db.execute("SELECT COUNT(*) FROM tables WHERE phase = 'open' AND host = ?", (visitor,)).fetchone()[0] >= WAITING: raise PlaceError('你已經有兩桌在等人了。', 409)
            waiting = {code for code, in db.execute("SELECT code FROM tables WHERE phase = 'open'")}
            self.addresses = {code:where for code, where in self.addresses.items() if code in waiting}
            if address and list(self.addresses.values()).count(address) >= WAITING_PER_ADDRESS: raise PlaceError('這個網路位址已經開了太多桌。', 429)
            if db.execute("SELECT COUNT(*) FROM tables WHERE phase != 'done'").fetchone()[0] >= LIVE: raise PlaceError('現在桌子都滿了，請稍後再試。', 503)
            table = {'code':''.join(secrets.choice('abcdefghijklmnopqrstuvwxyz0123456789') for _ in range(8)), 'game':game, 'listed':int(listed), 'phase':'open', 'version':1, 'news':1, 'round':0, 'moves':'',
                     'host':visitor, 'guest':'', 'ids':[secrets.token_hex(4), ''], 'names':[name, ''], 'first':0, 'turn':None, 'offer':None, 'asked':[-2, -2], 'again':None, 'result':None, 'words':[None, None], 'changed':now}
            self.addresses[table['code']] = address
            self.seen[table['code'], visitor] = now
            self._save(db, table)
            return self._state(table, visitor, now)

    def laid(self, visitor, code):
        """What others may know of the game a reader has before them: nothing of a table for a friend, or of one they are not at."""
        if not isinstance(code, str) or not CODE.fullmatch(code): return None
        with self.lock, closing(sqlite3.connect(self.path)) as db:
            table = db.execute("SELECT game, phase FROM tables WHERE code = ? AND listed = 1 AND phase != 'done' AND (host = ? OR guest = ?)", (code, visitor, visitor)).fetchone()
        return {'code':code, 'game':table[0], 'phase':table[1]} if table else None

    def list(self, visitor):
        """The reader's own games, and those anybody can join or watch, wherever in the world they were opened."""
        self._check(visitor)
        with self.lock, closing(sqlite3.connect(self.path)) as db, db:
            now = self._sweep(db)
            mine = [self._brief(table, visitor, now) for table in self._rows(db, 'host = ? OR guest = ? ORDER BY changed DESC', (visitor, visitor))]
            found = {phase:self._rows(db, f"phase = '{phase}' AND listed = 1 AND host != ? AND guest != ? ORDER BY changed DESC LIMIT 200", (visitor, visitor)) for phase in ('open', 'play')}
            # Whoever is at the table right now comes first, and a game nobody is at is nothing to watch.
            waiting = sorted(found['open'], key=lambda table: not self._here(table, 0, now))
            playing = [table for table in found['play'] if self._here(table, 0, now) or self._here(table, 1, now)]
            return {'mine':mine, 'open':[self._brief(table, visitor, now) for table in waiting[:SHOWN]], 'playing':[self._brief(table, visitor, now) for table in playing[:SHOWN]]}

    def act(self, action, visitor, code, version=0, move='', word='', name='', news=0):
        """One thing done at a table. Whoever acts on something that has changed meanwhile changes nothing and is shown how it is."""
        self._check(visitor)
        if action not in ACTIONS: raise ValueError('動作無效。')
        if not isinstance(code, str) or not CODE.fullmatch(code): raise ValueError('桌號無效。')
        if type(version) is not int or type(news) is not int: raise ValueError('桌子的狀態無效。')
        with self.lock, closing(sqlite3.connect(self.path)) as db, db:
            now = self._sweep(db)
            table = next(iter(self._rows(db, 'code = ?', (code,))), None)
            if not table: raise PlaceError('這張桌子已經收起來了。', 404)
            me = self._me(table, visitor)
            # However many look on, the two who play are always noticed.
            if me is not None or len(self.seen) < 20 * LIVE or (code, visitor) in self.seen: self.seen[code, visitor] = now
            if action == 'look':
                if news == table['news']: return {'same':True, 'away':self._away(table, now), 'watching':self._watching(table, now), 'left':self._left(table, now)}
                return self._state(table, visitor, now)
            if action == 'join': self._join(db, table, visitor, me, reader_name(name), now)
            elif me is None: raise PlaceError('你不在這張桌子。', 403)
            elif action == 'say': self._say(table, me, visitor, word, now)
            elif action == 'leave':
                if self._leave(db, table, me, version): return {'left':True}
            elif version != table['version']: return {**self._state(table, visitor, now), 'stale':True}
            else: getattr(self, f'_{action}')(table, me, move, now)
            table['news'] += 1
            self._save(db, table)
            return self._state(table, visitor, now)

    def report(self, visitor, code, person, address=''):
        """Object to a name; returns the ID at the table and the name for the operator."""
        self._check(visitor)
        if not isinstance(code, str) or not CODE.fullmatch(code): raise ValueError('桌號無效。')
        with self.lock, closing(sqlite3.connect(self.path)) as db, db:
            table = next(iter(self._rows(db, 'code = ?', (code,))), None)
            if not table or not isinstance(person, str) or not person or person not in table['ids']: raise PlaceError('找不到這個人。', 404)
            who = table['ids'].index(person)
            if who == self._me(table, visitor): raise ValueError('對象無效。')
            words = f"{table['names'][who]}（棋桌）"
            if len(self.objections) < 20 * LIVE or person in self.objections: self.objections.setdefault(person, set()).add(address or visitor)
            if len(self.objections.get(person, ())) >= REPORTS_TO_HIDE:
                table['names'][who], table['news'] = reader_name(''), table['news'] + 1
                self._save(db, table)
            return person, visitor, words

    # ---- what each action does; the methods below expect the lock to be held

    def _join(self, db, table, visitor, me, name, now):
        if me is not None: raise PlaceError('你已經在這張桌子了。', 409)
        if table['phase'] != 'open': raise PlaceError('有人先坐下了。你可以在旁邊看。', 409)
        self._room(db, visitor)
        table['guest'], table['ids'][1], table['names'][1] = visitor, secrets.token_hex(4), name
        self.seen[table['code'], visitor] = now
        self._begin(table, secrets.randbelow(2), now)

    def _begin(self, table, first, now):
        table.update(phase='play', first=first, turn=first, moves='', offer=None, asked=[-2, -2], again=None, result=None, round=table['round'] + 1, version=table['version'] + 1, changed=now)

    def _finish(self, table, winner, why, now):
        table.update(phase='done', turn=None, offer=None, again=None, result={'winner':winner, 'why':why}, version=table['version'] + 1, changed=now)

    def _playing(self, table):
        if table['phase'] != 'play': raise PlaceError('這盤棋沒有在進行。', 409)

    def _move(self, table, me, move, now):
        self._playing(table)
        if table['turn'] != me: raise PlaceError('還沒輪到你。', 409)
        game = replay(table['game'], table['moves'].split())
        game.play(move)
        table['moves'] = f"{table['moves']} {move}".strip()
        # To play on is to refuse; whoever asked and then moves is still asking.
        if table['offer'] != me: table['offer'] = None
        if game.over: return self._finish(table, None if game.over['winner'] is None else game.over['winner'] ^ table['first'], game.over['why'], now)
        table.update(turn=game.turn ^ table['first'], version=table['version'] + 1, changed=now)

    def _say(self, table, me, visitor, word, now):
        if word not in WORDS: raise ValueError('這句話無效。')
        if table['phase'] == 'open': raise PlaceError('對面還沒有人。', 409)
        self.said = {who:when for who, when in self.said.items() if now - when < SAY_SECONDS}
        if visitor in self.said: raise PlaceError('說得太快了，請稍等一下。', 429)
        self.said[visitor] = now
        table['words'][me] = [word, int(now * 1000)]

    def _resign(self, table, me, _, now):
        self._playing(table)
        self._finish(table, me ^ 1, 'resign', now)

    def _draw(self, table, me, _, now):
        self._playing(table)
        if table['offer'] == me ^ 1: return self._finish(table, None, 'agreed', now)
        # Once asked, not again until both have moved.
        moves = len(table['moves'].split())
        if moves < table['asked'][me] + 2: raise PlaceError('剛才問過了，下幾步再問。', 409)
        table['offer'], table['asked'][me] = me, moves

    def _refuse(self, table, me, _, now):
        if table['offer'] == me ^ 1: table['offer'] = None

    def _claim(self, table, me, _, now):
        self._playing(table)
        claim = replay(table['game'], table['moves'].split()).claim
        if not claim or table['turn'] != me: raise PlaceError('現在還不能要求和局。', 409)
        self._finish(table, None, claim, now)

    def _rematch(self, table, me, _, now):
        if table['phase'] != 'done' or not table['host'] or not table['guest']: raise PlaceError('對方已經離開了。', 409)
        if table['again'] != me ^ 1: table['again'] = me
        else:
            winner, table['words'] = table['result']['winner'], [None, None]
            # Whoever lost at gomoku begins; else the two take turns.
            self._begin(table, winner ^ 1 if table['game'] == 'gomoku' and winner is not None else table['first'] ^ 1, now)

    def _end(self, table, me, _, now):
        self._playing(table)
        if self._away(table, now)[me ^ 1] < AWAY_SECONDS: raise PlaceError('對方還在桌邊。', 409)
        self._finish(table, None, 'away', now)

    def _leave(self, db, table, me, version):
        """Gets up for good; whether the table is gone with it."""
        if table['phase'] == 'play':
            # What was seen as over may have begun anew.
            if version != table['version']: raise PlaceError('這盤棋還在進行。', 409)
            self._resign(table, me, '', self.clock())
        table['guest' if me else 'host'], table['again'] = '', None
        if table['host'] or table['guest']: return False
        db.execute('DELETE FROM tables WHERE code = ?', (table['code'],))
        return True

    # ---- how a table is told of

    def _name(self, table, who):
        visitor = table['guest' if who else 'host']
        return reader_name('') if visitor and self.hidden(visitor) else table['names'][who]

    def _me(self, table, visitor): return 0 if visitor == table['host'] else 1 if visitor == table['guest'] else None

    def _away(self, table, now):
        """For how many seconds each of the two has not been at the table. A server that has just begun has seen nobody yet, so it counts from then."""
        return [min(9999, max(0, int(now - self.seen.get((table['code'], table[who]), self.began)))) for who in ('host', 'guest')]

    def _here(self, table, who, now): return now - self.seen.get((table['code'], table['guest' if who else 'host']), 0) < HERE_SECONDS

    def _watching(self, table, now): return sum(code == table['code'] and now - when < HERE_SECONDS and self._me(table, visitor) is None for (code, visitor), when in self.seen.items())

    def _left(self, table, now): return max(0, int(MOVE_SECONDS - (now - table['changed']))) if table['phase'] == 'play' else None

    def _state(self, table, visitor, now):
        return {**{key:table[key] for key in ('code', 'game', 'phase', 'version', 'news', 'round', 'first', 'turn', 'offer', 'again', 'result', 'words')}, 'listed':bool(table['listed']), 'moves':table['moves'].split(),
                'me':self._me(table, visitor), 'players':[{'id':table['ids'][who], 'name':self._name(table, who), 'left':not table['guest' if who else 'host']} for who in (0, 1) if table['ids'][who]],
                'away':self._away(table, now), 'watching':self._watching(table, now), 'left':self._left(table, now)}

    def _brief(self, table, visitor, now):
        me = self._me(table, visitor)
        return {'code':table['code'], 'game':table['game'], 'listed':bool(table['listed']), 'phase':table['phase'], 'version':table['version'], 'names':[self._name(table, who) for who in (0, 1) if table['ids'][who]], 'me':me,
                'turn':table['turn'], 'result':table['result'], 'moves':len(table['moves'].split()), 'here':[self._here(table, who, now) for who in (0, 1)], 'left':self._left(table, now)}

    # ---- storage

    def _check(self, visitor):
        if not isinstance(visitor, str) or not VISITOR.fullmatch(visitor): raise ValueError('讀者資料無效。')

    def _room(self, db, visitor):
        if db.execute("SELECT COUNT(*) FROM tables WHERE phase != 'done' AND (host = ? OR guest = ?)", (visitor, visitor)).fetchone()[0] >= HELD: raise PlaceError('你已經有很多盤棋了，先下完一盤吧。', 409)

    def _rows(self, db, where, values):
        rows = [dict(zip(COLUMNS, row)) for row in db.execute(f"SELECT {', '.join(COLUMNS)} FROM tables WHERE {where}", values)]
        for row in rows: row.update({key:json.loads(row[key]) for key in PACKED})
        return rows

    def _save(self, db, table):
        row = {**table, **{key:json.dumps(table[key], ensure_ascii=False) for key in PACKED}}
        db.execute(f"INSERT OR REPLACE INTO tables ({', '.join(COLUMNS)}) VALUES ({', '.join('?' * len(COLUMNS))})", [row[key] for key in COLUMNS])

    def _sweep(self, db):
        """Puts away what nobody came back to, now and then; the answer is the time."""
        now = self.clock()
        if abs(now - self.swept) < 60: return now
        self.swept = now
        db.execute("DELETE FROM tables WHERE phase = 'open' AND changed <= ? OR phase = 'done' AND changed <= ?", (now - WAIT_SECONDS, now - KEPT_SECONDS))
        for table in self._rows(db, "phase = 'play' AND changed <= ?", (now - MOVE_SECONDS,)):
            self._finish(table, None, 'late', now)
            table['news'] += 1
            self._save(db, table)
        db.execute("DELETE FROM tables WHERE phase = 'done' AND code NOT IN (SELECT code FROM tables WHERE phase = 'done' ORDER BY changed DESC LIMIT ?)", (KEPT,))
        rows = db.execute('SELECT code, host, guest, ids FROM tables').fetchall()
        players, kept = {(code, who) for code, *two, _ in rows for who in two}, {one for *_, ids in rows for one in json.loads(ids)}
        self.seen = {key:when for key, when in self.seen.items() if now - when < (DAY if key in players else HERE_SECONDS)}
        self.objections = {person:by for person, by in self.objections.items() if person in kept}
        return now
