"""Reading together at a table: up to six readers go through the same step at the same time.

There are four kinds. `desk`: the same paragraph at everyone's own pace, then the sentence most
found hard. `find`: a meaning is shown, its sentence is looked for. `mend`: everyone hears and fills
gaps of their own in one paragraph. `order`: four sentences are put back in their order.

A round holds what it is played with and who has done what. It tells a reader only what they may
know at that step: neither an answer nor what somebody else chose before all see it. Nobody
is graded and nothing is written down; a round lives in memory as long as somebody sits at it."""
import random
import re
import secrets

from margin import NOTE, SECTION, STORIES, fingerprint
from public_library import VISITOR, _fold, _printed, printable, reader_name

PLAYERS = 6
PASSAGES, SENTENCES, LONGEST, LETTERS, ITEMS = 8, 12, 1500, 3000, 12
ROUND = re.compile(r'[0-9a-f]{16}')
WORD = re.compile(r"[A-Za-z][A-Za-z'’-]{0,39}")
# Once most are done, the others have this long. Without that a step ends after a generous time; only one reader is never hurried.
GRACE = {'read':60, 'pick':30, 'mean':90, 'ask':60, 'mend':60, 'order':45}
LIMIT = {'read':600, 'pick':150, 'mean':240, 'shown':180, 'ask':180, 'told':150, 'choose':180, 'talk':150, 'mend':300, 'whole':150, 'order':300, 'seen':180}
MOST_WAIT = 30
# Whoever is still typing a paragraph gets the time a slow hand needs for the words that are left, up to this long;
# whoever has not stirred since somebody finished it is not waited for as long as that.
A_WORD, SLOWEST, SILENT = 3, 240, 150
# What a page does by itself says nothing about whether anybody sits before it.
BY_ITSELF = ('bring', 'hear')
# A table nobody comes to, one where a reader alone has stopped, and one that is over.
LOBBY_SECONDS, STILL_SECONDS, SHOWN_SECONDS = 600, 3600, 180
QUESTIONS = ('word', 'happened', 'next')


def clean(text, most=NOTE):
    text = ' '.join(printable(text).split()) if isinstance(text, str) else ''
    if len(text) > most: raise ValueError(f'一句話最多 {most} 字。')
    return text


def _whole(value, least, most):
    if type(value) is not int or not least <= value <= most: raise ValueError('回合資料無效。')
    return value


def _alone(sentence, word):
    """Where a word stands by itself in a sentence, as wholeWordOffset in site/notebook.mjs sees it: a quotation mark before it does not belong to it."""
    return [found.start() for found in re.finditer(rf"(?<![A-Za-z])(?<![A-Za-z]['’]){re.escape(word)}(?![A-Za-z]|['’][A-Za-z])", sentence, re.I)]


def judge(given, word):
    """right, near (a slip in the spelling) or wrong, as in site/recall.mjs."""
    given, word = given.strip().lower().replace('’', "'"), word.lower().replace('’', "'")
    if given == word: return 'right'
    row = list(range(len(word) + 1))
    for i, one in enumerate(given, 1):
        following = [i]
        for j, other in enumerate(word, 1): following.append(min(row[j] + 1, following[-1] + 1, row[j - 1] + (one != other)))
        row = following
    return 'near' if len(given) > 2 and row[-1] <= (2 if len(word) > 7 else 1) else 'wrong'


def _formulas(lesson, text):
    """As the pages write them, in dollar signs: that is how they know what cannot be typed."""
    formulas = lesson.get('formulas')
    return _printed({'text':text, 'formulas':[{**one, 'tex':f"${one['tex']}$" if one.get('tex') else ''} if isinstance(one, dict) else one for one in formulas]}) if isinstance(formulas, list) and re.search('[\ue000-\uf8ff]', text) else text


