import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server as server_module
import tables as tables_module
from places import PlaceError
from server import RequestLimiter
from tables import AWAY_SECONDS, KEPT_SECONDS, MOVE_SECONDS, WAIT_SECONDS, Tables
from test_shared_reading import A, B, C, HttpTestCase


# Side 0 wins on the ninth move.
FIVE = ['h8', 'a1', 'i8', 'b1', 'j8', 'c1', 'k8', 'd1', 'l8']
MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4']


def visitor(number):
    return f'{number:032x}'


class TablesTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path, self.now, self.muted = Path(folder.name) / 'tables.db', 1_000_000, set()
        self.start()

    def start(self): self.tables = Tables(self.path, hidden=lambda who: who in self.muted, clock=lambda: self.now)

    def refused(self, status, action, *args, **more):
        with self.assertRaises(PlaceError) as caught: action(*args, **more)
        self.assertEqual(caught.exception.status, status)

    def pair(self, game='gomoku', **more):
        """A game of A and B, and who of them begins."""
        code = self.tables.open(A, game, 'Ann', **more)['code']
        return code, [A, B][self.tables.act('join', B, code, name='Ben')['first']]

    def play(self, code, begins, moves):
        for i, move in enumerate(moves):
            who = begins if i % 2 == 0 else B if begins == A else A
            state = self.tables.act('move', who, code, self.version(code), move)
        return state

    def version(self, code): return self.tables.act('look', C, code)['version']

    def test_two_readers_play_a_game_to_its_end(self):
        opened = self.tables.open(A, 'gomoku', ' Ann ')
        self.assertEqual((opened['phase'], opened['me'], opened['players'], opened['turn']), ('open', 0, [{'id':opened['players'][0]['id'], 'name':'Ann', 'left':False}], None))
        code = opened['code']
        self.assertEqual([one['code'] for one in self.tables.list(B)['open']], [code])
        joined = self.tables.act('join', B, code, name='Ben')
        self.assertEqual((joined['phase'], joined['me'], joined['turn']), ('play', 1, joined['first']))
        begins = [A, B][joined['first']]
        done = self.play(code, begins, FIVE)
        self.assertEqual((done['phase'], done['result'], done['turn']), ('done', {'winner':joined['first'], 'why':'five'}, None))
        self.refused(409, self.tables.act, 'move', A, code, done['version'], 'o15')
        for state in (opened, joined, done, self.tables.list(C), self.tables.act('look', C, code)):
            for who in (A, B, C): self.assertNotIn(who, json.dumps(state))

    def test_only_the_one_on_turn_moves_and_only_as_the_rules_say(self):
        code, begins = self.pair('chess')
        other = B if begins == A else A
        self.refused(409, self.tables.act, 'move', other, code, 2, 'e2e4')
        self.refused(403, self.tables.act, 'move', C, code, 2, 'e2e4')
        for wrong in ('e2e5', '', None, 5, 'x' * 5000, ['e2e4']):
            with self.assertRaises(ValueError): self.tables.act('move', begins, code, 2, wrong)
        self.assertEqual(self.tables.act('look', C, code)['moves'], [])
        self.assertEqual(self.play(code, begins, MATE)['result'], {'winner':1 if begins == A else 0, 'why':'mate'})

    def test_a_second_click_or_a_late_move_changes_nothing(self):
        code, begins = self.pair()
        first = self.tables.act('move', begins, code, 2, 'h8')
        again = self.tables.act('move', begins, code, 2, 'h9')
        self.assertEqual((again['stale'], again['moves'], again['version']), (True, ['h8'], first['version']))
        self.assertTrue(self.tables.act('resign', B, code, 1)['stale'])
        self.assertEqual(self.tables.act('look', A, code)['phase'], 'play')
        # What is said in between does not make a move late.
        self.tables.act('say', A, code, word='nice')
        self.assertNotIn('stale', self.tables.act('move', B if begins == A else A, code, first['version'], 'h7'))

    def test_a_look_without_news_is_short(self):
        code, _ = self.pair()
        state = self.tables.act('look', A, code)
        self.assertEqual(set(self.tables.act('look', A, code, news=state['news'])), {'same', 'away', 'watching', 'left'})
        self.tables.act('say', B, code, word='hello')
        self.assertEqual(self.tables.act('look', A, code, news=state['news'])['words'][1][0], 'hello')

    def test_only_the_phrases_are_said_and_not_too_fast(self):
        code, _ = self.pair()
        for word in ('You are bad', '', None, ['nice']):
            with self.assertRaises(ValueError): self.tables.act('say', A, code, word=word)
        self.tables.act('say', A, code, word='nice')
        self.refused(429, self.tables.act, 'say', A, code, word='good')
        self.refused(403, self.tables.act, 'say', C, code, word='good')

    def test_a_draw_is_offered_taken_or_refused(self):
        code, begins = self.pair()
        self.assertEqual(self.tables.act('draw', A, code, 2)['offer'], 0)
        self.assertIsNone(self.tables.act('refuse', B, code, 2)['offer'])
        self.refused(409, self.tables.act, 'draw', A, code, 2)
        self.play(code, begins, ['h8', 'h9'])
        self.tables.act('draw', A, code, 4)
        done = self.tables.act('draw', B, code, 4)
        self.assertEqual(done['result'], {'winner':None, 'why':'agreed'})

    def test_a_move_puts_an_offer_away(self):
        code, begins = self.pair()
        self.tables.act('draw', B if begins == A else A, code, 2)
        self.assertIsNone(self.play(code, begins, ['h8'])['offer'])

    def test_whoever_asked_for_a_draw_may_move_and_still_asks(self):
        code, begins = self.pair()
        other = B if begins == A else A
        self.tables.act('draw', begins, code, 2)
        self.assertEqual(self.tables.act('move', begins, code, 2, 'h8')['offer'], [A, B].index(begins))
        self.assertEqual(self.tables.act('draw', other, code, 3)['result'], {'winner':None, 'why':'agreed'})

    def test_a_crowd_of_lookers_does_not_make_a_player_seem_away(self):
        crowd, (code, _) = self.pair()[0], self.pair()
        with patch.object(tables_module, 'LIVE', 3):
            for number in range(100, 200): self.tables.act('look', visitor(number), crowd)
            waiting = self.tables.open(C, 'chess')['code']
            self.tables.act('join', visitor(99), waiting)
            self.now += AWAY_SECONDS + 5
            self.assertEqual(self.tables.act('look', visitor(99), waiting)['away'][1], 0)
            self.refused(409, self.tables.act, 'end', C, waiting, 2)
        # Whoever looked on and went is forgotten soon, and the two of a game are not.
        self.now += 60
        self.tables.list(C)
        self.assertEqual({who for _, who in self.tables.seen}, {A, B, C, visitor(99)})

    def test_a_draw_by_repetition_is_there_for_the_asking(self):
        code, begins = self.pair('chess')
        self.play(code, begins, ['g1f3', 'g8f6', 'f3g1'])
        self.refused(409, self.tables.act, 'claim', A if begins == B else B, code, 5)
        self.play(code, A if begins == B else B, ['f6g8'])
        self.play(code, begins, ['g1f3', 'g8f6', 'f3g1', 'f6g8'])
        self.assertEqual(self.tables.act('claim', begins, code, self.version(code))['result']['why'], 'threefold')

    def test_the_loser_begins_the_next_game_of_gomoku(self):
        code, begins = self.pair()
        done = self.play(code, begins, FIVE)
        self.assertEqual(self.tables.act('rematch', A, code, done['version'])['again'], 0)
        self.assertEqual(self.tables.act('rematch', A, code, done['version'])['phase'], 'done', 'not with oneself')
        anew = self.tables.act('rematch', B, code, done['version'])
        self.assertEqual((anew['phase'], anew['round'], anew['moves'], anew['first']), ('play', 2, [], done['result']['winner'] ^ 1))
        code, begins = self.pair('chess')
        self.play(code, begins, MATE)
        for who in (A, B): state = self.tables.act('rematch', who, code, 6)
        self.assertEqual(state['first'], [A, B].index(begins) ^ 1, 'colours take turns')

    def test_whoever_is_left_alone_can_end_the_game_after_a_minute(self):
        code, _ = self.pair()
        self.now += AWAY_SECONDS - 1
        self.tables.act('look', A, code)
        self.refused(409, self.tables.act, 'end', A, code, 2)
        self.now += 1
        self.assertGreaterEqual(self.tables.act('look', A, code)['away'][1], AWAY_SECONDS)
        self.assertEqual(self.tables.act('end', A, code, 2)['result'], {'winner':None, 'why':'away'})

    def test_leaving_a_running_game_gives_it_up_and_the_last_one_takes_the_table_along(self):
        code, _ = self.pair()
        self.refused(409, self.tables.act, 'leave', A, code, 1)
        self.tables.act('leave', A, code, 2)
        left = self.tables.act('look', B, code)
        self.assertEqual((left['result'], left['players'][0]['left']), ({'winner':1, 'why':'resign'}, True))
        self.refused(409, self.tables.act, 'rematch', B, code, left['version'])
        self.assertEqual(self.tables.list(A)['mine'], [])
        self.assertEqual(self.tables.act('leave', B, code), {'left':True})
        self.refused(404, self.tables.act, 'look', B, code)

    def test_games_outlive_a_restart(self):
        code, begins = self.pair()
        self.play(code, begins, FIVE[:4])
        before = self.tables.act('look', A, code)
        self.start()
        self.assertEqual({**self.tables.act('look', A, code), 'watching':0}, {**before, 'watching':0})
        self.refused(409, self.tables.act, 'end', A, code, before['version'])
        self.assertEqual(self.tables.act('move', begins, code, before['version'], 'j8')['moves'], FIVE[:5])

    def test_what_nobody_comes_back_to_is_put_away(self):
        waiting, (code, begins) = self.tables.open(C, 'chess')['code'], self.pair()
        self.now += WAIT_SECONDS
        self.assertEqual(self.tables.list(B)['open'], [])
        self.refused(404, self.tables.act, 'look', C, waiting)
        self.play(code, begins, ['h8'])
        self.now += MOVE_SECONDS - 1
        self.assertEqual(self.tables.act('look', A, code)['left'], 1)
        self.now += 61
        self.assertEqual(self.tables.act('look', A, code)['result'], {'winner':None, 'why':'late'})
        self.now += KEPT_SECONDS
        self.assertEqual(self.tables.list(A), {'mine':[], 'open':[], 'playing':[]})

    def test_nobody_fills_the_room_with_tables(self):
        for _ in range(2): self.tables.open(A, 'chess', address='one')
        self.refused(409, self.tables.open, A, 'chess', address='one')
        for number in range(tables_module.WAITING_PER_ADDRESS - 2): self.tables.open(visitor(number), 'chess', address='one')
        self.refused(429, self.tables.open, visitor(99), 'chess', address='one')
        for number in range(tables_module.HELD - 2): self.tables.act('join', A, self.tables.open(visitor(200 + number), 'gomoku', address='two')['code'])
        self.refused(409, self.tables.act, 'join', A, self.tables.open(visitor(300), 'gomoku', address='two')['code'])
        with patch.object(tables_module, 'LIVE', 5): self.refused(503, self.tables.open, visitor(400), 'chess', address='three')

    def test_a_table_for_a_friend_is_not_listed_and_a_full_one_can_be_watched(self):
        code, _ = self.pair(listed=False)
        self.assertEqual(self.tables.list(C), {'mine':[], 'open':[], 'playing':[]})
        self.refused(409, self.tables.act, 'join', C, code)
        self.refused(409, self.tables.act, 'join', A, code)
        self.assertEqual((self.tables.act('look', C, code)['me'], self.tables.act('look', A, code)['watching']), (None, 1))
        seen, _ = self.pair()
        self.assertEqual([one['code'] for one in self.tables.list(C)['playing']], [seen])
        self.now += 20
        self.assertEqual(self.tables.list(C)['playing'], [], 'nobody is at it')

    def test_a_name_that_was_put_away_does_not_show_here_either(self):
        code, _ = self.pair()
        self.muted.add(A)
        self.assertEqual([one['name'] for one in self.tables.act('look', B, code)['players']], ['匿名讀者', 'Ben'])
        self.muted.clear()
        person = self.tables.act('look', B, code)['players'][0]['id']
        self.assertEqual(self.tables.report(B, code, person, 'one'), (person, B, 'Ann（棋桌）'))
        self.tables.report(C, code, person, 'one')
        self.assertEqual(self.tables.act('look', B, code)['players'][0]['name'], 'Ann', 'one address is not enough')
        self.tables.report(C, code, person, 'two')
        self.assertEqual(self.tables.act('look', B, code)['players'][0]['name'], '匿名讀者')
        self.refused(404, self.tables.report, B, code, 'nobody')
        with self.assertRaises(ValueError): self.tables.report(A, code, person)

    def test_bad_requests_are_refused(self):
        for args in (('gammon',), (['chess'],), ('chess', 'x' * 41), ('chess', '', 1)):
            with self.subTest(args=args), self.assertRaises(ValueError): self.tables.open(A, *args)
        for action, who, code, version in (('look', 'bad', 'a' * 8, 0), ('look', A, 'A' * 8, 0), ('look', A, None, 0), ('look', A, 'a' * 8, '1'), ('list', A, 'a' * 8, 0)):
            with self.assertRaises(ValueError): self.tables.act(action, who, code, version)

    def test_two_who_wait_across_one_table_play_each_other(self):
        waits = self.tables.open(A, 'gomoku', 'Ann')
        met = self.tables.open(B, 'gomoku', 'Ben', across=A)
        self.assertEqual((met['code'], met['phase'], met['me'], [one['name'] for one in met['players']]), (waits['code'], 'play', 1, ['Ann', 'Ben']))
        self.assertGreater(met['news'], waits['news'])
        # Another game, a table for a friend, and nobody across: a table of one's own.
        self.tables.open(A, 'chess', listed=False)
        for game in ('reversi', 'chess'): self.assertEqual(self.tables.open(B, game, across=A)['phase'], 'open')
        self.assertEqual(self.tables.open(C, 'chess', across='')['phase'], 'open')
        self.assertEqual(self.tables.open(C, 'chess', across=C)['phase'], 'open')

    def test_what_lies_on_a_table_is_told_only_if_anybody_may_know(self):
        code = self.tables.open(A, 'gomoku')['code']
        self.assertEqual(self.tables.laid(A, code), {'code':code, 'game':'gomoku', 'phase':'open'})
        self.assertIsNone(self.tables.laid(B, code))
        state = self.tables.act('join', B, code)
        self.assertEqual([self.tables.laid(who, code)['phase'] for who in (A, B)], ['play', 'play'])
        self.tables.act('resign', A, code, state['version'])
        self.assertIsNone(self.tables.laid(A, code))
        friend = self.tables.open(A, 'chess', listed=False)['code']
        self.assertEqual([one['listed'] for one in self.tables.list(A)['mine'] if one['code'] == friend], [False])
        for wrong in (friend, 'zzzzzzzz', '', None, 'no'): self.assertIsNone(self.tables.laid(A, wrong))

    def test_addresses_are_not_written_down(self):
        self.pair(address='203.0.113.9')
        self.assertNotIn(b'203.0.113.9', self.path.read_bytes())


