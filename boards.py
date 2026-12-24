"""The rules of the board games: gomoku, reversi and chess. No clock, no storage; site/boards.mjs says the same for the pages.

A game is played with moves written as cells: 'h8' in gomoku, 'd3' in reversi, 'e2e4' or 'e7e8q' in chess. Side 0 begins.
`over` is None until the end, and then says who won (None for a draw) and why."""


def _ends(winner, why, line=()):
    return {'winner':winner, 'why':why, 'line':list(line)}


class Gomoku:
    """Fifteen by fifteen and nothing forbidden: five or more in a row win."""
    SIZE, MARKS = 15, 'xo'

    def __init__(self):
        self.cells, self.turn, self.over, self.claim = ['.'] * self.SIZE ** 2, 0, None, None

    # The rows count from the bottom, as on a printed board.
    def name(self, at): return f'{chr(97 + at % self.SIZE)}{self.SIZE - at // self.SIZE}'

    def legal(self): return [] if self.over else [self.name(at) for at, mark in enumerate(self.cells) if mark == '.']

    def find(self, move):
        if not isinstance(move, str) or not 2 <= len(move) <= 3 or not move[1:].isascii() or not move[1:].isdigit() or move[1] == '0': raise ValueError('這一步無效。')
        x, y = ord(move[0]) - 97, self.SIZE - int(move[1:])
        if not (0 <= x < self.SIZE and 0 <= y < self.SIZE): raise ValueError('這一步無效。')
        return y * self.SIZE + x

    def play(self, move):
        at = self.find(move)
        if self.over or self.cells[at] != '.': raise ValueError('這一步不能走。')
        mark = self.cells[at] = self.MARKS[self.turn]
        x, y = at % 15, at // 15
        for dx, dy in ((1, 0), (0, 1), (1, 1), (1, -1)):
            line = [at]
            for way in (1, -1):
                i, j = x + dx * way, y + dy * way
                while 0 <= i < 15 and 0 <= j < 15 and self.cells[j * 15 + i] == mark:
                    line.append(j * 15 + i)
                    i, j = i + dx * way, j + dy * way
            if len(line) >= 5:
                self.over = _ends(self.turn, 'five', sorted(line))
                break
        else:
            if '.' not in self.cells: self.over = _ends(None, 'full')
        self.turn ^= 1


