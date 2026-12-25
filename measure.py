"""How hard the English of a text is, counted the same way as site/measure.mjs does it.

Every word belongs to a family (walk, walks, walked, walking). site/ranks.mjs lists the
families from the commonest on, so "a reader who knows the commonest 1000" is a number.
The server measures a book when it is shared, and the shelf can say how hard it is
before anybody has opened it. test/measure.test.mjs holds the two files to each other."""
import hashlib
import re
import unicodedata
from bisect import bisect_left
from functools import lru_cache
from pathlib import Path

RANKS = Path(__file__).resolve().parent / 'site' / 'ranks.mjs'
# How many families a reader knows, and beyond which of them words are counted.
STEPS = (300, 600, 1000, 1500, 2000, 3000, 4500)
WORD = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)*")
SENTENCE = re.compile(r'[.!?]["\'”’)\]]*(?=\s|$)')
# A long text is judged by slices of it, evenly spread.
LONG, SLICES, SLICE = 60_000, 12, 5_000
ENDINGS = (('ies', 'y'), ('ied', 'y'), ('ily', 'y'), ('es', ''), ('s', ''), ('ed', 'e'), ('ed', ''), ('ing', 'e'), ('ing', ''), ('ly', ''))
# Short words that no longer word is made of: shed is not she, mining not mine.
NO_STEMS = frozenset('she the her his him not but and for was are has had you all any its our who out off why how yet nor mine this that then than what when with some'.split())
# Everybody knows a cry, and no list of words has one.
CRIES = frozenset('oh ah ha ho ow eh hm um uh er aha hey wow ok okay'.split())

# Books are measured again when the list or the way of counting has changed.
VERSION = hashlib.sha256(RANKS.read_bytes() + Path(__file__).read_bytes()).hexdigest()[:8]


def bases(word):
    """What a word may be a form of, likeliest first."""
    found = []
    for ending, instead in ENDINGS:
        if not word.endswith(ending) or word.endswith('ss') or len(word) - len(ending) + len(instead) < 3: continue
        stem = word[:-len(ending)]
        if not instead and len(stem) > 3 and stem[-1] == stem[-2] and stem[-1] not in 'aeiouls': found.append(stem[:-1])
        found.append(stem + instead)
    return [stem for stem in found if stem not in NO_STEMS]


@lru_cache(maxsize=1)
def ranks():
    """The place of every family, from 1, and the forms no ending tells."""
    text = RANKS.read_text(encoding='utf-8')
    ranked, forms = (re.search(rf"export const {name} = '([^']*)'", text)[1].split() for name in ('ranked', 'forms'))
    return {word:place for place, word in enumerate(ranked, 1)}, dict(pair.split(':') for pair in forms)


def rank(word, table=None):
    """The place of a word's family, or 0 when it is not among the commonest."""
    places, forms = table or ranks()
    if len(word) == 1 or word in CRIES or word.endswith("n't"): return 1
    word = word.split("'")[0]
    for form in (word, forms.get(word), *bases(word)):
        if form in places: return places[form]
    return 0


def plain(text):
    """Letters as a keyboard has them; every accent and curly quote is put away."""
    return re.sub('[\u0300-\u036f]', '', unicodedata.normalize('NFD', text)).replace('’', "'").replace('‘', "'")


def sample(text):
    if len(text) <= LONG: return text
    return '\n'.join(text[at:at + SLICE] for at in (len(text) * index // SLICES for index in range(SLICES)))


def words_of(text):
    """(its words in order, the names among them, how many sentences)"""
    text = plain(text)
    words, small, inside = [], set(), set()
    for match in WORD.finditer(text):
        word, lower = match[0], match[0].lower()
        words.append(lower)
        if word[0].islower(): small.add(lower)
        elif re.search(r'[a-z,;] $', text[max(0, match.start() - 2):match.start()]): inside.add(lower)
    # A word nobody ranks that always has its capital, inside a sentence too, is somebody's name.
    return words, {word.split("'")[0] for word in inside - small}, len(SENTENCE.findall(text))


def measure(text):
    """{words, sentence, new}: how many words, how long a sentence, and how many different words in
    every hundred are new to a reader who knows as many families as each of STEPS says."""
    words, names, sentences = words_of(sample(text))
    if not words: return {'words':0, 'sentence':0, 'new':[0] * len(STEPS)}
    counts, place_of, met = {}, {}, set()
    for index, word in enumerate(words):
        # A word that comes again within a hundred words is new only once.
        if index % 100 == 0: met = set()
        if word not in place_of:
            place = rank(word)
            place_of[word] = place or (1 if word.split("'")[0] in names else word)
        place = place_of[word]
        if place == 1 or place in met: continue
        met.add(place)
        found = len(STEPS) if isinstance(place, str) else bisect_left(STEPS, place)
        counts[found] = counts.get(found, 0) + 1
    beyond = [sum(count for found, count in counts.items() if found > step) for step in range(len(STEPS))]
    return {'words':len(words), 'sentence':round(len(words) / max(1, sentences), 1), 'new':[round(count * 100 / len(words), 1) for count in beyond]}