def passages(given, title, book_of):
    """What is read, as the page of whoever opens the round cuts it into sentences. Every word of it has to stand in the book like that."""
    if not isinstance(given, list) or not 0 < len(given) <= PASSAGES: raise ValueError('文章資料無效。')
    kept, books = [], {}
    for one in given:
        if not isinstance(one, dict): raise ValueError('文章資料無效。')
        book, section, numbers, sentences = (one.get(key) for key in ('bookId', 'section', 'numbers', 'sentences'))
        if not isinstance(book, str) or not isinstance(section, str) or not SECTION.fullmatch(section) or not isinstance(sentences, list) or not isinstance(numbers, list) \
                or not 0 < len(sentences) <= SENTENCES or len(numbers) != len(sentences) or any(not isinstance(text, str) or not 0 < len(text) <= LONGEST for text in sentences) or sum(map(len, sentences)) > LETTERS:
            raise ValueError('文章資料無效。')
        for number in numbers: _whole(number, 0, 999_999)
        if (book, section) not in books:
            if len(books) >= PASSAGES: raise ValueError('文章資料無效。')
            if book in STORIES: name, lesson, text = STORIES[book][0], {}, STORIES[book][1] if section == 'all' else ''
            else:
                name = title(book) if VISITOR.fullmatch(book) else None
                lesson = ((book_of(book) if name else None) or {}).get('lesson') or {}
                sections = lesson.get('sections') or []
                text = lesson.get('text') or '' if section == 'all' else sections[int(section)]['text'] if int(section) < len(sections) else ''
            books[book, section] = name, lesson, _fold(_printed({**lesson, 'text':text})) if name else ''
        name, lesson, whole = books[book, section]
        shown = [' '.join(printable(_formulas(lesson, text)).split()) for text in sentences]
        if not name or any(not _fold(text) for text in shown) or _fold(''.join(shown)) not in whole: raise ValueError('這段話不在這本書裡。')
        kept.append({'bookId':book, 'title':name, 'section':section, 'sentences':[{'text':text, 'number':number, 'mark':fingerprint(raw)} for text, number, raw in zip(shown, numbers, sentences)]})
    return kept


