// What a table takes from the reader's shelf and leaves there: what is read next, what was read lately, the words and the hard
// sentences that were kept, and how far the book has been read. The table itself knows nothing of the shelf.
import { noteReading, partOffsets, readReading, readingSections, nextUnread } from './reading.mjs';
import { recordActivity } from './activity.mjs';
import { addWord, recordMeeting } from './notebook.mjs';
import { cleanMarks, sentencesOf } from './margin.mjs';
import { ahead, behind } from './picking.mjs';
import { QUEUE_BOOKS, queuesFrom } from './queues.mjs';

// So many portions are taken to a table at once; more of the book can always follow.
export const PARTS = 5;
const STORY = /^story-/;

export function createTableBooks({ storage, stories, lessons, inHand, shared, find, translate, meaning, words, rewarded, margins, visitor, language, library = async () => null, online = () => false, moved = () => {} }) {
  const short = new Map();
  // Where the portions read here in one go began, so that a paragraph cut in two still counts as read when its end is reached.
  const runs = new Map();
  const own = bookId => STORY.test(bookId) ? lessons().find(item => item.id === bookId.slice(6)) : bookId.startsWith('own-') ? lessons().find(item => item.id === bookId.slice(4)) : find(bookId);
  const nameOf = item => shared(item) || `own-${item.id}`, open = bookId => !bookId.startsWith('own-');
  const lessonOf = bookId => own(bookId)?.id || `public:${bookId}`;
  const at = passage => one => ({ lesson:lessonOf(passage.bookId), title:passage.title, book:null, section:passage.section, number:one.number, mark:one.mark, text:one.raw || one.text, shown:one.text });
  return {
    open,
    // From where the reader is in the book in hand. The stories of the house are short, so they follow one another.
    next() {
      const item = inHand(); if (!item) return []; const reading = readReading(storage), id = nameOf(item), from = one => nextUnread(one, reading[one.id]) || { section:readingSections(one)[0].value, index:0 };
      const found = ahead(item, id, from(item), PARTS); if (!STORY.test(id)) return found;
      const line = stories(), after = [...line.slice(line.indexOf(item) + 1), ...line.slice(0, line.indexOf(item))].filter(one => nextUnread(one, reading[one.id])); for (const one of after) if (found.length < PARTS) found.push(...ahead(one, nameOf(one), from(one), PARTS - found.length));
      return found.slice(0, PARTS);
    },
    // What was read lately, over all books, the latest first.
    recent(most) {
      const found = []; for (const [id, entry] of Object.entries(readReading(storage)).sort(([, a], [, b]) => b.time.localeCompare(a.time))) { const item = lessons().find(one => one.id === id); if (item && !item.notebook && found.length < most) found.push(...behind(item, nameOf(item), entry, most - found.length)); }
      return found;
    },
    // Four sentences to be put in order, from the short books of the library: whoever has read nothing yet can play them as well.
    queued:() => online() || [...short.values()].some(Boolean),
    async queues(skip, most) {
      const passages = [], items = [];
      for (const title of QUEUE_BOOKS) {
        if (items.length >= most) break; let book = short.get(title); if (!book) { book = await library(title).catch(() => null); if (!book) continue; short.set(title, book); }
        const found = queuesFrom(book.item, book.id, skip), left = [...found.items];
        while (left.length && items.length < most) { const [one] = left.splice(Math.floor(Math.random() * left.length), 1); items.push({ ...one, p:passages.length }); passages.push(found.passages[one.p]); }
      }
      return { passages, items };
    },
    language, translate:list => translate(list, language()), meaning,
    keep(word, sentence, title, missed = false) {
      let entries = words.all(); const had = entries.some(entry => entry.word === word.toLowerCase());
      if (!had) entries = addWord(entries, { word, sentence, source:title, translations:{ [language()]:meaning(word) } });
      words.save(missed ? recordMeeting(entries, word.toLowerCase(), false) : entries);
    },
    // Remembered after all: only a word that is asked for in reviews learns of it.
    knew(word) { if (words.all().some(entry => entry.word === word)) words.save(recordMeeting(words.all(), word, true)); },
    has:word => words.all().some(entry => entry.word === word.toLowerCase()),
    hard(passage, one) { margins().set(at(passage)(one), 'hard', true); },
    // A meaning left beside its sentence for whoever reads it later, as from the reading page: only when it is asked for.
    leave(passage, one, text) { return margins().leave({ ...at(passage)(one), book:passage.bookId }, text); },
    thank:(bookId, id, on) => margins().thank(bookId, id, on), canLeave:passage => open(passage.bookId) && Boolean(own(passage.bookId)),
    // What earlier readers left at a sentence. The reader's own is not news to them.
    async notes(passage, one) {
      if (!open(passage.bookId)) return [];
      const response = await fetch(`/api/margins/${passage.bookId}/${passage.section}?${new URLSearchParams({ visitor, language:language() })}`); if (!response.ok) return [];
      const there = cleanMarks((await response.json()).sentences || []).find(mark => mark.mark === one.mark && mark.number === one.number); return (there?.notes || []).filter(note => !note.own && !margins().reported(note.id)).slice(0, 3);
    },
    // A portion read to its end counts like one read on the page. The reader's bookmark goes on with it only if it lay there.
    read(passage) {
      const item = own(passage.bookId), section = item && readingSections(item).find(one => one.value === passage.section); if (!section) return false;
      const all = sentencesOf(section.source), first = all[passage.sentences[0].number], last = all[passage.sentences.at(-1).number]; if (!first || !last || first.mark !== passage.sentences[0].mark) return false;
      const key = `${item.id}:${section.value}`, run = runs.get(key), from = run && run.from <= first.start && !/[A-Za-z]/.test(section.source.slice(run.end, Math.max(run.end, first.start))) ? run.from : first.start; runs.set(key, { from, end:run?.from === from ? Math.max(run.end, last.end) : last.end }); margins().ended?.(passage.bookId, section.value, partOffsets(section.source), from, last.end);
      const offsets = partOffsets(section.source), read = offsets.flatMap((part, i) => part.start >= from && part.end <= last.end ? [i] : []), entry = readReading(storage)[item.id], begins = offsets.findLastIndex(part => part.start <= first.start), ends = offsets.findIndex(part => part.end > last.end), next = ends < 0 ? offsets.length - 1 : ends;
      const goes = !entry || entry.section === section.value && entry.at <= next && !offsets.slice(entry.at, begins).some(part => /[A-Za-z]/.test(section.source.slice(part.start, part.end)));
      const kept = noteReading(storage, item.id, goes ? { section:section.value, at:next, read, scope:next === entry?.at ? entry.scope || null : null } : { section:entry.section, at:entry.at, scope:entry.scope || null, read:[] }) && (goes || noteAside(item.id, section.value, read, entry));
      moved(item, goes, entry); return kept;
    },
    // Typing and reading at a table is worth what it is worth on the page, and no more.
    spent(chars, ms) { if (chars || ms > 5000) rewarded(chars, ms, () => recordActivity(storage, { ms, chars })); },
    place(passage) { const item = own(passage.bookId), section = item && readingSections(item).find(one => one.value === passage.section), last = section && sentencesOf(section.source)[passage.sentences.at(-1).number], ends = last ? partOffsets(section.source).findIndex(part => part.end > last.end) : -1; return { bookId:passage.bookId, item, section:passage.section, index:Math.max(0, ends) }; },
  };
  function noteAside(id, section, read, entry) { return !read.length || noteReading(storage, id, { section, at:0, read }) && noteReading(storage, id, { section:entry.section, at:entry.at, scope:entry.scope || null }); }
}
