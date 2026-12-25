"""Build the books every Lingtype server starts with.

Public-domain novels come from Project Gutenberg; papers are arXiv papers
whose authors chose a Creative Commons license. Run this file to download
them again and rewrite the workbooks in `library/`:

    PYTHONPATH=.deps python3 build_library.py

The server publishes every workbook in `library/` to its public shelf
when it starts (see `PublicLibrary.seed`).

The useful words suggested while reading are counted in the novels that are
already in `library/`, without downloading anything:

    python3 build_library.py --words

How common a word is, for telling how hard a text is, is counted in the books of
COUNTED as well, which are downloaded and not kept:

    PYTHONPATH=.deps python3 build_library.py --ranks

Set GUTENBERG_CACHE to a folder to keep what is downloaded from Project Gutenberg
there, so that building again asks for nothing twice.
"""
import json
import os
import re
import sys
import time
from collections import Counter, defaultdict
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen

import measure
from arxiv_import import canonical_url, parse_article
from public_library import validate_workbook

LIBRARY = Path(__file__).resolve().parent / 'library'
USER_AGENT = 'Lingtype/1.0 (library builder)'
# The same bound the browser uses when it divides an imported section.
SECTION_LIMIT = 12000
PART_SIZE = 6000

ROMAN = r'[IVXL]+'
NOVELS = [
    # slug, Gutenberg id, title, author, chapter heading, whether the line after a heading names the chapter
    ('alice', 11, "Alice's Adventures in Wonderland", 'Lewis Carroll', rf'CHAPTER {ROMAN}\.', True),
    ('sherlock-holmes', 1661, 'The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', rf'{ROMAN}\. [A-Z][A-Z’\'\- ]+', False),
    ('time-machine', 35, 'The Time Machine', 'H. G. Wells', rf'\s*{ROMAN}\.\s*|\s*Epilogue\s*', True),
    ('peter-pan', 16, 'Peter Pan', 'J. M. Barrie', rf'Chapter {ROMAN}\.', True),
    ('wizard-of-oz', 55, 'The Wonderful Wizard of Oz', 'L. Frank Baum', rf'Chapter {ROMAN}', True),
    # Lucy Crane's translation of 1882: when a translator of Gutenberg 2591 died is not known.
    ('grimm', 19068, "Grimms' Fairy Tales", 'Jacob Grimm and Wilhelm Grimm, translated by Lucy Crane', None, False),
]
# Every author and translator here died more than 70 years ago; check that before adding another.
NOVEL_LICENSE = 'Public domain (US and life+70 countries)'
# Every paper here carries CC BY 4.0 on arXiv; check the license before adding another.
PAPERS = [
    ('chain-of-thought', '2201.11903'),
    ('mistral-7b', '2310.06825'),
    ('llama', '2302.13971'),
    ('direct-preference-optimization', '2305.18290'),
    ('constitutional-ai', '2212.08073'),
]


def fetch(url):
    with urlopen(Request(url, headers={'User-Agent': USER_AGENT}), timeout=60) as response:
        return response.read().decode('utf-8', errors='replace')


def gutenberg(number):
    """The text of a book of Project Gutenberg, asked for at most once and never in a hurry."""
    folder = os.environ.get('GUTENBERG_CACHE')
    kept = Path(folder) / f'pg{number}.txt' if folder else None
    if kept and kept.is_file(): return kept.read_text(encoding='utf-8')
    raw = fetch(f'https://www.gutenberg.org/cache/epub/{number}/pg{number}.txt')
    time.sleep(2)
    if kept:
        kept.parent.mkdir(parents=True, exist_ok=True)
        kept.write_text(raw, encoding='utf-8')
    return raw


def gutenberg_body(raw):
    raw = raw.replace('\r\n', '\n')
    start = re.search(r'^\*\*\* START OF .*$', raw, re.M)
    end = re.search(r'^\*\*\* END OF .*$', raw, re.M)
    body = raw[start.end():end.start() if end else None]
    return re.sub(r'\[Illustration[^\]]*\]', '', body.split("\nTranscriber's Notes:")[0])


def paragraph(lines):
    text = ' '.join(line.strip() for line in lines)
    text = text if re.fullmatch('_+', text) else text.replace('_', '')
    return re.sub(r'\s+', ' ', text).strip()


def is_noise(text):
    return (not text or re.fullmatch(r'_+|(?:\*\s*)+|THE END\.?|' + ROMAN + r'\.', text, re.I) is not None
            or text.startswith('[Illustration'))


SMALL_WORDS = {'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with'}


