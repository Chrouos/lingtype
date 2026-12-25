import contextlib
import io
import json
import threading
import unittest
from unittest.mock import patch

import server as server_module
import relay
from places import HEARING, MAX_ROOMS, PUBLIC, SIGHT, WORLD, PlaceError, Places, SEATS_PER_ADDRESS
from server import RequestLimiter
from test_shared_reading import A, B, C, HttpTestCase, workbook


ROOM, LOOK, BOOK = 'abcd1234', '012345', 'e' * 32


def visitor(number):
    return f'{number:032x}'


class PlacesTests(unittest.TestCase):
    def test_a_relay_from_the_last_line_of_a_section_begins_a_little_before(self):
        book = {'lesson':{'sections':[{'text':'It was a cold day. Nobody went out.\n\nThe wind was loud.\n\nλόγος μόνο.\n\nThen it stopped.'}]}}
        self.assertEqual(relay.passage(book, '0:3'), (['The wind was loud.', 'Then it stopped.'], 0))
        self.assertEqual(relay.passage(book, '0:2')[0], ['The wind was loud.', 'Then it stopped.'])
        self.assertEqual(relay.passage(book, '0:1')[0], ['The wind was loud.', 'Then it stopped.'])
        self.assertEqual(relay.passage(book, '0:0')[0][0], 'It was a cold day.')
        self.assertEqual(relay.passage({'lesson':{'text':'Only one line here.'}}, 'all:0')[0], ['Only one line here.'])

    def setUp(self):
        self.now, self.homes = 1000, set()
        self.places = Places({BOOK:'A story'}.get, clock=lambda: self.now, homes=lambda code: code in self.homes)

    def sit(self, who, seat, place='library', room='', name='R', **more):
        return self.places.sync(place, who, room, seat, name, LOOK, **more)

    def say(self, who, text, place='library', room='', kind='say', after=0):
        return self.places.say(place, who, room, kind, text, after)

    def seated(self, place='library', room=''):
        return [(p['seat'], p['name']) for p in self.places.sync(place, visitor(999), room, None, '', LOOK)['people']]

    def refused(self, status, action, *args, **more):
        with self.assertRaises(PlaceError) as caught: action(*args, **more)
        self.assertEqual(caught.exception.status, status)

    def test_a_story_has_a_title_and_nothing_is_told_of_a_private_book(self):
        self.sit(A, 0, book_id='story-coffee', at=1, of=3, line='all:2:3')
        self.sit(B, 1, book_id='f' * 32, at=1, of=3, line='2:7:80')
        self.sit(C, 2, book_id=BOOK, at=1, of=3, line='2:7:80')
        seen = [(p['bookId'], p['title'], p['line']) for p in self.places.sync('library', visitor(999), '', None, '', LOOK)['people']]
        self.assertEqual(seen, [('story-coffee', 'At the coffee shop', 'all:2:3'), (None, '', ''), (BOOK, 'A story', '2:7:80')])

    def test_a_game_on_a_table_of_the_pavilion_is_seen_by_those_about(self):
        asked = []
        def boards(who, code):
            asked.append((who, code))
            return {'code':code, 'game':'chess', 'phase':'open'} if code == ROOM else None
        self.places.boards = boards
        def seen(): return [p.get('board') for p in self.places.sync('pavilion', C, '', None, '', LOOK)['people']]
        self.sit(A, 4, 'pavilion', board=ROOM)
        self.assertEqual((seen(), self.places.across(A), self.places.across(C)), ([{'code':ROOM, 'game':'chess', 'phase':'open'}], '', ''))
        self.sit(B, 5, 'pavilion', board='town')
        self.assertEqual([one['phase'] for one in seen()], ['open', 'town'])
        self.assertEqual((self.places.across(A), self.places.across(B)), (B, A))
        # From the street too; and nobody is across a table of the next pair.
        passer = self.places.sync('town', C, '', None, 'C', LOOK, x=0, z=0)
        self.assertEqual(passer['around'], [])
        self.sit(A, 4, 'pavilion', board=ROOM, x=10, z=0)
        self.assertEqual(self.places.sync('town', C, '', None, 'C', LOOK, x=0, z=0)['around'][0]['board']['code'], ROOM)
        self.sit(B, 6, 'pavilion')
        self.assertEqual((self.places.across(A), seen()[1]), ('', None))
        # Elsewhere there are no such tables, and a private room is nobody's business.
        asked.clear()
        self.sit(A, 4, board=ROOM)
        self.sit(B, 5, 'pavilion', ROOM, board=ROOM)
        self.assertEqual((asked, self.places.across(A), self.places.across(B)), ([], '', ''))
        for wrong in (None, 5, 'x', 'A' * 8, 'towns'):
            with self.assertRaises(ValueError): self.sit(A, 4, 'pavilion', board=wrong)

    def test_seated_readers_see_each_other_and_what_they_read(self):
        ann = self.sit(A, 2, name=' Ann ', book_id=BOOK, typing=True, at=3, of=12, status='tea', note='  so\n funny ')
        bob = self.sit(B, 0, name='', book_id='f' * 32)
        self.assertEqual((ann['seat'], ann['taken'], bob['seat']), (2, False, 0))
        self.assertEqual(bob['people'], [
            {'id':bob['you'], 'seat':0, 'name':'匿名讀者', 'look':LOOK, 'bookId':None, 'title':'', 'typing':False, 'at':0, 'of':0, 'line':'', 'status':'', 'note':'', 'to':'', 'invite':'', 'task':'', 'mood':'', 'level':0, 'minutes':0},
            {'id':ann['you'], 'seat':2, 'name':'Ann', 'look':LOOK, 'bookId':BOOK, 'title':'A story', 'typing':True, 'at':3, 'of':12, 'line':'', 'status':'tea', 'note':'so funny', 'to':'', 'invite':'', 'task':'', 'mood':'', 'level':0, 'minutes':0}])
        self.assertNotEqual(ann['you'], bob['you'])
        for who in (A, B): self.assertNotIn(who, json.dumps(bob))
        self.assertEqual(self.places.counts(), {'places':{**dict.fromkeys(PUBLIC, 0), 'library':2}})

    def test_a_visitor_holds_one_seat_and_a_taken_one_is_refused(self):
        self.sit(A, 0, name='A')
        self.sit(B, 1, name='B')
        kept = self.sit(A, 1, name='A')
        self.assertEqual((kept['seat'], kept['taken']), (0, True))
        moved = self.sit(A, 3, name='A')
        self.assertEqual((moved['seat'], moved['taken'], moved['you']), (3, False, kept['you']))
        self.assertEqual(self.seated(), [(1, 'B'), (3, 'A')])
        elsewhere = self.sit(A, 0, 'cafe', ROOM, 'A')
        self.assertNotEqual(elsewhere['you'], moved['you'], 'nobody is followed between rooms')
        self.assertEqual((self.seated(), self.seated('cafe', ROOM)), ([(1, 'B')], [(0, 'A')]))
        away = self.sit(A, 1, name='A')
        self.assertEqual((away['you'], away['seat'], away['taken']), (None, None, True))
        self.assertEqual(self.seated('cafe', ROOM), [(0, 'A')], 'a taken seat costs nobody the one they had')
        watching = self.sit(A, None)
        self.assertEqual((watching['you'], watching['seat'], len(watching['people'])), (None, None, 1))
        self.assertEqual(self.seated('cafe', ROOM), [])

    def test_one_seat_goes_to_one_of_many_at_once(self):
        barrier, results = threading.Barrier(16), []
        def sit(who):
            barrier.wait()
            results.append(self.sit(visitor(who), 4))
        threads = [threading.Thread(target=sit, args=(who,)) for who in range(16)]
        for thread in threads: thread.start()
        for thread in threads: thread.join()
        self.assertEqual(sorted(result['taken'] for result in results), [False] + [True] * 15)
        self.assertEqual(len(self.seated()), 1)

    def test_moving_about_from_many_threads_leaves_one_seat_each(self):
        errors = []
        def wander(who):
            try:
                for step in range(60):
                    self.sit(visitor(who), (who + step) % 6, ('library', 'cafe')[step % 2], name=str(who))
                    if step % 7 == 0: self.places.leave('library', visitor(who))
            except Exception as error: errors.append(error)
        threads = [threading.Thread(target=wander, args=(who,)) for who in range(8)]
        for thread in threads: thread.start()
        for thread in threads: thread.join()
        self.assertEqual(errors, [])
        people = self.seated() + self.seated('cafe')
        self.assertEqual(len({name for _, name in people}), len(people))

    def test_a_seat_waits_longer_than_a_place_on_the_road(self):
        # A page left in the background is let speak about once a minute.
        self.places.sync('town', C, '', None, 'C', LOOK, x=0, z=0)
        self.sit(A, 0, name='A')
        self.now += 74
        self.sit(B, 1, name='B')
        self.assertIn(C, self.places.sitters)
        self.now += 1
        self.assertEqual(self.seated(), [(0, 'A'), (1, 'B')])
        self.assertNotIn(C, self.places.sitters)
        self.now += 124
        self.assertEqual(self.seated(), [(0, 'A'), (1, 'B')])
        self.say(A, 'Still here')
        self.now += 1
        self.assertEqual(self.seated(), [(1, 'B')])
        self.assertEqual(self.places.counts()['places']['library'], 1)
        self.assertFalse(self.sit(C, 0)['taken'])

    def test_everybody_hears_what_is_said_to_the_world(self):
        ann = self.sit(A, 0, name='Ann', address='a')['you']; self.sit(B, 1, 'cafe', name='Bob', address='b')
        def call(who, text, place='library', **more): return self.places.say(place, who, '', 'world', text, **more)
        call(A, ' Hello all '); heard = self.sit(B, 1, 'cafe', name='Bob', address='b')
        self.assertEqual([(m['name'], m['kind'], m['text']) for m in heard['wide']], [('Ann', 'world', 'Hello all')]); self.assertEqual(heard['messages'], [])
        last = heard['wide'][0]['n']; self.assertEqual(self.sit(B, 1, 'cafe', name='Bob', address='b', wide=last)['wide'], [])
        # It takes a pause, also under another name at the same address, while speaking to those near does not.
        self.now += 5
        with self.assertRaises(PlaceError) as fast: call(A, 'again')
        self.assertEqual(fast.exception.status, 429); self.say(A, 'near')
        self.sit(C, 2, name='Cid', address='b'); call(B, 'one', 'cafe')
        self.now += 1
        with self.assertRaises(PlaceError): call(C, 'two')
        self.now += 1; call(C, 'two'); self.now += 10; call(A, 'again')
        # Whoever only looks on, or is in a private room, neither hears nor speaks.
        self.assertNotIn('wide', self.sit(visitor(9), None)); self.homes.add(ROOM); self.assertNotIn('wide', self.sit(visitor(8), 0, 'home', ROOM))
        with self.assertRaises(PlaceError): self.places.say('home', visitor(8), ROOM, 'world', 'hi')
        with self.assertRaises(ValueError): self.sit(A, 0, wide=-1)
        with self.assertRaises(ValueError): call(A, '')
        self.now += 700; self.assertEqual(self.sit(A, 0, name='Ann')['wide'], [])

    def test_whoever_spoke_to_the_world_can_be_objected_to_from_anywhere_and_after_leaving(self):
        ann = self.sit(A, 0, name='Ann', address='a')['you']; self.sit(B, 1, 'cafe', address='b', x=0, z=0); self.sit(C, 1, 'beach', address='c', x=500, z=500)
        self.places.say('library', A, '', 'world', 'something bad'); self.places.leave('library', A)
        self.assertEqual(self.places.report('cafe', B, '', ann, 'b'), (ann, 'Ann：something bad'))
        self.assertEqual(len(self.sit(C, 1, 'beach', address='c', x=500, z=500)['wide']), 1); self.places.report('beach', C, '', ann, 'c')
        self.assertEqual(self.sit(C, 1, 'beach', address='c', x=500, z=500)['wide'], []); self.now += 20; self.sit(A, 0, name='Ann')
        with self.assertRaises(PlaceError) as muted: self.places.say('library', A, '', 'world', 'more')
        self.assertEqual(muted.exception.status, 403)

    def test_a_new_level_is_told_to_everybody_but_not_again_and_again(self):
        self.sit(A, 0, name='Ann', level=4); self.assertEqual(self.sit(B, 1, 'cafe')['wide'], [])
        for level in (5, 4, 5, 6): self.sit(A, 0, name='Ann', level=level)
        self.assertEqual([(m['name'], m['kind'], m['text']) for m in self.sit(B, 1, 'cafe')['wide']], [('Ann', 'level', '5')])
        self.now += 60; self.sit(A, 0, name='Ann', level=7); self.assertEqual(len(self.sit(B, 1, 'cafe')['wide']), 2)

    def test_a_level_is_shown_to_others(self):
        self.sit(A, 0, name='Ann', level=7)
        self.assertEqual([p['level'] for p in self.sit(B, 1, name='Bob')['people']], [7, 0])
        for wrong in (-1, 1000, '7', True):
            with self.assertRaises(ValueError): self.sit(A, 0, level=wrong)

    def test_encouragement_is_kept_until_the_page_has_fetched_it(self):
        bob = self.sit(B, 1, name='Bob')['you']
        def ann(**more): return self.sit(A, 0, name='Ann', **more)
        # Said for some seconds with every request, it is one cheer; the page in the background asks much later.
        ann(status='cheer', to=bob); self.now += 4; ann(status='cheer', to=bob); ann(status='tea', to=bob); self.now += 3; ann()
        self.sit(C, 2, name='Cid', status='heart', to=bob); self.now += 60
        gifts = self.sit(B, 1, name='Bob')['gifts']
        self.assertEqual([(g['name'], g['kind']) for g in gifts], [('Ann', 'cheer'), ('Ann', 'tea'), ('Cid', 'heart')])
        self.assertEqual(self.sit(B, 1, name='Bob')['gifts'], gifts)  # an answer that got lost
        self.assertEqual(self.sit(B, 1, name='Bob', got=gifts[1]['n'])['gifts'], gifts[2:])
        self.assertEqual(self.sit(B, 1, name='Bob', got=gifts[2]['n'])['gifts'], [])
        ann(status='cheer', to=bob)
        again = self.sit(B, 1, name='Bob', got=gifts[2]['n'])['gifts']
        self.assertEqual(len(again), 1); self.assertGreater(again[0]['n'], gifts[2]['n'])
        # Others are not told, a wave is no gift, and nobody gives to themselves or into another room.
        self.assertEqual(ann(status='wave', to=bob)['gifts'], [])
        self.assertEqual(self.sit(B, 1, name='Bob', got=again[0]['n'], status='tea', to=bob)['gifts'], [])
        self.homes.add('abcd1234'); self.sit(visitor(9), 0, 'home', 'abcd1234', status='cheer', to=bob)
        self.assertEqual(self.sit(B, 1, name='Bob', got=again[0]['n'])['gifts'], [])
        with self.assertRaises(ValueError): self.sit(B, 1, got=-1)

    def test_what_somebody_is_at_is_shown_with_how_long(self):
        def ann(**more): return next(p for p in self.sit(A, 0, name='Ann', **more)['people'] if p['name'] == 'Ann')
        self.assertEqual([ann(task='work', mood='tired')[k] for k in ('task', 'mood', 'minutes')], ['work', 'tired', 0])
        for _ in range(4):
            self.now += 60
            ann(task='work', mood='proud')
        self.assertEqual([ann(task='work')[k] for k in ('mood', 'minutes')], ['', 4])
        self.assertEqual(ann(task='draw')['minutes'], 0)
        self.assertEqual(ann()['task'], '')
        for wrong in ({'task':'sleep'}, {'mood':'<b>'}, {'task':['work']}, {'mood':1}):
            with self.assertRaises(ValueError): self.sit(A, 0, **wrong)

    def test_messages_arrive_after_the_last_one_seen(self):
        you = self.sit(A, 0, name='Ann')['you']
        first = self.say(A, ' Hi\nthere\x07! ')
        message = first['messages'][0]
        self.assertEqual(message, {'n':first['last'], 'id':you, 'name':'Ann', 'kind':'say', 'text':'Hi there !'})
        self.now += 1.5
        second = self.say(A, 'tea', kind='emote', after=first['last'])
        self.assertEqual([(m['kind'], m['text']) for m in second['messages']], [('emote', 'tea')])
        self.assertGreater(second['last'], first['last'])
        self.assertEqual(self.sit(B, 1, after=second['last'])['messages'], [])
        self.assertEqual(len(self.sit(B, 1, after=second['last'] + 1)['messages']), 2, 'a number from before a restart')

    def test_numbers_continue_after_a_restart(self):
        self.sit(A, 0)
        seen = self.say(A, 'Before')['last']
        with patch('places.time.time', return_value=seen / 1000 + 5):
            self.places = Places({}.get, clock=lambda: self.now)
            self.sit(B, 0)
            self.say(B, 'After')
            self.assertEqual([m['text'] for m in self.sit(A, 1, after=seen)['messages']], ['After'])

    def test_only_the_last_fifty_messages_of_ten_minutes_are_kept(self):
        for number in range(55):
            self.sit(A, 0)
            self.say(A, str(number))
            self.now += 2
        texts = [m['text'] for m in self.sit(A, 0)['messages']]
        self.assertEqual(texts, [str(number) for number in range(5, 55)])
        self.now += 598 - 2 * 10
        self.assertEqual([m['text'] for m in self.sit(A, 0)['messages']], [str(number) for number in range(45, 55)])
        self.now += 20
        state = self.sit(A, 0)
        self.assertEqual(state['messages'], [])

    def test_speaking_needs_a_seat_in_that_room_and_a_pause(self):
        self.refused(409, self.say, A, 'Hi')
        self.sit(A, 0, 'cafe', ROOM)
        for place, room in (('library', ''), ('cafe', ''), ('cafe', 'other123'), ('beach', ROOM)): self.refused(409, self.say, A, 'Hi', place, room)
        self.say(A, 'Hi', 'cafe', ROOM)
        self.now += 1.4
        self.refused(429, self.say, A, 'Hi', 'cafe', ROOM)
        self.sit(A, None)
        self.sit(A, 0)
        self.refused(429, self.say, A, 'standing up does not shorten the pause')
        self.sit(B, 1)
        self.say(B, 'Others may speak')
        self.now += .2
        self.say(A, 'Hi')

    def test_goodbye_is_repeatable_and_frees_only_that_place(self):
        self.sit(A, 0, name='A')
        self.sit(A, 0, 'cafe', name='A')
        self.assertEqual(self.places.leave('library', A), {'left':True})
        self.assertEqual(self.seated('cafe'), [(0, 'A')], 'a late goodbye does not take the new seat')
        for _ in range(2): self.assertEqual(self.places.leave('cafe', A), {'left':True})
        self.assertEqual(self.seated('cafe'), [])

    def test_invalid_requests_are_rejected(self):
        self.sit(A, 0)
        sync = dict(place='library', visitor=A, room='', seat=0, name='', look=LOOK, book_id=None, typing=False, after=0)
        for change in ({'visitor':'bad'}, {'visitor':None}, {'room':'ABCD1234'}, {'room':'abc'}, {'room':None}, {'seat':10}, {'seat':-1}, {'seat':True}, {'seat':1.0},
                       {'name':'x' * 41}, {'name':None}, {'look':'01234'}, {'look':'01234z'}, {'look':None}, {'book_id':5}, {'typing':1}, {'at':-1}, {'at':2, 'of':1}, {'of':True}, {'of':10 ** 9}, {'status':'fly'}, {'note':'x' * 61}, {'note':None}, {'to':'a'}, {'to':None}, {'line':'3'}, {'line':'3:x:9'}, {'line':None}, {'status':None, 'at':'1'}, {'after':-1}, {'after':'0'}, {'after':True}):
            with self.subTest(change=change), self.assertRaises(ValueError) as caught: self.places.sync(**{**sync, **change})
            self.assertNotIsInstance(caught.exception, PlaceError)
        for kind, text in (('say', ''), ('say', ' \n '), ('say', 'x' * 121), ('say', None), ('emote', 'fly'), ('emote', []), ('shout', 'Hi'), (None, 'Hi')):
            with self.subTest(kind=kind, text=text), self.assertRaises(ValueError): self.say(A, text, kind=kind)
        self.say(A, 'x' * 120)

    def test_text_that_would_break_the_page_for_others_is_cleaned(self):
        self.sit(A, 0, name='A\ud800\u202eB')
        state = self.say(A, 'x\u2028y\udfff')
        json.dumps(state, ensure_ascii=False).encode('utf-8')
        self.assertEqual((state['people'][0]['name'], state['messages'][0]['text']), ('A  B', 'x y'))

    def test_rooms_are_limited_and_empty_ones_dropped(self):
        for number in range(MAX_ROOMS - len(WORLD)): self.sit(visitor(number), 0, 'bookstore', f'{number:08d}')
        self.sit(A, 0)
        self.refused(503, self.sit, A, 0, 'bookstore', 'onemore1')
        self.assertEqual(self.seated(), [(0, 'R')], 'a refused move keeps the seat')
        self.say(visitor(0), 'Remember me', 'bookstore', '00000000')
        self.places.leave('bookstore', visitor(0))
        self.refused(503, self.sit, A, 0, 'bookstore', 'onemore1')
        self.places.leave('bookstore', visitor(1))
        self.sit(A, 0, 'bookstore', 'onemore1')
        self.assertEqual(len(self.sit(B, None, 'bookstore', '00000000')['messages']), 1)

    def test_one_address_cannot_take_every_seat(self):
        for number in range(SEATS_PER_ADDRESS): self.sit(visitor(number), number % 10, PUBLIC[number // 10], address='1.1.1.1')
        self.refused(429, self.sit, A, 9, 'stars', address='1.1.1.1')
        self.sit(visitor(0), 8, 'stars', address='1.1.1.1')
        self.sit(A, 9, 'stars', address='2.2.2.2')
        self.walk(B, 0, 0, address='1.1.1.1')
        self.refused(429, self.sit, B, 7, 'stars', address='1.1.1.1')

    def test_words_two_addresses_object_to_are_put_away(self):
        person = self.sit(A, 0, name='Rude', note='bad words')['you']
        for who, seat in ((B, 1), (visitor(1), 2), (visitor(2), 3)): self.sit(who, seat)
        self.assertEqual(self.places.report('library', B, '', person, '1.1.1.1'), (person, 'Rude：bad words'))
        self.places.report('library', visitor(1), '', person, '1.1.1.1')
        self.assertEqual(self.sit(A, 0, name='Rude', note='bad words')['people'][0]['note'], 'bad words', 'one address is not enough')
        self.places.report('library', visitor(2), '', person, '2.2.2.2')
        shown = self.sit(B, 1)['people'][0]
        self.assertEqual((shown['name'], shown['note']), ('匿名讀者', ''))
        self.places.leave('library', A)
        again = self.sit(A, 0, 'cafe', name='Rude', note='again')['people'][0]
        self.assertEqual((again['name'], again['note']), ('匿名讀者', ''), 'moving does not bring them back')
        self.now += 3601
        self.assertEqual(self.sit(A, 0, name='Rude', note='sorry')['people'][0]['note'], 'sorry')
        with self.assertRaises(ValueError): self.places.report('library', A, '', self.sit(A, 0)['you'])
        self.refused(404, self.places.report, 'library', B, '', 'f' * 16)

    def test_after_a_hush_two_addresses_have_to_object_again(self):
        def report(who, address, place='library', room=''): self.places.report(place, who, room, self.places.sitters[A].id, address)
        def everyone(place='library', room=''):
            for seat, who in enumerate((A, B, C)): self.sit(who, seat, place, room, name='Rude')
        everyone(); report(B, '1.1.1.1'); report(C, '2.2.2.2'); self.assertIn(A, self.places.muted)
        report(B, '3.3.3.3')  # Nothing of theirs is shown now, so this does not count later.
        self.now += 3601
        everyone(); report(B, '1.1.1.1')
        self.assertNotIn(A, self.places.muted)
        # The same holds when the hush came in a private room and the first objection from outside.
        everyone('cafe', ROOM); report(B, '1.1.1.1', 'cafe', ROOM); report(C, '2.2.2.2', 'cafe', ROOM)
        self.assertIn(A, self.places.muted)
        self.assertEqual(self.places.known[A][1], set())

    def walk(self, who, x, z, **more):
        return self.places.sync('town', who, '', None, more.pop('name', 'W'), LOOK, x=x, z=z, **more)

    def test_walkers_see_each_other_as_far_as_the_eye_reaches(self):
        ann = self.walk(A, 0, 0, name='Ann', turn=1.5, pet='shiba')
        bob = self.walk(B, 30, 40, name='Bob')
        self.assertEqual((ann['people'], ann['around'], ann['seat']), ([], [], None))
        seen = bob['around'][0]
        self.assertEqual({key:seen[key] for key in ('id', 'name', 'place', 'seat', 'x', 'z', 'turn', 'pet')}, {'id':ann['you'], 'name':'Ann', 'place':'town', 'seat':None, 'x':0, 'z':0, 'turn':1.5, 'pet':'shiba'})
        self.assertNotIn(A, json.dumps(bob))
        self.assertEqual(self.walk(B, SIGHT + 1, 0)['around'], [])
        counted = self.places.counts()
        self.assertEqual(counted['places'], dict.fromkeys(PUBLIC, 0), 'nobody on the road holds a seat')
        self.walk(A, 5, 0, near='cafe')
        self.walk(B, 5, 0, near='nowhere')
        self.assertEqual(self.places.counts(), {'places':{**dict.fromkeys(PUBLIC, 0), 'cafe':1}}, 'but whoever stands in a place counts there, and no position is told')

    def test_a_walker_sits_down_and_gets_up_as_the_same_person(self):
        walking = self.walk(A, 0, 0)['you']
        self.walk(B, 10, 0)
        sat = self.sit(A, 3, x=5, z=5)
        self.assertEqual((sat['you'], sat['seat'], [p['name'] for p in sat['around']]), (walking, 3, ['W']))
        seen = self.walk(B, 10, 0)['around']
        self.assertEqual([(p['id'], p['place'], p['seat']) for p in seen], [(walking, 'library', 3)])
        self.assertEqual(self.walk(A, 6, 6)['you'], walking)
        self.assertEqual(self.seated(), [])
        self.homes.add(ROOM)
        self.assertNotEqual(self.sit(A, 0, 'home', ROOM)['you'], walking, 'nobody is followed into a home')

    def test_talk_is_heard_nearby_across_seats_and_streets(self):
        self.walk(A, 0, 0, name='Ann'); self.sit(B, 0, x=20, z=0); self.walk(C, HEARING + 1, 0)
        self.assertEqual([m['text'] for m in self.say(A, 'Hi', 'town')['messages']], ['Hi'])
        self.assertEqual([m['text'] for m in self.sit(B, 0, x=20, z=0)['messages']], ['Hi'])
        far = self.walk(C, HEARING + 1, 0)
        self.assertEqual(far['messages'], [])
        self.now += 2
        answer = self.say(B, 'Hello')
        heard = self.walk(A, 0, 0, after=answer['last'] - 1)
        self.assertEqual([m['text'] for m in heard['messages']], ['Hello'])

    def test_what_was_said_goes_into_a_report_and_is_put_away(self):
        person = self.walk(A, 0, 0, name='Rude')['you']
        self.walk(B, 5, 0); self.sit(C, 0, x=9, z=0)
        self.say(A, 'bad words', 'town')
        self.assertEqual(self.places.report('town', B, '', person, '1.1.1.1')[1], 'Rude：bad words')
        self.places.report('library', C, '', person, '2.2.2.2')
        self.assertEqual(self.walk(B, 5, 0)['messages'], [])
        self.now += 2
        self.refused(403, self.say, A, 'again', 'town')

    def test_only_somebody_there_can_object_and_only_to_what_reached_them(self):
        person = self.walk(A, 0, 0, name='Ann')['you']
        self.say(A, 'over here', 'town')
        self.refused(409, self.places.report, 'town', visitor(1), '', person, '1.1.1.1')
        self.walk(B, SIGHT + 1, 0)
        self.refused(409, self.places.report, 'cafe', B, '', person, '1.1.1.1')
        # In sight, but too far off to have heard it.
        self.walk(C, HEARING + 5, 0)
        self.assertEqual(self.places.report('town', C, '', person, '1.1.1.1')[1], 'Ann：')
        # Words said out of reach are not handed on, even once the two have met.
        self.walk(A, SIGHT, 0, name='Ann')
        self.assertEqual(self.places.report('town', B, '', person, '1.1.1.1')[1], 'Ann：')
        self.walk(C, 5, 0)
        self.assertEqual(self.places.report('town', C, '', person, '1.1.1.1')[1], 'Ann：over here')

    def test_a_book_is_only_split_for_somebody_with_a_seat(self):
        read = []
        self.places.books = lambda book: read.append(book)
        self.refused(409, self.places.relay, 'library', A, '', 'open', BOOK)
        self.walk(A, 0, 0)
        self.refused(409, self.places.relay, 'town', A, '', 'open', BOOK)
        self.assertEqual(read, [])

    def test_getting_up_does_not_clear_objections(self):
        person = self.walk(A, 0, 0, name='Rude')['you']
        self.walk(B, 5, 0)
        self.places.report('town', B, '', person, '1.1.1.1')
        self.sit(A, 0, name='Rude', x=0, z=0)
        self.places.report('town', B, '', person, '2.2.2.2')
        self.assertEqual(self.sit(A, 0, name='Rude', x=0, z=0)['people'][0]['name'], '匿名讀者')

    def test_going_home_for_a_moment_does_not_clear_objections(self):
        person = self.walk(A, 0, 0, name='Rude')['you']
        self.walk(B, 5, 0)
        self.places.report('town', B, '', person, '1.1.1.1')
        self.places.leave('town', A)
        self.assertEqual(self.walk(A, 0, 0, name='Rude')['you'], person, 'a hush still holds')
        self.places.report('town', B, '', person, '2.2.2.2')
        self.assertEqual(self.sit(A, 0, name='Rude', x=0, z=0)['people'][0]['name'], '匿名讀者')
        self.places.leave('library', A)
        self.now += 3601
        self.assertNotEqual(self.walk(A, 0, 0)['you'], person, 'after an hour nobody is known any more')

    def play(self, who, action='look', **more):
        return self.places.relay('cafe', who, '', action, **more)['relay']

    def test_a_relay_goes_round_sentence_by_sentence(self):
        text = 'One came. Two went. Three stayed.\n\n' + 'It rained all day. ' * 12
        self.places.books = {BOOK:{'lesson':{'text':text}}}.get
        self.refused(409, self.play, A, 'open', book_id=BOOK)
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'cafe', name='ABC'[seat])
        self.refused(409, self.play, A, 'open', book_id='f' * 32)
        game = self.play(A, 'open', book_id=BOOK, spot='all:0')
        self.assertEqual((game['phase'], game['pieces'][:4], len(game['pieces'])), ('lobby', ['One came.', 'Two went.', 'Three stayed.', 'It rained all day.'], 8))
        self.refused(409, self.play, B, 'open', book_id=BOOK)
        self.assertEqual(self.play(A, 'start')['phase'], 'lobby', 'nobody plays alone')
        self.assertEqual(self.sit(B, 1, 'cafe', name='B')['relay']['id'], game['id'], 'everyone in the place hears of it')
        self.assertNotIn('relay', self.walk(visitor(3), 0, 0))
        self.play(B, 'join'); self.assertEqual(self.play(B, 'start')['phase'], 'lobby', 'whoever opened it starts it')
        self.assertEqual(self.play(A, 'start')['phase'], 'play')
        self.assertEqual(self.play(B, 'type', turn=0, typed=5)['typed'], 0, 'not their turn')
        self.assertEqual(self.play(A, 'type', turn=0, typed=5)['typed'], 5)
        self.assertEqual(self.play(A, 'type', turn=0, typed=3)['typed'], 5, 'late news changes nothing')
        after = self.play(A, 'type', turn=0, done=True)
        self.assertEqual((after['turn'], after['who'], [p['letters'] for p in after['players']]), (1, 1, [9, 0]))
        self.assertEqual(self.play(A, 'type', turn=0, done=True)['turn'], 1, 'twice is once')
        # Someone who has gone quiet is passed over, and the others go on with the same sentence.
        self.play(C, 'join'); self.play(B, 'type', turn=1, typed=2)
        self.now += 41
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'cafe', name='ABC'[seat])
        game = self.play(A)
        self.assertEqual((game['turn'], game['typed'], [p['name'] for p in game['players']], game['who']), (1, 0, ['A', 'B', 'C'], 2))
        self.play(C, 'type', turn=1, done=True); self.play(A, 'type', turn=2, done=True); self.now += 41
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'cafe', name='ABC'[seat])
        game = self.play(A)
        self.assertEqual(([p['name'] for p in game['players']], game['who']), (['A', 'C'], 1), 'the second time they are out')
        for turn in range(3, 8): game = self.play((C, A)[(turn - 3) % 2], 'type', turn=turn, done=True)
        self.assertEqual((game['phase'], game['seconds']), ('done', 82))
        # Another game goes on in the book, with whoever is still there.
        self.assertEqual((game['turn'], len(game['players'])), (8, 2))
        self.places.leave('cafe', A)
        self.assertEqual(self.play(C)['phase'], 'done', 'the result stays for a while')
        self.now += 91; self.sit(C, 2, 'cafe')
        self.assertIsNone(self.play(C))

    def test_somebody_on_foot_hears_of_a_relay_near_them(self):
        self.places.books = {BOOK:{'lesson':{'text':'Line one is here. Line two is here.'}}}.get
        self.sit(A, 0, 'cafe', name='Ann', x=308, z=136); self.play(A, 'open', book_id=BOOK)
        near, far = self.sit(B, None, 'town', x=300, z=140), self.sit(C, None, 'town', x=-300, z=-60)
        self.assertEqual(([(call['place'], call['name']) for call in near['calls']], far['calls']), ([('cafe', 'Ann')], []))

    def test_what_was_typed_counts_after_leaving(self):
        self.places.books = {BOOK:{'lesson':{'text':'Line one is here. Line two is here. Line three is here.'}}}.get
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'cafe', name='ABC'[seat])
        self.play(A, 'open', book_id=BOOK); self.play(B, 'join'); self.play(C, 'join'); self.play(A, 'start')
        self.play(A, 'type', turn=0, done=True); self.play(A, 'quit'); self.places.leave('cafe', A)
        game = self.play(B)
        self.assertEqual(([p['name'] for p in game['players']], [(p['name'], p['letters']) for p in game['gone']]), (['B', 'C'], [('A', 17)]))

    def test_the_next_relay_goes_on_from_the_last(self):
        self.places.books = {BOOK:{'lesson':{'text':' '.join(f'Line {chr(97 + n)} is here.' for n in range(20))}}}.get
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'cafe')
        def round(host):
            game = self.play(host, 'open', book_id=BOOK)
            if len(game['players']) < 2: self.play(B, 'join')
            self.play(host, 'start'); order = [host, B if host == A else A]
            for turn in range(8): self.play(order[turn % 2], 'type', turn=turn, done=True)
            return game['pieces'][0], len(game['players'])
        self.assertEqual([round(A), round(B)], [('Line a is here.', 1), ('Line i is here.', 2)])
        self.play(A, 'quit')
        game = self.play(B, 'open', book_id=BOOK)
        self.assertEqual((len(game['pieces']), len(game['players'])), (4, 1), 'whoever closed it is left alone')

    def test_after_the_end_of_a_section_games_go_on_from_its_start(self):
        text = ' '.join(f'Line {chr(97 + n)} is here.' for n in range(20))
        skip, first = 0, []
        for _ in range(6):
            pieces, skip = relay.passage({'lesson':{'text':text}}, 'all:0', skip)
            first.append(pieces[0][5]); skip += len(pieces)
        self.assertEqual(first, list('aiqaiq'))

    def test_a_turn_cannot_be_held(self):
        self.places.books = {BOOK:{'lesson':{'text':'And so it goes… on. Line two is here.'}}}.get
        def beat():
            for seat, who in enumerate((A, B)): self.sit(who, seat, 'cafe')
        beat(); self.play(A, 'open', book_id=BOOK); self.play(B, 'join'); self.play(A, 'start')
        self.assertEqual(self.play(A, 'type', turn=0, typed=22)['typed'], 0, 'longer than the sentence')
        self.assertEqual(self.play(A, 'type', turn=0, typed=21)['typed'], 21, 'an ellipsis is three dots')
        self.play(A, 'type', turn=0, done=True)
        started, typed = self.now, 0
        while self.play(B)['who'] == 1 and typed < 17:
            typed += 1; self.play(B, 'type', turn=1, typed=typed); self.now += 39; beat()
        self.assertEqual((self.play(A)['who'], self.now - started), (0, 312))
        self.assertEqual(self.play(A)['left'], 40)

    def test_whoever_comes_back_to_a_relay_starts_afresh(self):
        game = relay.Relay('T', ['One came.', 'Two went.'], A, 0)
        game.join(B, 0); game.start(A, 0); game.alive(40); game.alive(80); game.alive(120)
        self.assertEqual(game.players, [B], 'quiet twice in a row')
        game.join(A, 120); game.type(B, 0, 0, True, 121); game.alive(161)
        self.assertEqual((game.players, game.who), ([B, A], 0))

    def test_a_private_room_is_not_told_to_players_elsewhere(self):
        self.places.books = {BOOK:{'lesson':{'text':'Line one is here. Line two is here. Line three is here.'}}}.get
        for seat, who in enumerate((A, B, C)): self.sit(who, seat, 'cafe', name='ABC'[seat])
        self.play(A, 'open', book_id=BOOK); self.play(B, 'join'); self.play(C, 'join'); self.play(A, 'start')
        public = self.play(A, 'type', turn=0, done=True)['players'][0]
        self.sit(A, 0, 'cafe', ROOM, name='Secret')
        self.assertEqual(self.play(B)['gone'], [public])

    def test_leaving_a_relay_passes_the_turn(self):
        self.places.books = {BOOK:{'lesson':{'sections':[{'text':'No.'}, {'text':'First one here. Second one there. Third one gone.'}]}}}.get
        self.sit(A, 0, 'cafe', name='A'); self.sit(B, 1, 'cafe', name='B')
        self.assertEqual(self.play(A, 'open', book_id=BOOK, spot='1:0')['pieces'][0], 'First one here.')
        self.play(B, 'join'); self.play(A, 'start'); self.places.leave('cafe', A)
        game = self.play(B)
        self.assertEqual((game['who'], game['me'], [p['name'] for p in game['players']]), (0, 0, ['B']))
        self.play(B, 'quit'); self.assertIsNone(self.play(B))

    def test_every_turn_can_be_typed(self):
        text = '“I saw Mr. Holmes,” said J. Watson. “No. Never!” He met the née Adler in Phœnicia. The angle α was small. It was \ue000 large. All was well.'
        self.assertEqual(relay.passage({'lesson':{'text':text}}, 'all:0')[0], ['“I saw Mr. Holmes,” said J. Watson.', '“No. Never!”', 'He met the née Adler in Phoenicia.', 'All was well.'])

    def test_long_sentences_are_cut(self):
        pieces, _ = relay.passage({'lesson':{'text':'Once ' + 'upon a time, ' * 40 + 'it ended.'}}, 'all:0')
        self.assertTrue(all(0 < len(piece) <= relay.LONGEST for piece in pieces) and len(pieces) > 2, pieces)

    def test_an_invitation_names_a_book_and_a_page(self):
        ben = self.sit(B, 1)['you']; self.sit(C, 2)
        for invite in (f'{BOOK}:2:14', 'home:abcd2345', 'story-inner-voice:all:0'):
            with self.subTest(invite=invite):
                self.sit(A, 0, status='invite', to=ben, invite=invite)
                self.assertEqual(self.sit(B, 1)['people'][0]['invite'], invite)
                # The code of a living room opens it, so nobody else is told.
                self.assertEqual(self.sit(C, 2)['people'][0]['invite'], '')
        for bad in ('x', 'home:', 'home:ABCD2345', 'home:abcd2345x', f'{BOOK}:2', f'{BOOK}:2:<b>', 5):
            with self.subTest(bad=bad), self.assertRaises(ValueError): self.sit(A, 0, invite=bad)

    def test_a_position_must_be_in_the_world(self):
        for change in ({'x':None}, {'x':float('nan')}, {'x':10 ** 6}, {'x':True}, {'x':'1'}, {'turn':None}, {'pet':'dragon'}, {'pet':None}):
            with self.subTest(change=change), self.assertRaises(ValueError): self.places.sync(**{**dict(place='town', visitor=A, name='', look=LOOK, x=1, z=1), **change})
        with self.assertRaises(ValueError): self.places.sync('town', A, seat=1, look=LOOK, x=1, z=1)
        self.refused(404, self.places.sync, 'town', A, ROOM, look=LOOK, x=1, z=1)

    def test_home_is_only_open_under_the_code_of_a_home(self):
        self.homes.add(ROOM)
        self.sit(A, 0, 'home', ROOM, 'A')
        self.say(A, 'Welcome', 'home', ROOM)
        self.refused(404, self.sit, B, 1, 'home')
        self.refused(404, self.sit, B, None, 'home', 'other123')
        self.assertNotIn('home', self.places.counts()['places'])
        self.places.close_home(ROOM)
        state = self.sit(B, 1, 'home', ROOM, 'B')
        self.assertEqual(([p['name'] for p in state['people']], state['messages']), (['B'], []))
        self.homes.clear()
        self.refused(404, self.sit, B, 1, 'home', ROOM)
        self.refused(404, self.say, B, 'Hi', 'home', ROOM)


