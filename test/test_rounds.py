import json
import unittest
from unittest.mock import patch

import rounds
import server as server_module
from places import PlaceError, Places
from test_places import BOOK, LOOK, visitor
from test_shared_reading import A, B, C, HttpTestCase, workbook

CLOCK = ['The old clock had not struck for years.', 'Nobody in the house could say why.', 'One night it began to tick again.', 'Ann sat up and listened.', 'She was not afraid.']
TALE = ['Sam found a small key in the garden.', 'He tried the key in every door.', 'But no door would open.', 'Then he saw a box under the stairs.']


class RoundCase(unittest.TestCase):
    def setUp(self):
        self.now = 1000
        self.lesson = {'title':'The clock', 'text':' '.join(CLOCK) + '\n\n' + ' '.join(TALE)}
        self.places = Places({BOOK:'The clock'}.get, clock=lambda: self.now, books=lambda book: {'lesson':self.lesson})
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'ABC'[seat])

    def sit(self, who, seat, name, **more): return self.places.sync('cafe', who, '', seat, name, LOOK, **more)

    def part(self, sentences=CLOCK, first=0): return {'bookId':BOOK, 'section':'all', 'numbers':list(range(first, first + len(sentences))), 'sentences':sentences}

    def open(self, kind='desk', given=None, items=None, who=A, **more): return self.places.gather('cafe', who, '', 'open', kind, given or [self.part()], items, **more)['round']

    def join(self, who, code): return self.places.gather('cafe', who, '', 'join', code=code)['round']

    def look(self, who): return self.places.round('cafe', who)['round']

    def do(self, who, deed='next', value=None, step=None):
        state = self.look(who)
        return self.places.round('cafe', who, '', 'act', state['id'], state['step'] if step is None else step, deed, value)['round']

    def all(self, *who, deed='next', value=None):
        for one in who: last = self.do(one, deed, value)
        return last

    def refused(self, status, action, *args, **more):
        with self.assertRaises(PlaceError) as caught: action(*args, **more)
        self.assertEqual(caught.exception.status, status)