def heading_case(title):
    """'CHAPTER I. PETER BREAKS THROUGH' reads as 'Chapter I. Peter Breaks Through'; Roman numerals stay capitals."""
    words = []
    for index, word in enumerate(title.split(' ')):
        if re.fullmatch(ROMAN + r'\.?', word): words.append(word)
        elif not word.isupper(): words.append(word)
        elif index and word.lower() in SMALL_WORDS and not re.fullmatch(ROMAN + r'\.?', words[-1]): words.append(word.lower())
        else: words.append(word[0] + word[1:].lower())
    return ' '.join(words)


def novel_chapters(body, heading, titled):
    """Chapters as (title, paragraphs); everything before the first heading (title page, contents) is left out."""
    lines = body.split('\n')
    if heading is None:
        # Grimm: a tale starts at a line with a word in capitals and three empty lines above it, after the list of illustrations.
        start = body[:re.search(r'LIST OF ILLUSTRATIONS\n.*?\n\n\n\n', body, re.S).end()].count('\n')
        is_heading = lambda index: (index >= start and re.match(r'[A-Z].*', lines[index]) is not None and re.search(r'\b[A-Z]{3}', lines[index]) is not None
                                    and not any(line.strip() for line in lines[index - 3:index] + lines[index + 1:index + 2]))
        # The first word of a tale was a drawn capital.
        body = re.sub(r"^((?:A )?)([A-Z])([A-Z]+)(?=[,']?\w* [a-z])(?!.*\b[A-Z]{3})", lambda match: match[1] + match[2] + match[3].lower(), body, flags=re.M)
        lines = body.split('\n')
    else:
        pattern = re.compile(heading)
        is_heading = lambda index: pattern.fullmatch(lines[index]) is not None
    chapters, block, index = [], [], 0
    while index < len(lines):
        if is_heading(index):
            title = lines[index].strip()
            if heading is None: title = title.rstrip('.')
            index += 1
            if titled and title.lower() != 'epilogue':
                while index < len(lines) and not lines[index].strip(): index += 1
                if index < len(lines):
                    title = f'{title} {lines[index].strip()}'
                    index += 1
            chapters.append((heading_case(re.sub(r'\s+', ' ', title)), []))
            block = []
            continue
        if chapters:
            if lines[index].strip():
                block.append(lines[index])
            elif block:
                text = paragraph(block)
                if not is_noise(text): chapters[-1][1].append(text)
                block = []
        index += 1
    if block and chapters:
        text = paragraph(block)
        if not is_noise(text): chapters[-1][1].append(text)
    return [(title, paragraphs) for title, paragraphs in chapters if paragraphs]


def split_section(title, paragraphs):
    """A long chapter is read in parts of about PART_SIZE characters, divided between paragraphs."""
    text = '\n\n'.join(paragraphs)
    if len(text) <= SECTION_LIMIT:
        return [{'title': title, 'text': text}]
    parts, current = [], []
    for item in paragraphs:
        if current and len('\n\n'.join(current + [item])) > PART_SIZE:
            parts.append(current)
            current = []
        current.append(item)
    if current: parts.append(current)
    return [{'title': f'{title} ({number})', 'text': '\n\n'.join(part)} for number, part in enumerate(parts, 1)]


def workbook(lesson):
    book = {'format': 'lingtype-workbook', 'version': 1, 'lesson': {'language': 'en', 'translations': {}, 'words': [], **lesson}}
    book['lesson']['text'] = '\n\n'.join(section['text'] for section in lesson['sections'])
    validate_workbook(book)
    return book


def build_novel(slug, number, title, author, heading, titled):
    chapters = novel_chapters(gutenberg_body(gutenberg(number)), heading, titled)
    if len(chapters) < 3:
        raise ValueError(f'{title}: found only {len(chapters)} chapters')
    sections = [part for chapter in chapters for part in split_section(*chapter)]
    return workbook({'title': title, 'category': 'novel', 'authors': [author], 'sections': sections,
                     'license': NOVEL_LICENSE,
                     'sourceUrl': f'https://www.gutenberg.org/ebooks/{number}'})