class Reversi:
    """Whoever cannot move is passed over; when neither can, the game is over and the most discs win."""
    MARKS = 'xo'
    WAYS = tuple((dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy)

    def __init__(self):
        self.cells, self.turn, self.over, self.claim = ['.'] * 64, 0, None, None
        for at, mark in ((27, 'o'), (28, 'x'), (35, 'x'), (36, 'o')): self.cells[at] = mark
        # Whether the last move left the other side nothing to do.
        self.passed = False

    def name(self, at): return f'{chr(97 + at % 8)}{at // 8 + 1}'

    def find(self, move):
        if not isinstance(move, str) or len(move) != 2 or move[0] not in 'abcdefgh' or move[1] not in '12345678': raise ValueError('這一步無效。')
        return (int(move[1]) - 1) * 8 + ord(move[0]) - 97

    def turned(self, at, side):
        """The discs a move turns over; a move that turns none is not allowed."""
        if self.cells[at] != '.': return []
        own, other, x, y, all_turned = self.MARKS[side], self.MARKS[side ^ 1], at % 8, at // 8, []
        for dx, dy in self.WAYS:
            i, j, line = x + dx, y + dy, []
            while 0 <= i < 8 and 0 <= j < 8 and self.cells[j * 8 + i] == other:
                line.append(j * 8 + i)
                i, j = i + dx, j + dy
            if line and 0 <= i < 8 and 0 <= j < 8 and self.cells[j * 8 + i] == own: all_turned += line
        return all_turned

    def _open(self, side): return [at for at in range(64) if self.turned(at, side)]

    def legal(self): return [] if self.over else [self.name(at) for at in self._open(self.turn)]

    def play(self, move):
        at = self.find(move)
        turned = [] if self.over else self.turned(at, self.turn)
        if not turned: raise ValueError('這一步不能走。')
        for one in (at, *turned): self.cells[one] = self.MARKS[self.turn]
        self.turn, self.passed = self.turn ^ 1, False
        if self._open(self.turn): return
        if self._open(self.turn ^ 1): self.turn, self.passed = self.turn ^ 1, True
        else:
            dark, light = self.cells.count('x'), self.cells.count('o')
            self.over = _ends(None if dark == light else int(light > dark), 'count')


FILES, RANKS = 'abcdefgh', '87654321'
SQUARES = [f + r for r in RANKS for f in FILES]
AT = {square:at for at, square in enumerate(SQUARES)}


def _reach(at, dx, dy, far=8):
    x, y, cells = at % 8 + dx, at // 8 + dy, []
    while 0 <= x < 8 and 0 <= y < 8 and len(cells) < far:
        cells.append(y * 8 + x)
        x, y = x + dx, y + dy
    return cells


STRAIGHT, SLANTED = ((0, -1), (0, 1), (-1, 0), (1, 0)), ((-1, -1), (1, -1), (-1, 1), (1, 1))
LEAPS = ((1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1))
KNIGHT = [[one for way in LEAPS for one in _reach(at, *way, 1)] for at in range(64)]
KING = [[one for way in (*STRAIGHT, *SLANTED) for one in _reach(at, *way, 1)] for at in range(64)]
ROOK = [[line for way in STRAIGHT if (line := _reach(at, *way))] for at in range(64)]
BISHOP = [[line for way in SLANTED if (line := _reach(at, *way))] for at in range(64)]
# From where a pawn of each side takes what stands on a cell: White goes up the board, towards lower numbers.
PAWN = [[[one for dx in (-1, 1) for one in _reach(at, dx, dy, 1)] for at in range(64)] for dy in (1, -1)]
# Whatever leaves or comes to a corner or a king's cell ends the castling that needs it.
RIGHTS = {60:'KQ', 63:'K', 56:'Q', 4:'kq', 7:'k', 0:'q'}
# For each right: from where to where the king goes, what has to be empty, and what must not be attacked.
CASTLES = {'K':(60, 62, (61, 62), (60, 61, 62)), 'Q':(60, 58, (59, 58, 57), (60, 59, 58)), 'k':(4, 6, (5, 6), (4, 5, 6)), 'q':(4, 2, (3, 2, 1), (4, 3, 2))}


class Chess:
    START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

    def __init__(self, fen=START):
        rows, turn, castle, ep, half, *_ = fen.split()
        self.cells = [mark for row in rows.split('/') for char in row for mark in ('.' * int(char) if char.isdigit() else char)]
        self.turn, self.castle, self.half, self.ep = int(turn == 'b'), castle.replace('-', ''), int(half), -1
        self.over = self.claim = None
        if ep != '-': self._passing(AT[ep])
        # How often each position has come up since a pawn moved or something was taken: none from before can come again.
        self.seen = {self.key():1}

    def key(self):
        """What makes two positions the same: the pieces, whose move it is, and which castling and taking in passing are possible."""
        return f'{"".join(self.cells)} {self.turn} {self.castle} {self.ep}'

    def attacked(self, at, by):
        """Whether a side could take on a cell."""
        cells = self.cells
        pawn, knight, bishop, rook, queen, king = 'pnbrqk' if by else 'PNBRQK'
        for one in KNIGHT[at]:
            if cells[one] == knight: return True
        for one in PAWN[by][at]:
            if cells[one] == pawn: return True
        for one in KING[at]:
            if cells[one] == king: return True
        for lines, piece in ((ROOK[at], rook), (BISHOP[at], bishop)):
            for line in lines:
                for one in line:
                    mark = cells[one]
                    if mark == '.': continue
                    if mark == piece or mark == queen: return True
                    break
        return False

    def check(self): return self.attacked(self.cells.index('k' if self.turn else 'K'), self.turn ^ 1)

    def _set(self, start, end, promotion=''):
        """Moves the pieces and nothing else, on a board of its own; the answer is the one before."""
        before = self.cells
        cells = self.cells = before[:]
        piece, cells[start] = cells[start], '.'
        if end == self.ep and piece in 'Pp': cells[end + (8 if piece == 'P' else -8)] = '.'
        elif piece in 'Kk' and abs(end - start) == 2:
            corner = start + 3 if end > start else start - 4
            cells[(start + end) // 2], cells[corner] = cells[corner], '.'
        cells[end] = (promotion.upper() if piece == 'P' else promotion) or piece
        return before

    def _safe(self, start, end):
        before = self._set(start, end)
        king = self.cells.index('k' if self.turn else 'K')
        safe = not self.attacked(king, self.turn ^ 1)
        self.cells = before
        return safe

    def moves(self, only=None):
        """Every legal move as (from, to, promotion), or those of one piece."""
        cells, side = self.cells, self.turn
        own = 'pnbrqk' if side else 'PNBRQK'
        for start in range(64) if only is None else (only,):
            mark = cells[start]
            if mark == '.' or mark not in own: continue
            kind, ends = mark.lower(), []
            if kind == 'p':
                step, home, last = (8, 1, 7) if side else (-8, 6, 0)
                if cells[start + step] == '.':
                    ends.append(start + step)
                    if start // 8 == home and cells[start + 2 * step] == '.': ends.append(start + 2 * step)
                ends += [one for one in PAWN[side ^ 1][start] if one == self.ep or cells[one] != '.' and cells[one] not in own]
                for end in ends:
                    if self._safe(start, end):
                        for promotion in 'qrbn' if end // 8 == last else ('',): yield start, end, promotion
                continue
            if kind in 'nk': ends = [one for one in (KNIGHT if kind == 'n' else KING)[start] if cells[one] == '.' or cells[one] not in own]
            else:
                for line in (ROOK[start] if kind == 'r' else BISHOP[start] if kind == 'b' else ROOK[start] + BISHOP[start]):
                    for one in line:
                        if cells[one] != '.':
                            if cells[one] not in own: ends.append(one)
                            break
                        ends.append(one)
            for end in ends:
                if self._safe(start, end): yield start, end, ''
            if kind == 'k':
                for right in self.castle:
                    at, end, clear, calm = CASTLES[right]
                    if at == start and all(cells[one] == '.' for one in clear) and not any(self.attacked(one, side ^ 1) for one in calm): yield start, end, ''

    def legal(self): return [] if self.over else [SQUARES[start] + SQUARES[end] + promotion for start, end, promotion in self.moves()]

    def _passing(self, at):
        """A pawn can be taken in passing only if a pawn stands there to take it, and may."""
        self.ep = at
        if not any(end == at for start in PAWN[self.turn][at] if self.cells[start] == 'Pp'[self.turn] for _, end, _ in self.moves(start)): self.ep = -1

    def step(self, start, end, promotion=''):
        """One legal move, without asking whether it ends the game."""
        piece, taken = self.cells[start], self.cells[end] != '.' or end == self.ep
        self._set(start, end, promotion)
        for at in (start, end):
            for right in RIGHTS.get(at, ''): self.castle = self.castle.replace(right, '')
        self.turn, self.ep = self.turn ^ 1, -1
        if piece in 'Pp' and abs(end - start) == 16: self._passing((start + end) // 2)
        if piece in 'Pp' or taken: self.half, self.seen = 0, {}
        else: self.half += 1

    def play(self, move):
        start, end, promotion = (AT.get(move[:2]), AT.get(move[2:4]), move[4:]) if isinstance(move, str) else (None, None, '')
        if start is None or end is None: raise ValueError('這一步無效。')
        if self.over or (start, end, promotion) not in self.moves(start): raise ValueError('這一步不能走。')
        self.step(start, end, promotion)
        key = self.key()
        times = self.seen[key] = self.seen.get(key, 0) + 1
        self.claim = 'threefold' if times >= 3 else 'fifty' if self.half >= 100 else None
        if next(self.moves(), None) is None: self.over = _ends(self.turn ^ 1, 'mate') if self.check() else _ends(None, 'stalemate')
        elif self._bare(): self.over = _ends(None, 'material')
        elif times >= 5: self.over = _ends(None, 'fivefold')
        elif self.half >= 150: self.over = _ends(None, 'seventyfive')
        if self.over: self.claim = None

    def _bare(self):
        """Neither side has what a mate takes: a lone knight or bishop at most, or only bishops on one colour."""
        rest = [(mark.lower(), (at + at // 8) % 2) for at, mark in enumerate(self.cells) if mark not in '.Kk']
        return len(rest) < 2 and all(kind in 'nb' for kind, _ in rest) or all(kind == 'b' for kind, _ in rest) and len({colour for _, colour in rest}) == 1


GAMES = {'gomoku':Gomoku, 'reversi':Reversi, 'chess':Chess}


def replay(kind, moves):
    game = GAMES[kind]()
    for move in moves: game.play(move)
    return game


def perft(game, depth):
    """How many ways a chess game can go on for some moves, to compare with the published counts."""
    if depth == 1: return sum(1 for _ in game.moves())
    count = 0
    for move in list(game.moves()):
        kept = game.cells, game.turn, game.castle, game.ep, game.half, game.seen
        game.step(*move)
        count += perft(game, depth - 1)
        game.cells, game.turn, game.castle, game.ep, game.half, game.seen = kept
    return count
