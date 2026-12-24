// The rules of the board games, as boards.py has them: here they show where one may go, and are all there is when somebody plays alone.
// Moves are written as cells: 'h8' in gomoku, 'd3' in reversi, 'e2e4' or 'e7e8q' in chess. Side 0 begins.
const ends = (winner, why, line = []) => ({ winner, why, line }), refuse = () => { throw new Error('not a legal move'); };
const copied = game => Object.assign(Object.create(Object.getPrototypeOf(game)), game, { cells:[...game.cells] });

// Fifteen by fifteen and nothing forbidden: five or more in a row win.
export class Gomoku {
  size = 15; cells = Array(225).fill('.'); turn = 0; over = null; claim = null;
  // The rows count from the bottom, as on a printed board.
  name(at) { return `${String.fromCharCode(97 + at % 15)}${15 - Math.floor(at / 15)}`; }
  find(move) { const [, x, y] = /^([a-o])([1-9]\d?)$/.exec(move) || []; return y <= 15 ? (15 - y) * 15 + x.charCodeAt(0) - 97 : refuse(); }
  legal() { return this.over ? [] : this.cells.flatMap((mark, at) => mark === '.' ? [this.name(at)] : []); }
  play(move) { const at = this.find(move); if (this.over || this.cells[at] !== '.') refuse(); this.put(at); return this; }
  put(at) {
    const mark = this.cells[at] = 'xo'[this.turn], x = at % 15, y = Math.floor(at / 15);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const line = [at]; for (const way of [1, -1]) for (let i = x + dx * way, j = y + dy * way; i >= 0 && i < 15 && j >= 0 && j < 15 && this.cells[j * 15 + i] === mark; i += dx * way, j += dy * way) line.push(j * 15 + i);
      if (line.length >= 5) { this.over = ends(this.turn, 'five', line.sort((a, b) => a - b)); break; }
    }
    if (!this.over && !this.cells.includes('.')) this.over = ends(null, 'full'); this.turn ^= 1;
  }
  copy() { return copied(this); }
}

// Whoever cannot move is passed over; when neither can, the game is over and the most discs win.
const WAYS = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => [dx, dy])).filter(([dx, dy]) => dx || dy);
export class Reversi {
  size = 8; cells = Array.from({ length:64 }, (_, at) => ({ 27:'o', 28:'x', 35:'x', 36:'o' })[at] || '.'); turn = 0; over = null; claim = null; passed = false;
  name(at) { return `${String.fromCharCode(97 + at % 8)}${(at >> 3) + 1}`; }
  find(move) { return /^[a-h][1-8]$/.test(move) ? (move[1] - 1) * 8 + move.charCodeAt(0) - 97 : refuse(); }
  // The discs a move turns over; a move that turns none is not allowed.
  turned(at, side) {
    if (this.cells[at] !== '.') return []; const own = 'xo'[side], other = 'xo'[side ^ 1], all = [];
    for (const [dx, dy] of WAYS) {
      let i = at % 8 + dx, j = (at >> 3) + dy; const line = []; for (; i >= 0 && i < 8 && j >= 0 && j < 8 && this.cells[j * 8 + i] === other; i += dx, j += dy) line.push(j * 8 + i);
      if (line.length && i >= 0 && i < 8 && j >= 0 && j < 8 && this.cells[j * 8 + i] === own) all.push(...line);
    }
    return all;
  }
  open(side) { const all = []; for (let at = 0; at < 64; at++) if (this.turned(at, side).length) all.push(at); return all; }
  legal() { return this.over ? [] : this.open(this.turn).map(at => this.name(at)); }
  play(move) { this.put(this.find(move)); return this; }
  put(at) {
    const turned = this.over ? [] : this.turned(at, this.turn); if (!turned.length) refuse();
    for (const one of [at, ...turned]) this.cells[one] = 'xo'[this.turn]; this.turn ^= 1; this.passed = false;
    if (this.open(this.turn).length) return;
    if (this.open(this.turn ^ 1).length) { this.turn ^= 1; this.passed = true; } else { const [dark, light] = this.count(); this.over = ends(dark === light ? null : Number(light > dark), 'count'); }
  }
  count() { return ['x', 'o'].map(mark => this.cells.filter(one => one === mark).length); }
  copy() { return copied(this); }
}

