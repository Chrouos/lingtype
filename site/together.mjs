// Reading at a table, and the games made from what was read: one panel for all four kinds, alone or with others.
// Alone the round is kept by rounds.mjs on this page; with others by the server. Either way it is told in the same shape, and drawn here.
import { escapeHtml } from './data.mjs';
import { typeable } from './sentences.mjs';
import { faceHtml } from './faces.mjs';
import { targetWords } from './recall.mjs';
import { wholeWordOffset } from './notebook.mjs';
import { KINDS, WRITTEN, createAlone, mostPoints } from './rounds.mjs';
import { findItems, mendItems, orderItems, withMeaning } from './picking.mjs';
import { languageOf } from './margin.mjs';

const MODE = 'lingtype-together', HURRY = 30, QUEUE = 3, NEW = 60000, IDLE = 30000;
const CHARS = /^[\x20-\x7e]$/, plain = char => char.normalize('NFD').replace(/\p{M}/gu, ''), sameChar = (a, b) => a === b || plain(a) === plain(b);
// A formula, and any letter no keyboard has, is passed over by itself.
export function passOver(text, at) { for (;;) { const formula = /^\$[^$\s](?:[^$]*[^$\s])?\$/.exec(text.slice(at)); if (formula) at += formula[0].length; else if (at < text.length && !CHARS.test(plain(text[at]))) at++; else return at; } }
// How far a text has been typed: only the right letter moves on.
export function typedTo(text, value, before = 0) { let at = 0; while (at < value.length && at < text.length && sameChar(value[at], text[at])) at++; return passOver(text, Math.max(before, at)); }