# ---- the way from the first stories to a whole book: short tales, each collection from one book, easiest first
# Their authors died between 1892 (Tennyson) and 1930 (Fassett), and the books are of 1894-1914; check both before adding another.
COLLECTIONS = [
    # slug, Gutenberg id, title, authors, chapters: (the lines its parts stand under, the title it is given)
    ('first-tales', 7841, 'First Tales', ['E. Louise Smythe'], [
        (['THE LITTLE PINE TREE'], 'The Little Pine Tree'),
        (['THE UGLY DUCKLING.'], 'The Ugly Duckling'),
        (['THE APPLES OF IDUN.'], 'The Apples of Idun', 'Now the gods lived in a city named Asgard.'),
        (['THE HAMMER LOST AND FOUND.'], 'The Hammer Lost and Found', 'Then the gods said, "Thor, you must dress like Freyja.'),
    ]),
    ('tales-from-many-lands', 15659, 'Tales from Many Lands', ['James H. Fassett', 'Alfred Tennyson', 'Robert Louis Stevenson'], [
        (['LITTLE BIRDIE'], 'Little Birdie, a poem by Alfred Tennyson'),
        (["WHY THE BEAR'S TAIL IS SHORT"], "Why the Bear's Tail Is Short"),
        (['THE GOLDEN TOUCH--I', 'THE GOLDEN TOUCH--II'], 'The Golden Touch'),
        (['BED IN SUMMER'], 'Bed in Summer, a poem by Robert Louis Stevenson'),
        (['DICK WHITTINGTON--I', 'DICK WHITTINGTON--II', 'DICK WHITTINGTON--III'], 'Dick Whittington'),
        (['THE BAKER BOYS AND THE BEES--I', 'THE BAKER BOYS AND THE BEES--II'], 'The Baker Boys and the Bees'),
        (['THE FOUR FRIENDS--I', 'THE FOUR FRIENDS--II', 'THE FOUR FRIENDS--III'], 'The Four Friends'),
    ]),
    ('people-worth-knowing', 6168, 'People Worth Knowing', ['James Baldwin'], [
        (['THE WHISTLE'], 'The Whistle'),
        (['THE SHEPHERD-BOY PAINTER'], 'The Shepherd Boy Who Painted'),
        (['WHY HE CARRIED THE TURKEY'], 'Why He Carried the Turkey'),
        (['THE LAD WHO RODE SIDESADDLE'], 'The Boy Who Rode a Lady\'s Saddle'),
        (['A LESSON IN MANNERS'], 'A Lesson in Manners'),
        (['THE KING AND THE PAGE'], 'The King and the Page'),
        (['THE BOY AND THE ROBBERS'], 'The Boy and the Robbers'),
        (['THE KING AND THE BEES'], 'The King and the Bees'),
        (['THE PADDLE-WHEEL BOAT'], 'The Paddle-Wheel Boat'),
    ]),
    ('short-fables', 28, 'Short Fables of Aesop', ['Aesop', 'Joseph Jacobs'], [
        ([name], name) for name in (
            'The Man and the Satyr', 'The Frog and the Ox', 'The Town Mouse and the Country Mouse', 'The Crow and the Pitcher', 'The Dog and the Wolf', 'The Dog and the Shadow',
            'The Two Fellows and the Bear', 'The Wind and the Sun', 'The Milkmaid and Her Pail', 'The Lion and the Mouse')
    ]),
]
TAKEN_FROM = {'first-tales':'A Primary Reader (1896)', 'tales-from-many-lands':'The Beacon Second Reader (1914)', 'people-worth-knowing':'Fifty Famous People (1912)', 'short-fables':'The Fables of Aesop (1894)'}
# What the scans and the typing of a hundred years ago left behind, and a few words nobody writes any more.
MENDED = {
    'first-tales': [('deep in the ground.\n\n"But there', 'deep in the ground. But there'), ("'No other tree", 'No other tree'), ('?--We will see', '? We will see'), ('Good morning, Idun Those', 'Good morning, Idun. Those'), ('Any thing to get', 'Anything to get'), ('every thing I wanted', 'everything I wanted'), ('vail', 'veil'),
                    ('He did not tell a story that time.', 'He did not tell a lie that time.'), ('duck they met, said,', 'duck they met said,'),
                    ('\n\nThe following stories by Miss Smythe were originally published under the title of "The Golden Fleece." They have been carefully revised and illustrated for this book.', '')],
    'tales-from-many-lands': [('had begun freeze', 'had begun to freeze'), ('But warn you', 'But I warn you'), ('in army was', 'an army was'), ('by the! noise', 'by the noise'), ('a great black giant', 'a great giant'), ('and so they be walked on', 'and so they walked on'),
                              ("on the donkey's back\n", "on the donkey's back.\n"), ('said the fairy "At sunrise', 'said the fairy. "At sunrise'), ('was waked by', 'was woken by'),
                              # One who goes on speaking keeps to one paragraph, or it seems to be the other one.
                              ('said Mr. Fox.\n\n"If you', 'said Mr. Fox. "If you'), ('said the fox.\n\n"I always', 'said the fox. "I always'), ('cried the fox.\n\n"Wait', 'cried the fox. "Wait')],
    'people-worth-knowing': [('learn to do that--oh, ever', 'learn to do that, oh, ever'), ('in my hat, said Otanes', 'in my hat," said Otanes'), ('tell lies"', 'tell lies."'), ('pieces of gold" answered', 'pieces of gold," answered'), ('good story" he', 'good story," he'), ('with robbers" said', 'with robbers," said'),
                             ('wreaths." said', 'wreaths," said'), ('said,--"Here', 'said, "Here'), ("the page's mother:--", "the page's mother:"), ('Dearest Carl; You', 'Dearest Carl, you'), ('sick to- day', 'sick today'), ('accept of this', 'accept this'),
                             ('if I can." The next day', 'if I can."\n\nThe next day'), ('hammer and saw. "What', 'hammer and saw.\n\n"What'), ('small company of merchants who were going to the same place. "Good', 'small company of merchants who were going to the same place.\n\n"Good'), ('said his father. "Farewell', 'said his father.\n\n"Farewell'),
                             ("said the stranger. The boy's face", "said the stranger.\n\nThe boy's face"), ('grow very angry. The old man', 'grow very angry.\n\nThe old man'), ('for a whistle." Benjamin', 'for a whistle."\n\nBenjamin'), ('for his trouble. Jonathan', 'for his trouble.\n\nJonathan')],
    'short-fables': [('as this. But at this moment', 'as this.” But at this moment'), ('toss my head like this. As she', 'toss my head like this.” As she'), ('waggon', 'wagon'), ('come you with me', 'come with me'), ('have nought to do', 'have nothing to do'), ('said the mother,\n\n“Do not', 'said the mother, “do not'), ('laughing, said “What', 'laughing, said, “What'),
                     ('said the other,\n\n', 'said the other, '), ('he replied;\n\n', 'he replied; ')],
}