export const SQUARES = [...'87654321'].flatMap(rank => [...'abcdefgh'].map(file => file + rank));
const AT = Object.fromEntries(SQUARES.map((square, at) => [square, at])), all = make => Array.from({ length:64 }, (_, at) => make(at));
function reach(at, dx, dy, far = 8) { const cells = []; for (let x = at % 8 + dx, y = (at >> 3) + dy; x >= 0 && x < 8 && y >= 0 && y < 8 && cells.length < far; x += dx, y += dy) cells.push(y * 8 + x); return cells; }
const STRAIGHT = [[0, -1], [0, 1], [-1, 0], [1, 0]], SLANTED = [[-1, -1], [1, -1], [-1, 1], [1, 1]], LEAPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const steps = ways => all(at => ways.flatMap(way => reach(at, ...way, 1))), lines = ways => all(at => ways.map(way => reach(at, ...way)).filter(line => line.length));
const KNIGHT = steps(LEAPS), KING = steps([...STRAIGHT, ...SLANTED]), ROOK = lines(STRAIGHT), BISHOP = lines(SLANTED), QUEEN = all(at => [...ROOK[at], ...BISHOP[at]]);
// From where a pawn of each side takes what stands on a cell: White goes up the board, towards lower numbers.
const PAWN = [1, -1].map(dy => steps([[-1, dy], [1, dy]]));
// Whatever leaves or comes to a corner or a king's cell ends the castling that needs it.
const RIGHTS = { 60:'KQ', 63:'K', 56:'Q', 4:'kq', 7:'k', 0:'q' };
// For each right: from where to where the king goes, what has to be empty, and what must not be attacked.
const CASTLES = { K:[60, 62, [61, 62], [60, 61, 62]], Q:[60, 58, [59, 58, 57], [60, 59, 58]], k:[4, 6, [5, 6], [4, 5, 6]], q:[4, 2, [3, 2, 1], [4, 3, 2]] };
const LAST = ['q', 'r', 'b', 'n'], NONE = [''];

