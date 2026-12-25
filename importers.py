"""Turn documents, web articles and YouTube subtitles into plain English text for practice."""
import codecs
import http.client
import http.cookiejar
import ipaddress
import io
import posixpath
import re
import socket
import time
import unicodedata
import zipfile
from html import unescape
from html.parser import HTMLParser
from urllib.error import URLError
from urllib.parse import parse_qs, quote, unquote, urljoin, urlsplit, urlunsplit
from urllib.request import HTTPCookieProcessor, HTTPHandler, HTTPRedirectHandler, HTTPSHandler, ProxyHandler, Request, build_opener
from xml.etree import ElementTree

MAX_TEXT = 1_000_000
MAX_UNZIPPED = 50_000_000
# The files that only list a book's chapters are read as a whole tree, which takes about forty times their size in memory.
MAX_CONTENTS = 2_000_000
# All chapters together. A megabyte of tags takes a second to read, so an archive of nothing else would take a minute.
MAX_CHAPTERS = 20_000_000
MAX_PAGE = 5_000_000
# A page has this long in all: connecting, redirects and reading together.
FETCH_SECONDS = 30
MAX_PDF_PAGES = 2000


class PdfPageLimitError(ValueError):
    pass


class EpubSpineError(ValueError):
    pass


SKIPPED_TAGS = {'script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside', 'form', 'svg', 'figure', 'button', 'template', 'iframe', 'select'}
EPUB_SKIPPED_TAGS = {'script', 'style', 'noscript', 'nav', 'form', 'button', 'template', 'iframe', 'select'}
# Citation marks such as [1] or [citation needed] are not prose, and nothing after "References" is either.
# The brackets are matched first and their content after, so a page full of "[" is still read only once.
BRACKETED = re.compile(r'\[([^\[\]]*)\]')
CITATION = re.compile(r'\d+|[a-z]? ?\d+|notes?(?: (?:\d+|[a-z]))?|edit|(?:[\w-]+ ){0,3}(?:citations?|sources?|references?|clarification|verification|quotation|attribution|explanation|elaboration|definition|translation|example|context|pages?|page number|update|specify) needed', re.IGNORECASE)
RAISED_LETTER = re.compile(r'\s*\[\s*[a-z]\s*\](\s*)', re.IGNORECASE)
END_HEADINGS = {'see also', 'references', 'notes', 'external links', 'bibliography', 'further reading', 'sources', 'footnotes', 'citations', 'notes and references'}
BLOCK_TAGS = {'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'dd', 'dt', 'figcaption', 'td', 'th'}
# These start on a line of their own even inside one of the blocks above.
LINE_TAGS = {'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'nav', 'figure', 'form', 'fieldset', 'address', 'details', 'summary', 'hgroup', 'center', 'table', 'tr', 'th', 'caption', 'ul', 'ol', 'dl', 'hr'}
# In these the lines become paragraphs; a heading or a table cell stays in one piece.
SPLIT_BLOCKS = {'p', 'li', 'blockquote', 'dd'}


def tidy(text):
    text = text.replace('\r\n', '\n').replace('\r', '\n').replace(' ', ' ')
    paragraphs = [re.sub(r'\s+', ' ', part).strip() for part in re.split(r'\n\s*\n', text)]
    return '\n\n'.join(part for part in paragraphs if part)


def without_citations(text):
    last = 0  # where the footnote mark before this one ended

    def replace(match):
        nonlocal last
        inside, start, end = ' '.join(match.group(1).split()), match.start(), match.end()
        note = CITATION.fullmatch(inside)
        if not note and len(inside) == 1 and inside.isalpha() and not text[end:end + 1].isalnum():
            # A single letter is a footnote when it hangs on the text before it: "was right[a]", but not "that [I] was" or "friend[s]".
            before, opening = text[start - 1:start], text[start - 2:start - 1]
            hangs = before and not before.isspace() and before not in '\u201c\u2018([{-\u2013\u2014/' and not (before in '"\'' and (not opening or opening.isspace()))
            note = hangs and not (inside == 's' and before.isalpha()) or last and not text[last:start].strip()
        if not note:
            return match.group()
        last = end
        return ''

    return BRACKETED.sub(replace, text)


def too_long():
    return ValueError('文字超過 100 萬字元，請先刪減後再匯入。')


def checked(result):
    if not result['text'].strip():
        raise ValueError('找不到可以練習的英文文字。')
    if len(result['text']) > MAX_TEXT:
        raise too_long()
    return result


class ReadableParser(HTMLParser):
    """Collects the paragraphs of a page, preferring its <article> or <main> over menus and footers."""

    def __init__(self, preserve_book_text=False, read_forms=False):
        super().__init__(convert_charrefs=True)
        self.preserve_book_text = preserve_book_text
        self.skipped_tags = EPUB_SKIPPED_TAGS if preserve_book_text else SKIPPED_TAGS - {'form'} if read_forms else SKIPPED_TAGS
        # A form is left out, unless the whole page turns out to be inside one.
        self.forms = 0
        self.form_seen = self.form_holds_page = False
        self.in_body = False
        self.loose = []
        self.skip = 0
        self.depth = {'article': 0, 'main': 0}
        self.block = None
        self.parts = {'article': [], 'main': [], 'body': []}
        self.headings = []
        self.title = ''
        self.meta_title = ''
        self.in_title = self.own_title = False
        self.drawings = 0
        self.raised = None  # where in the text the superscript being read began

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in BLOCK_TAGS or tag in ('body', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'figure', 'br') or tag in self.skipped_tags:
            self.flush_loose()
        if tag == 'body':
            self.in_body = True
        if tag == 'meta' and attrs.get('property') == 'og:title':
            self.meta_title = attrs.get('content') or ''
        if tag == 'svg':
            self.drawings += 1
        if tag == 'title':
            # An icon has a title too, but only the first one outside of drawings names the page.
            self.in_title, self.own_title = True, not self.drawings and not self.title.strip()
        if tag in LINE_TAGS:
            self.new_line()
        if tag in self.skipped_tags:
            self.skip += 1
        if tag == 'form':
            self.forms += 1
            self.form_seen = True
        if tag in self.depth and self.forms:
            self.form_holds_page = True
        if tag in self.depth:
            self.depth[tag] += 1
        if tag in BLOCK_TAGS and not self.skip:
            self.flush()
            self.block = (tag, [])
        if tag == 'br' and self.block:
            self.block[1].append(' ')
        if tag == 'sup':
            self.raised = len(self.block[1] if self.block else self.loose)

    def handle_endtag(self, tag):
        if tag in ('body', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'figure'):
            self.flush_loose()
        if tag == 'sup' and self.raised is not None:
            # A raised letter is a footnote mark wherever it stands, so it is written as one that is always recognised.
            chunks = self.block[1] if self.block else self.loose
            mark = RAISED_LETTER.fullmatch(''.join(filter(None, chunks[self.raised:])))
            if mark and not self.preserve_book_text:
                chunks[self.raised:] = ['[1]' + mark.group(1)]
            self.raised = None
        if tag in ('title', 'svg'):
            self.in_title = False
        if tag == 'svg' and self.drawings:
            self.drawings -= 1
        if tag == 'form' and self.forms:
            self.forms -= 1
        # A paragraph never closed still belongs to the article that ends here.
        if tag in BLOCK_TAGS or tag in self.depth and not self.skip:
            self.flush()
        if tag in self.skipped_tags and self.skip:
            self.skip -= 1
        if tag in LINE_TAGS:
            self.new_line()
        if tag in self.depth and self.depth[tag]:
            self.depth[tag] -= 1
        if tag == 'body':
            self.in_body = False

    def handle_data(self, data):
        if self.in_title:
            if self.own_title:
                self.title += data
        elif self.block and not self.skip:
            self.block[1].append(data)
        elif (self.in_body or (not self.preserve_book_text and any(self.depth.values()))) and not self.skip:
            self.loose.append(data)

    def new_line(self):
        # Kept in one piece until the end, so that short lines are counted together.
        if not self.skip:
            (self.block[1] if self.block else self.loose).append(None)

    @staticmethod
    def lines(chunks, gap='\n\n'):
        lines, line = [], []
        for chunk in [*chunks, None]:
            if chunk is not None:
                line.append(chunk)
            elif line:
                lines.append(re.sub(r'\s+', ' ', ''.join(line)).strip())
                line = []
        return gap.join(filter(None, lines))

    def flush_loose(self):
        text = self.lines(self.loose)
        self.loose.clear()
        self.raised = None
        if not text:
            return
        for scope in ('article', 'main'):
            if self.depth[scope]:
                self.parts[scope].append(text)
        self.parts['body'].append(text)

    def flush(self):
        if not self.block:
            return
        tag, chunks = self.block
        self.block = self.raised = None
        text = self.lines(chunks, '\n\n' if tag in SPLIT_BLOCKS else ' ')
        if not text:
            return
        if tag in ('h1', 'h2', 'h3'):
            self.headings.append(text)
        for scope in ('article', 'main'):
            if self.depth[scope]:
                self.parts[scope].append(text)
        self.parts['body'].append(text)

    def result(self, *, preserve_book_text=False):
        self.flush()
        self.flush_loose()
        # EPUB spine documents are already selected in reading order; prose
        # outside an inner article/main is still part of that book page.
        paragraphs = self.parts['body']
        selected_scope = False
        if not preserve_book_text:
            # For general web pages, prefer a substantial article over menus.
            body_size = sum(len(part) for part in paragraphs)
            for scope in ('article', 'main'):
                scope_size = sum(len(part) for part in self.parts[scope])
                if scope_size and scope_size >= body_size * 0.3:
                    paragraphs = self.parts[scope]
                    selected_scope = True
                    break
        if not preserve_book_text:
            headings = set(self.headings)
            for index, part in enumerate(paragraphs):
                if part in headings and part.lower().strip(' :') in END_HEADINGS:
                    paragraphs = paragraphs[:index]
                    break
            # Short dialogue and captions inside an explicit article are prose,
            # even when they contain fewer than four words.
            paragraphs = [without_citations(part).strip() for part in paragraphs if selected_scope or len(part.split()) >= 4 or part in headings]
        title = (self.meta_title or self.title or (self.headings[0] if self.headings else '')).strip()
        return {'title': re.sub(r'\s+', ' ', title)[:100], 'text': tidy('\n\n'.join(paragraphs))}


def html_to_text(html, *, preserve_book_text=False):
    def read(**options):
        parser = ReadableParser(preserve_book_text=preserve_book_text, **options)
        parser.feed(html)
        parser.close()
        return parser, parser.result(preserve_book_text=preserve_book_text)

    parser, result = read()
    # Some sites wrap the whole page in one form. Forms for searching, signing in or commenting stay out.
    if not preserve_book_text and parser.form_seen and (parser.form_holds_page or not result['text'].strip()):
        result = read(read_forms=True)[1]
    return result


# Browsers read Latin-1 and ASCII as this too, and give the five bytes it leaves undefined the character of the same number.
WINDOWS_1252 = ''.join(bytes([byte]).decode('cp1252', 'ignore') or chr(byte) for byte in range(256))


def decode_windows(data):
    return codecs.charmap_decode(data, 'strict', WINDOWS_1252)[0]


def decode(data):
    # An arbitrary even-length byte stream can decode as native-endian UTF-16
    # without raising, producing unrelated characters. Require a byte-order
    # mark or a strong zero-byte pattern before trying UTF-16.
    has_bom = data.startswith((b'\xff\xfe', b'\xfe\xff'))
    encodings = ('utf-16',) if has_bom else ('utf-8-sig',)
    if not has_bom and len(data) >= 4 and len(data) % 2 == 0:
        # Common BOM-less UTF-16 English text has zeros on one byte lane.
        # Require a strong asymmetric signal before attempting to decode it.
        sample = data[:4096]
        even, odd = sample[::2], sample[1::2]
        even_ratio, odd_ratio = even.count(0) / len(even), odd.count(0) / len(odd)
        encoding = 'utf-16-le' if odd_ratio >= 0.3 and even_ratio <= 0.05 else 'utf-16-be' if even_ratio >= 0.3 and odd_ratio <= 0.05 else None
        if encoding:
            try:
                return data.decode(encoding)
            except UnicodeDecodeError:
                pass
    for encoding in encodings:
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return decode_windows(data)


def open_zip(data):
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except Exception as error:  # a damaged index raises many kinds of error
        raise ValueError('檔案格式無法讀取。') from error
    if sum(info.file_size for info in archive.infolist()) > MAX_UNZIPPED:
        raise ValueError('檔案解壓縮後過大，無法匯入。')
    return archive


def read_member(archive, name, limit=MAX_UNZIPPED):
    """One file of an archive; a KeyError still means that it is not there."""
    if archive.getinfo(name).file_size > limit:
        raise ValueError('檔案解壓縮後過大，無法匯入。')
    try:
        return archive.read(name)
    except Exception as error:  # a wrong checksum, a broken stream, a password or an unknown compression
        raise ValueError('檔案已損毀或受密碼保護，無法讀取。請重新下載或另存後再匯入。') from error


WORD = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
MARKUP = '{http://schemas.openxmlformats.org/markup-compatibility/2006}'
WORD_SPECIAL = {f'{WORD}tab': ' ', f'{WORD}br': ' ', f'{WORD}cr': ' ', f'{WORD}noBreakHyphen': '-'}
# Track Changes keeps text that was deleted, and leaves a copy where moved text used to be.
WORD_REMOVED = {f'{WORD}del', f'{WORD}moveFrom'}
WORD_MARK = [f'{WORD}p', f'{WORD}pPr', f'{WORD}rPr']  # where the end of a paragraph is described


class WordText:
    """Collects the text of a Word document while it is parsed; a tree of its elements would take forty times its size in memory.

    Text boxes can contain paragraphs nested inside another paragraph. A None
    marks each boundary in document order, so they are not copied into the
    parent and then emitted a second time. A False ends a paragraph whose end
    was removed: the next one continues it.
    """

    def __init__(self):
        self.out = []
        self.depth = self.size = 0
        self.in_text = False
        self.path = []
        self.joined = []  # for each paragraph being read, whether its end was removed
        self.removed = 0  # how many elements deep in removed text
        # The alternatives being read, outermost first, and one record for each branch inside them.
        self.stack = []

    def doctype(self, *_):
        raise ElementTree.ParseError('no document type is allowed here')

    def start(self, tag, _attrs):
        if self.removed or tag in WORD_REMOVED:
            if not self.removed and self.path[-3:] == WORD_MARK:
                self.joined[-1] = True
            self.removed += 1
            self.in_text = False
            return
        self.path.append(tag)
        self.in_text = tag == f'{WORD}t'
        inside = self.stack[-1] if self.stack else None
        if inside and 'branches' in inside:
            # Anything else directly inside AlternateContent is skipped, as is all it contains.
            branch = {'kind': tag, 'level': 1, 'out': [], 'written': False}
            if tag in (f'{MARKUP}Choice', f'{MARKUP}Fallback'):
                inside['branches'].append(branch)
            self.stack.append(branch)
            self.out = branch['out']
        elif inside:
            inside['level'] += 1
        if tag == f'{MARKUP}AlternateContent':
            if len(self.stack) >= 100:
                raise ElementTree.ParseError('alternatives nested too deeply')
            self.stack.append({'branches': [], 'outer': self.out})
        elif tag == f'{WORD}p':
            self.out.append(None)
            self.depth += 1
            self.joined.append(False)
        elif tag == f'{WORD}tbl':
            self.stop_joining()
        elif self.depth and tag in WORD_SPECIAL:
            self.out.append(WORD_SPECIAL[tag])

    def data(self, text):
        if not self.in_text:
            return
        if self.stack:
            self.stack[-1]['written'] = self.stack[-1]['written'] or bool(text.strip())
        if self.depth:
            self.out.append(text)
            if not self.stack:
                # Tidying only removes spaces, so this much is certain to be refused later.
                self.size += sum(map(len, text.split()))
                if self.size > MAX_TEXT:
                    raise too_long()

    def end(self, tag):
        self.in_text = False
        if self.removed:
            self.removed -= 1
            return
        self.path.pop()
        if tag == f'{WORD}p':
            self.out.append(False if self.joined.pop() else None)
            self.depth -= 1
        elif tag in (f'{WORD}tc', f'{WORD}txbxContent'):
            self.stop_joining()
        elif tag == f'{MARKUP}AlternateContent':
            self.choose(self.stack.pop())
        inside = self.stack[-1] if self.stack else None
        if inside and 'branches' not in inside:
            inside['level'] -= 1
            if not inside['level']:
                self.stack.pop()

    def stop_joining(self):
        # Nothing continues into a table, or out of its cell or box.
        if self.out and self.out[-1] is False:
            self.out[-1] = None

    def choose(self, group):
        # Choice and Fallback are alternative renderings of the same content.
        # Prefer a choice containing text, then a fallback when available.
        choices = [branch for branch in group['branches'] if branch['kind'] == f'{MARKUP}Choice']
        fallback = next((branch for branch in group['branches'] if branch['kind'] == f'{MARKUP}Fallback'), None)
        chosen = next((branch for branch in choices if branch['written']), None) or fallback or next(iter(choices), None)
        self.out = group['outer']
        if self.stack:
            self.stack[-1]['written'] = self.stack[-1]['written'] or any(branch['written'] for branch in group['branches'])
        if chosen and chosen['out']:
            self.out.append(chosen['out'])

    def close(self):
        paragraphs, chunks, waiting, joining = [], [], [iter([self.out, None, None])], False
        while waiting:
            for piece in waiting[-1]:
                if isinstance(piece, list):
                    waiting.append(iter(piece))
                    break
                if piece:
                    chunks.append(piece)
                elif piece is False:
                    joining = True
                elif joining and piece is None:
                    joining = False
                elif chunks and piece is None:
                    paragraphs.append(''.join(chunks))
                    chunks.clear()
            else:
                waiting.pop()
        return paragraphs


def docx_to_text(data):
    archive = open_zip(data)
    try:
        parser = ElementTree.XMLParser(target=WordText())
        parser.feed(read_member(archive, 'word/document.xml'))
        paragraphs = parser.close()
    except (KeyError, ElementTree.ParseError) as error:
        raise ValueError('Word 檔案內容無法讀取。') from error
    return {'title': '', 'text': tidy('\n\n'.join(part for part in paragraphs if part.strip()))}


def epub_to_text(data):
    """Each chapter of the book's reading order becomes a section; covers and contents pages are skipped."""
    archive = open_zip(data)
    try:
        container = ElementTree.fromstring(read_member(archive, 'META-INF/container.xml', MAX_CONTENTS))
        opf_path = next(node.get('full-path') for node in container.iter() if node.tag.endswith('rootfile'))
        if not isinstance(opf_path, str) or not opf_path:
            raise ValueError('EPUB 檔案內容無法讀取。')
        if urlsplit(opf_path).scheme or urlsplit(opf_path).netloc:
            raise EpubSpineError('EPUB 書籍路徑無效。')
        opf_path = unquote(opf_path)
        if re.match(r'^[A-Za-z][A-Za-z0-9+.-]*://', opf_path) or opf_path.startswith('/') or '\\' in opf_path or '\0' in opf_path or posixpath.normpath(opf_path) == '..' or posixpath.normpath(opf_path).startswith('../'):
            raise EpubSpineError('EPUB 書籍路徑無效。')
        opf = ElementTree.fromstring(read_member(archive, opf_path, MAX_CONTENTS))
    except (KeyError, StopIteration, ElementTree.ParseError) as error:
        raise ValueError('EPUB 檔案內容無法讀取。') from error
    base = posixpath.dirname(opf_path)
    manifest = {node.get('id'): node for node in opf.iter() if node.tag.endswith('}item')}
    def local_path(href):
        if not isinstance(href, str):
            return None
        parsed = urlsplit(href)
        if parsed.scheme or parsed.netloc or not parsed.path:
            return None
        path = unquote(parsed.path)
        if re.match(r'^[A-Za-z][A-Za-z0-9+.-]*://', path) or path.startswith('/') or '\\' in path or '\0' in path:
            return None
        resolved = posixpath.normpath(posixpath.join(base, path))
        return None if resolved == '..' or resolved.startswith('../') else resolved
    covers = {path for node in opf.iter() if node.tag.endswith('}reference') and 'cover' in node.get('type', '').lower().split() if (path := local_path(node.get('href')))}
    book_title = next((node.text for node in opf.iter() if node.tag.endswith('}title') and node.text), '')
    sections, seen, size, left = [], set(), 0, MAX_CHAPTERS
    for ref in (node.get('idref') for node in opf.iter() if node.tag.endswith('}itemref')):
        item = manifest.get(ref)
        if item is None:
            raise EpubSpineError('EPUB 閱讀順序引用了不存在的章節。')
        path = local_path(item.get('href'))
        if 'nav' in (item.get('properties') or '').split():
            continue
        if not path:
            raise EpubSpineError('EPUB 章節路徑無效。')
        # A chapter is read once, however often the reading order names it.
        if path in covers or path in seen:
            continue
        seen.add(path)
        try:
            chapter = read_member(archive, path, left)
            left -= len(chapter)
            page = html_to_text(decode(chapter), preserve_book_text=True)
        except KeyError as error:
            raise EpubSpineError('EPUB 閱讀順序中的章節檔案不存在。') from error
        if not page['text'].strip():
            continue
        size += len(page['text']) + (2 if sections else 0)
        if size > MAX_TEXT:
            raise too_long()
        title = page['title'] if page['title'] and page['title'] != book_title else f'{len(sections) + 1}'
        sections.append({'title': title[:100], 'text': page['text']})
    return {'title': book_title.strip()[:100], 'text': '\n\n'.join(section['text'] for section in sections), 'sections': sections}


def pdf_page_text(page):
    """Omit explicitly marked artifacts only when extraction can be aligned exactly.

    Repeated lines and sequential numbers alone are not proof of headers or
    page numbers. Preserve all text when marked-content boundaries are unclear.
    """
    stack, chunks = [], []
    state = {'in_text':False, 'artifact':False, 'operator':None, 'unsafe':False}

    def before(operator, operands, _cm, _tm):
        state['operator'] = operator
        if operator in (b'BMC', b'BDC'):
            if state['in_text'] or len(stack) >= 100:
                state['unsafe'] = True
            stack.append((stack[-1] if stack else False) or bool(operands and str(operands[0]) == '/Artifact'))
        elif operator == b'EMC':
            if state['in_text'] or not stack:
                state['unsafe'] = True
            if stack:
                stack.pop()
        elif operator == b'BT':
            if state['in_text']:
                state['unsafe'] = True
            state['in_text'] = True
            state['artifact'] = bool(stack and stack[-1])
        elif operator == b'ET' and not state['in_text']:
            state['unsafe'] = True
        elif operator == b'Do':
            # Nested form content can interleave visitor callbacks.
            state['unsafe'] = True

    def after(operator, _operands, _cm, _tm):
        if operator == b'ET':
            state['in_text'] = False
            state['artifact'] = False

    def visit(text, _cm, _tm, _font, _size):
        if len(chunks) >= 100000:
            state['unsafe'] = True
            return
        # BT can flush text preceding the current marked-content section.
        marked = state['in_text'] and state['artifact'] and state['operator'] != b'BT'
        chunks.append((text, marked))

    text = page.extract_text(visitor_operand_before=before, visitor_operand_after=after, visitor_text=visit) or ''
    if state['unsafe'] or state['in_text'] or stack or ''.join(part for part, _ in chunks) != text:
        return text
    return ''.join(part for part, marked in chunks if not marked)


def pdf_to_text(data):
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(data))
        if len(reader.pages) > MAX_PDF_PAGES:
            raise PdfPageLimitError(f'PDF 超過 {MAX_PDF_PAGES} 頁，請先拆分後再匯入。')
        pages = [pdf_page_text(page) for page in reader.pages]
    except ImportError as error:
        raise RuntimeError('尚未安裝 pypdf，請執行 python -m pip install --target .deps -r requirements.txt。') from error
    except PdfPageLimitError:
        raise
    except Exception as error:
        raise ValueError('PDF 內容無法讀取，可能是掃描圖片或受密碼保護。') from error
    # Each page with text becomes a section that remembers its page number, so the reader can show the page beside it.
    sections = []
    for number, page in enumerate(pages, 1):
        # A line-ending hyphen may be part of a real compound such as
        # "well-known". The extracted text alone cannot tell it apart from
        # discretionary hyphenation, so preserve the original character.
        page = re.sub(r'(\w)-\n(\w)', r'\1-\2', page)
        # Some paper fonts draw the colon after a figure or table number as an unrelated symbol.
        page = re.sub(r'\b((?:Figure|Fig\.|Table)\s*\d+)\s*\u22c3[\ufe00-\ufe0f]?', r'\1:', page)
        # A line that ends a sentence and is shorter than the page measure usually ends a paragraph.
        page = tidy(re.sub(r'([.!?"”])\n(?=[A-Z“"])', r'\1\n\n', page))
        if page:
            sections.append({'title': f'p. {number}', 'text': page, 'page': number})
    title = ''
    try:
        title = str((reader.metadata or {}).get('/Title') or '')
    except Exception:
        pass
    return {'title': title.strip()[:100], 'text': '\n\n'.join(section['text'] for section in sections),
            **({'sections': sections} if len(sections) > 1 else {}), **({'pages': [s['page'] for s in sections]} if sections else {})}


# The tags of captions, and the positions some SRT files carry over from other formats, as in "{\an8}".
SUBTITLE_MARKUP = re.compile(r'</?(?:i|b|u|s|font|span|c|v|lang|ruby|rt)(?:[\s.][^<>]*)?>|<\d{2}:\d{2}(?::\d{2})?\.\d{3}>|\{\\[^{}]*\}', re.IGNORECASE)

# Lines of a caption that hold only sounds in brackets, as in "[door opens]" or "- (applause)", or music signs. A note may run over
# two lines; its longest length keeps brackets never closed from being searched to the end each time.
SOUND_NOTES = re.compile(r'^(?:[GAP\u2013\u2014-]|>>)*(?:(?:\[[^\[\]]{0,300}\]|\([^()]{0,300}\)|\uff08[^\uff08\uff09]{0,300}\uff09|[\u2669-\u266c])[GAP]*)+$'
                         .replace('GAP', r' \t\xa0\u2000-\u200f\u202f\u3000\ufeff'), re.MULTILINE)


def subtitle_to_text(data):
    blocks = re.split(r'\n\s*\n', decode(data).replace('\r\n', '\n').replace('\r', '\n'))
    lines, spoken = [], []
    last_cue = None
    def seconds(stamp):
        total = 0
        for part in stamp.replace(',', '.').split(':'):
            total = total * 60 + float(part)
        return total
    for block in blocks:
        rows = block.strip().split('\n')
        timing = next((i for i, row in enumerate(rows) if '-->' in row), None)
        if timing is None:
            continue
        shown = unescape(SUBTITLE_MARKUP.sub('', '\n'.join(rows[timing + 1:])))
        text = re.sub(r'\s+', ' ', shown).strip()
        if text:
            times = re.match(r'^((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d+:)?\d{2}:\d{2}[.,]\d{3})', rows[timing].strip())
            start, end = (seconds(times.group(1)), seconds(times.group(2))) if times else (None, None)
            cue = (text, start, end)
            if not times or cue != last_cue:
                lines.append(text)
                spoken.append(re.sub(r'\s+', ' ', SOUND_NOTES.sub('', shown)).strip())
            last_cue = cue if times else None
    # A file of nothing but notes is kept as it is.
    lines = list(filter(None, spoken)) or lines
    return {'title': '', 'text': captions_to_text([{'text': line, 'start': i * 3.0, 'duration': 3.0} for i, line in enumerate(lines)], preserve_text=True)}


def extract_file(name, data):
    suffix = posixpath.splitext(name.lower())[1]
    if suffix in ('.txt', '.md', '.markdown', '.text'):
        result = {'title': '', 'text': tidy(decode(data))}
    elif suffix in ('.html', '.htm', '.xhtml'):
        result = html_to_text(decode(data))
    elif suffix == '.docx':
        result = docx_to_text(data)
    elif suffix == '.epub':
        result = epub_to_text(data)
    elif suffix == '.pdf':
        result = pdf_to_text(data)
    elif suffix in ('.srt', '.vtt'):
        result = subtitle_to_text(data)
    else:
        raise ValueError('不支援這種檔案，請選擇 TXT、MD、PDF、DOCX、EPUB、HTML、SRT 或 VTT。')
    result['title'] = result['title'] or posixpath.splitext(posixpath.basename(name))[0][:100]
    return checked(result)


# Web pages: only public addresses, so the server cannot be pointed at the local network.
def request_url(url):
    """The address as it is sent: ASCII only, with what is already escaped left alone."""
    try:
        parts = urlsplit(url.strip())
        host, port = unquote(parts.hostname or ''), parts.port
        host = host if host.isascii() else host.encode('idna').decode('ascii').lower()
    except ValueError as error:
        raise ValueError('這個網址的格式不正確。') from error
    if parts.scheme not in ('http', 'https') or not host or parts.username or parts.password:
        raise ValueError('請輸入 http 或 https 網址。')
    if not re.fullmatch(r'[0-9A-Za-z._-]+|[0-9A-Fa-f:.]+', host):
        raise ValueError('這個網址的格式不正確。')
    escape = lambda text, safe: quote(re.sub(r'%(?![0-9A-Fa-f]{2})', '%25', text), safe="%/:@!$&'()*+,;=~" + safe, errors='replace')
    netloc = (f'[{host}]' if ':' in host else host) + (f':{port}' if port else '')
    return urlunsplit((parts.scheme, netloc, escape(parts.path, ''), escape(parts.query, '?'), ''))


def resolve_public_url(url):
    parts = urlsplit(url.strip())
    if parts.scheme not in ('http', 'https') or not parts.hostname or parts.username or parts.password:
        raise ValueError('請輸入 http 或 https 網址。')
    try:
        addresses = {info[4][0] for info in socket.getaddrinfo(parts.hostname, parts.port or (443 if parts.scheme == 'https' else 80))}
    except (socket.gaierror, UnicodeError) as error:
        raise ValueError('找不到這個網址的伺服器。') from error
    if not addresses or not all(ipaddress.ip_address(address.split('%')[0]).is_global for address in addresses):
        raise ValueError('不能匯入本機或內部網路的網址。')
    return url.strip(), sorted(addresses)[0]


def public_url(url):
    return resolve_public_url(url)[0]


class PublicRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # urllib would also follow a redirect to ftp, which none of the checks here see.
        return super().redirect_request(req, fp, code, msg, headers, request_url(urljoin(req.full_url, newurl)))


class Allowance:
    """What one import may use in all, over every redirect. A timeout alone starts again with each byte that arrives."""

    def __init__(self):
        self.until = time.monotonic() + FETCH_SECONDS
        self.bytes = 2 * MAX_PAGE

    def seconds(self, most):
        left = self.until - time.monotonic()
        if left <= 0:
            raise TimeoutError('網站回應太慢，請稍後重試。')
        return left if most is None else min(left, most)


class AllowedReader(io.RawIOBase):
    def __init__(self, raw, sock, allowance):
        self.raw, self.sock, self.allowance, self.timeout = raw, sock, allowance, sock.gettimeout()

    def readable(self):
        return True

    def readinto(self, buffer):
        self.sock.settimeout(self.allowance.seconds(self.timeout))
        count = self.raw.readinto(buffer)
        self.allowance.bytes -= count or 0
        if self.allowance.bytes < 0:
            raise ValueError('網頁超過 5 MB，無法匯入。')
        return count

    def close(self):
        self.raw.close()
        super().close()


class CookieRules(http.cookiejar.DefaultCookiePolicy):
    """The rules of browsers: a cookie goes back to the host that set it, and to others only within a domain it names."""

    def __init__(self):
        super().__init__(strict_domain=True, strict_ns_domain=self.DomainStrictNonDomain)
        # Few servers accept longer headers, and sending more could outlast the time of the import.
        self.left = 16_000

    def set_ok(self, cookie, request):
        text = cookie.name + (cookie.value or '')
        if re.search(r'[\x00-\x1f\x7f]', text) or len(text) > self.left or not super().set_ok(cookie, request):
            return False
        self.left -= len(text)
        return True


def public_opener():
    # Validate each request, including redirects, and connect to the validated IP.
    allowance = Allowance()
    # Some sites set a cookie and redirect to the same address until it comes back. No other import sees it.
    cookies = HTTPCookieProcessor(http.cookiejar.CookieJar(CookieRules()))

    class Response(http.client.HTTPResponse):
        def __init__(self, sock, *args, **kwargs):
            super().__init__(sock, *args, **kwargs)
            self.fp = io.BufferedReader(AllowedReader(self.fp.detach(), sock, allowance))

    class CheckedHTTP(HTTPHandler):
        def http_open(self, req):
            _, address = resolve_public_url(req.full_url)
            port = urlsplit(req.full_url).port or 80
            class Connection(http.client.HTTPConnection):
                response_class = Response
                def connect(self):
                    self.timeout = allowance.seconds(self.timeout)
                    super().connect()
            return self.do_open(lambda host, **kw: Connection(address, port, **kw), req)

    class CheckedHTTPS(HTTPSHandler):
        def https_open(self, req):
            parts = urlsplit(req.full_url)
            _, address = resolve_public_url(req.full_url)
            class Connection(http.client.HTTPSConnection):
                response_class = Response
                def connect(self):
                    sock = socket.socket(socket.AF_INET6 if ':' in address else socket.AF_INET, socket.SOCK_STREAM)
                    try:
                        sock.settimeout(allowance.seconds(self.timeout))
                        sock.connect((address, parts.port or 443))
                        sock.settimeout(allowance.seconds(self.timeout))
                        self.sock = self._context.wrap_socket(sock, server_hostname=parts.hostname)
                    except BaseException:
                        sock.close()
                        raise
            return self.do_open(Connection, req, context=self._context)

    return build_opener(ProxyHandler({}), CheckedHTTP(), CheckedHTTPS(), PublicRedirect(), cookies)


def fetch_article(url, opener=None):
    request = Request(request_url(url), headers={'User-Agent': 'Mozilla/5.0 (Lingtype personal reading tool)', 'Accept': 'text/html,application/xhtml+xml'})
    try:
        with (opener or public_opener()).open(request, timeout=20) as response:
            kind = response.headers.get('Content-Type', '')
            if 'html' not in kind:
                raise ValueError('這個網址不是網頁文章。')
            content = response.read(MAX_PAGE + 1)
            if len(content) > MAX_PAGE:
                raise ValueError('網頁超過 5 MB，無法匯入。')
            charset = response.headers.get_content_charset()
    except http.client.HTTPException as error:
        raise URLError('網站的回應不完整或格式不正確。') from error
    except URLError as error:
        # urllib wraps a timeout only when it happens while connecting.
        if isinstance(error.reason, TimeoutError):
            raise TimeoutError('網站回應太慢，請稍後重試。') from error
        raise
    except TimeoutError as error:
        raise TimeoutError('網站回應太慢，請稍後重試。') from error
    # Many pages omit an HTTP charset but declare one in a meta tag; others
    # are legacy Windows text with no declaration at all. Avoid silently
    # replacing every non-UTF-8 byte in those pages.
    if not charset:
        for meta in re.findall(br'<meta\b[^>]*>', content[:4096], re.IGNORECASE):
            match = re.search(br'\bcharset\s*=[\s"\']*([\w.-]+)', meta, re.IGNORECASE)
            if match:
                charset = match.group(1).decode('ascii')
                break
    if content.startswith((b'\xff\xfe', b'\xfe\xff', b'\xef\xbb\xbf')):
        text = decode(content)
    elif charset:
        try:
            encoding = codecs.lookup(charset).name
            # Host-name encodings are no page's, and punycode takes minutes for a few megabytes.
            if encoding in ('punycode', 'idna'):
                text = decode(content)
            elif encoding in ('iso8859-1', 'ascii', 'cp1252'):
                text = decode_windows(content)
            else:
                text = content.decode(charset, errors='replace')
        except (LookupError, UnicodeError):
            text = decode(content)
    else:
        text = decode(content)
    result = html_to_text(text)
    # Shown to the reader as it was typed; the browser refuses only addresses with spaces in them.
    result['sourceUrl'] = re.sub(r'[\s\ufeff]', lambda space: quote(space.group()), re.sub(r'[\t\r\n]', '', url.strip()))
    return checked(result)


# YouTube subtitles.
def youtube_id(url):
    parts = urlsplit(url.strip())
    host = (parts.hostname or '').lower()
    if host == 'youtu.be':
        candidate = parts.path.strip('/').split('/')[0]
    elif host in ('youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'):
        candidate = parse_qs(parts.query).get('v', [''])[0]
        match = re.match(r'/(?:shorts|embed|live)/([^/?#]+)', parts.path)
        if match:
            candidate = match.group(1)
    else:
        return None
    return candidate if re.fullmatch(r'[A-Za-z0-9_-]{11}', candidate or '') else None


# What may end a sentence: its marks, any quotes and brackets after them, and the space that follows, if there is one.
SENTENCE_END = re.compile('(?<![.!?\u2026])([.!?\u2026]+)(["\'\u2018-\u201f()\\[\\]{}]*)\\s*')
SENTENCE_GOES_ON = tuple('.!?\u2026,:;-\u2012\u2013\u2014\u2015\u2212')
# The same keyboard equivalents as typeable() in site/sentences.mjs, so sentence keys match the browser's.
KEYBOARD = [('[\u2018\u2019\u201a\u201b\u2032\u00b4\u02bc]', "'"), ('[\u201c\u201d\u201e\u201f\u2033]', '"'), ('[\u2010-\u2015\u2212]', '-'), ('\u2026', '...'), ('[\u00a0\u2007\u202f\u2009\u200a]', ' '), ('[\u200b\u200c\u200d\ufeff\u00ad\ufe00-\ufe0f]', ''),
            ('[\U0001d400-\U0001d7ff\ufb00-\ufb06]', lambda match: unicodedata.normalize('NFKC', match.group())), ('\u223c', '~'), (r'\u2022\s*', ''), ('\u00d7', 'x'), ('\u2192', '->'), ('\u2264', '<='), ('\u2265', '>=')]
# Human subtitles in the reader's languages, used as sentence translations when a video has them.
TRANSLATION_CAPTIONS = {'zh': ['zh-TW', 'zh-Hant', 'zh-HK'], 'ja': ['ja'], 'ko': ['ko']}


def typeable(text):
    for pattern, plain in KEYBOARD:
        text = re.sub(pattern, plain, text)
    return text


# As TITLE, INITIAL, ANOTHER, NUMBER, GOES_ON and FAR in site/data.mjs.
TITLE_END = re.compile(r'(?:^|[\W_])(?:M(?:rs?|s|essrs|me|lle)|Dr|St|Prof|Capt|Col|Gen|Lt|Sgt|Rev|Hon|vs|cf|e\.g|i\.e)\.[^\S\n]+$')
INITIAL_END, ANOTHER_INITIAL = re.compile(r'(?:^|[\W_])[A-Z]\.[^\S\n]+$'), re.compile(r'[A-Z]\.(?![^\W_])')
NUMBER_END = re.compile(r'(?:^|[\W_])(?:No|Eq|Fig|Sec)s?\.[^\S\n]+$')
SENTENCE_FAR = 400


def sentence_spans(text):
    """Where each sentence starts and ends, as splitSentences() in site/data.mjs finds them; together they are the whole text."""
    last = None
    for start, end in _sentence_pieces(text):
        if last is not None and not re.search(r'[\n\r]\s*$', text[last:start]):
            following = text[start:end].lstrip('"\'([{' + ''.join(map(chr, range(0x2018, 0x2020))))
            before, piece = text[max(last, start - 40):start], text[start:end]
            if TITLE_END.search(before) or INITIAL_END.search(before) and ANOTHER_INITIAL.match(piece) or NUMBER_END.search(before) and re.match('[0-9]', piece) or following[:1].islower() and end - last <= SENTENCE_FAR:
                continue
        if last is not None:
            yield last, start
        last = start
    if last is not None:
        yield last, len(text)


def _sentence_pieces(text):
    """Where the browser itself would cut."""
    start = 0
    for match in SENTENCE_END.finditer(text):
        end = match.end()
        if end == len(text) or text.startswith(SENTENCE_GOES_ON, end):
            continue
        # After a full stop, a sentence goes on when the next letter is a small one: "at 5 p.m. today".
        mark = match.group(1)
        if mark[-1] in '.\u2026':
            # "3.5", "Node.js" and "U.S.A" have no space after the full stop, "Well...I am" has none either but ends there.
            if end == match.end(1) and (text[end].isdecimal() or mark == '.' and text[end].isupper() and text[match.start() - 1:match.start()].isalpha()):
                continue
            following = next((text[i] for i in range(end, len(text)) if text[i].isalpha() or text[i] in '.!?\u2026'), '')
            if following.islower():
                continue
        yield start, end
        start = end
    if start < len(text):
        yield start, len(text)


def clean_captions(snippets):
    # The descriptions have a longest length, so that brackets never closed are not searched to the end each time.
    cleaned = []
    for snippet in snippets:
        text = re.sub(r'\[[^\]]{0,300}\]|\([^)]{0,300}\)|\uff08[^\uff09]{0,300}\uff09|[\u2669-\u266c]+|^>>\s*', ' ', SOUND_NOTES.sub('', snippet['text']).replace('\n', ' '))
        text = re.sub(r'\s+', ' ', text).strip()
        if text:
            cleaned.append({**snippet, 'text': text})
    return cleaned


def is_punctuated(cleaned):
    return bool(cleaned) and sum(bool(re.search(r'[.!?]', item['text'])) for item in cleaned) >= len(cleaned) * 0.15


def captions_to_text(snippets, *, preserve_text=False):
    """Join caption pieces into paragraphs; unpunctuated automatic captions are broken into short lines."""
    # Uploaded subtitles can contain spoken parentheticals and bracketed text;
    # the YouTube cleanup removes these as presumed sound descriptions.
    cleaned = snippets if preserve_text else clean_captions(snippets)
    if not cleaned:
        return ''
    paragraphs, current = [], []
    if is_punctuated(cleaned):
        # Whole sentences, about eighty words to a paragraph, so no paragraph starts mid-sentence.
        text, first, words = ' '.join(item['text'] for item in cleaned), 0, 0
        for start, end in sentence_spans(text):
            words += len(text[start:end].split())
            # Only a space can become the gap between two paragraphs.
            if words >= 80 and text[end - 1].isspace() or end == len(text):
                paragraphs.append(text[first:end].strip())
                first, words = end, 0
        return '\n\n'.join(paragraphs)
    words = 0
    for index, item in enumerate(cleaned):
        current.append(item['text'])
        words += len(item['text'].split())
        following = cleaned[index + 1] if index + 1 < len(cleaned) else None
        pause = following and following['start'] - (item['start'] + item['duration']) > 1.5
        if not following or (pause and words >= 25) or words >= 90:
            line_words = ' '.join(current).split()
            paragraphs.append('\n'.join(' '.join(line_words[i:i + 12]) for i in range(0, len(line_words), 12)))
            current, words = [], 0
    return '\n\n'.join(paragraphs)


def align_translations(english, translated, joiner=''):
    """Give each English sentence the translated captions shown while it is spoken, keyed by the typed sentence."""
    english, translated = clean_captions(english), clean_captions(translated)
    if not english or not translated or not is_punctuated(english):
        return {}
    # Cut as the browser cuts the text it shows, in which an ellipsis is three full stops.
    english = [{**cue, 'text': typeable(cue['text'])} for cue in english]
    text, spans = '', []
    for cue in english:
        text += ' ' if text else ''
        spans.append((len(text) + len(cue['text']), cue))
        text += cue['text']
    cue_at = lambda offset: next((cue for end, cue in spans if offset < end), spans[-1][1])
    sentences = []
    for start, end in sentence_spans(text):
        body = text[start:end].strip()
        if body:
            first, last = cue_at(start), cue_at(start + len(text[start:end].rstrip()) - 1)
            sentences.append({'text': body, 'start': first['start'], 'end': last['start'] + last['duration'], 'parts': []})
    opening = english[0]['start']
    for cue in translated:
        middle = cue['start'] + cue['duration'] / 2
        if middle < opening:
            continue  # translator credits shown before the talk begins
        target = next((sentence for sentence in sentences if sentence['start'] <= middle < sentence['end']), None)
        target = target or next((sentence for sentence in reversed(sentences) if sentence['start'] <= middle), sentences[0])
        target['parts'].append(cue['text'])
    return {sentence['text']: joiner.join(sentence['parts']) for sentence in sentences if sentence['parts']}


def youtube_title(video, opener=None):
    import json
    try:
        request = Request(f'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v={video}', headers={'User-Agent': 'Mozilla/5.0'})
        with (opener or build_opener()).open(request, timeout=10) as response:
            return str(json.load(response).get('title', ''))[:100]
    except Exception:
        return ''


def youtube_transcript(url, api=None, title=youtube_title):
    video = youtube_id(url)
    if not video:
        raise ValueError('無法辨識這個 YouTube 網址。')
    if api is not None:
        return _youtube_transcript(video, api, title)
    try:
        from requests import Session
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError as error:
        raise RuntimeError('尚未安裝 youtube-transcript-api，請執行 python3 -m pip install --target .deps -r requirements.txt。') from error

    class TimedSession(Session):
        def request(self, method, url, **kwargs):
            kwargs.setdefault('timeout', (5, 15))
            return super().request(method, url, **kwargs)

    with TimedSession() as session:
        return _youtube_transcript(video, YouTubeTranscriptApi(http_client=session), title)


def _youtube_transcript(video, api, title):
    try:
        listing = api.list(video)
    except Exception as error:
        raise ValueError('無法取得這部影片的字幕。請確認影片公開且有字幕，或稍後重試；YouTube 也可能暫時限制連線。') from error
    preferred = ['en', 'en-US', 'en-GB', 'en-CA', 'en-AU']
    transcript = None
    for finder in ('find_manually_created_transcript', 'find_generated_transcript'):
        try:
            transcript = getattr(listing, finder)(preferred)
            break
        except Exception:
            continue
    if transcript is None:
        raise ValueError('這部影片沒有英文字幕。')
    as_cues = lambda fetched: [{'text': item.text, 'start': float(item.start), 'duration': float(item.duration)} for item in fetched]
    try:
        snippets = as_cues(transcript.fetch())
    except Exception as error:
        raise ValueError('YouTube 暫時拒絕提供字幕，請稍後再試。') from error
    result = checked({'title': title(video) or f'YouTube {video}', 'text': captions_to_text(snippets), 'sourceUrl': f'https://www.youtube.com/watch?v={video}'})
    translations = {}
    for language, codes in TRANSLATION_CAPTIONS.items():
        try:
            aligned = align_translations(snippets, as_cues(listing.find_manually_created_transcript(codes).fetch()), ' ' if language == 'ko' else '')
        except Exception:
            continue  # this language has no human subtitles; the page translates it another way
        if aligned:
            translations[language] = aligned
    if translations:
        result['sentenceTranslations'] = translations
    return result
