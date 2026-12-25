"""The short books between the first stories and the first whole book, and the measure they are ordered by."""
import json
import re
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

import build_library
from margin import Margin
from measure import STEPS, VERSION, measure, rank, ranks
from public_library import PATH, PublicLibrary, seed_id

ROOT = Path(__file__).resolve().parent.parent
TALES = PATH[:-1]


def lesson(name): return json.loads((ROOT / 'library' / f'{name}.json').read_text(encoding='utf-8'))['lesson']
# New words in a hundred for a reader of the commonest thousand families, and a third of a sentence's length.
def hard(text): found = measure(text); return found['new'][2] + found['sentence'] / 3


class TalesTest(unittest.TestCase):
    def test_size_and_sources(self):
        texts = words = 0
        for name in TALES:
            book = lesson(name)
            titles = {re.sub(r' \(\d+\)$', '', section['title']) for section in book['sections']}
            texts += len(titles)
            for title in titles:
                count = sum(measure(section['text'])['words'] for section in book['sections'] if re.sub(r' \(\d+\)$', '', section['title']) == title)
                self.assertTrue(80 <= count <= 1300, (title, count)); words += count
            self.assertTrue(all(measure(section['text'])['words'] <= 700 for section in book['sections']), name)
            self.assertEqual((book['category'], book['license']), ('tales', build_library.NOVEL_LICENSE))
            self.assertRegex(book['sourceUrl'], r'^https://www\.gutenberg\.org/ebooks/\d+$')
            self.assertTrue(book['authors'] and book['source'])
        self.assertTrue(25 <= texts <= 35, texts); self.assertTrue(12000 <= words <= 15000, words)

    def test_every_character_can_be_typed_and_nothing_of_the_scan_is_left(self):
        for name in TALES:
            for section in lesson(name)['sections']:
                text = section['text']
                with self.subTest(book=name, part=section['title']):
                    self.assertEqual(re.findall(r'[^\x20-\x7e\n“”‘’—]', text), [])
                    self.assertEqual(re.findall(r'  |--|[\[\]*_{}|]|[a-z][.!?][A-Z]| [,.;!?]|\n{3}|\bto-day\b|\bGutenberg\b|\w- |\b(?:some|any|every) one (?!of)', text), [])
                    self.assertRegex(text.strip()[-2:], r'[.!?]["”]?$')
                    for part in text.split('\n\n'): self.assertEqual((part.count('"') % 2, part.count('“') - part.count('”')), (0, 0), part[:80])

    def test_the_way_grows_steadily_harder(self):
        self.assertEqual(sorted((hard(lesson(name)['text']) for name in PATH)), [hard(lesson(name)['text']) for name in PATH])
        for name in TALES:
            stories = {}
            for section in lesson(name)['sections']: stories.setdefault(re.sub(r' \(\d+\)$', '', section['title']), []).append(section['text'])
            scores = [hard('\n\n'.join(parts)) for parts in stories.values()]
            # A step back is a rest, never more than a small one; the last third is harder than the first.
            self.assertTrue(all(after > before - 1.6 for before, after in zip(scores, scores[1:])), (name, scores))
            third = max(1, len(scores) // 3); self.assertGreater(sum(scores[-third:]), sum(scores[:third]))


class MeasureTest(unittest.TestCase):
    def test_families_and_names(self):
        self.assertGreaterEqual(len(ranks()[0]), STEPS[-1])
        for form, word in (('walked', 'walk'), ('stopped', 'stop'), ('went', 'go'), ('children', 'child'), ("father's", 'father')): self.assertEqual(rank(form), rank(word), form)
        self.assertEqual((rank('zzyzx'), rank("don't")), (0, 1))
        self.assertEqual(measure('He saw Zzyzx. Then Zzyzx went to the house with Zzyzx.')['new'][0], 0, 'a name is no new word')
        self.assertEqual(measure('')['words'], 0)

    def test_a_cry_is_no_new_word_and_the_words_of_today_have_their_place(self):
        for cry in ('oh', 'ah', 'okay'): self.assertEqual(rank(cry), 1, cry)
        # None of these stood, or hardly any, in the old novels the words were counted in.
        news = ('The city government announced on Tuesday that the project will create thousands of jobs in the area. Some local customers worry about traffic and construction, but experts say that better '
                'public transport has reduced pollution in other countries. More information is available online. You can download the app, or send a message to the manager of the program.')
        self.assertLess(measure(news)['new'][STEPS.index(3000)], 1.5); self.assertGreater(measure(news)['new'][STEPS.index(1000)], 15)

    def test_a_word_is_new_once_in_a_hundred(self):
        self.assertEqual(measure('the quokka ' * 50)['new'], [1.0] * len(STEPS))


class ShelfTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(); self.addCleanup(folder.cleanup)
        self.library = PublicLibrary(Path(folder.name) / 'books.db')

    def test_the_way_and_the_measures_are_told_and_kept_up_to_date(self):
        self.library.seed(ROOT / 'library')
        shelf = self.library.shelf()
        self.assertEqual([book['id'] for book in shelf['path']], [seed_id(name) for name in PATH])
        self.assertTrue(all(len(book['measure']['new']) == len(STEPS) for book in shelf['books'] + shelf['path']))
        with closing(sqlite3.connect(self.library.path)) as db, db:
            db.execute('UPDATE books SET measure = NULL WHERE id = ?', (seed_id(PATH[0]),))
            db.execute("""UPDATE books SET measure = '{"words":1,"sentence":1,"new":[],"by":"00000000"}' WHERE id = ?""", (seed_id(PATH[1]),))
        again = PublicLibrary(self.library.path)
        self.assertEqual(again.shelf()['path'], shelf['path'])
        with closing(sqlite3.connect(self.library.path)) as db: self.assertTrue(all(json.loads(row[0])['by'] == VERSION for row in db.execute('SELECT measure FROM books')))
        self.library.moderation_remove_book(self.library.moderation_book(seed_id(PATH[1])))
        self.assertEqual([book['id'] for book in self.library.shelf()['path']], [seed_id(name) for name in PATH if name != PATH[1]])

    def test_what_a_reader_shares_is_measured_and_the_weekly_reading_stays_with_whole_books(self):
        identifier, _ = self.library.publish({'format':'lingtype-workbook', 'version':1, 'lesson':{'title':'Mine', 'text':'The cat sat on the mat.', 'words':[]}})
        self.assertEqual(self.library.shelf()['books'][0]['measure'], {name:measure('The cat sat on the mat.')[name] for name in ('sentence', 'new')})
        self.assertEqual(self.library.shelf()['path'], [])
        self.library.seed(ROOT / 'library')
        margin, found = Margin(self.library, now=lambda: self.when), set()
        for week in range(12):
            self.when = 1_790_000_000 + week * 604800; found.add(margin.week()['title'])
        self.assertTrue(found and not found & {lesson(name)['title'] for name in TALES})


if __name__ == '__main__': unittest.main()