def is_word_list(line):
    """The new words a reader for schools puts above a lesson: set far in, or far apart."""
    return re.match(r' {8,}\S', line) is not None or re.search(r'\w {2,}\w', line) is not None and not re.search(r'[.,!?"]', line)


def collection_part(lines, heading):
    """The paragraphs under a heading, up to the next one. The lines of a verse stay lines."""
    start = max(index for index, line in enumerate(lines) if line.strip() == heading) + 1
    # Where headings are not in capitals, four empty lines close a piece.
    ends = (lambda index: re.fullmatch(r'\d*[A-Z][A-Z ,.\'’"-]{4,}', lines[index].strip())) if heading.isupper() else lambda index: not any(line.strip() for line in lines[index:index + 4])
    found, block = [], []
    for line in [*lines[start:next((index for index in range(start + 2, len(lines)) if ends(index)), len(lines))], '']:
        if line.strip() and not is_word_list(line): block.append(line)
        elif block and not line.strip():
            verse = all(re.match(' {4,}', line) for line in block)
            text = '\n'.join(paragraph([line]) for line in block) if verse else paragraph(block)
            # Under a tale stands only where it was told: _Greek Myth_
            if not is_noise(text) and not re.fullmatch(r'_[A-Z][A-Za-z ]+_', ' '.join(block).strip()): found.append(text)
            block = []
    # Where every sentence had a line of its own, what somebody says is put together again.
    index = 0
    while index < len(found) - 1:
        if found[index].count('"') % 2 and not found[index + 1].startswith('"') and any('"' in text for text in found[index + 1:]): found[index:index + 2] = [f'{found[index]} {found[index + 1]}']
        else: index += 1
    # When another one speaks, a new paragraph begins.
    return re.sub(r'([.!?]") (?=")', r'\1\n\n', '\n\n'.join(found))


def build_collection(slug, number, title, authors, chapters):
    lines = re.sub(r'\s*\[Footnote:[^\]]*\]+', '', gutenberg_body(gutenberg(number))).split('\n')
    sections, wrong_ones = [], {wrong for wrong, _ in MENDED[slug]}
    for headings, name, *cut in chapters:
        parts = [collection_part(lines, heading) for heading in headings]
        if cut: parts = [parts[0][:parts[0].index(cut[0])].rstrip(), parts[0][parts[0].index(cut[0]):]]
        for index, text in enumerate(parts, 1):
            for wrong, right in MENDED[slug]:
                if wrong in text: wrong_ones.discard(wrong)
                text = text.replace(wrong, right)
            text = re.sub(r'\b([Tt]o)-(day|night|morrow)\b', r'\1\2', re.sub(r'\b([Gg]ood)-by\b', r'\1-bye', text)).replace('can not', 'cannot')
            text = re.sub(r'\b([Ss]ome|[Aa]ny|[Ee]very) one\b(?! of)', r'\1one', text)
            sections.append({'title': f'{name} ({index})' if len(parts) > 1 else name, 'text': text})
    if wrong_ones: raise ValueError(f'{title}: no longer in the source: {wrong_ones}')
    return workbook({'title': title, 'category': 'tales', 'authors': authors, 'sections': sections,
                     'source': TAKEN_FROM[slug], 'license': NOVEL_LICENSE,
                     'sourceUrl': f'https://www.gutenberg.org/ebooks/{number}'})


