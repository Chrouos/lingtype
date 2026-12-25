// The way from the first short stories to a whole book: the short books of the library, easiest first, then The Wizard of Oz.
import { estimate } from './measure.mjs';

// The library books a reader has taken off their own shelf, 'read' to the end or 'left' before it: nobody is led straight back to those.
// Opening one again by hand still works.
const KEY = 'lingtype-left', MOST = 200;
export const validLeft = data => Boolean(data) && typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length <= MOST && Object.entries(data).every(([id, how]) => /^[0-9a-f]{32}$/.test(id) && ['read', 'left'].includes(how));
export function readLeft(storage) { try { const data = JSON.parse(storage?.getItem(KEY)); return validLeft(data) ? data : {}; } catch { return {}; } }
export function leaveBook(storage, id, how) {
  const { [id]:_, ...others } = readLeft(storage), left = Object.fromEntries([...Object.entries(others), [id, how]].slice(-MOST)); if (!validLeft(left)) return false;
  try { storage.setItem(KEY, JSON.stringify(left)); return true; } catch { return false; }
}

// Under so many new words in a hundred a book is read without looking anything up.
const EASY = 2;
// `stepOf(book)` says whether a book is 'new', 'begun', 'read' or 'left'; one that was left is passed over, and says nothing of how far the reader has come. `reach` is what the word check found, and `far` that a harder book has been read already. `ahead` lets a book that turned
// out too easy be left, for the advice right after the check; otherwise a reader goes on from where they are.
export function nextOnWay(path, stepOf, { reach = 0, far = false, ahead = false } = {}) {
  const steps = path.map(stepOf), last = steps.findLastIndex(step => step === 'begun' || step === 'read');
  const fits = () => { const at = path.findIndex(book => book.measure && estimate(book.measure, reach) >= EASY); return at < 0 ? path.length - 1 : at; };
  let from = Math.max(0, last);
  // Nobody is sent back: not from a later book to an earlier one, nor, before the first, to what is too easy for them.
  if (last < 0 && far) from = path.length - 1;
  else if (reach && (last < 0 || ahead)) from = Math.max(from, fits());
  return path.find((_, i) => i >= from && !['read', 'left'].includes(steps[i])) || null;
}
