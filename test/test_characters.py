import json
import subprocess
import sys
from pathlib import Path

from places import PUBLIC
from public_library import PublicLibrary, StorageFullError
from test_shared_reading import A, B, HttpTestCase, LibraryTestCase, workbook

ROOT = Path(__file__).resolve().parent.parent
KEY, OTHER = 'k' * 32, 'o' * 32


def made(name='Momo', **change):
    return {'name':name, 'look':'012345', 'line':'Slow is fine.', 'does':['tea', 'book'], 'bookId':None, **change}


class CharacterTests(LibraryTestCase):
    def out(self, slot=1):
        return [one for here in self.library.characters(PUBLIC, slot).values() for one in here]

    def test_a_character_goes_out_with_its_book(self):
        book, owner = self.library.publish(workbook('Mine'))
        ids = self.library.save_characters(KEY, [made(bookId=book, line=' Slow\n is  fine. ')])
        self.assertEqual(self.out(), [{'id':ids[0], 'name':'Momo', 'look':'012345', 'line':'Slow is fine.', 'does':['tea', 'book'], 'bookId':book, 'title':'Mine'}])
        self.library.unpublish(book, owner)
        self.assertEqual([(one['bookId'], one['title']) for one in self.out()], [(None, '')])

    def test_each_reader_has_one_out_at_a_time(self):
        self.library.save_characters(KEY, [made('A'), made('B'), made('C')])
        seen = [[one['name'] for one in self.out(slot)] for slot in range(40)]
        self.assertEqual({len(names) for names in seen}, {1})
        self.assertEqual({names[0] for names in seen}, {'A', 'B', 'C'})
        self.library.save_characters(KEY, [made('A'), made('B'), made('C')], 1)
        self.assertEqual({one['name'] for slot in range(40) for one in self.out(slot)}, {'B'})

    def test_places_hold_two_and_change_with_the_clock(self):
        for n in range(30): self.library.save_characters(f'{n:032}', [made(f'N{n}')])
        first = self.library.characters(PUBLIC, 5)
        self.assertEqual({len(here) for here in first.values()}, {2})
        self.assertEqual(first, self.library.characters(PUBLIC, 5))
        self.assertNotEqual(first, self.library.characters(PUBLIC, 6))
        self.assertEqual(len({one['name'] for slot in range(60) for one in self.out(slot)}), 30)

    def test_one_character_is_found_all_over(self):
        self.library.save_characters(KEY, [made()])
        self.assertEqual({place for slot in range(200) for place, here in self.library.characters(PUBLIC, slot).items() if here}, set(PUBLIC))

    def test_saving_replaces_and_an_empty_list_calls_them_back(self):
        used = lambda: self.sql('SELECT bytes FROM content_usage')[0][0]
        before = used()
        ids = self.library.save_characters(KEY, [made('A'), made('B')])
        self.assertEqual(self.library.save_characters(KEY, [made('Z')]), ids[:1])
        self.library.save_characters(OTHER, [made('Other')])
        self.assertEqual({one['name'] for one in self.out()}, {'Z', 'Other'})
        self.library.save_characters(KEY, []); self.library.save_characters(OTHER, [])
        self.assertEqual((self.out(), used()), ([], before))
        self.library.max_bytes = before
        with self.assertRaises(StorageFullError): self.library.save_characters(KEY, [made()])

    def test_invalid_characters_are_rejected_and_change_nothing(self):
        self.library.save_characters(KEY, [made('Kept')])
        for change in ({'name':''}, {'name':' \n'}, {'name':None}, {'name':'x' * 41}, {'line':'x' * 61}, {'line':None}, {'look':'888888'}, {'look':None},
                       {'does':[]}, {'does':['fly']}, {'does':['tea'] * 3}, {'does':'tea'}, {'does':[[]]}, {'bookId':'nope'}, {'bookId':5}):
            with self.subTest(change=change), self.assertRaises(ValueError): self.library.save_characters(KEY, [made(**change)])
        for characters, chosen in ((None, None), ([made()] * 6, None), ([5], None), ([made()], 1), ([made()], -1), ([made()], True), ([made()], 'x')):
            with self.subTest(characters=characters, chosen=chosen), self.assertRaises(ValueError): self.library.save_characters(KEY, characters, chosen)
        with self.assertRaises(ValueError): self.library.save_characters('short', [made()])
        self.assertEqual([one['name'] for one in self.out()], ['Kept'])

    def test_two_addresses_hide_a_character_for_a_day_even_if_it_is_edited(self):
        now = [0.0]
        self.library = PublicLibrary(self.path, clock=lambda: now[0])
        identifier = self.library.save_characters(KEY, [made()])[0]
        for _ in range(2): self.library.report_character(identifier, A, '10.0.0.1')
        self.library.report_character(identifier, B, '10.0.0.1')
        self.assertEqual(len(self.out()), 1)
        self.library.report_character(identifier, B, '10.0.0.2')
        self.library.save_characters(KEY, [made('New name')])
        self.assertEqual(self.out(), [])
        self.assertEqual([(r['kind'], r['id'], r['reports'], r['words']) for r in self.library.moderation_reports()], [('character', identifier, 2, 'Momo：Slow is fine.')])
        now[0] = 24 * 3600
        self.assertEqual(len(self.out()), 1)
        for bad in ('0' * 16, 'BAD', None):
            with self.subTest(bad=bad), self.assertRaises(ValueError): self.library.report_character(bad, A)

    def test_deleting_one_leaves_the_others_who_they_were(self):
        a, b, c = self.library.save_characters(KEY, [made(name, number=n) for n, name in enumerate('ABC')])
        for address in '12': self.library.report_character(a, A, f'10.0.0.{address}')
        self.assertEqual(self.library.save_characters(KEY, [made('B', number=1), made('C', number=2)]), [b, c])
        self.assertEqual({one['name'] for slot in range(40) for one in self.out(slot)}, {'B', 'C'})
        self.assertEqual(self.library.save_characters(KEY, [made('B', number=1), made('D', number=0)]), [b, a])
        for wrong in ([made(number=5)], [made(number=-1)], [made(number=True)], [made(number='0')], [made(number=1), made(number=1)]):
            with self.subTest(wrong=wrong), self.assertRaises(ValueError): self.library.save_characters(KEY, wrong)

    def test_operator_can_show_and_remove_a_character(self):
        self.path = self.path.with_name('public.db')
        self.library = PublicLibrary(self.path)
        identifier = self.library.save_characters(KEY, [made()])[0]
        run = lambda action, confirm='': subprocess.run([sys.executable, str(ROOT / 'moderate.py'), '--data-dir', str(self.path.parent), action, identifier], input=confirm, text=True, capture_output=True)
        shown = run('show-character')
        self.assertEqual(json.loads(shown.stdout)['name'], 'Momo', shown.stderr)
        self.assertNotIn('owner', shown.stdout)
        self.assertEqual(run('remove-character', identifier + '\n').returncode, 0)
        self.assertEqual(self.out(), [])


class CharacterHttpTests(HttpTestCase):
    def test_saving_seeing_and_reporting(self):
        response, body = self.request('POST', '/api/characters', {'ownerKey':KEY, 'characters':[made()], 'chosen':None})
        saved = json.loads(body); self.assertEqual(response.status, 200, body)
        self.assertNotIn(KEY, body)
        response, body = self.request('GET', '/api/characters')
        seen = json.loads(body)
        self.assertEqual([one['id'] for here in seen['places'].values() for one in here], saved['ids'])
        self.assertEqual(self.request('POST', '/api/characters/report', {'id':saved['ids'][0], 'visitor':A})[0].status, 200)
        self.assertEqual(self.request('POST', '/api/characters', {'ownerKey':KEY, 'characters':[made(name='')]})[0].status, 400)
        self.assertEqual(self.request('POST', '/api/characters', {'ownerKey':KEY, 'characters':[]}, {'Origin':'http://elsewhere.example'})[0].status, 403)
