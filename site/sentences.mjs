import { sentencePieces, splitSentences } from './data.mjs';

export function sentenceAt(sentences, cursor) {
  let start = 0;
  for (let index = 0; index < sentences.length; index++) {
    const sentence = sentences[index], end = start + sentence.length;
    if (cursor < end || index === sentences.length - 1) return { index, start, end, text:sentence.trimEnd() };
    start = end;
  }
  return { index:0, start:0, end:0, text:'' };
}

// Stands in for a space the typist skipped, so the rest of the input stays aligned with the text.
export const MISSED = '\u0000';

function separatorRuns(sentences) {
  const runs = []; let start = 0;
  for (const sentence of sentences) {
    const body = start + sentence.trimEnd().length, end = start + sentence.length;
    if (end > body) runs.push({ start:body, end });
    start = end;
  }
  return runs;
}

// Formulas in a paper are drawn but not typed: each sits in the text as one private-use character.
const FORMULA = /[\uE000-\uF8FF]/;

// The key that types a character on an ordinary keyboard: its base letter for a letter with an accent, and nothing for £, æ or ½.
// The text itself keeps the character, because saved places, translations and rankings go by the text.
const STROKED = { 'ø':'o', 'Ø':'O', 'ł':'l', 'Ł':'L', 'đ':'d', 'Đ':'D', 'ı':'i' };
export function keyFor(char) {
  if (char >= ' ' && char <= '~') return char;
  if (!char || /\s/.test(char)) return char && ' ';
  const plain = STROKED[char] || char.normalize('NFD').replace(/\p{M}/gu, '');
  return /^[ -~]$/.test(plain) ? plain : '';
}

// Positions the caret passes over by itself: formulas and other characters without a key, any whitespace after the first in a row
// (it is shown as one space), and a sentence made only of characters without a key together with the space after it.
function autoPositions(sentences) {
  const auto = new Set(), text = sentences.join(''); let start = 0;
  // A text mostly in another script is typed with the keyboard of that script.
  const count = pattern => (text.match(pattern) || []).length, foreign = /[^\0-\u024f\uE000-\uF8FF]/.test(text) && count(/(?!\p{Script=Latin})\p{L}/gu) > count(/\p{Script=Latin}/gu);
  const keyless = char => foreign ? FORMULA.test(char) : !keyFor(char);
  for (const sentence of sentences) {
    const body = sentence.trimEnd(); let typed = false;
    for (let i = 0; i < body.length; i++) {
      if (keyless(body[i]) || /\s/.test(body[i]) && /\s/.test(body[i - 1] || '')) auto.add(start + i);
      else if (/\S/.test(body[i])) typed = true;
    }
    if (body && !typed) for (let i = 0; i < sentence.length; i++) auto.add(start + i);
    start += sentence.length;
  }
  return auto;
}

