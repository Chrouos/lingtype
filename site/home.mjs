// The world a visit opens in, and the way everything else is reached: by going up to things.
// A book is taken from the shelf and carried wherever the reader walks, to be read on any seat with whoever is about.
// What shines is what the reader has done: books glow as far as their words are remembered,
// and the fire grows with today's reading.
import { remembered } from './recall.mjs';
import { NOTE, STATUSES } from './company.mjs';
import { LANGUAGES, answers, guestsIn, seated, sights, slotOf } from './moment.mjs';
import { escapeHtml } from './data.mjs';
import { picture } from './pixels.mjs';
import { createRelay } from './relay.mjs';
import { arrange, spread, turns } from './tags.mjs';
import { faceHtml } from './faces.mjs';
import { MOODS, ROUND, TASKS, clockFace, didRound, poseOf, roundAt } from './studying.mjs';
import { createDuel, echo, folk } from './village.mjs';
import { FIXTURES, FREE, PARTS as PAINTED, SPOTS, choiceOf, codeOf, fixed, fixtureLook, mixedSet, optionsOf, pieceOf, refit, put, painted as paintedWith, swatch } from './decor.mjs';

export const PLACES = ['library', 'classroom', 'cafe', 'bookstore', 'beach', 'camp', 'stars', 'greenhouse', 'aquarium'];
// Where each place lies, for a reader whose window cannot draw the world but who sits in it all the same.
export const AT = { library:[-114, -24], camp:[-383, -72], stars:[-217, -211], aquarium:[-22, -300], greenhouse:[181, -340], classroom:[329, -97], cafe:[308, 136], bookstore:[140, 276], beach:[-85, 327] };
const SEATS = 10, ROOMS = [...PLACES, 'parlour'];
// Where the camera stands while a page is open.
const BESIDE = { shop:'home', shelf:'shelf', import:'shelf', notebook:'notebook', history:'board', cat:'cat', public:'library' };
const PARTS = ['hat', 'hair', 'dye', 'skin', 'top', 'legs'], ORDER = ['skin', 'hair', 'dye', 'top', 'legs', 'hat'];

