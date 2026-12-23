// A book in the hand: its cover first, then two pages at a time, or its contents. Each thing to do is where it would be in a book.
import { escapeHtml, passageParts } from './data.mjs';
import { readingChapters } from './reading.mjs';
import { copy, land, place, swing, turn as turnOver } from './turning.mjs';

// The paragraphs of a book laid out on pages of so many lines. A chapter begins a page of its own, and a long paragraph goes on overleaf.
export function paginate(item, { wide = 50, lines = 13 } = {}, plain = text => text) {
  const pages = [];
  for (const chapter of readingChapters(item)) {
    let page = null, left = 0;
    const fresh = () => { page = { title:chapter.title, first:!page, parts:[] }; left = lines - (page.first ? 2 + Math.ceil(chapter.title.length / (wide * .8)) : 0); pages.push(page); };
    for (const section of chapter.parts) passageParts(section.source).forEach((source, index) => {
      let text = plain(source, item), more = false;
      do {
        const needs = Math.ceil(text.length / wide);
        // Three lines or fewer are not worth beginning at the foot of a page.
        if (!page || (page.parts.length && (left < 1 || (needs > left && left < 4)))) fresh();
        const room = Math.max(2, Math.floor(left)); let cut = text.length;
        if (needs > room) { cut = text.lastIndexOf(' ', room * wide); if (cut <= 0) cut = room * wide; }
        page.parts.push({ section:section.value, index, text:text.slice(0, cut), more });
        left -= Math.min(needs, room) + .4; text = text.slice(cut).trim(); more = true; if (text) left = 0;
      } while (text);
    });
  }
  return pages;
}
export const pageOf = (pages, target) => Math.max(0, target ? pages.findIndex(page => page.parts.some(part => part.section === target.section && part.index === target.index)) : 0);

