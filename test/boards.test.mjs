import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess, Gomoku, Reversi, perft, replay } from '../site/boards.mjs';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
// The published counts: https://www.chessprogramming.org/Perft_Results
test('chess moves are counted as published', () => {
  for (const [fen, ...counts] of [[undefined, 20, 400, 8902, 197281], [KIWIPETE, 48, 2039, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 14, 191, 2812, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 6, 264, 9467], ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 44, 1486, 62379]])
    counts.forEach((count, i) => assert.equal(perft(new Chess(fen), i + 1), count, `${fen || 'start'} at depth ${i + 1}`));
});

test('five in a row win, and so do six', () => {
  const five = replay('gomoku', ['h8', 'a1', 'i8', 'b1', 'j8', 'c1', 'k8', 'd1', 'l8']); assert.deepEqual([five.over.winner, five.over.why, five.over.line.length], [0, 'five', 5]);
  const six = replay('gomoku', ['a1', 'a15', 'b2', 'b15', 'c3', 'c15', 'e5', 'e15', 'f6', 'g15', 'd4']); assert.equal(six.over.line.length, 6); assert.deepEqual(six.legal(), []);
  for (const wrong of ['h8', 'p1', 'a0', 'a16', 'a01', '', 'a']) assert.throws(() => replay('gomoku', ['h8', wrong]), wrong);
});

test('in reversi whoever has no move is passed over', () => {
  // The shortest game: the lighter side loses every disc.
  const game = replay('reversi', ['e6', 'f4', 'e3', 'f6', 'g5', 'd6', 'e7', 'f5', 'c5']); assert.deepEqual([game.over.winner, game.over.why, game.count()], [0, 'count', [13, 0]]);
  assert.throws(() => replay('reversi', ['a1'])); assert.deepEqual(new Reversi().legal(), ['d3', 'c4', 'f5', 'e6'].sort((a, b) => a[1] - b[1]));
});

test('chess ends as it should, and a draw can be asked for before it comes by itself', () => {
  assert.deepEqual(replay('chess', ['f2f3', 'e7e5', 'g2g4', 'd8h4']).over, { winner:1, why:'mate', line:[] });
  const around = ['g1f3', 'g8f6', 'f3g1', 'f6g8'], thrice = replay('chess', [...around, ...around]); assert.equal(thrice.claim, 'threefold'); assert.equal(thrice.over, null);
  assert.equal(replay('chess', [...around, ...around, ...around, ...around]).over.why, 'fivefold');
  assert.equal(new Chess('k7/8/1K6/8/8/8/8/7R w - - 149 99').play('h1h8').over.why, 'mate', 'a mate comes before the count');
});

test('castling, taking in passing and promotion', () => {
  const free = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'); assert.ok(['e1g1', 'e1c1'].every(move => free.legal().includes(move)));
  assert.ok(!new Chess('r3kr2/8/8/8/8/8/8/R3K2R w KQq - 0 1').legal().includes('e1g1'), 'not through check'); assert.ok(!free.copy().play('h1h2').play('a8a7').play('h2h1').play('a7a8').legal().includes('e1g1'), 'not once the rook has moved');
  const passing = replay('chess', ['e2e4', 'a7a6', 'e4e5', 'd7d5']); assert.ok(passing.legal().includes('e5d6')); assert.equal(passing.copy().play('e5d6').cells[27], '.'); assert.ok(!passing.copy().play('h2h3').play('h7h6').legal().includes('e5d6'), 'only at once');
  assert.ok(!new Chess('8/8/8/8/k2Pp2Q/8/8/3K4 b - d3 0 1').legal().includes('e4d3'), 'not when it bares the king');
  const last = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1'); assert.deepEqual(last.legal().filter(move => move.startsWith('a7')), ['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n']); assert.equal(last.copy().play('a7a8n').over.why, 'material'); assert.throws(() => last.copy().play('a7a8'));
});

test('stalemate, too few pieces and the count of quiet moves', () => {
  assert.equal(new Chess('7k/8/5Q2/8/8/8/8/K7 w - - 0 1').play('f6f7').over.why, 'stalemate');
  assert.equal(new Chess('k4b2/8/8/8/8/8/7p/2B4K w - - 0 1').play('h1h2').over.why, 'material', 'bishops on one colour'); assert.equal(new Chess('k1b5/8/8/8/8/8/7p/2B4K w - - 0 1').play('h1h2').over, null, 'on two colours a mate is possible');
  assert.equal(new Chess('k7/8/8/8/8/8/8/K6R w - - 99 80').play('h1h2').claim, 'fifty'); assert.equal(new Chess('k7/8/8/8/8/8/8/K6R w - - 149 99').play('h1h2').over.why, 'seventyfive');
});