export function createHome({ get, t, language, atmosphere, company, acts, cast, parlour }) {
  let state = { entries:[], share:0, active:false, minutes:0, due:0, books:0, title:'' }, page = null, path = ['home'], counts = {}, world = null, painted = '', targets = [], following = 0, quiet, travelling = false, open = null, greeted = null, told = '', tellTimer, answering = new Map(), answerTimer, walked = false, doing = 'wall', chosenSpot = 0, close = null, beside = null, from = null, spoken = 0;
  const rows = new Map(), joined = new Set(), called = new Set(), finished = new Map(), pages = new Map(), clapped = new Set(); let goneAt = 0, going = null, labels = [], greetedLast = null, crew = null;
  const spot = () => path.at(-1), inPlace = () => ROOMS.includes(spot()), walking = () => spot() === 'town', box = get('world-things'), view = get('view-world'), panel = get('world-ring');
  const say = (key, values) => escapeHtml(t(key, values));

  const relay = createRelay({ get, t, partner:() => nearest(), solo() { const one = nearest(); if (one) playAlone(one); }, send:(action, more) => duel ? alone(action, more) : company.relay(action, more), hushed:id => company.hushed(id), meaning:acts.meaning, reward:acts.relayed, again:() => rival ? playAlone(rival) : playRelay(), done:() => { world?.act('cheer'); company.feel('cheer', ...company.asking); clearTimeout(answerTimer); answerTimer = setTimeout(() => { world?.act(idle()); if (company.seat !== null) company.feel(idle()); }, 7000); }, away:() => tell('relay.away'),
    sound:name => { if (name === 'done') atmosphere.finished(); else if (name) atmosphere.chime(name === 'ready' ? 'sentence' : name); } });
  // With nobody else about, someone out of a book plays along; that game is known to this page only.
  let duel = null, rival = null, beat = null, round = 0;
  const current = () => duel?.state() || company.game;
  // The one out of a book who sits closest, and whether a game waits with nobody in it but the reader.
  const nearest = () => inPlace() && spot() !== 'parlour' ? guests().filter(one => !one.made).sort((a, b) => apart(here(), a.seat) - apart(here(), b.seat))[0] || null : null, waiting = () => !duel && company.game?.phase === 'lobby' && company.game.me === 0 && company.game.players.length < 2;
  function playAlone(person) {
    const { title, pieces } = acts.passage(round++); ring(null); if (pieces.length < 2) return tell('relay.cannot'); if (waiting()) company.relay('quit'); rival = person;
    duel = createDuel({ title, pieces, me:{ id:company.you || 'me', name:t('world.me') }, other:{ id:person.id, name:person.name } }); answer(person.id, 'cheer');
    clearInterval(beat); beat = setInterval(() => { duel?.tick(); if (duel && page === 'world') paint(); }, 200); paint();
  }
  function endAlone() { clearInterval(beat); duel = null; }
  function alone(action, more) { if (action === 'type') duel.type(more.turn, more.typed, more.done); else if (action === 'quit') { endAlone(); rival = null; } paint(); return true; }
  // Joins the game of the place, or opens one with the book in hand from the page it is at.
  const joinable = () => company.game && company.game.phase !== 'done' && company.game.me === null, canPlay = () => inPlace() && company.seat !== null && (spot() !== 'parlour' || parlour.room);
  async function playRelay() { ring(null); endAlone(); rival = null; const book = acts.hand() || acts.firstBook(); if (!joinable() && book && await company.relay('open', { bookId:book.id, spot:book.spot })) return;
    // Somebody else may have been quicker to open one.
    const why = company.problem; await company.relay('look'); if (!joinable() || !await company.relay('join')) tell(why || company.problem || 'relay.cannot'); }
  // Someone on foot is told of a game in the place they stand in, and one press finds them a seat and a turn.
  const nearCall = () => walking() ? company.calls.find(one => one.place === beside) : null;
  async function joinFrom(place) {
    const seat = targets.find(target => target.seat && target.id.startsWith(`seat:${place}:`)); if (!seat) return tell('relay.full');
    going = null; await sitAt(place, Number(seat.id.split(':')[2])); if (joinable()) return playRelay(); if (company.seat !== null) { ring(null); paint(); }
  }
  const opener = () => { const { id, name } = company.game.players[0]; return company.hushed(id) ? '—' : name; };
  const indoors = () => page === 'shop' ? acts.shopSpot() === 'room' : page === 'world' && spot() === 'room';
  function light() {
    if (!world || atmosphere.reading()) return;
    world.clear(); world.people(false);
    remembered(state.entries).forEach(({ level }, i) => world.light(`book${i}`, level));
    world.light('fire', .25 + .75 * state.share); world.light('lamps', state.active || indoors() ? 1 : .65); world.light('slate', state.entries.length ? .8 : .2);
    for (const id of ['candleA', 'candleB']) world.light(id, state.share >= 1 ? 1 : 0);
  }
  // In a place, or on the grass round it.
  const standsAt = name => world.far(`ground:${name}`) < (name === 'library' ? 1 : 12);
  function go(next) { path.push(next); arrive(); }
  // ---- on foot: out of the door, or up from a seat, and on from there
  function stand() {
    if (!world || travelling) return false; const seat = inPlace() ? company.seat : null, playing = relay.shown && current()?.phase !== 'done', alone = duel && rival;
    world.out(seat); path = ['home', 'town']; beside = from = null; arrive(); if (playing) tell(alone ? 'duel.stood' : 'relay.stood', { name:alone?.name }); return true;
  }
  // Keys and clicks on the ground both start a walk from wherever the reader is.
  const canWalk = () => world && page === 'world' && !travelling && (['home', 'room', 'town'].includes(spot()) || inPlace());
  // By the signpost, down the garden and on to the road round the house.
  function leaveHome() { stroll([68 + Math.random() * 30, 128 + Math.random() * 8]); }
  function stroll(point) { if (!point || !canWalk() || !walking() && !stand()) return; walked = true; going = null; world.stroll(point, false); company.sync(); }
  const KEYS = { ArrowUp:[0, 1], KeyW:[0, 1], ArrowDown:[0, -1], KeyS:[0, -1], ArrowLeft:[-1, 0], KeyA:[-1, 0], ArrowRight:[1, 0], KeyD:[1, 0] }, down = new Set();
  function steer(run) { let x = 0, y = 0; for (const code of down) { x += KEYS[code][0]; y += KEYS[code][1]; } world?.steer(Math.sign(x), Math.sign(y), run); }
  const typing = target => target?.closest?.('input,textarea,select,[contenteditable]'), free = event => page === 'world' && !atmosphere.reading() && !typing(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing && !document.querySelector('dialog[open]');
  globalThis.document?.addEventListener?.('keydown', event => {
    if (!free(event) || relay.key(event)) return;
    if (KEYS[event.code]) { if (!canWalk() || !walking() && !stand()) return; event.preventDefault(); walked = true; going = null; if (open) ring(null); const first = !down.size; down.add(event.code); steer(event.shiftKey); if (first) company.sync(); }
    else if (event.code === 'KeyE' && close && walking() && !event.repeat) { event.preventDefault(); act(close); }
    else if (event.key === 'Enter' && !get('talk')?.hidden && !event.target.closest?.('button,a,summary')) { event.preventDefault(); get('talk-text').focus(); }
  });
  // From the book: Shift and Enter to answer, and back to the same letter afterwards.
  globalThis.document?.addEventListener?.('keydown', event => { if (event.key === 'Enter' && event.shiftKey && event.target?.id === 'typing' && page === 'practice' && !get('talk')?.hidden) { event.preventDefault(); event.stopPropagation(); get('talk-text').focus(); } }, true);
  const done = field => { field.blur(); if (page === 'practice') get('typing')?.focus({ preventScroll:true }); else relay.resume(); };
  globalThis.document?.addEventListener?.('keyup', event => { if (down.delete(event.code)) { steer(event.shiftKey); if (!down.size) company.sync(); } });
  globalThis.addEventListener?.('blur', () => { down.clear(); steer(false); });
  get('talk')?.addEventListener?.('submit', event => { event.preventDefault(); const field = get('talk-text'), text = field.value; if (!text.trim()) return done(field); field.value = ''; done(field); const all = channel === 'world' && !get('talk-channel').hidden; company.speak(text, all).then(done => { if (done) { if (all) return; const heard = guests().find(one => one.line && !one.made && echo(one.line, text).done); return heard ? signedBy(heard) : reply(); } if (!field.value) field.value = text; if (page === 'practice') company.mention('', '', t(company.problem || 'place.offline')); }); });
  get('talk-text')?.addEventListener?.('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); done(event.target); } });
  get('talk-log')?.addEventListener?.('click', event => { if (event.target.closest('[data-past]')) return showPast(!opened()); const spoke = event.target.closest('[data-speaker]')?.dataset.speaker; if (spoke) return speaker(spoke); const id = event.target.closest('[data-clap]')?.dataset.clap, person = id && [...company.people, ...company.around].find(one => one.id === id); if (person) { finished.delete(id); clapped.add(id); greet(person, 'cheer'); paint(); }
    const join = event.target.closest('[data-join]')?.dataset.join, line = join && company.said().find(one => one.key === join); if (line) { joined.add(join); const from = [...company.people, ...company.around].find(one => one.id === line.id); if (from) greet(from, 'cheer'); if (line.join.startsWith('home:')) visitHome(line.join.slice(5)); else joinReading(line.join); } });
  // Reading along happens side by side: whoever is still on the road takes a seat first, where the others are.
  async function joinReading(page) {
    if (walking() && !travelling) {
      const there = company.around.find(person => person.seat !== null && PLACES.includes(person.place))?.place || (PLACES.includes(beside) ? beside : lively().name);
      const taken = new Set([...company.around.filter(person => person.place === there && person.seat !== null), ...guests(there)].map(person => person.seat)), free = Array.from({ length:SEATS }, (_, seat) => seat).find(seat => !taken.has(seat));
      if (free !== undefined) { going = null; await sitAt(there, free); ring(null); }
    }
    acts.together(page);
  }
  // A phone's keyboard covers the foot of the window, so what stands there moves up with it.
  for (const change of ['resize', 'scroll']) globalThis.visualViewport?.addEventListener?.(change, () => { const { height, offsetTop } = visualViewport; document.documentElement.style.setProperty('--keys', `${Math.max(0, Math.round(innerHeight - height - offsetTop))}px`); });
  // Whoever is out of a book and near enough turns round and says something from it. With real readers about they leave the talking to them.
  function reply() {
    const place = here(), min = Date.now() - 60000, close = one => { const at = me(), it = one.x === undefined ? one.place && one.seat !== null ? world?.seatAt(one.place, one.seat) : null : one; return !at || !it || Math.hypot(at.x - it.x, at.z - it.z) < 90; };
    // Only those who are near and talking count: someone silent at the far end of the town answers nobody.
    const others = [...company.people, ...company.around].filter(person => person.id !== company.you && close(person) && company.said().some(line => line.id === person.id && !line.did && line.at > min)).length;
    if (!place || !guests().length) { const i = folk.findIndex((_, i) => walking() && world?.far(`folk:${i}`) < 160 && !folk.some((_, j) => world.far(`folk:${j}`) < world.far(`folk:${i}`))); if (i >= 0 && !others) setTimeout(() => meet(i), 1000); return; }
    const near = guests().map(one => ({ one, far:apart(place, one.seat) })).filter(({ one, far }) => far < 90 && (one.line || answers[one.id])).sort((a, b) => a.far - b.far).map(({ one }) => one); if (!near.length) return;
    if (others && spoken % 3) { spoken++; return; }
    const one = near[spoken++ % near.length], i = Math.max(0, LANGUAGES.indexOf(language())), second = answers[one.id], [line, means] = second && spoken % 2 ? [second[0], second[1][i]] : [one.line, one.meaning];
    setTimeout(() => { if (here() !== place) return; answer(one.id, 'wave'); company.voice(one.id, means ? `${line}\n${means}` : line, one.name); }, 1300);
  }
  // Someone of the town stops, turns round and says an everyday thing, with what it means under it.
  const met = new Map();
  function meet(i) {
    const { name, lines } = folk[i], code = Math.max(0, LANGUAGES.indexOf(language())), n = met.get(i) ?? Math.floor(Math.random() * lines.length), [line, means] = lines[n % lines.length]; met.set(i, n + 1);
    world?.greet(i); company.voice(`folk:${i}`, `${line}\n${means[code]}`, name[code]); if (atmosphere.aloud()) atmosphere.hear(line); world?.act('wave'); clearTimeout(answerTimer); answerTimer = setTimeout(() => world?.act(idle()), 4000);
  }
  // What each place has can be tried out as well as looked at.
  const TRIED = { cafe:['tune', ['#ffd36e', '#ff9fb4', '#8fa8f2']], classroom:['sentence', ['#ffffff', '#dfe9ff']], aquarium:['splash', ['#ff9fd0', '#8fdcf2', '#c9b4ff'], true], greenhouse:['splash', ['#a9dcf0', '#dff4ff'], true], camp:['crackle', ['#ff9a3c', '#ffd66e', '#ff6f3c']], beach:['crackle', ['#ff9a3c', '#ffd66e', '#ff6f3c']], stars:['present', ['#fff6dc', '#cfe0ff']] };
  function trySight(place) {
    const i = Math.max(0, LANGUAGES.indexOf(language())), sight = sights[place], [sound, colors, falls] = TRIED[place]; atmosphere.chime(sound); world?.spark(`sight:${place}`, colors, falls); if (place === 'stars') atmosphere.shower();
    if (place === 'cafe') { world?.act('music'); if (company.seat !== null || walking()) company.feel('music'); clearTimeout(answerTimer); answerTimer = setTimeout(() => { world?.act(idle()); if (company.seat !== null || walking()) company.feel(idle()); }, 5000); }
    ring({ thing:'sight', title:sight.title, html:`<p class="ring-name">${escapeHtml(sight.name[i])}</p><p class="ring-line" lang="en">“${escapeHtml(sight.line)}”</p><details><summary>${say('person.meaning')}</summary><p>${escapeHtml(sight.means[i])}</p></details><p class="ring-from">${say('sight.from', { title:sight.title })}</p><div class="ring-row"><button type="button" class="main" data-open-title>${say('person.openBook')}</button></div>` });
  }
  const sightOf = place => sights[place] ? [{ id:`sight:${place}`, name:sights[place].name[Math.max(0, LANGUAGES.indexOf(language()))], act:() => trySight(place) }] : [];
  // The fire flares up for whoever pokes it, and tells of today.
  let poked; function poke() { atmosphere.chime('crackle'); world?.light('fire', 1.7); world?.spark('fire', ['#ff9a3c', '#ffd66e', '#ff6f3c']); clearTimeout(poked); poked = setTimeout(() => { if (!atmosphere.reading()) world?.light('fire', .25 + .75 * state.share); }, 1900); tell('world.fireWarm', { n:state.minutes }); }
  function wish() { atmosphere.chime('splash'); world?.spark('well', ['#a9dcf0', '#ffe08a', '#dff4ff'], true); tell('well.wish'); acts.wished(); }
  const apart = (place, seat) => { const me = company.seat !== null && inPlace() ? world?.seatAt(place, company.seat) : world?.at(), it = world?.seatAt(place, seat); return me && it ? Math.hypot(me.x - it.x, me.z - it.z) : 0; };
  // The place whose people and seats are at hand: the one sat in, or the one walked past.
  const here = () => inPlace() ? spot() : walking() ? beside : null;
  // Along the road, on foot. Clicking on the way hurries.
  async function travel(name) {
    if (travelling) return; const onFoot = walking(), flying = spot() === 'map'; travelling = true; ring(null); paint(); if (page === 'world') atmosphere.at('map');
    try { await (flying ? world?.fly(name) : world?.walk(name)); } finally { travelling = false; }
    // The way to a place is walked, so one is on foot there and free to look about.
    if (world && PLACES.includes(name)) { world.out(null); path = ['home', 'town']; beside = from = null; arrive(); company.sync(); return; }
    path = name === 'home' ? ['home'] : ['home', onFoot ? 'town' : 'map', name]; arrive();
  }
  function back() {
    if (travelling) { world?.walk(); return; }
    // Without its panel, furnishing is over too.
    if (open && spot() !== 'room') return ring(null);
    // Up from a seat one is on foot again, right there.
    if (inPlace() && path.at(-2) === 'town') return stand();
    if (path.length > 1) path.pop();
    arrive();
  }
  // Coming into an open living room one takes a free seat, so that whoever is there sees who came.
  async function takeSeat(seat = 0) {
    await company.sync();
    for (; seat < SEATS && spot() === 'parlour' && company.place === 'home' && company.seat === null; seat++) if (!company.people.some(person => person.seat === seat)) await company.sit(seat);
  }
  // How many sit where, kept up to date for as long as the map is open.
  let counting;
  function tally() {
    clearTimeout(counting); if (page !== 'world' || spot() !== 'map' && !walking()) return;
    if (!document.hidden) company.counts().then(({ places }) => { counts = places || {}; if (page === 'world') paint(); });
    if (spot() === 'map') counting = setTimeout(tally, 10000);
  }
  function arrive() {
    if (duel) { endAlone(); rival = null; }
    answering.clear(); greeted = null; told = '';
    if (spot() === 'parlour') { company.enter('home', parlour.room); if (parlour.room) takeSeat(); } else if (inPlace()) company.enter(spot()); else if (walking()) company.enter('town'); else company.leave();
    // Past the road, a friend's house is behind.
    if (['home', 'map', 'town'].includes(spot())) parlour.goHome();
    if (spot() !== 'me') cast.done(); else cast.paint();
    tally();
    ring(null); settle(); if (spot() === 'room') decorate();
  }
  // While something is chosen at the foot of the window, the place moves up out of its way.
  // In a wide window it is chosen at the right, and the place moves over instead.
  // A room being furnished stays where it is while its panel is put away for a better look.
  const SIDE = 372, sideways = () => page === 'world' && (spot() === 'room' || open && open.thing !== 'carried') && globalThis.innerWidth > 900 && innerWidth > innerHeight;
  const raise = () => { world?.dock?.(sideways() ? SIDE : 0); world?.lift(sideways() ? 0 : page === 'shop' ? acts.shopSpot() === 'cat' ? .04 : .24 : page === 'world' && spot() === 'me' ? globalThis.innerWidth < 700 && innerHeight > innerWidth ? .26 : 0 : relay.shown ? .16 : page === 'world' && spot() === 'map' && globalThis.innerWidth <= 700 ? .12 : page === 'world' && spot() === 'room' ? .16 : page === 'world' && open && open.thing !== 'carried' && (innerWidth <= 700 || !open.mine && !open.thing) ? .16 : 0); };
  function settle() {
    // Where nothing can be drawn there is still the list of things to go to.
    if (!world) return paint();
    world.host(parlour.host ? parlour.host.room : acts.room(), parlour.host?.room?.pet);
    // From a seat every page opens over the place itself.
    world.go(page === 'world' || inPlace() || walking() && page !== 'practice' ? spot() : page === 'practice' ? 'home' : page === 'shop' ? acts.shopSpot() : BESIDE[page] || 'home');
    // Paint is chosen by good light.
    if (!atmosphere.reading()) world.light('lamps', state.active || indoors() ? 1 : .65);
    raise(); world.pose(page === 'shop' && acts.shopSpot() === 'me' || page === 'world' && spot() === 'me' ? 'wave' : null);
    atmosphere.at(inPlace() || spot() === 'map' ? spot() : walking() ? beside || 'map' : null);
    // On arriving everything says its name once; after that a thing is named when it is pointed at.
    // At home only a reader who is there for the first time, or has no pointer to ask with, is shown them all.
    if (box) { clearTimeout(quiet); if (spot() === 'map') delete box.dataset.quiet; else if (['home', 'room', 'town'].includes(spot()) && !state.first && !globalThis.matchMedia?.('(hover:none)').matches) box.dataset.quiet = 'true'; else { delete box.dataset.quiet; quiet = setTimeout(() => { box.dataset.quiet = 'true'; }, 4500); } }
    paint();
  }

  // ---- who is here
  function guests(place = here()) {
    if (!PLACES.includes(place)) return [];
    const i = Math.max(0, LANGUAGES.indexOf(language()));
    return seated(present(place), guestsIn(place, PLACES, SEATS, slotOf(), cast.here(place))).map(one => ({ ...one, resident:true, ...(one.made ? {} : { name:one.name[i], meaning:one.means[i] }), ...(place === 'classroom' ? { status:roundAt().focus ? 'write' : 'tea' } : {}), ...(duel && rival?.id === one.id && duel.state().phase === 'play' && duel.state().who === 1 ? { status:'write' } : {}), ...(answering.has(one.id) ? { status:answering.get(one.id), to:company.you } : {}) }));
  }
  // Real readers on the seats of a place, seen from a seat among them or from the street.
  const present = place => inPlace() && place === spot() ? company.people : company.around.filter(person => person.place === place && person.seat !== null);
  // Every island in sight has its people, so from the bridge one sees who is there.
  const elsewhere = () => { const at = me(); return at ? PLACES.filter(name => name !== here() && name !== 'parlour' && world.far(`ground:${name}`, at) < 260).map(name => [name, [...company.around.filter(person => person.place === name && person.seat !== null), ...guests(name)]]) : []; };
  const me = () => walking() ? world?.at() : company.seat !== null && inPlace() && spot() !== 'parlour' ? world?.seatAt(spot(), company.seat) : null;
  const onSeats = () => here() ? [...present(here()).map(person => ({ ...person, mine:person.id === company.you })), ...guests()] : [];
  const walkers = () => inPlace() || walking() ? spread(company.around.filter(person => person.seat === null), walking() ? world?.at() : null).map(person => ({ ...person, onFoot:true })) : [];
  const myself = () => walking() ? [{ id:company.you || 'me', mine:true, onFoot:true, name:t('world.me'), status:company.status, note:company.note, mood:company.mood, seat:null, of:0, title:'' }] : [];
  const everyone = () => [...onSeats(), ...walkers(), ...myself()];
  function people() { return everyone().filter(person => !(walking() && world?.homely) || person.mine || person.onFoot && world.homelike(person.x, person.z)).map(person => ({ id:person.onFoot ? person.mine ? 'self' : `walker:${person.id}` : `seat:${here()}:${person.seat}`, person, name:person.name, act:() => ring(person) })); }
  // Someone's page has turned: that is worth a cheer for a little while.
  function follows() {
    const now = Date.now(), about = [...company.people, ...company.around];
    // A page turned while somebody was out of sight is old news.
    for (const id of [...pages.keys()]) if (!about.some(person => person.id === id)) pages.delete(id);
    for (const { id, name, title, at, of } of about) {
      const was = pages.get(id); pages.set(id, { title, at });
      if (!was || !of || was.title !== title || !was.at || at !== was.at + 1) continue;
      finished.set(id, now + 8000); setTimeout(paint, 8100);
      // This runs while everything is drawn, so the message is only put down for it.
      if (id !== company.you && !company.hushed(id)) { clapped.delete(id); company.mention(id, name, t('talk.finished'), true); told = t('person.finished', { name }); clearTimeout(tellTimer); tellTimer = setTimeout(() => { told = ''; paint(); }, 7000); }
    }
    for (const [id, until] of finished) if (until <= now) finished.delete(id);
  }
  // Out walking, only what is within reach can be gone up to.
  function street() {
    const inside = world.homely, at = world.at(), place = inside ? null : beside, list = people(), taken = new Set(onSeats().map(one => one.seat)), reach = (id, room) => world.far(id) < room;
    if (place && place !== 'parlour') list.push(...Array.from({ length:SEATS }, (_, seat) => seat).filter(seat => !taken.has(seat)).map(seat => ({ id:`seat:${place}:${seat}`, name:t('place.sit'), seat:true, act:() => sitAt(place, seat) })));
    if (place === 'bookstore') list.push({ id:'shelves', name:t('place.bookstore.find'), act:acts.store });
    if (place === 'parlour') list.push({ id:'ground:parlour', name:t(parlour.code ? 'parlour.mineOpen' : 'parlour.mine'), act:() => travel('parlour') });
    list.push(...sightOf(place));
    if (!inside) { const i = Math.max(0, LANGUAGES.indexOf(language())); folk.forEach(({ name }, n) => { if (world.far(`folk:${n}`) < 110) list.push({ id:`folk:${n}`, name:name[i], person:{ id:`folk:${n}`, name:name[i], resident:true, folk:true, line:'' }, act:() => meet(n) }); }); if (world.far('well') < 70) list.push({ id:'well', name:t('well.name'), act:wish }); }
    // Places in sight say their name, so nobody takes one for another.
    if (!inside) for (const name of PLACES) if (name !== place && world.far(`ground:${name}`) < 220) list.push({ id:`ground:${name}`, name:t(`place.${name}`), sign:true, act:() => { going = null; world.lead(name); company.sync(); } });
    if (!inside && place !== 'parlour' && world.far('ground:parlour') < 220) list.push({ id:'ground:parlour', name:t('parlour.mine'), sign:true, act:() => { going = null; world.lead('parlour'); company.sync(); } });
    list.push({ id:'cat', name:acts.petName(), act:() => atmosphere.pet() });
    if (Math.hypot(at.x - 20, at.z - 30) < 260) list.push(...homely().filter(({ id }) => !['cat', 'me', 'room', 'library'].includes(id) && (inside ? !id.startsWith('cottage') : id !== 'road')).filter(({ id }) => reach(id, 70)), ...(!inside && reach('door', 70) ? [{ id:'door', name:t('place.library.find'), act:acts.library }] : []));
    return list;
  }
  async function sitAt(place, seat) {
    path = ['home', 'town', place]; ring(null); cast.refresh(); await company.sit(seat, place); if (spot() !== place) return;
    // Somebody was quicker: still on foot, beside the same seat.
    if (company.seat === null) { const why = company.problem; path = ['home', 'town']; company.enter('town'); settle(); if (why) tell(why); return; }
    settle(); const me = everyone().find(person => person.mine); if (me) ring(me);
  }
  // Where most people are; with nobody anywhere, the place of the day, so that the first two still meet.
  // With nobody about anywhere, everyone is sent to the same place, so that they meet.
  function lively() { const most = PLACES.reduce((best, name) => (counts[name] || 0) > (counts[best] || 0) ? name : best, PLACES[0]); return counts[most] ? { name:most, key:'place.lively' } : { name:'classroom', key:'place.gather' }; }
  function list() {
    if (travelling) return [];
    // A book's own page counts as the reader too, but lies over the place.
    if (page !== 'world') return page === 'practice' && atmosphere.reading() && inPlace() ? people().filter(({ person }) => !person.onFoot || world?.far(`ground:${spot()}`, person) < 4) : [];
    if (walking()) return world?.at() ? street() : [];
    if (arranging()) return Array.from({ length:SPOTS }, (_, i) => ({ id:`spot:${i}`, name:t(`spot.${i}`), act() { chosenSpot = i; decorate(); } }));
    if (spot() === 'map') return [{ id:'ground:home', name:t('world.title'), act:() => travel('home') }, ...PLACES.map(name => ({ id:`ground:${name}`, name:[t(`place.${name}`), counts[name] ? t('place.count', { n:counts[name] }) : '', name === lively().name ? t(lively().key) : ''].filter(Boolean).join(' · '), act:() => travel(name) })), { id:'ground:parlour', name:t(parlour.code ? 'parlour.mineOpen' : 'parlour.mine'), act:() => travel('parlour') }];
    if (inPlace()) {
      const here = people(), taken = new Set(here.map(one => one.person.seat));
      return [...here, ...Array.from({ length:SEATS }, (_, seat) => seat).filter(seat => !taken.has(seat)).map(seat => ({ id:`seat:${spot()}:${seat}`, name:t('place.sit'), seat:true, act:() => company.sit(seat).then(() => { const me = everyone().find(person => person.mine); if (me) ring(me); }) })),
        ...(spot() === 'library' ? [{ id:'door', name:t('place.library.find'), act:acts.library }] : spot() === 'parlour' ? parlourThings() : spot() === 'bookstore' ? [{ id:'shelves', name:t('place.bookstore.find'), act:acts.store }] : []), ...sightOf(spot())];
    }
    if (spot() === 'me') return [];
    return homely();
  }
  function homely() {
    // From the house neither the library nor the street is in sight.
    const indoorsOnly = world && spot() === 'home';
    return [
      ...(state.title ? [{ id:'chair', name:t(state.first ? 'home.first' : 'home.continue', { title:state.title }), act:acts.read }] : []),
      { id:'shelf', name:t('home.books', { n:state.books }), act:() => acts.page('shelf') }, { id:'slate', name:t('nav.notebook'), act:() => acts.page('notebook') },
      { id:'fire', name:state.due ? t('home.due', { n:state.due }) : t(state.active && !state.minutes ? 'world.fireLit' : 'world.fire', { n:state.minutes }), act:state.due ? acts.review : poke },
      { id:'cat', name:acts.petName(), act:() => { atmosphere.pet(); acts.page('cat'); } },
      spot() === 'room' && open ? { id:'room', name:t('decor.title'), act:decorate } : { id:'room', name:t('decor.enter'), act:() => go('room') },
      ...(spot() === 'room' && open ? [] : [{ id:'board', name:t('home.board'), act:() => acts.page('history') }, { id:'me', name:t('world.me'), act:() => go('me') }, { id:'stall', name:t('shop.title'), act:() => acts.page('shop') }, ...(indoorsOnly ? [] : [{ id:'library', name:t('public.title'), act:() => travel('library') }]), { id:'road', name:t('world.road'), way:true, act:() => world ? leaveHome() : go('map') }, { id:'balloon', name:t('world.balloon'), way:true, act:() => go('map') }, ...(indoorsOnly ? [] : world?.cottages || []).map((id, i) => ({ id, name:t('world.cottage'), seat:true, aside:true, act:() => tell(`cottage.${i % 4}`) }))]),
    ];
  }
  function parlourThings() {
    const host = parlour.host;
    if (host) return [{ id:'case', name:host.books.length ? t('parlour.books', { name:host.name, n:host.books.length }) : t('parlour.shelf', { name:host.name }), act:() => ring({ thing:'case', html:shelfHtml(host) }) }, ...(host.room?.pet ? [{ id:'friend', name:t(`ware.${host.room.pet}`), act:() => tell('parlour.petted', { name:t(`ware.${host.room.pet}`) }) }] : [])];
    return [{ id:'case', name:t('home.books', { n:state.books }), act:() => acts.page('shelf') }, { id:'door2', name:t(parlour.code ? 'parlour.doorOpen' : 'parlour.doorShut'), act:() => ring({ thing:'door2', html:doorHtml() }) }];
  }
  // Inside the house: paint for the walls, the boards and the floor, a picture, and whatever was bought.
  const arranging = () => open?.thing === 'room' && doing === 'place' && page === 'world';
  const pieceName = code => t(pieceOf(code) ? `ware.${pieceOf(code)}` : `piece.${code}`);
  function decorate() { ring({ thing:'room', html:decorHtml() }); paint(); point(null); }
  // The furniture of the house, one piece after another, and last whatever was bought to cover it.
  const FITTED = [...Object.keys(FIXTURES), 'covers']; let fitting = 0;
  function decorHtml() {
    const room = acts.room(), part = FITTED[fitting], fitName = (part, i) => t(i ? 'set.style' : 'set.none', { n:i }), tabs = [...Object.keys(PAINTED), 'furniture', 'place'], own = acts.owned();
    const choice = (data, pressed, label, look) => `<button type="button" ${data} aria-pressed="${pressed}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${look}</button>`;
    const choices = doing === 'place' ? [...Array.from({ length:FREE }, (_, i) => String(i)), ...own.filter(({ kind }) => kind === 'piece').map(({ id }) => codeOf(id))].map(code => choice(`data-piece="${code}"`, room.place[chosenSpot] === code, pieceName(code), picture(pieceOf(code) || `piece-${code}`)))
      : doing === 'furniture' && part !== 'covers' ? optionsOf(part).map(i => choice(`data-fit="${i}"`, fixed(room.set, part) === i, fitName(part, i), i ? fixtureLook(part, i, room) : picture('piece-0')))
      : doing === 'furniture' ? own.filter(({ kind }) => kind !== 'piece').map(({ id, kind }) => choice(`data-use="${id}"`, room[kind] === id, t(`ware.${id}`), picture(id)))
      : PAINTED[doing].map((_, i) => choice(`data-paint="${i}"`, choiceOf(room.paint, doing) === i && !(doing === 'wall' && room.wall !== 'wall'), `${t(`decor.${doing}`)} ${i + 1}`, swatch(doing, i)));
    return `<p class="ring-name">${say('decor.title')}</p><div class="ring-tabs" role="group" aria-label="${say('decor.title')}">${tabs.map(name => `<button type="button" data-doing="${name}" aria-pressed="${doing === name}">${say(`decor.${name}`)}</button>`).join('')}</div>${doing === 'place' ? `<div class="ring-spot"><button type="button" data-spot="-1" aria-label="${say('spot.back')}">◀</button><p role="status"><b>${say(`spot.${chosenSpot}`)}</b> · ${escapeHtml(pieceName(room.place[chosenSpot]))}</p><button type="button" data-spot="1" aria-label="${say('spot.next')}">▶</button></div>` : doing === 'furniture' ? `<div class="ring-spot"><button type="button" data-fitting="-1" aria-label="${say('set.back.go')}">◀</button><p role="status"><b>${say(`set.${part}`)}</b>${part === 'covers' ? '' : ` · ${escapeHtml(fitName(part, fixed(room.set, part)))}`}</p><button type="button" data-fitting="1" aria-label="${say('set.next.go')}">▶</button></div>` : ''}<div class="ring-choices">${choices.join('')}</div><div class="ring-row"><button type="button" data-mix>${say('decor.mix')}</button>${doing === 'place' || doing === 'furniture' ? `<button type="button" data-clear>${say('decor.clear')}</button>` : ''}<button type="button" data-furnish>${say('decor.shop')}</button></div>`;
  }
  function again(selector) { const text = panel.querySelector('[data-note] input')?.value; ring(open); const input = panel.querySelector('[data-note] input'); if (input && text !== undefined) input.value = text; panel.querySelector(selector)?.focus({ preventScroll:true }); paint(); }
  function redo(selector) { decorate(); panel.querySelector(selector)?.focus({ preventScroll:true }); }
  const shelfHtml = host => `<p class="ring-from">${say('parlour.stats', { name:host.name, minutes:host.stats?.minutes || 0, days:host.stats?.days || 0 })}</p><ul class="ring-books">${host.books.map(book => `<li><button type="button" data-book="${escapeHtml(book.id)}">${escapeHtml(book.title)}</button></li>`).join('') || `<li>${say('parlour.noBooks')}</li>`}</ul>`;
  const doorHtml = () => `<p class="ring-from">${say(parlour.code ? 'parlour.openNote' : 'parlour.shutNote')}</p><div class="ring-row"><button type="button" class="main" data-invite>${say(parlour.code ? 'parlour.copy' : 'parlour.open')}</button>${parlour.code ? `<button type="button" data-shut>${say('parlour.close')}</button>` : ''}</div>`;
  // Opens the door if it is shut, and hands over the link either way.
  async function invite() {
    ring(null);
    try { await parlour.open(); } catch { return tell('parlour.fail'); }
    const seat = company.seat ?? 0; company.enter('home', parlour.room); takeSeat(seat); paint(); tell(await acts.copy(parlour.link) ? 'parlour.copied' : 'share.copyFail', { url:parlour.link });
  }
  async function visitHome(code) { if (!await parlour.visit(code).catch(() => false)) return tell('parlour.gone'); if (page !== 'world') acts.page('world'); path = ['home', 'map', 'parlour']; arrive(); }
  // Asks one person home: the door opens, and only they are told where it is.
  async function askHome(person) {
    ring(null); if (company.seat === null && !walking()) return tell('person.sitFirst');
    try { await parlour.open(); } catch { return tell('parlour.fail'); }
    company.feel('invite', person.id, `home:${parlour.code}`); world?.act('wave'); clearTimeout(answerTimer); answerTimer = setTimeout(() => { world?.act(idle()); company.feel(idle()); }, 15000);
    tell('parlour.asked', { name:person.name });
    // Once the invitation has had time to arrive, one press takes the host there as well.
    setTimeout(() => { if (company.you && parlour.code && !(spot() === 'parlour' && !parlour.host)) company.mention(company.you, t('world.me'), t('parlour.mineOpen'), false, `home:${parlour.code}`); }, 5000);
  }
  async function shut() { ring(null); try { await parlour.close(); } catch { return tell('parlour.fail'); } company.enter('home', ''); paint(); tell('parlour.closed'); }
  // Said for a while, whatever else changes meanwhile.
  function tell(key, values) { told = t(key, values); clearTimeout(tellTimer); tellTimer = setTimeout(() => { told = ''; paint(); }, 7000); paint(); }
  const bookOf = person => person.title || (person.of ? t('place.ownBook') : '');
  const rank = person => person.level && !person.resident ? `<small class="tag-level">${say('level.short', { n:person.level })}</small>` : '';
  function tag({ person, name }) {
    if (!person) return escapeHtml(name);
    const quiet = hushed() && !person.mine, said = quiet ? '' : company.saying(person.id), last = said ? '' : !quiet && company.last(person.id) || person.note, done = finished.has(person.id);
    const at = person.task && person.seat !== null ? t('task.for', { task:t(`task.${person.task}`), n:person.minutes || 0 }) : '', own = at && person.task !== 'read';
    const book = person.folk || own ? '' : person.resident ? t(person.made ? 'person.made' : 'person.fromBook') : bookOf(person);
    return `${said ? `<span class="tag-said">${escapeHtml(said)}</span>` : ''}${done ? `<span class="tag-done">${picture('cheer')}${say(person.mine ? 'person.doneMine' : 'person.done')}</span>` : ''}${last || person.mood ? `<span class="tag-note">${person.mood ? picture(`mood-${person.mood}`) : ''}${escapeHtml(last)}</span>` : ''}<span class="tag-name">${person.mood ? `<i class="tag-mood">${picture(`mood-${person.mood}`)}</i>` : ''}${picture(person.status)}${escapeHtml(person.mine ? t('world.me') : name)}${rank(person)}</span>${at ? `<span class="tag-task">${escapeHtml(at)}</span>` : ''}${book ? `<span class="tag-book">${escapeHtml(book)}</span>` : ''}${person.of && !own ? `<span class="tag-page">${say('book.partOf', { n:person.at, total:person.of })}</span>` : ''}`;
  }
  // With many about, names are short, and each in turn shows what they are at and how they feel.
  function crowd() {
    const about = targets.filter(target => target.person && !target.person.mine).map(target => target.person), narrow = globalThis.innerWidth < 700, brief = new Set(about.length > (narrow ? 2 : 5) ? about.map(person => person.id) : []);
    return { brief, now:turns(about.filter(person => brief.has(person.id) && (person.note || person.mood)).map(person => person.id), narrow ? 1 : 2) };
  }
  // A narrow window cannot show every island at once, so there they are listed as well, the liveliest first.
  let listed = '';
  function mapList() {
    const list = get('map-list'); if (!list) return; list.hidden = !(page === 'world' && spot() === 'map' && !travelling);
    const html = list.hidden ? '' : [...PLACES].sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || (b === 'classroom') - (a === 'classroom')).concat('parlour', 'home').map(name => `<button type="button" data-goto="${name}"${name === lively().name ? ' class="main"' : ''}><span>${say(name === 'home' ? 'world.title' : name === 'parlour' ? 'parlour.mine' : `place.${name}`)}</span>${counts[name] ? `<small>${say('place.count', { n:counts[name] })}</small>` : ''}</button>`).join('');
    if (html === listed) return; const focused = list.contains?.(document.activeElement) && document.activeElement.dataset.goto; list.innerHTML = listed = html; if (focused) list.querySelector(`[data-goto="${focused}"]`)?.focus({ preventScroll:true });
  }
  get('map-list')?.addEventListener?.('click', event => { const name = event.target.closest('[data-goto]')?.dataset.goto; if (name) targets.find(target => target.id === `ground:${name}`)?.act(); });
  function message() {
    if (page !== 'world' || travelling) return '';
    if (told) return told;
    if (company.problem) return t(company.problem);
    if (spot() === 'map') return t(state.title ? 'world.where' : 'world.noBook', { title:state.title });
    if (spot() === 'home') return state.first ? t(touch || globalThis.matchMedia?.('(hover:none)').matches ? 'world.welcomeTap' : 'world.welcome') : walked || !world ? '' : t(touch ? 'walk.outTap' : 'walk.out');
    if (greeted) return greeted;
    if (walking()) { const it = close && targets.find(target => target.id === close); return it ? t(touch ? 'walk.tap' : 'walk.near', { name:it.person ? it.person.name : it.name }) : t(touch ? 'walk.touch' : 'walk.keys'); }
    return inPlace() && company.seat === null ? t('place.pick', { place:spot() !== 'parlour' ? t(`place.${spot()}`) : parlour.host ? t('parlour.of', { name:parlour.host.name }) : t('parlour.mine') }) : '';
  }
  // Someone turns to the reader: said once, for as long as they do.
  function greetings() {
    const from = [...company.people, ...company.around].find(person => person.to && person.to === company.you && person.id !== company.you && !company.hushed(person.id));
    greeted = from ? t('person.greets', { name:from.name, what:t(`status.${from.status || 'wave'}`) }) : null;
    if (from && ['heart', 'laugh', 'dance', 'tea', 'cheer'].includes(from.status)) greeted = t(`greet.${from.status}`, { name:from.name });
    if (from?.asks) greeted = t(from.asks.startsWith('home:') ? 'parlour.asks' : 'together.asks', { name:from.name });
    if (greeted && greeted !== greetedLast) { company.mention(from.id, '', greeted, false, from.asks); if (page === 'practice') acts.announce(greeted); } greetedLast = greeted;
  }
  function paint() {
    if (!box || !view) return;
    if (inPlace() || walking()) { greetings(); follows(); }
    const game = joinable() && company.game.phase === 'lobby' && !called.has(company.game.id) && company.game;
    // Whoever drops out of a running relay is missed by the others in it.
    const running = company.game?.phase === 'play' ? company.game : null;
    if (running && crew?.id === running.id) for (const one of crew.players) if (one.id && one.id !== company.you && !company.hushed(one.id) && !running.players.some(player => player.id === one.id)) company.mention(one.id, one.name, t('relay.wentOut'));
    crew = running && { id:running.id, players:running.players };
    if (game) { called.add(game.id); company.mention(game.players[0].id, '', t('relay.opened', { name:opener() })); }
    if (PLACES.includes(here())) cast.refresh();
    targets = list(); const { brief, now } = crowd(); mapList();
    const html = targets.map(target => `<button type="button" class="thing${target.person ? ' person' : ''}${target.person?.resident ? ' resident' : ''}${brief.has(target.person?.id) ? now.has(target.person.id) ? ' turn' : ' brief' : ''}${target.seat ? ' seat' : ''}${target.sign ? ' sign' : ''}${target.id === 'self' ? ' self' : ''}${finished.has(target.person?.id) ? ' done' : ''}${target.way ? ' way' : ''}" data-thing="${target.id}"${target.aside ? ' tabindex="-1"' : ''}>${tag(target)}</button>`).join('');
    if (html !== painted) {
      const focused = document.activeElement?.dataset?.thing; box.innerHTML = painted = html;
      if (focused) box.querySelector(`[data-thing="${focused}"]`)?.focus({ preventScroll:true });
    }
    const out = get('nav-world').querySelector?.('[data-i18n]'); if (out) out.textContent = t(page === 'world' && walking() && !open ? 'walk.home' : 'nav.world');
    get('nav-world').hidden = page === 'world' && path.length === 1 && !travelling;
    get('home-message').textContent = message(); inHand();
    const offer = open?.mine && panel?.querySelector?.('[data-relay]'); if (offer) offer.textContent = t(joinable() ? 'relay.joinIt' : 'relay.title');
    const playing = relay.shown; if (relay.paint(current(), page === 'world' && canPlay() && !travelling && !open) !== playing) raise();
    talk(); wind(); rewho();
    get('wardrobe').hidden = !(page === 'world' && spot() === 'me');
    if (open && !open.thing && !everyone().some(person => person.id === open.id)) ring(null);
    if (!world) return;
    world.mark(page === 'world' ? targets.filter(target => target.act && !target.sign).map(target => target.id) : [], walking() ? targets.filter(target => target.person || target.id === 'cat' || target.id.startsWith('cottage')).map(target => target.id) : [], targets.filter(target => target.seat).map(target => target.id));
    if ((inPlace() || walking()) && !travelling) { world.seat(here(), onSeats().map(person => finished.has(person.id) ? { ...person, status:'cheer' } : person), elsewhere()); world.walkers(walkers()); } else world.walkers([]); world.me(acts.trying() || cast.look(), state.title);
    follow();
  }
  // What there is, and what to press for it: a narrow window breaks the line between them, never inside.
  const both = (what, how) => [what, how].map(text => Object.assign(document.createElement('span'), { textContent:text }));
  // The last things said nearby. On the reading page they stand beside the text, so nobody has to leave the book to answer.
  // In a wide window the log stands open, with a tab for each channel; elsewhere it is opened by hand.
  let whole = null, tab = 'all', channel = 'near';
  const TABS = ['all', 'near', 'world', 'system'], channelOf = line => line.wide === 'world' ? 'world' : line.wide || line.did ? 'system' : 'near';
  const opened = () => page === 'world' && !get('talk').hidden && !relay.shown && (whole ?? globalThis.innerWidth > 900);
  const wordsOf = line => line.wide === 'level' ? t('talk.level', { n:line.text }) : line.text;
  const emptyRow = globalThis.document?.createElement?.('li'); if (emptyRow) emptyRow.className = 'empty';
  // Somebody heard from afar: there is nobody to walk up to, but their words can be put away.
  function speaker(id) {
    const near = targets.find(target => target.person?.id === id); if (near?.act) return near.act();
    const line = company.history().findLast(line => line.id === id); if (!line) return;
    ring({ thing:'speaker', id, html:`<p class="ring-name">${escapeHtml(line.name)}</p><p class="ring-line">${escapeHtml(wordsOf(line))}</p><p class="ring-from">${say('talk.afar')}</p><div class="ring-row"><button type="button" data-hush>${say('person.hush')}</button><button type="button" data-report>${say('person.report')}</button></div>` });
  }
  get('talk-tabs')?.addEventListener?.('click', event => {
    if (event.target.closest('[data-past]')) return showPast(false); const next = event.target.closest('[data-tab]')?.dataset.tab; if (!next) return;
    tab = next; if (tab === 'near' || tab === 'world') channel = tab; const keys = !event.detail && get('talk-tabs').contains(document.activeElement); showPast(true);
    // After the mouse, Enter goes on to the line to speak; whoever came by keyboard stays at the tab.
    if (keys) get('talk-tabs').querySelector(`[data-tab="${tab}"]`)?.focus({ preventScroll:true });
  });
  get('talk-channel')?.addEventListener?.('click', () => { channel = channel === 'near' ? 'world' : 'near'; talk(); get('talk-text').focus({ preventScroll:true }); });
  let shownTabs = ''; const pastRow = globalThis.document?.createElement?.('li'); if (pastRow) { pastRow.className = 'past'; pastRow.innerHTML = '<button type="button" data-past></button>'; }
  function showPast(value) { whole = value; for (const { node } of rows.values()) node.remove(); rows.clear(); talk(); const log = get('talk-log'); log.scrollTop = log.scrollHeight; }
  function talk() {
    const form = get('talk'), log = get('talk-log'); if (!form || !log) return;
    const reading = page === 'practice' && atmosphere.reading(); form.hidden = !((page === 'world' || reading) && !travelling && (walking() || inPlace() && company.seat !== null));
    const pick = get('talk-channel'), open3 = opened(), tabs = get('talk-tabs'); pick.hidden = reading || spot() === 'parlour'; const far = channel === 'world' && !pick.hidden;
    if (pick.dataset.channel !== channel || !pick.textContent) { pick.dataset.channel = channel; pick.textContent = t(`talk.${channel}`); pick.title = t('talk.switch'); pick.setAttribute('aria-label', `${t('talk.switch')}：${t(`talk.${channel}`)}`); }
    get('talk-text').placeholder = t(reading && !touch ? 'talk.reading' : far ? 'talk.hintWide' : hushed() ? 'focus.hush' : 'talk.hint');
    tabs.hidden = !open3; const head = open3 ? `${TABS.map(name => `<button type="button" data-tab="${name}" aria-pressed="${tab === name}">${say(`talk.${name}`)}</button>`).join('')}<button type="button" class="talk-less" data-past aria-label="${say('talk.less')}" title="${say('talk.less')}"></button>` : ''; if (head !== shownTabs) tabs.innerHTML = shownTabs = head;
    // Whoever is at something is not told what others say, in the open log either.
    const past = !form.hidden && page === 'world' ? company.history().filter(line => !open3 || (tab === 'all' || channelOf(line) === tab) && (!hushed() || line.mine || line.did)) : [];
    const said = open3 ? past : form.hidden ? [] : heardNow().slice(-4), inside = line => `${open3 ? `<time>${new Date(line.at).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit', hour12:false })}</time> ` : ''}${line.wide === 'world' ? `<i>${say('talk.world')}</i>` : ''}${open3 && !line.mine && /^[0-9a-f]{16}$/.test(line.id) ? `<button type="button" class="talk-who" data-speaker="${line.id}">${escapeHtml(line.name)}</button>` : `<b>${escapeHtml(line.mine ? t('world.me') : line.name)}</b>`} <span>${escapeHtml(wordsOf(line))}</span>${line.done && !clapped.has(line.id) ? ` <button type="button" data-clap="${line.id}">${picture('cheer')}${say('talk.clap')}</button>` : line.done ? ` <em>${say('talk.clapped')}</em>` : line.join && !joined.has(line.key) ? ` <button type="button" data-join="${line.key}">${say(line.join.startsWith('home:') ? 'parlour.go' : 'together.join')}</button>` : ''}`;
    // Only what is new is added, so that a screen reader says each line once and a button keeps its focus.
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 40; log.classList.toggle('whole', open3); if (open3 && !past.length) { emptyRow.textContent = t(hushed() ? 'focus.hush' : `talk.none.${tab}`); if (!emptyRow.parentNode) log.append(emptyRow); } else emptyRow?.remove();
    if (past.length && !open3) { if (!pastRow.parentNode) log.prepend(pastRow); const label = t('talk.past'), button = pastRow.firstChild; if (button.textContent !== label) button.textContent = label; button.setAttribute('aria-expanded', 'false'); } else pastRow?.remove();
    const keys = new Set(said.map(line => line.key)); for (const [key, { node }] of rows) if (!keys.has(key)) { node.remove(); rows.delete(key); }
    for (const line of said) {
      const html = inside(line); let row = rows.get(line.key); if (!row) { row = { node:document.createElement('li'), html:'' }; row.node.className = `${line.mine ? 'mine ' : ''}to-${channelOf(line)}`; rows.set(line.key, row); }
      if (row.html !== html) row.node.innerHTML = row.html = html; if (!row.node.parentNode) log.append(row.node);
    }
    log.hidden = !said.length && !past.length && !open3; if (open3 && low) log.scrollTop = log.scrollHeight;
    const lead = get('lead'), { name, key } = lively(), call = page === 'world' && canPlay() && joinable() && !travelling && !open, show = page === 'world' && walking() && !travelling && !open && beside !== name, near = page === 'world' && !travelling && !open ? nearCall() : null; lead.hidden = !show && !call && !near; if (near) lead.replaceChildren(...both(t('relay.opened', { name:company.hushed(near.id) ? '—' : near.name }), t('relay.join'))); else if (call) lead.replaceChildren(...both(t('relay.opened', { name:opener() }), t('relay.join'))); else if (show) lead.replaceChildren(...both(`${t(key)}：${t(`place.${name}`)}`, t('walk.lead')));
  }
  get('lead')?.addEventListener?.('click', () => { if (joinable()) return playRelay(); const near = nearCall(); if (near) return joinFrom(near.place); going = null; walked = true; world?.lead(lively().name); company.sync(); });
  // The book in hand is always on show, so nobody sits down to find another one open.
  let shownBook = null;
  // Who the reader is, at the top left as in the games of old: a face, a name, a level, and how far it is to the next.
  let shownPlate = '';
  const barHtml = ({ have, need }) => `<span class="xp" role="img" aria-label="${say('level.xp', { n:have, total:need })}"><i style="width:${Math.floor(have / need * 100)}%"></i></span>`;
  function plate() {
    const button = get('plate'); if (!button) return; button.hidden = page !== 'world' || travelling; const one = acts.hero();
    const html = `${faceHtml(one.look)}<span class="plate-who"><b>${escapeHtml(one.name || t('world.me'))}</b><small>${say('level.short', { n:one.level })}</small>${barHtml(one)}</span>`;
    if (html !== shownPlate) { button.innerHTML = shownPlate = html; button.title = t('hero.title'); }
  }
  function heroHtml() {
    const one = acts.hero(), number = value => value.toLocaleString(language() === 'zh' ? 'zh-Hant' : language()), fact = (key, value) => `<div><dt>${say(key)}</dt><dd>${value}</dd></div>`;
    return `<p class="ring-name">${say('hero.title')}</p><div class="hero-who">${faceHtml(one.look)}<div><b>${escapeHtml(one.name || t('world.me'))}</b><strong>${say('level.long', { n:one.level })} · ${say(`rank.${one.rank}`)}</strong></div></div><div class="hero-xp">${barHtml(one)}<small>${say('level.xp', { n:number(one.have), total:number(one.need) })}</small></div><dl class="hero-facts">${fact('hero.coins', number(one.coins))}${fact('hero.days', number(one.days))}${fact('hero.minutes', number(one.minutes))}</dl><p class="ring-from">${say('hero.how')}</p><div class="ring-row"><button type="button" class="main" data-dress>${say('hero.dress')}</button><button type="button" data-record>${say('nav.history')}</button></div>`;
  }
  get('plate')?.addEventListener?.('click', () => { if (open?.thing === 'hero') return back(); ring({ thing:'hero', html:heroHtml() }); });
  function inHand() {
    plate();
    const button = get('carried'); if (!button) return;
    button.hidden = page !== 'world' || travelling; const book = state.title && acts.handCover(); const html = `${book ? book.cover : picture('book')}<span><b>${escapeHtml(state.title || t('place.choose'))}</b><small>${say(!state.title ? 'carried.none' : book?.of ? 'book.partOf' : 'carried.with', { n:book?.at, total:book?.of })}</small></span>`;
    if (html !== shownBook) { button.innerHTML = shownBook = html; button.title = state.title || ''; }
  }
  get('carried')?.addEventListener?.('click', () => {
    if (!state.title) return acts.page('shelf');
    if (open?.thing === 'carried') return ring(null);
    // In a place one reads from a seat.
    const book = acts.handCover(), seated = !walking() && !inPlace() || company.seat !== null, box = get('carried').getBoundingClientRect();
    panel.style.setProperty('--left', `${Math.round(box.left)}px`); panel.style.setProperty('--top', `${Math.round(box.bottom + 14)}px`);
    ring({ thing:'carried', html:`<div class="hand">${book?.cover || ''}<div><p class="hand-title" lang="en">${escapeHtml(state.title)}</p>${book?.by ? `<p class="ring-from">${escapeHtml(book.by)}</p>` : ''}${book?.of ? `<div class="hand-far"><progress max="${book.of}" value="${book.at}" aria-hidden="true"></progress><small>${say('book.partOf', { n:book.at, total:book.of })}</small></div>` : ''}<div class="ring-row"><button type="button" class="main" ${seated ? 'data-read' : 'data-seat'}>${say(seated ? 'carried.read' : 'carried.seat')}</button><button type="button" data-swap>${say('place.swap')}</button></div></div></div>` });
  });
  // While walking: which place is at hand, and the one thing near enough to use.
  let atHome = false;
  function lookAbout() {
    const at = world.at(); if (!at) return;
    const place = ROOMS.find(standsAt) || (world.far('library') < 60 ? 'library' : null);
    if (place !== beside || !from || world.homely !== atHome || Math.hypot(at.x - from.x, at.z - from.z) > 24) { const moved = place !== beside; beside = place; from = at; const out = atHome && !world.homely; atHome = world.homely; if (atHome) { if (moved) atmosphere.at('map'); } else if (moved || out) { atmosphere.at(place || 'map'); if (place) tell('walk.at', { place:place === 'parlour' ? t('parlour.mine') : t(`place.${place}`) }); } return void Promise.resolve().then(paint); }
    // What was clicked from afar is used on getting there.
    if (going && (world.far(going) <= 20 || !at.moving && Date.now() - goneAt > 400)) { const id = going; going = null; if (world.far(id) < 45) return void act(id); }
    let best = null, near = 15; for (const { id, person, sign } of targets) { if (person?.mine || sign || id === 'cat' || id.startsWith('cottage')) continue; const far = world.far(id); if (far < near) { near = far; best = id; } }
    if (best === close) return; close = best; for (const node of box.children) node.classList.toggle('close', node.dataset.thing === close); get('home-message').textContent = message();
  }
  // Names stay with their things while the view moves.
  function follow() {
    cancelAnimationFrame(following); if (world) box.classList.toggle('waiting', world.gliding);
    if (walking() && page === 'world') lookAbout();
    if (!world || !targets.length) return;
    // What stands along the top, which no name goes under.
    const signs = ['plate', 'carried', 'lead', 'nav-world', 'focus-clock'].map(id => get(id)).filter(one => one && !one.hidden).map(one => one.getBoundingClientRect()), outside = walking() || inPlace(), settled = ['home', 'room', 'map'].includes(spot());
    const edge = sideways() && open ? innerWidth - SIDE : innerWidth; let at = ''; labels = [];
    const tags = [...box.children].map(node => {
      const [x, y] = world.top(node.dataset.thing), half = node.offsetWidth / 2, high = node.offsetHeight, left = Math.max(half + 4, Math.min((x < edge ? edge : innerWidth) - half - 4, x)), has = name => node.classList.contains(name);
      const roof = y <= 0 ? -Infinity : outside ? signs.filter(one => one.right > left - half && one.left < left + half).reduce((most, one) => Math.max(most, one.bottom), 62) : settled ? 68 : -Infinity;
      // Out walking, whoever is out of the picture keeps their name there too.
      const gone = (walking() || spot() === 'map') && (x < 0 || x > innerWidth || y < 0 || y > innerHeight - 70);
      return { node, x, y, half, high, left, foot:y, roof, gone, seat:has('seat'), person:has('person'), first:has('near') || has('turn') || has('self') && has('person') || Boolean(node.querySelector('.tag-said,.tag-done')) || node === document.activeElement };
    }), put = new Map(), counted = tags.filter(tag => !tag.seat && !tag.gone);
    arrange(counted).forEach((place, i) => put.set(counted[i], place));
    for (const tag of tags) {
      const { node, left, half, high, x, y } = tag, { foot, out } = put.get(tag) || { foot:y, out:false };
      node.style.visibility = tag.gone ? 'hidden' : ''; node.classList.toggle('out', out);
      if (!tag.gone && !out) labels.push({ node, left, half, foot, high });
      node.style.left = `${Math.round(left)}px`; node.style.top = `${Math.round(foot)}px`; at += `${Math.round(x)},${Math.round(y)} `;
    }
    if (at !== lay) { lay = at; if (mouse) repoint(); }
    following = requestAnimationFrame(follow);
  }

  // ---- beside a person: what can be done with them, or as oneself
  const shutter = () => `<button type="button" class="ring-shut" data-away aria-label="${say('share.close')}" title="${say('share.close')}"></button>`;
  function ring(person) {
    const arranged = arranging(); open = person; if (arranged && !person) { paint(); point(null); }
    if (!panel) return; panel.hidden = !person; panel.dataset.thing = person?.thing || ''; raise(); if (!person) { panel.innerHTML = ''; return; }
    if (person.thing) { panel.innerHTML = person.html + (person.thing === 'carried' ? '' : shutter()); return; }
    const button = (data, label, main) => `<button type="button" ${data}${main ? ' class="main"' : ''}>${escapeHtml(label)}</button>`, title = person.title, head = key => `<p class="ring-head" aria-hidden="true">${say(key)}</p>`;
    const asked = t(person.mine && !person.onFoot ? 'focus.say' : 'place.note'), note = `${head('mood.title')}<div class="ring-moods" role="group" aria-label="${say('mood.title')}">${MOODS.map(name => `<button type="button" data-mood="${name}" aria-pressed="${company.mood === name}" aria-label="${say(`mood.${name}`)}" title="${say(`mood.${name}`)}">${picture(`mood-${name}`)}</button>`).join('')}</div><form class="ring-row" data-note><input maxlength="${NOTE}" autocomplete="off" value="${escapeHtml(company.note)}" placeholder="${escapeHtml(asked)}" aria-label="${escapeHtml(asked)}"><button>${say('place.say')}</button></form>`;
    const doing = names => `<div class="ring-acts">${names.map(name => `<button type="button" data-status="${name}" aria-pressed="${person.mine && company.status === name}" aria-label="${say(`status.${name}`)}" title="${say(`status.${name}`)}">${picture(name)}</button>`).join('')}</div>`;
    if (person.mine && person.onFoot) panel.innerHTML = `${head('status.title')}${doing(STATUSES)}${note}`;
    else if (person.mine) panel.innerHTML = `${atWork() && !roundAt().focus ? `<p class="ring-from">${say('focus.wait', { time:nextAt() })}</p>` : ''}${head('task.title')}<div class="ring-tabs ring-tasks" role="group" aria-label="${say('task.title')}">${TASKS.map(name => `<button type="button" data-task="${name}" aria-pressed="${company.task === name}">${say(`task.${name}`)}</button>`).join('')}</div>${note}<div class="ring-row">${button('data-read', state.title ? t('place.readTitle', { title:state.title }) : t('place.choose'), !company.task || company.task === 'read')}${state.title ? button('data-swap', t('place.swap')) : ''}${canPlay() && current()?.me == null ? button('data-relay', t(joinable() ? 'relay.joinIt' : 'relay.title')) : ''}</div>${head('status.title')}${doing(STATUSES)}`;
    else if (person.made) panel.innerHTML = `${person.line ? `<p class="ring-line">${escapeHtml(person.line)}</p>` : ''}<p class="ring-from">${title ? say('person.recommends', { title }) : say('person.made')}</p>${doing(['wave', 'heart', 'laugh', 'dance'])}<div class="ring-row">${person.bookId ? button('data-open', t('person.openBook'), true) : ''}${button('data-report', t('person.report'))}</div>`;
    else if (person.resident) panel.innerHTML = `<form class="echo" data-echo autocomplete="off"><p class="ring-line echo-line" lang="en"><b></b><span>${escapeHtml(person.line)}</span></p><details><summary>${say('person.meaning')}</summary><p>${escapeHtml(person.meaning)}</p></details><label for="echo-text">${say('echo.say')}${acts.signed().includes(person.id) ? ' ✓' : ''}</label><input id="echo-text" lang="en" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="200" placeholder="${say('echo.hint')}"></form><p class="ring-from">${say('person.from', { title })}</p>${doing(['wave', 'heart', 'laugh', 'dance'])}<div class="ring-row">${canPlay() && spot() !== 'parlour' && (!current() || waiting()) ? button('data-duel', t('duel.ask'), true) : ''}${button('data-open-title', t('person.openBook'))}</div>`;
    else panel.innerHTML = `${person.task && person.seat !== null ? `<div class="ring-row">${button('data-status="cheer"', t('give.cheer'), true)}${button('data-status="tea"', t('give.tea'), true)}</div><p class="ring-from">${say('task.for', { task:t(`task.${person.task}`), n:person.minutes || 0 })}</p>` : ''}${person.note ? `<p class="ring-line">${escapeHtml(person.note)}</p>` : ''}${person.task && person.task !== 'read' ? '' : `<p class="ring-from">${escapeHtml([bookOf(person), person.of ? t('book.partOf', { n:person.at, total:person.of }) : ''].filter(Boolean).join(' · ') || t('person.noBook'))}</p>`}${doing(person.task ? ['wave', 'heart', 'laugh', 'dance'] : ['wave', 'heart', 'laugh', 'cheer', 'dance'])}<div class="ring-row">${person.bookId ? button('data-open', t('person.sameBook'), true) : ''}${acts.hand() || acts.story() || acts.firstBook() ? button('data-together', t('together.ask')) : ''}${spot() === 'parlour' ? '' : button('data-ask-home', t('parlour.ask'))}${button('data-hush', t(company.hushed(person.id) ? 'person.unhush' : 'person.hush'))}${button('data-report', t('person.report'))}</div>`;
    if (!person.mine) panel.insertAdjacentHTML('afterbegin', `<p class="ring-name">${escapeHtml(person.name)}${rank(person)}</p>`);
    panel.insertAdjacentHTML('beforeend', shutter());
    // With a mouse there is a keyboard too: what is typed next is the line, not a walk.
    if (person.resident && !person.made && !touch && globalThis.matchMedia?.('(hover:hover)').matches) get('echo-text')?.focus({ preventScroll:true });
    if (relay.shown) paint(); // The game steps aside at once, not at its next beat.
  }
  // Someone out of a book answers in kind, a moment later and for a little while.
  function greet(person, status) {
    if (company.seat === null && !walking()) return tell('person.sitFirst');
    company.feel(status, person.id); world?.act(status); clearTimeout(answerTimer);
    if (person.resident) setTimeout(() => answer(person.id, status === 'heart' ? 'cheer' : status), 700);
    answerTimer = setTimeout(() => { world?.act(idle()); if (company.seat !== null || walking()) company.feel(idle()); }, 7000);
  }
  // ---- everybody at their own things, by one clock
  const idle = () => poseOf(company.task, roundAt().focus), atWork = () => page === 'world' && !travelling && company.seat !== null && inPlace() && (spot() === 'classroom' || Boolean(company.task));
  // Until the break nobody who is at something is spoken to; what was said waits among the past words.
  const hushed = () => company.seat !== null && inPlace() && Boolean(company.task) && roundAt().focus;
  // In the break the words of the whole round are there, however long ago they were said.
  const heardNow = () => { if (hushed()) return company.said().filter(line => line.mine || line.did); const { focus, left } = roundAt(); return !focus && company.task && company.seat !== null && page === 'world' ? company.history().filter(line => line.at >= Date.now() + left - ROUND) : company.said(); };
  // What others gave the reader in this round. It is kept for them by the server until their page asks, however late.
  let gifts = 0; const thanked = new Map();
  function given({ id, name, kind }) { gifts++; company.mention(id, '', t(`greet.${kind}`, { name })); }
  const together = () => company.people.filter(person => person.task).sort((a, b) => (b.id === company.you) - (a.id === company.you));
  function whoHtml() {
    const row = person => { const mine = person.id === company.you, sent = thanked.get(person.id) > Date.now(); return `<li>${faceHtml(person.look)}<div><b>${person.mood ? picture(`mood-${person.mood}`) : ''}${escapeHtml(mine ? t('world.me') : person.name)}</b><small>${say('task.for', { task:t(`task.${person.task}`), n:person.minutes || 0 })}</small>${person.note ? `<p>${escapeHtml(person.note)}</p>` : ''}</div>${mine ? '' : sent ? `<em>${say('give.sent')}</em>` : `<button type="button" data-give="cheer" data-to="${person.id}">${say('give.cheer')}</button><button type="button" data-give="tea" data-to="${person.id}">${say('give.tea')}</button>`}</li>`; }, all = together();
    return `<p class="ring-name">${say('focus.title')}</p>${all.length ? `<ul class="ring-people">${all.map(row).join('')}</ul>` : ''}${all.some(person => person.id !== company.you) ? '' : `<p>${say('who.alone')}</p>`}${gifts ? `<p class="ring-gifts">${say('focus.gifts', { n:gifts })}</p>` : ''}<div class="ring-row"><button type="button" data-meet>${say('who.ask')}</button></div><details><summary>${say('focus.rules')}</summary>${['focus.how', 'focus.howOn', 'focus.howOff', 'focus.howCoins'].map(key => `<p>${say(key)}</p>`).join('')}</details>`;
  }
  // The list follows who comes and goes, without closing the rules or losing the place of the keyboard.
  function rewho() {
    if (open?.thing !== 'clock') return; const html = whoHtml(); if (html === open.html) return; open.html = html;
    const at = panel.contains?.(document.activeElement) ? document.activeElement : null, shown = panel.querySelector('details')?.open, low = panel.querySelector('.ring-people')?.scrollTop || 0; panel.innerHTML = html + shutter();
    if (shown) panel.querySelector('details').open = true; const people = panel.querySelector('.ring-people'); if (people) people.scrollTop = low;
    if (at) (at.dataset.to && panel.querySelector(`[data-give="${at.dataset.give}"][data-to="${at.dataset.to}"]`) || panel.querySelector(at.matches('summary') ? 'summary' : '[data-meet]'))?.focus({ preventScroll:true });
  }
  let ticking = null, focusing = null, since = null;
  function tick() {
    const clock = get('focus-clock'); if (!clock) return;
    const { round, focus, left } = roundAt(), was = focusing; clock.hidden = !atWork(); focusing = focus;
    if (!clock.hidden) {
      const busy = [...company.people.filter(person => person.task)].length, [state, until, about] = clock.children;
      // Nobody is together with themselves alone.
      state.textContent = t(focus ? 'focus.on' : 'focus.off'); until.textContent = t(focus ? 'focus.onFor' : 'focus.offFor', { left:clockFace(left) }); about.textContent = busy > 1 || busy && !company.task ? t('focus.with', { n:busy }) : company.task ? '' : t('focus.pick'); clock.dataset.focus = String(focus);
    }
    // How long the reader has been at something, whatever it was.
    if (!company.task || company.seat === null) since = null; else since ??= Date.now();
    if (was === null || was === focus) return;
    if (!focus && didRound(since)) acts.focused(round);
    // The bell rings for whoever is at something, also from a page left in the background.
    if (company.task && company.seat !== null) { clearTimeout(answerTimer); world?.act(idle()); company.feel(idle()); atmosphere.chime(focus ? 'sentence' : 'present'); tell(focus ? 'focus.begins' : gifts ? 'focus.endsGifts' : 'focus.ends', { n:gifts }); if (focus) gifts = 0; } else paint();
  }
  // When the next part begins, by the clock on the reader's wall.
  const nextAt = () => new Date(Date.now() + roundAt().left).toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit' });
  get('focus-clock')?.addEventListener?.('click', () => { if (open?.thing === 'clock') return ring(null); ring({ thing:'clock', html:whoHtml() }); });
  function wind() { const on = inPlace(); if (!on) { clearInterval(ticking); ticking = focusing = since = null; } else ticking ||= setInterval(tick, 1000); tick(); }
  function answer(id, status) { answering.set(id, status); paint(); setTimeout(() => { answering.delete(id); paint(); }, 6300); }
  // One press on someone who has just finished a page is a cheer for them.
  function act(id) { const target = targets.find(target => target.id === id), person = target?.person; if (person && !person.mine && finished.has(person.id)) { finished.delete(person.id); return greet(person, 'cheer'); } target?.act?.(); }
  // The place being furnished stays framed.
  let pointed = null, touch = false, mouse = null, lay = '';
  // The view can move under a pointer that keeps still, so what is there is looked up again.
  function repoint() { if (world && !(dragged && held.size)) point(mouse ? named(...mouse) || world.pick(...mouse) : null); }
  // A name that shows can be pressed like the thing it names. Where each stands is known from the last picture.
  const named = (x, y, more = 0) => [...labels].sort((a, b) => b.node.classList.contains('near') - a.node.classList.contains('near')).find(({ node, left, half, foot, high }) => Math.abs(x - left) <= half && y >= foot - 12 - high - more && y <= foot - 12 + more / 2 && node.isConnected && getComputedStyle(node).opacity >= .5)?.node.dataset.thing || null;
  function point(id) { pointed = id || null; world?.hover((targets.find(target => target.id === id)?.sign ? null : id) || (arranging() ? `spot:${chosenSpot}` : null)); view.style.cursor = id ? 'pointer' : world && page === 'world' ? 'grab' : ''; for (const node of box.children) node.classList.toggle('near', node.dataset.thing === id); }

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
  function signedBy(person) { const first = acts.sign(person.id); answer(person.id, 'cheer'); atmosphere.chime('present'); if (atmosphere.aloud()) atmosphere.hear(person.line); tell(first ? 'echo.done' : 'echo.again', { name:person.name }); }
  // The line is said after its owner letter by letter; the last one brings the signature.
  view?.addEventListener?.('input', event => {
    if (event.target.id !== 'echo-text' || !open?.line) return; const person = open, { at, wrong, done } = echo(person.line, event.target.value), form = event.target.closest('form');
    form.querySelector('b').textContent = person.line.slice(0, at); form.querySelector('span').textContent = person.line.slice(at); form.classList.toggle('slip', wrong); atmosphere.chime(wrong ? 'error' : 'key'); if (!done) return;
    ring(null); signedBy(person);
  });
  view?.addEventListener?.('submit', event => { if (event.target.matches('[data-echo]')) return event.preventDefault(); if (!event.target.matches('[data-note]')) return; event.preventDefault(); company.say(event.target.querySelector('input').value); ring(null); });
  view?.addEventListener?.('click', event => {
    const on = name => event.target.closest(`[data-${name}]`), chosen = on('status'), part = on('part');
    if (on('doing')) { doing = on('doing').dataset.doing; return redo(`[data-doing="${doing}"]`); }
    if (on('paint')) { const i = Number(on('paint').dataset.paint); acts.paint(paintedWith(acts.room().paint, doing, i), doing === 'wall'); return redo(`[data-paint="${i}"]`); }
    if (on('use')) { const { use } = on('use').dataset; acts.use(use); return redo(`[data-use="${use}"]`); }
    if (on('spot')) { const { spot:step } = on('spot').dataset; chosenSpot = (chosenSpot + Number(step) + SPOTS) % SPOTS; return redo(`[data-spot="${step}"]`); }
    if (on('piece')) { const { piece } = on('piece').dataset; acts.arrange(put(acts.room().place, piece, chosenSpot)); return redo(`[data-piece="${piece}"]`); }
    if (on('fitting')) { const { fitting:step } = on('fitting').dataset; fitting = (fitting + Number(step) + FITTED.length) % FITTED.length; return redo(`[data-fitting="${step}"]`); }
    if (on('fit')) { const { fit } = on('fit').dataset; acts.fit(refit(acts.room().set, FITTED[fitting], fit)); return redo(`[data-fit="${fit}"]`); }
    // Put away means everything that can be; the window keeps its curtains.
    if (on('clear')) { if (doing === 'place') acts.arrange('0'.repeat(SPOTS)); else { const { set } = acts.room(); acts.fit(`00${set[2]}0000${set[7]}`); } return redo('[data-clear]'); }
    if (on('mix') && doing === 'furniture') { acts.fit(mixedSet()); return redo('[data-mix]'); }
    if (on('mix') && doing === 'place') {
      const bought = acts.owned().filter(({ kind }) => kind === 'piece').map(({ id }) => codeOf(id));
      acts.arrange(Array.from({ length:SPOTS }, () => { const i = Math.floor(Math.random() * (FREE + bought.length)); return i < FREE ? String(i) : bought.splice(i - FREE, 1)[0]; }).join('')); return redo('[data-mix]');
    }
    if (on('mix')) { acts.paint(Object.entries(PAINTED).reduce((paint, [part, { length }]) => paintedWith(paint, part, Math.floor(Math.random() * length)), acts.room().paint), true); return redo('[data-mix]'); }
    if (on('furnish')) { ring(null); return acts.furniture(); }
    if (on('invite')) return invite();
    if (on('shut')) return shut();
    if (on('book')) return acts.book(on('book').dataset.book);
    if (chosen) { const person = open; if (person.mine) { company.feel(chosen.dataset.status); world?.act(chosen.dataset.status); } else greet(person, chosen.dataset.status); return ring(null); }
    // A second press takes it back. What is being written is not lost by it.
    if (on('task')) { const { task } = on('task').dataset, next = company.task === task ? '' : task; clearTimeout(answerTimer); company.work(next, poseOf(next, roundAt().focus)); world?.act(idle()); return again(`[data-task="${task}"]`); }
    if (on('mood')) { const { mood } = on('mood').dataset; company.share(company.mood === mood ? '' : mood, panel.querySelector('[data-note] input').value); return again(`[data-mood="${mood}"]`); }
    // Out of the arranging of a room this is the way back, as from any other panel.
    if (on('away')) { const from = { clock:'focus-clock', hero:'plate' }[open?.thing]; back(); if (from) get(from)?.focus({ preventScroll:true }); return; }
    if (on('dress')) { path = ['home', 'me']; return arrive(); }
    if (on('record')) { ring(null); return acts.page('history'); }
    if (on('give')) { const { give, to } = on('give').dataset, person = everyone().find(one => one.id === to); if (!person) return; greet(person, give); if (company.seat !== null) thanked.set(to, Date.now() + 60000); return rewho(); }
    if (on('meet')) return void acts.copy(`${location.origin}/#meet-${spot()}`).then(done => tell(done ? 'who.copied' : 'share.copyFail', { url:`${location.origin}/#meet-${spot()}` })).then(() => ring(null));
    if (on('read')) { ring(null); return state.title ? acts.read() : acts.page('shelf'); }
    // With no chair at hand it is the place where the others are.
    if (on('seat')) { ring(null); const free = targets.find(target => target.seat && target.id.startsWith('seat:')); if (free) return free.act(); walked = true; going = null; world?.lead(lively().name); return company.sync(); }
    if (on('swap')) { ring(null); return acts.page('shelf'); }
    if (on('open')) return acts.book(open.bookId);
    if (on('open-title')) return acts.title(open.title);
    if (on('report')) { (open.made ? cast : company).report(open.id); ring(null); return tell('person.reported'); }
    if (on('relay')) return playRelay(); if (on('duel')) return playAlone(open);
    // Asked to read along: the other one gets a button that opens the same book at the same page.
    if (on('together')) {
      const person = open, hand = acts.hand() || acts.story() || acts.firstBook(); ring(null); if (company.seat === null && !walking()) return tell('person.sitFirst');
      company.feel('invite', person.id, `${hand.id}:${hand.spot}`); world?.act('wave'); clearTimeout(answerTimer); answerTimer = setTimeout(() => { world?.act(idle()); company.feel(idle()); }, 15000);
      setTimeout(() => { if (company.you) company.mention(company.you, t('world.me'), t('together.mine', { name:person.name }), false, `${hand.id}:${hand.spot}`); }, 5000);
      return tell('together.sent', { name:person.name });
    }
    if (on('ask-home')) return askHome(open);
    if (on('hush')) { company.hush(open.id); return ring(null); }
    if (part) { const digits = [...cast.look()], i = ORDER.indexOf(part.dataset.part), choices = acts.choices(part.dataset.part); digits[i] = choices[(Math.max(0, choices.indexOf(digits[i])) + Number(part.dataset.step) + choices.length) % choices.length]; cast.dress(digits.join('')); count(); return world?.me(cast.look(), state.title); }
    // The second half of a double click belongs to what the first one opened.
    if (event.target !== view || event.detail > 1 && !touch) return;
    if (dragged) { dragged = false; return; }
    if (travelling) return world?.walk();
    const id = named(event.clientX, event.clientY, touch ? 8 : 0) || world?.pick(event.clientX, event.clientY), next = targets.find(target => target.id === id);
    // A finger cannot point first: the first touch says what a thing is, the second goes to it.
    if (touch && !walking() && next && !next.id.startsWith('spot:') && box?.dataset.quiet && pointed !== id) { ring(null); tell('walk.again', { name:next.person ? next.person.name : next.name }); return point(id); }
    if (touch) point(null);
    if (!next?.id.startsWith('spot:')) { const shut = Boolean(open); ring(null); if (!next && shut) { if (spot() === 'room') { path = ['home']; paint(); } return; } }
    // Bare ground is for walking on. Out there a thing far off is walked to first, and used when it is near.
    // From the house one goes out by the road or the keys, and nobody is made to get up by a stray click.
    if (!next && (walking() || inPlace() && company.seat === null)) return stroll(world?.ground(event.clientX, event.clientY));
    if (walking() && !next.person && !next.way && !next.sign && next.id !== 'cat' && world.far(next.id) > 26) { world.stroll(next.id); going = next.id; goneAt = Date.now(); return company.sync(); }
    if (next) act(next.id);
  });
  // The same things can be reached from the keyboard, and as a plain list where nothing can be drawn.
  box?.addEventListener?.('click', event => act(event.target.closest('[data-thing]')?.dataset.thing));
  box?.addEventListener?.('focusin', event => point(event.target.closest('[data-thing]')?.dataset.thing));
  box?.addEventListener?.('focusout', () => point(null));

  function dress() {
    const node = get('wardrobe-parts'); if (!node) return;
    node.innerHTML = PARTS.map(part => `<li><button type="button" data-part="${part}" data-step="-1" aria-label="${escapeHtml(`${t(`look.${part}`)} −`)}">◀</button><span>${escapeHtml(t(`look.${part}`))}<small data-of="${part}"></small></span><button type="button" data-part="${part}" data-step="1" aria-label="${escapeHtml(`${t(`look.${part}`)} +`)}">▶</button></li>`).join(''); count();
  }
  function count() { const digits = cast.look(); for (const node of get('wardrobe-parts')?.querySelectorAll?.('[data-of]') || []) { const choices = acts.choices(node.dataset.of); const part = node.dataset.of, digit = digits[ORDER.indexOf(part)]; node.textContent = part === 'hat' || part === 'hair' ? t(`${part}.${digit}`) : `${Math.max(0, choices.indexOf(digit)) + 1}／${choices.length}`; } }
  // Its things are a plain list only where the world cannot be drawn, or takes too long to come.
  const plain = () => { if (!world && view) document.documentElement.dataset.plain = 'true'; }, late = setTimeout(plain, 15000); late.unref?.();
  atmosphere.world()?.then(made => { clearTimeout(late); if (!made || !view) { plain(); return; } world = made; delete document.documentElement.dataset.plain; light(); settle();
    // Names wait for the first picture, so that they do not hang in an empty sky. A page in the background paints none.
    let shown = false; const built = () => { if (shown) return; shown = true; document.documentElement.dataset.built = 'true'; };
    requestAnimationFrame(() => requestAnimationFrame(built)); setTimeout(built, 500);
  });
  return {
    light, changed:paint, moved:settle, tell, away:() => inPlace() || walking(),
    // Out of the door with a book in hand.
    out() { path = ['home']; if (world) stand(); else go('map'); },
    where:() => { if (walking()) { const at = world?.at(); return at ? { ...at, near:PLACES.find(name => standsAt(name)) || '' } : null; } const seat = company.seat, place = company.place; return seat !== null && PLACES.includes(place) ? { ...(world ? world.seatAt(place, seat) : { x:AT[place][0], z:AT[place][1], turn:0 }), moving:false } : null; },
    heard() { paint(); }, gone(one) { company.mention(one.id, company.hushed(one.id) ? '—' : one.name, t('talk.left')); },
    // Straight to a friend's living room, by its link.
    call:visitHome, given, plate,
    // A new level is seen where the reader stands.
    grown() { const me = targets.find(target => target.person?.mine || target.id === 'me'); if (page !== 'world' || !me) return; atmosphere.chime('splash'); world?.spark(me.id, ['#ffe08a', '#fff6dc', '#7fcf8c']); if (open?.thing === 'hero') ring({ thing:'hero', html:heroHtml() }); },
    // By a link to where friends meet: there one only has to sit down.
    meet(name) { if (!PLACES.includes(name)) return; if (page !== 'world') acts.page('world'); path = ['home', 'map', name]; arrive(); },
    visit(name) { const again = page === 'world' && name === 'world'; page = name; if (again) back(); else { ring(null); settle(); paint(); tally(); if (name === 'world' && spot() === 'room') decorate(); } },
    paint(next) { state = next; dress(); light(); paint(); },
    // Out on foot there is nothing to step back from: going home is a choice of its own.
    deep:() => path.length > 1 && !walking() || travelling || Boolean(open),
  };
}
