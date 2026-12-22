// The world a visit opens in, and the way everything else is reached: by going up to things.
// What shines is what the reader has done: books glow as far as their words are remembered,
// and the fire grows with today's reading.
import { remembered } from './recall.mjs';
import { STATUSES } from './company.mjs';
import { escapeHtml } from './data.mjs';

const PLACES = ['library', 'classroom', 'cafe', 'bookstore', 'beach'];
// Where the camera stands while a page is open.
const BESIDE = { shelf:'shelf', import:'shelf', notebook:'notebook', history:'board', cat:'cat', public:'library' };
const PARTS = ['hat', 'hair', 'dye', 'skin', 'top', 'legs'], ORDER = ['skin', 'hair', 'dye', 'top', 'legs', 'hat'];

export function createHome({ get, t, atmosphere, company, acts, look }) {
  let state = { entries:[], share:0, active:false, minutes:0, due:0, books:0, title:'' }, page = null, path = ['home'], counts = {}, world = null, painted = '', targets = [], following = 0, quiet;
  const spot = () => path.at(-1), inPlace = () => PLACES.includes(spot()), box = get('world-things'), view = get('view-world');

  function light() {
    if (!world || atmosphere.reading()) return;
    world.clear(); world.people(false);
    remembered(state.entries).forEach(({ level }, i) => world.light(`book${i}`, level));
    world.light('fire', .25 + .75 * state.share); world.light('lamps', state.active ? 1 : .3); world.light('slate', state.entries.length ? .8 : .2);
    for (const id of ['candleA', 'candleB']) world.light(id, state.share >= 1 ? 1 : 0);
    if (state.share >= 1) world.cat('fire');
  }
  function go(next) { path.push(next); arrive(); }
  function back() {
    if (path.length > 1) path.pop();
    arrive();
  }
  function arrive() {
    if (inPlace()) company.enter(spot()); else company.leave();
    if (spot() === 'map') company.counts().then(next => { counts = next; paint(); });
    ring(false); settle();
  }
  function settle() {
    if (!world) return;
    world.go(page === 'world' ? spot() : page === 'practice' ? (inPlace() ? spot() : 'home') : BESIDE[page] || 'home');
    atmosphere.at(inPlace() ? spot() : null);
    // On arriving everything says its name once; after that a thing is named when it is pointed at.
    if (box) { delete box.dataset.quiet; clearTimeout(quiet); quiet = setTimeout(() => { box.dataset.quiet = 'true'; }, 4500); }
    paint();
  }

  // ---- what there is to go up to
  function people() {
    return company.people.map(person => ({ id:`seat:${spot()}:${person.seat}`, person, name:person.name, mine:person.id === company.you,
      act:() => person.id === company.you ? ring(true) : person.bookId ? acts.book(person.bookId) : null }));
  }
  function list() {
    if (page !== 'world') return page === 'practice' && inPlace() ? people() : [];
    if (spot() === 'map') return [{ id:'ground:home', name:t('world.title'), act:back }, ...PLACES.map(name => ({ id:`ground:${name}`, name:[t(`place.${name}`), counts[name] ? t('place.count', { n:counts[name] }) : ''].filter(Boolean).join(' · '), act:() => go(name) }))];
    if (inPlace()) {
      const taken = new Set(company.people.map(person => person.seat));
      return [...people(), ...[0, 1, 2, 3, 4, 5].filter(seat => !taken.has(seat)).map(seat => ({ id:`seat:${spot()}:${seat}`, name:t('place.sit'), seat:true, act:() => company.sit(seat).then(() => ring(company.seat !== null)) })),
        ...(['library', 'bookstore'].includes(spot()) ? [{ id:spot() === 'library' ? 'door' : 'shelves', name:t(`place.${spot()}.find`), act:() => acts.library(spot() === 'bookstore') }] : [])];
    }
    if (spot() === 'me') return [];
    return [
      ...(state.title ? [{ id:'chair', name:t(state.first ? 'home.first' : 'home.continue', { title:state.title }), act:acts.read }] : []),
      { id:'shelf', name:t('home.books', { n:state.books }), act:() => acts.page('shelf') }, { id:'slate', name:t('nav.notebook'), act:() => acts.page('notebook') },
      { id:'fire', name:state.due ? t('home.due', { n:state.due }) : t('world.fire', { n:state.minutes }), act:state.due ? acts.review : null },
      { id:'board', name:t('home.board'), act:() => acts.page('history') }, { id:'cat', name:t('cat.name'), act:() => { atmosphere.pet(); acts.page('cat'); } },
      { id:'me', name:t('world.me'), act:() => go('me') }, { id:'library', name:t('public.title'), act:() => go('library') }, { id:'balloon', name:t('world.balloon'), act:() => go('map') },
    ];
  }
  function tag({ person, name, mine }) {
    if (!person) return escapeHtml(name);
    const book = person.title || (person.of ? t('place.ownBook') : '');
    return `<span class="tag-name">${STATUSES[person.status] || ''} ${escapeHtml(mine ? t('world.me') : name)}</span>${book ? `<span class="tag-book">${escapeHtml(book)}</span>` : ''}${person.of ? `<span class="tag-page">${escapeHtml(t('book.partOf', { n:person.at, total:person.of }))}</span>` : ''}`;
  }
  function paint() {
    if (!box || !view) return;
    targets = list();
    const html = targets.map(target => `<button type="button" class="thing${target.person ? ' person' : ''}${target.seat ? ' seat' : ''}" data-thing="${target.id}">${tag(target)}</button>`).join('');
    if (html !== painted) {
      const focused = document.activeElement?.dataset?.thing; box.innerHTML = painted = html;
      if (focused) box.querySelector(`[data-thing="${focused}"]`)?.focus({ preventScroll:true });
    }
    get('nav-world').hidden = page === 'world' && path.length === 1;
    get('home-message').textContent = page === 'world' && company.problem ? t(company.problem) : '';
    get('wardrobe').hidden = !(page === 'world' && spot() === 'me');
    if (!world) return;
    world.mark(page === 'world' ? targets.filter(target => target.act).map(target => target.id) : []);
    if (inPlace()) world.seat(spot(), company.people); world.me(look.read());
    follow();
  }
  // Names stay with their things while the view moves.
  function follow() {
    cancelAnimationFrame(following);
    if (!targets.length && get('world-ring').hidden) return;
    // A name that would cover another moves up above it; the lowest keep their places.
    const placed = [];
    for (const [node, x, y] of [...box.children].map(node => [node, ...world.top(node.dataset.thing)]).sort((a, b) => b[2] - a[2])) {
      const half = node.offsetWidth / 2, high = node.offsetHeight, left = Math.max(half + 4, Math.min(innerWidth - half - 4, x)); let foot = y;
      if (!node.classList.contains('seat')) { for (const other of placed) if (Math.abs(other.left - left) < other.half + half && foot > other.foot - other.high - 2 && foot - high < other.foot) foot = other.foot - other.high - 2; placed.push({ left, half, foot, high }); }
      node.style.left = `${Math.round(left)}px`; node.style.top = `${Math.round(foot)}px`;
    }
    if (!get('world-ring').hidden) { const [x, y] = world.foot(`seat:${spot()}:${company.seat}`), half = Math.min(170, innerWidth / 2 - 8); get('world-ring').style.left = `${Math.max(half, Math.min(innerWidth - half, x))}px`; get('world-ring').style.top = `${y}px`; }
    following = requestAnimationFrame(follow);
  }
  function ring(open) {
    const node = get('world-ring'); if (!node) return; node.hidden = !open;
    if (!open) return;
    node.innerHTML = `<button type="button" data-read>${escapeHtml(t('place.read'))}</button>${Object.entries(STATUSES).map(([name, face]) => `<button type="button" data-status="${name}" aria-label="${escapeHtml(t(`status.${name}`))}" title="${escapeHtml(t(`status.${name}`))}">${face}</button>`).join('')}`;
    follow();
  }
  const act = id => targets.find(target => target.id === id)?.act?.();
  function point(id) { world?.hover(id); view.style.cursor = id ? 'pointer' : ''; for (const node of box.children) node.classList.toggle('near', node.dataset.thing === id); }

  view?.addEventListener?.('pointermove', event => { if (event.pointerType === 'mouse') point(event.target === view ? world?.pick(event.clientX, event.clientY) : null); });
  view?.addEventListener?.('pointerleave', () => point(null));
  view?.addEventListener?.('click', event => {
    const chosen = event.target.closest('[data-status]'), part = event.target.closest('[data-part]');
    if (chosen) { company.feel(chosen.dataset.status); return ring(false); }
    if (event.target.closest('[data-read]')) { ring(false); return acts.read(); }
    if (part) { const digits = [...look.read()], i = ORDER.indexOf(part.dataset.part); digits[i] = String((Number(digits[i]) + Number(part.dataset.step) + 8) % 8); look.save(digits.join('')); return world?.me(look.read()); }
    if (event.target !== view) return;
    ring(false); act(world?.pick(event.clientX, event.clientY));
  });
  // The same things can be reached from the keyboard, and as a plain list where nothing can be drawn.
  box?.addEventListener?.('click', event => act(event.target.closest('[data-thing]')?.dataset.thing));
  box?.addEventListener?.('focusin', event => point(event.target.dataset.thing));
  box?.addEventListener?.('focusout', () => point(null));

  function dress() {
    const node = get('wardrobe-parts'); if (!node) return;
    node.innerHTML = PARTS.map(part => `<li><button type="button" data-part="${part}" data-step="-1" aria-label="${escapeHtml(`${t(`look.${part}`)} −`)}">◀</button><span>${escapeHtml(t(`look.${part}`))}</span><button type="button" data-part="${part}" data-step="1" aria-label="${escapeHtml(`${t(`look.${part}`)} +`)}">▶</button></li>`).join('');
  }
  atmosphere.world()?.then(made => { if (!made || !view) return; world = made; document.documentElement.dataset.built = 'true'; light(); settle(); });
  return {
    light, changed:paint,
    visit(name) { const again = page === 'world' && name === 'world'; page = name; if (again) back(); else { ring(false); settle(); paint(); } },
    paint(next) { state = next; dress(); light(); paint(); },
    deep:() => path.length > 1,
  };
}