def build_paper(number):
    url = canonical_url(f'https://arxiv.org/abs/{number}')
    abstract = fetch(f'https://arxiv.org/abs/{number}')
    if 'creativecommons.org/licenses/by/' not in abstract and 'creativecommons.org/publicdomain/zero/' not in abstract:
        raise ValueError(f'{number} is not under a CC BY or CC0 license')
    # CC BY asks for the authors to be named; the page of the abstract lists them as "Family, Given".
    authors = [' '.join(reversed(unescape(name).split(', ', 1))) for name in re.findall(r'<meta name="citation_author" content="([^"]+)"', abstract)]
    if not authors:
        raise ValueError(f'{number} names no authors')
    article = parse_article(fetch(url), url)
    sections = [part for section in article['sections'] for part in split_section(section['title'], section['text'].split('\n\n'))]
    return workbook({'title': article['title'], 'category': 'arxiv', 'authors': authors, 'sections': sections,
                     'source': 'arXiv', 'license': article['license'], 'sourceUrl': url,
                     **({'formulas': article['formulas']} if article.get('formulas') else {}),
                     **({'figures': article['figures']} if article.get('figures') else {})})


# ---- useful words: met often enough in the novels to be met again, and not so often that everyone knows them
WORDS = LIBRARY.parent / 'site' / 'frequency.mjs'
EVERYDAY, PLAIN, SELDOM = 45, 25, 5
# Old forms and sounds that a reader of today has no use for.
OLD = set('thou thee thy thine hath doth shalt wilt hast art unto oh ah hullo hallo alas nay yea aye ha ho hush pooh fie etc'.split())

# Forms no ending tells, each with its word. They count for it, and stand where it stands.
IRREGULAR = dict(pair.split(':') for pair in (
    'ate:eat bade:bid beaten:beat became:become began:begin begun:begin bent:bend bitten:bite blew:blow blown:blow bore:bear borne:bear bought:buy bound:bind broke:break '
    'broken:break brought:bring built:build burnt:burn caught:catch chosen:choose chose:choose crept:creep drawn:draw drew:draw driven:drive drove:drive drank:drink drunk:drink dug:dig '
    'eaten:eat fallen:fall fed:feed feet:foot fell:fall felt:feel fled:flee flew:fly flown:fly flung:fling forgot:forget forgotten:forget forgave:forgive forgiven:forgive fought:fight '
    'found:find froze:freeze frozen:freeze gave:give geese:goose given:give gone:go grew:grow grown:grow heard:hear held:hold hid:hide hidden:hide hung:hang kept:keep knelt:kneel knew:know known:know '
    'laid:lay lain:lie leant:lean leapt:leap learnt:learn led:lead left:leave lent:lend lit:light lost:lose made:make meant:mean met:meet mice:mouse paid:pay ran:run rang:ring rung:ring '
    'risen:rise rose:rise rode:ride ridden:ride said:say sang:sing sung:sing sank:sink sunk:sink sat:sit saw:see seen:see sent:send shaken:shake shook:shake shone:shine shot:shoot shown:show '
    'slept:sleep slid:slide sold:sell sought:seek spent:spend spoke:speak spoken:speak sprang:spring sprung:spring spun:spin stole:steal stolen:steal stood:stand struck:strike stuck:stick '
    'swam:swim swept:sweep swore:swear sworn:swear swung:swing taken:take taught:teach teeth:tooth thought:think threw:throw thrown:throw told:tell took:take tore:tear torn:tear understood:understand '
    'went:go wept:weep woke:wake woken:wake won:win wore:wear worn:wear wound:wind woven:weave wove:weave written:write wrote:write older:old').split())


def bases(word):
    """What a word may be a form of, likeliest first. site/useful.mjs undoes the same endings."""
    found = []
    for ending, instead in (('ies', 'y'), ('ied', 'y'), ('ily', 'y'), ('es', ''), ('s', ''), ('ed', 'e'), ('ed', ''), ('ing', 'e'), ('ing', ''), ('ly', '')):
        if word.endswith(ending) and len(word) - len(ending) + len(instead) > 1 and not word.endswith('ss'):
            stem = word[:-len(ending)]
            if instead == '' and len(stem) > 3 and stem[-1] == stem[-2] and stem[-1] not in 'aeiouls':
                found.append(stem[:-1])
            found.append(stem + instead)
    return found


