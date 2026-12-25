// The book of the week: the same one for everyone, five short parts, and no word about a day that was missed.
import { escapeHtml } from './data.mjs';

const ID = /^[0-9a-f]{32}$/, FRESH = 600000;
const spot = value => value && /^\d{1,4}$/.test(value.section) && (value.index === null || Number.isInteger(value.index) && value.index >= 0);
export function cleanWeek(data) {
  if (!data || !Number.isInteger(data.week) || !ID.test(data.bookId) || typeof data.title !== 'string' || !Array.isArray(data.parts) || !data.parts.length || !data.parts.every(part => spot(part) && part.index !== null && spot(part.until))) return null;
  return { week:data.week, bookId:data.bookId, title:data.title, measure:data.measure ?? null, chapter:typeof data.chapter === 'string' ? data.chapter : '', parts:data.parts.slice(0, 5), readers:data.parts.map((_, i) => Number.isSafeInteger(data.readers?.[i]) && data.readers[i] > 0 ? data.readers[i] : 0) };
}
// The part that has just been read to its end, going from one place in a section to another. `offsets` are the paragraphs of the section.
export function partEnded(week, bookId, section, offsets, from, to) {
  if (!week || week.bookId !== bookId) return -1;
  return week.parts.findIndex(({ until }) => { if (until.section !== section) return false; const end = (until.index === null ? offsets.at(-1) : offsets[until.index])?.end; return from < end && to >= end; });
}
export const partAt = (week, bookId, section, index) => !week || week.bookId !== bookId ? -1 : week.parts.findIndex(({ section:first, index:start, until }) => {
  const after = Number(section) > Number(first) || section === first && index >= start, before = Number(section) < Number(until.section) || section === until.section && (until.index === null || index <= until.index); return after && before;
});

export function createWeek({ t, visitor, margins, hard = () => '', changed = () => {}, now = Date.now }) {
  let week = null, asked = -FRESH, asking = null;
  const done = () => week ? margins.done(week.week) : [];
  // How many others are where the reader has come to; with nobody there nothing is said.
  const others = () => { const last = done().at(-1), n = last === undefined ? 0 : week.readers[last]; return n ? t('week.others', { n }) : ''; };
  return {
    get now() { return week; }, done,
    take(data) { week = cleanWeek(data); asked = now(); changed(); },
    // Asked for when a page shows it; without an answer there simply is no line.
    load(anew = false) {
      if (!anew && now() - asked < FRESH) return asking; asked = now();
      return asking = fetch(`/api/week?visitor=${visitor}`).then(response => response.ok ? response.json() : Promise.reject()).then(data => { week = cleanWeek(data); changed(); }).catch(() => { asked = -FRESH; });
    },
    next() { const read = done(), part = week ? week.parts.findIndex((_, i) => !read.includes(i)) : -1; return part < 0 ? null : part; },
    others,
    // Under a heading that already says what it is, the book is named alone.
    text(headed = false) { return !week ? '' : [headed ? week.title : t('week.of', { title:week.title }), week.chapter, done().length ? t(done().length < week.parts.length ? 'week.part' : 'week.all', { n:done().length, total:week.parts.length }) : t('week.about', { n:week.parts.length }), hard({ id:week.bookId, measure:week.measure }), others()].filter(Boolean).join(' · '); },
    line() { return week ? `<span>${escapeHtml(this.text())}</span> <button type="button" class="link" data-week>${escapeHtml(t(this.next() === null ? 'week.again' : 'week.go'))}</button>` : ''; },
  };
}