class Round:
    """The steps every kind goes through. Players are visitor IDs, which never leave the server; the methods expect the lock of the places to be held."""
    kind, first = '', ''

    def __init__(self, passages, items, host, now, wait=False):
        self.id, self.passages, self.items = secrets.token_hex(8), passages, items
        self.players, self.late, self.names, self.missed, self.out = [host], [], {}, {}, set()
        self.phase, self.at, self.step, self.version, self.done, self.stirred, self.most = 'lobby', -1, 0, 0, set(), {}, None
        self.grace, self.awaited = MOST_WAIT, None
        self.begun = self.touched = now
        if not wait: self._item(now)

    # Coming and going.

    def full(self): return len(self.players) + len(self.late) >= PLAYERS

    def reads(self, visitor): return visitor in self.players or visitor in self.late

    def _open(self):
        """Whether somebody who comes now takes part at once, and not from the next paragraph."""
        return self.phase == 'lobby'

    def join(self, visitor, now):
        if self.reads(visitor): return True
        if self.phase == 'done' or self.full(): return False
        (self.players if self._open() else self.late).append(visitor)
        self.missed.pop(visitor, None); self.out.discard(visitor)
        self.version, self.touched = self.version + 1, now
        return True

    def start(self, visitor, now):
        if self.phase == 'lobby' and self.players[0] == visitor: self._item(now)

    def quit(self, visitor, now):
        self.out.discard(visitor)
        if visitor in self.late: self.late.remove(visitor); self.version += 1
        if visitor not in self.players: return
        self.players.remove(visitor); self.done.discard(visitor); self.version += 1
        if self.phase in ('lobby', 'done'): return
        if self.players: self._gone(visitor)
        else: self._again(now)
        self._settle(now)

    def _again(self, now):
        """Everyone has gone but those who were waiting for the next paragraph: they begin with this one."""
        if self.late: self.at -= 1; self._item(now)

    def _gone(self, visitor): pass

    def silence(self, visitor): pass

    def said(self, visitor): return []

    # The steps.

    def _enter(self, phase, now):
        self.phase, self.begun, self.touched, self.done, self.stirred, self.most, self.awaited = phase, now, now, set(), {}, None, None
        self.step, self.version = self.step + 1, self.version + 1

    def _item(self, now):
        self.players, self.late, self.at = self.players + self.late, [], self.at + 1
        if self.at >= len(self.items): return self._enter('done', now)
        self._begin(self.items[self.at]); self._enter(self.first, now)

    def _begin(self, item): pass

    def _on(self, now): raise NotImplementedError

    def _finish(self, visitor):
        if visitor not in self.done: self.done.add(visitor); self.version += 1

    def act(self, visitor, step, deed, value, now):
        """What a reader does. What comes late, or from somebody who is not at this step, changes nothing."""
        if visitor not in self.players or step != self.step or self.phase in ('lobby', 'done'): return
        do = getattr(self, f'do_{deed}', None) if isinstance(deed, str) and re.fullmatch('[a-z]{1,12}', deed) else None
        if not do: raise ValueError('回合動作無效。')
        do(visitor, value)
        if deed not in BY_ITSELF: self.missed.pop(visitor, None); self.stirred[visitor] = self.touched = now
        self._settle(now)

    def do_next(self, visitor, value):
        """Ready to go on, or nothing to say here."""
        self._finish(visitor)

    def _settle(self, now):
        while self.players and self.phase not in ('lobby', 'done'):
            if self.done >= set(self.players): self._on(now); continue
            if len(self.done) * 2 <= len(self.players): self.most = None
            elif self.most is None: self.most, self.grace = now, self._grace(); self.version += 1
            if not self.done: self.awaited = None
            elif self.awaited is None: self.awaited = now
            if self._left(now) is None or self._left(now) > 0: return
            for who in [who for who in self.players if who not in self.done and who not in self.stirred]:
                self.missed[who] = self.missed.get(who, 0) + 1
                # Nobody waits for the same silent reader a third time.
                if self.missed[who] > 1:
                    self.players.remove(who); self.out.add(who)
                    if self.players: self._gone(who)
            if self.players: self._on(now)
            else: self._again(now)

    def _left(self, now):
        """Seconds until the step ends by itself; None for a reader who is alone at the table."""
        if len(self.players) < 2: return None
        left = LIMIT[self.phase] - (now - self.begun)
        if self.phase == 'read' and self.awaited is not None: left = min(left, max(self.awaited, *(self.stirred.get(who, 0) for who in self.players if who not in self.done), 0) + SILENT - now)
        return left if self.most is None else min(left, self.grace - (now - self.most))

    def _grace(self): return GRACE.get(self.phase, MOST_WAIT)

    def alive(self, now):
        self._settle(now)
        return bool(self.players) and now - self.touched < {'lobby':LOBBY_SECONDS, 'done':SHOWN_SECONDS}.get(self.phase, STILL_SECONDS)

    # What is told.

    def brief(self, person):
        host = person(self.players[0]) or {'id':'', 'name':'—'}
        return {'id':self.id, 'kind':self.kind, 'title':self.passages[0]['title'], 'phase':self.phase, 'n':self.at + 1, 'total':len(self.items), 'by':{'id':host['id'], 'name':host['name']}, 'count':len(self.players) + len(self.late), 'full':self.full()}

    def state(self, visitor, person, now):
        self.names.update({who:person(who) for who in (*self.names, *self.players, *self.late) if person(who)})
        me, left = self.players.index(visitor) if visitor in self.players else None, self._left(now) if self.phase not in ('lobby', 'done') and self.players else None
        told = {'id':self.id, 'version':self.version, 'step':self.step, 'kind':self.kind, 'phase':self.phase, 'n':self.at + 1, 'total':len(self.items), 'me':me, 'late':visitor in self.late,
                'left':None if left is None else max(0, round(left)), 'most':self.most is not None, 'ready':visitor in self.done,
                'players':[{**self._called(who), 'done':who in self.done, 'at':self._reached(who)} for who in self.players], 'waiting':[self._called(who) for who in self.late], 'title':self.passages[0]['title']}
        if 0 <= self.at < len(self.items):
            passage = self.passages[self.items[self.at]['p']]
            told.update(title=passage['title'], bookId=passage['bookId'], section=passage['section'])
        # A step can be looked at by whoever waits for the next paragraph, but not what only its readers know.
        return {**told, **self._told(visitor, now)}

    def _called(self, who): return self.names.get(who) or {'id':'', 'name':'—', 'look':'000000'}

    def _reached(self, who): return None

    def _told(self, visitor, now): return {}

    @property
    def sentences(self): return self.passages[self.items[self.at]['p']]['sentences']


