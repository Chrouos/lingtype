// What the reader leaves at the margin: 「這句難」, 「喜歡」 and what a sentence means to them.
// Everything is kept in this browser. What belongs to a public book also waits in the outbox until the server has it;
// of a private book nothing is ever put there.
import { splitSentences } from './data.mjs';

const KEY = 'lingtype-margin', ID = /^[0-9a-f]{32}$/, BOOK = /^(?:[0-9a-f]{32}|story-[a-z-]{1,20})$/, SECTION = /^(?:all|\d{1,4})$/, MARK = /^[0-9a-f]{8}$/;
export const NOTE = 120, KINDS = ['hard', 'like'];
const MOST = 1000, WAITING = 300;

// FNV-1a over the letters as they are sent, the same as in margin.py: whether a sentence is still the same one.
export function fingerprint(text) {
  let value = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text.trim().split(/\s+/).join(' '))) value = Math.imul(value ^ byte, 0x01000193) >>> 0;
  return value.toString(16).padStart(8, '0');
}

// The sentences of a whole section, by where each begins in it. A reader may have begun in the middle; the numbers stay the same.
export function sentencesOf(source) {
  const list = []; let start = 0;
  for (const piece of splitSentences(source.trimEnd())) {
    const text = piece.trimEnd();
    // A line of formulas or stars holds nothing the server could find in the book.
    list.push({ number:list.length, start, end:start + text.length, text, mark:/[\p{L}\p{N}]/u.test(text) ? fingerprint(text) : '' }); start += piece.length;
  }
  return list;
}

// Which sentence something belongs to: the one with its number and its words, or, when the book has changed around it,
// the only one with these words. With neither it is shown nowhere rather than at a wrong place.
export function placeMarks(sentences, marks) {
  const by = new Map(), found = new Map();
  for (const one of sentences) if (one.mark) by.set(one.mark, [...by.get(one.mark) || [], one.number]);
  for (const one of marks) {
    const numbers = by.get(one.mark) || [], number = numbers.includes(one.number) ? one.number : numbers.length === 1 ? numbers[0] : null; if (number === null) continue;
    const there = found.get(number) || { hard:0, like:0, count:0, notes:[] };
    found.set(number, { hard:there.hard + one.hard, like:there.like + one.like, count:there.count + one.count, notes:[...there.notes, ...one.notes] });
  }
  return found;
}

const whole = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
// The server's answer, kept to what can be shown.
export function cleanMarks(list) {
  return (Array.isArray(list) ? list : []).filter(one => one && Number.isInteger(one.number) && MARK.test(one.mark)).map(one => ({
    number:one.number, mark:one.mark, hard:whole(one.hard), like:whole(one.like), count:whole(one.count),
    notes:(Array.isArray(one.notes) ? one.notes : []).filter(note => note && ID.test(note.id) && typeof note.text === 'string' && typeof note.author === 'string')
      .map(note => ({ id:note.id, author:note.author, text:note.text, language:['zh', 'ja', 'ko', 'en'].includes(note.language) ? note.language : 'en', helpful:whole(note.helpful), helped:note.helped === true, own:note.own === true })),
  }));
}
// What has helped most stands first; among equals the reader's own language.
export const inOrder = (notes, language) => [...notes].sort((a, b) => b.helpful - a.helpful || (b.language === language) - (a.language === language));

// The language somebody wrote in, for the order and for a screen reader's voice. Han letters alone are read as the reader's own page is.
export function languageOf(text, page) {
  if (/\p{Script=Hangul}/u.test(text)) return 'ko';
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return 'ja';
  return /\p{Script=Han}/u.test(text) ? page === 'ja' ? 'ja' : 'zh' : 'en';
}
export const tidyNote = text => [...String(text).replace(/\s+/g, ' ').trim()].slice(0, NOTE).join('').trim();

const blank = () => ({ marks:[], outbox:[], week:{ number:-1, done:[] } });
const short = (value, most) => typeof value === 'string' && value.length <= most;
const goodMark = one => one && typeof one === 'object' && short(one.lesson, 200) && SECTION.test(one.section) && Number.isInteger(one.number) && one.number >= 0 && MARK.test(one.mark) && short(one.text, 6000) && short(one.title, 400) && KINDS.every(kind => typeof one[kind] === 'boolean') && short(one.note, 2 * NOTE) && Number.isFinite(one.at) && (one.before === undefined || Array.isArray(one.before) && one.before.every(id => ID.test(id)));
const goodErrand = one => one && typeof one === 'object' && (one.do === 'week' ? Number.isInteger(one.week) && Number.isInteger(one.part) : ['mark', 'note', 'remove', 'thank'].includes(one.do) && BOOK.test(one.book));
export function validMargin(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.marks) && value.marks.every(goodMark) && Array.isArray(value.outbox) && value.outbox.every(goodErrand)
    && Boolean(value.week) && Number.isInteger(value.week.number) && Array.isArray(value.week.done) && value.week.done.every(Number.isInteger);
}

const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
// Errands that cancel or repeat each other share a name; only the last one is run.
const errandName = one => one.do === 'week' ? `week ${one.week} ${one.part}` : one.do === 'thank' || one.do === 'remove' ? `${one.do} ${one.id}` : one.do === 'mark' ? `mark ${one.book} ${one.section} ${one.number} ${one.mark} ${one.kind}` : `note ${one.book} ${one.section} ${one.number} ${one.mark}`;

