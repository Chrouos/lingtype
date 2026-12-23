import contextlib
import io
import json
import threading
import unittest
from unittest.mock import patch

import server as server_module
from places import MAX_ROOMS, PUBLIC, PlaceError, Places, SEATS_PER_ADDRESS
from server import RequestLimiter
from test_shared_reading import A, B, C, HttpTestCase, workbook


ROOM, LOOK, BOOK = 'abcd1234', '012345', 'e' * 32


def visitor(number):
    return f'{number:032x}'


class PlacesTests(unittest.TestCase):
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

    def test_seated_readers_see_each_other_and_what_they_read(self):
        ann = self.sit(A, 2, name=' Ann ', book_id=BOOK, typing=True, at=3, of=12, status='tea', note='  so\n funny ')
        bob = self.sit(B, 0, name='', book_id='f' * 32)
        self.assertEqual((ann['seat'], ann['taken'], bob['seat']), (2, False, 0))
        self.assertEqual(bob['people'], [
            {'id':bob['you'], 'seat':0, 'name':'匿名讀者', 'look':LOOK, 'bookId':None, 'title':'', 'typing':False, 'at':0, 'of':0, 'status':'', 'note':'', 'to':''},
            {'id':ann['you'], 'seat':2, 'name':'Ann', 'look':LOOK, 'bookId':BOOK, 'title':'A story', 'typing':True, 'at':3, 'of':12, 'status':'tea', 'note':'so funny', 'to':''}])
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

    def test_seat_is_freed_seventy_five_seconds_after_the_last_sync(self):
        self.sit(A, 0, name='A')
        self.now += 40
        self.sit(B, 1, name='B')
        self.now += 34
        self.assertEqual(self.seated(), [(0, 'A'), (1, 'B')])
        self.say(A, 'Still here')
        self.now += 1
        self.assertEqual(self.seated(), [(1, 'B')])
        self.assertEqual(self.places.counts()['places']['library'], 1)
        self.assertFalse(self.sit(C, 0)['taken'])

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
                       {'name':'x' * 41}, {'name':None}, {'look':'01234'}, {'look':'01234c'}, {'look':None}, {'book_id':5}, {'typing':1}, {'at':-1}, {'at':2, 'of':1}, {'of':True}, {'of':10 ** 9}, {'status':'fly'}, {'note':'x' * 61}, {'note':None}, {'to':'a'}, {'to':None}, {'status':None, 'at':'1'}, {'after':-1}, {'after':'0'}, {'after':True}):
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
        for number in range(MAX_ROOMS - len(PUBLIC)): self.sit(visitor(number), 0, 'bookstore', f'{number:08d}')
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