class Desk(Round):
    kind, first = 'desk', 'read'

    @staticmethod
    def items_of(passages, given): return [{'p':i} for i in range(len(passages))]

    def _open(self):
        # As long as nobody has come to the end of the paragraph, one can still read it along.
        return self.phase == 'lobby' or self.phase == 'read' and not self.done

    def _grace(self):
        if self.phase != 'read': return super()._grace()
        words = [len(one['text'].split()) for one in self.sentences]
        return min(SLOWEST, max(super()._grace(), *(A_WORD * sum(words[self.reached.get(who, 0):]) for who in self.players if who not in self.done and self.reached.get(who)), 0))

    def _begin(self, item):
        self.reached, self.picks, self.chosen, self.votes, self.notes, self.thanks, self.answers = {}, {}, None, 0, {}, {}, {}
        self.question = QUESTIONS[self.at % len(QUESTIONS)]

    def _on(self, now):
        if self.phase == 'read': self._enter('pick', now)
        elif self.phase == 'pick':
            votes = [pick for who, pick in self.picks.items() if pick >= 0]
            if votes: self.chosen = max(sorted(set(votes)), key=votes.count); self.votes = votes.count(self.chosen)
            self._enter('mean' if votes else 'ask', now)
        elif self.phase == 'told': self._item(now)
        else: self._enter({'mean':'shown', 'shown':'ask', 'ask':'told'}[self.phase], now)

    def do_at(self, visitor, value):
        if self.phase != 'read': return
        value = _whole(value, 0, len(self.sentences))
        if value > self.reached.get(visitor, 0): self.reached[visitor] = value; self.version += 1
        if self.reached.get(visitor) == len(self.sentences): self._finish(visitor)

    def do_pick(self, visitor, value):
        value = _whole(value, -1, len(self.sentences) - 1)
        if self.phase == 'pick': self.picks[visitor] = value; self._finish(visitor)

    def do_write(self, visitor, value):
        text = clean(value)
        if not text or self.phase not in ('mean', 'ask') or self.phase == 'ask' and self.question == 'word': return
        (self.notes if self.phase == 'mean' else self.answers)[visitor] = text
        self._finish(visitor)

    def do_word(self, visitor, value):
        if not isinstance(value, str) or not WORD.fullmatch(value): raise ValueError('單字無效。')
        if self.phase != 'ask' or self.question != 'word' or not any(_alone(one['text'], value) for one in self.sentences): return
        self.answers[visitor] = value.lower()
        self._finish(visitor)

    def do_thank(self, visitor, value):
        """「有幫助」 for what somebody wrote, by its number on the page; once more takes it back."""
        if self.phase != 'shown': return
        writer = list(self.notes)[_whole(value, 0, len(self.notes) - 1)]
        if writer != visitor: self.thanks[writer] = self.thanks.get(writer, set()) ^ {visitor}; self.version += 1

    def do_next(self, visitor, value):
        # The paragraph is over for whoever says so, wherever they are in it.
        if self.phase == 'read': self.reached[visitor] = len(self.sentences)
        self._finish(visitor)

    def silence(self, visitor):
        if self.at >= 0 and self.phase != 'lobby': self.notes.pop(visitor, None); self.answers.pop(visitor, None); self.version += 1

    def said(self, visitor):
        if self.phase in ('lobby', 'done'): return []
        return [found[visitor] for found, phases in ((self.notes, ('shown', 'ask', 'told')), (self.answers, ('told',))) if self.phase in phases and visitor in found]

    def _reached(self, who): return self.reached.get(who, 0) if self.phase == 'read' else None

    def _told(self, visitor, now):
        if self.phase in ('lobby', 'done'): return {}
        told = {'sentences':self.sentences, 'question':self.question, 'mine':{'pick':self.picks.get(visitor), 'note':self.notes.get(visitor), 'answer':self.answers.get(visitor)}}
        if self.phase in ('mean', 'shown', 'ask', 'told'): told.update(chosen=self.chosen, votes=self.votes)
        if self.phase == 'shown':
            told['notes'] = [{**self._called(who), 'text':text, 'mine':who == visitor, 'helpful':len(self.thanks.get(who, ())), 'helped':visitor in self.thanks.get(who, ())} for who, text in self.notes.items()]
        if self.phase == 'told': told['answers'] = [{**self._called(who), 'text':text, 'mine':who == visitor} for who, text in self.answers.items()]
        return told


