"""The list of useful words is what the novels in library/ give."""
import re
import unittest

import build_library


class UsefulWords(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.file = build_library.words_file()

    def test_file_is_up_to_date(self):
        self.assertEqual(build_library.WORDS.read_text(encoding='utf-8'), self.file)

    def test_names_common_and_rare_words_are_told_apart(self):
        lists = dict(re.findall(r"export const (useful|plainer|everywhere) = '([^']*)'", self.file))
        useful, plainer, everywhere = (set(lists[name].split()) for name in ('useful', 'plainer', 'everywhere'))
        self.assertFalse(useful & plainer or useful & everywhere or plainer & everywhere)
        self.assertLessEqual({'country', 'said', 'run'}, everywhere)
        self.assertLessEqual({'cyclone', 'cellar', 'brim'}, useful | plainer)
        for name in ('dorothy', 'holmes', 'wendy', 'alice', 'watson'):
            self.assertNotIn(name, useful | plainer | everywhere)

    def test_forms_belong_to_their_word(self):
        self.assertIn('hurry', build_library.bases('hurried'))
        self.assertIn('stop', build_library.bases('stopped'))
        self.assertIn('smile', build_library.bases('smiling'))


if __name__ == '__main__':
    unittest.main()