class DeskTests(RoundCase):
    def test_a_paragraph_from_reading_to_the_next_one(self):
        table = self.open(given=[self.part(), self.part(TALE, 5)])
        self.assertEqual((table['phase'], table['me'], [one['text'] for one in table['sentences']]), ('read', 0, CLOCK))
        seen = self.sit(B, 1, 'B')
        self.assertEqual((seen['round'], [(one['kind'], one['title'], one['by']['name']) for one in seen['rounds']]), (None, [('desk', 'The clock', 'A')]))
        self.assertEqual(self.join(B, table['id'])['me'], 1, 'nobody is done yet, so one reads along')
        self.do(A, 'at', 2); self.assertEqual([one['at'] for one in self.look(B)['players']], [2, 0])
        self.do(A, 'at', 1); self.assertEqual(self.look(B)['players'][0]['at'], 2, 'nobody goes back')
        self.do(A, 'at', 5)
        self.assertTrue(self.join(C, table['id'])['late'], 'whoever comes later waits for the next paragraph')
        self.assertEqual(self.do(B, 'at', 5)['phase'], 'pick')
        # What one finds hard is told to nobody, before and after.
        self.do(A, 'pick', 3); state = self.look(B)
        self.assertNotIn('chosen', state); self.assertEqual(state['mine']['pick'], None); self.assertTrue(state['players'][0]['done'])
        opened = self.do(B, 'pick', 3); self.assertEqual((opened['phase'], opened['chosen'], opened['votes']), ('mean', 3, 2))
        self.do(A, 'write', '安坐起來\x07  聽'); state = self.look(B)
        self.assertNotIn('安坐起來', json.dumps(state, ensure_ascii=False)); self.assertNotIn('安坐起來', json.dumps(self.look(C), ensure_ascii=False))
        shown = self.do(B, 'write', '안은 들었다')
        self.assertEqual([(one['name'], one['text'], one['mine']) for one in shown['notes']], [('A', '安坐起來 聽', False), ('B', '안은 들었다', True)])
        self.assertEqual([one['helpful'] for one in self.do(B, 'thank', 0)['notes']], [1, 0]); self.assertEqual([one['helpful'] for one in self.do(B, 'thank', 1)['notes']], [1, 0], 'not for one\'s own')
        self.assertEqual(self.all(A, B)['phase'], 'ask')
        self.do(A, 'word', 'nothing'); self.assertFalse(self.look(A)['ready'], 'not a word of the paragraph')
        self.do(A, 'word', 'Listened'); self.assertNotIn('answers', self.look(B))
        told = self.do(B); self.assertEqual((told['phase'], [one['text'] for one in told['answers']]), ('told', ['listened']))
        following = self.all(A, B); self.assertEqual((following['phase'], following['n'], following['question']), ('read', 2, 'happened'))
        self.assertEqual(self.look(C)['me'], 2, 'now the third one reads too')
        for who in (A, B, C): self.do(who, 'at', 4)
        self.assertEqual(self.all(A, B, C, deed='pick', value=-1)['phase'], 'ask', 'nothing was hard')
        self.all(A, B, C); self.assertEqual(self.all(A, B, C)['phase'], 'done')
        text = json.dumps([self.look(A), self.sit(B, 1, 'B')])
        for who in (A, B, C): self.assertNotIn(who, text)

    def test_nobody_is_hurried_and_nobody_is_waited_for_without_end(self):
        code = self.open()['id']; self.join(B, code); self.join(C, code)
        for _ in range(5): self.now += 60; self.stay()
        self.do(A, 'at', 5); state = self.look(B); self.assertEqual((state['phase'], state['most']), ('read', False))
        self.do(B, 'at', 5); state = self.look(C); self.assertEqual((state['phase'], state['most'], state['left']), ('read', True, 60))
        self.now += 59; self.stay(); self.assertEqual(self.look(C)['phase'], 'read')
        self.now += 2; self.stay(); self.assertEqual(self.look(C)['phase'], 'pick')
        # Silent a second time, one is out; the others go on.
        self.all(A, B, deed='pick', value=0); self.now += 31; self.stay()
        self.assertEqual([one['name'] for one in self.look(A)['players']], ['A', 'B'])
        seen = self.places.round('cafe', C); self.assertEqual((seen['round'], seen['dropped']), (None, code))
        self.assertTrue(self.join(C, code)['late'], 'and can come back')

    def stay(self):
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'ABC'[seat])

    def test_a_slow_hand_gets_time_and_an_empty_chair_does_not(self):
        code = self.open()['id']; self.join(B, code); self.join(C, code)
        # C types on: what is left of the paragraph is worth more than a minute to them.
        self.do(C, 'at', 1); self.all(A, B, deed='at', value=5); left = sum(len(one.split()) for one in CLOCK[1:]) * rounds.A_WORD
        self.assertGreater(left, 60); self.assertEqual(self.look(C)['left'], left)
        self.now += left - 1; self.stay(); self.do(C, 'at', 4); self.assertEqual(self.look(C)['phase'], 'read'); self.now += 2; self.stay(); self.assertEqual(self.look(C)['phase'], 'pick')
        # Of two, the one who has finished does not sit ten minutes before a page nobody looks at; one who still reads is not cut short.
        for who in (A, B, C): self.places.round('cafe', who, '', 'quit', code)
        code = self.open()['id']; self.join(B, code); self.now += 60; self.stay(); self.do(A, 'at', 5)
        for at in (1, 2): self.now += 70; self.stay(); self.now += 70; self.stay(); self.do(B, 'at', at); self.assertEqual(self.look(A)['phase'], 'read')
        self.now += 74; self.stay(); self.now += 74; self.stay(); self.assertEqual(self.look(A)['phase'], 'read'); self.now += 3; self.stay(); self.assertEqual(self.look(A)['phase'], 'pick')

    def test_alone_at_a_table_there_is_no_clock(self):
        self.open(); self.assertIsNone(self.look(A)['left'])
        for _ in range(40): self.now += 60; self.stay()
        self.assertEqual(self.look(A)['phase'], 'read')
        for _ in range(30): self.now += 60; self.stay()
        self.assertIsNone(self.look(A), 'an hour without a stir, and it is put away')

    def test_what_comes_late_or_from_elsewhere_changes_nothing(self):
        table = self.open(); self.join(B, table['id']); step = table['step']
        self.all(A, B, deed='at', value=5); before = self.look(A)
        for _ in range(2): self.do(A, 'at', 5, step=step); self.do(A, step=step); self.do(A, step=step + 9)
        self.assertEqual(self.look(A), before)
        state = self.places.round('cafe', C, '', 'act', table['id'], before['step'], 'pick', 1); self.assertIsNone(state['round'], 'whoever is not at the table')
        self.assertEqual(self.look(A), before)
        self.refused(409, self.places.round, 'cafe', visitor(9), '', 'look')
        for deed, value in (('pick', 5), ('pick', -2), ('pick', True), ('pick', '1'), ('nonsense', 1), ('_told', 1), ('write', 'x' * 121), ('word', 'two words'), (['next'], 1)):
            with self.subTest(deed), self.assertRaises(ValueError): self.do(A, deed, value)
        with self.assertRaises(ValueError): self.places.round('cafe', A, '', 'act', table['id'], '1', 'next')

    def test_getting_up_leaves_the_table(self):
        table = self.open(); self.join(B, table['id']); self.all(A, B, deed='at', value=5); self.do(B, 'pick', 2)
        self.places.leave('cafe', A)
        state = self.look(B); self.assertEqual((state['phase'], state['chosen'], len(state['players'])), ('mean', 2, 1), 'it goes on without them')
        self.sit(B, 1, 'B'); self.places.round('cafe', B, '', 'quit', table['id']); self.assertEqual(self.sit(B, 1, 'B')['rounds'], [])
        # The one who waited reads this paragraph when the only reader goes.
        table = self.open(who=B); self.do(B, 'at', 5); self.assertTrue(self.join(C, table['id'])['late'])
        self.places.round('cafe', B, '', 'quit', table['id']); state = self.look(C); self.assertEqual((state['phase'], state['me'], state['n']), ('read', 0, 1))
        # A page in the background may speak only once a minute, so a seat is kept for 200 seconds.
        self.now += 199; self.sit(A, 0, 'A'); self.assertEqual(len(self.sit(A, 0, 'A')['rounds']), 1)
        self.now += 2; self.sit(A, 0, 'A'); self.assertEqual(self.sit(A, 0, 'A')['rounds'], [], 'gone from the page, gone from the table')

    def test_words_objected_to_are_put_away(self):
        table = self.open(); self.join(B, table['id']); self.all(A, B, deed='at', value=5); self.all(A, B, deed='pick', value=0)
        rude = next(one['id'] for one in self.look(B)['players'] if one['name'] == 'A')
        self.do(A, 'write', 'Something rude'); self.assertNotIn('rude', self.places.report('cafe', B, '', rude, '1.1.1.1')[1], 'nobody has read it yet')
        self.do(B); self.assertIn('Something rude', self.places.report('cafe', B, '', rude, '1.1.1.1')[1])
        self.assertNotIn('Something rude', self.places.report('cafe', C, '', rude, '2.2.2.2')[1], 'nor whoever is not at the table')
        state = self.look(B); self.assertEqual((state['notes'], state['players'][0]['name']), ([], '匿名讀者'))
        self.all(A, B); self.all(A, B); self.all(A, B); self.assertEqual(self.look(A)['phase'], 'done')
        self.places.round('cafe', B, '', 'quit', table['id']); table = self.open(who=B); self.join(A, table['id']); self.all(A, B, deed='at', value=5); self.all(A, B, deed='pick', value=0)
        self.refused(403, self.do, A, 'write', 'Again'); self.assertEqual(self.all(A, B)['phase'], 'shown', 'but they still read along')

    def test_limits_and_permissions(self):
        self.places.sync('town', visitor(7), '', None, 'W', LOOK, x=0, z=0)
        self.refused(409, self.places.gather, 'town', visitor(7), '', 'open', 'desk', [self.part()])
        self.refused(409, self.places.gather, 'cafe', visitor(8), '', 'open', 'desk', [self.part()])
        self.refused(404, self.places.gather, 'home', A, 'abcd1234', 'open', 'desk', [self.part()])
        table = self.open(); self.refused(409, self.open); self.refused(409, self.join, B, 'f' * 16)
        for number in range(3, 8): self.sit(visitor(number), number, str(number)); self.join(visitor(number), table['id'])
        self.refused(409, self.join, B, table['id']); self.assertTrue(self.sit(B, 1, 'B')['rounds'][0]['full'])
        self.assertEqual(self.open(who=B)['me'], 0, 'another table beside it')
        for given in (None, [], 'x', [self.part(['Not in this book at all.'])], [self.part([CLOCK[0], CLOCK[2]])], [{**self.part(), 'section':'0'}], [{**self.part(), 'numbers':[0]}], [{**self.part(), 'numbers':[0, 1, 2, 3, '4']}],
                      [{**self.part(), 'bookId':'f' * 32}], [{**self.part(), 'bookId':3}], [self.part()] * 9, [self.part(['...'])], [None]):
            with self.subTest(given), self.assertRaises(ValueError): self.places.gather('cafe', C, '', 'open', 'desk', given)
        with self.assertRaises(ValueError): self.places.gather('cafe', C, '', 'open', 'chess', [self.part()])
        self.refused(409, self.places.gather, 'cafe', A, '', 'join', code='0' * 16)

    def test_a_relay_and_a_table_do_not_hold_one_reader(self):
        self.places.relay('cafe', A, '', 'open', BOOK); self.places.relay('cafe', B, '', 'join'); self.places.relay('cafe', A, '', 'start')
        self.refused(409, self.open)

    def test_the_stories_of_the_house_can_be_read(self):
        text = ['Could I have a cup of coffee, please?', 'I would like it with milk.', 'Thank you for your help.']
        self.assertEqual(self.open(given=[{**self.part(text), 'bookId':'story-coffee'}])['title'], 'At the coffee shop')

    def test_formulas_are_printed_and_the_mark_is_of_the_text_itself(self):
        from margin import fingerprint
        self.lesson = {'title':'P', 'text':'Let \ue000 be small. It is.', 'formulas':[{'tex':'x^2'}]}
        self.assertEqual(self.open(given=[self.part(['Let \ue000 be small.', 'It is.'])])['sentences'][0], {'text':'Let $x^2$ be small.', 'number':0, 'mark':fingerprint('Let \ue000 be small.')})

    def test_somebody_on_foot_hears_of_a_table_near_them(self):
        for seat, who in enumerate((A, B)): self.sit(who, seat, 'AB'[seat], x=0, z=0)
        self.open()
        def near(x): return [(one['place'], one['kind'], one['by']['name']) for one in self.places.sync('town', visitor(7), '', None, 'W', LOOK, x=x, z=0)['rounds']]
        self.assertEqual((near(50), near(400)), ([('cafe', 'desk', 'A')], []))
        you = self.sit(A, 0, 'A')['you']; self.sit(B, 1, 'B', status='invite', to=you, invite='round:' + '0' * 16)
        self.assertEqual([one['invite'] for one in self.sit(A, 0, 'A')['people']][:2], ['', 'round:' + '0' * 16], 'and can be asked to come')