class Game(Round):
    def __init__(self, *args, **more): self.points = 0; super().__init__(*args, **more)

    def _told(self, visitor, now): return {'points':self.points, **(self._shown(visitor) if self.phase not in ('lobby', 'done') else {})}


class Find(Game):
    kind, first = 'find', 'choose'

    @staticmethod
    def items_of(passages, given):
        for one in given:
            pool = one.get('pool')
            if not isinstance(pool, list) or not 2 < len(pool) <= SENTENCES or any(type(i) is not int for i in pool) or len(set(pool)) != len(pool) or one.get('target') not in pool: raise ValueError('題目無效。')
            for i in pool: _whole(i, 0, len(passages[one['p']]['sentences']) - 1)
        return [{'p':one['p'], 'pool':sorted(one['pool']), 'target':one['target']} for one in given]

    def _begin(self, item): self.tries, self.meant, self.answer = {}, {}, item['pool'].index(item['target'])

    def _on(self, now):
        if self.phase == 'talk': return self._item(now)
        for most, worth in ((1, 2), (2, 1)):
            if sum(self.answer in self.tries.get(who, [])[:most] for who in self.players) * 2 > len(self.players): self.points += worth; break
        self._enter('talk', now)

    def do_bring(self, visitor, value):
        """The meanings of all the sentences to choose from, in the reader's own language. They get back the one that is asked for."""
        pool = self.items[self.at]['pool']
        if not isinstance(value, list) or len(value) != len(pool) or any(not isinstance(text, str) or len(text) > LONGEST for text in value): raise ValueError('譯文無效。')
        if visitor not in self.meant: self.meant[visitor] = ' '.join(printable(value[self.answer]).split()); self.version += 1

    def do_choose(self, visitor, value):
        value, tried = _whole(value, 0, len(self.items[self.at]['pool']) - 1), self.tries.setdefault(visitor, [])
        if self.phase != 'choose' or visitor in self.done or value in tried: return
        tried.append(value); self.version += 1
        if value == self.answer or len(tried) > 1: self._finish(visitor)

    def _shown(self, visitor):
        tried = self.tries.get(visitor, [])
        told = {'pool':[self.sentences[i] for i in self.items[self.at]['pool']], 'meaning':self.meant.get(visitor), 'tries':tried, 'right':self.answer in tried}
        if self.phase == 'talk':
            first = [self.tries[who][0] for who in self.players if self.tries.get(who)]
            told.update(answer=self.answer, firsts=[first.count(i) for i in range(len(told['pool']))])
        return told