export class Chess {
  size = 8; over = null; claim = null; ep = -1;
  constructor(fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1') {
    const [rows, turn, castle, ep, half] = fen.split(' ');
    this.cells = [...rows.replaceAll('/', '').replace(/\d/g, digit => '.'.repeat(digit))]; this.turn = Number(turn === 'b'); this.castle = castle.replace('-', ''); this.half = Number(half);
    if (ep !== '-') this.passing(AT[ep]);
    // How often each position has come up since a pawn moved or something was taken: none from before can come again.
    this.seen = new Map([[this.key(), 1]]);
  }
  name(at) { return SQUARES[at]; }
  // What makes two positions the same: the pieces, whose move it is, and which castling and taking in passing are possible.
  key() { return `${this.cells.join('')} ${this.turn} ${this.castle} ${this.ep}`; }
  // Whether a side could take on a cell.
  attacked(at, by) {
    const { cells } = this, [pawn, knight, bishop, rook, queen, king] = by ? 'pnbrqk' : 'PNBRQK';
    for (const one of KNIGHT[at]) if (cells[one] === knight) return true;
    for (const one of PAWN[by][at]) if (cells[one] === pawn) return true;
    for (const one of KING[at]) if (cells[one] === king) return true;
    for (const line of ROOK[at]) for (const one of line) { const mark = cells[one]; if (mark === '.') continue; if (mark === rook || mark === queen) return true; break; }
    for (const line of BISHOP[at]) for (const one of line) { const mark = cells[one]; if (mark === '.') continue; if (mark === bishop || mark === queen) return true; break; }
    return false;
  }
  king(side = this.turn) { return this.cells.indexOf(side ? 'k' : 'K'); }
  check() { return this.attacked(this.king(), this.turn ^ 1); }
  // Moves the pieces and nothing else, on a board of its own; the answer is the one before.
  set(start, end, promotion = '') {
    const before = this.cells, cells = this.cells = before.slice(), piece = cells[start]; cells[start] = '.';
    if (end === this.ep && (piece === 'P' || piece === 'p')) cells[end + (piece === 'P' ? 8 : -8)] = '.';
    else if ((piece === 'K' || piece === 'k') && Math.abs(end - start) === 2) { const corner = end > start ? start + 3 : start - 4; cells[(start + end) / 2] = cells[corner]; cells[corner] = '.'; }
    cells[end] = (piece === 'P' ? promotion.toUpperCase() : promotion) || piece; return before;
  }
  safe(start, end) { const before = this.set(start, end), safe = !this.attacked(this.king(), this.turn ^ 1); this.cells = before; return safe; }
  // Every legal move as [from, to, promotion], or those of one piece.
  moves(only = -1) {
    const { cells, turn } = this, own = turn ? 'pnbrqk' : 'PNBRQK', found = [], free = at => cells[at] === '.' || !own.includes(cells[at]);
    for (let start = only < 0 ? 0 : only; start < (only < 0 ? 64 : only + 1); start++) {
      const mark = cells[start]; if (mark === '.' || !own.includes(mark)) continue; const kind = mark.toLowerCase(); let to = [];
      if (kind === 'p') {
        const [step, home, last] = turn ? [8, 1, 7] : [-8, 6, 0];
        if (cells[start + step] === '.') { to.push(start + step); if (start >> 3 === home && cells[start + 2 * step] === '.') to.push(start + 2 * step); }
        for (const one of PAWN[turn ^ 1][start]) if (one === this.ep || cells[one] !== '.' && free(one)) to.push(one);
        for (const end of to) if (this.safe(start, end)) for (const promotion of end >> 3 === last ? LAST : NONE) found.push([start, end, promotion]);
        continue;
      }
      if (kind === 'n' || kind === 'k') to = (kind === 'n' ? KNIGHT : KING)[start].filter(free);
      else for (const line of (kind === 'r' ? ROOK : kind === 'b' ? BISHOP : QUEEN)[start]) for (const one of line) { if (cells[one] === '.') { to.push(one); continue; } if (free(one)) to.push(one); break; }
      for (const end of to) if (this.safe(start, end)) found.push([start, end, '']);
      if (kind === 'k') for (const right of this.castle) { const [at, end, clear, calm] = CASTLES[right]; if (at === start && clear.every(one => cells[one] === '.') && !calm.some(one => this.attacked(one, turn ^ 1))) found.push([start, end, '']); }
    }
    return found;
  }
  legal() { return this.over ? [] : this.moves().map(([start, end, promotion]) => SQUARES[start] + SQUARES[end] + promotion); }
  // A pawn can be taken in passing only if a pawn stands there to take it, and may.
  passing(at) { this.ep = at; if (!PAWN[this.turn][at].some(start => this.cells[start] === 'Pp'[this.turn] && this.moves(start).some(([, end]) => end === at))) this.ep = -1; }
  // One legal move, without asking whether it ends the game.
  step(start, end, promotion = '') {
    const piece = this.cells[start], pawn = piece === 'P' || piece === 'p', taken = this.cells[end] !== '.' || end === this.ep; this.set(start, end, promotion);
    if (this.castle) for (const at of [start, end]) for (const right of RIGHTS[at] || '') this.castle = this.castle.replace(right, '');
    this.turn ^= 1; this.ep = -1; if (pawn && Math.abs(end - start) === 16) this.passing((start + end) / 2);
    if (pawn || taken) { this.half = 0; this.seen = new Map(); } else this.half++;
  }
  play(move) {
    const start = AT[move.slice(0, 2)], end = AT[move.slice(2, 4)], promotion = move.slice(4);
    if (this.over || start === undefined || end === undefined || !this.moves(start).some(one => one[1] === end && one[2] === promotion)) refuse();
    this.step(start, end, promotion); const key = this.key(), times = (this.seen.get(key) || 0) + 1; this.seen.set(key, times);
    this.claim = times >= 3 ? 'threefold' : this.half >= 100 ? 'fifty' : null;
    if (!this.moves().length) this.over = this.check() ? ends(this.turn ^ 1, 'mate') : ends(null, 'stalemate');
    else if (this.bare()) this.over = ends(null, 'material'); else if (times >= 5) this.over = ends(null, 'fivefold'); else if (this.half >= 150) this.over = ends(null, 'seventyfive');
    if (this.over) this.claim = null; return this;
  }
  // Neither side has what a mate takes: a lone knight or bishop at most, or only bishops on one colour.
  bare() {
    const rest = this.cells.flatMap((mark, at) => '.Kk'.includes(mark) ? [] : [[mark.toLowerCase(), (at + (at >> 3)) % 2]]);
    return rest.length < 2 && rest.every(([kind]) => 'nb'.includes(kind)) || rest.every(([kind]) => kind === 'b') && new Set(rest.map(([, colour]) => colour)).size === 1;
  }
  copy() { return Object.assign(copied(this), { seen:new Map(this.seen) }); }
}

export const GAMES = { gomoku:Gomoku, reversi:Reversi, chess:Chess };
export const replay = (kind, moves) => moves.reduce((game, move) => game.play(move), new GAMES[kind]());
// How many ways a chess game can go on for some moves, to compare with the published counts.
export function perft(game, depth) {
  const moves = game.moves(); if (depth === 1) return moves.length; let count = 0;
  for (const move of moves) { const { cells, turn, castle, ep, half, seen } = game; game.step(...move); count += perft(game, depth - 1); Object.assign(game, { cells, turn, castle, ep, half, seen }); }
  return count;
}