export function createTogether({ get, t, storage, company, books, hear, voice, sound = () => {}, tell = () => {}, hushed = () => false, goOn = () => {}, seated = () => false, online = () => false, changed = () => {} }) {
  const panel = get('together'), field = get('together-text'), node = name => panel?.querySelector(`[data-is="${name}"]`);
  let alone = null, over = null, closed = null, prev = null, kept = null, reading = null, busy = false, drawn = {}, drafts = new Map(), composing = false, slip = false, foreign = false, word = null, gapNow = -1, wantsVoice = -1, brought = '', status = '', shownStep = '', visible = false, passages = [], asked = new Set(), justRead = [], chosenWay = null, resting = false, toldAt = 0;
  const means = new Map(), noted = new Map(), seen = new Map();
  const say = (key, values) => escapeHtml(t(key, values)), name = one => one.mine ? t('round.you') : hushed(one.id) ? '—' : one.name === '匿名讀者' ? t('public.namePlaceholder') : one.name;
  const typing = () => { if (chosenWay === null) { try { chosenWay = storage?.getItem(MODE) === 'read' ? 'read' : 'type'; } catch { chosenWay = 'type'; } } return chosenWay === 'type'; };
  const current = () => alone ? alone.state() : company.table && company.table.id !== closed ? company.table : null;
  const lost = () => !alone && company.problem === 'place.offline';

  // ---- meanings, each asked for once
  function mean(text) {
    if (means.has(text)) return means.get(text); means.set(text, undefined);
    books.translate([text]).then(([found]) => { means.set(text, found?.trim() || null); }, () => { means.set(text, null); }).then(draw); return undefined;
  }
  // „…” while it is on its way; what cannot be had is said, and asked for again the next time.
  function meantBy(texts) { const found = texts.map(mean); if (found.some(one => one === undefined)) return `<p class="round-machine">…</p>`; if (found.every(one => one === null)) { return `<p class="round-quiet">${say('round.noMachine')}</p>`; } return `<p class="round-machine">${escapeHtml(found.filter(Boolean).join(' '))}</p>`; }

  // ---- what is done
  function act(deed, value) {
    const state = current(); if (!state) return Promise.resolve(false); spend();
    if (alone) { alone.act(state.step, deed, value); draw(); return Promise.resolve(true); }
    return company.round('act', { round:state.id, step:state.step, do:deed, value }).then(done => { if (done === 403) { status = t('round.muted'); draw(); return false; } return done === true; });
  }
  // The time of a round is time spent reading, as long as something is done in it.
  let since = 0, letters = 0, ms = 0; function spend(flush = false) { const now = Date.now(); if (since) ms += Math.min(IDLE, now - since); since = flush ? 0 : now; if (flush && (ms || letters)) { books.spent(letters, ms); ms = letters = 0; } }
  function begin() { over = null; word = null; status = ''; gapNow = -1; kept = { words:[], hard:[], parts:0, read:[], title:'' }; prev = null; reading = null; since = Date.now(); drafts = new Map(); }
  const mark = (passage, one) => { if (!one?.mark) return; books.hard(passage, one); if (!kept.hard.some(other => other.mark === one.mark)) kept.hard.push({ text:one.text, mark:one.mark }); };
  const take = (state, text, missed = false) => { const found = text.toLowerCase(), sentence = state.sentences.find(one => one.text && wholeWordOffset(one.text, found) >= 0)?.text || ''; books.keep(found, sentence, state.title, missed); if (!kept.words.includes(found)) kept.words.push(found); };

  // ---- opening a round, joining one, and leaving
  // Sentences chosen for a game: from what was just read at the table, or else from what was read last.
  async function choose(kind) {
    const pool = justRead.length ? justRead : books.recent(kind === 'order' ? 60 : 8), pick = skip => kind === 'find' ? findItems(pool, { skip }) : kind === 'mend' ? mendItems(pool, { skip, enough:Math.max(4, Math.min(12, 2 * company.people.length)) }) : orderItems(pool, { skip });
    // Sentences that can be put in just one order are rare in any book, so others from the short books of the library stand by.
    if (kind === 'order') {
      for (;;) {
        const own = pick(asked), more = own.length < QUEUE ? await books.queues(new Set([...asked, ...own.map(one => pool[one.p].sentences[one.first].mark)]), QUEUE - own.length) : { passages:[], items:[] };
        if (own.length + more.items.length) return { items:[...own, ...more.items.map(one => ({ ...one, p:one.p + pool.length }))], pool:[...pool, ...more.passages] };
        if (!asked.size) return { why:'round.cannot' }; asked = new Set();
      }
    }
    let items = pick(asked); if (!items.length && asked.size) { asked = new Set(); items = pick(asked); }
    if (kind === 'find' && items.length) { const all = items; items = await withMeaning(pool, items, books.translate); if (!items.length) return { why:all.length ? 'round.noMeaning' : 'round.cannot' }; }
    if (!items.length) return { why:'round.cannot' };
    return { items, pool };
  }
  const note = (kind, pool, items) => { for (const one of items) if (kind === 'find') asked.add(pool[one.p].sentences[one.target].mark); else if (kind === 'mend') one.gaps.forEach(({ word }) => asked.add(word.toLowerCase())); else asked.add(pool[one.p].sentences[one.first].mark); };
  // Only the passages that are asked about go along.
  function slim(pool, items) { const used = [...new Set(items.map(one => one.p))].slice(0, 8); return { given:used.map(p => pool[p]), items:items.filter(one => used.includes(one.p)).map(one => ({ ...one, p:used.indexOf(one.p) })) }; }
  async function open(kind) {
    if (busy || !KINDS.includes(kind)) return; busy = true; const wait = setTimeout(() => tell('round.wait'), 400);
    try {
      await leave(true); let given = [], items;
      if (kind === 'desk') { given = books.next(); if (!given.length) return tell('round.cannot'); }
      else { const found = await choose(kind); if (found.why) return tell(found.why); note(kind, found.pool, found.items); ({ given, items } = slim(found.pool, found.items)); }
      begin(); passages = given; const together = online() && given.every(one => books.open(one.bookId)), others = company.people.length > 1;
      if (together) {
        const opened = await company.gather('open', { kind, passages:given.map(({ bookId, section, sentences }) => ({ bookId, section, numbers:sentences.map(one => one.number), sentences:sentences.map(one => one.raw || one.text) })), items:items || [], wait:others && kind !== 'desk' });
        if (opened === true) { closed = null; return; }
      }
      // A book the others cannot open is read alone, and so is any when the server cannot be asked.
      if (others && online() && !together) tell('round.own');
      alone = createAlone({ kind, passages:given, items, me });
    } finally { clearTimeout(wait); busy = false; changed(); if (visible) focusIn(); }
  }
  const me = () => ({ id:company.you || 'me', name:t('world.me'), look:'000000' });
  async function join(id) {
    if (busy) return false; busy = true;
    try { await leave(true); begin(); passages = []; closed = null; const done = await company.gather('join', { round:id }); if (done !== true) tell('round.full'); return done === true; } finally { busy = false; changed(); if (visible) focusIn(); }
  }
  // Away from the table. What was kept is kept already.
  async function leave(quiet = false) {
    const state = current(); if (state) follow(state); finishItem(prev); spend(true); prev = null; over = null; resting = false; word = null;
    const was = alone; alone = null; if (state && !was) { closed = state.id; await company.round('quit', { round:state.id }); }
    if (!quiet) changed();
  }
  function finish(state) {
    follow(state); finishItem(state); spend(true); if (state.kind === 'desk' && kept.read.length) justRead = kept.read;
    over = { kind:state.kind, points:state.points, n:kept.parts, words:kept.words, hard:kept.hard, title:state.title, alone:Boolean(alone) || state.players.length < 2, place:kept.last || null, total:state.phase === 'done' ? state.total : state.n - (['talk', 'seen'].includes(state.phase) ? 0 : 1), mended:kept.mended || [0, 0] };
    const id = state.id, was = alone; alone = null; prev = null; if (!was) { closed = id; company.round('quit', { round:id }); }
    sound('done'); shownStep = ''; draw(); changed();
  }

  // ---- following what happens at the table
  function finishItem(state) {
    if (!state || state.me === null) return;
    if (state.kind === 'order' && state.phase === 'seen' && !state.right && !state.agreed) { const wrong = state.answer.find((card, i) => i && state.queue[i].card !== card); if (wrong !== undefined) mark(state, state.sentences[state.answer.indexOf(wrong)]); }
  }
  const passageOf = state => ({ title:state.title, bookId:state.bookId, section:state.section, sentences:state.sentences });
  // What has been read stays read, whatever becomes of the table: the place in the book goes along sentence by sentence.
  const keepPlace = state => books.read({ ...passageOf(state), sentences:state.sentences.slice(0, reading.at) });
  function follow(state) {
    if (prev && prev.id === state.id && prev.step === state.step) { prev = state; return; }
    const was = prev?.id === state.id ? prev : null; prev = state; if (state.me === null) return;
    if (state.kind === 'desk' && state.phase !== 'read' && kept.done !== state.n && state.phase !== 'done') { kept.done = state.n; const passage = passageOf(state), whole = reading?.key === `${state.id}:${state.n}` ? reading.at : 0; kept.parts++; kept.read.push(passage); kept.last = whole >= passage.sentences.length ? passage : { ...passage, sentences:passage.sentences.slice(0, Math.max(1, whole)) }; spend(true); since = Date.now(); }
    if (was) finishItem(was.kind === 'order' && was.phase === 'seen' ? was : null);
    if (state.kind === 'find' && state.phase === 'talk' && !state.right) mark(state, state.pool[state.answer]);
    if (state.kind === 'mend' && state.phase === 'whole') { kept.mended ||= [0, 0]; for (const gap of state.gaps) { kept.mended[1]++; if (gap.state === 'right') kept.mended[0]++; if (gap.mine) { if (gap.state === 'right') books.knew(gap.word.toLowerCase()); else take(state, gap.word, true); } } }
  }

  // ---- the text that is read, and typed if the reader likes
  function readingOf(state) {
    const key = `${state.id}:${state.n}`; if (reading?.key !== key) { reading = { key, at:state.players[state.me]?.at || 0, typed:0 }; field.value = ''; slip = foreign = false; settleLine(state); }
    return reading;
  }
  const lineOf = (state, i) => typeable(state.sentences[i]?.text || '');
  function settleLine(state) { reading.typed = passOver(lineOf(state, reading.at), 0); field.value = lineOf(state, reading.at).slice(0, reading.typed); field.setAttribute('aria-label', `${t('round.typing')} ${reading.at + 1}／${state.sentences.length}`); const said = node('said'); if (said) said.textContent = state.sentences[reading.at]?.text || ''; }
  const readable = state => state && state.kind === 'desk' && state.phase === 'read' && state.me !== null && !state.ready && readingOf(state).at < state.sentences.length;
  function lineDone(state) { reading.at++; keepPlace(state); sound(reading.at < state.sentences.length ? 'sentence' : ''); if (reading.at < state.sentences.length) settleLine(state); word = null; toldAt = Date.now(); act('at', reading.at); draw(); }
  // Some keyboards compose whole words: those are read as they grow, and the field is left alone until they are done.
  // The space after a sentence, typed as on the page, is no slip in the next one.
  function read(composes) {
    const state = current(); if (!readable(state) || !typing()) { if (!composes) field.value = ''; return; } const text = lineOf(state, reading.at), before = reading.typed, value = before ? typeable(field.value) : typeable(field.value).trimStart(), at = typedTo(text, value, before);
    let right = 0; while (right < value.length && right < text.length && sameChar(value[right], text[right])) right++; const odd = /[^\0-\u024f]/.test(value.slice(right));
    foreign = odd || foreign && at === before; slip = !composes && !odd && value.length > right; reading.typed = at; letters += at - before; if (!composes) field.value = text.slice(0, at); sound(slip ? 'error' : at > before ? 'key' : ''); if (at > before) spend();
    if (at >= text.trimEnd().length) lineDone(state); else draw();
  }

  // ---- drawing. Only what is different is put in, and what is being written or pressed stays as it is.
  function put(id, html) {
    const at = node(id); if (!at || drawn[id] === html) return; const focus = at.contains(document.activeElement) ? document.activeElement : null, key = focus?.dataset.f;
    for (const input of at.querySelectorAll('input[data-f]')) drafts.set(input.dataset.f, input.value);
    at.innerHTML = drawn[id] = html;
    for (const input of at.querySelectorAll('input[data-f]')) if (drafts.has(input.dataset.f)) input.value = drafts.get(input.dataset.f);
    if (focus) ((key && at.querySelector(`[data-f="${CSS.escape(key)}"]:not(:disabled)`)) || at.querySelector('input:not(:disabled)') || at.querySelector('.main:not(:disabled)') || at.querySelector('button:not(:disabled)') || panel).focus({ preventScroll:true });
  }
  const button = (deed, label, { main = false, value = '', off = false, pressed = null, more = '' } = {}) => `<button type="button" data-do="${deed}" data-f="${deed}:${value}"${value !== '' ? ` data-value="${escapeHtml(String(value))}"` : ''}${main ? ' class="main"' : ''}${off ? ' disabled' : ''}${pressed === null ? '' : ` aria-pressed="${pressed}"`}${more}>${escapeHtml(label)}</button>`;
  const hearing = (text, label = 'round.hear') => `<button type="button" class="round-hear needs-voice" data-do="hear" data-f="hear:${escapeHtml(text.slice(0, 20))}" data-value="${escapeHtml(text)}">${say(label)}</button>`;
  // Every word can be asked about.
  const wordsOf = (text, from = 0) => text.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/).map((piece, i) => { const at = from; from += piece.length; return i % 2 ? `<span data-word="${at}">${escapeHtml(piece)}</span>` : escapeHtml(piece); }).join('');
  const quote = one => `<blockquote class="round-quote" lang="en" data-line="${escapeHtml(one.text)}">${wordsOf(one.text)}</blockquote>`;
  const form = (deed, label, main, { off = false, id = '', lang = '' } = {}) => `<form class="round-form" data-form="${deed}"><label for="round-write">${escapeHtml(label)}</label><div><input id="round-write" data-f="${deed}:${id}" maxlength="${deed === 'fill' || deed === 'word' ? 40 : WRITTEN}" autocomplete="off"${lang ? ` lang="${lang}" autocapitalize="off" autocorrect="off" spellcheck="false"` : ''} enterkeyhint="done"${off ? ' disabled' : ''}><button${off ? ' disabled' : ' class="main"'}>${escapeHtml(main)}</button></div></form>`;
  const by = (one, text = '') => `<span class="round-by">${faceHtml(one.look || '000000')}<b>${escapeHtml(name(one))}</b>${text && tongue(text) ? `<small>${escapeHtml(tongue(text))}</small>` : ''}</span>`;
  // Readers of several languages may sit here: what is written in another one than the page's is named, and read aloud as what it is.
  const page = () => books.language?.() || 'zh', tag = code => code === 'zh' ? 'zh-Hant' : code, wrote = (text, word = false) => `<p lang="${word ? 'en' : tag(languageOf(text, page()))}">${escapeHtml(text)}</p>`;
  const tongue = text => { const code = languageOf(text, page()); return code === page() || !/\p{L}/u.test(text) ? '' : new Intl.DisplayNames([tag(page())], { type:'language' }).of(code); };
  const wordCard = () => word ? `<p class="round-word" role="status"><b lang="en">${escapeHtml(word.text)}</b> <span>${escapeHtml(word.meaning === undefined ? '…' : word.meaning || t('round.noMachine'))}</span>${hearing(word.text)}${books.has(word.text) ? `<em>${say('lookup.kept')}</em>` : button('keep', t('round.take'), { value:word.text })}</p>` : '';

  const views = {
    read(state) {
      if (state.me === null) return `<p class="round-lead">${say('round.late')}</p><p class="round-par" lang="en">${state.sentences.map(one => `<span class="round-s">${wordsOf(one.text)}</span>`).join(' ')}</p>`;
      const { at, typed } = readingOf(state), ready = state.ready;
      return `<p class="round-par" lang="en">${state.sentences.map((one, i) => {
        const now = i === at && !ready, faces = state.players.filter((_, p) => p !== state.me && state.players[p].at === i && !state.players[p].done).map(player => `<i class="round-at" title="${say('round.at', { name:name(player) })}" role="img" aria-label="${say('round.at', { name:name(player) })}">${faceHtml(player.look)}</i>`).join(''), text = now && typing() ? lineOf(state, i) : one.text;
        return `<span class="round-s${now ? ' now' : i < at || ready ? ' past' : ''}" data-line="${escapeHtml(one.text)}">${faces}${now && typing() ? `<span class="round-typed">${wordsOf(text.slice(0, typed))}</span><span class="round-caret${slip ? ' slip' : ''}">${escapeHtml(text[typed] || ' ')}</span>${wordsOf(text.slice(typed + 1), typed + 1)}` : wordsOf(one.text)}</span>`; }).join(' ')}</p>${wordCard()}`;
    },
    pick(state) { const mine = state.mine.pick; return `<ol class="round-list">${state.sentences.map((one, i) => `<li><button type="button" data-do="pick" data-value="${i}" data-f="pick:${i}" lang="en" aria-pressed="${mine === i}"${state.ready || state.me === null ? ' disabled' : ''}><small aria-hidden="true">${i + 1}</small><span>${escapeHtml(one.text)}</span></button></li>`).join('')}</ol>`; },
    mean(state) { const one = state.sentences[state.chosen]; return `${state.votes > 1 ? `<p class="round-quiet">${say('round.votes', { n:state.votes })}</p>` : ''}${quote(one)}${wordCard()}${state.me === null || state.ready ? state.mine.note ? `<p class="round-own">${escapeHtml(state.mine.note)}</p>` : '' : form('write', t('round.meanLabel'), t('round.write'), { id:state.step })}`; },
    shown(state) {
      const one = state.sentences[state.chosen], key = `${state.bookId}:${one.mark}`, own = state.notes.find(note => note.mine), before = notesOf(state, one, key), here = state.notes.map(note => note.text);
      return `${quote(one)}${wordCard()}${state.notes.length ? `<ul class="round-notes">${state.notes.map((note, i) => `<li>${by(note, hushed(note.id) && !note.mine ? '' : note.text)}${wrote(hushed(note.id) && !note.mine ? '—' : note.text)}${note.mine ? note.helpful ? `<small>${say('margin.helpful')} ${note.helpful}</small>` : '' : button('thank', `${t('margin.helpful')}${note.helpful ? ` ${note.helpful}` : ''}`, { value:i, pressed:note.helped })}${note.mine && books.canLeave(state) ? noted.get(`left:${key}`) ? `<small>${say('round.noteKept')}</small>` : button('leave-note', t('round.keepNote')) : ''}</li>`).join('')}</ul>` : `<p class="round-quiet">${say(solitary(state) ? 'round.shownAlone' : 'round.nobody')}</p>`}
        <h3>${say('round.machine')}</h3>${meantBy([one.text])}${before?.length ? `<h3>${say('round.before')}</h3><ul class="round-notes">${before.filter(note => !here.includes(note.text) || !own).map(note => `<li><span class="round-by"><b>${escapeHtml(note.author === '匿名讀者' ? t('public.namePlaceholder') : note.author)}</b></span><p>${escapeHtml(note.text)}</p>${button('thank-note', `${t('margin.helpful')}${note.helpful ? ` ${note.helpful}` : ''}`, { value:note.id, pressed:note.helped })}</li>`).join('')}</ul>` : ''}`;
    },
    ask(state) {
      const text = `<p class="round-question">${say(`round.ask.${state.question}`)}</p>`; if (state.me === null) return text; if (state.ready) return `${text}${state.mine.answer ? `<p class="round-own">${escapeHtml(state.mine.answer)}</p>` : ''}${paragraph(state)}`;
      if (state.question !== 'word') return `${text}${form('write', t('round.answerLabel'), t('round.write'), { id:state.step })}${paragraph(state)}`;
      return `${text}<div class="round-chips">${wordChips(state).map(one => button('word', one, { value:one, more:' lang="en"' })).join('')}</div>${form('word', t('round.wordLabel'), t('round.take'), { id:state.step, lang:'en' })}${paragraph(state)}`;
    },
    told(state) {
      const list = state.answers.length ? `<ul class="round-notes">${state.answers.map(one => `<li>${by(one, state.question === 'word' || hushed(one.id) && !one.mine ? '' : one.text)}${wrote(hushed(one.id) && !one.mine ? '—' : one.text, state.question === 'word')}${state.question === 'word' ? `<span class="round-means">${escapeHtml(meaningOf(one.text) || '…')}</span>${one.mine ? '' : books.has(one.text) ? `<small>${say('lookup.kept')}</small>` : button('keep', t('round.take'), { value:one.text })}` : ''}</li>`).join('')}</ul>` : `<p class="round-quiet">${say('round.nothing')}</p>`;
      return `<p class="round-question">${say(`round.told${solitary(state) ? 'Alone' : ''}.${state.question}`)}</p>${list}${state.question === 'happened' ? `<h3>${say('round.wholeMachine')}</h3>${meantBy(state.sentences.map(one => one.text))}` : ''}`;
    },
    choose:state => pool(state), talk:state => pool(state),
    mend:state => gapped(state), whole:state => gapped(state),
    order(state) {
      return `<ol class="round-cards">${state.queue.map((one, i) => `<li${one.mine ? '' : ' class="theirs"'}><small aria-hidden="true">${i + 1}</small><p lang="en">${linked(one.text, one.link)}</p>${one.mine && state.me !== null ? `<span class="round-moves"><button type="button" data-do="move" data-value="${one.card}:${i - 1}" data-f="up:${one.card}" aria-label="${escapeHtml(`${t('round.order.up')}：${one.text.slice(0, 40)}`)}"${i ? '' : ' disabled'}>▲</button><button type="button" data-do="move" data-value="${one.card}:${i + 1}" data-f="down:${one.card}" aria-label="${escapeHtml(`${t('round.order.down')}：${one.text.slice(0, 40)}`)}"${i < 3 ? '' : ' disabled'}>▼</button></span>` : `<small>${say('round.order.of', { name:name({ id:one.who, name:one.name }) })}</small>`}</li>`).join('')}</ol>`;
    },
    seen(state) {
      return `<ol class="round-cards">${state.answer.map((card, i) => { const at = state.queue.findIndex(one => one.card === card), one = state.queue[at]; return `<li><small aria-hidden="true">${i + 1}</small><p lang="en">${linked(one.text, one.link)}</p>${at === i ? '' : `<small>${say(solitary(state) ? 'round.order.wasAlone' : 'round.order.was', { n:at + 1 })}</small>`}</li>`; }).join('')}</ol>${state.right ? '' : `<p class="round-row">${button('fine', t('round.order.fine'), { pressed:state.agreed, off:state.me === null })}${state.fine && !solitary(state) ? ` <small>${say('round.order.fines', { n:state.fine })}</small>` : ''}</p>`}<details><summary>${say('round.wholeMachine')}</summary>${meantBy(state.sentences.map(one => one.text))}</details>`;
    },
  };
  const solitary = state => state.players.length + state.waiting.length < 2;
  const linked = (text, link) => link ? `${escapeHtml(text.slice(0, link[0]))}<mark>${escapeHtml(text.slice(...link))}</mark>${escapeHtml(text.slice(link[1]))}` : escapeHtml(text);
  const paragraph = state => `<details class="round-again"><summary>${say('round.text')}</summary><p class="round-par" lang="en">${state.sentences.map(one => `<span data-line="${escapeHtml(one.text)}">${wordsOf(one.text)}</span>`).join(' ')}</p></details>${wordCard()}`;
  const meaningOf = text => books.meaning(text) || mean(text);
  function wordChips(state) { const best = state.sentences.map(one => targetWords(one.text, { title:state.title })), found = [...(reading?.asked || []), ...best.map(one => one[0]), ...best.map(one => one[1])].filter(Boolean); return [...new Set(found)].slice(0, 6); }
  function notesOf(state, one, key) { if (!noted.has(key)) { noted.set(key, []); books.notes(state, one).then(list => { noted.set(key, list); draw(); }, () => {}); } return noted.get(key); }
  function pool(state) {
    const over = state.phase === 'talk'; if (!over) bring(state); const off = over || state.ready || state.me === null;
    return `<h3>${say('round.find.meaning')}</h3><p class="round-meaning">${escapeHtml(state.meaning === null ? t('round.find.loading') : state.meaning || t('round.noMeaning'))}</p><ol class="round-list">${state.pool.map((one, i) => { const tried = state.tries.includes(i), right = over ? i === state.answer : tried && state.right && state.tries.at(-1) === i, firsts = over && !solitary(state) && state.firsts[i];
      return `<li><button type="button" data-do="choose" data-value="${i}" data-f="choose:${i}" class="${right ? 'right' : tried ? 'wrong' : ''}"${off || tried ? ' disabled' : ''}><small aria-hidden="true">${i + 1}</small><span lang="en">${escapeHtml(one.text)}</span>${right ? `<em>${say('round.find.right')}</em>` : tried ? `<em>${say('round.find.no')}</em>` : ''}${firsts ? `<em>${say('round.find.firsts', { n:firsts })}</em>` : ''}</button></li>`; }).join('')}</ol>`;
  }
  // Each page brings the meanings of all the sentences to choose from, so asking for them does not say which one is meant.
  function bring(state) { const key = `${state.id}:${state.n}`; if (state.meaning !== null || state.me === null || brought === key) return; brought = key; const { step, id } = state; books.translate(state.pool.map(one => one.text)).catch(() => state.pool.map(() => '')).then(list => { const now = current(); if (now?.id === id && now.step === step) act('bring', state.pool.map((_, i) => String(list[i] || ''))); }); }

  function gapped(state) {
    const over = state.phase === 'whole', gaps = new Map(state.gaps.map((gap, i) => [gap.i, { ...gap, at:i }])), mine = state.gaps.filter(gap => gap.mine && gap.state === 'open');
    if (!over && state.me !== null && !(state.gaps[gapNow]?.mine && state.gaps[gapNow].state === 'open')) gapNow = mine.length ? state.gaps.indexOf(mine[0]) : -1;
    const text = `<p class="round-par" lang="en">${state.sentences.map((one, i) => { const gap = gaps.get(i); if (!gap) return `<span>${wordsOf(one.text)}</span>`;
      const hole = gap.state !== 'open' ? `<b class="round-filled ${gap.state}" title="${escapeHtml(name({ id:gap.who, name:gap.name, mine:gap.mine }))}">${escapeHtml(gap.word)}</b>` : gap.mine ? `<button type="button" class="round-gap${gap.at === gapNow ? ' now' : ''}" data-do="gap" data-value="${gap.at}" data-f="gap:${gap.at}" aria-label="${say('round.mend.gap', { n:gap.at + 1 })}">${gap.at + 1}</button>` : `<span class="round-gap theirs" title="${say('round.mend.theirs', { name:name({ id:gap.who, name:gap.name }) })}">${escapeHtml(name({ id:gap.who, name:gap.name }).slice(0, 8))}</span>`;
      return `<span>${escapeHtml(one.parts[0])}${hole}${escapeHtml(one.parts[1])}</span>`; }).join(' ')}</p>`;
    if (over) return `${text}<p class="round-row">${hearing(state.sentences.map(one => one.text).join(' '), 'round.mend.all')}</p><details><summary>${say('round.wholeMachine')}</summary>${meantBy(state.sentences.map(one => one.text))}</details>`;
    const gap = state.gaps[gapNow]; if (state.me === null || !gap) return `${text}<p class="round-quiet">${say(state.me === null ? 'round.late' : 'round.mend.done')}</p>`;
    // Without a voice the meaning of the sentence stands in for its sound.
    const deaf = !voice(); if (deaf && !gap.say && wantsVoice !== gapNow) { wantsVoice = gapNow; const i = gapNow; queueMicrotask(() => act('hear', i)); }
    if (gap.say && wantsVoice === gapNow && !deaf) { wantsVoice = -1; hear(gap.say, .85); }
    return `${text}<div class="round-mend"><p class="round-row"><b>${say('round.mend.label', { n:gapNow + 1 })}</b>${deaf ? '' : button('sound', t(gap.say ? 'round.mend.again' : 'round.mend.hear'), { main:!gap.say, value:gapNow })}${gap.hint ? `<span class="round-hint" lang="en">${escapeHtml(gap.hint)}…</span>` : button('hint', t('round.mend.hint'), { value:gapNow })}${button('give', t('round.mend.give'), { value:gapNow })}</p>${deaf && gap.say ? meantBy([gap.say]) : ''}${form('fill', t('round.mend.label', { n:gapNow + 1 }), t('round.mend.fill'), { id:`${state.step}:${gapNow}`, lang:'en' })}<p class="round-quiet" role="status">${gap.last && !gap.unsaid ? say(gap.last === 'near' ? 'round.mend.near' : deaf ? 'round.mend.wrongLook' : 'round.mend.wrong') : ''}</p></div>`;
  }

  // What to do now, said in one line.
  function sayState(state) {
    if (status) return status; if (lost()) return t('round.lost');
    const one = solitary(state), key = { read:!typing() ? 'round.read.read' : one ? 'round.read.typeAlone' : 'round.read.type', pick:one ? 'round.pickAlone' : 'round.pick', mean:one ? 'round.meanAlone' : 'round.mean', shown:one ? '' : 'round.shown', choose:state.tries?.length ? 'round.find.again' : one ? 'round.find.state' : 'round.find.secret', talk:state.right ? one ? '' : 'round.find.talk' : 'round.find.missed', mend:voice() ? 'round.mend.state' : 'round.mend.look', whole:'round.mend.whole', order:state.tries ? 'round.order.hint' : one ? 'round.order.state' : 'round.order.together', seen:state.right ? 'round.order.right' : 'round.order.missed' }[state.phase];
    if (state.late) return t('round.late'); const waits = state.players.filter((player, i) => i !== state.me && !player.done).map(player => name(player)).join('、');
    const line = state.ready ? waits ? `${state.phase === 'mean' && state.mine?.note ? `${t('round.wrote')} ` : ''}${t('round.waiting', { names:waits })}` : '' : state.phase === 'read' && typing() && document.activeElement !== field ? `${t(key)} ${t('round.read.tap')}` : foreign && state.phase === 'read' ? t('hint.ime') : key ? t(key) : '';
    return [line, state.left !== null && state.left <= HURRY && !state.late ? t('round.left', { n:state.left }) : ''].filter(Boolean).join(' · ');
  }
  function acts(state) {
    const last = state.n >= state.total, out = button('quit', t(state.phase === 'told' || ['talk', 'whole', 'seen'].includes(state.phase) ? 'round.stop' : 'round.leave')), on = (key, more) => state.me === null || state.ready ? '' : button('next', t(key), more);
    const read = state.phase === 'read' && state.me !== null && (state.ready || readingOf(state).at >= state.sentences.length);
    if (state.phase === 'read') return state.me === null ? out : `${read ? '' : button('way', t(typing() ? 'round.toRead' : 'round.toType'))}${typing() || read ? '' : button('line', t(readingOf(state).at < state.sentences.length - 1 ? 'round.nextLine' : 'round.allRead'), { main:true })}${out}`;
    if (state.phase === 'pick') return `${state.ready || state.me === null ? '' : button('pick', t('round.pickNone'), { value:-1 })}${out}`;
    if (state.phase === 'mend') return out;
    if (state.phase === 'order') return `${on('round.order.agree', { main:true })}${out}`;
    if (['mean', 'ask', 'choose'].includes(state.phase)) return `${on('round.skip')}${out}`;
    // At the last one, stopping and going on are the same.
    return `${on(state.phase === 'shown' ? 'round.next' : last ? 'round.toEnd' : state.kind === 'desk' ? 'round.nextPart' : 'round.nextItem', { main:true })}${last && state.phase !== 'shown' && !state.ready && state.me !== null ? '' : out}`;
  }
  function head(kind, title, more = '') { return `<b>${say(`round.${kind}`)}</b> <span lang="en">${escapeHtml(title)}</span>${more ? ` <span>${escapeHtml(more)}</span>` : ''}`; }
  function draw() {
    if (!panel || panel.hidden) return; if (over) return drawOver(); const state = current(); if (!state) return;
    panel.dataset.phase = state.phase; panel.dataset.kind = state.kind; const step = `${state.id}:${state.step}`;
    if (step !== shownStep) { const first = !shownStep.startsWith(state.id); shownStep = step; status = ''; word = null; wantsVoice = -1; if (state.phase !== 'read') field.value = ''; composing = false; node('body').scrollTop = 0; if (!first) queueMicrotask(focusIn); }
    if (composing) return;
    put('head', head(state.kind, state.title, state.phase === 'lobby' ? '' : t(state.kind === 'desk' ? 'round.part' : 'round.item', { n:state.n, total:state.total })));
    const crowd = [...state.players.map((one, i) => ({ ...one, mine:i === state.me })), ...state.waiting.map(one => ({ ...one, waits:true }))];
    put('players', crowd.length < 2 ? '' : crowd.map(one => `<li class="${one.done ? 'done' : ''}${one.waits ? ' waits' : ''}">${faceHtml(one.look || '000000')}${escapeHtml(name(one))}${one.done ? ' ✓' : ''}</li>`).join(''));
    if (state.phase === 'lobby') { put('body', `<p class="round-lead">${say(`round.${state.kind}.about`)}</p>`); put('state', escapeHtml(state.me === 0 ? t('round.lobby') : t('round.waitHost', { name:name(state.players[0]) }))); put('acts', `${state.me === 0 ? button('start', t('round.start'), { main:true }) : ''}${button('quit', t('round.leave'))}`); }
    else { const body = views[state.phase]?.(state) || ''; put('body', body); put('state', escapeHtml(sayState(state))); put('acts', acts(state)); if (['read', 'mend'].includes(state.phase)) keepInView(); }
    const said = !solitary(state) && !['read', 'pick', 'choose'].includes(state.phase) ? company.said().filter(line => !line.did).slice(-3) : []; put('talk', said.map(line => `<li><b>${escapeHtml(line.mine ? t('world.me') : line.name)}</b> ${escapeHtml(line.text)}</li>`).join(''));
  }
  function drawOver() {
    panel.dataset.phase = 'over'; panel.dataset.kind = over.kind; const list = (key, items, lang) => items.length ? `<h3>${say(key)}</h3><ul class="round-kept" lang="${lang}">${items.map(one => `<li>${escapeHtml(one)}</li>`).join('')}</ul>` : '';
    put('head', head(over.kind, over.title)); put('players', ''); put('talk', '');
    const desk = over.kind === 'desk', result = over.kind === 'mend' ? t('round.mended', { n:over.mended[0], total:over.mended[1] }) : t('round.points', { n:over.points, total:over.total * 2 });
    put('body', `<p class="round-question">${escapeHtml(over.broken ? t(over.broken) : desk ? t(over.alone ? 'round.endAlone' : 'round.end', { n:over.n }) : `${t('round.over')} ${result}`)}</p>${list('round.endWords', over.words, 'en')}${list('round.endHard', over.hard.map(one => one.text), 'en')}${desk && !over.broken && !over.words.length && !over.hard.length ? `<p class="round-quiet">${say('round.endNone')}</p>` : ''}${over.playing ? `<p class="round-question">${say('round.playThese')}</p><div class="round-chips">${['find', 'mend', 'order'].filter(kind => available(kind, justRead)).map(kind => button('open', t(`round.${kind}`), { value:kind })).join('') || `<p class="round-quiet">${say('round.cannot')}</p>`}</div>` : ''}`);
    put('state', !desk && !over.broken && (over.words.length || over.hard.length) ? say('round.review') : '');
    put('acts', `${over.place ? button('go-on', t('round.goOn'), { main:true }) : ''}${over.broken ? '' : desk ? `${over.playing ? '' : button('play', t('round.playThese'))}${button('open', t('round.again'), { value:'desk' })}` : button('open', t('round.again'), { value:over.kind, main:true })}${button('close', t('round.close'))}`);
  }
  const available = (kind, from) => (kind === 'find' ? findItems(from) : kind === 'mend' ? mendItems(from) : orderItems(from)).length > 0;
  // The sentence that is read stays in sight, with some of what follows it.
  function keepInView() { const box = node('body'), line = box?.querySelector('.round-caret') || box?.querySelector('.round-gap.now') || box?.querySelector('.now'); if (!line || !box.clientHeight) return; const from = box.getBoundingClientRect(), at = line.getBoundingClientRect(); const foot = box.querySelector('.round-mend')?.offsetHeight || 0; if (at.bottom > from.bottom - 30 - foot || at.top < from.top) box.scrollTop += at.top - from.top - (box.clientHeight - foot) / 3; }
  // Where the keyboard goes when a step begins. Whoever is just saying something finishes that first.
  function focusIn() {
    if (!panel || panel.hidden || get('talk-text')?.value || document.activeElement === get('talk-text')) return; const state = over ? null : current();
    if (readable(state) && typing()) return field.focus({ preventScroll:true });
    // On a phone the keyboard would cover what is to be read first.
    const quiet = globalThis.matchMedia?.('(hover:none)').matches; ((!quiet && node('body').querySelector('input:not(:disabled)')) || node('acts').querySelector('.main:not(:disabled)') || panel).focus({ preventScroll:true });
  }

  async function press(deed, value, from) {
    const state = current(); status = ''; if (deed !== 'hear' && deed !== 'keep') word = word && ['thank', 'thank-note', 'leave-note'].includes(deed) ? word : null;
    if (deed === 'hear') return hear(value, .9);
    if (deed === 'close') { over = null; justRead = kept?.read?.length ? justRead : []; changed(); return; }
    if (deed === 'open') return open(value); if (deed === 'play') { over.playing = true; return draw(); }
    if (deed === 'go-on') { const { place } = over; over = null; changed(); return goOn(place); }
    if (!state) return;
    if (deed === 'keep') { take(state, value); status = t('round.kept', { word:value.toLowerCase() }); return draw(); }
    if (deed === 'quit') { finishItem(state); if (kept && (kept.parts || kept.words.length || kept.hard.length)) return finish(state); await leave(); return; }
    if (deed === 'start') return company.round('start', { round:state.id });
    if (deed === 'way') { chosenWay = typing() ? 'read' : 'type'; try { storage?.setItem(MODE, chosenWay); } catch { /* for this visit */ } settleLine(state); draw(); return focusIn(); }
    if (deed === 'line') { if (readable(state)) lineDone(state); return; }
    if (deed === 'pick') { const i = Number(value); if (i >= 0) mark(state, state.sentences[i]); return act('pick', i); }
    if (deed === 'word') { take(state, value); return act('word', value); }
    if (deed === 'choose') { sound(''); return act('choose', Number(value)); }
    if (deed === 'thank') return act('thank', Number(value));
    if (deed === 'thank-note') { const note = noted.get(`${state.bookId}:${state.sentences[state.chosen].mark}`)?.find(one => one.id === value); if (!note) return; note.helped = !note.helped; note.helpful += note.helped ? 1 : -1; books.thank(state.bookId, value, note.helped); return draw(); }
    if (deed === 'leave-note') { const one = state.sentences[state.chosen]; if (books.leave(state, one, state.mine.note)) noted.set(`left:${state.bookId}:${one.mark}`, true); return draw(); }
    if (deed === 'gap') { gapNow = Number(value); wantsVoice = -1; draw(); return node('body').querySelector('#round-write')?.focus({ preventScroll:true }); }
    if (deed === 'sound') { const gap = state.gaps[Number(value)]; if (gap.say) return hear(gap.say, .85); wantsVoice = Number(value); return act('hear', Number(value)); }
    if (deed === 'hint' || deed === 'give') return act(deed, Number(value));
    if (deed === 'move') { const [card, to] = value.split(':').map(Number); return act('move', [card, to]); }
    if (deed === 'fine' || deed === 'next') return act(deed);
  }
  async function submit(kind, input) {
    const state = current(), text = input.value.trim(); if (!state || !text) return input.focus();
    if (kind === 'fill') { const i = gapNow; drafts.delete(input.dataset.f); input.value = ''; await act('fill', [i, text]); const now = current(), gap = now?.gaps?.[i]; sound(!gap || gap.state === 'right' ? 'sentence' : 'error'); if (gap?.state === 'open' && gap.last === 'near') { const again = node('body').querySelector('#round-write'); if (again) { again.value = text; drafts.set(again.dataset.f, text); } } return; }
    if (kind === 'word') { if (!/^[A-Za-z][A-Za-z'’-]*$/.test(text) || !state.sentences.some(one => wholeWordOffset(one.text, text) >= 0)) { status = t('round.notThere'); return draw(); } take(state, text); }
    act(kind, text);
  }
  function lookUp(target) {
    const at = target.closest('[data-word]'), line = target.closest('[data-line]')?.dataset.line; if (!at || !line) return false;
    ask([...line.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)].find(found => found.index <= Number(at.dataset.word) && found.index + found[0].length > Number(at.dataset.word))?.[0]); return true;
  }
  function ask(text) {
    if (!text) return; const mine = word = { text, meaning:books.meaning(text.toLowerCase()) || undefined }; if (reading) (reading.asked ||= []).push(text.toLowerCase());
    if (word.meaning === undefined) books.translate([text]).then(([found]) => { mine.meaning = found || ''; }, () => { mine.meaning = ''; }).then(draw); draw(); node('body').querySelector('.round-word')?.scrollIntoView({ block:'nearest' });
  }

  panel?.addEventListener('mousedown', event => { if (readable(current()) && typing() && !event.target.closest('button,input')) event.preventDefault(); });
  panel?.addEventListener('click', event => { const on = event.target.closest('[data-do]'); if (on) return void press(on.dataset.do, on.dataset.value ?? '', on); lookUp(event.target); if (readable(current()) && typing() && !event.target.closest('button,input,summary')) field.focus({ preventScroll:true }); });
  panel?.addEventListener('submit', event => { event.preventDefault(); submit(event.target.dataset.form, event.target.querySelector('input')); });
  panel?.addEventListener('compositionstart', () => { composing = true; });
  panel?.addEventListener('compositionend', event => { composing = false; if (event.target === field) read(false); else draw(); });
  panel?.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape' && event.target.matches('input')) { event.preventDefault(); event.stopPropagation(); event.target.blur(); }
  });
  field?.addEventListener('input', event => read(event.isComposing));
  field?.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return; const end = field.value.length; if (field.selectionStart !== end || field.selectionEnd !== end) field.setSelectionRange(end, end);
    if (event.key === 'ArrowDown') { event.preventDefault(); const state = current(); if (!event.repeat && readable(state)) { const text = lineOf(state, reading.at); ask([...text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)].find(found => found.index + found[0].length > reading.typed)?.[0]); } }
    if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); get('talk-text')?.focus(); }
  });
  for (const change of ['focus', 'blur']) field?.addEventListener(change, () => { if (!panel.hidden) draw(); });

  return {
    open, join, leave, kinds:KINDS,
    get shown() { return Boolean(panel && !panel.hidden); }, get active() { return Boolean(over || current() && !resting); }, get table() { return !alone && company.table && company.table.id !== closed && company.table.phase !== 'done' ? company.table : null; },
    // Out of the way without being over: a table with others is left, one with nobody else at it waits.
    back() { if (panel?.hidden !== false) return false; if (over) { over = null; changed(); } else if (current() && solitary(current())) { resting = true; spend(true); changed(); } else leave(); return true; },
    resume() { resting = false; since = Date.now(); changed(); focusIn(); }, get resting() { return resting && Boolean(current()); },
    // Up from the seat: the table is left with it.
    stood() { const was = this.shown; if (alone || over || current()) { const state = current(); if (state) follow(state); finishItem(prev); spend(true); alone = over = prev = null; resting = false; closed = company.table?.id || closed; } return was; },
    // Tables here that can be joined, those just opened first; for a minute they are told of beside the road as well.
    here() { return (company.tables || []).filter(one => one.id !== company.table?.id || company.table.id === closed); },
    fresh() { const now = Date.now(); for (const one of company.tables || []) if (!seen.has(one.id)) seen.set(one.id, now); return this.active ? null : this.here().find(one => !one.full && !hushed(one.by.id) && (one.phase === 'lobby' || now - seen.get(one.id) < NEW)) || null; },
    opened:one => t(`round.opened.${one.kind}`, { name:name(one.by) }),
    menu(relay, playable = true) {
      const row = (attribute, key, about, off = false) => `<li><button type="button" ${attribute}${off ? ' disabled' : ''}><b>${say(key)}</b><span>${escapeHtml(about)}</span></button></li>`, recent = books.recent(8), none = !recent.length && !justRead.length, from = justRead.length ? justRead : recent;
      const can = { find:!none && available('find', from), mend:!none && available('mend', from), order:books.queued() || !none && available('order', justRead.length ? justRead : books.recent(60)) }, tables = this.here().filter(one => !one.full);
      return `<p class="ring-name">${say('round.group')}</p><p class="ring-from">${say(playable ? 'round.lead' : 'round.leadAlone')}</p>${tables.length ? `<p class="round-now">${say('round.now')}</p><ul class="round-menu">${tables.map(one => row(`data-round-join="${one.id}" class="main"`, `round.${one.kind}`, `${name(one.by)} · ${one.title} · ${t('round.count', { n:one.count })}`)).join('')}</ul>` : ''}<ul class="round-menu">${this.resting ? row('data-round-resume class="main"', 'round.resume', t(`round.${current().kind}`)) : ''}${row('data-round-open="desk"', 'round.desk', t('round.desk.about'))}${relay ? row('data-relay', 'relay.title', t('round.relay.about')) : ''}${['find', 'mend', 'order'].filter(kind => kind !== 'order' || can.order).map(kind => row(`data-round-open="${kind}"`, `round.${kind}`, can[kind] ? t(`round.${kind}.about`) : t(none ? 'round.none' : 'round.cannot'), !can[kind])).join('')}</ul>`;
    },
    key(event) {
      if (panel?.hidden !== false || event.key === 'Escape' || event.target?.closest?.('button,summary') && [' ', 'Enter'].includes(event.key)) return panel?.hidden === false && event.key !== 'Escape' && event.key !== 'Enter' && event.key !== ' ';
      const state = over ? null : current(); if (readable(state)) { if (typing()) { if (event.key.length === 1) field.focus({ preventScroll:true }); if (event.key !== 'Enter') return true; } else if (['Enter', ' '].includes(event.key) && !event.repeat) { event.preventDefault(); lineDone(state); return true; } }
      if (/^[1-9]$/.test(event.key) && ['pick', 'choose'].includes(state?.phase)) { node('body').querySelector(`[data-do="${state.phase}"][data-value="${Number(event.key) - 1}"]:not(:disabled)`)?.click(); return true; }
      return event.key !== 'Enter';
    },
    paint(may) {
      if (!panel) return false; let state = current();
      // The server may have begun afresh, or the table waited too long; the paragraph can still be read to its end.
      if (!alone && !state && prev && closed !== prev.id && !over && !busy) {
        const was = prev; prev = null; spend(true); if (company.dropped === was.id) { tell('round.away'); kept = null; }
        else if (was.phase === 'lobby') tell('round.lapsed'); else if (was.kind === 'desk' && was.phase !== 'done' && was.me !== null && was.sentences) { const past = ['shown', 'ask', 'told'].includes(was.phase) && was.n < passages.length, rest = passages.length ? passages.slice(past ? was.n : was.n - 1) : [passageOf(was)], at = past ? 0 : was.phase === 'read' ? reading?.at || 0 : was.sentences.length;
          // What was read there is not read again: the steps after it follow, or the next paragraph when most of them are done.
          alone = createAlone({ kind:'desk', passages:rest, me }); kept.done = past || was.phase === 'read' ? 0 : 1; if (at) alone.act(alone.state().step, 'at', at); since = Date.now(); state = alone.state(); status = t('round.broken'); shownStep = `${state.id}:${state.step}`; }
        else if (was.phase !== 'done') { over = { kind:was.kind, broken:'round.ended', points:0, total:0, words:kept.words, hard:kept.hard, title:was.title, mended:[0, 0] }; }
      }
      if (state) { if (!kept) begin(); if (state.phase === 'done') { if (state.me !== null || alone) finish(state); state = null; } else { follow(state); if (!alone && state.phase === 'read' && state.me !== null && reading?.key === `${state.id}:${state.n}` && reading.at > (state.players[state.me].at || 0) && !state.ready && !lost() && Date.now() - toldAt > 2500) { toldAt = Date.now(); act('at', reading.at); } } }
      visible = Boolean(may && !resting && (over || state)); const was = !panel.hidden; if (panel.hidden === visible) { panel.hidden = !visible; drawn = {}; if (visible) queueMicrotask(focusIn); }
      if (visible) draw(); else if (was && document.activeElement === field) field.blur(); return visible;
    },
    // In another language everything is said again.
    words() { means.clear(); noted.clear(); drawn = {}; draw(); },
  };
}
