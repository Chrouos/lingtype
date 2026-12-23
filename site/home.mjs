// The world a visit opens in, and the way everything else is reached: by going up to things.
// A book is taken from the shelf, carried along the road to a place, and read there with whoever is about.
// What shines is what the reader has done: books glow as far as their words are remembered,
// and the fire grows with today's reading.
import { remembered } from './recall.mjs';
import { NOTE, STATUSES } from './company.mjs';
import { LANGUAGES, guestsIn, seated, slotOf } from './moment.mjs';
import { escapeHtml } from './data.mjs';
import { picture } from './pixels.mjs';
import { FREE, PARTS as PAINTED, SPOTS, choiceOf, codeOf, pieceOf, put, painted as paintedWith, swatch } from './decor.mjs';

export const PLACES = ['library', 'classroom', 'cafe', 'bookstore', 'beach', 'camp', 'stars', 'greenhouse', 'aquarium'];
const SEATS = 10, ROOMS = [...PLACES, 'parlour'];
// Where the camera stands while a page is open.
const BESIDE = { shop:'home', shelf:'shelf', import:'shelf', notebook:'notebook', history:'board', cat:'cat', public:'library' };
const PARTS = ['hat', 'hair', 'dye', 'skin', 'top', 'legs'], ORDER = ['skin', 'hair', 'dye', 'top', 'legs', 'hat'];

