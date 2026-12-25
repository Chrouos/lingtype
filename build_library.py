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
"""
import json
import re
import sys
from collections import Counter, defaultdict
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen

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
    chapters = novel_chapters(gutenberg_body(fetch(f'https://www.gutenberg.org/cache/epub/{number}/pg{number}.txt')), heading, titled)
    if len(chapters) < 3:
        raise ValueError(f'{title}: found only {len(chapters)} chapters')
    sections = [part for chapter in chapters for part in split_section(*chapter)]
    return workbook({'title': title, 'category': 'novel', 'authors': [author], 'sections': sections,
                     'license': NOVEL_LICENSE,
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


def main(only=()):
    if '--words' in only:
        WORDS.write_text(words_file(), encoding='utf-8')
        return
    LIBRARY.mkdir(exist_ok=True)
    jobs = [(slug, lambda args=args: build_novel(*args)) for args in NOVELS for slug in [args[0]]]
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