class PlacesHttpTests(HttpTestCase):
    def post(self, path, payload, headers={}):
        response, body = self.request('POST', '/api/places/' + path, payload, headers)
        self.assertNotRegex(body, f'{A}|{B}')
        return response.status, json.loads(body) if response.headers['Content-Type'].startswith('application/json') else body

    def test_note_greeting_and_report_pass_through(self):
        def sit(who, seat, **more): return self.post('camp/sync', {'visitor':who, 'room':'', 'seat':seat, 'name':'R', 'look':LOOK, 'after':0, **more})[1]
        bob = sit(B, 1)['you']
        ann = sit(A, 0, note='so funny', status='wave', to=bob)
        self.assertEqual([(p['note'], p['to']) for p in ann['people']], [('so funny', bob), ('', '')])
        self.assertEqual(self.post('camp/report', {'visitor':B, 'person':ann['you']}), (200, {'reported':True}))
        self.assertEqual([(r['kind'], r['id'], r['reports'], r['words']) for r in self.library.moderation_reports()], [('place', ann['you'], 1, 'R：so funny')])
        self.assertEqual(self.post('camp/report', {'visitor':B, 'person':'f' * 16})[0], 404)

    def test_reports_count_toward_the_ordinary_limit(self):
        with patch.object(server_module, 'request_limiter', RequestLimiter(1)):
            self.assertEqual([self.post('camp/report', {'visitor':B, 'person':'f' * 16})[0] for _ in range(2)], [404, 429])
            self.assertEqual(self.post('camp/leave', {'visitor':B})[0], 200)

    def test_reading_together_over_http(self):
        book, _ = self.library.publish(workbook('Night Train'))
        ann = {'visitor':A, 'room':'', 'seat':0, 'name':'Ann', 'look':LOOK, 'bookId':book, 'typing':True, 'after':0, 'title':'Forged'}
        log = io.StringIO()
        with contextlib.redirect_stderr(log):
            status, state = self.post('library/sync', ann)
            self.assertEqual((status, state['people'][0]['title']), (200, 'Night Train'))
            self.assertEqual(self.post('library/sync', {**ann, 'visitor':B})[1]['taken'], True)
            self.assertEqual(json.loads(self.request('GET', '/api/places')[1])['places']['library'], 1)
            status, state = self.post('library/say', {'visitor':A, 'room':'', 'after':0, 'kind':'emote', 'text':'wave'})
            self.assertEqual((status, state['messages'][0]['text']), (200, 'wave'))
            self.assertEqual(self.post('library/say', {'visitor':A, 'room':'', 'after':0, 'kind':'say', 'text':'Hi'})[0], 429)
            self.assertEqual(self.post('library/say', {'visitor':B, 'room':'', 'after':0, 'kind':'say', 'text':'Hi'})[0], 409)
            for _ in range(2): self.assertEqual(self.post('library/leave', {'visitor':A}, {'Content-Type':'text/plain;charset=UTF-8'}), (200, {'left':True}))
            self.request('GET', f'/api/workbooks/{book}/community?visitor={A}')
        self.assertIn('/api/places/library/sync', log.getvalue())
        self.assertNotRegex(log.getvalue(), f'{A}|{B}')
        self.assertNotIn(A.encode(), self.path.read_bytes())

    def test_bad_requests_are_refused(self):
        for payload in ('[]', '{', 'null', {'visitor':A, 'look':'x'}, {'visitor':'bad'}, {'visitor':A, 'look':LOOK, 'name':'x' * 11_000}):
            with self.subTest(payload=str(payload)[:40]):
                status, body = self.post('library/sync', payload)
                self.assertEqual((status, set(body)), (400, {'error'}))
        self.assertEqual(self.post('moon/sync', {})[0], 404)
        self.assertEqual(self.post('home/sync', {'visitor':A, 'room':ROOM, 'look':LOOK, 'seat':0})[0], 404)
        self.assertEqual(self.post('library/leave', {'visitor':A}, {'Origin':'https://elsewhere.example'})[0], 403)

    def test_places_have_their_own_request_limit(self):
        with patch.object(server_module, 'request_limiter', RequestLimiter(0)), patch.object(server_module, 'places_limiter', RequestLimiter(2)):
            self.assertEqual(self.request('GET', '/api/places')[0].status, 200)
            self.assertEqual(self.post('library/leave', {'visitor':A})[0], 200)
            self.assertEqual(self.post('library/leave', {'visitor':A})[0], 429)
            self.assertEqual(self.request('GET', '/api/places')[0].status, 429)


if __name__ == '__main__': unittest.main()