class Mend(Game):
    kind, first = 'mend', 'mend'

    @staticmethod
    def items_of(passages, given):
        kept = []
        for one in given:
            gaps, sentences, seen = one.get('gaps'), passages[one['p']]['sentences'], set()
            if not isinstance(gaps, list) or not 0 < len(gaps) <= SENTENCES or any(not isinstance(gap, dict) for gap in gaps): raise ValueError('題目無效。')
            for gap in gaps:
                i, word = _whole(gap.get('i'), 0, len(sentences) - 1), gap.get('word')
                # The word may stand there only once, or the page would show it beside the gap.
                if i in seen or not isinstance(word, str) or not WORD.fullmatch(word) or len(_alone(sentences[i]['text'], word)) != 1: raise ValueError('題目無效。')
                seen.add(i)
            kept.append({'p':one['p'], 'gaps':[{'i':gap['i'], 'word':gap['word']} for gap in gaps]})
        return kept

    def _begin(self, item):
        self.gaps = [{'i':gap['i'], 'start':(start := _alone(self.passages[item['p']]['sentences'][gap['i']]['text'], gap['word'])[0]), 'word':self.passages[item['p']]['sentences'][gap['i']]['text'][start:start + len(gap['word'])],
                      'who':None, 'state':'open', 'hint':False, 'heard':False, 'wrong':0, 'last':''} for gap in item['gaps'][:max(4, 2 * len(self.players))]]
        # In the order of the text, so that everyone has some of every part of it.
        self.gaps.sort(key=lambda gap: gap['i'])
        for n, gap in enumerate(self.gaps): gap['who'] = self.players[n % len(self.players)]

    def _enter(self, phase, now):
        super()._enter(phase, now)
        if phase == 'mend': self._rest()

    def _rest(self):
        """Whoever has nothing left to mend is done."""
        for who in self.players:
            if not any(gap['who'] == who and gap['state'] == 'open' for gap in self.gaps): self._finish(who)

    def _gone(self, visitor):
        if self.phase != 'mend': return
        for gap in self.gaps:
            if gap['who'] != visitor or gap['state'] != 'open': continue
            gap['who'] = min(self.players, key=lambda who: sum(one['who'] == who and one['state'] == 'open' for one in self.gaps)); gap['heard'] = False
            self.done.discard(gap['who'])

    def _on(self, now):
        if self.phase == 'whole': return self._item(now)
        for gap in self.gaps:
            if gap['state'] == 'open': gap['state'] = 'given'
        self.points += sum(gap['state'] == 'right' for gap in self.gaps)
        self._enter('whole', now)

    def _own(self, visitor, value):
        gap = self.gaps[_whole(value, 0, len(self.gaps) - 1)]
        return gap if self.phase == 'mend' and gap['who'] == visitor and gap['state'] == 'open' else None

    def do_next(self, visitor, value):
        # Going on is not the way out of one's own gaps; giving them up is.
        if self.phase == 'whole': self._finish(visitor)

    def do_hear(self, visitor, value):
        """The voice is on the reader's own device, so it has to be told what to say: only for their own gap, and only when they ask."""
        if gap := self._own(visitor, value): gap['heard'] = True; self.version += 1

    def do_hint(self, visitor, value):
        if gap := self._own(visitor, value): gap['hint'] = True; self.version += 1

    def do_give(self, visitor, value):
        if gap := self._own(visitor, value): gap['state'] = 'given'; self.version += 1; self._rest()

    def do_fill(self, visitor, value):
        if not isinstance(value, list) or len(value) != 2 or not isinstance(value[1], str) or len(value[1]) > 60: raise ValueError('回答無效。')
        gap = self._own(visitor, value[0])
        if not gap or not value[1].strip(): return
        gap['last'] = judge(value[1], gap['word']); self.version += 1
        if gap['last'] == 'right': gap['state'] = 'right'
        elif gap['last'] == 'wrong':
            gap['wrong'] += 1
            if gap['wrong'] > 2: gap['state'] = 'given'
        self._rest()

    def _shown(self, visitor):
        gapped = {gap['i']:gap for gap in self.gaps}
        def piece(i, one):
            gap = gapped.get(i)
            if not gap: return {**one, 'parts':[one['text']]}
            # The whole sentence is told with its mark only once the gap is closed.
            parts = [one['text'][:gap['start']], one['text'][gap['start'] + len(gap['word']):]]
            return {**one, 'parts':parts} if gap['state'] != 'open' else {'parts':parts}
        return {'sentences':[piece(i, one) for i, one in enumerate(self.sentences)],
                'gaps':[{'i':gap['i'], 'state':gap['state'], 'mine':gap['who'] == visitor, 'who':self._called(gap['who'])['id'], 'name':self._called(gap['who'])['name'], 'hint':gap['word'][0] if gap['hint'] else '',
                         **({'word':gap['word']} if gap['state'] != 'open' else {'last':gap['last'], 'wrong':gap['wrong'], **({'say':self.sentences[gap['i']]['text']} if gap['heard'] else {})} if gap['who'] == visitor else {})} for gap in self.gaps]}


