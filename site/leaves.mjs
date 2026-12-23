// A book in the hand: its cover first, then two pages at a time, or its contents. Each thing to do is where it would be in a book.
import { escapeHtml, passageParts } from './data.mjs';
import { readingChapters } from './reading.mjs';
import { copy, land, place, swing, turn as turnOver } from './turning.mjs';

const FULL = 460;
// The paragraphs of a book laid out on pages. A chapter begins a page of its own.
export function paginate(item) {
  const pages = [];
  for (const chapter of readingChapters(item)) {
    let page = null, size = 0;
    for (const section of chapter.parts) passageParts(section.source).forEach((text, index) => {
      if (!page || size + text.length > FULL) { pages.push(page = { title:chapter.title, first:!page, parts:[] }); size = 0; }
      page.parts.push({ section:section.value, index, text }); size += text.length;
    });
  }
  return pages;
}
export const pageOf = (pages, target) => Math.max(0, target ? pages.findIndex(page => page.parts.some(part => part.section === target.section && part.index === target.index)) : 0);

export function createLeaves({ get, t, plain }) {
  const root = get('lesson-chooser'); let item = null, pages = null, at = 0, target = null, state = 'closed', started = false;
  const across = () => globalThis.matchMedia?.('(min-width:861px)').matches ? 2 : 1, laid = () => pages ||= paginate(item);
  const leaf = (page, number) => page ? `${page.first ? `<h2>${escapeHtml(page.title)}</h2>` : ''}${page.parts.map(part => `<p${target?.section === part.section && target.index === part.index && started ? ' class="here"' : ''}>${escapeHtml(plain(part.text, item))}</p>`).join('')}<span class="leaf-number">${number + 1}</span>` : '';
  function paint() {
    if (!root?.dataset) return;
    root.dataset.leaf = state; if (state !== 'open' || !get('leaf-left')) return;
    const step = across(), from = at - at % step, shown = laid().slice(from, from + step), here = !target ? from === 0 : shown.includes(pages[pageOf(pages, target)]);
    get('leaf-left').innerHTML = leaf(shown[0], from); get('leaf-right').innerHTML = leaf(shown[1], from + 1); get('leaf-left').scrollTop = get('leaf-right').scrollTop = 0;
    get('leaf-back').disabled = get('leaf-first').disabled = from === 0; get('leaf-on').disabled = from + step >= pages.length;
    // One thing to do on a page: go on where one was, start over at the front, or start right here.
    get('preview-start').hidden = !here; get('book-restart').hidden = here || from > 0; get('book-here').hidden = here || from === 0;
  }
  // What lies open now: two pages, or on a phone one.
  const lying = () => (state === 'contents' ? [root.querySelector('.detail-info'), root.querySelector('.book-list')] : [get('leaf-left'), get('leaf-right')]).map(copy);
  const panel = () => root.closest('.view'), cover = () => get('book-open')?.querySelector('.cover');
  function show(next) {
    const moves = Boolean(root?.closest) && (next === 'closed') !== (state === 'closed'), opening = state === 'closed';
    if (!moves) return settle(next);
    land(); const shutBefore = place(cover()), bookBefore = opening ? copy(cover()) : null, openBefore = place(panel()), pagesBefore = opening ? null : lying();
    settle(next);
    const [left, right] = opening ? lying() : pagesBefore, wide = across() === 2;
    swing(panel(), opening ? bookBefore : copy(cover()), opening ? shutBefore : place(cover()), opening ? place(panel()) : openBefore, left || right, wide ? right : null, opening);
  }
  function settle(next) { state = next; if (next === 'open') at = pageOf(laid(), target); paint(); (next === 'open' ? ['preview-start', 'book-restart', 'book-here'].map(get).find(button => button && !button.hidden) : next === 'contents' ? get('book-shut') : get('book-open'))?.focus?.({ preventScroll:true }); }
  function turn(by) {
    const step = across(), next = at - at % step + by * step; if (state !== 'open' || next < 0 || next >= laid().length) return;
    land(); const was = lying(); at = next; paint(); turnOver(panel(), root.querySelector('.leaf-foot'), was, lying(), by > 0);
  }
  get('book-open')?.addEventListener?.('click', () => show('open')); get('book-shut')?.addEventListener?.('click', () => show('closed')); get('book-contents')?.addEventListener?.('click', () => show(state === 'contents' ? 'open' : 'contents'));
  // What else can be done with the book is put away again by anything one does next.
  globalThis.document?.addEventListener?.('click', event => { const menu = get('book-menu'); if (menu?.open && !event.target.closest?.('#book-menu>summary')) menu.open = false; });
  get('leaf-first')?.addEventListener?.('click', () => turn(-Math.floor(at / across())));
  get('leaf-back')?.addEventListener?.('click', () => turn(-1)); get('leaf-on')?.addEventListener?.('click', () => turn(1));
  root?.addEventListener?.('keydown', event => { const by = { ArrowLeft:-1, ArrowRight:1 }[event.key]; if (by && state === 'open' && !event.isComposing) { event.preventDefault(); turn(by); } });
  globalThis.matchMedia?.('(min-width:861px)').addEventListener?.('change', paint);
  return {
    // Another book, or one taken up again, lies closed.
    lay(book, place, begun, fresh) { if (fresh || book !== item) state = 'closed'; if (book !== item) at = 0; item = book; pages = null; target = place; started = begun; paint(); },
    show, get place() { return laid()[at - at % across()]?.parts[0]; },
  };
}
