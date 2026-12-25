// When the translation of a sentence is seen: always, once the sentence has been typed, or only when it is asked for.
// What is hidden keeps its place, so nothing moves when it comes.
import { escapeHtml } from './data.mjs';

export const meanings = ['always', 'after', 'ask'];
// Until the reader chooses, the easiest texts show everything. In any other the English is read first.
export const meaningFor = (chosen, level) => meanings.includes(chosen) ? chosen : level === 1 || level === 2 ? 'always' : 'after';

export function createVeil({ t, mode, rich = escapeHtml }) {
  // The sentences looked behind, and the last one of the chapter before.
  let peeked = new Set(), whole = false, parting = null;
  const seen = (index, done) => mode() === 'always' || peeked.has(index) || mode() === 'after' && done;
  return {
    seen,
    clear() { peeked = new Set(); whole = false; parting = null; },
    // Shows what is hidden, or hides it again. False where there is nothing to look behind.
    peek(index, done = false) { if (mode() === 'always' || mode() === 'after' && done) return false; if (!peeked.delete(index)) peeked.add(index); return true; },
    show(index) { peeked.add(index); },
    part(text, translation) { parting = translation ? { text, translation, asked:mode() === 'ask' } : null; }, parting:() => parting,
    // A translation that fits no single sentence is one piece for the whole text.
    whole:() => mode() === 'always' || whole, peekWhole() { if (mode() === 'always') return false; whole = !whole; return true; },
    now(translation, index, done) {
      if (!translation) return '';
      if (seen(index, done)) return `<p class="tr"><span class="now">${rich(translation)}</span></p>`;
      return `<p class="tr veiled"><span class="now">${rich(translation)}</span><button type="button" class="peek" data-peek tabindex="-1" aria-label="${escapeHtml(t('meaning.peek'))}"><span>${escapeHtml(t(mode() === 'after' ? 'meaning.later' : 'meaning.asked'))}</span><kbd>↓</kbd></button></p>`;
    },
    // Under the sentence just finished, for as long as the next one is typed.
    past(translation, index, named = false) {
      if (mode() === 'always' || !translation || mode() === 'ask' && !(index < 0 ? parting?.asked : peeked.has(index))) return '';
      return `<p class="tr past"><span${named ? '' : ' class="sr-only"'}>${escapeHtml(t('meaning.past'))}</span>${rich(translation)}</p>`;
    },
  };
}
