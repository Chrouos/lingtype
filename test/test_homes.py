import json
import os
import sqlite3
import subprocess
import sys
import threading
import types
import unittest
from contextlib import closing
from hashlib import sha256
from pathlib import Path

from public_library import CommentRemovedError, PublicLibrary, StorageFullError
from test_shared_reading import A, B, C, HttpTestCase, LibraryTestCase, workbook


ROOT = Path(__file__).resolve().parent.parent
KEY, OTHER = 'k' * 32, 'o' * 200
STATS = {'chars':1200, 'minutes':30, 'days':4}


class ReplyTests(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.book, self.owner = self.library.publish(workbook())
        self.other, _ = self.library.publish(workbook('Other'))

    def comments(self, visitor=''):
        return self.library.community(self.book, visitor)['comments']

    def reply(self, parent, text='Reply', comment_id=None, book=None):
        return self.library.add_comment(book or self.book, 'R', text, comment_id, parent=parent)

    def test_look_and_parent_are_returned_with_the_comment(self):
        top = self.library.add_comment(self.book, 'R', 'Top', look='012345')
        reply = self.reply(top)
        self.assertEqual([(c['id'], c['look'], c['parent']) for c in self.comments()], [(top, '012345', ''), (reply, '', top)])
        self.assertEqual([c['look'] for c in self.library.shelf()['comments']], ['', '012345'])
        self.assertEqual(self.library.moderation_comment(reply)['parent'], top)
        self.assertEqual({c['look'] for c in self.library.moderation_comments(self.book)}, {'', '012345'})

    def test_only_a_top_level_comment_of_the_same_book_can_be_answered(self):
        top = self.library.add_comment(self.book, 'R', 'Top')
        reply = self.reply(top)
        for parent in (reply, C, 'bad', None, 5):
            with self.subTest(parent=parent), self.assertRaises(ValueError): self.reply(parent)
        with self.assertRaises(ValueError): self.reply(top, book=self.other)
        for look in ('01234', '01234z', None):
            with self.subTest(look=look), self.assertRaises(ValueError): self.library.add_comment(self.book, 'R', 'Text', look=look)
        self.assertEqual(len(self.comments()), 2)
        # Hair and hats go further into the alphabet than the other parts.
        self.library.add_comment(self.book, 'R', 'Text', look='0k000i')
        for look in ('0l0000', '00g000', '00000j'):
            with self.subTest(look=look), self.assertRaises(ValueError): self.library.add_comment(self.book, 'R', 'Text', look=look)

    def test_retry_compares_the_parent_but_not_the_look(self):
        top = self.library.add_comment(self.book, 'R', 'Top')
        for look in ('000000', '111111', ''): self.assertEqual(self.library.add_comment(self.book, 'R', 'Same', A, look=look, parent=top), A)
        with self.assertRaises(ValueError): self.library.add_comment(self.book, 'R', 'Same', A)
        self.assertEqual([c['look'] for c in self.comments()], ['', '000000'])

    def test_newest_hundred_comments_keep_their_replies(self):
        first = self.library.add_comment(self.book, 'R', 'First')
        self.reply(first, 'To the first')
        tops = [self.library.add_comment(self.book, 'R', f'Top {n}') for n in range(100)]
        for n in range(52): self.reply(tops[0], f'Reply {n}')
        comments = self.comments()
        self.assertEqual([c['id'] for c in comments if not c['parent']], tops[::-1])
        self.assertEqual([c['text'] for c in comments if c['parent']], [f'Reply {n}' for n in range(2, 52)])

    def test_reactions_are_counted_once_per_reader_and_kind(self):
        comment = self.library.add_comment(self.book, 'R', 'Top')
        reply = self.reply(comment)
        for _ in range(2): self.assertEqual(self.library.react(self.book, A, comment, 'laugh', True), {'reactions':{'laugh':1}, 'mine':['laugh']})
        self.library.react(self.book, A, comment, 'heart', True)
        self.assertEqual(self.library.react(self.book, B, comment, 'laugh', True), {'reactions':{'heart':1, 'laugh':2}, 'mine':['laugh']})
        shown = {c['id']:(c['reactions'], c['mine']) for c in self.comments(A)}
        self.assertEqual(shown, {comment:({'heart':1, 'laugh':2}, ['heart', 'laugh']), reply:({}, [])})
        self.assertEqual(self.comments()[0]['mine'], [])
        for _ in range(2): self.assertEqual(self.library.react(self.book, A, comment, 'heart', False), {'reactions':{'laugh':2}, 'mine':['laugh']})

    def test_invalid_reactions_are_rejected(self):
        comment = self.library.add_comment(self.book, 'R', 'Top')
        for args in ((self.book, 'bad', comment, 'heart', True), (self.book, A, C, 'heart', True), (self.other, A, comment, 'heart', True),
                     (self.book, A, comment, 'angry', True), (self.book, A, comment, [], True), (self.book, A, comment, 'heart', 1), (self.book, A, None, 'heart', True)):
            with self.subTest(args=args), self.assertRaises(ValueError): self.library.react(*args)
        self.assertEqual(self.comments()[0]['reactions'], {})

    def test_replies_and_reactions_go_with_their_comment(self):
        for remove in (lambda top: self.library.remove_comment(self.book, top, self.owner),
                       lambda top: self.library.moderation_remove_comment(self.library.moderation_comment(top))):
            before, retired = self.used(), self.sql('SELECT COUNT(*) FROM retired_comments')[0][0]
            top, kept = self.library.add_comment(self.book, 'R', 'Top'), self.library.add_comment(self.book, 'R', 'Kept')
            self.library.react(self.book, A, kept, 'clap', True)
            with_kept = self.used()
            replies = [self.reply(top, 'Reply', f'{retired}{n}'.rjust(32, '0')) for n in range(3)]
            for comment in (top, *replies): self.library.react(self.book, A, comment, 'heart', True)
            self.assertGreater(self.used(), with_kept)
            self.assertTrue(remove(top))
            self.assertEqual([(c['id'], c['reactions']) for c in self.comments()], [(kept, {'clap':1})])
            self.assertEqual(self.sql('SELECT comment_id FROM reactions'), [(kept,)])
            for reply in replies:
                with self.assertRaises(CommentRemovedError): self.reply(top, 'Reply', reply)
            self.library.remove_comment(self.book, kept, self.owner)
            self.assertEqual(self.used(), before + 5 * (32 + 32 + 64), 'only the IDs of removed comments remain')

    def test_removing_a_reply_keeps_the_conversation(self):
        top = self.library.add_comment(self.book, 'R', 'Top')
        first, second = self.reply(top, '1'), self.reply(top, '2')
        self.assertTrue(self.library.remove_comment(self.book, first, self.owner))
        self.assertEqual([c['id'] for c in self.comments()], [top, second])

    def test_removing_a_book_reclaims_the_whole_conversation(self):
        before = self.used()
        book, owner = self.library.publish(workbook('Doomed'))
        for _ in range(3):
            top = self.library.add_comment(book, 'R', 'Top')
            for _ in range(3): self.library.react(book, A, self.library.add_comment(book, 'R', 'Reply', parent=top), 'idea', True)
        self.assertTrue(self.library.unpublish(book, owner))
        self.assertEqual(self.used(), before + 32 + 64, 'only the ID of the book remains')
        self.assertEqual(self.sql('SELECT COUNT(*) FROM reactions'), [(0,)])

    def test_reactions_count_toward_storage(self):
        comment = self.library.add_comment(self.book, 'R', 'Top')
        before = self.used()
        self.library.react(self.book, A, comment, 'heart', True)
        self.assertEqual(self.used() - before, 32 + 32 + 5 + 64)
        self.library.max_bytes = self.used()
        self.library.react(self.book, A, comment, 'heart', True)
        with self.assertRaises(StorageFullError): self.library.react(self.book, B, comment, 'heart', True)
        self.library.react(self.book, A, comment, 'heart', False)
        self.assertEqual(self.used(), before)


class HomeTests(LibraryTestCase):
    def setUp(self):
        super().setUp()
        self.book, self.owner = self.library.publish(workbook())
        self.other, _ = self.library.publish(workbook('Other'))

    def save(self, key=KEY, name='Ann', look='012345', worn='scarf', books=(), stats=STATS, room=None):
        return self.library.save_home(key, name, look, worn, list(books), stats, room)

    def test_home_is_updated_under_the_same_code(self):
        code = self.save(books=[self.other, self.book, self.other, 'f' * 32, 'junk'])
        self.assertRegex(code, r'\A[a-z0-9]{8}\Z')
        home = PublicLibrary(self.path).home(code)
        self.assertTrue(home.pop('updatedAt'))
        self.assertEqual(home, {'code':code, 'name':'Ann', 'look':'012345', 'worn':'scarf', 'stats':STATS, 'room':None, 'books':[
            {'id':self.other, 'title':'Other', 'authors':[], 'category':'', 'hasCover':False},
            {'id':self.book, 'title':'A story', 'authors':[], 'category':'', 'hasCover':False}]})
        self.assertEqual(self.save(name=' ', worn='', books=[self.book], stats={**STATS, 'days':5}), code)
        home = self.library.home(code)
        self.assertEqual((home['name'], home['worn'], len(home['books']), home['stats']['days']), ('匿名讀者', '', 1, 5))
        self.assertNotEqual(self.save(OTHER), code)
        self.assertIsNone(self.library.home('zzzzzzzz'))

    def test_books_removed_from_the_library_are_left_out(self):
        code = self.save(books=[self.book, self.other])
        self.library.unpublish(self.book, self.owner)
        self.assertEqual([b['id'] for b in self.library.home(code)['books']], [self.other])

    def test_at_most_sixty_books_are_kept_in_order(self):
        books = [self.library.publish(workbook(f'Book {n}'))[0] for n in range(62)]
        code = self.save(books=['f' * 32, *reversed(books)])
        self.assertEqual([b['id'] for b in self.library.home(code)['books']], books[:1:-1])

    def test_invalid_homes_are_rejected(self):
        for change in ({'key':'k' * 31}, {'key':'k' * 201}, {'key':None}, {'name':'x' * 41}, {'name':None}, {'look':''}, {'look':'888888'}, {'worn':'sword'}, {'worn':None},
                       {'books':[1]}, {'stats':None}, {'stats':{'chars':1}}, {'stats':{**STATS, 'days':-1}}, {'stats':{**STATS, 'days':1.5}}, {'stats':{**STATS, 'days':True}}, {'stats':{**STATS, 'chars':10 ** 12}}):
            with self.subTest(change=change), self.assertRaises(ValueError): self.save(**change)
        self.assertEqual(self.sql('SELECT COUNT(*) FROM homes'), [(0,)])

    def test_guests_see_the_room_as_it_is_done_up(self):
        room = {'pet':'fox', 'chairs':'chairs-navy', 'rug':'rug', 'wall':'wall-rose', 'place':'70a100', 'paint':'a543'}
        code = self.save(room=room)
        self.assertEqual(self.library.home(code)['room'], room)
        room['set'] = '03210204'
        self.save(room=room)
        self.assertEqual(self.library.home(code)['room'], room)
        for change in ({'set':'00000000'}, {'set':'0321020'}, {'set':None}, {'pet':'dragon'}, {'paint':'b000'}, {'place':'00000'}, {'place':'00000c'}, {'paint':'0000\n'}, {'wall':None}, {'wall':'wall-rose<'}, {'more':'x'}):
            with self.subTest(change=change), self.assertRaises(ValueError): self.save(room={**room, **change})
        with self.assertRaises(ValueError): self.save(room={'pet':'fox'})
        with self.assertRaises(ValueError): self.save(room=[])
        self.assertEqual(self.library.home(code)['room'], room)

    def test_homes_from_before_rooms_are_kept_and_counted(self):
        code = self.save()
        with closing(sqlite3.connect(self.path)) as db, db:
            for event in ('insert', 'delete', 'update'): db.execute(f'DROP TRIGGER usage_homes_{event}')
            db.execute('ALTER TABLE homes DROP COLUMN room')
        self.library, before = PublicLibrary(self.path), self.used()
        self.assertIsNone(self.library.home(code)['room'])
        room = {'pet':'cat', 'chairs':'chairs', 'rug':'rug', 'wall':'wall', 'place':'000000', 'paint':'0000'}
        self.save(room=room)
        self.assertEqual(self.used() - before, len(json.dumps(room)))

    def test_first_calls_at_once_make_one_home(self):
        barrier, codes = threading.Barrier(6), []
        def save():
            barrier.wait()
            codes.append(self.save())
        threads = [threading.Thread(target=save) for _ in range(6)]
        for thread in threads: thread.start()
        for thread in threads: thread.join()
        self.assertEqual((len(codes), len(set(codes))), (6, 1))

    def test_homes_count_toward_storage_until_closed(self):
        before = self.used()
        code = self.save(name='A', books=[self.book])
        size, updated = self.used() - before, self.library.home(code)['updatedAt']
        self.assertEqual(size, 8 + 64 + 1 + 6 + 5 + len(json.dumps([self.book])) + len(json.dumps(STATS)) + len(updated) + 64)
        self.library.max_bytes = self.used()
        self.save(name='B', books=[self.book])
        with self.assertRaises(StorageFullError): self.save(name='Longer', books=[self.book])
        with self.assertRaises(StorageFullError): self.save(OTHER)
        self.assertEqual(self.library.close_home(KEY), code)
        self.assertIsNone(self.library.close_home(KEY))
        self.assertEqual((self.used(), self.library.home(code)), (before, None))

    def moderate(self, action, code, confirmation=''):
        return subprocess.run([sys.executable, str(ROOT / 'moderate.py'), '--data-dir', str(self.path.parent), action, code], input=confirmation, text=True, capture_output=True)

    def test_operator_can_show_and_remove_a_home(self):
        self.path = self.path.with_name('public.db')
        self.library = PublicLibrary(self.path)
        code = self.save(name='Ann\u200e')
        shown = self.moderate('show-home', code)
        self.assertEqual((shown.returncode, json.loads(shown.stdout)['code']), (0, code), shown.stderr)
        self.assertNotIn('\u200e', shown.stdout)
        self.assertNotIn(sha256(KEY.encode()).hexdigest(), shown.stdout)
        self.assertNotEqual(self.moderate('remove-home', code, 'wrong\n').returncode, 0)
        self.assertIsNotNone(self.library.home(code))
        self.assertEqual(self.moderate('remove-home', code, code + '\n').returncode, 0)
        self.assertIsNone(self.library.home(code))
        for missing in (code, 'BAD'): self.assertEqual(self.moderate('show-home', missing).returncode, 1)


class PreviousVersionTests(LibraryTestCase):
    def setUp(self):
        super().setUp()
        # The last version before replies, reactions and homes.
        source = subprocess.run(['git', '-C', str(ROOT), 'show', '39f5e97:public_library.py'], capture_output=True, text=True, encoding='utf-8')
        if source.returncode:
            missing = 'the history of this checkout does not reach the previous version'
            if os.environ.get('CI'): self.fail(missing)
            self.skipTest(missing)
        previous = types.ModuleType('previous_library')
        exec(source.stdout, previous.__dict__)
        self.path = self.path.with_name('previous.db')
        library = previous.PublicLibrary(self.path)
        self.book, self.owner = library.publish(workbook())
        library.add_comment(self.book, 'Past', 'Kept', A, 'Hello')
        library.add_comment(self.book, 'Past', 'Removed', B)
        library.remove_comment(self.book, B, self.owner)
        library.set_like(self.book, A, True)
        self.before = self.used()

    def test_previous_database_is_upgraded_in_place(self):
        for _ in range(2): library = PublicLibrary(self.path)
        self.assertEqual(self.used(), self.before)
        info = library.community(self.book, A)
        self.assertTrue(info['liked'])
        self.assertEqual([(c['text'], c['quote'], c['look'], c['parent'], c['reactions'], c['mine']) for c in info['comments']], [('Kept', 'Hello', '', '', {}, [])])
        self.assertEqual(library.add_comment(self.book, 'Past', 'Kept', A, 'Hello', '012345'), A)
        with self.assertRaises(CommentRemovedError): library.add_comment(self.book, 'Past', 'Removed', B)
        library.add_comment(self.book, 'R', 'Hi', C, look='012345', parent=A)
        created = library.moderation_comment(C)['created']
        self.assertEqual(self.used() - self.before, 32 + 32 + 1 + 2 + len(created) + 6 + 32 + 64)
        library.react(self.book, B, C, 'heart', True)
        library.save_home(KEY, 'Ann', '012345', '', [self.book], STATS)
        library.close_home(KEY)
        kept = library.moderation_comment(A)['created']
        self.assertTrue(library.remove_comment(self.book, A, self.owner))
        self.assertEqual(self.used(), self.before - (32 + 32 + 4 + 4 + len(kept) + 5 + 64) + 2 * (32 + 32 + 64))

    def test_several_servers_can_upgrade_at_once(self):
        barrier, errors = threading.Barrier(4), []
        def start():
            barrier.wait()
            try: PublicLibrary(self.path)
            except Exception as error: errors.append(error)
        threads = [threading.Thread(target=start) for _ in range(4)]
        for thread in threads: thread.start()
        for thread in threads: thread.join()
        self.assertEqual((errors, self.used()), ([], self.before))


class CommunityHttpTests(HttpTestCase):
    def post(self, path, payload, headers={}):
        response, body = self.request('POST', path, payload, headers)
        for secret in (A, B, KEY, sha256(KEY.encode()).hexdigest()): self.assertNotIn(secret, body)
        return response.status, json.loads(body) if body.startswith('{') else body

    def test_answers_and_reactions(self):
        book, _ = self.library.publish(workbook())
        community = f'/api/workbooks/{book}/community'
        top = self.post(community + '/comments', {'author':'R', 'text':'Top', 'look':'012345'})[1]['id']
        self.assertEqual(self.post(community + '/comments', {'author':'R', 'text':'Reply', 'parent':top})[0], 201)
        self.assertEqual(self.post(community + '/comments', {'author':'R', 'text':'Reply', 'parent':C})[0], 400)
        self.assertEqual(self.post(community + '/react', {'visitor':A, 'commentId':top, 'kind':'heart', 'on':True}), (200, {'reactions':{'heart':1}, 'mine':['heart']}))
        self.assertEqual(self.post(community + '/react', {'visitor':A, 'commentId':top, 'kind':'heart'})[0], 400)
        body = self.request('GET', community + '?visitor=' + B)[1]
        self.assertNotIn(A, body)
        self.assertEqual([(c['parent'], c['reactions'], c['mine']) for c in json.loads(body)['comments']], [('', {'heart':1}, []), (top, {}, [])])

    def test_visiting_a_home_until_it_is_closed(self):
        book, _ = self.library.publish(workbook())
        home = {'ownerKey':KEY, 'name':'Ann', 'look':'012345', 'worn':'crown', 'books':[book], 'stats':STATS}
        status, saved = self.post('/api/homes', home)
        code = saved['code']
        self.assertEqual((status, self.post('/api/homes', home)), (200, (200, {'code':code})))
        response, body = self.request('GET', '/api/homes/' + code)
        self.assertEqual((response.status, json.loads(body)['books'][0]['title']), (200, 'A story'))
        for secret in (KEY, sha256(KEY.encode()).hexdigest()): self.assertNotIn(secret, body)
        guest = {'visitor':A, 'room':code, 'seat':0, 'name':'Bob', 'look':'012345', 'bookId':None, 'typing':False, 'after':0}
        self.assertEqual(self.post('/api/places/home/sync', guest)[1]['seat'], 0)
        self.assertEqual(self.post('/api/homes/close', {'ownerKey':KEY}, {'Origin':'https://elsewhere.example'})[0], 403)
        for _ in range(2): self.assertEqual(self.post('/api/homes/close', {'ownerKey':KEY}), (200, {'closed':True}))
        self.assertEqual(self.request('GET', '/api/homes/' + code)[0].status, 404)
        self.assertEqual(self.post('/api/places/home/sync', guest)[0], 404)
        self.assertEqual(self.post('/api/homes', {**home, 'ownerKey':'short'})[0], 400)


if __name__ == '__main__': unittest.main()