export function createHome({ get, t, language, atmosphere, company, acts, cast, parlour }) {
  let state = { entries:[], share:0, active:false, minutes:0, due:0, books:0, title:'' }, page = null, path = ['home'], counts = {}, world = null, painted = '', targets = [], following = 0, quiet, travelling = false, open = null, greeted = null, told = '', tellTimer, answering = new Map(), answerTimer, doing = 'wall', chosenSpot = 0;
  const spot = () => path.at(-1), inPlace = () => ROOMS.includes(spot()), box = get('world-things'), view = get('view-world'), panel = get('world-ring');
  const say = (key, values) => escapeHtml(t(key, values));

  const indoors = () => page === 'shop' ? acts.shopSpot() === 'room' : page === 'world' && spot() === 'room';
  function light() {
    if (!world || atmosphere.reading()) return;
    world.clear(); world.people(false);
    remembered(state.entries).forEach(({ level }, i) => world.light(`book${i}`, level));
    world.light('fire', .25 + .75 * state.share); world.light('lamps', state.active || indoors() ? 1 : .3); world.light('slate', state.entries.length ? .8 : .2);
    for (const id of ['candleA', 'candleB']) world.light(id, state.share >= 1 ? 1 : 0);
  }
  function go(next) { path.push(next); arrive(); }
  // Along the road, on foot. Clicking on the way hurries.
  async function travel(name) {
    if (travelling) return; travelling = true; ring(null); paint(); if (page === 'world') atmosphere.at('map');
    try { await world?.walk(name); } finally { travelling = false; }
    path = name === 'home' ? ['home'] : ['home', ...(name === 'library' ? [] : ['map']), name]; arrive();
  }
  function back() {
    if (travelling) { world?.walk(); return; }
    if (open) return ring(null);
    if (path.length > 1) path.pop();
    arrive();
  }
  function arrive() {
    answering.clear(); greeted = null; told = '';
    if (spot() === 'parlour') company.enter('home', parlour.room); else if (inPlace()) company.enter(spot()); else company.leave();
    // Past the road, a friend's house is behind.
    if (['home', 'map'].includes(spot())) parlour.goHome();
    if (spot() !== 'me') cast.done(); else cast.paint();
    if (spot() === 'map') company.counts().then(next => { counts = next; paint(); });
    ring(null); settle(); if (spot() === 'room') decorate();
  }
  // While something is chosen at the foot of the window, the place moves up out of its way.
  const raise = () => world?.lift(page === 'shop' ? acts.shopSpot() === 'cat' ? .04 : .24 : page === 'world' && spot() === 'me' ? globalThis.innerWidth < 700 && innerHeight > innerWidth ? .26 : 0 : page === 'world' && spot() === 'room' ? .16 : 0);
  function settle() {
    // Where nothing can be drawn there is still the list of things to go to.
    if (!world) return paint();
    world.host(parlour.host ? parlour.host.room : acts.room(), parlour.host?.room?.pet);
    // From a seat every page opens over the place itself.
    world.go(page === 'world' || inPlace() ? spot() : page === 'practice' ? 'home' : page === 'shop' ? acts.shopSpot() : BESIDE[page] || 'home');
    // Paint is chosen by good light.
    if (!atmosphere.reading()) world.light('lamps', state.active || indoors() ? 1 : .3);
    raise(); world.pose(page === 'shop' && acts.shopSpot() === 'me' || page === 'world' && spot() === 'me' ? 'wave' : null);
    atmosphere.at(inPlace() || spot() === 'map' ? spot() : null);
    // On arriving everything says its name once; after that a thing is named when it is pointed at.
    // At home only a reader who is there for the first time, or has no pointer to ask with, is shown them all.
    if (box) { clearTimeout(quiet); if (['home', 'room'].includes(spot()) && !state.first && !globalThis.matchMedia?.('(hover:none)').matches) box.dataset.quiet = 'true'; else { delete box.dataset.quiet; quiet = setTimeout(() => { box.dataset.quiet = 'true'; }, 4500); } }
    paint();
  }

  // ---- who is here
  function guests() {
    const place = spot(); if (!PLACES.includes(place)) return [];
    const i = Math.max(0, LANGUAGES.indexOf(language()));
    return seated(company.people, guestsIn(place, PLACES, SEATS, slotOf(), cast.here(place))).map(one => ({ ...one, resident:true, ...(one.made ? {} : { name:one.name[i], meaning:one.means[i] }), ...(answering.has(one.id) ? { status:answering.get(one.id), to:company.you } : {}) }));
  }
  const everyone = () => inPlace() ? [...company.people.map(person => ({ ...person, mine:person.id === company.you })), ...guests()] : [];
  function people() { return everyone().map(person => ({ id:`seat:${spot()}:${person.seat}`, person, name:person.name, act:() => ring(person) })); }
  function list() {
    if (travelling) return [];
    // A book's own page counts as the reader too, but lies over the place.
    if (page !== 'world') return page === 'practice' && atmosphere.reading() && inPlace() ? people() : [];
    if (arranging()) return Array.from({ length:SPOTS }, (_, i) => ({ id:`spot:${i}`, name:t(`spot.${i}`), act() { chosenSpot = i; decorate(); } }));
    if (spot() === 'map') return [{ id:'ground:home', name:t('world.title'), act:() => travel('home') }, ...PLACES.map(name => ({ id:`ground:${name}`, name:[t(`place.${name}`), counts[name] ? t('place.count', { n:counts[name] }) : ''].filter(Boolean).join(' · '), act:() => travel(name) })), { id:'ground:parlour', name:t(parlour.code ? 'parlour.mineOpen' : 'parlour.mine'), act:() => travel('parlour') }];
    if (inPlace()) {
      const here = people(), taken = new Set(here.map(one => one.person.seat));
      return [...here, ...Array.from({ length:SEATS }, (_, seat) => seat).filter(seat => !taken.has(seat)).map(seat => ({ id:`seat:${spot()}:${seat}`, name:t('place.sit'), seat:true, act:() => company.sit(seat).then(() => { const me = everyone().find(person => person.mine); if (me) ring(me); }) })),
        ...(spot() === 'library' ? [{ id:'door', name:t('place.library.find'), act:acts.library }] : spot() === 'parlour' ? parlourThings() : spot() === 'bookstore' ? [{ id:'shelves', name:t('place.bookstore.find'), act:acts.store }] : [])];
    }
    if (spot() === 'me') return [];
    return [
      ...(state.title ? [{ id:'chair', name:t(state.first ? 'home.first' : 'home.continue', { title:state.title }), act:acts.read }] : []),
      { id:'shelf', name:t('home.books', { n:state.books }), act:() => acts.page('shelf') }, { id:'slate', name:t('nav.notebook'), act:() => acts.page('notebook') },
      { id:'fire', name:state.due ? t('home.due', { n:state.due }) : t('world.fire', { n:state.minutes }), act:state.due ? acts.review : null },
      { id:'cat', name:acts.petName(), act:() => { atmosphere.pet(); acts.page('cat'); } },
      spot() === 'room' ? { id:'room', name:t('decor.title'), act:decorate } : { id:'room', name:t('decor.enter'), act:() => go('room') },
      ...(spot() === 'room' ? [] : [{ id:'board', name:t('home.board'), act:() => acts.page('history') }, { id:'me', name:t('world.me'), act:() => go('me') }, { id:'stall', name:t('shop.title'), act:() => acts.page('shop') }, { id:'library', name:t('public.title'), act:() => travel('library') }, { id:'road', name:t('world.road'), act:() => go('map') }, { id:'balloon', name:t('world.balloon'), way:true, act:() => go('map') }, ...(world?.cottages || []).map((id, i) => ({ id, name:t('world.cottage'), seat:true, aside:true, act:() => tell(`cottage.${i % 4}`) }))]),
    ];
  }
  function parlourThings() {
    const host = parlour.host;
    if (host) return [{ id:'case', name:t('parlour.books', { name:host.name, n:host.books.length }), act:() => ring({ thing:'case', html:shelfHtml(host) }) }, ...(host.room?.pet ? [{ id:'friend', name:t(`ware.${host.room.pet}`), act:() => tell('parlour.petted', { name:t(`ware.${host.room.pet}`) }) }] : [])];
    return [{ id:'case', name:t('home.books', { n:state.books }), act:() => acts.page('shelf') }, { id:'door2', name:t(parlour.code ? 'parlour.doorOpen' : 'parlour.doorShut'), act:() => ring({ thing:'door2', html:doorHtml() }) }];
  }
  // Inside the house: paint for the walls, the boards and the floor, a picture, and whatever was bought.
  const arranging = () => open?.thing === 'room' && doing === 'place' && page === 'world';
  const pieceName = code => t(pieceOf(code) ? `ware.${pieceOf(code)}` : `piece.${code}`);
  function decorate() { ring({ thing:'room', html:decorHtml() }); paint(); point(null); }
  function decorHtml() {
    const room = acts.room(), tabs = [...Object.keys(PAINTED), 'furniture', 'place'], own = acts.owned();
    const choice = (data, pressed, label, look) => `<button type="button" ${data} aria-pressed="${pressed}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${look}</button>`;
    const choices = doing === 'place' ? [...Array.from({ length:FREE }, (_, i) => String(i)), ...own.filter(({ kind }) => kind === 'piece').map(({ id }) => codeOf(id))].map(code => choice(`data-piece="${code}"`, room.place[chosenSpot] === code, pieceName(code), picture(pieceOf(code) || `piece-${code}`)))
      : doing === 'furniture' ? own.filter(({ kind }) => kind !== 'piece').map(({ id, kind }) => choice(`data-use="${id}"`, room[kind] === id, t(`ware.${id}`), picture(id)))
      : PAINTED[doing].map((_, i) => choice(`data-paint="${i}"`, choiceOf(room.paint, doing) === i && !(doing === 'wall' && room.wall !== 'wall'), `${t(`decor.${doing}`)} ${i + 1}`, swatch(doing, i)));
    return `<p class="ring-name">${say('decor.title')}</p><div class="ring-tabs" role="group" aria-label="${say('decor.title')}">${tabs.map(name => `<button type="button" data-doing="${name}" aria-pressed="${doing === name}">${say(`decor.${name}`)}</button>`).join('')}</div>${doing === 'place' ? `<div class="ring-spot"><button type="button" data-spot="-1" aria-label="${say('spot.back')}">◀</button><p role="status"><b>${say(`spot.${chosenSpot}`)}</b> · ${escapeHtml(pieceName(room.place[chosenSpot]))}</p><button type="button" data-spot="1" aria-label="${say('spot.next')}">▶</button></div>` : ''}<div class="ring-choices">${choices.join('')}</div><div class="ring-row"><button type="button" data-mix>${say('decor.mix')}</button><button type="button" data-furnish>${say('decor.shop')}</button></div>`;
  }
  function redo(selector) { decorate(); panel.querySelector(selector)?.focus({ preventScroll:true }); }
  const shelfHtml = host => `<p class="ring-from">${say('parlour.stats', { name:host.name, minutes:host.stats?.minutes || 0, days:host.stats?.days || 0 })}</p><ul class="ring-books">${host.books.map(book => `<li><button type="button" data-book="${escapeHtml(book.id)}">${escapeHtml(book.title)}</button></li>`).join('') || `<li>${say('parlour.noBooks')}</li>`}</ul>`;
  const doorHtml = () => `<p class="ring-from">${say(parlour.code ? 'parlour.openNote' : 'parlour.shutNote')}</p><div class="ring-row"><button type="button" class="main" data-invite>${say(parlour.code ? 'parlour.copy' : 'parlour.open')}</button>${parlour.code ? `<button type="button" data-shut>${say('parlour.close')}</button>` : ''}</div>`;
  // Opens the door if it is shut, and hands over the link either way.
  async function invite() {
    ring(null);
    try { await parlour.open(); } catch { return tell('parlour.fail'); }
    company.enter('home', parlour.room); paint(); tell(await acts.copy(parlour.link) ? 'parlour.copied' : 'share.copyFail', { url:parlour.link });
  }
  async function shut() { ring(null); try { await parlour.close(); } catch { return tell('parlour.fail'); } company.enter('home', ''); paint(); tell('parlour.closed'); }
  // Said for a while, whatever else changes meanwhile.
  function tell(key, values) { told = t(key, values); clearTimeout(tellTimer); tellTimer = setTimeout(() => { told = ''; paint(); }, 7000); paint(); }
  const bookOf = person => person.title || (person.of ? t('place.ownBook') : '');
  function tag({ person, name }) {
    if (!person) return escapeHtml(name);
    const book = person.resident ? t(person.made ? 'person.made' : 'person.fromBook') : bookOf(person);
    return `${person.note ? `<span class="tag-note">${escapeHtml(person.note)}</span>` : ''}<span class="tag-name">${picture(person.status)}${escapeHtml(person.mine ? t('world.me') : name)}</span>${book ? `<span class="tag-book">${escapeHtml(book)}</span>` : ''}${person.of ? `<span class="tag-page">${say('book.partOf', { n:person.at, total:person.of })}</span>` : ''}`;
  }
  function message() {
    if (page !== 'world' || travelling) return '';
    if (told) return told;
    if (company.problem) return t(company.problem);
    if (spot() === 'map') return t(state.title ? 'world.where' : 'world.noBook', { title:state.title });
    if (spot() === 'home') return state.first ? t('world.welcome') : '';
    if (greeted) return greeted;
    return inPlace() && company.seat === null ? t('place.pick', { place:spot() !== 'parlour' ? t(`place.${spot()}`) : parlour.host ? t('parlour.of', { name:parlour.host.name }) : t('parlour.mine') }) : '';
  }
  // Someone turns to the reader: said once, for as long as they do.
  function greetings() {
    const from = company.people.find(person => person.to && person.to === company.you && person.id !== company.you && !company.hushed(person.id));
    greeted = from ? t('person.greets', { name:from.name, what:t(`status.${from.status || 'wave'}`) }) : null;
  }
  function paint() {
    if (!box || !view) return;
    if (inPlace()) greetings();
    if (PLACES.includes(spot())) cast.refresh();
    targets = list();
    const html = targets.map(target => `<button type="button" class="thing${target.person ? ' person' : ''}${target.person?.resident ? ' resident' : ''}${target.seat ? ' seat' : ''}${target.way ? ' way' : ''}" data-thing="${target.id}"${target.aside ? ' tabindex="-1"' : ''}>${tag(target)}</button>`).join('');
    if (html !== painted) {
      const focused = document.activeElement?.dataset?.thing; box.innerHTML = painted = html;
      if (focused) box.querySelector(`[data-thing="${focused}"]`)?.focus({ preventScroll:true });
    }
    get('nav-world').hidden = page === 'world' && path.length === 1 && !travelling;
    get('home-message').textContent = message(); inHand();
    get('wardrobe').hidden = !(page === 'world' && spot() === 'me');
    if (open && !open.thing && !everyone().some(person => person.id === open.id)) ring(null);
    if (!world) return;
    world.mark(page === 'world' ? targets.filter(target => target.act).map(target => target.id) : []);
    if (inPlace() && !travelling) world.seat(spot(), everyone()); world.me(acts.trying() || cast.look(), state.title);
    follow();
  }
  // The book in hand is always on show, so nobody sits down to find another one open.
  let shownBook = null;
  function inHand() {
    const button = get('carried'); if (!button) return;
    button.hidden = page !== 'world' || travelling; const html = `${picture('book')}<span><small>${say(state.title ? 'carried.with' : 'carried.none')}</small><b>${escapeHtml(state.title || t('place.choose'))}</b></span>`;
    if (html !== shownBook) { button.innerHTML = shownBook = html; button.title = state.title || ''; }
  }
  get('carried')?.addEventListener?.('click', () => {
    if (!state.title) return acts.page('shelf');
    if (open?.thing === 'carried') return ring(null);
    // In a place one reads from a seat.
    ring({ thing:'carried', html:`<p class="ring-from">${say('carried.with')}</p><p class="ring-name">${escapeHtml(state.title)}</p><div class="ring-row">${!inPlace() || company.seat !== null ? `<button type="button" class="main" data-read>${say('carried.read')}</button>` : ''}<button type="button" data-swap>${say('place.swap')}</button></div>` });
  });
  // Names stay with their things while the view moves.
  function follow() {
    cancelAnimationFrame(following);
    if (!world || !targets.length) return;
    // A name that would cover another moves up above it; the lowest keep their places.
    const placed = []; let at = '';
    for (const [node, x, y] of [...box.children].map(node => [node, ...world.top(node.dataset.thing)]).sort((a, b) => b[2] - a[2])) {
      const half = node.offsetWidth / 2, high = node.offsetHeight, left = Math.max(half + 4, Math.min(innerWidth - half - 4, x)); let foot = y;
      if (!node.classList.contains('seat')) { for (const other of placed) if (Math.abs(other.left - left) < other.half + half && foot > other.foot - other.high - 2 && foot - high < other.foot) foot = other.foot - other.high - 2; placed.push({ left, half, foot, high }); }
      node.style.left = `${Math.round(left)}px`; node.style.top = `${Math.round(foot)}px`; at += `${Math.round(x)},${Math.round(y)} `;
    }
    if (at !== lay) { lay = at; if (mouse) repoint(); }
    following = requestAnimationFrame(follow);
  }

  // ---- beside a person: what can be done with them, or as oneself
  function ring(person) {
    const arranged = arranging(); open = person; if (arranged && !person) { paint(); point(null); }
    if (!panel) return; panel.hidden = !person; raise(); if (!person) { panel.innerHTML = ''; return; }
    if (person.thing) { panel.innerHTML = person.html; return; }
    const button = (data, label, main) => `<button type="button" ${data}${main ? ' class="main"' : ''}>${escapeHtml(label)}</button>`, title = person.title;
    const doing = names => `<div class="ring-acts">${names.map(name => `<button type="button" data-status="${name}" aria-pressed="${person.mine && company.status === name}" aria-label="${say(`status.${name}`)}" title="${say(`status.${name}`)}">${picture(name)}</button>`).join('')}</div>`;
    if (person.mine) panel.innerHTML = `<div class="ring-row">${button('data-read', state.title ? t('place.readTitle', { title:state.title }) : t('place.choose'), true)}${state.title ? button('data-swap', t('place.swap')) : ''}</div>${doing(STATUSES)}<form class="ring-row" data-note><input maxlength="${NOTE}" autocomplete="off" value="${escapeHtml(company.note)}" placeholder="${say('place.note')}" aria-label="${say('place.note')}"><button>${say('place.say')}</button></form>`;
    else if (person.made) panel.innerHTML = `${person.line ? `<p class="ring-line">${escapeHtml(person.line)}</p>` : ''}<p class="ring-from">${title ? say('person.recommends', { title }) : say('person.made')}</p>${doing(['wave', 'heart', 'laugh', 'dance'])}<div class="ring-row">${person.bookId ? button('data-open', t('person.openBook'), true) : ''}${button('data-report', t('person.report'))}</div>`;
    else if (person.resident) panel.innerHTML = `<p class="ring-line" lang="en">“${escapeHtml(person.line)}”</p><details><summary>${say('person.meaning')}</summary><p>${escapeHtml(person.meaning)}</p></details><p class="ring-from">${say('person.from', { title })}</p>${doing(['wave', 'heart', 'laugh', 'dance'])}<div class="ring-row">${button('data-open-title', t('person.openBook'), true)}</div>`;
    else panel.innerHTML = `${person.note ? `<p class="ring-line">${escapeHtml(person.note)}</p>` : ''}<p class="ring-from">${escapeHtml([bookOf(person), person.of ? t('book.partOf', { n:person.at, total:person.of }) : ''].filter(Boolean).join(' · ') || t('person.noBook'))}</p>${doing(['wave', 'heart', 'laugh', 'cheer', 'dance'])}<div class="ring-row">${person.bookId ? button('data-open', t('person.sameBook'), true) : ''}${button('data-hush', t(company.hushed(person.id) ? 'person.unhush' : 'person.hush'))}${button('data-report', t('person.report'))}</div>`;
    if (!person.mine) panel.insertAdjacentHTML('afterbegin', `<p class="ring-name">${escapeHtml(person.name)}</p>`);
  }
  // Someone out of a book answers in kind, a moment later and for a little while.
  function greet(person, status) {
    if (company.seat === null) return tell('person.sitFirst');
    company.feel(status, person.id);
    if (!person.resident) return;
    clearTimeout(answerTimer); setTimeout(() => { answering.set(person.id, status === 'heart' ? 'cheer' : status); paint(); }, 700); answerTimer = setTimeout(() => { answering.delete(person.id); if (company.seat !== null) company.feel('book'); }, 7000);
  }
  const act = id => targets.find(target => target.id === id)?.act?.();
  // The place being furnished stays framed.
  let pointed = null, touch = false, mouse = null, lay = '';
  // The view can move under a pointer that keeps still, so what is there is looked up again.
  function repoint() { if (world && !(dragged && held.size)) point(mouse ? world.pick(...mouse) : null); }
  function point(id) { pointed = id || null; world?.hover(id || (arranging() ? `spot:${chosenSpot}` : null)); view.style.cursor = id ? 'pointer' : world && page === 'world' ? 'grab' : ''; for (const node of box.children) node.classList.toggle('near', node.dataset.thing === id); }

  // The wheel, or two fingers, brings the view nearer to what is under them; dragging moves it about.
  const held = new Map(); let dragged = false;
  view?.addEventListener?.('wheel', event => {
    if (!world || event.target !== view) return; event.preventDefault();
    const turned = event.deltaY * (event.deltaMode ? 30 : 1) * (event.ctrlKey ? 4 : 1);
    world.zoom(Math.exp(Math.max(-120, Math.min(120, turned)) * .0022), event.clientX, event.clientY);
  }, { passive:false });
  view?.addEventListener?.('pointerdown', event => { touch = event.pointerType === 'touch'; if (event.isPrimary) { held.clear(); dragged = false; } if (event.target === view && event.button === 0) held.set(event.pointerId, [event.clientX, event.clientY]); });
  view?.addEventListener?.('pointermove', event => {
    const from = held.get(event.pointerId); if (!world || !from) return;
    const to = [event.clientX, event.clientY], other = [...held].find(([id]) => id !== event.pointerId)?.[1];
    // A click may tremble a little without becoming a drag.
    if (!dragged && !other && Math.hypot(to[0] - from[0], to[1] - from[1]) < 6) return;
    if (!dragged) { dragged = true; view.setPointerCapture(event.pointerId); point(null); view.style.cursor = 'grabbing'; }
    if (other) world.zoom(Math.hypot(from[0] - other[0], from[1] - other[1]) / Math.max(1, Math.hypot(to[0] - other[0], to[1] - other[1])), (to[0] + other[0]) / 2, (to[1] + other[1]) / 2);
    else world.pan(to[0] - from[0], to[1] - from[1]);
    held.set(event.pointerId, to);
  });
  for (const name of ['pointerup', 'pointercancel']) view?.addEventListener?.(name, event => held.delete(event.pointerId));
  view?.addEventListener?.('pointermove', event => { if (event.pointerType !== 'mouse') return; mouse = event.target === view ? [event.clientX, event.clientY] : null; repoint(); });
  // A finger leaves as soon as it is lifted; what it named stays named.
  view?.addEventListener?.('pointerleave', event => { mouse = null; if (event.pointerType !== 'touch') point(null); });
  view?.addEventListener?.('submit', event => { if (!event.target.matches('[data-note]')) return; event.preventDefault(); company.say(event.target.querySelector('input').value); ring(null); });
  view?.addEventListener?.('click', event => {
    const on = name => event.target.closest(`[data-${name}]`), chosen = on('status'), part = on('part');
    if (on('doing')) { doing = on('doing').dataset.doing; return redo(`[data-doing="${doing}"]`); }
    if (on('paint')) { const i = Number(on('paint').dataset.paint); acts.paint(paintedWith(acts.room().paint, doing, i), doing === 'wall'); return redo(`[data-paint="${i}"]`); }
    if (on('use')) { const { use } = on('use').dataset; acts.use(use); return redo(`[data-use="${use}"]`); }
    if (on('spot')) { const { spot:step } = on('spot').dataset; chosenSpot = (chosenSpot + Number(step) + SPOTS) % SPOTS; return redo(`[data-spot="${step}"]`); }
    if (on('piece')) { const { piece } = on('piece').dataset; acts.arrange(put(acts.room().place, piece, chosenSpot)); return redo(`[data-piece="${piece}"]`); }
    if (on('mix') && doing === 'place') {
      const bought = acts.owned().filter(({ kind }) => kind === 'piece').map(({ id }) => codeOf(id));
      acts.arrange(Array.from({ length:SPOTS }, () => { const i = Math.floor(Math.random() * (FREE + bought.length)); return i < FREE ? String(i) : bought.splice(i - FREE, 1)[0]; }).join('')); return redo('[data-mix]');
    }
    if (on('mix')) { acts.paint(Object.entries(PAINTED).reduce((paint, [part, { length }]) => paintedWith(paint, part, Math.floor(Math.random() * length)), acts.room().paint), true); return redo('[data-mix]'); }
    if (on('furnish')) { ring(null); return acts.furniture(); }
    if (on('invite')) return invite();
    if (on('shut')) return shut();
    if (on('book')) return acts.book(on('book').dataset.book);
    if (chosen) { const person = open; if (person.mine) company.feel(chosen.dataset.status); else greet(person, chosen.dataset.status); return ring(null); }
    if (on('read')) { ring(null); return state.title ? acts.read() : acts.page('shelf'); }
    if (on('swap')) { ring(null); return acts.page('shelf'); }
    if (on('open')) return acts.book(open.bookId);
    if (on('open-title')) return acts.title(open.title);
    if (on('report')) { (open.made ? cast : company).report(open.id); ring(null); return tell('person.reported'); }
    if (on('hush')) { company.hush(open.id); return ring(null); }
    if (part) { const digits = [...cast.look()], i = ORDER.indexOf(part.dataset.part), choices = acts.choices(part.dataset.part); digits[i] = choices[(Math.max(0, choices.indexOf(digits[i])) + Number(part.dataset.step) + choices.length) % choices.length]; cast.dress(digits.join('')); return world?.me(cast.look(), state.title); }
    // The second half of a double click belongs to what the first one opened.
    if (event.target !== view || event.detail > 1 && !touch) return;
    if (dragged) { dragged = false; return; }
    if (travelling) return world?.walk();
    // While names show, a finger may be put on the name itself.
    const named = touch && !box?.dataset.quiet && [...box.children].find(node => { const { left, right, top, bottom } = node.getBoundingClientRect(); return event.clientX >= left && event.clientX <= right && event.clientY >= top - 8 && event.clientY <= bottom + 4; });
    const id = named ? named.dataset.thing : world?.pick(event.clientX, event.clientY), next = targets.find(target => target.id === id);
    // A finger cannot point first: the first touch says what a thing is, the second goes to it.
    if (touch && next && !next.id.startsWith('spot:') && box?.dataset.quiet && pointed !== id) { ring(null); return point(id); }
    if (touch) point(null);
    if (!next?.id.startsWith('spot:')) ring(null); next?.act?.();
  });
  // The same things can be reached from the keyboard, and as a plain list where nothing can be drawn.
  box?.addEventListener?.('click', event => act(event.target.closest('[data-thing]')?.dataset.thing));
  box?.addEventListener?.('focusin', event => point(event.target.closest('[data-thing]')?.dataset.thing));
  box?.addEventListener?.('focusout', () => point(null));

  function dress() {
    const node = get('wardrobe-parts'); if (!node) return;
    node.innerHTML = PARTS.map(part => `<li><button type="button" data-part="${part}" data-step="-1" aria-label="${escapeHtml(`${t(`look.${part}`)} −`)}">◀</button><span>${escapeHtml(t(`look.${part}`))}</span><button type="button" data-part="${part}" data-step="1" aria-label="${escapeHtml(`${t(`look.${part}`)} +`)}">▶</button></li>`).join('');
  }
  // Its things are a plain list only where the world cannot be drawn, or takes too long to come.
  const plain = () => { if (!world && view) document.documentElement.dataset.plain = 'true'; }, late = setTimeout(plain, 15000); late.unref?.();
  atmosphere.world()?.then(made => { clearTimeout(late); if (!made || !view) { plain(); return; } world = made; delete document.documentElement.dataset.plain; light(); settle();
    // Names wait for the first picture, so that they do not hang in an empty sky. A page in the background paints none.
    let shown = false; const built = () => { if (shown) return; shown = true; document.documentElement.dataset.built = 'true'; };
    requestAnimationFrame(() => requestAnimationFrame(built)); setTimeout(built, 500);
  });
  return {
    light, changed:paint, moved:settle, tell, away:inPlace,
    // Out of the door with a book in hand.
    out() { path = ['home']; go('map'); },
    // Straight to a friend's living room, by its link.
    async call(code) { if (!await parlour.visit(code).catch(() => false)) return tell('parlour.gone'); path = ['home', 'map', 'parlour']; arrive(); },
    visit(name) { const again = page === 'world' && name === 'world'; page = name; if (again) back(); else { ring(null); settle(); paint(); } },
    paint(next) { state = next; dress(); light(); paint(); },
    deep:() => path.length > 1 || travelling || Boolean(open),
  };
}
