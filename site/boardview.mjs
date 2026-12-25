// A board as cells to press: with a mouse, a finger, or the arrow keys, each with its name for whoever hears the page.
import { escapeHtml } from './data.mjs';

const svg = (width, rects) => `<svg class="pixels" viewBox="0 0 ${width} ${width}" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>`;
const dots = (rows, ink) => rows.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map(run => `<rect x="${run.index}" y="${y}" width="${run[0].length}" height="1" fill="${ink[run[1]]}"/>`));
// The dark disc shines, the light one has a ring on it: they differ by more than their colour.
const DARK = ['....ooooo....', '..ooffffFoo..', '.offhhfffffo.', '.ofhhfffffFo.', 'offhffffffFFo', 'offffffffffFo', 'offffffffffFo', 'offffffffffFo', 'offffffffffFo', '.offffffffFo.', '.offfffffFFo.', '..oofffFFoo..', '....ooooo....'];
const LIGHT = ['....ooooo....', '..ooffffFoo..', '.offfffffffo.', '.offfrrrffFo.', 'offfrfffrffFo', 'offrfffffrfFo', 'offrfffffrfFo', 'offrfffffrfFo', 'offfrfffrffFo', '.offfrrrffFo.', '.offfffffFFo.', '..oofffFFoo..', '....ooooo....'];
const DISCS = [svg(13, dots(DARK, { o:'#120e2a', f:'#372d5c', F:'#282045', h:'#9184c9' })), svg(13, dots(LIGHT, { o:'#3a2a20', f:'#fff8e6', F:'#dcc9a4', r:'#c79f6c' }))];
export const disc = side => DISCS[side];
const MEN = {
  p:['.............', '.............', '.....ooo.....', '....offfo....', '....offfo....', '....offfo....', '.....ofo.....', '....offfo....', '.....ofo.....', '....offfo....', '...offfffo...', '..obbbbbbbo..', '..ooooooooo..'],
  r:['.............', '..ooo.o.ooo..', '..ofoofoofo..', '..offfffffo..', '..offfffffo..', '...ooooooo...', '...offfffo...', '...offfffo...', '...offfffo...', '...offfffo...', '..offfffffo..', '..obbbbbbbo..', '..ooooooooo..'],
  n:['....oo.o.....', '...ofoofo....', '...offfffo...', '..offffffoo..', '.offoffffffo.', '.offfffffffo.', 'offffffofffo.', 'offfoooffffo.', '.ooo..offffo.', '.....offffo..', '...offffffo..', '..obbbbbbbo..', '..ooooooooo..'],
  b:['......o......', '.....ofo.....', '....offoo....', '...offoffo...', '...ofofffo...', '...offfffo...', '....offfo....', '...ooooooo...', '....offfo....', '....offfo....', '...offfffo...', '..obbbbbbbo..', '..ooooooooo..'],
  q:['......o......', '.o...ofo...o.', 'ofo..ofo..ofo', '.oo.offfo.oo.', '.ofoofffoofo.', '.offfffffffo.', '..offfffffo..', '..offfffffo..', '...ooooooo...', '...offfffo...', '..offfffffo..', '..obbbbbbbo..', '..ooooooooo..'],
  k:['.....ooo.....', '...ooofooo...', '...offfffo...', '...ooofooo...', '..oooofoooo..', '.offfofofffo.', '.offffoffffo.', '.offfffffffo.', '..offfffffo..', '..ooooooooo..', '..offfffffo..', '..obbbbbbbo..', '..ooooooooo..'],
};
// White is pale all over; Black is dark with a gold band round the foot.
const PIECES = Object.fromEntries(Object.entries(MEN).flatMap(([kind, rows]) => [[kind.toUpperCase(), svg(13, dots(rows, { o:'#3a2a20', f:'#fff8e6', b:'#e3cfa6' }))], [kind, svg(13, dots(rows, { o:'#0f0b22', f:'#4b3d78', b:'#ffcf5c' }))]]));
export const piece = mark => PIECES[mark];

