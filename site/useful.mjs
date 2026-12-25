// How useful a word is to someone who reads: met often enough in good books to be met again, but not in every one of them.
import { counted, everywhere, plainer, useful } from './frequency.mjs';

const rank = new Map([[everywhere, -1], [plainer, 1], [useful, 2]].flatMap(([list, worth]) => list.split(' ').map(word => [word, worth]))), titles = new Set(counted);
// What a word may be a form of, likeliest first. build_library.py undoes the same endings.
const endings = [['ies', 'y'], ['ied', 'y'], ['ily', 'y'], ['es', ''], ['s', ''], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', ''], ['ly', '']];
export function bases(word) {
  const found = [];
  for (const [ending, instead] of endings) if (word.endsWith(ending) && word.length - ending.length + instead.length > 1 && !word.endsWith('ss')) {
    const stem = word.slice(0, -ending.length);
    if (!instead && stem.length > 3 && stem.at(-1) === stem.at(-2) && !/[aeiouls]$/.test(stem)) found.push(stem.slice(0, -1));
    found.push(stem + instead);
  }
  return found;
}
// 2 useful, 1 plainer, 0 rare or not counted, -1 met everywhere.
export const usefulness = word => rank.get([word, ...bases(word)].find(form => rank.has(form))) ?? 0;
// Whether this is one of the books the words were counted in.
export const isCounted = title => titles.has(title);
