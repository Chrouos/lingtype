// The way from the first short stories to a whole book: the short books of the library, easiest first, then The Wizard of Oz.
import { estimate } from './measure.mjs';

// Under so many new words in a hundred a book is read without looking anything up.
const EASY = 2;
// `stepOf(book)` says whether a book is 'new', 'begun' or 'read'. `reach` is what the word check found, and `far` that a harder book has been read already.
export function nextOnWay(path, stepOf, { reach = 0, far = false } = {}) {
  const steps = path.map(stepOf), last = steps.findLastIndex(step => step !== 'new');
  let from = Math.max(0, last);
  // Nobody is sent back: not from a later book to an earlier one, nor, before the first, to what is too easy for them.
  if (last < 0 && far) from = path.length - 1;
  else if (last < 0 && reach) { from = path.findIndex(book => book.measure && estimate(book.measure, reach) >= EASY); if (from < 0) from = path.length - 1; }
  return path.find((_, i) => i >= from && steps[i] !== 'read') || null;
}