def useful_words(novels):
    """Families of words from the texts of the novels: (useful, plainer, met everywhere). Names are left out."""
    counts, small, inside, books = Counter(), Counter(), Counter(), defaultdict(set)
    for index, text in enumerate(novels):
        text = text.replace('’', "'")
        for match in re.finditer(r"[A-Za-z]+(?:'[a-z]+)?", text):
            word, lower = match[0], match[0].lower()
            if "'" in word:
                continue
            counts[lower] += 1
            books[lower].add(index)
            # At the start of a sentence every word has a capital, so those say nothing about names.
            if re.search(r'[a-z,;] $', text[max(0, match.start() - 2):match.start()]):
                inside[lower] += 1
                small[lower] += word[0].islower()
    named = {word for word in counts if small[word] < inside[word] * .6 or not inside[word] and small[word] == 0 and counts[word] < 3}
    family = {}
    for word in sorted(counts, key=lambda word: (word in IRREGULAR, len(word), word)):
        parent = IRREGULAR[word] if IRREGULAR.get(word) in family else next((base for base in bases(word) if base in family and counts[base] * 40 > counts[word]), word)
        family[word] = family[parent] if parent != word else word
    totals, spread = Counter(), defaultdict(set)
    for word, base in family.items():
        if word not in named:
            totals[base] += counts[word]
            spread[base] |= books[word]
    useful, plainer, everywhere = [], [], []
    for form in IRREGULAR:
        if form in counts and family[form] != form:
            totals[form], spread[form] = totals[family[form]], spread[family[form]]
    for word in sorted(totals):
        if word in OLD or word in named:
            continue
        if totals[word] >= EVERYDAY and len(spread[word]) > 3:
            everywhere.append(word)
        elif len(word) > 3 and totals[word] >= SELDOM and (len(spread[word]) > 1 or totals[word] >= SELDOM + 2):
            (plainer if totals[word] >= PLAIN else useful).append(word)
    return useful, plainer, everywhere


def words_file(folder=LIBRARY):
    lessons = [json.loads((folder / f'{novel[0]}.json').read_text(encoding='utf-8'))['lesson'] for novel in NOVELS]
    useful, plainer, everywhere = useful_words(['\n\n'.join(part['text'] for part in lesson['sections']) for lesson in lessons])
    titles = json.dumps([lesson['title'] for lesson in lessons], ensure_ascii=False)
    return ('// Written by `python3 build_library.py --words` from the public-domain novels in library/; not edited by hand.\n'
            f'export const counted = {titles};\n'
            f"export const useful = '{' '.join(useful)}';\n"
            f"export const plainer = '{' '.join(plainer)}';\n"
            f"export const everywhere = '{' '.join(everywhere)}';\n")


# ---- how common a word is: counted in more books than are on the shelf, so that no single one decides
RANKED = 5000
# Numerals, and speech written as it sounds.
NO_WORDS = set('ii iii iv vi vii viii ix xi xii xiii xiv xv xvi xvii xviii xix xx yer tha la le de mee ca em th ter lookin doin goin nothin thinkin comin isn don didn'.split()) | OLD
# Children's books, novels and plain non-fiction of 1868-1925. Only their words are counted; nothing of them is kept.
COUNTED = (45, 113, 514, 74, 1874, 778, 289, 120, 64317, 16389, 8164, 543, 863, 271, 1448, 1450, 157, 11757, 558, 2776, 146, 308, 501, 805, 14314, 754, 20417)
# More forms no ending tells, for telling how hard a text is.
MORE_FORMS = dict(pair.split(':') for pair in (
    "am:be is:be are:be was:be were:be been:be being:be isn:be has:have had:have having:have does:do did:do done:do me:i my:i mine:i myself:i him:he his:he himself:he her:she hers:she herself:she "
    "them:they their:they theirs:they themselves:they us:we our:we ours:we ourselves:we your:you yours:you yourself:you yourselves:you its:it itself:it these:this those:that whom:who whose:who an:a came:come "
    "got:get gotten:get getting:get ran:run sat:sit lay:lie lying:lie dying:die tying:tie shut:shut better:good best:good worse:bad worst:bad more:much most:much less:little least:little further:far farther:far "
    "men:man women:woman children:child wives:wife lives:life knives:knife leaves:leaf wolves:wolf shelves:shelf loaves:loaf thieves:thief halves:half calves:calf oxen:ox selves:self "
    "bred:breed clung:cling cried:cry dealt:deal dreamt:dream fled:flee ground:grind hurt:hurt overheard:overhear shorn:shear shrank:shrink slew:slay slain:slay smelt:smell spat:spit spilt:spill split:split spoilt:spoil "
    "stung:sting strode:stride strove:strive wrung:wring wed:wed withdrew:withdraw undid:undo undone:undo upset:upset awoke:awake dreamed:dream burned:burn learned:learn").split())
