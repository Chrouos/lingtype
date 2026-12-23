// The typing relay on this side: the panel, the sentence being typed, and news of the game while one plays.
// The server knows whose turn it is; here a turn is only typed and told about.
import { escapeHtml } from './data.mjs';
import { typeable } from './sentences.mjs';

const EVERY = 700, HURRY = 15;

export function createRelay({ get, t, send, hushed = () => false, meaning = async () => '', sound = () => {}, reward = () => {}, again = () => {}, away = () => {}, done = () => {}, partner = () => null, solo = () => {} }) {
  const panel = get('relay'), field = get('relay-text'), means = new Map();
  let game = null, typed = 0, turn = '', timer = null, asking = false, left = null, closed = null, paid = null, slip = false, drawn = {};
  const mine = () => game?.phase === 'play' && game.me !== null && game.who === game.me, target = () => typeable(game.pieces[game.turn] || '');
  const name = one => one ? hushed(one.id) ? '—' : one.name : '';
  function put(id, html) { const node = get(id); if (node && drawn[id] !== html) node.innerHTML = drawn[id] = html; }
  async function tell() {
    if (asking || !game) return; asking = true;
    const text = mine() ? target() : null;
    try { await (text === null ? send('look') : send('type', { turn:game.turn, typed, done:typed >= text.length })); } finally { asking = false; }
  }
  // The meaning comes a little later, and stays for whoever plays on.
  function learn(piece) { if (means.has(piece)) return means.get(piece); means.set(piece, ''); meaning(piece).then(text => { means.set(piece, text || ''); draw(); }, () => {}); return ''; }
  function draw() {
    if (!game || !panel || panel.hidden) return;
    const { phase, pieces, players, who } = game, now = players[who], all = pieces.length;
    put('relay-head', `<b>${escapeHtml(t('relay.title'))}</b> <span>${escapeHtml(game.title)}</span>${phase === 'play' ? ` <span>${escapeHtml(t('relay.of', { n:game.turn + 1, total:all }))}</span>` : ''}`);
    // The keyboard of a phone opens only for a finger, so it is asked for where it is not open yet.
    const asleep = mine() && document.activeElement !== field;
    put('relay-players', players.map((one, i) => `<li${phase === 'play' && i === who ? ' aria-current="true"' : ''}>${escapeHtml(i === game.me ? t('world.me') : name(one))}${phase === 'lobby' ? '' : ` <small>${one.letters}</small>`}</li>`).join('') + (phase === 'done' ? (game.gone || []).map(one => `<li class="gone">${escapeHtml(name(one))} <small>${one.letters}</small></li>`).join('') : ''));
    panel.dataset.turn = String(mine()); panel.dataset.phase = phase;
    if (phase === 'play') {
      const text = target(), at = Math.min(text.length, mine() ? typed : game.typed), piece = pieces[game.turn], next = pieces[game.turn + 1], last = pieces[game.turn - 1], translated = learn(piece);
      put('relay-line', `${last ? `<p class="relay-near" lang="en">${escapeHtml(typeable(last))}</p>` : ''}<p class="relay-now" lang="en"><span class="relay-typed">${escapeHtml(text.slice(0, at))}</span><span class="relay-caret${slip ? ' slip' : ''}">${escapeHtml(text[at] || ' ')}</span>${escapeHtml(text.slice(at + 1))}</p>${translated ? `<p class="relay-means">${escapeHtml(translated)}</p>` : ''}${next ? `<p class="relay-near" lang="en">${escapeHtml(typeable(next))}</p>` : ''}`);
      put('relay-state', escapeHtml(mine() ? t(asleep ? 'relay.tap' : 'relay.yours') : t('relay.theirs', { name:name(now) })) + (game.left <= HURRY ? ` · ${escapeHtml(t('relay.left', { n:game.left }))}` : ''));
      put('relay-acts', `<button type="button" data-relay-act="quit">${escapeHtml(t('relay.quit'))}</button>`);
    } else if (phase === 'lobby') {
      const host = game.me === 0, mate = host && players.length < 2 ? partner() : null; put('relay-line', `<p class="relay-means">${escapeHtml(t('relay.rules'))}</p>`);
      put('relay-state', escapeHtml(t(players.length < 2 ? 'relay.waiting' : host ? 'relay.ready' : 'relay.waitHost', { name:name(players[0]) })));
      put('relay-acts', `${mate ? `<button type="button" class="main" data-relay-act="solo">${escapeHtml(t('relay.solo', { name:mate.name }))}</button>` : ''}${host ? `<button type="button" class="main" data-relay-act="start"${players.length < 2 ? ' disabled' : ''}>${escapeHtml(t('relay.start'))}</button>` : ''}<button type="button" data-relay-act="quit">${escapeHtml(t('relay.quit'))}</button>`);
    } else {
      const letters = pieces.reduce((sum, piece) => sum + piece.length, 0);
      put('relay-line', `<p class="relay-done">${escapeHtml(t('relay.done', { n:all, minutes:Math.floor(game.seconds / 60), seconds:String(game.seconds % 60).padStart(2, '0'), wpm:Math.round(letters / 5 / (game.seconds / 60)) }))}</p>`);
      put('relay-state', ''); put('relay-acts', `<button type="button" class="main" data-relay-act="again">${escapeHtml(t('relay.again'))}</button><button type="button" data-relay-act="close">${escapeHtml(t('relay.close'))}</button>`);
    }
  }
  function paint(next, visible) {
    // Out of a game that still goes on without having left it: that is said, not just shown by an empty place.
    if (next && game?.id === next.id && game.me !== null && next.me === null && left !== next.id) away();
    game = next; const on = Boolean(visible && game && game.me !== null && closed !== game.id); if (!panel) return false;
    const was = !panel.hidden; panel.hidden = !on;
    const playing = Boolean(game && game.me !== null && game.phase !== 'done');
    if (playing && !timer) timer = setInterval(tell, EVERY); else if (!playing && timer) { clearInterval(timer); timer = null; }
    if (!on) { if (was && document.activeElement === field) field.blur(); return false; }
    // Never disabled: that would shut the keyboard of a phone at every turn. What is typed out of turn is dropped.
    field.setAttribute('aria-disabled', String(!mine()));
    const key = `${game.id}:${game.phase}:${game.turn}:${game.who}`;
    if (key !== turn) {
      turn = key; typed = 0; slip = false; field.value = '';
      if (mine()) { sound('ready'); // Whoever is just saying something finishes that first.
        if (!get('talk-text')?.value) field.focus({ preventScroll:true }); }
    }
    if (game.phase === 'done' && paid !== game.id) { paid = game.id; sound('done'); done(); if (game.players[game.me].letters) reward(game.id, game.players[game.me].letters, game.seconds); }
    draw(); return true;
  }
  // An accent no key has is typed as the plain letter.
  const plain = char => char.normalize('NFD').replace(/\p{M}/gu, ''), same = (a, b) => a === b || plain(a) === plain(b);
  // Only the right letter moves on, so nobody can leave a mess for the next one. Some keyboards compose whole words:
  // those are read as they grow, and the field is left alone until they are done.
  function read(composing) {
    if (!mine()) { if (!composing) field.value = ''; return; } const text = target(), value = field.value, before = typed; let at = 0; while (at < value.length && at < text.length && same(value[at], text[at])) at++;
    typed = Math.max(typed, at); slip = !composing && value.length > at; if (!composing) field.value = text.slice(0, typed); sound(slip ? 'error' : typed > before ? 'key' : ''); draw();
    if (typed >= text.length) tell();
  }
  field?.addEventListener('input', event => read(event.isComposing));
  field?.addEventListener('compositionend', () => read(false));
  // Enter is for a word to the others, on turn or not.
  field?.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); event.stopPropagation(); get('talk-text')?.focus(); } });
  for (const change of ['focus', 'blur']) field?.addEventListener(change, () => draw());
  field?.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); field.blur(); } });
  panel?.addEventListener('click', event => {
    const act = event.target.closest('[data-relay-act]')?.dataset.relayAct;
    if (act === 'quit') left = game?.id;
    if (act === 'close') { closed = game?.id; panel.hidden = true; send('quit'); } else if (act === 'solo') { left = game?.id; solo(); } else if (act === 'again') { closed = game?.id; again(); } else if (act) send(act); else if (mine()) field.focus({ preventScroll:true });
  });
  // Keys pressed while a game runs belong to it: typing on after one's turn must not walk anyone away from the table.
  function key(event) { if (panel?.hidden !== false || game?.phase !== 'play' || event.key === 'Enter' || event.key === 'Escape') return false; if (mine() && event.key.length === 1) field.focus({ preventScroll:true }); return true; }
  return { paint, key, resume() { if (panel?.hidden === false && game?.phase === 'play' && game.me !== null) field.focus({ preventScroll:true }); }, get shown() { return Boolean(panel && !panel.hidden); }, reset() { turn = ''; drawn = {}; } };
}