class Order(Game):
    kind, first = 'order', 'order'

    @staticmethod
    def items_of(passages, given):
        kept = []
        for one in given:
            sentences, first, links = passages[one['p']]['sentences'], one.get('first'), one.get('links')
            _whole(first, 0, len(sentences) - 4)
            numbers = [sentence['number'] for sentence in sentences[first:first + 4]]
            if numbers != list(range(numbers[0], numbers[0] + 4)) or not isinstance(links, list) or len(links) != 3: raise ValueError('題目無效。')
            for n, link in enumerate(links, 1):
                if not isinstance(link, list) or len(link) != 2: raise ValueError('題目無效。')
                _whole(link[0], 0, len(sentences[first + n]['text'])); _whole(link[1], link[0] + 1, len(sentences[first + n]['text']))
            kept.append({'p':one['p'], 'first':first, 'links':[None, *links]})
        return kept

    def _begin(self, item):
        self.cards, self.tries, self.right, self.fine = random.sample(range(4), 4), 0, False, set()
        self.queue = random.sample(range(4), 4)
        # Not in order yet, and not one step from it either.
        while [self.cards[card] for card in self.queue] in ([0, 1, 2, 3], [1, 0, 2, 3], [0, 2, 1, 3], [0, 1, 3, 2]): random.shuffle(self.queue)
        turned = self.players[self.at % len(self.players):] + self.players[:self.at % len(self.players)]
        self.holders = {card:turned[n % len(turned)] for n, card in enumerate(self.queue)}

    def _gone(self, visitor):
        for card, who in self.holders.items():
            if who == visitor: self.holders[card] = min(self.players, key=lambda one: list(self.holders.values()).count(one))

    def _on(self, now):
        if self.phase == 'seen': return self._item(now)
        self.tries, self.right = self.tries + 1, [self.cards[card] for card in self.queue] == [0, 1, 2, 3]
        if self.right: self.points += 3 - self.tries
        # Wrong once: the words that tie the sentences together are pointed out, and it is tried again.
        self._enter('order' if not self.right and self.tries < 2 else 'seen', now)

    def do_move(self, visitor, value):
        if not isinstance(value, list) or len(value) != 2: raise ValueError('回合資料無效。')
        card, to = _whole(value[0], 0, 3), _whole(value[1], 0, 3)
        if self.phase != 'order' or self.holders[card] != visitor or self.queue.index(card) == to: return
        self.queue.remove(card); self.queue.insert(to, card)
        # Whoever had agreed agreed to something else.
        self.done.clear(); self.version += 1

    def do_fine(self, visitor, value):
        """「也說得通」: an objection to the order of the book, which nothing is taken off for."""
        if self.phase == 'seen' and not self.right: self.fine ^= {visitor}; self.version += 1

    def _shown(self, visitor):
        item, over = self.items[self.at], self.phase == 'seen'
        def link(card): return item['links'][self.cards[card]] if over or self.tries else None
        told = {'queue':[{'card':card, 'text':self.sentences[item['first'] + self.cards[card]]['text'], 'mine':self.holders[card] == visitor, 'name':self._called(self.holders[card])['name'], 'who':self._called(self.holders[card])['id'], 'link':link(card)} for card in self.queue], 'tries':self.tries}
        if over: told.update(right=self.right, fine=len(self.fine), agreed=visitor in self.fine, answer=sorted(range(4), key=self.cards.__getitem__), sentences=self.sentences[item['first']:item['first'] + 4])
        return told


KINDS = {one.kind:one for one in (Desk, Find, Mend, Order)}


def build(kind, found, given, host, now, wait):
    if not isinstance(kind, str) or kind not in KINDS or type(wait) is not bool: raise ValueError('這種玩法不存在。')
    if kind != 'desk':
        if not isinstance(given, list) or not 0 < len(given) <= ITEMS or any(not isinstance(one, dict) for one in given): raise ValueError('題目無效。')
        for one in given: _whole(one.get('p'), 0, len(found) - 1)
    return KINDS[kind](found, KINDS[kind].items_of(found, given), host, now, wait)


