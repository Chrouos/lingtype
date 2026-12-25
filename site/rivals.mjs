// Two people of the town who play the board games on this page alone, so that nobody has to wait for a reader.
// They think in small steps: whoever drives them lets the page breathe in between.

// Which of the townsfolk (site/village.mjs) plays how well, and the look of their face.
export const RIVALS = { easy:{ folk:0, look:'011604' }, medium:{ folk:3, look:'135204' } };
const pick = (list, roll) => list[Math.floor(roll() * list.length)];

// ---- gomoku: what a cell is worth is what the fives through it still can become
const WORTH = [1, 12, 140, 1800, 120000], LINES = [[1, 0], [0, 1], [1, 1], [1, -1]];
function worth(cells, at, own, other) {
  const x = at % 15, y = Math.floor(at / 15); let sum = 0;
  for (const [dx, dy] of LINES) for (let first = -4; first <= 0; first++) {
    let count = 0; for (let i = first; i < first + 5; i++) { const a = x + dx * i, b = y + dy * i; if (a < 0 || a > 14 || b < 0 || b > 14 || cells[b * 15 + a] === other) { count = -1; break; } if (cells[b * 15 + a] === own) count++; }
    if (count >= 0) sum += WORTH[count];
  }
  return sum;
}
function* gomoku(game, level, roll) {
  const { cells, turn } = game, own = 'xo'[turn], other = 'xo'[turn ^ 1], near = new Set();
  cells.forEach((mark, at) => { if (mark === '.') return; const x = at % 15, y = Math.floor(at / 15); for (let j = Math.max(0, y - 2); j <= Math.min(14, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(14, x + 2); i++) if (cells[j * 15 + i] === '.') near.add(j * 15 + i); });
  if (!near.size) return game.name(cells[112] === '.' ? 112 : cells.indexOf('.'));
  const best = (a, b) => { let most = 0; for (const at of near) if (cells[at] === '.') most = Math.max(most, worth(cells, at, a, b)); return most; };
  const rated = [...near].map(at => [worth(cells, at, own, other) * 1.15 + worth(cells, at, other, own), at]).sort((a, b) => b[0] - a[0]); yield;
  if (level === 'easy') { const [top] = rated; return game.name((top[0] >= WORTH[4] ? roll() < .9 : roll() < .55) ? top[1] : pick(rated.slice(0, 5), roll)[1]); }
  // The few best are tried out: what is left for the other one to do counts against them.
  if (rated[0][0] >= WORTH[4]) return game.name(rated[0][1]);
  let chosen = null; for (const [value, at] of rated.slice(0, 12)) { cells[at] = own; const left = value + best(own, other) * .5 - best(other, own) * .8 + roll(); cells[at] = '.'; if (!chosen || left > chosen[0]) chosen = [left, at]; yield; }
  return game.name(chosen[1]);
}

// ---- reversi: corners are kept, and the cells beside them avoided
const EDGE = [[100, -25, 12, 6], [-25, -45, -4, -3], [12, -4, 3, 1], [6, -3, 1, 1]], PLACE = Array.from({ length:64 }, (_, at) => { const x = at % 8, y = at >> 3; return EDGE[Math.min(y, 7 - y)][Math.min(x, 7 - x)]; });
function standing(game, side) {
  if (game.over) return game.over.winner === null ? 0 : (game.over.winner === side ? 1 : -1) * 10000;
  const own = 'xo'[side]; let sum = 0; game.cells.forEach((mark, at) => { if (mark !== '.') sum += mark === own ? PLACE[at] : -PLACE[at]; });
  return sum + 5 * (game.open(side).length - game.open(side ^ 1).length);
}
function after(game, at) { const next = game.copy(); next.put(at); return next; }
function* deep(game, side, depth, low, high) {
  if (!depth || game.over) { yield; return standing(game, side); }
  const mine = game.turn === side; let best = mine ? -Infinity : Infinity;
  for (const at of game.open(game.turn).sort((a, b) => PLACE[b] - PLACE[a])) {
    const value = yield* deep(after(game, at), side, depth - 1, low, high);
    if (mine) { best = Math.max(best, value); low = Math.max(low, best); } else { best = Math.min(best, value); high = Math.min(high, best); }
    if (low >= high) break;
  }
  return best;
}
function* reversi(game, level, roll) {
  const { turn } = game, open = game.open(turn);
  if (level === 'easy') return game.name(open.map(at => [PLACE[at] + game.turned(at, turn).length * 4 + roll() * 60, at]).sort((a, b) => b[0] - a[0])[0][1]);
  const left = game.cells.filter(mark => mark === '.').length;
  let best = null, low = -Infinity;
  for (const at of open.sort((a, b) => PLACE[b] - PLACE[a])) { const value = (yield* deep(after(game, at), turn, left <= 8 ? 8 : 3, low, Infinity)) + roll(); if (best === null || value > low + 1) { best = at; low = value; } }
  return game.name(best);
}

// ---- chess: what stands on the board and where, a few moves ahead, and every exchange to its end
const PIECE = { p:100, n:310, b:325, r:500, q:900, k:0 }, MATE = 100000;
const HOME = Object.fromEntries([...'pnbrqk'].map(kind => [kind, Array.from({ length:64 }, (_, at) => {
  // Seen by White; the other side reads it from below.
  const x = at % 8, up = 7 - (at >> 3), middle = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs(up - 3.5));
  return PIECE[kind] + Math.round(kind === 'p' ? up * up * 1.6 + (x > 1 && x < 6 ? up * 5 : 0) : kind === 'n' ? middle * 13 - 20 : kind === 'b' ? middle * 7 - (up ? 0 : 12) : kind === 'r' ? (up === 6 ? 18 : 0) + (x === 3 || x === 4 ? 6 : 0) : kind === 'q' ? middle * 2 : -up * 14 + (up ? 0 : x === 6 || x === 2 ? 28 : x === 3 || x === 5 ? -8 : 0));
})]));
// A king left alone is driven to the edge, and the other king comes near: else a queen more would never mate.
function driven(cells, alone, other) {
  const at = cells.indexOf(alone), by = cells.indexOf(other), x = at % 8, y = at >> 3;
  return 40 * (Math.abs(x - 3.5) + Math.abs(y - 3.5)) - 30 * (Math.abs(x - by % 8) + Math.abs(y - (by >> 3)));
}
function material(game) {
  const { cells } = game; let sum = 0, white = 0, black = 0;
  for (let at = 0; at < 64; at++) { const mark = cells[at]; if (mark === '.') continue; const kind = mark.toLowerCase(); if (mark === kind) { sum -= HOME[kind][at ^ 56]; black++; } else { sum += HOME[kind][at]; white++; } }
  if (black === 1 || white === 1) sum += black === 1 ? driven(cells, 'k', 'K') : -driven(cells, 'K', 'k');
  return game.turn ? -sum : sum;
}
const gain = (game, [start, end, promotion]) => (game.cells[end] === '.' ? 0 : 10 * PIECE[game.cells[end].toLowerCase()] - PIECE[game.cells[start].toLowerCase()] / 10) + (promotion ? PIECE[promotion] : 0);
const ordered = (game, moves) => moves.map(move => [gain(game, move), move]).sort((a, b) => b[0] - a[0]).map(([, move]) => move);
function trying(game, move, look) { const { cells, turn, castle, ep, half, seen } = game; game.step(...move); const value = look(); Object.assign(game, { cells, turn, castle, ep, half, seen }); return value; }
function calm(game, low, high, depth) {
  const still = material(game); if (still >= high || !depth) return still; low = Math.max(low, still);
  for (const move of ordered(game, game.moves().filter(move => game.cells[move[1]] !== '.' || move[2] === 'q'))) { low = Math.max(low, -trying(game, move, () => calm(game, -high, -low, depth - 1))); if (low >= high) break; }
  return low;
}
function search(game, depth, low, high, far) {
  if (depth <= 0) return calm(game, low, high, 4);
  const moves = game.moves(); if (!moves.length) return game.check() ? far - MATE : 0; if (game.bare()) return 0;
  for (const move of ordered(game, moves)) { low = Math.max(low, -trying(game, move, () => search(game, depth - 1, -high, -low, far + 1))); if (low >= high) break; }
  return low;
}
function* chess(game, level, roll) {
  const moves = ordered(game, game.moves()), name = ([start, end, promotion]) => game.name(start) + game.name(end) + promotion; let best = null, low = -Infinity;
  if (level === 'easy') { for (const move of moves) { const value = -trying(game, move, () => calm(game, -Infinity, Infinity, 1)) + (roll() - .5) * 170; if (!best || value > low) { best = move; low = value; } yield; } return name(best); }
  // Every answer is a step of its own, so that none is long. Where there is much to look at, the rest is looked at less far.
  let work = 0;
  for (const move of moves) {
    const before = { cells:game.cells, turn:game.turn, castle:game.castle, ep:game.ep, half:game.half, seen:game.seen }; game.step(...move);
    const again = before.seen.get(game.key()) || 0, replies = ordered(game, game.moves()); let value;
    if (!replies.length) value = game.check() ? MATE : 0;
    else { let worst = Infinity; for (const reply of replies) { worst = Math.min(worst, trying(game, reply, () => search(game, work++ < 500 ? 1 : 0, low, worst, 2))); yield; if (worst <= low) break; } value = worst; }
    if (game.bare()) value = 0; if (again) value = Math.min(value, 0) - 1; Object.assign(game, before); if (!best || value > low) { best = move; low = value + roll() * 8; }
  }
  return name(best);
}

const PLAYS = { gomoku, reversi, chess };
// One move for whoever is on turn, as steps. The game itself is left as it was.
export const think = (kind, game, level, roll = Math.random) => PLAYS[kind](game.copy(), level, roll);
// Goes through the steps for a few milliseconds at a time. `stop` ends it early, and then there is no move.
export async function ponder(steps, { slice = 12, stop = () => false, now = () => performance.now(), rest = () => new Promise(resolve => setTimeout(resolve)) } = {}) {
  for (;;) { const began = now(); do { const { done, value } = steps.next(); if (done) return value; } while (now() - began < slice); await rest(); if (stop()) return null; }
}
