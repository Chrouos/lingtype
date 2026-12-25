import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess, GAMES, replay } from '../site/boards.mjs';
import { ponder, think } from '../site/rivals.mjs';

const dice = seed => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
// Work, not waiting: other programs on the computer do not count.
const work = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; }; let longest = 0;
function answer(kind, game, level, roll = dice(7)) { const steps = think(kind, game, level, roll); for (;;) { const began = work(), { done, value } = steps.next(); longest = Math.max(longest, work() - began); if (done) return value; } }

test('a rival takes what wins and stops what would lose', () => {
  assert.ok(['g8', 'l8'].includes(answer('gomoku', replay('gomoku', ['h8', 'a1', 'i8', 'c3', 'j8', 'o1', 'k8', 'n15']), 'medium')), 'makes five');
  assert.equal(answer('gomoku', replay('gomoku', ['h8', 'g8', 'i8', 'a1', 'j8', 'c3', 'k8']), 'medium'), 'l8', 'stops five');
  assert.equal(answer('chess', new Chess('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'), 'medium'), 'a1a8', 'mates');
  assert.equal(answer('chess', new Chess('k7/8/8/3q4/4P3/8/8/K7 w - - 0 1'), 'medium'), 'e4d5', 'takes the queen');
  assert.notEqual(answer('chess', new Chess('k7/2p5/3p4/8/8/8/8/K2Q4 w - - 0 1'), 'medium'), 'd1d6', 'leaves what is guarded');
});

test('rivals play whole games by the rules, the better one better, and never think long at a stretch', () => {
  for (const kind of Object.keys(GAMES)) {
    let won = 0; const rounds = kind === 'chess' ? 2 : 4;
    for (let round = 0; round < rounds; round++) {
      const game = new GAMES[kind](), roll = dice(round + 3), strong = round % 2; let moves = 0;
      while (!game.over && moves++ < (kind === 'chess' ? 40 : 300)) { const before = game.cells.join(''), move = answer(kind, game, game.turn === strong ? 'medium' : 'easy', roll); assert.equal(game.cells.join(''), before); game.play(move); }
      won += game.over ? game.over.winner === strong : 0;
    }
    if (kind !== 'chess') assert.ok(won > rounds / 2, `${kind}: ${won} of ${rounds}`);
  }
  assert.ok(longest < 50, `${longest} ms of work`);
});

test('with a queen more a king left alone is mated', () => {
  const game = new Chess('4k3/8/8/8/8/8/8/3QK3 w - - 0 1'), roll = dice(5); while (!game.over) game.play(answer('chess', game, game.turn ? 'easy' : 'medium', roll)); assert.equal(game.over.why, 'mate');
});

test('thinking rests in between and can be called off', async () => {
  let rests = 0; const game = replay('chess', ['e2e4', 'e7e5']), rest = () => { rests++; return Promise.resolve(); };
  assert.ok(game.legal().includes(await ponder(think('chess', game, 'medium'), { slice:0, rest }))); assert.ok(rests > 10);
  assert.equal(await ponder(think('chess', game, 'medium'), { slice:0, rest, stop:() => true }), null);
});