class Gatherings:
    """What the places have to do with rounds: only whoever has a seat can open one, sit at one and act in it."""

    def _seated(self, place, visitor, room):
        sitter, here = self.sitters.get(visitor), self.rooms.get((place, room))
        if not sitter or sitter.room is not here or sitter.seat is None: raise self.refusal('請先坐下再一起讀。', 409)
        return here

    def _person(self, room):
        def person(who):
            sitter = self.sitters.get(who)
            if who in self.muted: return {'id':sitter.id if sitter and sitter.room is room else '', 'name':reader_name(''), 'look':sitter.look if sitter else '000000'}
            return {'id':sitter.id, 'name':sitter.name, 'look':sitter.look} if sitter and sitter.room is room else None
        return person

    def _tended(self, room, now):
        """The rounds of a room that still go on; asking moves them on."""
        for key, one in list(room.rounds.items()):
            if not one.alive(now): del room.rounds[key]
        return room.rounds.values()

    def _rounds(self, room, visitor, now):
        person, going = self._person(room), list(self._tended(room, now))
        mine = next((one for one in reversed(going) if one.reads(visitor)), None)
        return {'round':mine.state(visitor, person, now) if mine else None, 'dropped':next((one.id for one in going if visitor in one.out), ''),
                'rounds':[one.brief(person) for one in going if one is not mine and one.phase != 'done']}

    def _near(self, you, apart, hearing, places):
        near, now = [], self.clock()
        for place in places:
            room = self.rooms[place, '']
            for one in self._tended(room, now):
                far = apart(you, self.sitters.get(one.players[0]))
                if one.phase != 'done' and not one.full() and far is not None and far <= hearing: near.append({'place':place, **one.brief(self._person(room))})
        return near

    def gather(self, place, visitor, room='', action='', kind='', given=None, items=None, wait=False, code=''):
        """Opens a round, or sits down at one."""
        self._check(place, visitor, room)
        if action not in ('open', 'join') or action == 'join' and not (isinstance(code, str) and ROUND.fullmatch(code)): raise ValueError('回合動作無效。')
        with self.lock: self._expire(); self._free(self._seated(place, visitor, room), visitor)
        # Reads the database, so it must not hold up everyone else.
        found = passages(given, self.titles, self.books) if action == 'open' else None
        with self.lock:
            now = self._expire()
            here = self._seated(place, visitor, room)
            self._free(here, visitor)
            if action == 'open':
                one = build(kind, found, items, visitor, now, wait)
                here.rounds[one.id] = one
            else:
                self._tended(here, now)
                one = here.rounds.get(code)
                if not one or not one.join(visitor, now): raise self.refusal('這一桌已經結束或坐滿了。', 409)
            return self._rounds(here, visitor, now)

    def _free(self, room, visitor):
        if room.game and room.game.phase == 'play' and visitor in room.game.players: raise self.refusal('你還在玩接力。', 409)
        for one in list(room.rounds.values()):
            if one.reads(visitor) and one.phase != 'done': raise self.refusal('你已經在一桌了。', 409)

    def round(self, place, visitor, room='', action='look', code='', step=0, deed='', value=None):
        self._check(place, visitor, room)
        if action not in ('look', 'start', 'act', 'quit') or type(step) is not int or not isinstance(code, str): raise ValueError('回合動作無效。')
        with self.lock:
            now = self._expire()
            here = self._seated(place, visitor, room)
            self._tended(here, now)
            one = here.rounds.get(code)
            if one and action == 'start': one.start(visitor, now)
            if one and action == 'quit': one.quit(visitor, now)
            if one and action == 'act':
                if deed == 'write' and visitor in self.muted: raise self.refusal('有人檢舉了你的話，請一小時後再寫。', 403)
                one.act(visitor, step, deed, value, now)
            return self._rounds(here, visitor, now)
