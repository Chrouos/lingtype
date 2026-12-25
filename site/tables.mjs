// The game tables: a window with one's games, the tables that wait for somebody, and the board itself.
// The server knows whose turn it is and checks every move (tables.py); against somebody of the town the game is on this page alone.
import { GAMES, replay } from './boards.mjs';
import { board, disc, piece, say as spoken } from './boardview.mjs';
import { escapeHtml } from './data.mjs';
import { faceHtml } from './faces.mjs';
import { LANGUAGES } from './moment.mjs';
import { picture } from './pixels.mjs';
import { RIVALS, ponder, think } from './rivals.mjs';
import { folk } from './village.mjs';

const AWAY = 60, DAY = 86400, SOLO = 'lingtype-solo', SEATED = 'lingtype-tables', KINDS = Object.keys(GAMES), LINK = /^table-([a-z0-9]{8})$/;
// What can be said at a table. It is said in English, and what it means stands under it.
export const PHRASES = { hello:'Nice to meet you!', turn:'Your move.', nice:'Nice move!', think:'Let me think.', oops:'Oops!', later:"Let's finish this later.", good:'Good game!' };
export const tableOf = hash => LINK.exec(hash)?.[1] || null;
// A game against somebody of the town is kept until it is over, so it has to be one that can be gone on with.
export function validSolo(value) {
  if (!value || !KINDS.includes(value.kind) || !Object.hasOwn(RIVALS, value.level) || ![0, 1].includes(value.side) || !Array.isArray(value.moves) || value.moves.length > 9000) return false;
  try { replay(value.kind, value.moves); return true; } catch { return false; }
}

