// Plays the games that come in as lines of [kind, moves] by the rules of the pages, and says what it saw after each move.
import { createInterface } from 'node:readline';
import { GAMES } from '../../site/boards.mjs';
for await (const line of createInterface({ input:process.stdin })) {
  const [kind, moves] = JSON.parse(line), game = new GAMES[kind](), seen = [], look = () => seen.push([game.cells.join(''), game.turn, game.legal().sort().join(' '), game.over, game.claim]);
  look(); for (const move of moves) { game.play(move); look(); } console.log(JSON.stringify(seen));
}
