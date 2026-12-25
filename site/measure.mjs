// How hard the English of a text is, counted the same way as measure.py does it on the server (test/measure.test.mjs holds the two to
// each other), and how many of its words are new to this reader. Every word belongs to a family (walk, walks, walked); site/ranks.mjs
// lists the families from the commonest on, so what a reader knows can begin as a number: the commonest so many.
import { forms, ranked } from './ranks.mjs';

export const STEPS = [300, 600, 1000, 1500, 2000, 3000, 4500];
// What somebody who comes for the first time is taken to know, until something better is heard.
export const START = 1000;
const LONG = 60_000, SLICES = 12, SLICE = 5_000, OFTEN = 3;
const ENDINGS = [['ies', 'y'], ['ied', 'y'], ['ily', 'y'], ['es', ''], ['s', ''], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', ''], ['ly', '']];
const NO_STEMS = new Set('she the her his him not but and for was are has had you all any its our who out off why how yet nor mine this that then than what when with some'.split(' '));
// Everybody knows a cry, and no list of words has one.
const CRIES = new Set('oh ah ha ho ow eh hm um uh er aha hey wow ok okay'.split(' '));
const places = new Map(ranked.split(' ').map((word, i) => [word, i + 1])), irregular = new Map(forms.split(' ').map(pair => pair.split(':')));

function bases(word) {
  const found = [];
  for (const [ending, instead] of ENDINGS) {
    if (!word.endsWith(ending) || word.endsWith('ss') || word.length - ending.length + instead.length < 3) continue;
    const stem = word.slice(0, -ending.length);
    if (!instead && stem.length > 3 && stem.at(-1) === stem.at(-2) && !'aeiouls'.includes(stem.at(-1))) found.push(stem.slice(0, -1));
    found.push(stem + instead);
  }
  return found.filter(stem => !NO_STEMS.has(stem));
}
const ranks = new Map();
// The place of a word's family from 1, or 0 when it is not among the commonest.
export function rank(word) {
  if (word.length === 1 || CRIES.has(word) || word.endsWith("n't")) return 1;
  word = word.split("'")[0];
  if (!ranks.has(word)) { const form = [word, irregular.get(word), ...bases(word)].find(form => places.has(form)); if (ranks.size > 50_000) ranks.clear(); ranks.set(word, form ? places.get(form) : 0); }
  return ranks.get(word);
}
const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'");
// What a family is called here: its place, or the word itself when it has none. A form without a place stands for itself.
export const familyOf = word => { const lower = plain(word).toLowerCase(); return rank(lower) || lower; };
const sample = text => text.length <= LONG ? text : Array.from({ length:SLICES }, (_, i) => { const at = Math.floor(text.length * i / SLICES); return text.slice(at, at + SLICE); }).join('\n');

// { words, sentence, families }: the families are those a reader may not know, each with the number of hundreds of words it is met in.
function count(source) {
  const text = plain(sample(source)), words = [], small = new Set(), inside = new Set();
  for (const match of text.matchAll(/[A-Za-z]+(?:'[A-Za-z]+)*/g)) {
    const lower = match[0].toLowerCase(); words.push(lower);
    if (match[0][0] === lower[0]) small.add(lower); else if (/[a-z,;] $/.test(text.slice(Math.max(0, match.index - 2), match.index))) inside.add(lower);
  }
  // A word nobody ranks that always has its capital, inside a sentence too, is somebody's name.
  const names = new Set([...inside].filter(word => !small.has(word)).map(word => word.split("'")[0])), families = new Map(); let met = new Set();
  words.forEach((word, i) => {
    if (i % 100 === 0) met = new Set();
    const place = rank(word) || (names.has(word.split("'")[0]) ? 1 : word);
    if (place === 1 || met.has(place)) return;
    met.add(place); families.set(place, (families.get(place) || 0) + 1);
  });
  return { words:words.length, sentence:words.length / Math.max(1, text.match(/[.!?]["'”’)\]]*(?=\s|$)/g)?.length || 0), families };
}
const kept = new WeakMap();
function counted(item) {
  if (kept.get(item)?.text !== item.text) kept.set(item, { text:item.text, ...count(item.text) });
  return kept.get(item);
}
const inHundred = (found, known) => { let sum = 0; for (const [family, times] of found.families) if (!known(family)) sum += times; return found.words ? sum * 100 / found.words : 0; };
const tenth = value => Math.round(value * 10) / 10;
// The same as measure.py gives.
export function measure(text) {
  const found = count(text);
  return { words:found.words, sentence:found.words ? tenth(found.sentence) : 0, new:STEPS.map(step => tenth(inHundred(found, family => family <= step))) };
}

export const cleanMeasure = value => value && Number.isFinite(value.sentence) && value.sentence > 0 && Array.isArray(value.new) && value.new.length === STEPS.length && value.new.every(n => Number.isFinite(n) && n >= 0) ? { sentence:value.sentence, new:[...value.new] } : null;
// From 1, for the first short texts, to 5, for papers and the longest words: the new words in a hundred for whoever knows the commonest
// thousand families, and the length of the sentences. The same for every reader; 0 where nothing is known of the text.
export function levelOf(item) {
  if (!item || item.notebook) return 0;
  let fresh, sentence;
  // In a text shorter than a hundred words, a single new word is not yet a hard text.
  // Of a few lines somebody has put in themselves nothing is said: they may be anything.
  if (typeof item.text === 'string') { const found = counted(item); if (!found.words || item.custom && found.words < 100) return 0; fresh = inHundred(found, family => family <= 1000) * Math.min(1, found.words / 100); sentence = found.sentence; }
  else if (item.measure) { fresh = item.measure.new[2]; sentence = item.measure.sentence; }
  else return 0;
  const hard = fresh + Math.min(sentence, 30) / 3;
  return hard <= 9 ? 1 : hard <= 12.5 ? 2 : hard <= 18 ? 3 : hard <= 22 ? 4 : 5;
}

// The level of a book of which only the title is told, as a game of typing in turns does.
export const levelNamed = (title, ...lists) => levelOf(lists.flat().find(item => item.title === title));

// What this reader knows: the commonest `size` families, and whatever they have shown to know or not to know.
// `notebook` is the word notebook, `words` those marked as known, `typed` the paragraphs read, each as its list of families.
export function createReader({ size = START, notebook = [], words = [], typed = [] } = {}) {
  const unknown = new Set(), known = new Set(words.map(familyOf)), met = new Map();
  for (const entry of notebook) (entry.known || entry.recalled > 0 || entry.recognised > 0 ? known : unknown).add(familyOf(entry.word));
  // A word typed in several paragraphs and never put into the notebook is taken to be known.
  for (const families of typed) for (const family of families) met.set(family, (met.get(family) || 0) + 1);
  for (const [family, times] of met) if (times >= OFTEN && !unknown.has(family)) known.add(family);
  for (const family of known) unknown.delete(family);
  const knows = family => !unknown.has(family) && (known.has(family) || family <= size);
  // For a book of which only the server's measure is here: what is known beyond the start counts as so many families more.
  const reach = Math.max(300, Math.min(4500, size + [...known].filter(family => !(family <= size)).length - [...unknown].filter(family => family <= size).length));
  return { size, reach, knows };
}
export const familiesIn = text => new Set(Array.from(plain(text).matchAll(/[A-Za-z]+(?:'[A-Za-z]+)*/g), match => match[0].toLowerCase()).map(word => rank(word) || word));
// Between two of the server's steps the number is drawn as a line.
export function estimate(measured, reach) {
  const after = STEPS.findIndex(step => step >= reach);
  if (after <= 0) return measured.new[after < 0 ? STEPS.length - 1 : 0];
  const part = (reach - STEPS[after - 1]) / (STEPS[after] - STEPS[after - 1]);
  return measured.new[after - 1] + (measured.new[after] - measured.new[after - 1]) * part;
}
// How many words in a hundred are new to this reader; null where it cannot be said, as of a few lines.
export function newWords(item, reader) {
  if (typeof item?.text === 'string') { const found = counted(item); return found.words < 100 ? null : inHundred(found, reader.knows); }
  return item?.measure ? estimate(item.measure, reader.reach) : null;
}
