// The typing relay on this side: the panel, the sentence being typed, and news of the game while one plays.
// The server knows whose turn it is; here a turn is only typed and told about.
import { escapeHtml } from './data.mjs';
import { typeable } from './sentences.mjs';

const EVERY = 700, HURRY = 15, LOST = 8;

export function createRelay({ get, t, send, hushed = () => false, meaning = async () => '', seen = () => 'always', sound = () => {}, reward = () => {}, again = () => {}, away = () => {}, lapsed = () => {}, done = () => {}, partner = () => null, solo = () => {} }) {
  const panel = get('relay'), field = get('relay-text'), means = new Map();
  let game = null, typed = 0, turn = '', timer = null, asking = false, left = null, closed = null, paid = null, cheered = null, silent = 0, slip = false, foreign = false, composing = false, drawn = {}, peeked = null;
  const mine = () => game?.phase === 'play' && game.me !== null && game.who === game.me, target = () => typeable(game.pieces[game.turn] || '');
  const name = one => one ? hushed(one.id) ? '—' : one.name : '';
  function put(id, html) { const node = get(id); if (node && drawn[id] !== html) node.innerHTML = drawn[id] = html; }
  // Two answers in a row that never came, or one that has been waited for a good while, and the connection is taken to be lost.
  const lost = () => silent >= LOST && game && game.phase !== 'done';
  function heard(answer) { const was = lost(); silent = answer === false ? silent + LOST / 2 : answer === null ? silent + 1 : 0; if (lost() !== was) draw(); }
  async function tell() {
    if (!game) return; if (asking) return heard(null); asking = true;
    // Whoever left while nobody could be told of it is still in the game over there.
    if (left === game.id && closed === game.id) { try { heard(await send('quit')); } finally { asking = false; } return; }
    const text = mine() ? target() : null;
    // Whoever got up with the last letter hears here that the game is over.
    try { const over = await (text === null ? send('look') : send('type', { turn:game.turn, typed, done:typed >= text.length })); heard(over ?? true); if (over?.phase === 'done') pay(over); } finally { asking = false; }
  }
  // The meaning comes a little later, and stays for whoever plays on.
  function learn(piece) { if (means.has(piece)) return means.get(piece); means.set(piece, ''); meaning(piece).then(text => { means.set(piece, text || ''); draw(); }, () => {}); return ''; }
  function draw() {
    if (!game || !panel || panel.hidden) return;
    const { phase, pieces, players, who } = game, now = players[who], all = pieces.length;
    put('relay-head', `<b>${escapeHtml(t('relay.title'))}</b> <span>${escapeHtml(game.title)}</span>${phase === 'play' ? ` <span>${escapeHtml(t('relay.of', { n:game.turn + 1, total:all }))}</span>` : ''}`);
    // Without the server nothing goes on, and what it said last is no longer so.
    const cut = lost() && escapeHtml(t('relay.lost') + (mine() ? ` ${t('relay.kept')}` : ''));
    // The keyboard of a phone opens only for a finger, so it is asked for where it is not open yet.
    const asleep = mine() && document.activeElement !== field;
    put('relay-players', players.map((one, i) => `<li${phase === 'play' && i === who ? ' aria-current="true"' : ''}>${escapeHtml(i === game.me ? t('world.me') : name(one))}${phase === 'lobby' ? '' : ` <small>${one.letters}</small>`}</li>`).join('') + (phase === 'done' ? (game.gone || []).map(one => `<li class="gone">${escapeHtml(name(one))} <small>${one.letters}</small></li>`).join('') : ''));
    panel.dataset.turn = String(mine()); panel.dataset.phase = phase;
    if (phase === 'play') {
      const text = target(), at = Math.min(text.length, mine() ? typed : game.typed), piece = pieces[game.turn], next = pieces[game.turn + 1], last = pieces[game.turn - 1], translated = learn(piece), when = seen(game.title), behind = when === 'after' && last && means.get(last);
      // The meaning keeps the reader's own rule: the English is read first, and what a sentence meant is seen once it is done.
      const shown = when === 'always' || peeked === `${game.id}:${game.turn}`;
      put('relay-line', `${last ? `<p class="relay-near" lang="en">${escapeHtml(typeable(last))}</p>` : ''}${behind ? `<p class="relay-means past"><span class="sr-only">${escapeHtml(t('meaning.past'))}</span>${escapeHtml(behind)}</p>` : ''}<p class="relay-now" lang="en"><span class="relay-typed">${escapeHtml(text.slice(0, at))}</span><span class="relay-caret${slip ? ' slip' : ''}">${escapeHtml(text[at] || ' ')}</span>${escapeHtml(text.slice(at + 1))}</p>${!translated ? '' : shown ? `<p class="relay-means">${escapeHtml(translated)}</p>` : `<button type="button" class="relay-means peek" data-relay-act="peek" aria-label="${escapeHtml(t('meaning.peek'))}">${escapeHtml(t('meaning.asked'))}<kbd>↓</kbd></button>`}${next ? `<p class="relay-near" lang="en">${escapeHtml(typeable(next))}</p>` : ''}`);
      put('relay-state', cut || escapeHtml(mine() ? t(asleep ? 'relay.tap' : foreign ? 'hint.ime' : 'relay.yours') : t('relay.theirs', { name:name(now) })) + (game.left <= HURRY ? ` · ${escapeHtml(t('relay.left', { n:game.left }))}` : ''));
      put('relay-acts', `<button type="button" data-relay-act="quit">${escapeHtml(t('relay.quit'))}</button>`);
    } else if (phase === 'lobby') {
      const host = game.me === 0, mate = host && players.length < 2 ? partner() : null; put('relay-line', `<p class="relay-means">${escapeHtml(t('relay.rules'))}</p>`);
      put('relay-state', cut || escapeHtml(t(players.length < 2 ? 'relay.waiting' : host ? 'relay.ready' : 'relay.waitHost', { name:name(players[0]) })));
      put('relay-acts', `${mate ? `<button type="button" class="main" data-relay-act="solo">${escapeHtml(t('relay.solo', { name:mate.name }))}</button>` : ''}${host ? `<button type="button" class="main" data-relay-act="start"${players.length < 2 ? ' disabled' : ''}>${escapeHtml(t('relay.start'))}</button>` : ''}<button type="button" data-relay-act="quit">${escapeHtml(t('relay.quit'))}</button>`);
    } else {
      const letters = pieces.reduce((sum, piece) => sum + piece.length, 0);
      put('relay-line', `<p class="relay-done">${escapeHtml(t('relay.done', { n:all, minutes:Math.floor(game.seconds / 60), seconds:String(game.seconds % 60).padStart(2, '0'), wpm:Math.round(letters / 5 / (game.seconds / 60)) }))}</p>`);
      put('relay-state', ''); put('relay-acts', `<button type="button" class="main" data-relay-act="again">${escapeHtml(t('relay.again'))}</button><button type="button" data-relay-act="close">${escapeHtml(t('relay.close'))}</button>`);
    }
  }
  // Once for every finished game the reader has typed in, whatever is on the window by then.
  function pay(over) { const own = over.players[over.me]; if (!own || paid === over.id) return; paid = over.id; if (own.letters) reward(over.id, own.letters, over.seconds); }
  function paint(next, visible) {
    // Out of a game that still goes on without having left it: that is said, not just shown by an empty place.
    // What is told paints again, so by then this has to be the game as it is.
    const before = game; game = next; if (before?.id !== next?.id) silent = 0; if (next && next.me === null && closed === next.id && next.phase !== 'done') closed = null;
    // Whoever has come back to a game is in it like anyone else.
    if (next && left === next.id && before?.id === next.id && before.me === null && next.me !== null) left = null;
    if (game?.phase === 'done') pay(game);
    if (next && before?.id === next.id && before.me !== null && next.me === null && left !== next.id) away();
    // One that waited too long to begin is put away by the server. One in the middle ends when the server starts afresh, or when nobody types any more.
    if (!next && before && before.phase !== 'done' && before.me !== null && left !== before.id) lapsed(before);
    const on = Boolean(visible && game && game.me !== null && closed !== game.id); if (!panel) return false;
    const was = !panel.hidden; panel.hidden = !on;
    const playing = Boolean(game && game.me !== null && game.phase !== 'done');
    if (playing && !timer) timer = setInterval(tell, EVERY); else if (!playing && timer) { clearInterval(timer); timer = null; }
    if (!on) { if (was && document.activeElement === field) field.blur(); return false; }
    // Never disabled: that would shut the keyboard of a phone at every turn. What is typed out of turn is dropped.
    field.setAttribute('aria-disabled', String(!mine()));
    const key = `${game.id}:${game.phase}:${game.turn}:${game.players[game.who]?.id}`; // Somebody before them going away changes their number, not their turn.
    if (key !== turn) {
      turn = key; typed = 0; slip = foreign = composing = false; field.value = '';
      if (mine()) { sound('ready'); // Whoever is just saying something finishes that first.
        if (!get('talk-text')?.value) field.focus({ preventScroll:true }); }
    }
    if (game.phase === 'done' && cheered !== game.id) { cheered = game.id; sound('done'); done(); }
    draw(); return true;
  }
  // An accent no key has is typed as the plain letter.
  const plain = char => char.normalize('NFD').replace(/\p{M}/gu, ''), same = (a, b) => a === b || plain(a) === plain(b);
  // Only the right letter moves on, so nobody can leave a mess for the next one. Some keyboards compose whole words:
  // those are read as they grow, and the field is left alone until they are done. Letters no keyboard means for an English
  // text are no mistake: what to change is said until a letter is taken again.
  function read(composing) {
    if (!mine()) { if (!composing) field.value = ''; return; } const text = target(), value = typeable(field.value), before = typed; let at = 0; while (at < value.length && at < text.length && same(value[at], text[at])) at++;
    typed = Math.max(typed, at); const odd = /[^\0-\u024f]/.test(value.slice(at)); foreign = odd || foreign && typed === before; slip = !composing && !odd && value.length > at; if (!composing) field.value = text.slice(0, typed); sound(slip ? 'error' : typed > before ? 'key' : ''); draw();
    if (typed >= text.length) tell();
  }
  function peek() { if (game?.phase !== 'play' || seen(game.title) === 'always') return false; const now = `${game.id}:${game.turn}`; peeked = peeked === now ? null : now; draw(); return true; }
  field?.addEventListener('input', event => read(event.isComposing));
  field?.addEventListener('compositionstart', () => { composing = true; });
  field?.addEventListener('compositionend', () => { composing = false; read(false); });
  // Typing goes on at the end, wherever a tap or the arrow keys have put the unseen caret: also before an input method opens,
  // which begins where the caret is.
  function caretToEnd(event) { const end = field.value.length; if (!event.isComposing && !composing && (field.selectionStart !== end || field.selectionEnd !== end)) field.setSelectionRange?.(end, end); }
  field?.addEventListener('beforeinput', caretToEnd);
  field?.addEventListener('keydown', event => {
    if (!event.ctrlKey && !event.metaKey && (event.key?.length === 1 || ['Backspace', 'Delete', 'Process', 'Dead', 'Unidentified'].includes(event.key))) caretToEnd(event);
    // The keys of an input method are its own. Safari tells the last of them only by the code 229.
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); if (!event.repeat) peek(); }
    // Enter is for a word to the others, on turn or not.
    if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); get('talk-text')?.focus(); }
    else if (event.key === 'Escape') { event.stopPropagation(); field.blur(); }
  });
  for (const change of ['focus', 'blur']) field?.addEventListener(change, () => draw());
  panel?.addEventListener('mousedown', event => { if (event.target.closest('[data-relay-act="peek"]')) event.preventDefault(); });
  panel?.addEventListener('click', event => {
    const act = event.target.closest('[data-relay-act]')?.dataset.relayAct;
    if (act === 'peek') { peek(); if (mine()) field.focus({ preventScroll:true }); return; }
    if (act === 'quit') left = game?.id;
    if (act === 'close') { closed = game?.id; panel.hidden = true; send('quit'); } else if (act === 'solo') { left = game?.id; solo(); } else if (act === 'again') { closed = game?.id; again(); } else if (act === 'quit') { const id = game?.id; Promise.resolve(send(act)).then(taken => { if (taken !== false || game?.id !== id) return; closed = id; paint(game, false); }); } else if (act) send(act); else if (mine()) field.focus({ preventScroll:true });
  });
  // Keys pressed while a game runs belong to it: typing on after one's turn must not walk anyone away from the table.
  function key(event) { if (panel?.hidden !== false || game?.phase !== 'play' || event.key === 'Enter' || event.key === 'Escape') return false; if (event.key === 'ArrowDown' && !event.repeat) peek(); if (mine() && event.key.length === 1) field.focus({ preventScroll:true }); return true; }
  return { paint, key, resume() { if (panel?.hidden === false && game?.phase === 'play' && game.me !== null) field.focus({ preventScroll:true }); }, get shown() { return Boolean(panel && !panel.hidden); }, reset() { turn = ''; drawn = {}; } };
}