COMPARED = ('old young tall small big large long short high low strong weak great little near fast slow quick soft hard light dark bright clear cold warm hot cool deep wide thin thick fat rich poor new kind sweet '
            'fine wise brave clean loud quiet plain sharp smooth rough tight late early easy happy pretty heavy busy lazy lovely merry angry dry wet white black red green blue pale few safe nice rare simple gentle proud strange fair clever fresh').split()


def compared(word):
    """older, oldest; bigger, biggest; happier, happiest"""
    stem = word[:-1] if word.endswith('e') else word[:-1] + 'i' if word.endswith('y') else word + word[-1] if re.fullmatch(r'[^aeiou]*[aeiou][bdgnt]', word) else word
    return stem + 'er', stem + 'est'


# What every reader learned at school before the first book, however rare it was a hundred years ago.
SCHOOL = ('coffee tea milk juice water bread rice noodle egg fish meat chicken beef pork soup salad sandwich hamburger pizza cake cookie candy chocolate sugar salt fruit apple banana orange lemon grape strawberry tomato potato '
          'breakfast lunch dinner restaurant menu kitchen bathroom bedroom sofa table chair desk lamp window door floor wall clock phone telephone computer internet email website video movie film camera photo photograph television radio '
          'music piano guitar song dance sport baseball basketball football soccer tennis swim bicycle bike bus car taxi train station airport plane airplane ticket hotel passport trip travel map street road bridge park zoo museum '
          'library bookstore supermarket store shop market bank hospital doctor nurse dentist police office factory farm farmer school classroom student teacher homework test exam lesson notebook pencil pen eraser ruler bag backpack '
          'book page story word sentence question answer english chinese japanese korean math science history art family father mother parent brother sister son daughter grandfather grandmother uncle aunt cousin baby friend classmate '
          'neighbor monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december spring summer autumn fall winter weather sunny cloudy rainy windy snow '
          'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million zero first second '
          'red orange yellow green blue purple pink brown black white gray color dog cat bird rabbit mouse elephant lion tiger monkey bear pig cow horse sheep duck snake frog bee butterfly ant shirt jacket coat sweater skirt '
          'pants jeans shoe sock hat cap glove umbrella glasses watch gift party birthday holiday vacation picnic weekend hobby game toy ball kite head hair face eye ear nose mouth tooth neck shoulder arm hand finger leg foot knee '
          'happy sad angry tired hungry thirsty sick healthy busy free easy difficult important interesting boring beautiful cute popular expensive cheap clean dirty meeting plan news newspaper magazine letter stamp box key').split()

# What is written and said every day now, and seldom or never was in those books, the commonest first.
# Without them a page of news would look harder than a novel of 1890.
TODAY = ('job problem program project research area data available system community process support technology online site level team media user social public local government policy issue customer business company service provide '
         'include create design product manager economy economic industry market focus skill review result percent app message digital download file screen button search web network code click connect password software device laptop account '
         'major similar current recent recently actually definitely basically specific particular significant significantly potential positive negative effective efficient successful creative individual personal professional national international global '
         'environment environmental energy resource climate pollution traffic transport construction mayor president minister election vote law crime victim evidence expert official scientist researcher professor university college degree education training method '
         'theory analysis model factor function structure section role goal task challenge opportunity solution strategy plan option access impact benefit effect cause risk trend range rate amount total average single multiple various additional '
         'develop reduce increase improve involve require achieve produce protect prevent affect allow avoid compare contain control deliver demand depend describe encourage ensure estimate evaluate generate identify indicate introduce invest maintain '
         'measure monitor occur organize participate perform predict prepare promote publish recommend recover recycle replace represent reveal select solve target transfer update upload share post comment contact respond response react '
         'physical mental medical health stress exercise diet emotion emotional relationship personality opinion attitude behavior pressure anxiety disease virus patient treatment medicine drug cancer surgery therapy vitamin protein calorie fitness '
         'region culture cultural tradition traditional religion generation population citizen immigrant minority gender female male adult teenager childhood parent marriage divorce career salary budget income tax loan credit debt bank insurance fund '
         'employee employer interview resume colleague client meeting schedule deadline document report presentation conference contract brand advertisement campaign consumer purchase discount delivery package factory equipment machine engine battery '
         'electric electronic electricity fuel nuclear solar robot artificial intelligence satellite planet species habitat ocean desert forest earthquake temperature carbon plastic waste chemical material metal quality quantity standard version feature '
         'image text context content source reference article journal author blog channel video audio podcast stream subscribe host guest audience series episode character scene camera studio director actor actress performance concert band album celebrity '
         'fashion style trendy casual comfortable convenient tourist tourism destination flight passenger luggage visa reservation apartment furniture elevator downtown suburb highway truck subway vehicle license accident emergency ambulance rescue safety security '
         'military army weapon peace conflict victory leader leadership freedom justice equality rights politics political politician party debate democracy republic protest reform crisis disaster refugee recession growth billion statistic '
         'athlete coach championship tournament league stadium score competitor competition competitive olympic medal fan gym yoga marathon volunteer charity donate neighborhood grocery snack dessert recipe ingredient vegetable organic frozen microwave refrigerator '
         'approach aspect complex concept define definition element establish exist experience experiment feedback final flexible previous primary prior process relevant respect reward role secondary sector sequence strength survey symbol technique technical theme tool tradition typical unique visual volume').split()