export function createTables({ get, t, language, visitor, name, storage, ask, atmosphere, copy, notice = () => true, changed = () => {}, across = () => null, laidOut = () => {} }) {
  const box = get('tables-dialog'), body = get('tables-body'), call = get('tables-call'), able = typeof box?.show === 'function';
  // `at` is what the window shows: the list, the table one sits at in the pavilion, a table by its code, or the game against somebody of the town.
  // `desk` is the game of that table in the pavilion, and `mat` the code of what lies on it, for those about to see and to join.
  let desk = null, mat = '', townsman = false, lay = '';
  let at = 'list', lists = { mine:[], open:[], playing:[] }, known = false, table = null, solo = readSolo(), kind = 'gomoku', sent = null, lost = false, problem = '', chosen = null, ghost = null, rising = null, thinking = 0, timer = null, busy = null, doing = '', from = null, drawn = '', heard = '', ends = '';
  let shown = 0;
  const told = new Set(), phases = new Map(), hidden = new Set();
  const say = (key, values) => escapeHtml(t(key, values)), index = () => Math.max(0, LANGUAGES.indexOf(language())), rival = level => folk[RIVALS[level].folk].name[index()];
  function readSolo() { try { const saved = JSON.parse(storage?.getItem(SOLO)); return validSolo(saved) ? saved : null; } catch { return null; } }
  function keepSolo() { try { if (solo && !replay(solo.kind, solo.moves).over) storage?.setItem(SOLO, JSON.stringify({ kind:solo.kind, level:solo.level, side:solo.side, moves:solo.moves })); else storage?.removeItem(SOLO); } catch { /* storage is off; the game goes on as long as the page is open */ } }

  const unfinished = () => solo && !replay(solo.kind, solo.moves).over;
  // Only one game against the town is kept, so a new one is not begun over it without asking.
  const mayBegin = async () => !unfinished() || solo.moves.length < 2 || ask(t('table.replaceAsk', { name:rival(solo.level) }), t('table.new'));
  // What lies on the table before the reader, and how far it is.
  function lies() {
    if (!desk) return ''; const one = table?.code === mat ? table : lists.mine.find(one => one.code === mat);
    return mat && one?.phase !== 'done' ? `${mat}:${one?.phase || 'open'}` : townsman && unfinished() && solo.kind === desk ? 'town' : '';
  }
  // Back at the table where one's own game goes on, across from whoever it is with: it lies there again.
  function resume() { const foe = desk && !mat && across(); if (foe?.code && lists.mine.some(one => one.code === foe.code && one.phase === 'play')) mat = foe.code; }
  const listing = () => at === 'list' || at === 'desk', base = () => desk ? 'desk' : 'list', picked = () => at === 'desk' ? desk : kind;
  // Whoever has no table need not ask the server about them at every arrival in the world.
  function seated(on) { try { if (on) storage?.setItem(SEATED, '1'); else storage?.removeItem(SEATED); } catch { /* storage is off; it holds for this page */ } }
  function wasSeated() { try { return Boolean(storage?.getItem(SEATED)); } catch { return false; } }

  // ---- the server
  // The answer, or the status that says why there is none; null when nobody answered at all.
  async function post(action, more = {}) {
    try { const response = await fetch(`/api/tables/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor, ...more }) }); return response.ok ? await response.json() : { status:response.status }; } catch { return null; }
  }
  const mine = () => table?.me ?? null, waiting = () => lists.mine.find(one => one.phase === 'open'), turns = () => lists.mine.filter(one => one.phase === 'play' && one.turn === one.me);
  // News comes by two ways, the answer to what was done and the next look, and the older one of them is no news.
  function take(next) {
    if (!next?.code || at !== next.code || table?.code === next.code && next.news < table.news) return; const was = table; table = next; if (next.me !== null) { seated(true); if (next.game === desk && next.phase !== 'done' && !(next.phase === 'open' && next.listed === false)) mat = next.code; }
    if (sent && (next.version !== sent.version || next.round !== sent.round)) sent = null;
    if (!was || was.code !== next.code || was.round !== next.round || was.version !== next.version) { chosen = ghost = rising = null; problem = ''; }
    if (was?.code === next.code) for (const [who, one] of next.words.entries()) if (one && who !== next.me && one[1] !== was.words[who]?.[1] && atmosphere.aloud()) atmosphere.hear(PHRASES[one[0]] || '');
  }
  async function look() {
    if (busy === at || listing() || at === 'solo') return; const code = busy = at;
    try {
      const answer = sent ? await post('move', { code, version:sent.version, move:sent.move }) : await post('look', { code, news:table?.code === code ? table.news : 0 });
      if (at !== code) return; lost = answer === null || answer.status === 429 || answer.status >= 500;
      if (answer?.same) Object.assign(table, answer); else if (answer?.status === 404) { lists.mine = lists.mine.filter(one => one.code !== code); show(base()); problem = 'table.gone'; } else if (answer?.status && !lost) { sent = null; problem = 'table.sorry'; } else if (answer) take(answer);
    } finally { if (busy === code) busy = null; } paint(); soon();
  }
  async function glance() {
    clearTimeout(timer); if (!able) return; const answer = await post('list'); if (listing()) lost = answer === null;
    if (answer?.mine) { lists = answer; known = true; if (mat && table?.code !== mat && !lists.mine.some(one => one.code === mat && one.phase !== 'done')) mat = ''; seated(lists.mine.length); for (const one of lists.mine) if (arrived(one)) phases.set(one.code, one.phase); remind(); }
    paint(); soon(); if (turns().length !== shown) { shown = turns().length; changed(); }
  }
  // Somebody has sat down at a table that waited. Where it cannot be told now, such as over a book, it is told later.
  function arrived(one) {
    if (phases.get(one.code) !== 'open' || one.phase !== 'play' || at === one.code) return true;
    if (!(at === 'solo' && box.open)) { if (!notice(t('table.came', { name:against(one) }))) return false; if (!one.moves) told.add(`${one.code}:${one.version}`); } atmosphere.chime('sentence'); return true;
  }
  // Said once for each turn, and only where it disturbs nobody; the label over the table in the yard stays.
  function remind() {
    const fresh = turns().filter(one => !told.has(`${one.code}:${one.version}`) && !(box?.open && at === one.code)); if (!fresh.length) return;
    if (box?.open || notice(fresh.length === 1 ? t(fresh[0].moves ? 'table.turnWith' : 'table.came', { name:against(fresh[0]), game:t(`table.${fresh[0].game}`) }) : t('table.turnMany', { n:fresh.length }))) for (const one of fresh) told.add(`${one.code}:${one.version}`);
  }
  function soon() {
    clearTimeout(timer); if (!able || globalThis.document?.hidden) return;
    const open = box.open && !listing() && at !== 'solo', other = open && mine() !== null ? table.away?.[mine() ^ 1] < AWAY : true;
    const wait = open ? !table ? 2500 : lost ? 2000 : sent ? 50 : table.phase === 'play' ? !other ? 6000 : table.turn === mine() ? 3000 : 1500 : table.phase === 'open' ? 2500 : 4000 : box.open ? listing() ? 5000 : waiting() ? 4000 : 0 : lists.mine.some(one => one.phase !== 'done') ? 10000 : 0;
    if (wait) timer = setTimeout(open ? look : glance, wait);
  }
  // Whatever is done is told to the server with the state it was done to; if that has changed meanwhile, nothing happens and the new one is shown.
  async function act(action, more = {}) {
    if (doing === action && action !== 'say') return null; const code = at; doing = action; let answer; try { answer = await post(action, { code, version:table?.version || 0, ...more }); } finally { doing = ''; } if (at !== code) return answer; lost = answer === null;
    if (answer?.left === true) { if (code === mat) mat = ''; show(base()); return answer; } if (answer?.status) problem = answer.status === 404 ? 'table.gone' : answer.status === 429 ? 'talk.fast' : action === 'join' ? answer.status === 409 ? 'table.taken' : 'table.sorry' : action === 'draw' ? 'table.asked' : 'table.sorry'; else if (answer) { take(answer); problem = answer.stale ? 'table.stale' : ''; }
    if (action === 'join' && answer?.status === 409) { table = null; const kept = problem; await look(); problem = kept; } paint(); soon(); return answer;
  }

  // ---- what is on the board, in the same words for both kinds of game
  const nameAt = (one, who) => hidden.has(`${one.code}:${who}`) ? '—' : one.names[who];
  const against = one => { const other = one.me === null ? 0 : one.me ^ 1; return nameAt(one, other) || ''; };
  let last = { key:'', game:null };
  function played(which, moves) { const key = `${which}:${moves.join(' ')}`; if (last.key !== key) last = { key, game:replay(which, moves) }; return last.game; }
  function scene() {
    if (at === 'solo') { const game = played(solo.kind, solo.moves); return { kind:solo.kind, moves:solo.moves, game, side:solo.side, on:!game.over, over:game.over, who:[0, 1].map(side => side === solo.side ? { mine:true, name:t('world.me') } : { name:rival(solo.level), face:faceHtml(RIVALS[solo.level].look), town:true, word:solo.word }) }; }
    const ahead = sent && table.version === sent.version && table.round === sent.round, moves = ahead ? [...table.moves, sent.move] : table.moves, game = played(table.game, moves), { result, me } = table;
    return { kind:table.game, moves, game, side:me === null ? null : me ^ table.first, on:table.phase === 'play' && !game.over, over:table.phase === 'done' ? { ...game.over, winner:result.winner === null ? null : result.winner ^ table.first, why:result.why } : null,
      who:[0, 1].map(side => { const who = side ^ table.first, one = table.players[who]; return one ? { id:one.id, hidden:hidden.has(`${table.code}:${who}`), mine:who === me, name:who === me ? t('world.me') : hidden.has(`${table.code}:${who}`) ? '—' : one.name, left:one.left, gone:one.left || table.phase === 'play' && table.away[who] >= AWAY, word:!hidden.has(`${table.code}:${who}`) && table.words[who]?.[0] } : null; }) };
  }
  const myTurn = now => now.on && now.side !== null && now.game.turn === now.side;
  function begin(which, level, side = Math.random() < .5 ? 0 : 1, moves = []) { solo = { kind:which, level, side, moves, word:moves.length ? null : 'hello' }; show('solo'); keepSolo(); reply(); }
  // The one of the town thinks, but never so long that the page stands still, nor so short that nobody sees it.
  async function reply() {
    const mark = ++thinking, game = solo && replay(solo.kind, solo.moves); if (!game || game.over || game.turn === solo.side) return; const playing = solo;
    const stop = () => mark !== thinking || solo !== playing, [move] = await Promise.all([ponder(think(solo.kind, game, solo.level), { stop }), new Promise(resolve => setTimeout(resolve, 700))]);
    if (stop() || !move) return; solo.moves = [...solo.moves, move]; const after = replay(solo.kind, solo.moves); solo.word = after.over ? 'good' : solo.moves.length > 2 ? null : solo.word; keepSolo(); atmosphere.chime('key'); paint();
    // Passed over: it goes on by itself.
    if (!after.over && after.turn !== solo.side) reply();
  }
  function play(move) {
    chosen = ghost = rising = null; atmosphere.chime('key');
    if (at === 'solo') { solo.moves = [...solo.moves, move]; solo.word = replay(solo.kind, solo.moves).over ? 'good' : null; keepSolo(); paint(); return reply(); }
    // Shown at once; the server has the last word. What could not be sent is sent again with the next look.
    sent = { version:table.version, round:table.round, move }; paint(); look();
  }
  // One cell pressed. `sure` is a mouse or a key; a finger on small cells is shown first where it would go.
  function press(cell, sure) {
    const now = scene(); if (!myTurn(now) || sent) return; const { game } = now, move = game.name(cell);
    if (now.kind !== 'chess') { if (!game.legal().includes(move)) return; if (sure || ghost === cell) return play(move); ghost = cell; return paint(); }
    const own = game.cells[cell] !== '.' && (game.cells[cell] === game.cells[cell].toUpperCase()) === (now.side === 0);
    if (own) { chosen = chosen === cell ? null : cell; rising = null; return paint(); } if (chosen === null) return;
    const ways = game.legal().filter(one => one.startsWith(game.name(chosen) + move)); if (!ways.length) { chosen = null; return paint(); }
    if (ways.length > 1) { rising = game.name(chosen) + move; paint(); return void body.querySelector('[data-rise]')?.focus(); } play(ways[0]);
  }

  // ---- the window
  const button = (data, label, main = false, more = '') => `<button type="button" class="btn${main ? ' primary' : ''}" ${data}${more}>${escapeHtml(label)}</button>`;
  const head = (title, back) => `<div class="tables-head">${back ? `<button type="button" class="btn" data-go="${at === 'desk' ? 'list' : base()}">◀ ${say(at === 'desk' || !desk ? 'table.all' : `pavilion.${desk}`)}</button>` : ''}<h2 id="tables-title" tabindex="-1">${title}</h2><button type="button" class="btn tables-close" data-close aria-label="${say('share.close')}">✕</button></div>`;
  function outcome(one, winner, why) { return winner === undefined ? '' : t(why === 'late' ? 'table.end.late' : why === 'away' ? 'table.end.away' : winner === null ? 'table.drawn' : winner === one ? 'table.won' : 'table.lostGame'); }
  function row(one) {
    const state = one.phase === 'open' ? t('table.waiting') : one.phase === 'done' ? outcome(one.me, one.result.winner, one.result.why) : one.turn === one.me ? t('table.yours') : t('table.theirs'), soonOver = one.phase === 'play' && one.left < DAY;
    return `<li><button type="button" class="tables-row${one.phase === 'play' && one.turn === one.me ? ' mine' : ''}" data-go="${one.code}">${picture(one.game)}<span><b>${one.phase === 'open' ? say(`table.${one.game}`) : say('table.with', { name:against(one) })}</b><small>${say(`table.${one.game}`)}${one.phase === 'play' && one.here[one.me ^ 1] ? ` · ${say('table.here')}` : ''}${soonOver ? ` · ${say('table.hours', { n:Math.max(1, Math.ceil(one.left / 3600)) })}` : ''}</small></span><em>${escapeHtml(state)}</em></button></li>`;
  }
  const guest = (one, watch) => `<li><button type="button" class="tables-row" data-${watch ? 'go' : 'join'}="${one.code}">${picture(one.game)}<span><b>${escapeHtml(one.names.map((_, who) => nameAt(one, who)).join(' · '))}</b><small>${say(`table.${one.game}`)}${watch ? ` · ${say('table.moves', { n:one.moves })}` : one.here[0] ? ` · ${say('table.here')}` : ''}</small></span><em>${say(watch ? 'table.watch' : 'table.join')}</em></button></li>`;
  const rivals = () => `<div class="tables-acts">${Object.keys(RIVALS).map(level => `<button type="button" class="btn primary tables-rival" data-rival="${level}">${faceHtml(RIVALS[level].look)}<span>${escapeHtml(rival(level))}<small>${say(`table.${level}`)}</small></span></button>`).join('')}</div>`;
  const alone = () => `<li><button type="button" class="tables-row" data-go="solo">${picture(solo.kind)}<span><b>${say('table.with', { name:rival(solo.level) })}</b><small>${say(`table.${solo.kind}`)} · ${say('table.town')}</small></span><em>${say('table.goOn')}</em></button></li>`;
  // The table one has sat down at: whoever sits across comes first, then what was begun, then somebody new.
  function deskHtml() {
    const foe = across(), own = lists.mine.filter(one => one.game === desk && one.phase !== 'done' && one.code !== foe?.code), left = unfinished() && solo.kind === desk;
    return `${head(say(`table.${desk}`), true)}<div class="tables-desk"><p>${say(`table.rules.${desk}`)}</p>
      ${foe?.code ? `<section><p><b>${say(foe.phase === 'open' ? 'table.waits' : 'pavilion.busy', { name:foe.name })}</b></p>${foe.phase === 'open' ? button(`data-join="${foe.code}"`, t('table.sit'), true) : button(`data-go="${foe.code}"`, t('table.watch'))}</section>` : ''}
      ${own.length || left ? `<section><h3>${say('table.mine')}</h3><ul>${own.map(row).join('')}${left ? alone() : ''}</ul></section>` : ''}
      <section><h3>${say('table.now')}</h3>${rivals()}</section><section><h3>${say('table.people')}</h3><div class="tables-acts">${button('data-open="true"', t('table.open'))}</div></section></div>
      <p class="tables-state" role="status">${problem ? say(problem) : known && lost ? say('relay.lost') : ''}</p>`;
  }
  function listHtml() {
    const own = [...lists.mine].sort((a, b) => Number(b.phase === 'play' && b.turn === b.me) - Number(a.phase === 'play' && a.turn === a.me) || Number(a.phase === 'done') - Number(b.phase === 'done')), left = unfinished();
    return `${head(say('table.title'))}<div class="tables-list"><section class="tables-new"><h3>${say('table.new')}</h3><div class="tables-kinds" role="group" aria-label="${say('table.kind')}">${KINDS.map(one => `<button type="button" data-pick="${one}" aria-pressed="${kind === one}">${picture(one)}<b>${say(`table.${one}`)}</b></button>`).join('')}</div><p>${say(`table.rules.${kind}`)}</p>
      <h4>${say('table.now')}</h4>${rivals()}
      <h4>${say('table.people')}</h4><div class="tables-acts">${button('data-open="true"', t('table.open'))}${button('data-open="false"', t('table.friend'))}</div></section>
      <div>${own.length || left ? `<section><h3>${say('table.mine')}</h3><ul>${own.map(row).join('')}${left ? alone() : ''}</ul></section>` : ''}<section><h3>${say('table.waitingFor')}</h3>${lists.open.length ? `<ul>${lists.open.map(one => guest(one)).join('')}</ul>` : `<p>${say(known ? 'table.nobody' : lost ? 'relay.lost' : 'table.looking')}</p>`}</section>${lists.playing.length ? `<section><h3>${say('table.running')}</h3><ul>${lists.playing.map(one => guest(one, true)).join('')}</ul></section>` : ''}</div></div>
      <p class="tables-state" role="status">${problem ? say(problem) : known && lost ? say('relay.lost') : ''}</p>`;
  }
  function player(now, side) {
    const one = now.who[side], { game } = now, turn = now.on && game.turn === side, count = now.kind === 'reversi' ? game.count()[side] : null; if (!one) return '';
    return `<div class="tables-player${turn ? ' turn' : ''}">${one.face || ''}<span class="tables-side" title="${say(`table.side.${now.kind}.${side}`)}">${now.kind === 'chess' ? piece(side ? 'k' : 'K') : disc(side)}</span><p><b>${escapeHtml(one.name)}</b><small>${[t(`table.side.${now.kind}.${side}`), one.town ? t('table.town') : '', one.gone ? t('table.awayNow') : ''].filter(Boolean).map(escapeHtml).join(' · ')}</small></p>${count === null ? '' : `<strong>${count}</strong>`}${one.word ? `<q class="tables-word"><span lang="en">${escapeHtml(PHRASES[one.word])}</span><small>${say(`table.word.${one.word}`)}</small></q>` : ''}</div>`;
  }
  function stateText(now) {
    const { game, kind:which, who, side } = now, moves = now.moves.length, mover = moves && replay(which, now.moves.slice(0, -1)).turn, parts = [];
    if (lost && at !== 'solo') return t('relay.lost');
    if (moves) parts.push(t('table.lastMove', { name:who[mover]?.name || '—', move:spoken(t, which, game, now.moves.at(-1)) }));
    if (now.over) { parts.length = 0; parts.push(now.over.winner === null || side === null ? now.over.winner === null ? '' : t('table.winner', { name:who[now.over.winner]?.name || '—' }) : t(now.over.winner === side ? 'table.won' : 'table.lostGame'), t(`table.end.${now.over.why}`)); return parts.filter(Boolean).join(' '); }
    if (game.passed) parts.push(t('table.passed', { name:who[game.turn ^ 1]?.name || '—' }));
    if (which === 'chess' && game.check()) parts.push(t('table.check'));
    parts.push(myTurn(now) ? sent ? t('table.sending') : t('table.yoursNow') : t('table.waitFor', { name:who[game.turn]?.name || '—' })); return parts.join(' ');
  }
  // The window in parts, each painted only when it says something new: a press on a button is not lost to news of something else.
  function parts() {
    if (at === 'list') return { all:listHtml() }; if (at === 'desk') return { all:deskHtml() };
    if (!table && at !== 'solo') return { all:`${head(say('table.title'), true)}<p class="tables-state" role="status">${say(lost ? 'relay.lost' : 'table.looking')}</p>` };
    if (at !== 'solo' && table.phase === 'open') return { all:waitHtml() };
    const now = scene(), me = now.side, top = me === null ? 1 : me ^ 1, foe = now.who[top], acts = [], more = [], quit = at !== 'solo' && me !== null;
    if (rising) acts.push(`<p>${say('table.rise')}</p><div class="tables-rise">${['q', 'r', 'b', 'n'].map(mark => `<button type="button" class="btn" data-rise="${mark}" aria-label="${say(`table.piece.${mark}`)}">${piece(me ? mark : mark.toUpperCase())}</button>`).join('')}</div>`);
    if (ghost !== null) acts.push(button('data-sure', t('table.put', { cell:now.game.name(ghost).toUpperCase() }), true));
    if (at === 'solo') { const one = waiting(), came = lists.mine.find(other => other.phase === 'play' && other.moves === 0 && other.here[other.me ^ 1]); if (came) acts.push(`<p>${say('table.came', { name:against(came) })}</p>${button(`data-go="${came.code}"`, t('table.goThere'), true)}`); else if (one) acts.push(`<p>${say('table.stillWaiting')}</p>${button(`data-go="${one.code}"`, t('table.look'))}`); }
    if (quit && table.offer !== null && now.on) acts.push(table.offer === mine() ? `<p>${say('table.offered')}</p>` : `<p>${say('table.offers', { name:foe.name })}</p>${button('data-act="draw"', t('table.accept'), true)}${button('data-act="refuse"', t('table.refuse'))}`);
    if (quit && now.on && !myTurn(now) && !sent && table.away[mine() ^ 1] >= AWAY) acts.push(`<p>${say('table.leftAlone', { name:foe.name })}</p>${button('data-keep', t('table.keep'), true)}${button('data-takeover', t('table.takeover', { name:rival('medium') }))}${button('data-end', t('table.finish'))}`);
    if (now.over) {
      if (at === 'solo') acts.push(button('data-again', t('table.again'), true));
      else if (me !== null && !foe?.left) acts.push(table.again === mine() ? `<p>${say('table.askedAgain', { name:foe.name })}</p>` : `${table.again === null ? '' : `<p>${say('table.wantsAgain', { name:foe.name })}</p>`}${button('data-act="rematch"', t('table.again'), true)}`);
      if (quit) acts.push(button('data-act="leave"', t('table.leave')));
    }
    if (now.on && me !== null) { if (quit && now.game.claim && myTurn(now)) more.push(button('data-act="claim"', t(`table.claim.${now.game.claim}`))); if (quit && table.offer === null) more.push(button('data-act="draw"', t('table.draw'))); more.push(button('data-resign', t(at === 'solo' ? 'table.giveUp' : 'table.resign'))); }
    if (at !== 'solo') for (const one of now.who) if (one && !one.mine && !one.hidden) more.push(button(`data-report="${one.id}"`, me === null ? `${t('table.report')}（${one.name}）` : t('table.report')));
    return { head:head(say(`table.${now.kind}`), true), top:player(now, top), foot:player(now, top ^ 1), state:escapeHtml([problem && t(problem), stateText(now)].filter(Boolean).join(' ')), ask:acts.join(''), words:quit ? wordsHtml() : '', more:more.join(''),
      note:`${at !== 'solo' && table.watching ? `<p>${say('table.watching', { n:table.watching })}</p>` : ''}${quit && now.on ? `<p>${say('table.days')}</p>` : ''}${me === null ? `<p>${say('table.looksOn')}</p>` : ''}` };
  }
  const FRAME = '<div data-part="head"></div><div class="tables-game"><div data-part="top"></div><div class="tables-board"></div><div data-part="foot"></div><p class="tables-state" data-part="state" role="status"></p><div class="tables-ask" data-part="ask"></div><div data-part="words"></div><div class="tables-more" data-part="more"></div><div class="tables-note" data-part="note"></div></div>';
  const wordsHtml = () => `<details class="tables-words"${wide() ? ' open' : ''}><summary>${say('table.say')}</summary><div>${Object.keys(PHRASES).map(word => `<button type="button" class="btn" data-word="${word}"><span lang="en">${escapeHtml(PHRASES[word])}</span><small>${say(`table.word.${word}`)}</small></button>`).join('')}</div></details>`;
  const wide = () => globalThis.innerWidth > 820;
  function waitHtml() {
    const own = mine() !== null, name = hidden.has(`${table.code}:0`) ? '—' : table.players[0]?.name;
    return `${head(say(`table.${table.game}`), true)}<div class="tables-wait">${picture(table.game)}<p><b>${say(own ? table.listed ? 'table.waitOpen' : 'table.waitFriend' : 'table.waits', { name })}</b></p>${own ? `<p>${say('table.waitNote')}</p><div class="tables-acts">${button('data-copy', t('table.copy'), !table.listed)}${button('data-meanwhile', t('table.meanwhile', { name:rival(unfinished() ? solo.level : 'easy') }), table.listed)}${button('data-act="leave"', t('table.putAway'))}</div>` : `<p>${say(`table.rules.${table.game}`)}</p><div class="tables-acts">${button('data-act="join"', t('table.sit'), true)}</div>`}</div><p class="tables-state" role="status">${problem ? say(problem) : lost ? say('relay.lost') : ''}</p>`;
  }
  const cells = board({ press, t });
  function put(node, html) {
    if (node.painted === html) return; const focus = document.activeElement, kept = node.contains(focus) && [...focus.attributes].find(one => one.name.startsWith('data-')); node.innerHTML = node.painted = html;
    // The focus stays on the same button, or goes to the head of the window if that is gone.
    if (kept) (node.querySelector(`[${kept.name}="${CSS.escape(kept.value)}"]`) || get('tables-title'))?.focus({ preventScroll:true });
  }
  function paint() {
    const mats = lies(); if (mats !== lay) { lay = mats; laidOut(); }
    if (call) { const n = turns().length; call.hidden = !n || box.open; if (n) call.innerHTML = `${picture('gomoku')}<span>${say('table.yourTurnN', { n })}</span>`; }
    if (!able || !box.open) return; const html = parts(), whole = 'all' in html; box.dataset.at = listing() ? at : whole ? 'wait' : 'board';
    if (whole) { drawn = ''; return put(body, html.all); }
    if (drawn !== at) { drawn = at; put(body, FRAME); body.painted = null; body.querySelector('.tables-board').replaceWith(cells.node); }
    for (const [name, text] of Object.entries(html)) put(body.querySelector(`[data-part="${name}"]`), text);
    const now = scene(); body.querySelector('.tables-game').dataset.kind = now.kind; cells.paint({ kind:now.kind, game:now.game, side:now.side, last:now.moves.at(-1), free:myTurn(now) && !sent, chosen, ghost }); tone(now);
  }
  // A small sound when it comes to be one's turn while the window is open, and another at the end.
  function tone(now) {
    const key = `${at}:${table?.round}:${now.moves.length}:${now.game.turn}`, end = now.over ? `${at}:${table?.round}:${now.over.why}:${now.moves.length}` : '';
    if (key !== heard) { if (heard.startsWith(`${at}:`) && myTurn(now) && at !== 'solo') atmosphere.chime('sentence'); heard = key; }
    if (end !== ends) { ends = end; if (end) atmosphere.chime(now.over.winner === now.side ? 'present' : 'run'); }
  }
  // The world waits behind the window, but the line to talk to those nearby stays in use.
  function still(on) { for (const node of [get('main-content'), get('world-things'), document.querySelector('header.bar')]) if (node) node.inert = on; }
  function show(next) { at = next; if (next !== table?.code) table = null; chosen = ghost = rising = sent = null; problem = ''; drawn = ''; lost = false; if (next !== 'solo') thinking++; else if (solo.kind === desk) townsman = true; paint(); soon(); if (box.open) { box.scrollTop = 0; get('tables-title')?.focus({ preventScroll:true }); } }
  function open(next = 'list') {
    if (!able) return; if (!box.open) { from = document.activeElement; still(true); box.show(); } show(next);
    if (next === 'solo') reply(); else if (!listing()) look(); glance();
  }
  async function seat(listed) {
    if (doing === 'open') return; doing = 'open'; const game = picked(), answer = await post('open', { game, listed, name:name(), seated:desk === game }); doing = '';
    // Put away before the answer came: the table waits all the same.
    if (answer?.code && !box.open) { seated(true); if (listed && game === desk) mat = answer.code; return glance(); }
    if (answer?.code) { at = answer.code; table = null; show(answer.code); take(answer); phases.set(answer.code, answer.phase); } else { lost = answer === null; problem = !answer ? 'relay.lost' : answer.status === 409 ? 'table.many' : 'table.sorry'; } paint(); glance();
  }

  // Whoever sits down with somebody at a table of the pavilion no longer waits there for somebody else.
  async function join(code) {
    const waits = desk && lists.mine.find(one => one.code === mat && one.phase === 'open' && one.code !== code); if (at !== code) show(code); const answer = await act('join', { name:name() });
    if (waits && answer?.phase === 'play' && answer.me === 1) await post('leave', { code:waits.code, version:waits.version }); return glance();
  }
  // The table in the pavilion the reader has sat down at, by its game, or none.
  function settle(which) { if (which === desk) return; desk = which; mat = ''; townsman = false; if (at === 'desk') at = base(); lay = lies(); }

  // The second half of a double click is only for the button the first half was on, not for what has come up in its place. A piece taken so stays taken.
  let first = null; const pressed = target => { const node = target.closest('button,summary'); return node ? [...node.attributes].find(one => one.name.startsWith('data-'))?.nodeValue ?? node.tagName : null; };
  body?.addEventListener('click', event => { const now = pressed(event.target); if (event.detail < 2) first = now; else if (now !== first || chosen !== null && event.target.closest('.cell')) { event.preventDefault(); event.stopPropagation(); } }, true);
  body?.addEventListener('click', async event => {
    const on = key => event.target.closest(`[data-${key}]`)?.dataset[key];
    if (on('close') !== undefined) return box.close();
    if (on('go')) { const next = on('go'); show(next); return listing() ? glance() : next === 'solo' ? reply() : look(); }
    if (on('pick')) { kind = on('pick'); return paint(); }
    if (on('rival')) { const level = on('rival'); const game = picked(); if (await mayBegin()) begin(game, level); return; }
    if (on('open')) return seat(on('open') === 'true');
    if (on('join')) return join(on('join'));
    if (on('rise')) { play(rising + on('rise')); if (!event.detail) cells.node.querySelector('[tabindex="0"]').focus({ preventScroll:true }); return; }
    if (on('sure') !== undefined) return ghost !== null && play(scene().game.name(ghost));
    if (on('word')) return act('say', { word:on('word') });
    if (on('meanwhile') !== undefined) return unfinished() ? (show('solo'), reply()) : begin(table.game, 'easy');
    if (on('copy') !== undefined) { const link = `${location.origin}/#table-${table.code}`; problem = ''; const done = await copy(link); if (!done) await ask(t('share.copyFail', { url:link }), t('ask.ok')); else notice(t('table.copied')); return; }
    if (on('keep') !== undefined) { show(base()); return glance(); }
    if (on('takeover') !== undefined) { if (!await mayBegin() || !table) return; const { game, moves, first } = table, side = mine() ^ first, answer = await act('end'); if (answer?.result?.why === 'away') begin(game, 'medium', side, moves); return glance(); }
    if (on('end') !== undefined) { if (await ask(t('table.finishAsk'), t('table.finish'))) act('end'); return; }
    if (on('resign') !== undefined) { if (!await ask(t(at === 'solo' ? 'table.giveUpAsk' : 'table.resignAsk'), t(at === 'solo' ? 'table.giveUp' : 'table.resign'))) return; // Given up is the game, not one state of it: a move that came meanwhile changes nothing.
      if (at !== 'solo') { const { round } = table, answer = await act('resign'); if (answer?.stale && answer.round === round && answer.phase === 'play') await act('resign'); return; } thinking++; solo = null; keepSolo(); return show(base()); }
    if (on('again') !== undefined) { const { over } = replay(solo.kind, solo.moves), first = solo.kind === 'gomoku' && over?.winner !== null && over ? over.winner ^ 1 : null; return begin(solo.kind, solo.level, first === null ? solo.side ^ 1 : solo.side === first ? 0 : 1); }
    if (on('report')) { const person = on('report'), who = table.players.findIndex(one => one.id === person); if (!await ask(t('table.reportAsk'), t('person.report'))) return; hidden.add(`${at}:${who}`); const answer = await post('report', { code:at, person }); problem = answer?.reported ? 'person.reported' : 'person.reportFail'; return paint(); }
    if (on('act')) { const what = on('act'); if (what === 'join') return join(at); await act(what, {}); if (what === 'leave') glance(); }
  });
  call?.addEventListener('click', () => { const own = turns(); open(own.length === 1 ? own[0].code : 'list'); });
  // Opened again before the news of the closing came, it stays as it is.
  box?.addEventListener('close', () => { if (box.open) return; still(false); thinking++; at = 'list'; table = sent = null; drawn = ''; if (from?.isConnected && document.activeElement === document.body) from.focus({ preventScroll:true }); paint(); glance(); });
  // Escape puts down the piece in hand first. It is taken before the page behind hears of it.
  if (able) document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !box.open || event.isComposing || event.keyCode === 229 || document.querySelector('dialog:modal') || event.target.id === 'talk-text') return;
    event.preventDefault(); event.stopImmediatePropagation(); if (chosen !== null || ghost !== null) { chosen = ghost = rising = null; paint(); } else box.close();
  }, true);
  if (able) document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else if (box.open && !listing() && at !== 'solo') look(); else if (box.open || known && lists.mine.length) glance(); });
  return { open, settle,
    // Who of the town sits across from the reader, for as long as their game lies there.
    get foe() { return desk && !mat && townsman && solo?.kind === desk && (unfinished() || at === 'solo' && box?.open) ? { name:rival(solo.level), look:RIVALS[solo.level].look, thinking:Boolean(unfinished()) && played(solo.kind, solo.moves).turn !== solo.side } : null; },
    get laid() { return lies().split(':')[0]; }, news() { const was = mat; resume(); if (mat !== was || box?.open && at === 'desk') paint(); }, own:code => lists.mine.some(one => one.code === code),
    // Sat down to play: with whoever waits across, or on with what lies there, or to choose. A table for a friend waits for that friend alone.
    sit(which) { settle(which); resume(); mat ||= lists.mine.find(one => one.game === which && one.phase === 'open' && one.listed !== false)?.code || ''; const foe = across(); if (foe?.quiet && foe.phase === 'open') hidden.add(`${foe.code}:0`); open(foe?.phase === 'open' ? foe.code : mat || (townsman && lies() ? 'solo' : 'desk')); },
    visit:code => open(code), arrive() { if (lists.mine.length || wasSeated()) glance(); }, remind, repaint() { drawn = ''; paint(); }, get waits() { return turns().length; }, label:() => turns().length ? t('table.yourTurnN', { n:turns().length }) : t('table.title') };
}