const SIZE = { gomoku:15, reversi:8, chess:8 }, STARS = new Set([48, 52, 56, 108, 112, 116, 168, 172, 176]);
// The move in words: a cell, or which piece went from where to where.
export function say(t, kind, game, move) {
  if (kind !== 'chess') return move.toUpperCase(); const end = game.cells[(8 - Number(move[3])) * 8 + move.charCodeAt(2) - 97].toLowerCase();
  return t('table.went', { piece:t(`table.piece.${move[4] ? 'p' : end}`), from:move.slice(0, 2), to:move.slice(2, 4) }) + (move[4] ? ` = ${t(`table.piece.${move[4]}`)}` : '');
}
export function board({ press, t }) {
  const node = document.createElement?.('div') || {}; node.className = 'tables-board'; let kind = '', at = 0, finger = false, state = null, drawn = [];
  const order = place => state?.kind === 'chess' && state.side === 1 ? state.game.cells.length - 1 - place : place;
  function mark(cell) { const one = state.game.cells[cell]; return one === '.' ? '' : kind === 'chess' ? PIECES[one] : DISCS[Number(one === 'o')]; }
  function label(cell, went, legal) {
    const one = state.game.cells[cell], what = one === '.' ? t('table.empty') : kind === 'chess' ? `${t(`table.side.chess.${Number(one !== one.toUpperCase())}`)} ${t(`table.piece.${one.toLowerCase()}`)}` : t(`table.side.${kind}.${Number(one === 'o')}`);
    return [state.game.name(cell).toUpperCase(), what, went ? t('table.wentHere') : '', cell === state.chosen ? t('table.chosen') : '', legal ? t('table.canGo') : ''].filter(Boolean).join(', ');
  }
  function build() {
    const size = SIZE[kind]; node.dataset.kind = kind; node.style.setProperty('--n', size); node.setAttribute('role', 'group'); drawn = []; at = Math.min(at, size * size - 1);
    node.innerHTML = Array.from({ length:size * size }, (_, place) => `<button type="button" class="cell${place % size ? '' : ' left'}${place % size === size - 1 ? ' right' : ''}${place < size ? ' top' : ''}${place >= size * (size - 1) ? ' foot' : ''}${kind === 'gomoku' && STARS.has(place) ? ' star' : ''}${(place + Math.floor(place / size)) % 2 ? ' dark' : ''}" data-place="${place}" tabindex="-1"></button>`).join('');
  }
  function paint(next) {
    const other = next.kind !== kind || state && next.side !== state.side; state = next; kind = next.kind; if (other || !node.firstChild) { at = kind === 'gomoku' ? 112 : kind === 'chess' ? 52 : 19; build(); }
    const { game, last, free, chosen, ghost } = state, size = SIZE[kind], moves = free ? game.legal() : [];
    const went = new Set(last ? kind === 'chess' ? [last.slice(0, 2), last.slice(2, 4)] : [last] : []), goes = kind === 'chess' ? new Set(chosen === null ? [] : moves.filter(move => move.startsWith(game.name(chosen))).map(move => move.slice(2, 4))) : new Set(moves), won = new Set(game.over?.line || []), checked = kind === 'chess' && game.check() ? game.king() : -1;
    node.setAttribute('aria-label', t('table.boardOf', { game:t(`table.${kind}`) })); node.dataset.free = String(free);
    for (let place = 0; place < size * size; place++) {
      const cell = order(place), name = game.name(cell), legal = goes.has(name), hint = legal && kind !== 'gomoku', shown = ghost === cell ? DISCS[game.turn] : mark(cell), words = label(cell, went.has(name), hint);
      const look = [went.has(name) && 'went', hint && 'can', hint && game.cells[cell] !== '.' && 'take', cell === chosen && 'chosen', ghost === cell && 'ghost', won.has(cell) && 'won', cell === checked && 'checked'].filter(Boolean).join(' '), key = `${words}|${look}|${ghost === cell}`;
      if (drawn[place] === key) continue; const button = node.children[place], fresh = drawn[place] !== undefined && went.has(name) && !drawn[place].includes('went'); drawn[place] = key;
      button.innerHTML = shown + (place % size === 0 || place >= size * (size - 1) ? `<i aria-hidden="true">${place % size === 0 ? name.slice(1) : ''}${place >= size * (size - 1) ? `<b>${escapeHtml(name[0])}</b>` : ''}</i>` : ''); button.dataset.look = look; button.dataset.name = name; button.classList.toggle('fresh', fresh); button.setAttribute('aria-label', words);
    }
    for (const button of node.querySelectorAll('[tabindex="0"]')) button.tabIndex = -1; node.children[at].tabIndex = 0;
  }
  node.addEventListener?.('pointerdown', event => { finger = event.pointerType === 'touch'; });
  node.addEventListener?.('click', event => { const button = event.target.closest('[data-place]'); if (!button) return; move(Number(button.dataset.place), false); press(order(at), event.detail === 0 || !(finger || button.offsetWidth < 30) || kind !== 'gomoku'); });
  function move(next, focus = true) { node.children[at].tabIndex = -1; at = next; node.children[at].tabIndex = 0; if (focus) node.children[at].focus(); }
  node.addEventListener?.('keydown', event => {
    const size = SIZE[kind], x = at % size, y = Math.floor(at / size), to = { ArrowLeft:x ? at - 1 : at, ArrowRight:x < size - 1 ? at + 1 : at, ArrowUp:y ? at - size : at, ArrowDown:y < size - 1 ? at + size : at, Home:at - x, End:at - x + size - 1 }[event.key];
    if (to === undefined || event.ctrlKey || event.metaKey || event.altKey) return; event.preventDefault(); event.stopPropagation(); move(to);
  });
  return { node, paint };
}
