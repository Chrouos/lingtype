// What the night asks the reader to remember, and when. Typing a word that is on the
// screen teaches the fingers; only a word brought back from memory counts as known.
import { suggestWords } from './vocabulary.mjs';
import { glossed } from './glossary.mjs';
import { isCounted, usefulness } from './useful.mjs';
import { dueWords, wholeWordOffset } from './notebook.mjs';

// Words that name something in the house light that thing. Every other word becomes a book on the shelf.
const things = {
  fire:['fire', 'fires', 'flame', 'flames', 'hearth', 'fireplace'], lamps:['lamp', 'lamps', 'light', 'lights', 'radiance', 'lilies'],
  bubbles:['bubble', 'bubbles', 'glass', 'glasses', 'wine'], chairs:['chair', 'chairs', 'armchair', 'embraced'],
  slate:['geometry', 'school', 'lesson', 'lessons', 'triangle'], cube:['cube'], candleA:['candle', 'candles', 'recondite'], candleB:['paradox'],
};
const thingOf = new Map(Object.entries(things).flatMap(([thing, words]) => words.map(word => [word, thing])));
// The people of The Time Machine sit in the house while it is read, and some words belong to them.
const people = new Map([['traveller', 'traveller'], ['twinkled', 'eyes'], ['flushed', 'face'], ['forefinger', 'finger'], ['argumentative', 'filby']]);
export const hasPeople = title => title === 'The Time Machine';
export const thingFor = (word, title) => (hasPeople(title) && people.get(word)) || thingOf.get(word) || null;

// Longer words that carry little meaning of their own.
const plain = new Set('rather anything something nothing everything anyone someone everyone everybody somebody nobody almost perhaps really things thing always never quite though although however either neither whether without within towards toward himself herself itself myself themselves yourself ourselves another certain certainly another merely simply indeed instead seemed seems going getting having being making taken taking think thought thinks could would should might shall cannot others other whole people person place first second third little great several enough already often along across around behind below above under until while where which whose those these their there where every again began begin still right maybe usually suddenly looked looking talked talking telling heard meant course world moment yesterday tomorrow today wrong cried smiled wonder happened believe remember please morning evening anyhow round'.split(' '));

export const saysLittle = word => plain.has(word);

// The words last met, as lights on the shelf. A word that is due has nearly gone out.
export function remembered(entries, now = Date.now(), limit = 14) {
  const due = new Set(dueWords(entries, now));
  return [...entries].sort((a, b) => (b.last || b.added) - (a.last || a.added)).slice(0, limit).map(entry => ({ word:entry.word, level:due.has(entry) ? .16 : .8 }));
}

// Words of a sentence worth bringing back, best first: words the house can show or the book explains, then those met often enough to be met
// again, a middling length first. In a book the counting was done in, a word that is not counted is too rare to be asked for; elsewhere it comes last.
export function targetWords(sentence, { skip = new Set(), title = '' } = {}) {
  const capital = word => new RegExp(`(?:^|[^A-Za-z])${word[0].toUpperCase()}${word.slice(1)}(?![A-Za-z])`).test(sentence) && !new RegExp(`(?:^|[^A-Za-z])${word}(?![A-Za-z])`).test(sentence);
  // One form of a word is enough for a night: accept and accepted are asked as one.
  const stems = new Set([...skip].map(word => word.slice(0, 5)));
  return suggestWords(sentence, 200)
    .filter(word => /^[a-z]+$/.test(word) && (word.length > 3 || thingFor(word, title)) && word.length < 16 && !plain.has(word) && !stems.has(word.slice(0, 5)) && !capital(word) && askable(sentence, word))
    .map((word, order) => { const thing = thingFor(word, title), use = usefulness(word); return { word, order, worth:glossed(title, word, 'zh') ? 6 + (thing ? 6 : 0) + (use < 0 ? -3 : 0) : thing ? 5 : use }; })
    .filter(entry => entry.worth > 0 || entry.worth === 0 && entry.word.length > 4 && !isCounted(title))
    .sort((a, b) => b.worth - a.worth || Math.abs(a.word.length - 8) - Math.abs(b.word.length - 8) || a.order - b.order).map(entry => entry.word);
}

export function gap(sentence, word) {
  const start = wholeWordOffset(sentence, word);
  return start < 0 ? null : [sentence.slice(0, start), sentence.slice(start + word.length)];
}

// A sentence that uses the word twice would show the answer beside the gap.
export const askable = (sentence, word) => { const parts = gap(sentence, word); return Boolean(parts) && !gap(parts[1], word); };

function distance(a, b) {
  let row = Array.from({ length:b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
// right, near (a slip in the spelling) or wrong
export function judge(answer, word) {
  const given = answer.trim().toLowerCase().replace(/’/g, "'");
  if (given === word) return 'right';
  return given.length > 2 && distance(given, word) <= (word.length > 7 ? 2 : 1) ? 'near' : 'wrong';
}
// Help comes a little at a time. The last step is the word itself.
export const LAST_HINT = 2;
export const hint = (word, level) => level <= 0 ? '' : level === 1 ? word[0] : word;

// When a sentence comes back. A word waits until other sentences have passed, so that it
// must be remembered, and echoes keep apart from each other, so that the story is not broken up.
export function createEchoes({ every = 3, wait = 2, reviews = [] } = {}) {
  const waiting = [], due = [...reviews]; let read = 0, last = 0;
  return {
    met(item) { waiting.push({ item, at:read, again:false }); },
    has:word => waiting.some(entry => entry.item.word === word) || due.some(item => item.word === word),
    // Call when a sentence is finished. Returns what to ask now, if anything.
    passed() {
      read++;
      if (read - last < every) return null;
      const index = waiting.findIndex(entry => read - entry.at > wait);
      // Words from earlier nights take turns with tonight's.
      const review = due.length && (index < 0 || Math.floor(read / every) % 2 === 1);
      if (!review && index < 0) return null;
      last = read;
      return review ? due.shift() : waiting.splice(index, 1)[0].item;
    },
    // A question that could not be put is asked at the next sentence instead.
    back(item) { waiting.unshift({ item, at:-wait - 1 }); last = read - every; },
    // A word that needed help is asked once more the same night.
    answered(item, helped) { if (helped && !item.again) waiting.push({ item:{ ...item, again:true }, at:read }); },
  };
}
