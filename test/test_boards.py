import json
import os
import random
import shutil
import subprocess
import unittest
from pathlib import Path

from boards import GAMES, Chess, Gomoku, perft, replay

# Published at https://www.chessprogramming.org/Perft_Results. The deep ones take some seconds, so they wait to be asked for.
COUNTS = {Chess.START:(20, 400, 8902, 197281), 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1':(48, 2039, 97862),
          '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1':(14, 191, 2812, 43238), 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1':(6, 264, 9467),
          'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8':(44, 1486, 62379)}
LEAST = 10**6 if os.environ.get('LINGTYPE_PERFT') == '1' else 10000


def seen(game):
    return [''.join(game.cells), game.turn, ' '.join(sorted(game.legal())), game.over, game.claim]


class BoardTests(unittest.TestCase):
    def test_chess_moves_are_counted_as_published(self):
        for fen, counts in COUNTS.items():
            for depth, count in enumerate(counts, 1):
                if count <= LEAST:
                    with self.subTest(fen=fen, depth=depth): self.assertEqual(perft(Chess(fen), depth), count)

    def test_nonsense_is_no_move(self):
        for kind, moves in (('gomoku', ('', 'a', 'a0', 'a16', 'p1', 'h١', 'h8 ', 8, None, 'h008')), ('reversi', ('a1', 'i1', 'a9', '', None, 'd3d3')), ('chess', ('e2e5', 'e2', 'e2e4q', '', None, 5, 'e7e5', 'e2e9'))):
            for move in moves:
                with self.subTest(kind=kind, move=move), self.assertRaises(ValueError): GAMES[kind]().play(move)
        with self.assertRaises(ValueError): Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1').play('a7a8')

    def test_a_full_board_is_a_draw_and_nothing_goes_on_after_the_end(self):
        game = Gomoku()
        # Pairs of rows that never line five up; the last cell fills the board.
        game.cells = ['xo'[(x // 2 + y) % 2] for y in range(15) for x in range(15)]
        game.cells[0] = '.'
        game.play('a15')
        self.assertEqual(game.over, {'winner':None, 'why':'full', 'line':[]})
        with self.assertRaises(ValueError): game.play('a15')

    def test_the_pages_play_by_the_same_rules(self):
        node = shutil.which('node')
        if not node: self.skipTest('Node.js is not here')
        roll, games, expected = random.Random(20), [], []
        for kind, times in (('gomoku', 6), ('reversi', 30), ('chess', 30)):
            for _ in range(times):
                game, moves, states = GAMES[kind](), [], []
                states.append(seen(game))
                while not game.over and len(moves) < 240:
                    moves.append(roll.choice(sorted(game.legal())))
                    game.play(moves[-1])
                    states.append(seen(game))
                games.append([kind, moves])
                expected.append(states)
        script = Path(__file__).resolve().parent / 'helpers' / 'boards-replay.mjs'
        told = subprocess.run([node, str(script)], input='\n'.join(map(json.dumps, games)), text=True, capture_output=True, timeout=60)
        self.assertEqual(told.returncode, 0, told.stderr)
        for (kind, moves), here, there in zip(games, expected, map(json.loads, told.stdout.splitlines()), strict=True):
            for i, (one, other) in enumerate(zip(here, there, strict=True)): self.assertEqual(one, other, f'{kind} after {moves[:i]}')

    def test_draws_in_chess(self):
        around = ['g1f3', 'g8f6', 'f3g1', 'f6g8']
        self.assertEqual((replay('chess', around * 2).claim, replay('chess', around * 4).over['why']), ('threefold', 'fivefold'))
        # The first e2e4 could be taken in passing by nobody, so it is the same position as later on.
        self.assertEqual(replay('chess', ['e2e4', 'e7e5', *around, *around]).claim, 'threefold')
        for fen, move, why in (('k7/8/8/8/8/8/8/K6R w - - 149 99', 'h1h2', 'seventyfive'), ('k7/8/1K6/8/8/8/8/7R w - - 149 99', 'h1h8', 'mate'), ('7k/8/5Q2/8/8/8/8/K7 w - - 0 1', 'f6f7', 'stalemate'), ('k4b2/8/8/8/8/8/7p/2B4K w - - 0 1', 'h1h2', 'material')):
            game = Chess(fen)
            game.play(move)
            self.assertEqual(game.over['why'], why, fen)


if __name__ == '__main__': unittest.main()