export function createLeaves({ get, t, plain }) {
  const root = get('lesson-chooser'); let item = null, pages = null, at = 0, measure = '', target = null, state = 'closed', started = false;
  const across = () => globalThis.matchMedia?.('(min-width:861px)').matches ? 2 : 1, laid = () => {
    // As much as the page on this window holds; see .leaf in the styles.
    const two = across() === 2, { innerWidth:w = 1200, innerHeight:h = 800 } = globalThis, wide = Math.max(20, Math.floor((two ? (Math.min(1000, w - 32) - 120) / 2 - 8 : w - 56) / 9));
    const lines = Math.max(4, Math.floor(((h <= 520 ? h - 215 : Math.max(150, Math.min(440, h - (globalThis.matchMedia?.('(hover:none)').matches ? 364 : 340))) - 30) - 44) / 29.75)), key = `${wide}/${lines}`;
    if (!pages || key !== measure) { const stood = pages?.[at]?.parts[0]; pages = paginate(item, { wide, lines }, plain); measure = key; if (stood) at = pageOf(pages, stood); }
    return pages;
  };
  const leaf = (page, number) => page ? `${page.first ? `<h2>${escapeHtml(page.title)}</h2>` : ''}${page.parts.map(part => `<p${target?.section === part.section && target.index === part.index && started ? ' class="here"' : part.more ? ' class="on"' : ''}>${escapeHtml(part.text)}</p>`).join('')}<span class="leaf-number">${number + 1}</span>` : '';
  function paint() {
    if (!root?.dataset) return;
    root.dataset.leaf = state; if (state !== 'open' || !get('leaf-left')) return;
    laid(); const step = across(), from = at - at % step, shown = pages.slice(from, from + step), here = !target ? from === 0 : shown.includes(pages[pageOf(pages, target)]);
    get('leaf-left').innerHTML = leaf(shown[0], from); get('leaf-right').innerHTML = leaf(shown[1], from + 1); get('leaf-left').scrollTop = get('leaf-right').scrollTop = 0;
    get('leaf-back').disabled = get('leaf-first').disabled = from === 0; get('leaf-on').disabled = from + step >= pages.length;
    // One thing to do on a page: go on where one was, start over at the front, or start right here.
    get('preview-start').hidden = !here; get('book-restart').hidden = here || from > 0; get('book-here').hidden = here || from === 0;
  }
  // What lies open now: two pages, or on a phone one.
  const lying = () => (state === 'contents' ? [root.querySelector('.detail-info'), root.querySelector('.book-list')] : [get('leaf-left'), get('leaf-right')]).map(copy);
  const fixtures = () => ['.leaf-foot', '.book-tools'].map(name => copy(root.querySelector(name)));
  const panel = () => root.closest('.view'), cover = () => get('book-open')?.querySelector('.cover');
  function show(next) {
    const moves = Boolean(root?.closest) && (next === 'closed') !== (state === 'closed'), opening = state === 'closed';
    if (!moves) return settle(next);
    land(); const shutBefore = place(cover()), bookBefore = opening ? copy(cover()) : null, openBefore = place(panel()), pagesBefore = opening ? null : lying(), fixedBefore = opening ? null : fixtures();
    settle(next);
    const [left, right] = opening ? lying() : pagesBefore, wide = across() === 2;
    swing(panel(), opening ? bookBefore : copy(cover()), opening ? shutBefore : place(cover()), opening ? place(panel()) : openBefore, left || right, wide ? right : null, opening, opening ? fixtures() : fixedBefore);
  }
  function settle(next) { const from = state; state = next; if (next === 'open' && from === 'closed') at = pageOf(laid(), target); paint(); (next === 'open' ? ['preview-start', 'book-restart', 'book-here'].map(get).find(button => button && !button.hidden) : next === 'contents' ? get('book-shut') : get('book-open'))?.focus?.({ preventScroll:true }); }
  function turn(by) {
    const step = across(), next = at - at % step + by * step; if (state !== 'open' || next < 0 || next >= laid().length) return;
    land(); const was = lying(); at = next; paint(); turnOver(panel(), fixtures(), was, lying(), by > 0);
  }
  get('book-open')?.addEventListener?.('click', () => show('open')); get('book-shut')?.addEventListener?.('click', () => show('closed')); get('book-contents')?.addEventListener?.('click', () => show(state === 'contents' ? 'open' : 'contents'));
  // What else can be done with the book is put away again by anything one does next.
  globalThis.document?.addEventListener?.('click', event => { const menu = get('book-menu'); if (menu?.open && !event.target.closest?.('#book-menu>summary')) menu.open = false; });
  get('leaf-first')?.addEventListener?.('click', () => turn(-Math.floor(at / across())));
  get('leaf-back')?.addEventListener?.('click', () => turn(-1)); get('leaf-on')?.addEventListener?.('click', () => turn(1));
  // The button last pressed may be gone, and the keys with it, so they are heard wherever nothing else is in use.
  globalThis.document?.addEventListener?.('keydown', event => { const by = { ArrowLeft:-1, ArrowRight:1 }[event.key]; if (by && state === 'open' && root?.offsetParent && !event.isComposing && !globalThis.document.querySelector('dialog[open]') && (root.contains(event.target) || !event.target.closest?.('button,input,select,textarea'))) { event.preventDefault(); turn(by); } });
  globalThis.addEventListener?.('resize', () => { if (state === 'open' && root?.offsetParent) paint(); });
  return {
    // Another book, or one taken up again, lies closed.
    lay(book, place, begun, fresh) { if (fresh || book !== item) state = 'closed'; if (book !== item) at = 0; item = book; pages = null; target = place; started = begun; paint(); },
    show,
    // Where reading from here begins: the first paragraph that starts on these pages.
    get place() { const step = across(), parts = laid().slice(at - at % step, at - at % step + step).flatMap(page => page.parts); return parts.find(part => !part.more) || parts[0]; },
  };
}