class GameTests(RoundCase):
    def test_a_sentence_is_found_by_its_meaning(self):
        item = {'p':0, 'pool':[0, 1, 2, 3], 'target':2}
        state = self.open('find', items=[item, {**item, 'target':0}], wait=True); self.assertEqual(state['phase'], 'lobby')
        for who in (B, C): self.join(who, state['id'])
        self.places.round('cafe', B, '', 'start', state['id']); self.assertEqual(self.look(B)['phase'], 'lobby', 'whoever opened it begins')
        self.places.round('cafe', A, '', 'start', state['id'])
        with self.assertRaises(ValueError): self.do(A, 'bring', ['x'])
        self.assertEqual(self.do(A, 'bring', ['零', '一', '二', '三'])['meaning'], '二'); self.do(C, 'bring', ['영', '일', '이', '삼'])
        state = self.look(B); self.assertIsNone(state['meaning']); self.assertEqual(self.look(C)['meaning'], '이')
        state = self.do(A, 'choose', 1); self.assertEqual((state['tries'], state['right'], state['ready']), ([1], False, False))
        for hidden in ('answer', 'firsts'): self.assertNotIn(hidden, state)
        other = self.look(B); self.assertEqual((other['tries'], other['players'][0]), ([], {**other['players'][0], 'done':False}))
        self.assertTrue(self.do(A, 'choose', 2)['ready']); self.do(A, 'choose', 0); self.assertEqual(self.look(A)['tries'], [1, 2])
        self.do(B, 'choose', 2); state = self.do(C, 'choose', 2)
        self.assertEqual((state['phase'], state['answer'], state['firsts'], state['points']), ('talk', 2, [0, 1, 2, 0], 2), 'most of them at the first try')
        self.all(A, B, C); self.do(A, 'choose', 0); self.do(B, 'choose', 1); self.do(B, 'choose', 0); self.do(C, 'choose', 3); state = self.do(C)
        self.assertEqual((state['phase'], state['points']), ('talk', 3), 'most of them at the second'); self.assertEqual(self.all(A, B, C)['phase'], 'done')
        for bad in ({'p':1}, {'pool':[0, 1]}, {'pool':[0, 0, 1]}, {'pool':[0, 1, 9], 'target':0}, {'target':4}, {'pool':[0, 1, True], 'target':0}):
            with self.subTest(bad), self.assertRaises(ValueError): self.places.gather('cafe', visitor(3) if self.sit(visitor(3), 5, 'D') else '', '', 'open', 'find', [self.part()], [{**item, **bad}])

    def test_what_a_page_does_by_itself_does_not_keep_an_empty_chair(self):
        item = {'p':0, 'pool':[0, 1, 2, 3], 'target':2}
        code = self.open('find', items=[item] * 4, wait=True)['id']; self.join(B, code); self.join(C, code); self.places.round('cafe', A, '', 'start', code)
        # B has gone from the desk; their page still asks for the meaning of every question.
        for _ in range(3):
            if not self.look(B): break
            for who in (A, B, C): self.do(who, 'bring', ['零', '一', '二', '三'])
            self.do(A, 'choose', 2); self.do(C, 'choose', 2); self.now += 31
            for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'ABC'[seat])
            if self.look(A)['phase'] == 'talk': self.do(A); self.do(C); self.now += 31
            for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'ABC'[seat])
        self.assertEqual((self.look(B), [one['name'] for one in self.look(A)['players']]), (None, ['A', 'C']))

    def test_a_paragraph_is_mended_by_everyone(self):
        gaps = [{'i':0, 'word':'struck'}, {'i':1, 'word':'house'}, {'i':2, 'word':'tick'}, {'i':3, 'word':'listened'}]
        state = self.open('mend', items=[{'p':0, 'gaps':gaps}], wait=True); self.join(B, state['id']); self.places.round('cafe', A, '', 'start', state['id'])
        mine, his = self.look(A), self.look(B)
        self.assertEqual([gap['mine'] for gap in mine['gaps']], [True, False, True, False]); self.assertEqual(mine['sentences'][0], {'parts':['The old clock had not ', ' for years.']})
        for word in ('struck', 'listened'): self.assertNotIn(word, json.dumps([mine, his]))
        self.assertNotIn('struck', json.dumps(self.do(B, 'hear', 0)), 'only their own'); self.assertEqual(self.do(A, 'hear', 0)['gaps'][0]['say'], CLOCK[0])
        self.assertNotIn('struck', json.dumps(self.look(B))); self.assertEqual(self.do(A, 'hint', 0)['gaps'][0]['hint'], 's')
        near = self.do(A, 'fill', [0, 'struk'])['gaps'][0]; self.assertEqual((near['state'], near['last'], near['wrong']), ('open', 'near', 0)); self.assertNotIn('last', self.look(B)['gaps'][0])
        self.assertEqual(self.do(A, 'fill', [0, ' Struck '])['gaps'][0]['word'], 'struck'); self.assertEqual(self.look(B)['sentences'][0]['text'], CLOCK[0])
        for _ in range(3): state = self.do(A, 'fill', [2, 'zzzz'])
        self.assertEqual((state['gaps'][2]['state'], state['ready']), ('given', True)); self.do(A, 'fill', [1, 'house']); self.assertEqual(self.look(A)['gaps'][1]['state'], 'open')
        self.do(B); self.assertFalse(self.look(B)['ready'], 'one gives up a gap, not the paragraph'); self.do(B, 'fill', [1, 'house']); state = self.do(B, 'give', 3)
        self.assertEqual((state['phase'], state['points']), ('whole', 2)); self.assertEqual(self.all(A, B)['phase'], 'done')
        for bad in ([], [{'i':0, 'word':'absent'}], [{'i':0, 'word':'clock'}, {'i':0, 'word':'old'}], [{'i':9, 'word':'clock'}], [{'i':0, 'word':'loc'}], [3]):
            with self.subTest(bad), self.assertRaises(ValueError): self.places.gather('cafe', C, '', 'open', 'mend', [self.part()], [{'p':0, 'gaps':bad}])

    def test_a_word_in_quotation_marks_can_be_a_gap(self):
        said = 'She said \'purpose\' and not ‘porpoise’, but it was the dog\'s.'; self.lesson = {'title':'T', 'text':said + ' Nobody knew.'}
        for word in ('purpose', 'porpoise', 'dog'):
            if word == 'dog':
                with self.assertRaises(ValueError): self.open('mend', [self.part([said])], [{'p':0, 'gaps':[{'i':0, 'word':word}]}])
            else:
                state = self.open('mend', [self.part([said])], [{'p':0, 'gaps':[{'i':0, 'word':word}]}]); self.assertNotIn(word, state['sentences'][0]['parts'][0]); self.places.round('cafe', A, '', 'quit', state['id'])

    def test_the_gaps_of_whoever_goes_are_left_to_the_others(self):
        gaps = [{'i':i, 'word':word} for i, word in enumerate(('clock', 'house', 'night'))]
        state = self.open('mend', items=[{'p':0, 'gaps':gaps}], wait=True); self.join(B, state['id']); self.places.round('cafe', A, '', 'start', state['id'])
        self.do(B, 'fill', [1, 'house']); self.assertTrue(self.look(B)['ready']); self.places.leave('cafe', A)
        state = self.look(B); self.assertEqual((state['phase'], state['ready'], [gap['mine'] for gap in state['gaps']]), ('mend', False, [True, True, True]))

    def order(self): return self.open('order', [self.part(TALE, 5)], [{'p':0, 'first':0, 'links':[[0, 2], [0, 3], [0, 4]]}], wait=True)

    def place(self, *who):
        """Everyone puts their own sentences where they belong."""
        for to, text in enumerate(TALE):
            for one in who:
                state = self.look(one); card = next(card for card in state['queue'] if card['text'] == text)
                if card['mine']: self.do(one, 'move', [card['card'], to])

    def test_a_story_is_put_in_order_together(self):
        code = self.order()['id']; self.join(B, code); self.places.round('cafe', A, '', 'start', code); state = self.look(A)
        self.assertEqual(sum(card['mine'] for card in state['queue']), 2); self.assertNotEqual([card['text'] for card in state['queue']], TALE)
        for hidden in ('answer', 'right'): self.assertNotIn(hidden, state)
        self.assertTrue(all(card['link'] is None for card in state['queue']))
        theirs = next(card for card in state['queue'] if not card['mine']); before = [card['card'] for card in state['queue']]
        self.do(A, 'move', [theirs['card'], 0 if before[0] != theirs['card'] else 3]); self.assertEqual([card['card'] for card in self.look(A)['queue']], before, 'not one\'s own to move')
        self.do(A); own = next(card for card in state['queue'] if card['mine']); self.assertTrue(self.look(A)['ready'])
        self.do(A, 'move', [own['card'], 0 if before[0] != own['card'] else 3]); self.assertFalse(self.look(A)['ready'], 'another order is agreed to anew')
        self.do(A, 'move', [own['card'], before.index(own['card'])])
        state = self.all(A, B); self.assertEqual((state['phase'], state['tries']), ('order', 1)); self.assertEqual({card['text']:card['link'] for card in state['queue']}, dict(zip(TALE, [None, [0, 2], [0, 3], [0, 4]])))
        self.place(A, B); self.place(A, B); state = self.all(A, B); self.assertEqual((state['phase'], state['right'], state['points']), ('seen', True, 1))
        self.assertEqual(self.all(A, B)['phase'], 'done')

    def test_another_order_may_make_sense_too(self):
        code = self.order()['id']; self.join(B, code); self.places.round('cafe', A, '', 'start', code)
        self.all(A, B); state = self.all(A, B); self.assertEqual((state['phase'], state['right']), ('seen', False))
        texts = {card['card']:card['text'] for card in state['queue']}; self.assertEqual([texts[card] for card in state['answer']], TALE)
        state = self.do(A, 'fine'); self.assertEqual((state['fine'], state['agreed'], state['points']), (1, True, 0)); self.assertEqual(self.do(A, 'fine')['fine'], 0)

    def test_the_cards_of_whoever_goes_are_left_to_the_others(self):
        code = self.order()['id']; self.join(B, code); self.places.round('cafe', A, '', 'start', code); self.places.leave('cafe', B)
        self.assertTrue(all(card['mine'] for card in self.look(A)['queue']))
        for bad in ({'first':1}, {'first':None}, {'links':[]}, {'links':[[0, 2], [0, 3], [4, 4]]}, {'links':[[0, 2], [0, 3], [0, 999]]}):
            with self.subTest(bad), self.assertRaises(ValueError): self.places.gather('cafe', C, '', 'open', 'order', [self.part(TALE, 5)], [{'p':0, 'first':0, 'links':[[0, 2], [0, 3], [0, 4]], **bad}])

    def test_a_lobby_nobody_begins_is_put_away(self):
        self.order()
        for _ in range(11):
            self.now += 60
            for seat, who in enumerate((A, B, C)): seen = self.sit(who, seat, 'ABC'[seat])
        self.assertEqual((self.look(A), seen['rounds']), (None, []))