def ranks_file(texts):
    """The families of words from the commonest on. Each book has the same say, and a word that only one of them likes comes late."""
    forms = {**IRREGULAR, **MORE_FORMS, **{form:word for word in COMPARED for form in compared(word)}}
    books = [measure.words_of(text) for text in texts]
    counts, named = Counter(), Counter()
    books = [(Counter(words), names) for words, names, _ in books]
    for found, names in books:
        counts.update(found)
        named.update({name:found[name] for name in names})
    # Said with a capital wherever it stands in most of its places: a name.
    words = [word for word in counts if "'" not in word and len(word) > 1 and named[word] * 2 < counts[word]] + ['i', 'a']
    school, family = {*SCHOOL, *TODAY}, {}
    for word in sorted(set(words) | school | set(forms.values()), key=lambda word: (word in forms, len(word), word)):
        parent = next((form for form in [forms.get(word), *measure.bases(word)] if form in family and form != word), None) if word not in school else None
        # A form is seldom far commoner than its word; where it is, it has a life of its own.
        family[word] = family[parent] if parent and (word in forms or counts[parent] * 12 > counts[word]) else word
    score = Counter()
    for found, _ in books:
        total, share = sum(found.values()), Counter()
        for word, count in found.items():
            base = family.get(word.split("'")[0]) if not word.endswith("n't") else None
            if base: share[base] += count / total
        for base, part in share.items(): score[base] += part ** .5
    order = [word for word in sorted(score, key=lambda word: (-score[word], word)) if word not in NO_WORDS]
    # The words of the schoolroom come among the first thousand, in the order they are met in.
    late = [word for word in dict.fromkeys(SCHOOL) if family[word] == word and word not in set(order[:700])]
    order = [word for word in order if word not in set(late)]
    for index, word in enumerate(sorted(late, key=lambda word: (-score[word], word))): order.insert(min(len(order), 500 + index * 3), word)
    # Those of today are spread from the first thousand to the third.
    late = [word for word in dict.fromkeys(TODAY) if family.get(word, word) == word and word not in set(order[:1000 + 2000 * TODAY.index(word) // len(TODAY)])]
    order = [word for word in order if word not in set(late)]
    for word in late: order.insert(1000 + 2000 * TODAY.index(word) // len(TODAY), word)
    order = order[:RANKED]
    kept = {form:word for form, word in forms.items() if form != word and word in order and form not in order}
    return ('// Written by `python3 build_library.py --ranks`: families of words from the commonest on, counted in public-domain books; not edited by hand.\n'
            f"export const ranked = '{' '.join(order)}';\n"
            '// Forms no ending tells, each with its word.\n'
            f"export const forms = '{' '.join(f'{form}:{word}' for form, word in sorted(kept.items()))}';\n")


def main(only=()):
    if '--ranks' in only:
        texts = ['\n\n'.join(part['text'] for part in json.loads((LIBRARY / f'{novel[0]}.json').read_text(encoding='utf-8'))['lesson']['sections']) for novel in NOVELS]
        measure.RANKS.write_text(ranks_file(texts + [gutenberg_body(gutenberg(number)) for number in COUNTED]), encoding='utf-8')
        return
    if '--words' in only:
        WORDS.write_text(words_file(), encoding='utf-8')
        return
    LIBRARY.mkdir(exist_ok=True)
    jobs = [(slug, lambda args=args: build_novel(*args)) for args in NOVELS for slug in [args[0]]]
    jobs += [(slug, lambda args=args: build_collection(*args)) for args in COLLECTIONS for slug in [args[0]]]
    jobs += [(slug, lambda number=number: build_paper(number)) for slug, number in PAPERS]
    for slug, build in jobs:
        if only and slug not in only: continue
        book = build()
        path = LIBRARY / f'{slug}.json'
        path.write_text(json.dumps(book, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        lesson = book['lesson']
        print(f'{slug}: {len(lesson["sections"])} sections, {len(lesson["text"]):,} characters')


if __name__ == '__main__':
    main(set(sys.argv[1:]))
