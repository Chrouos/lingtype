// A night of reading: words light things as they are read, some sentences come back with
// a word missing, and at the end the lamps go out and the reader lights them from memory.
// The house may be absent (no WebGL, another scene): everything here still works in text.
import { askable, createEchoes, gap, hasPeople, hint, judge, LAST_HINT, remembered, targetWords, thingFor } from './recall.mjs';
import { dueWords } from './notebook.mjs';
import { escapeHtml } from './data.mjs';
import { typeable } from './sentences.mjs';

const FORMULA = /[\uE000-\uF8FF]/, SHELF = 28, REVIEWS = 4, ROUND = 10, MET = .4, APART = 6, PAUSE = 450;

export function createNight({ get, t, atmosphere, lesson, notebook, language, meaning, explain, translation, keep, ready, away = () => [], now = () => Date.now() }) {
  const dialog = get('recall-dialog'), answer = get('recall-answer');
  let book = null, title = '', echoes = null, met = new Map(), places = new Map(), levels = new Map(), recalled = 0, sentence = null, asking = null, labelTimer, closing, waitUntil = 0, spilled = false, escaped = 0, kept = '', moves = 0;

  // ---- the house
  const house = change => atmosphere.house()?.then(world => world && change(world));
  function light(thing, level) { levels.set(thing, level); house(world => world.light(thing, level)); }
  const fire = () => light('fire', Math.min(1, .35 + recalled * .09 + (levels.has('fire-read') ? .3 : 0)));
  function placeOf(word) {
    if (!places.has(word)) {
      const own = thingFor(word, title), used = new Set(places.values());
      places.set(word, own && !used.has(own) ? own : Array.from({ length:SHELF }, (_, i) => `book${i}`).find(id => !used.has(id)) || `book${places.size % SHELF}`);
    }
    return places.get(word);
  }
  function show(word, level) { const place = placeOf(word); if (place === 'fire') { levels.set('fire-read', 1); fire(); } else light(place, level); }
  function label(item) {
    const node = get('house-label'); if (!node) return;
    clearTimeout(labelTimer);
    house(world => {
      // Away from the house the light still goes on there, unseen.
      if (world.away()) return;
      const [x, y] = world.where(placeOf(item.word));
      node.textContent = `${item.word}${item.meaning ? ` ${item.meaning}` : ''}`; node.style.left = `${x}px`; node.style.top = `${y}px`; node.hidden = false;
      labelTimer = setTimeout(() => { node.hidden = true; }, 2400);
    });
  }
  function furnish() {
    house(world => { world.clear(); world.people(hasPeople(title)); if (hasPeople(title)) world.light('traveller', .5); for (const [thing, level] of levels) world.light(thing, level); });
  }

  // ---- reading
  function enter() { if (atmosphere.asks()) { open(); furnish(); } }
  function open() {
    const current = lesson(); if (!current || book === current.id) return;
    book = current.id; title = current.title; met = new Map(); places = new Map(); levels = new Map(); recalled = 0; sentence = null;
    const entries = notebook(), due = dueWords(entries, now());
    // What is already known stands on the shelf.
    for (const { word, level } of remembered(entries, now())) { const place = `book${places.size}`; places.set(word, place); levels.set(place, level); }
    const reviews = due.map(asItem).filter(item => item.sentence);
    echoes = createEchoes({ every:APART, reviews:reviews.filter(item => item.meaning).slice(0, REVIEWS) });
    const unexplained = reviews.filter(item => !item.meaning).slice(0, 8).map(item => item.word); if (unexplained.length) explain(unexplained);
    fire();
  }
  function asItem(entry) {
    const sentence = entry.sentences.find(item => askable(item.text, entry.word))?.text || '';
    return { word:entry.word, sentence, meaning:meaning(entry.word, entry), language:language(), review:true };
  }
  // What an item is explained by belongs to one language; after a change it is looked up again.
  function explained(item) {
    if (item.language !== language()) Object.assign(item, { language:language(), meaning:'', translation:'' });
    item.meaning ||= meaning(item.word);
    return item;
  }
  // The word of this sentence that will be asked for later; the same one each time it is painted.
  function target(text) {
    const body = text.trim();
    if (!atmosphere.asks()) return '';
    if (book !== lesson()?.id) { open(); furnish(); }
    if (!echoes) return '';
    if (sentence?.text === body) return sentence.word;
    const worth = !FORMULA.test(body) && body.split(/\s+/).length > 4;
    const word = worth ? targetWords(body, { title, skip:new Set([...met.keys(), ...away()]) })[0] || '' : '';
    sentence = { text:body, word }; if (word && !meaning(word)) explain([word]);
    return word;
  }
  function read(text, ended) {
    const word = target(text);
    if (word && !met.has(word)) {
      const item = explained({ word, sentence:text.trim(), state:'' });
      met.set(word, item); if (!echoes.has(word)) echoes.met(item);
    }
    // At the end of the text the result is on its way; a word that is waiting is asked for later.
    const next = ended ? null : echoes?.passed();
    if (next) echo(next);
  }

  // ---- asking
  function paintFoot(hintLabel) { get('recall-hint').hidden = !hintLabel; get('recall-skip').textContent = t(asking.kind === 'round' ? 'night.leave' : asking.kind === 'end' ? 'night.back' : 'night.skip'); get('recall-submit').hidden = asking.kind === 'end'; }
  function begin(kind, details) {
    asking = { kind, ...details }; answer.value = ''; answer.hidden = kind === 'end'; get('recall-note').textContent = ''; dialog.dataset.kind = kind;
    // Someone typing fast is still typing the book when the question appears.
    waitUntil = performance.now() + PAUSE; spilled = false;
    if (!dialog.open) dialog.showModal();
    if (kind !== 'end') answer.focus(); else get('recall-skip').focus();
  }
  // It listens after a short pause in the typing: a key that comes before that still belongs to the book, and the wait begins again.
  function listening() { const time = performance.now(); if (time >= waitUntil) return true; waitUntil = time + PAUSE; return false; }
  async function echo(item) {
    const from = echoes, at = moves, translated = explained(item).translation || await translation(item.sentence);
    // The reader may have gone on, stopped or changed book while the translation came.
    if (echoes !== from) return;
    if (moves !== at || !ready() || !atmosphere.asks()) return from.back(item);
    explained(item).translation = translated;
    if (!translated && !item.meaning) return;
    const [before, after] = gap(item.sentence, item.word), line = get('recall-body');
    begin('echo', { item, level:0, tries:0 });
    get('recall-title').textContent = t(item.review ? 'night.review' : 'night.echo');
    line.innerHTML = `<p class="recall-line" lang="en"><span></span><span class="recall-gap"></span><span></span></p><p class="recall-translation"></p><p class="recall-meaning"></p>`;
    const [first, hole, last] = line.querySelectorAll('.recall-line>span'); first.textContent = before; last.textContent = after;
    answer.style.width = `${item.word.length + 1.5}ch`; hole.append(answer);
    line.querySelector('.recall-translation').textContent = translated || ''; line.querySelector('.recall-meaning').textContent = item.meaning || '';
    paintFoot(true); answer.focus(); atmosphere.chime('sentence');
    house(world => world.cat(placeOf(item.word)));
  }
  function succeed(item, helped) {
    keep(item, helped ? 'helped' : 'alone'); item.state = helped ? 'helped' : 'alone';
    const first = met.get(item.word); if (first && first.state !== 'alone') first.state = item.state;
    if (!helped) recalled++;
    show(item.word, helped ? .65 : 1); fire(); label(item); atmosphere.chime(helped ? 'sentence' : 'run'); atmosphere.answered?.(item.word);
  }
  function close() { if (dialog.open) dialog.close(); }
  function note(key, values) { get('recall-note').textContent = t(key, values); }
  function help() {
    if (!asking || asking.done || asking.kind === 'end') return;
    if (asking.kind === 'round') {
      const item = asking.left[0]; if (!item) return;
      item.level = Math.min(LAST_HINT + shows(item), (item.level || 0) + 1); paintRound(); house(world => world.cat(placeOf(item.word)));
    } else { asking.level = Math.min(LAST_HINT, asking.level + 1); answer.placeholder = hint(asking.item.word, asking.level); note(asking.level === LAST_HINT ? 'night.copy' : 'night.first'); }
    answer.value = ''; answer.focus();
  }
  // Letters no keyboard means for an English word are no answer: they are taken out once the input method is done with them, and
  // what to change is said until something else is typed.
  function refused(composing) {
    if (!asking || asking.done) return true;
    const text = typeable(answer.value), english = text.replace(/[^\0-\u024f]/g, '');
    if (english === text) { if (text && text !== kept && get('recall-note').textContent === t('hint.ime')) get('recall-note').textContent = ''; return false; }
    kept = english; note('hint.ime'); if (!composing) answer.value = english; return true;
  }
  function write(composing) { if (!refused(composing) && !composing) { atmosphere.chime('key'); check(false); } }
  function check(final) {
    if (!asking || asking.done || asking.kind === 'end' || !answer.value.trim()) return;
    if (asking.kind === 'echo') {
      const verdict = judge(answer.value, asking.item.word);
      if (verdict === 'right') {
        const helped = asking.level > 0; asking.done = true;
        answer.dataset.right = 'true'; note(helped ? 'night.helped' : 'night.alone');
        echoes.answered(asking.item, helped); succeed(asking.item, helped); closing = setTimeout(close, 1100);
      } else if (final) {
        atmosphere.chime('error');
        if (verdict === 'near') note('night.near'); else if (++asking.tries > 1) help(); else { note('night.wrong'); answer.select(); }
      }
      return;
    }
    const found = asking.left.find(item => judge(answer.value, item.word) === 'right');
    if (found) {
      asking.left = asking.left.filter(item => item !== found); answer.value = ''; get('recall-note').textContent = '';
      succeed(found, helped(found) > 0); paintRound();
      if (!asking.left.length) { asking.done = true; closing = setTimeout(end, 1200); }
    } else if (final) { atmosphere.chime('error'); note(asking.left.some(item => judge(answer.value, item.word) === 'near') ? 'night.near' : 'night.notHere'); answer.select(); }
  }

  // ---- lights out
  // In a round the sentence a word was met in comes first, and is no more help than a book gives; letters come after it.
  const shows = item => item.sentence && gap(item.sentence, item.word) ? 1 : 0, helped = item => Math.max(0, (item.level || 0) - shows(item));
  // The other words still asked for are left out of it too, or one hint would give away the next answer.
  const BLANK = '\u0001', others = (text, item) => { let all = text; for (const { word } of asking.left) if (word !== item.word) for (let parts = gap(all, word); parts; parts = gap(all, word)) all = parts.join(BLANK); return escapeHtml(all).replaceAll(BLANK, '<i>＿＿</i>'); };
  const inSentence = item => { const parts = item.level && shows(item) && gap(item.sentence, item.word); return parts ? `<q lang="en">${others(parts[0], item)}<b>＿＿</b>${others(parts[1], item)}</q>` : ''; };
  function paintRound() {
    get('recall-body').innerHTML = `<ul class="recall-list">${asking.items.map(item => { const left = asking.left.includes(item); return `<li${left ? '' : ' data-lit="true"'}><span lang="en">${left ? escapeHtml(hint(item.word, helped(item))) || '•'.repeat(Math.min(12, item.word.length)) : escapeHtml(item.word)}</span><small>${escapeHtml(item.meaning)}</small>${left ? inSentence(item) : ''}</li>`; }).join('')}</ul><div class="recall-slot"></div>`;
    answer.style.width = ''; answer.placeholder = ''; get('recall-body').querySelector('.recall-slot').append(answer); if (!answer.hidden) answer.focus();
  }
  function roundWords(from) {
    return (from ? from.map(asItem) : [...met.values()].map(explained)).filter(item => item.meaning).sort((a, b) => (a.state === 'alone') - (b.state === 'alone')).slice(0, ROUND);
  }
  function round(entries = null, closed = null) {
    const items = roundWords(entries).map(item => ({ ...item, level:0, state:'', known:item.state === 'alone' })); if (!items.length) return false;
    house(world => { world.gust(); world.view('room'); }); for (const item of items) light(placeOf(item.word), .04); light('fire', .06);
    begin('round', { items, left:[...items], closed });
    get('recall-title').textContent = t(entries ? 'night.fading' : 'night.dark'); paintRound(); paintFoot(true); return true;
  }
  // Words due from the notebook. Meanings still missing are asked for together, but not waited for long.
  async function review(entries, closed, here = () => true) {
    const missing = entries.slice(0, ROUND).filter(entry => !meaning(entry.word, entry)).map(entry => entry.word);
    if (missing.length) await Promise.race([explain(missing), new Promise(resolve => setTimeout(resolve, 4000))]);
    // Whoever has gone elsewhere meanwhile is not followed there.
    return dialog.open || !here() || round(entries, closed);
  }
  function end() {
    clearTimeout(closing);
    const { items, left, closed } = asking;
    // Leaving early takes nothing back: a word remembered earlier tonight stays remembered.
    for (const item of left) {
      if (item.known && !helped(item)) { item.state = 'alone'; show(item.word, 1); } else { keep(item, helped(item) ? 'helped' : 'left'); light(placeOf(item.word), .16); }
    }
    const group = (key, list, told = false) => list.length ? `<section><h3>${escapeHtml(t(key))}</h3><p lang="en">${list.map(item => `<span>${escapeHtml(item.word)} <small>${escapeHtml(item.meaning)}</small>${told && item.sentence ? `<q>${escapeHtml(item.sentence)}</q>` : ''}</span>`).join('')}</p></section>` : '';
    const alone = items.filter(item => item.state === 'alone'), rest = items.filter(item => item.state !== 'alone');
    begin('end', { closed }); get('recall-title').textContent = t('night.end', { n:alone.length });
    get('recall-body').innerHTML = `<div class="recall-end">${group('night.stars', alone)}${group('night.tomorrow', rest, true)}<p class="muted small">${escapeHtml(t('night.keep'))}</p></div>`;
    paintFoot(false); get('recall-skip').focus();
    fire(); house(world => { world.cat(); alone.forEach((item, i) => world.star(placeOf(item.word), i)); world.view('far'); });
  }
  function leave() {
    if (!asking) return close();
    if (asking.kind === 'round') return end();
    if (asking.kind === 'echo' && !asking.done) keep(asking.item, asking.level ? 'helped' : 'left');
    close();
  }

  // Put away in one go, as the browser's Back does it: what was asked is written down, but the summary of a round is not shown.
  function shut() { if (asking?.kind === 'round') end(); if (asking?.kind === 'end') close(); else leave(); }

  dialog?.addEventListener?.('cancel', event => { event.preventDefault(); if (listening() && performance.now() > escaped) leave(); });
  dialog?.addEventListener?.('close', () => {
    clearTimeout(closing); const closed = asking?.closed; asking = null; delete answer.dataset.right; answer.placeholder = '';
    get('recall-form').prepend(answer); house(world => { world.view('room'); world.cat(); });
    if (closed) closed(); else get('typing')?.focus?.({ preventScroll:true });
  });
  get('recall-form')?.addEventListener?.('submit', event => { event.preventDefault(); if (listening() && !refused(false)) check(true); });
  answer?.addEventListener?.('beforeinput', event => {
    if (asking?.done) event.preventDefault();
    // What an input method writes cannot be stopped, so it is taken out when it is done.
    else if (!listening()) { event.preventDefault(); if (!event.cancelable) spilled = true; }
  });
  answer?.addEventListener?.('input', event => { if (spilled) { if (!event.isComposing) { spilled = false; answer.value = ''; } return; } write(event.isComposing); });
  // A word a phone has composed is looked at when it is whole.
  answer?.addEventListener?.('compositionend', () => { if (spilled) { spilled = false; answer.value = ''; } else write(false); });
  answer?.addEventListener?.('paste', event => event.preventDefault());
  answer?.addEventListener?.('keydown', event => {
    // The keys of an input method are its own. Safari tells the last of them only by the code 229, and may close the window by its Escape.
    if (event.isComposing || event.keyCode === 229) { if (event.key === 'Escape') escaped = performance.now() + 100; return; }
    if (event.key === 'Tab' && !event.shiftKey) { event.preventDefault(); if (listening()) help(); }
  });
  get('recall-hint')?.addEventListener?.('click', help);
  get('recall-skip')?.addEventListener?.('click', leave);

  return {
    enter, target, round, review, shut,
    // The meaning beside a light would answer a question about the same word.
    hush() { clearTimeout(labelTimer); const node = get('house-label'); if (node) node.hidden = true; },
    // Typing moved from one place in the text to another: a word just completed lights its thing.
    typed({ text, start, end:close }, before, after, ended = false) {
      moves++;
      if (after <= before || !atmosphere.asks()) return;
      const body = text.trimEnd(), word = target(body), parts = word && gap(body, word), end = parts ? start + parts[0].length + word.length : -1;
      if (end > before && end <= after) { show(word, Math.max(MET, levels.get(placeOf(word)) || 0)); label({ word, meaning:meaning(word) }); }
      // The space after the sentence is part of it, so a question never swallows that key.
      if (after >= close) read(body, ended);
    },
    size:() => roundWords(null).length,
  };
}