class HttpTests(HttpTestCase):
    def post(self, who, route, **body):
        response, text = self.request('POST', f'/api/places/cafe/{route}', {'visitor':who, **body}, {'Content-Type':'application/json'})
        return response.status, json.loads(text)

    def test_a_table_over_the_wire(self):
        book, _ = self.library.publish(workbook('The clock', ' '.join(CLOCK * 6)))
        part = {'bookId':book, 'section':'all', 'numbers':[0, 1, 2, 3, 4], 'sentences':CLOCK}
        self.assertEqual(self.post(A, 'gather', action='open', kind='desk', passages=[part])[0], 409)
        for seat, who in enumerate((A, B)): self.assertEqual(self.post(who, 'sync', seat=seat, name='AB'[seat], look=LOOK)[0], 200)
        status, opened = self.post(A, 'gather', action='open', kind='desk', passages=[part]); self.assertEqual((status, opened['round']['phase']), (200, 'read'))
        code = opened['round']['id']; self.assertEqual(self.post(B, 'gather', action='join', round=code)[0], 200)
        status, state = self.post(A, 'round', action='act', round=code, step=opened['round']['step'], do='at', value=3); self.assertEqual((status, state['round']['players'][0]['at']), (200, 3))
        for body in ({'action':'act', 'round':code, 'step':state['round']['step'], 'do':'at', 'value':{}}, {'action':'dance'}, {'action':[]}, {'action':'act', 'round':[]}): self.assertEqual(self.post(A, 'round', **body)[0], 400, body)
        self.assertEqual(self.post(C, 'round', action='look')[0], 409)
        response, _ = self.request('POST', '/api/places/cafe/gather', {'visitor':A}, {'Content-Type':'application/json', 'Origin':'https://elsewhere.example'}); self.assertEqual(response.status, 403)
        with patch.object(server_module, 'request_limiter', server_module.RequestLimiter(0)): self.assertEqual(self.post(A, 'gather', action='open')[0], 429)


if __name__ == '__main__': unittest.main()