export function createMargins(storage, { now = Date.now, stopped = () => false } = {}) {
  let data = blank(), lost = false;
  try { const saved = JSON.parse(storage?.getItem(KEY) || 'null'); if (saved && validMargin({ ...blank(), ...saved })) data = { ...blank(), ...saved }; } catch { /* begun anew */ }
  // Without room the marks hold for this visit, and the outbox still goes out.
  function save() { if (stopped()) return false; try { storage?.setItem(KEY, JSON.stringify(data)); lost = false; } catch { lost = true; } return !lost; }
  const same = (one, at) => one.lesson === at.lesson && one.section === at.section && one.mark === at.mark && one.number === at.number;
  const find = at => data.marks.find(one => same(one, at));
  function queue(errand) { const name = errandName(errand); data.outbox = [...data.outbox.filter(one => errandName(one) !== name), errand].slice(-WAITING); }
  const wishes = at => one => (one.do === 'note' || one.do === 'remove') && one.book === at.book && one.section === at.section && one.number === at.number && one.mark === at.mark;
  // The server has this note now, and none of those before it.
  function delivered(id) { for (const one of data.marks) if (one.id === id) delete one.before; else if (one.before?.includes(id)) one.before = one.before.slice(one.before.indexOf(id)); }
  const spot = at => ({ book:at.book, section:at.section, number:at.number, mark:at.mark });
  function entry(at) {
    let one = find(at); if (one) return one;
    one = { lesson:at.lesson, title:at.title, section:at.section, number:at.number, mark:at.mark, text:at.text, ...(at.shown && at.shown !== at.text ? { shown:at.shown } : {}), hard:false, like:false, note:'', at:now() };
    data.marks.push(one);
    // The oldest go first, but none that is still to be read again as long as there are others.
    if (data.marks.length > MOST) { const old = data.marks.findIndex(item => item !== one && (!item.hard || item.learnt)); data.marks.splice(Math.max(0, old), 1); }
    return one;
  }
  function tidy(one) { if (!one.hard && !one.like && !one.note) data.marks = data.marks.filter(item => item !== one); }
  return {
    get kept() { return !lost; }, find,
    // The marks of one section, whichever sentence each is at now.
    of:(lesson, section) => data.marks.filter(one => one.lesson === lesson && one.section === section),
    set(at, kind, on) {
      const one = entry(at); one[kind] = on; if (kind === 'hard') { delete one.learnt; if (on) one.at = now(); }
      if (at.book) queue({ do:'mark', ...spot(at), text:at.text, kind, on });
      tidy(one); return save();
    },
    write(at, note, language) {
      const one = entry(at), text = tidyNote(note); if (!text) return false;
      if (one.note === text) return true;
      one.note = text;
      // Until the new words have arrived the server may still have any of the earlier ones.
      if (at.book) { if (one.id) one.before = [...one.before || [], one.id]; one.id = newId(); queue({ do:'note', ...spot(at), text:at.text, id:one.id, note:text, language }); }
      save(); return true;
    },
    erase(at, id = find(at)?.id) {
      const one = find(at), ids = [...one?.before || [], id].filter(Boolean); if (one) { one.note = ''; delete one.id; delete one.before; }
      if (at.book) { data.outbox = data.outbox.filter(errand => errand.do !== 'note' || !wishes(at)(errand)); for (const each of ids) queue({ do:'remove', ...spot(at), id:each }); }
      if (one) tidy(one); return save();
    },
    thank(book, id, on) { queue({ do:'thank', book, id, on }); save(); },
    // Sentences to read again, those of today last: they are for tomorrow.
    hard() { const day = new Date(now()).toDateString(), today = one => new Date(one.at).toDateString() === day; return data.marks.filter(one => one.hard && !one.learnt).sort((a, b) => today(a) - today(b) || a.at - b.at); },
    // Read and understood: off the list here. That it was hard stays true for those who come after.
    learn(one) { const mine = find(one); if (mine) mine.learnt = true; return save(); },
    // A book taken off the shelf takes its marks here along.
    forget(lesson) { if (data.marks.some(one => one.lesson === lesson)) { data.marks = data.marks.filter(one => one.lesson !== lesson); save(); } },
    done:week => data.week.number === week ? [...data.week.done] : [],
    finish(week, part) {
      const done = data.week.number === week ? data.week.done : []; if (done.includes(part)) return false;
      data.week = { number:week, done:[...done, part].sort((a, b) => a - b) }; queue({ do:'week', week, part }); save(); return true;
    },
    waiting:() => data.outbox.length, pending:at => data.outbox.some(wishes(at)),
    // Sends what is waiting, one after another. What the server will never take is dropped; anything else stops here and is tried again later.
    async drain(send) {
      let sent = 0;
      while (data.outbox.length && !stopped()) {
        const errand = data.outbox[0]; let status = 0;
        try { status = (await send(errand)).status; } catch { return { retry:true, sent }; }
        if (stopped()) return { retry:true, sent };
        if (!(status >= 200 && status < 300) && ![400, 403, 404, 410, 413, 422].includes(status)) return { retry:true, sent };
        // It may have been replaced by a newer wish while it was under way.
        if (errand.do === 'note' && status < 300) delivered(errand.id); data.outbox = data.outbox.filter(one => one !== errand); save(); sent++;
      }
      return { retry:data.outbox.length > 0, sent };
    },
  };
}
