// The margin on the reading page: marks for the sentence just finished, and what others left there.
// What others left is shown only at sentences the reader has finished; typing is never interrupted for it.
import { escapeHtml } from './data.mjs';
import { partOffsets, readingSections, readingSpan } from './reading.mjs';
import { plainText } from './paper.mjs';
import { withPublicAttemptTimeout } from './community-progress.mjs';
import { NOTE, cleanMarks, createMargins, inOrder, languageOf, placeMarks, sentencesOf, tidyNote } from './margin.mjs';
import { createWeek, partAt, partEnded } from './week.mjs';

const EVERY = 30000, AGAIN = 2000, LATEST = 60000, FIRST = 5;
const KEYS = { ArrowLeft:'hard', ArrowRight:'like' };

// Where a marked sentence is in its book now: the section and the paragraph to read on from.
export function whereIs(item, mark) {
  const section = readingSections(item).find(one => one.value === mark.section); if (!section) return null;
  const sentences = sentencesOf(section.source), number = [...placeMarks(sentences, [{ ...mark, hard:0, like:0, count:0, notes:[] }]).keys()][0]; if (number === undefined) return null;
  return { section:section.value, index:readingSpan(partOffsets(section.source), 0, sentences[number].start).at };
}

export function createMarginPage({ get, t, language, storage, visitor, commentKey, name, stopped, reported, company, hear, goTo, refocus, gone, weekly, hard }) {
  const margins = createMargins(storage, { stopped }), box = get('margin'), list = get('margin-hard');
  // `here` is the text being typed, `finished` the last sentence of it that is done, `aim` the sentence the buttons are for.
  let here = null, finished = -1, last = null, pinned = null, theirs = new Map(), version = '', run = 0, sending = false, timer, retryTimer, again = AGAIN, quiet, length = 0, whole = false, asked = 0, unsaid = null;
  const week = createWeek({ t, visitor, margins, hard, changed() { paintFoot(); weekly(); } });
  const listen = (node, type, act) => node?.addEventListener?.(type, act), open = () => Boolean(pinned), aim = () => pinned || last;
  const part = id => box?.querySelector?.(`[data-part="${id}"]`);
  if (box) box.innerHTML = `<div class="margin-bar"><p class="margin-now" data-part="now"></p><div class="margin-acts"><button type="button" data-mark="hard" aria-keyshortcuts="ArrowLeft"></button><button type="button" data-mark="like" aria-keyshortcuts="ArrowRight"></button><button type="button" data-write aria-controls="margin-panel"></button><button type="button" class="margin-others" data-others aria-controls="margin-panel"></button></div></div>
<div id="margin-panel" class="margin-panel" data-part="panel" hidden><ul data-part="notes"></ul><form data-part="form"><label for="margin-text" data-part="label"></label><div class="margin-field"><input id="margin-text" maxlength="${NOTE}" autocomplete="off" enterkeyhint="done" aria-describedby="margin-help"><button data-part="save"></button><button type="button" data-erase></button></div><p id="margin-help" data-part="help"></p></form><button type="button" class="margin-close" data-close></button></div>
<p class="margin-said" data-part="said" role="status"></p><p class="margin-foot" data-part="beside" hidden></p><p class="margin-foot" data-part="week" hidden></p>`;

  const heard = one => one && { ...one, notes:one.notes.filter(note => !note.own && !reported.has(note.id)), count:Math.max(0, one.count - one.notes.filter(note => !note.own && reported.has(note.id)).length) };
  // The last sentence of a section keeps what was left at it when the next section has begun.
  const there = sentence => !sentence || !here ? null : sentence.section === here.section ? theirs.get(sentence.number) : sentence.left;
  const left = sentence => heard(there(sentence));
  const summary = one => one ? [one.hard && t('margin.nHard', { n:one.hard }), one.like && t('margin.nLike', { n:one.like }), one.count && t('margin.nNotes', { n:one.count })].filter(Boolean).join(' · ') : '';
  const at = sentence => sentence && here ? { lesson:here.lesson, title:here.title, book:here.book, section:here.section, number:sentence.number, mark:sentence.mark, text:sentence.text, shown:plainText(sentence.text, here.formulas) } : null;
  // Words begun and not written down are there again when the same sentence is opened.
  const same = (one, other) => ['lesson', 'section', 'number', 'mark'].every(key => one?.[key] === other?.[key]);
  const shut = () => { if (pinned && draft()) unsaid = { at:pinned, text:get('margin-text').value }; pinned = null; if (part('panel')) part('panel').hidden = true; };
  const draft = () => { const field = get('margin-text'); return Boolean(field?.value.trim()) && tidyNote(field.value) !== (margins.find(aim() || {})?.note || ''); };
  function say(key, values) { const line = part('said'); if (!line) return; line.textContent = key ? t(key, values) : ''; clearTimeout(quiet); if (key) quiet = setTimeout(() => { line.textContent = ''; }, 6000); }

  // Changes only what is different, so that a button keeps its focus and a screen reader is not told the same again.
  const put = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
  function paint() {
    if (!box) return; const one = aim(); box.hidden = !here && !one; if (box.hidden) return;
    const bar = box.querySelector('.margin-bar'); bar.hidden = !one;
    if (one) {
      const mine = margins.find(one), others = summary(left(one)), now = `${t(pinned && pinned.mark !== last?.mark ? 'margin.this' : 'margin.just')} `;
      const line = `<span>${escapeHtml(now)}</span><q lang="en">${escapeHtml(one.shown)}</q>`; if (part('now').innerHTML !== line) part('now').innerHTML = line;
      for (const [key, kind] of Object.entries(KEYS)) { const button = box.querySelector(`[data-mark="${kind}"]`), label = `${escapeHtml(t(`margin.${kind}`))}<kbd aria-hidden="true">${key === 'ArrowLeft' ? '←' : '→'}</kbd>`; if (button.dataset.label !== label) button.innerHTML = button.dataset.label = label; button.setAttribute('aria-pressed', String(mine?.[kind] === true)); }
      const write = box.querySelector('[data-write]'); put(write, t('margin.note')); write.classList.toggle('on', Boolean(mine?.note)); write.setAttribute('aria-expanded', String(open()));
      const more = box.querySelector('[data-others]'); more.hidden = !others; put(more, others); more.setAttribute('aria-label', t('margin.others', { text:others })); more.setAttribute('aria-expanded', String(open()));
    }
    if (open()) paintPanel(); paintFoot();
  }
  let written = '';
  function paintPanel() {
    const one = aim(), mine = margins.find(one), found = there(one), known = left(one);
    // One's own is in the field below. Only when this browser has forgotten it does it stand among the others, to be taken back.
    const own = mine?.note || margins.pending(one) ? [] : (found?.notes || []).filter(note => note.own);
    const html = [...own, ...inOrder(known?.notes || [], language())].map(note => `<li data-note="${note.id}"><p class="margin-words" lang="${{ zh:'zh-Hant' }[note.language] || note.language}">${escapeHtml(note.text)}</p><p class="margin-by"><b>${escapeHtml(note.own ? t('margin.yours') : note.author === '匿名讀者' ? t('public.namePlaceholder') : note.author)}</b>${note.own ? `<button type="button" data-remove>${escapeHtml(t('margin.erase'))}</button>` : `<button type="button" data-thank aria-pressed="${note.helped}" aria-label="${escapeHtml(t('margin.helpfulAria', { n:note.helpful }))}">${escapeHtml(t('margin.helpful'))}${note.helpful ? ` ${note.helpful}` : ''}</button><button type="button" data-report>${escapeHtml(t('margin.report'))}</button>`}</p></li>`).join('');
    const notes = part('notes');
    if (written !== html) {
      const focus = globalThis.document?.activeElement, id = focus?.closest?.('[data-note]')?.dataset.note, kind = focus && ['thank', 'report', 'remove'].find(key => key in focus.dataset);
      notes.innerHTML = written = html; notes.hidden = !html; if (id && kind) (notes.querySelector(`[data-note="${id}"] [data-${kind}]`) || get('margin-text')).focus({ preventScroll:true });
    }
    put(part('label'), t('margin.note')); put(part('save'), t(mine?.note ? 'margin.rewrite' : 'margin.write')); put(part('help'), t(one.book ? 'margin.shared' : 'margin.private'));
    const erase = box.querySelector('[data-erase]'); erase.hidden = !mine?.note; put(erase, t('margin.erase')); put(box.querySelector('[data-close]'), t('margin.close'));
  }
  // Whoever reads the same book in the same place, and the part of the week's reading this belongs to.
  function paintFoot() {
    if (!box || !here) return;
    const beside = part('beside'), near = here.book ? company().people.filter(one => one.id !== company().you && one.bookId === here.book && !company().hushed(one.id)).slice(0, 3) : [];
    put(beside, near.map(one => { const [section, n, total] = (one.line || '').split(':'), who = one.name === '匿名讀者' ? t('public.namePlaceholder') : one.name; return section === here.section && Number(total) ? t('beside.at', { name:who, n, total }) : t('beside.book', { name:who }); }).join(' · ')); beside.hidden = !beside.textContent;
    const line = part('week'), n = partAt(week.now, here.book, here.section, readingSpan(here.offsets, here.base, here.base + length).at), readers = n >= 0 && week.done().includes(n) ? week.now.readers[n] : 0;
    put(line, n < 0 ? '' : [t('week.here', { n:n + 1, total:week.now.parts.length }), readers && t('week.others', { n:readers })].filter(Boolean).join(' · ')); line.hidden = !line.textContent;
  }

  function send(errand) {
    const { do:deed, book, ...rest } = errand, body = { visitor, ...rest }, json = { 'Content-Type':'application/json' };
    return withPublicAttemptTimeout(async signal => {
      if (deed === 'week') { const response = await fetch('/api/week', { method:'POST', headers:json, body:JSON.stringify(body), signal }); if (response.ok) week.take(await response.json()); return response; }
      const response = deed === 'remove' ? await fetch(`/api/margins/${book}/notes/${rest.id}`, { method:'DELETE', headers:{ 'X-Comment-Key':commentKey }, signal })
        : await fetch(`/api/margins/${book}/${deed}`, { method:'POST', headers:deed === 'note' ? { ...json, 'X-Comment-Key':commentKey } : json, body:JSON.stringify(deed === 'note' ? { ...body, author:name() } : body), signal });
      if (response.status === 400 && deed !== 'thank') void gone(book); return response;
    });
  }
  async function flush() {
    if (sending || stopped() || !margins.waiting()) return; sending = true; clearTimeout(retryTimer); let result;
    try { result = await margins.drain(send); } finally { sending = false; }
    // What did not get through once is soon tried again, and then less and less often.
    if (result.sent || !result.retry) again = AGAIN; if (result.sent) load(true); if (result.retry && !stopped()) { retryTimer = setTimeout(flush, again); retryTimer.unref?.(); again = Math.min(LATEST, again * 5); }
  }
  const active = () => Boolean(here?.book) && !globalThis.document?.hidden && get('view-practice')?.hidden === false && get('lesson-chooser')?.hidden !== false;
  // What has been left in this section since. Nobody waits for it, and when it fails nothing is said.
  async function load(now = false) {
    clearTimeout(timer); timer = setTimeout(load, EVERY); timer.unref?.();
    if (!active() || !now && Date.now() - asked < EVERY - 1000) return;
    const { book, section } = here, mine = ++run; asked = Date.now();
    try {
      const data = await withPublicAttemptTimeout(async signal => { const response = await fetch(`/api/margins/${book}/${section}?${new URLSearchParams({ visitor, language:language(), have:version })}`, { headers:{ 'X-Comment-Key':commentKey }, signal }); return response.ok ? response.json() : null; });
      if (mine !== run || !data || data.same) return;
      version = data.version; theirs = placeMarks(here.whole, cleanMarks(data.sentences)); paint(); here.repaint();
    } catch { /* the reader is simply alone */ }
  }
  function openPanel(sentence, write = false) {
    if (open() && same(pinned, sentence) && !write) { shut(); paint(); return; }
    const field = get('margin-text'), other = !open() || !same(pinned, sentence); if (other) shut();
    pinned = sentence; if (other && same(unsaid?.at, sentence)) { field.value = unsaid.text; unsaid = null; } else if (other) field.value = margins.find(sentence)?.note || ''; part('panel').hidden = false; paint(); if (!write) box.scrollIntoView?.({ block:'nearest' });
    if (write) { field.focus(); field.setSelectionRange?.(field.value.length, field.value.length); part('panel').scrollIntoView?.({ block:'nearest' }); }
  }
  function toggle(kind, one = aim()) {
    if (!one) return; const on = margins.find(one)?.[kind] !== true, kept = margins.set(one, kind, on);
    say(!kept ? 'margin.lost' : !on ? 'margin.taken' : kind === 'hard' ? 'margin.keptHard' : 'margin.kept'); paint(); here?.repaint(); flush();
  }
  async function write() {
    const field = get('margin-text'), one = aim(), note = tidyNote(field.value); if (!note || !one) { field.focus(); return; }
    margins.write(one, note, languageOf(note, language())); shut(); paint(); here?.repaint(); refocus(); say(margins.kept ? 'margin.wrote' : 'margin.lost');
    if (one.book) { await flush(); if (margins.pending(one)) say('margin.later'); }
  }
  listen(box, 'mousedown', event => { if (event.target.closest('button')) event.preventDefault(); });
  listen(box, 'submit', event => { event.preventDefault(); write(); });
  listen(box, 'keydown', event => {
    if (event.key === 'Escape' && open() && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); event.stopPropagation(); get('margin-text').value = ''; shut(); paint(); refocus(); }
  });
  listen(box, 'click', event => {
    const button = event.target.closest('button'); if (!button) return; const { dataset } = button, id = button.closest('[data-note]')?.dataset.note;
    if (dataset.mark) toggle(dataset.mark);
    else if ('write' in dataset) openPanel(aim(), true);
    else if ('others' in dataset) openPanel(aim());
    else if ('close' in dataset) { const inside = box.contains(globalThis.document.activeElement); shut(); paint(); if (inside) refocus(); }
    else if ('erase' in dataset || 'remove' in dataset) { const one = aim(); margins.erase(one, id); get('margin-text').value = ''; say('margin.erased'); if (id) there(one).notes = there(one).notes.filter(note => note.id !== id); paint(); here?.repaint(); flush(); }
    else if ('thank' in dataset) { const note = there(aim())?.notes.find(note => note.id === id); if (!note) return; note.helped = !note.helped; note.helpful += note.helped ? 1 : -1; margins.thank(here.book, id, note.helped); paint(); flush(); }
    else if ('report' in dataset) report(id);
  });
  async function report(id) {
    const book = here.book; reported.add(id); paint(); here.repaint(); get('margin-text').focus({ preventScroll:true });
    try { const response = await fetch(`/api/margins/${book}/report`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor, id }) }); if (!response.ok) throw new Error(); reported.keep(); say('margin.reported'); }
    catch { reported.delete(id); paint(); here?.repaint(); say('person.reportFail'); }
  }
  // Right and down are free at the end of the text. Away from the end they move a screen reader's caret, and stay with it.
  listen(globalThis.document, 'keydown', event => {
    const field = event.target, kind = KEYS[event.key];
    if (!kind || field?.id !== 'typing' || !last || event.repeat || event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || field.selectionStart !== field.value.length || get('exercise')?.hidden || !here) return;
    event.preventDefault(); if (pinned && !draft()) shut(); toggle(kind, last);
  });
  // A dot in the text opens what was left there, and the text keeps the keyboard.
  listen(get('exercise'), 'mousedown', event => { if (event.target.closest?.('[data-margin-at]')) event.preventDefault(); });
  listen(get('exercise'), 'click', event => { const dot = event.target.closest?.('[data-margin-at]'); if (!dot || !here) return; event.stopPropagation(); openPanel(at(here.whole[Number(dot.dataset.marginAt)])); }, true);
  listen(globalThis, 'online', flush); listen(globalThis.document, 'visibilitychange', () => load()); queueMicrotask(flush);

  function paintList() {
    if (!list) return; const hard = margins.hard(); list.hidden = !hard.length; if (!hard.length) { list.innerHTML = ''; whole = false; return; }
    const button = (key, name, label = '') => `<button type="button" class="btn-quiet${key === 'hear' ? ' needs-voice' : ''}" data-hard-${key}${label && ` aria-label="${escapeHtml(label)}"`}>${escapeHtml(name)}</button>`;
    list.innerHTML = `<h2>${escapeHtml(t('margin.list'))} <span class="count">${hard.length}</span></h2><p class="muted small">${escapeHtml(t('margin.listNote'))}</p><ul>${(whole ? hard : hard.slice(0, FIRST)).map((one, i) => `<li data-hard="${i}"><p class="hard-text" lang="en">${escapeHtml(one.shown || one.text)}</p>${one.note ? `<p class="hard-note">${escapeHtml(one.note)}</p>` : ''}<div class="hard-foot"><span class="note-meta">${escapeHtml(one.title)}</span>${button('hear', t('hear.line'))}${button('open', t('margin.back'))}${button('learn', t('margin.learnt'))}</div></li>`).join('')}</ul>${!whole && hard.length > FIRST ? `<button type="button" class="btn" data-hard-all>${escapeHtml(t('margin.all', { n:hard.length }))}</button>` : ''}<p class="message" role="status"></p>`;
  }
  listen(list, 'click', event => {
    const button = event.target.closest('button'); if (!button) return;
    if ('hardAll' in button.dataset) { whole = true; paintList(); list.querySelectorAll('li')[FIRST]?.querySelector('[data-hard-open]').focus({ preventScroll:true }); return; }
    const row = Number(button.closest('[data-hard]')?.dataset.hard), one = margins.hard()[row]; if (!one) return;
    if ('hardHear' in button.dataset) hear(one.shown || one.text);
    else if ('hardLearn' in button.dataset) { margins.learn(one); paintList(); (list.querySelectorAll('[data-hard-learn]')[Math.min(row, margins.hard().length - 1)] || get('notebook-heading'))?.focus({ preventScroll:true }); }
    else if (goTo(one) === false) list.querySelector('.message').textContent = t('margin.gone');
  });

  return {
    week, paintList, reported:id => reported.has(id),
    // What is kept or left from a table, where no page of the book is open.
    set(one, kind, on) { const done = margins.set(one, kind, on); paintList(); return done; }, leave(one, text) { margins.write(one, tidyNote(text), languageOf(text, language())); flush(); return margins.kept; }, thank(book, id, on) { margins.thank(book, id, on); flush(); }, forget:lesson => { margins.forget(lesson); paintList(); },
    // A text has been opened for typing, or put away (null). `starts` and `base` say where its sentences are in the section.
    open(next) {
      const before = here, going = next && before && next.lesson === before.lesson; if (going && pinned && draft()) pinned.left = there(pinned); else shut(); finished = -1; length = 0;
      // Only from there onward it has just been read; whoever goes back to read again has not come to it.
      const onward = going && last && (next.section === last.section ? before.section === last.section && next.base > before.whole[last.number]?.start : Number(next.section) > Number(last.section));
      if (!onward) { last = null; say(''); } else last.left = there(last);
      if (!next) { here = null; theirs = new Map(); paint(); return; }
      const all = going && before.section === next.section && before.source === next.source ? before.whole : sentencesOf(next.source), by = new Map(all.map(one => [one.start, one]));
      here = { ...next, whole:all, sentences:next.sentences.map((text, i) => { const one = by.get(next.base + next.starts[i]); return one?.mark && one.text === text.trimEnd() ? one : null; }), ends:next.sentences.map((text, i) => next.starts[i] + text.trimEnd().length), fresh:true };
      if (before?.book !== next.book || before.section !== next.section) { theirs = new Map(); version = ''; asked = 0; ++run; }
      // The page itself may only be on its way.
      if (next.book) { week.load(); setTimeout(load, 100).unref?.(); } paint();
    },
    // So much of it has been typed. Going on to the next section, the last sentence of the one before can still be marked for a while.
    at(typed) {
      if (!here) return; if (typed && !asked) load(); // the page may have been slow to open
      const from = length, begun = here.fresh; length = typed; here.fresh = false;
      let i = finished; while (i >= 0 && here.ends[i] > typed) i--; while (here.ends[i + 1] <= typed) i++;
      if (i !== finished) { finished = i; if (i >= 0) last = at(here.sentences[i]); else if (!begun || last?.section === here.section) last = null; if (pinned && !begun && typed > from && !draft()) shut(); }
      const n = begun ? -1 : partEnded(week.now, here.book, here.section, here.offsets, here.base + from, here.base + typed);
      if (n >= 0 && margins.finish(week.now.week, n)) { const left = week.next(); say(left === null ? 'week.end' : 'week.done', { n:n + 1, total:week.now.parts.length }); flush(); }
      paint();
    },
    // For the text itself: how a finished sentence looks, and the dot behind it.
    look(index) { const one = index <= finished && here?.sentences[index], mine = one && margins.find(at(one)); return mine ? `${mine.hard ? ' margin-hard' : ''}${mine.like ? ' margin-like' : ''}` : ''; },
    dot(index) { const one = index <= finished && here?.sentences[index], text = one && summary(left(at(one))); return text ? `<button type="button" class="margin-dot" data-margin-at="${one.number}" tabindex="-1" aria-label="${escapeHtml(t('margin.others', { text }))}" title="${escapeHtml(text)}"></button>` : ''; },
    // How far the reader is, for whoever sits with them: section, sentence, of how many.
    line() { const one = here?.book && (here.sentences[finished + 1] || here.sentences[finished]); return one ? `${here.section}:${one.number + 1}:${here.whole.length}` : ''; },
    // A part of the week's reading that was read somewhere else, at a table with others.
    ended(book, section, offsets, from, to) { return Promise.resolve(week.load()).then(() => { const n = partEnded(week.now, book, section, offsets, from, to); if (n >= 0 && margins.finish(week.now.week, n)) { weekly(); flush(); } }); },
    beside:paintFoot, words() { written = ''; if (box) for (const button of box.querySelectorAll('[data-mark]')) delete button.dataset.label; paint(); paintList(); week.load(); weekly(); },
  };
}
