// From the first stories to a whole book: how many words of each book are new to this reader, which book comes next, and the word check
// that may say where to begin. What the reader knows is worked out here, from what is kept in the browser anyway; nothing is sent.
import { escapeHtml, passageParts } from './data.mjs';
import { createReader, familiesIn, levelOf, newWords } from './measure.mjs';
import { bookProgress, nextUnread, readReading, readingSections } from './reading.mjs';
import { nextOnWay, readLeft } from './way.mjs';
import { createWordCheck, readVocabulary } from './word-check.mjs';

export function createBridge({ get, t, storage, lessons, notebook, knownWords, path, open, read, changed }) {
  // The words of each paragraph read stay counted: only what has been read since is looked at again.
  const paragraphs = new WeakMap(); let last = null, reader = null, size = readVocabulary(storage)?.size || 0;
  function typed(reading) {
    return lessons.filter(item => !item.notebook && reading[item.id]).flatMap(item => {
      const text = item.text; if (paragraphs.get(item)?.text !== text) paragraphs.set(item, { text, parts:new Map() });
      const { parts } = paragraphs.get(item), sections = Object.entries(reading[item.id].read), sources = readingSections(item);
      return sections.flatMap(([section, numbers]) => {
        let all = null; const source = sources.find(one => one.value === section)?.source; if (!source) return [];
        return numbers.map(number => { const key = `${section}:${number}`; if (!parts.has(key)) { all ??= passageParts(source); parts.set(key, familiesIn(all[number] || '')); } return parts.get(key); });
      });
    });
  }
  // Worked out again only when something the reader did has changed it.
  function who() {
    let kept = null; try { kept = storage?.getItem('lingtype-reading'); } catch { /* nothing read is remembered */ }
    const marked = [...knownWords, ...lessons.flatMap(item => item.knownWords || [])], now = [kept, notebook(), marked.length, size, lessons.length];
    if (!last || now.some((value, i) => value !== last[i])) { last = now; reader = createReader({ size:size || undefined, notebook:notebook(), words:marked, typed:typed(readReading(storage)) }); }
    return reader;
  }
  const own = id => lessons.find(item => item.publicId === id);
  const stepOf = reading => book => { const item = own(book.id), entry = item && reading[item.id]; return !entry ? 'new' : nextUnread(item, entry) ? 'begun' : 'read'; };
  const bridge = {
    text(item) { if (!item || item.notebook) return ''; const n = newWords(item, who()); return n === null ? '' : n < 1 ? t('new.few') : t('new.about', { n:Math.round(n) }); },
    // The same in the few letters a cover has room for.
    short(item) { const n = newWords(item, who()); return n === null || n < 1 ? '' : t('new.cover', { n:Math.round(n) }); },
    // Of some books the one with the fewest new words; one that was never measured only if there is no other.
    easiest:books => books.map(book => [newWords(own(book.id) || book, who()) ?? 100, book]).sort(([a], [b]) => a - b)[0]?.[1],
    // The book of the way a reader is led to now, and null when there is none left.
    next(ahead = false) {
      if (!path().length) return null;
      const reading = readReading(storage), steps = new Set(path().map(book => book.id));
      const far = lessons.some(item => item.custom && !item.notebook && !steps.has(item.publicId) && reading[item.id] && levelOf(item) > 2 && bookProgress(item, reading[item.id]).percent >= 20);
      const step = stepOf(reading), left = readLeft(storage);
      return nextOnWay(path(), book => own(book.id) ? step(book) : left[book.id] || 'new', { reach:size && who().reach, far, ahead });
    },
    has:id => path().some(book => book.id === id),
    checked:() => size > 0,
    // The books of the way in their order, on the first page of the library.
    paint(shown) {
      const box = get('public-way');
      if (box && shown !== undefined) {
        box.hidden = !shown || path().length < 2;
        if (!box.hidden) {
          const next = bridge.next(), step = stepOf(readReading(storage));
          box.innerHTML = `<h2 id="public-way-heading">${escapeHtml(t('way.title'))}</h2><ol>${path().map(book => { const state = book.id === next?.id ? 'here' : step(book); return `<li class="${state}"><button type="button" data-book-id="${book.id}"><b lang="en">${escapeHtml(book.title)}</b><small>${escapeHtml(bridge.text(own(book.id) || book))}</small>${state === 'new' ? '' : `<span class="way-state">${escapeHtml(t(`way.${state}`))}</span>`}</button></li>`; }).join('')}</ol><p class="check-line" data-check-line></p>`;
        }
      }
      for (const line of globalThis.document?.querySelectorAll?.('[data-check-line]') || []) line.innerHTML = bridge.offer();
    },
    offer:(why = 'check.offer') => check.can ? `<span>${escapeHtml(size ? t('check.known', { n:size.toLocaleString() }) : t(why))}</span><button type="button" data-word-check>${escapeHtml(t(size ? 'check.again' : 'check.open'))}</button>` : '',
    // After the last story, where the first of these books comes next.
    offerAfter(node) { if (!size && check.can) node?.insertAdjacentHTML?.('afterend', `<p class="check-line">${bridge.offer('check.after')}</p>`); },
    // The next book, where the shelf has nothing half read.
    card:(book, cover) => `<div class="continue-cover" aria-hidden="true">${cover}</div><div class="continue-info"><p class="eyebrow">${escapeHtml(t('way.next'))}</p><h2 lang="en">${escapeHtml(book.title)}</h2><p class="muted">${escapeHtml(bridge.text(own(book.id) || book))}</p></div><button class="btn primary" type="button" data-way="${book.id}">${escapeHtml(t('way.start'))}</button>`,
    repaint:() => check.repaint(),
  };
  const check = createWordCheck({ get, t, storage, advice:() => bridge.next(true), go:book => read(book.id), done(found) { size = found; changed(); } });
  globalThis.document?.addEventListener?.('click', event => {
    const target = event.target.closest?.('[data-word-check],[data-way]'); if (!target) return;
    if ('wordCheck' in target.dataset) check.open(target); else read(target.dataset.way);
  });
  get('public-way')?.addEventListener('click', event => { const id = event.target.closest?.('[data-book-id]')?.dataset.bookId; if (id) open(id); });
  return bridge;
}
