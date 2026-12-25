// Any word on the page can be asked about where it stands: with a click, a tap or a key. What it means is shown beside it, and
// from there it goes into the notebook with its sentence. Nothing is typed by it, and the place in the text stays as it is.
import { escapeHtml } from './data.mjs';
import { picture } from './pixels.mjs';

const WORD = /[a-z]+(?:['’][a-z]+)*/gi, plain = text => text.toLowerCase().replace(/’/g, "'");
export const wordsIn = text => [...text.matchAll(WORD)].map(match => ({ start:match.index, end:match.index + match[0].length, word:plain(match[0]) }));
// The word a place in the text belongs to; `on` goes on to the next one from a space or a mark.
export const wordAt = (text, place, on = false) => wordsIn(text).find(word => place < word.end && (on || place >= word.start)) || null;
// Two to five words in a row that belong together may be kept as one. A selection that takes in no more than half of a word leaves it out.
export const PHRASE = 5, LONGEST = 40;
export function phraseIn(text, start, end) {
  const words = wordsIn(text).filter(word => Math.min(end, word.end) - Math.max(start, word.start) > (word.end - word.start) / 2);
  if (words.length < 2) return words[0] || null;
  const from = words[0].start, to = words.at(-1).end;
  return words.length <= PHRASE && to - from <= LONGEST && words.every((word, i) => !i || /^[ -]$/.test(text.slice(words[i - 1].end, word.start))) ? { start:from, end:to, word:plain(text.slice(from, to)) } : null;
}

const FORMULA = '\uE000';
export function createLookup({ get, t, caret, meaning, find, has, keep, hear, say = () => {}, busy = () => false }) {
  const doc = globalThis.document, text = () => get('article-text'), typing = () => get('typing');
  let card = null, open = null, touch = false, pressed = false, selecting;

  // ---- places: a sentence on the page and where in it a word stands. The page is drawn anew with every key, so places are kept and not nodes.
  const lines = () => [...text()?.querySelectorAll?.('[data-s]') || []];
  function letters(line) {
    const walk = doc.createTreeWalker(line, 4), nodes = []; let all = '', formula = null;
    for (let node; (node = walk.nextNode());) { const drawn = node.parentElement.closest('.formula'); if (drawn) { if (drawn !== formula) all += FORMULA; formula = drawn; } else { nodes.push([node, all.length]); all += node.data; } }
    return { text:all, nodes };
  }
  const lineOf = place => lines().find(line => line.dataset.s === place.s);
  function rangeOf(place) {
    const line = lineOf(place); if (!line) return null;
    const { nodes, text } = letters(line); if (plain(text.slice(place.start, place.end)) !== place.word) return null;
    const range = doc.createRange(), spot = (at, last) => { const [node, from] = nodes.findLast(([, from]) => last ? from < at : from <= at); return [node, at - from]; };
    range.setStart(...spot(place.start)); range.setEnd(...spot(place.end, true)); return range;
  }
  const placeIn = (line, word) => word && { ...word, s:line.dataset.s, sentence:letters(line).text.replaceAll(FORMULA, ' ').trim() };
  const offset = (line, node, at) => { const found = letters(line).nodes.find(([one]) => one === node); return found ? found[1] + at : -1; };
  // The word under the pointer, not merely the nearest one.
  function under(x, y) {
    const spot = doc.caretPositionFromPoint?.(x, y), old = spot ? null : doc.caretRangeFromPoint?.(x, y), node = spot?.offsetNode || old?.startContainer, line = node?.parentElement?.closest?.('[data-s]');
    if (!line || !text().contains(line)) return null;
    const at = offset(line, node, spot ? spot.offset : old.startOffset), all = letters(line).text, place = at < 0 ? null : placeIn(line, wordAt(all, at) || wordAt(all, at - 1));
    return place && [...rangeOf(place).getClientRects()].some(box => x >= box.left - 3 && x <= box.right + 3 && y >= box.top - 4 && y <= box.bottom + 4) ? place : null;
  }
  // What is selected inside one sentence; undefined when nothing on the page is.
  function selected() {
    const selection = globalThis.getSelection?.(); if (!selection || selection.isCollapsed || !selection.rangeCount) return undefined;
    const range = selection.getRangeAt(0), touched = lines().filter(line => range.intersectsNode(line)); if (!touched.length || !selection.toString().trim()) return undefined;
    const spans = touched.map(line => {
      const { nodes, text } = letters(line), inside = nodes.filter(([node]) => range.intersectsNode(node)); if (!inside.length) return null;
      const [first, a] = inside[0], [last, b] = inside.at(-1), start = first === range.startContainer ? a + range.startOffset : a, end = last === range.endContainer ? b + range.endOffset : b + last.data.length;
      return text.slice(start, end).trim() ? { line, start, end, text } : null;
    }).filter(Boolean);
    return spans.length === 1 ? placeIn(spans[0].line, phraseIn(spans[0].text, spans[0].start, spans[0].end)) : null;
  }

  // ---- the card
  function mark(range) { const marks = globalThis.CSS?.highlights; if (!marks || !globalThis.Highlight) return; if (range) marks.set('looked-up', new Highlight(range)); else marks.delete('looked-up'); }
  function place() {
    const range = open && rangeOf(open), stage = get('typing-stage'); if (!range || !stage) return close();
    mark(range); const box = [...range.getClientRects()].at(-1), frame = stage.getBoundingClientRect(), view = globalThis.visualViewport || { offsetTop:0, height:innerHeight }, high = card.offsetHeight;
    const strip = parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--strip')) || 0, foot = view.offsetTop + view.height - strip - 8, head = Math.max(0, stage.closest?.('.workspace')?.querySelector('.workspace-head')?.getBoundingClientRect().bottom || 0), above = box.bottom + 8 + high > foot && [...range.getClientRects()][0].top - 8 - high > head;
    card.style.left = `${Math.max(0, Math.min(box.left - frame.left - 12, frame.width - card.offsetWidth))}px`;
    card.style.top = `${above ? range.getClientRects()[0].top - frame.top - high - 8 : box.bottom - frame.top + 8}px`;
    // Over a keyboard there may be no room on either side: the text moves up, as far as the word stays in sight.
    const over = above ? 0 : Math.min(box.bottom + 8 + high - foot, range.getClientRects()[0].top - head - 8); if (over > 0) globalThis.scrollBy?.(0, over);
  }
  function paint() {
    const kept = has(open.word), known = open.meaning;
    card.innerHTML = `<div class="word-card-head"><b lang="en">${escapeHtml(open.word)}</b><button type="button" class="hear needs-voice" data-word-act="hear" aria-label="${escapeHtml(t('hear.word', { word:open.word }))}">${picture('hear')}</button></div><p class="word-card-meaning${known ? '' : ' faint'}">${escapeHtml(known || t(open.asked ? 'lookup.none' : 'lookup.asking'))}</p><button type="button" class="word-card-keep" data-word-act="keep"${kept ? ' aria-disabled="true"' : ''}>${escapeHtml(t(kept ? 'lookup.kept' : 'lookup.keep'))}${kept ? '' : '<kbd>Enter</kbd>'}</button>`;
  }
  async function show(next, aloud = false) {
    if (!card?.isConnected || !get('typing-stage')?.contains(card)) { card = doc.createElement('div'); card.id = 'word-card'; card.className = 'word-card'; card.setAttribute('role', 'group'); card.setAttribute('aria-label', t('lookup.title')); card.addEventListener('mousedown', event => event.preventDefault()); get('typing-stage').append(card); }
    const mine = open = { ...next, meaning:meaning(next.word), asked:false }; card.hidden = false; paint(); place(); if (open !== mine) return;
    const tell = () => { if (aloud) say(`${mine.word}. ${mine.meaning || t('lookup.none')}`); };
    if (!mine.meaning) {
      const found = await find(mine.word).catch(() => ''); mine.meaning = found || ''; mine.asked = true;
      // Kept before its meaning came, the word is given it now.
      if (mine.taken && found) keep(mine.word, mine.sentence, found);
      if (open !== mine) return; paint(); place();
    }
    tell();
  }
  function close() { open = null; if (card) card.hidden = true; mark(null); }
  function take() { if (!open || has(open.word)) return; open.taken = keep(open.word, open.sentence, open.meaning); if (open.taken) say(t('lookup.kept')); paint(); place(); }

  // ---- by key: the word at the caret, then the ones beside it
  const caretWord = () => { const at = caret(), line = at && lines().find(one => one.dataset.s === String(at.index)); if (!line) return null; const all = letters(line).text; return placeIn(line, wordAt(all, at.place, true) || wordsIn(all).at(-1)); };
  function step(by) {
    const all = lines().flatMap(line => wordsIn(letters(line).text).map(word => ({ word, line }))), at = all.findIndex(({ word, line }) => line.dataset.s === open.s && (by > 0 ? word.end >= open.end : word.start >= open.start)), next = all[at + by];
    if (next) show(placeIn(next.line, next.word), true);
  }
  const free = event => !event.isComposing && event.keyCode !== 229 && !event.ctrlKey && !event.metaKey && !event.altKey && !doc.querySelector('dialog[open]');
  doc?.addEventListener?.('keydown', event => {
    if (!free(event) || busy()) return;
    const field = typing(), active = doc.activeElement, there = active === field || active === doc.body || active === get('main-content'), shift = event.shiftKey ? event.key : '';
    let used = true;
    if (open && (event.key === 'Escape' || there && shift === 'ArrowDown')) close();
    else if (open && there && !shift && event.key === 'Enter' && !has(open.word)) { if (!event.repeat) take(); }
    else if (open && there && (shift === 'ArrowRight' || shift === 'ArrowLeft')) step(shift === 'ArrowRight' ? 1 : -1);
    // The arrow down shows what the sentence means; with Shift, what the word does.
    else if (!open && active === field && shift === 'ArrowDown' && text()?.querySelector?.('[data-s]')) { const word = caretWord(); if (word) show(word, true); }
    else used = false;
    if (used) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  doc?.addEventListener?.('input', event => { if (open && event.target === typing()) close(); });
  doc?.addEventListener?.('click', event => { if (open && !event.composedPath().includes(get('typing-stage'))) close(); });
  doc?.addEventListener?.('pointerdown', event => { touch = event.pointerType === 'touch'; pressed = !touch; }, true);
  for (const type of ['pointerup', 'pointercancel']) doc?.addEventListener?.(type, () => { pressed = false; }, true);
  // A finger selects without a click at the end of it.
  doc?.addEventListener?.('selectionchange', () => { clearTimeout(selecting); if (!text() || busy()) return; selecting = setTimeout(() => { if (pressed || busy() || doc.querySelector('dialog[open]')) return; const chosen = selected(); if (chosen && chosen.word !== open?.word) show(chosen); }, 350); });
  globalThis.addEventListener?.('resize', () => { if (open) place(); });
  return {
    close, get shown() { return Boolean(open); },
    // A tap must not shut the keyboard of a phone. With a mouse the press may be the start of a selection, so it is left alone.
    press(event) { if (touch && doc.activeElement === typing() && event.target.closest?.('[data-s]')) event.preventDefault(); },
    // What a click in the text was for. True when something stays selected, which going back to typing would undo.
    click(event) {
      const act = event.target?.closest?.('[data-word-act]')?.dataset.wordAct;
      if (act === 'keep') take(); else if (act === 'hear') hear(open?.word); if (act || !text() || event.target?.closest?.('#word-card,button,a')) return false;
      const chosen = selected(), one = chosen === undefined || chosen && !/[ -]/.test(chosen.word), word = chosen || (one ? under(event.clientX, event.clientY) : null);
      if (word) show(word); else close(); return !one;
    },
    // After the page has been drawn again.
    painted() { if (open) { if (get('typing-stage')?.contains(card)) place(); else close(); } },
  };
}
