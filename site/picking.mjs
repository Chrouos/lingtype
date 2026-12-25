// What is read together and what is asked about it, chosen from the sentences of a book.
// All of it follows from the text alone, so a unit test can hold it to what it promises.
import { partOffsets, readingSections } from './reading.mjs';
import { sentencesOf } from './margin.mjs';
import { plainText } from './paper.mjs';
import { saysLittle, targetWords } from './recall.mjs';
import { wholeWordOffset } from './notebook.mjs';
import { usefulness } from './useful.mjs';

// A paragraph worth stopping at has a few sentences; one of a single line is joined to the next, and a very long one is cut.
const ENOUGH = 35, FULL = 130, FEW = 3, MOST = 9, LETTERS = 2800, ONE = 1400;
export const PASSAGES = 8;
const words = text => text.match(/[A-Za-z][A-Za-z'’-]*/g) || [], tidy = text => text.replace(/\s+/g, ' ').trim();

// The sentences of a section from one place in it to another, in portions that can be read in a few minutes.
// `ends` says where in the section a portion stops, which is how the reader's place is kept.
export function portions(item, bookId, value, from = 0, to = Infinity, most = PASSAGES) {
  const section = readingSections(item).find(one => one.value === value); if (!section) return [];
  const found = []; let open = null;
  const shut = () => { if (open?.sentences.length) found.push(open); open = null; };
  for (const one of sentencesOf(section.source)) {
    if (one.end <= from || !one.mark || one.text.length > ONE) continue; if (one.start >= to || found.length >= most) break;
    if (open && (open.sentences.length >= MOST || open.words + words(one.text).length > FULL && open.sentences.length >= FEW || open.letters + one.text.length > LETTERS)) shut();
    open ||= { bookId, title:item.title, section:value, sentences:[], words:0, letters:0, starts:one.start };
    open.sentences.push({ raw:one.text, text:tidy(plainText(one.text, item.formulas)), number:one.number, mark:one.mark }); open.words += words(one.text).length; open.letters += one.text.length; open.ends = one.end;
    if (/^\s*\n\s*\n/.test(section.source.slice(one.end)) && open.words >= ENOUGH && open.sentences.length >= FEW) shut();
  }
  shut();
  // A last line alone is read with what comes before it.
  const last = found.at(-1), before = found.at(-2); if (before && last.sentences.length < 2 && before.sentences.length < MOST + 2 && before.letters + last.letters <= LETTERS) { before.sentences.push(...last.sentences); before.words += last.words; before.ends = last.ends; found.pop(); }
  return found.slice(0, most);
}
// From a paragraph of a book on, into the sections after it.
export function ahead(item, bookId, { section, index }, most = PASSAGES) {
  const sections = readingSections(item), at = Math.max(0, sections.findIndex(one => one.value === section)), found = [];
  for (let i = at; i < sections.length && found.length < most; i++) found.push(...portions(item, bookId, sections[i].value, i === at ? partOffsets(sections[i].source)[index]?.start ?? 0 : 0, Infinity, most - found.length));
  return found;
}
// What was read last in a book: the paragraphs up to where the reader is, the latest portions first.
export function behind(item, bookId, entry, most = 3) {
  const found = []; if (!entry) return found;
  const sections = readingSections(item).filter(one => entry.read?.[one.value]?.length), at = sections.findIndex(one => one.value === entry.section), order = at < 0 ? sections.reverse() : [sections[at], ...sections.slice(0, at).reverse(), ...sections.slice(at + 1).reverse()];
  for (const { value, source } of order) {
    const offsets = partOffsets(source), read = entry.read[value].filter(i => i < offsets.length), runs = [];
    for (const i of read) if (runs.at(-1)?.at(-1) === i - 1) runs.at(-1).push(i); else runs.push([i]);
    const near = value === entry.section ? entry.at : Infinity; runs.sort((a, b) => Math.abs(a.at(-1) - near) - Math.abs(b.at(-1) - near));
    for (const run of runs) {
      // Only so far back that the reader still knows it.
      const back = run.slice(-30); found.push(...portions(item, bookId, value, offsets[back[0]].start, offsets[back.at(-1)].end, 99).reverse()); if (found.length >= most) return found.slice(0, most);
    }
  }
  return found;
}

// ---- 找出這一句
// Names and figures look the same in a translation, so a sentence that is the only one with a certain name can be told without reading.
export function namesIn(text, others = '') {
  const inside = [...text.matchAll(/(^|[^A-Za-z])([A-Z][A-Za-z'’]+|\d[\d,.:]*)/g)].filter(found => { const before = text.slice(0, found.index + found[1].length).trimEnd(), word = found[2]; if (/^I(?:['’]|$)/.test(word)) return false; if (/^\d/.test(word)) return true;
    const first = !before || !/\b(?:Mrs?|Ms|Dr|St|Prof|Capt|Col)\.$/.test(before) && /[.!?:“"‘(—-]['"’”)]*$/.test(before) || /["“‘]$/.test(before); return !first || !SMALL.has(word.toLowerCase()) && word.length > 2 && !usefulness(word.toLowerCase().replace(/['’]s$/, '')) || new RegExp(`[a-z,;] ${word.replace(/['’]s$/, '')}(?![A-Za-z])`).test(others); });
  return [...new Set(inside.map(found => found[2].replace(/['’]s$/, '').replace(/[,.:]+$/, '').toLowerCase()))];
}
const long = text => words(text).length;
// Speech, a question and an exclamation look the same in a translation too.
const TELLS = [/["“”]/, /\?/, /!/];
// Two sentences that are nearly the same can only be told apart by chance.
const alike = (a, b) => { const [one, other] = [a, b].map(text => new Set(words(text.toLowerCase()))), both = [...one].filter(word => other.has(word)).length; return both / Math.max(one.size, other.size) > .7; };
// Sentences with others of about their length beside them, none of which a name gives away. The ones that ask most reading come first in each passage.
export function findItems(passages, { most = 6, each = 2, skip = new Set() } = {}) {
  const found = [];
  passages.forEach(({ sentences }, p) => {
    const all = sentences.map(one => one.text).join(' '), names = sentences.map(one => new Set(namesIn(one.text, all))), taken = [];
    const fit = sentences.map((one, target) => {
      const size = long(one.text); if (size < 4 || size > 45 || skip.has(one.mark) || sentences.some((other, i) => i !== target && other.text === one.text)) return null;
      const near = sentences.map((other, i) => ({ i, size:long(other.text) })).filter(({ i, size:other }) => i !== target && !sentences.some((twin, j) => j < i && twin.text === sentences[i].text) && other >= 3 && other >= size / 2 && other <= size * 2)
        .sort((a, b) => Math.abs(a.i - target) - Math.abs(b.i - target)).slice(0, 4).map(({ i }) => i);
      if (near.length < 2 || near.some(i => alike(one.text, sentences[i].text)) || TELLS.some(sign => !near.some(i => sign.test(sentences[i].text) === sign.test(one.text))) || [...names[target]].some(name => !near.some(i => names[i].has(name)))) return null;
      return { p, pool:[target, ...near].sort((a, b) => a - b), target, worth:Math.min(size, 20) + near.length * 5 };
    }).filter(Boolean).sort((a, b) => b.worth - a.worth || a.target - b.target);
    for (const one of fit) if (taken.length < each && !taken.some(({ target }) => Math.abs(target - one.target) < 2 && fit.length > each)) taken.push(one);
    found.push(...taken.sort((a, b) => a.target - b.target).map(({ p, pool, target }) => ({ p, pool, target })));
  });
  return found.slice(0, most);
}
// Without a meaning there is nothing to look for, and two sentences with the same one cannot be told apart.
export async function withMeaning(passages, items, translate) {
  const pools = await Promise.all(items.map(({ p, pool }) => translate(pool.map(i => passages[p].sentences[i].text)).catch(() => [])));
  return items.filter(({ p, pool, target }, i) => { const at = pool.indexOf(target), meaning = pools[i][at]?.trim(); return meaning && meaning !== passages[p].sentences[target].text && !pools[i].some((other, j) => j !== at && other?.trim() === meaning); });
}

// ---- 聽了再補
// So many gaps make a game; where the words worth knowing are fewer, plainer ones are heard and typed as well.
const GAPS = 4;
const plainWords = text => [...new Set(words(text))].filter(word => /^[a-z]{3,}$/.test(word) && !SMALL.has(word) && !saysLittle(word)).sort((a, b) => (b.length > 3) - (a.length > 3) || usefulness(b) - usefulness(a) || b.length - a.length);
// One word of a sentence that is worth knowing, stands only once in it, and is not to be read anywhere else in the passage.
export function mendItems(passages, { most = 3, enough = GAPS, skip = new Set() } = {}) {
  const asked = new Set(skip);
  const found = passages.map(({ title, sentences }, p) => {
    const gaps = [];
    sentences.forEach((one, i) => {
      if (long(one.text) < 4 || long(one.text) > 45) return;
      add(i, targetWords(one.text, { title, skip:asked }));
    });
    // The words that are met everywhere come last, and only until there is something to do.
    for (const [least, until] of [[0, enough], [-1, enough - 1]]) sentences.forEach((one, i) => { if (gaps.length < until && !gaps.some(gap => gap.i === i) && long(one.text) >= 4 && long(one.text) <= 45) add(i, plainWords(one.text).filter(word => !asked.has(word) && usefulness(word) >= least)); });
    return { p, gaps };
    function add(i, fit) {
      const { text } = sentences[i], word = fit.find(word => !sentences.some((other, j) => j !== i && wholeWordOffset(other.text, word) >= 0) && wholeWordOffset(text.slice(wholeWordOffset(text, word) + 1), word) < 0);
      if (word) { asked.add(word); const at = wholeWordOffset(text, word); gaps.push({ i, word:text.slice(at, at + word.length) }); }
    }
  }).filter(({ gaps }) => gaps.length > 1);
  // The latest passages come first, but one with hardly a gap only when there is nothing better.
  return [...found.filter(({ gaps }) => gaps.length > 2), ...found.filter(({ gaps }) => gaps.length < 3)].slice(0, most);
}

// ---- 故事排隊
// What ties a sentence to those before it: a word that says so near its beginning, or somebody or something it takes up from there.
const TIES = ['after that', 'after a while', 'at last', 'in the end', 'at once', 'just then', 'for this reason', 'then', 'but', 'so', 'yet', 'however', 'therefore', 'finally', 'afterwards', 'afterward', 'suddenly', 'instead', 'still', 'soon', 'next', 'thus', 'later', 'and', 'or', 'nor', 'besides', 'meanwhile', 'otherwise', 'nevertheless', 'presently', 'again', 'also', 'too'];
// These say so further on in a sentence as well: „She then went out.”
const INSIDE = ['after that', 'at last', 'in the end', 'then', 'however', 'therefore', 'finally', 'afterwards', 'soon', 'again', 'also', 'too', 'nevertheless', 'presently'];
// Of these only what stands near the beginning looks back: not „we can then go”, nor „as soon as”.
const EARLY = ['then', 'soon', 'again', 'afterwards', 'presently'];
const PERSON = ['he', 'she', 'his', 'her'], THING = ['it', 'they', 'its', 'their', 'this', 'that', 'these', 'those', 'such', 'both', 'neither'];
const SMALL = new Set('the a an and or but so of to in on at for with from by as is was were be been are had has have did do does not no he she it they his her its their him them this that these those there then when while which who whom what all one some very into out up down over if would could should will can may might must said same other first last next whole only rest'.split(' '));
const NEW = noun => new RegExp(`\\b(?:an?|some|two|three|four|five|many|several|little|old|new|great|big|small|young)\\s+(?:[a-z]+\\s+){0,2}${noun}(?:e?s)?\\b`, 'i');
const startsWith = (low, list) => list.find(word => low.startsWith(word) && !/[a-z'’]/.test(low[word.length] || ' '));
const someone = text => /\b(?:man|woman|boy|girl|king|queen|father|mother|wife|husband|brother|sister|son|daughter|witch|wizard|uncle|aunt|child|friend|doctor|captain|fox|wolf|lion|dog|cat|prince|princess|old lady|gentleman)\b/i.test(text) || /[a-z,;] (?!I\b)[A-Z][a-z]+/.test(text) || /^[^A-Za-z]*(?!(?:The|An?|In|On|At|When|While|After|As|If|It|He|She|They|There|His|Her|Then|But|And|So|One|This|That|What|How|Why|For|With|By|To|Of|From|Not|No|All|Every|Even|Once)\b)[A-Z][a-z]+ [a-z]+(?:ed|s)?\b/.test(text);
// Every tie of a sentence in a row of them: the words, and which of the others it has to come after (null for any one).
export function tiesOf(texts, at) {
  const text = texts[at], lead = /^[^A-Za-z]*/.exec(text)[0].length, low = text.slice(lead).toLowerCase(), found = [], span = (from, length) => [from, from + length];
  const opens = startsWith(low, TIES); if (opens) found.push({ span:span(lead, opens.length), after:null, strong:true });
  else { const inner = INSIDE.map(word => [word, new RegExp(`(?:^|[ ,;])(${word})(?=[${word === 'too' ? '' : ' '},.;!?])`).exec(low.slice(0, 60))]).find(([word, hit]) => hit && !/\bas $/.test(low.slice(0, hit.index + 1)) && (!EARLY.includes(word) || hit.index && long(low.slice(0, hit.index)) < 4 && !/["“”]/.test(low.slice(0, hit.index)))); if (inner) found.push({ span:span(lead + inner[1].index + inner[1][0].length - inner[0].length, inner[0].length), after:null, strong:true }); }
  // „a box” and then „the box”: what is known here was new in just one of the others.
  for (const hit of text.matchAll(/\b(?:the|this|that|these|those|his|her|its|their) ([a-z]+ )?([a-z]{3,})\b/gi)) {
    const noun = hit[2].toLowerCase().replace(/s$/, ''); if (SMALL.has(hit[2].toLowerCase()) || SMALL.has(hit[1]?.trim().toLowerCase()) || NEW(noun).test(text)) continue;
    const from = texts.flatMap((other, i) => i !== at && NEW(noun).test(other) ? [i] : []); if (from.length === 1) found.push({ span:span(hit.index, hit[0].length), after:from[0], strong:true });
  }
  const person = startsWith(low, PERSON), thing = person ? null : startsWith(low, THING);
  if (person) { const from = texts.flatMap((other, i) => i !== at && !startsWith(other.replace(/^[^A-Za-z]*/, '').toLowerCase(), PERSON) && someone(other) ? [i] : []); if (from.length) found.push({ span:span(lead, person.length), after:from.length === 1 ? from[0] : null, strong:from.length === 1 }); }
  if (thing) found.push({ span:span(lead, thing.length), after:null, strong:false });
  return found;
}
const ORDERS = [0, 1, 2, 3].flatMap((a, _, all) => all.filter(b => b !== a).flatMap(b => all.filter(c => c !== a && c !== b).map(c => [a, b, c, 6 - a - b - c])));
// How many orders the ties leave open. The order of the book is always one of them, or a tie has been misread.
export function ordersOf(texts) {
  const ties = texts.map((_, at) => tiesOf(texts, at)), fits = order => order.every((at, place) => ties[at].every(({ after }) => after === null ? place > 0 : order.indexOf(after) < place));
  return { ties, left:ORDERS.filter(fits).length, own:fits([0, 1, 2, 3]) };
}
// Four sentences in a row, of which the first leans on nothing and each of the others on something before it, so that few orders are left.
export function orderItems(passages, { most = 3, open = 6, skip = new Set() } = {}) {
  const found = [];
  passages.forEach(({ sentences }, p) => {
    for (let first = 0; first + 4 <= sentences.length; first++) {
      const four = sentences.slice(first, first + 4), texts = four.map(one => one.text), sizes = texts.map(long);
      if (skip.has(four[0].mark) || four.some((one, i) => one.number !== four[0].number + i) || sizes.some(size => size < 3 || size > 40) || texts.some(text => !/[.!?]["'”’)]*$/.test(text)) || new Set(texts).size < 4) continue;
      const { ties, left, own } = ordersOf(texts); if (!own || left > open || ties[0].length || ties.slice(1).some(list => !list.length)) continue;
      const best = ties.slice(1).map(list => list.find(one => one.after !== null) || list.find(one => one.strong) || list[0]), links = best.map(one => one.span);
      // „She … She … She …” may stand in any order, and so may three lines that begin with „and”.
      if (best.filter(one => one.strong).length < 2 || new Set(links.map((span, i) => texts[i + 1].slice(...span).toLowerCase())).size < 3) continue;
      found.push({ p, first, links, left }); first += 3;
    }
  });
  // The surest first; among those that are as sure, in the order they were read.
  return found.sort((a, b) => a.left - b.left || a.p - b.p || a.first - b.first).slice(0, most).map(({ left, ...one }) => one);
}