// The whitespace between sentences is typed with one space (or Enter), which fills the whole run, line breaks included.
// Typing a letter there instead marks the space as missed and keeps the letter as the start of the next sentence.
export function createSentenceInput(sentences) {
  const text = sentences.join(''), runs = separatorRuns(sentences), auto = autoPositions(sentences);
  const runAt = position => {
    let low = 0, high = runs.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1, run = runs[mid];
      if (position < run.start) high = mid - 1;
      else if (position >= run.end) low = mid + 1;
      else return run;
    }
  };
  // What a key gives at a place in the text: the character that stands there, if this is the key that types it.
  const hits = (char, at) => at < text.length && (char === text[at] || char === keyFor(text[at]));
  const skip = out => { while (out.length < text.length && auto.has(out.length)) out += text[out.length]; return out; };
  const advance = (previous, input) => {
  if (input.length <= previous.length) {
    const run = runAt(input.length);
    let out = run && input.length > run.start ? input.slice(0, run.start) : input;
    // Deleting past a formula takes the formula away too, so the next backspace reaches a typed letter.
    // A letter that was left out goes with the ones after it: whoever comes back this far types it now.
    if (input.length < previous.length) while (out.length && (auto.has(out.length - 1) || out.endsWith(MISSED))) out = out.slice(0, -1);
    return out;
  }
  let out = input.slice(0, previous.length);
  for (const char of input.slice(previous.length)) {
    out = skip(out);
    // Some keyboards do have a key for the £ just passed over; pressing it is not a mistake.
    if (char > '~' && char === text[out.length - 1] && auto.has(out.length - 1)) continue;
    if (out.length >= text.length) break;
    const run = runAt(out.length);
    if (!run) out += hits(char, out.length) ? text[out.length] : char;
    else if (/\s/.test(char)) out += text.slice(out.length, run.end);
    else out += MISSED + text.slice(out.length + 1, run.end) + char;
  }
  return skip(out);
  };
  // One letter left out, or one too many, would make every letter after it wrong. Once the next few fit again
  // one place further on, the text is brought back in step and only the slip itself counts.
  const fits = (typed, at) => [...typed].every((char, i) => hits(char, at + i) || /\s/.test(char) && /\s/.test(text[at + i] || ''));
  const wrong = (typed, at) => [...typed].filter((char, i) => char !== text[at + i]).length;
  function realign(out) {
    const n = out.length, plain = (from, to) => { for (let i = from; i < to; i++) if (auto.has(i) || i < to - 1 && runAt(i) || out[i] === MISSED) return false; return true; };
    // A space typed at the end of a word is proof enough with the letter before it.
    const need = /\s/.test(out[n - 1]) ? 2 : 3; let missed = n - need, extra = n - need - 1;
    // The slip is where the first letter went wrong, which may be further back.
    while (missed > 0 && out[missed - 1] !== text[missed - 1] && hits(out[missed - 1], missed)) missed--;
    while (extra > 0 && out[extra - 1] !== text[extra - 1] && hits(out[extra], extra - 1)) extra--;
    // A space in place of the last mark of a sentence: the reader has gone on without it.
    if (need === 2 && !/\s/.test(text[n - 1]) && !auto.has(n - 1) && runAt(n)?.start === n && out[n - 2] === text[n - 2]) return advance(out.slice(0, n - 1) + MISSED, out.slice(0, n - 1) + MISSED + ' ');
    if (missed >= 0 && plain(missed, n + 1) && out[missed] !== text[missed] && wrong(out.slice(missed), missed) >= 2 && fits(out.slice(missed), missed + 1)) return advance(out.slice(0, missed) + MISSED, out.slice(0, missed) + MISSED + out.slice(missed));
    if (extra >= 0 && plain(extra, n) && out[extra] !== text[extra] && wrong(out.slice(extra + 1), extra + 1) >= 2 && fits(out.slice(extra + 1), extra)) return advance(out.slice(0, extra), out.slice(0, extra) + out.slice(extra + 1));
    return out;
  }
  // One letter too many just before the end of a sentence: its last mark arrives where the space is due.
  function surplus(out, char) {
    const end = out.length; if (/\s/.test(char) || runAt(end)?.start !== end) return null;
    // The last mark struck twice.
    if (char === text[end - 1] && out[end - 1] === char && text[runAt(end).end] !== char) return out;
    for (let i = Math.max(0, end - 6); i < end; i++) if (out[i] !== text[i] && out[i] !== MISSED && !auto.has(i) && [...out.slice(i + 1) + char].every((next, j) => hits(next, i + j))) return out.slice(0, i) + text.slice(i, end);
    return null;
  }
  // Several slips close together: once five letters in a row fit a little further on, or further back, the text goes on from there.
  const SURE = 5, FAR = 6;
  function resync(out) {
    const n = out.length, tail = out.slice(-SURE), from = n - SURE; if (from < 0 || tail.includes(MISSED) || wrong(tail, from) < 3) return out;
    for (let by = 1; by <= FAR; by++) for (const to of [from + by, from - by]) {
      if (to < 0 || to + SURE > text.length || !fits(tail, to)) continue;
      let clear = true; for (let i = Math.min(from, to); i < Math.max(from, to) + SURE; i++) if (auto.has(i) || runAt(i) && !(runAt(i).end - runAt(i).start === 1)) { clear = false; break; }
      if (clear) return to > from ? advance(out.slice(0, from) + MISSED.repeat(by), out.slice(0, from) + MISSED.repeat(by) + tail) : advance(out.slice(0, to), out.slice(0, to) + tail);
    }
    return out;
  }
  return (previous, input) => {
    if (input.length <= previous.length || !input.startsWith(previous)) return advance(previous, input);
    let out = previous; for (const char of input.slice(previous.length)) out = surplus(out, char) ?? resync(realign(advance(out, out + char)));
    return out;
  };
}

