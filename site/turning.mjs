// How a book moves: its cover swings open and shut, a page goes over, and it comes to the hand from its place on the shelf.
// The page underneath is already in its new state, so nothing has to wait. What moves is a copy, thrown away when it lands.
const still = () => typeof document === 'undefined' || !document.body?.animate || document.hidden || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.45,.05,.25,1)';
let landing = null;
export const land = () => { const done = landing; landing = null; done?.(); };

const make = (name, parent, box) => { const node = document.createElement('div'); node.className = name; if (box) Object.assign(node.style, { left:`${box.left}px`, top:`${box.top}px`, width:`${box.width}px`, height:`${box.height}px` }); parent.append(node); return node; };
const rect = node => { const { left, top, width, height } = node.getBoundingClientRect(); return { left, top, width, height }; };
// A copy of something on the page, with where it stood and how far it was scrolled.
export function copy(node) {
  if (still() || !node?.getClientRects().length) return null;
  const twin = node.cloneNode(true); for (const one of [twin, ...twin.querySelectorAll('[id]')]) one.removeAttribute('id');
  twin.classList.remove('turned'); return { twin, box:rect(node), scroll:node.scrollTop };
}
function face(name, parent, box, kept) {
  const node = make(`turn-face ${name}`, parent);
  for (const { twin:one, box:was, scroll } of [kept].flat().filter(Boolean)) { const twin = one.cloneNode(true); Object.assign(twin.style, { position:'absolute', left:`${was.left - box.left}px`, top:`${was.top - box.top}px`, width:`${was.width}px`, height:`${was.height}px`, maxHeight:'none', margin:'0' }); node.append(twin); twin.scrollTop = scroll; }
  make('turn-shade', node); return node;
}
function fly(stage, moves, time, after) {
  const running = moves.filter(([node]) => node).map(([node, frames, options]) => node.animate(frames, { duration:time, easing:EASE, fill:'both', ...options }));
  const done = () => { for (const one of running) one.cancel(); stage.remove(); after?.(); };
  land(); landing = done; Promise.all(running.map(one => one.finished)).then(() => { if (landing === done) land(); }, () => {});
}
const shades = node => [...node.querySelectorAll('.turn-shade')].map(one => [one, { opacity:[0, .4, 0] }, { easing:'linear' }]);

// The cover between where it lies shut and the open book. `left` and `right` are copies of the open pages.
export function swing(panel, cover, shut, open, left, right, opening, fixed = []) {
  if (still() || !cover || !shut || !open) return;
  const pages = right ? 2 : 1, half = { left:open.left + (pages === 2 ? open.width / 2 : 0), top:open.top, width:open.width / pages, height:open.height };
  const stage = make('turn-stage', document.body), book = make('turn-book', stage, half);
  face('turn-right', book, half, [right || left, ...fixed]);
  const leaf = make('turn-leaf', book);
  const front = face('turn-cover', leaf, half);
  face('turn-left turn-back', leaf, { ...half, left:open.left }, right ? [left, ...fixed] : null);
  Object.assign(cover.twin.style, { width:`${shut.width}px`, height:`${shut.height}px`, transform:`scale(${half.width / shut.width},${half.height / shut.height})`, transformOrigin:'0 0' }); front.prepend(cover.twin);
  const small = `translate(${shut.left - half.left}px,${shut.top - half.top}px) scale(${shut.width / half.width},${shut.height / half.height})`, order = frames => opening ? frames : frames.reverse();
  fly(stage, [
    [book, { transform:order([small, 'none']) }], [leaf, { transform:order(['rotateY(0deg)', 'rotateY(-180deg)']) }],
    // The rest of the book, its signs and edges, comes in as the cover lands and goes as it lifts.
    [panel, { opacity:[0, 0, 1, 1], offset:[0, .68, .84, 1] }, { easing:'linear' }],
    [stage, { opacity:[1, 1, 0], offset:[0, .86, 1] }, { easing:'linear' }], ...shades(leaf),
  ], opening ? 680 : 520);
}
// One leaf goes over. `was` are the pages before, `now` after; each is [left] or [left, right].
export function turn(panel, fixed, was, now, forward) {
  if (still() || !was[0] || !now[0]) return;
  const whole = rect(panel), two = Boolean(was[1] && now[1]), width = whole.width / (two ? 2 : 1), height = whole.height;
  const at = side => ({ left:whole.left + side * width, top:whole.top, width, height }), stage = make('turn-stage', document.body);
  // On one page the leaf hangs from the left edge; on two it goes between the halves.
  const lie = (side, kept) => face(side ? 'turn-right' : 'turn-left', make('turn-book', stage, at(side)), at(side), [kept, ...fixed]);
  if (two) lie(forward ? 0 : 1, was[forward ? 0 : 1]); else if (!forward) lie(0, was[0]);
  const leaf = make('turn-leaf', make('turn-book', stage, at(two ? 1 : 0)));
  face(two ? 'turn-right' : 'turn-left', leaf, at(two ? 1 : 0), [two ? (forward ? was[1] : now[1]) : (forward ? was[0] : now[0]), ...fixed]);
  face('turn-left turn-back', leaf, at(0), two ? [forward ? now[0] : was[0], ...fixed] : null);
  fly(stage, [[leaf, { transform:forward ? ['rotateY(0deg)', 'rotateY(-180deg)'] : ['rotateY(-180deg)', 'rotateY(0deg)'] }], ...shades(leaf)], 460);
}
// From its place on the shelf to the hand.
export function arrive(node, from) {
  if (still() || !node || !from) return;
  const to = rect(node); if (!to.width) return;
  node.animate({ transform:[`translate(${from.left - to.left}px,${from.top - to.top}px) scale(${from.width / to.width},${from.height / to.height})`, 'none'], transformOrigin:['0 0', '0 0'] }, { duration:420, easing:EASE });
}
export const place = node => still() || !node ? null : rect(node);