class HttpTablesTests(HttpTestCase):
    def post(self, action, payload, headers={}):
        response, body = self.request('POST', f'/api/tables/{action}', payload, headers)
        return response.status, json.loads(body) if response.headers['Content-Type'].startswith('application/json') else body

    def test_a_game_over_http(self):
        status, table = self.post('open', {'visitor':A, 'game':'reversi', 'name':'Ann'})
        self.assertEqual((status, table['phase'], (self.path.parent / 'tables.db').exists()), (200, 'open', True))
        self.assertEqual(self.post('list', {'visitor':B})[1]['open'][0]['names'], ['Ann'])
        begins = [A, B][self.post('join', {'visitor':B, 'code':table['code'], 'name':'Ben'})[1]['first']]
        self.assertEqual(self.post('move', {'visitor':begins, 'code':table['code'], 'version':2, 'move':'a1'})[0], 400)
        self.assertEqual(self.post('move', {'visitor':begins, 'code':table['code'], 'version':2, 'move':'d3'})[1]['moves'], ['d3'])
        person = table['players'][0]['id']
        self.assertEqual(self.post('report', {'visitor':B, 'code':table['code'], 'person':person}), (200, {'reported':True}))
        self.assertEqual(self.library.moderation_reports()[0]['id'], person)

    def test_whoever_sits_down_across_is_shown_the_waiting_game(self):
        def sit(who, seat, board=''): return json.loads(self.request('POST', '/api/places/pavilion/sync', {'visitor':who, 'seat':seat, 'look':'012345', 'board':board})[1])
        sit(A, 0)
        code = self.post('open', {'visitor':A, 'game':'gomoku', 'name':'Ann', 'seated':True})[1]['code']
        self.assertEqual(sit(A, 0, code)['people'][0]['board'], {'code':code, 'game':'gomoku', 'phase':'open'})
        self.assertEqual(sit(B, 1)['people'][0]['board']['code'], code)
        self.assertEqual(self.post('open', {'visitor':C, 'game':'gomoku', 'seated':True})[1]['phase'], 'open')
        # Both ask for somebody to play: that is each other.
        met = self.post('open', {'visitor':B, 'game':'gomoku', 'name':'Ben', 'seated':True})[1]
        self.assertEqual((met['code'], met['phase']), (code, 'play'))
        self.assertEqual(sit(B, 1, code)['people'][0]['board']['phase'], 'open')
        self.assertEqual(sit(A, 0, code)['people'][1]['board']['phase'], 'play')

    def test_other_sites_and_floods_are_kept_out(self):
        self.assertEqual(self.post('open', {'visitor':A, 'game':'chess'}, {'Origin':'https://elsewhere.example'})[0], 403)
        for payload in ('[]', '{', {'visitor':'bad'}, {'visitor':A, 'game':'x' * 11_000}): self.assertEqual(self.post('open', payload)[0], 400)
        self.assertEqual(self.post('win', {'visitor':A})[0], 404)
        with patch.object(server_module, 'request_limiter', RequestLimiter(0)), patch.object(server_module, 'places_limiter', RequestLimiter(1)):
            self.assertEqual(self.post('open', {'visitor':A, 'game':'chess'})[0], 429)
            self.assertEqual([self.post('list', {'visitor':A})[0] for _ in range(2)], [200, 429])


if __name__ == '__main__': unittest.main()