export function advanceSentenceInput(sentences, previous, input) {
  return createSentenceInput(sentences)(previous, input);
}

// A separator counts as one typed character however long its whitespace is; the rest is not scored, and neither is what has no key.
export function separatorPositions(sentences) {
  const runs = separatorRuns(sentences), indices = autoPositions(sentences);
  for (const run of runs) for (let i = run.start + 1; i < run.end; i++) indices.add(i);
  return indices;
}

export function alignedTranslations(sentences, text, language) {
  if (!text?.trim()) return null;
  const translated = splitSentences(text, language).map(part => part.trim()).filter(Boolean);
  if (translated.length === sentences.length) return translated;
  // Written when a sentence with speech in it counted as two.
  const parts = sentences.map(sentence => sentencePieces(sentence).filter(part => part.trim()).length);
  if (parts.reduce((sum, n) => sum + n, 0) !== translated.length) return null;
  let at = 0; return parts.map(n => translated.slice(at, at += n).join(language === 'ko' ? ' ' : ''));
}

export function passageTranslations(full, passage, text, language) {
  const translations = alignedTranslations(full, text, language);
  if (!translations || !passage.length || passage.length > full.length) return null;
  const matches = [];
  for (let start = 0; start <= full.length - passage.length; start++) {
    if (passage.every((sentence, i) => sentence.trim() === full[start + i].trim())) matches.push(start);
  }
  return matches.length === 1 ? translations.slice(matches[0], matches[0] + passage.length) : null;
}

// Typographic marks that a keyboard cannot type become their keyboard equivalents.
const KEYBOARD = [[/[\u2018\u2019\u201a\u201b\u2032\u00b4\u02bc]/g, "'"], [/[\u201c\u201d\u201e\u201f\u2033]/g, '"'], [/[\u2010-\u2015\u2212]/g, '-'], [/\u2026/g, '...'], [/[\u00a0\u2007\u202f\u2009\u200a]/g, ' '], [/[\u200b\u200c\u200d\ufeff\u00ad\ufe00-\ufe0f]/g, ''],
  // PDFs often carry math-font letters and ligatures; they become the plain letters they look like.
  [/[\u{1d400}-\u{1d7ff}\ufb00-\ufb06]/gu, char => char.normalize('NFKC')], [/\u223c/g, '~'], [/\u2022\s*/g, ''], [/\u00d7/g, 'x'], [/\u2192/g, '->'], [/\u2264/g, '<='], [/\u2265/g, '>=']];
// Whether a text can hardly be typed here: next to nothing in it is written in Latin letters or figures. Formulas, which are drawn, and marks do not count.
export function hardlyEnglish(text) {
  const signs = typeable(String(text)).normalize('NFC').match(/[\p{L}\p{N}\p{Extended_Pictographic}]/gu) || [], plain = signs.filter(sign => sign <= '\u024f').length;
  return signs.length > 0 && plain < signs.length / 10;
}
export function typeable(text) {
  return KEYBOARD.reduce((value, [pattern, plain]) => value.replace(pattern, plain), text);
}
