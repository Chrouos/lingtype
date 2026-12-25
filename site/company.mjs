// Being about with others, on foot or on a seat: who is near, what they brought, how far they are, what they do and say.
// One request both says where the reader is and brings back everyone else.
export const STATUSES = ['book', 'tea', 'think', 'write', 'music', 'stretch', 'wave', 'heart', 'laugh', 'cheer', 'dance', 'sleep'];
export const NOTE = 60, SAID = 120;
// The open world is one: whoever gets up from a seat walks on among the same people.
const CLOSED = 'home', HEARD_FOR = 9000, LATELY = 180000;

// Farther off than this somebody may have run out of sight before the next news.
const NEARBY = 80;

export function createCompany({ visitor, name, look, carrying, where = () => null, pet = () => '', level = () => 0, board = () => '', heard = () => {}, gone = () => {}, given = () => {}, changed }) {
  let place = null, room = '', seat = null, status = 'book', note = '', task = '', mood = '', began = 0, got = 0, wide = 0, to = '', people = [], around = [], last = null, you = null, held = null, newest = 0, problem = '', timer, run = 0, game = null, moved = 0, calls = [], invite = '', stood = null, shut = '', pending = null, leaving = null, counted = '', counting = 0, table = null, tables = [], near = [], dropped = '';
  // People whose words the reader would rather not see, for as long as this page is open.
  const quiet = new Set(), words = new Map(), noted = new Map(), log = [];
  // What was said lately, kept to be read after the words over a head are gone.
  function put(line) { log.push({ ...line, key:`${Date.now()}-${log.length ? log.at(-1).order + 1 : 0}`, order:log.length ? log.at(-1).order + 1 : 0, at:line.at ?? Date.now() }); if (log.length > 100) log.shift(); }
  // While somebody near is on the move, or the reader is, news is asked for more often.
  const pace = () => { const me = where(), walking = place === 'town'; return game || table ? 1500 : walking && me?.moving ? 1000 : around.some(one => one.seat === null) ? walking ? 1200 : 2000 : walking ? 2500 : seat === null ? 7000 : 4000; };
  function hear(messages) {
    for (const { n, id, name, kind, text } of messages) {
      // The answer to one's own words and the next news can both bring the same line.
      if (n <= newest) continue; newest = n;
      if (kind !== 'say' || quiet.has(id)) continue;
      put({ id, name, text, mine:id === you }); if (id === you) note = ''; else heard({ id, name, text }); words.set(id, { text, stays:true, until:Date.now() + HEARD_FOR });
    }
    if (messages.length) setTimeout(changed, HEARD_FOR + 100);
  }
  // What everybody hears. Whoever has just come reads what was said to the world before, for it was said to all.
  function widely(messages = []) {
    for (const { n, id, name, kind, text } of messages) { if (n <= wide) continue; wide = n; if (!quiet.has(id)) put({ id, name, text, wide:kind, mine:id === you, at:Math.min(Date.now(), n) }); }
  }
  // An invitation is a wave with a page to go to.
  const invited = list => list.map(person => person.status === 'invite' ? { ...person, status:'wave', asks:person.invite } : person);
  // News of the game comes by two ways, and the older one of them is no news.
  function play(next) { if (next && game?.id === next.id && next.version < game.version) return; game = next || null; }
  // The same for a table where something is read together.
  function sits(data) { if (!data) { table = null; tables = near = []; dropped = ''; return; } if (data.round && table?.id === data.round.id && data.round.version < table.version) return; if ('round' in data) { table = data.round; tables = data.rounds || []; near = []; dropped = data.dropped || ''; } else { table = null; tables = []; near = data.rounds || []; } }
  // A request that hangs is given up, or the next news would never be asked for and the seat would be lost.
  const post = (where, action, body, more) => fetch(`/api/places/${where}/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor, room, ...body }), signal:AbortSignal.timeout(20000), ...more });
  // Where the server has the reader among those it counts, from the latest answer it gave.
  function stands(n, there) { if (n >= counting) { counting = n; counted = there; } }
  function sync() { return pending = exchange(); }
  async function exchange() {
    clearTimeout(timer); if (!place) return;
    const mine = ++run, asked = last, moves = moved;
    // A living room whose door is shut is the reader's alone.
    if (place === 'home' && !room) { you = 'me'; people = seat === null ? [] : [{ ...carrying(), id:you, seat, name:name(), look:look(), level:level(), status, note, ...doing(), to }]; problem = ''; changed(); return; }
    const at = spot(), there = place;
    try {
      const response = await post(place, 'sync', { seat, name:name(), look:look(), status, note, task, mood, got, wide, to, invite, pet:pet(), level:level(), board:board(), after:last ?? 0, ...at, ...carrying() }), data = response.ok && await response.json(); if (data) stands(mine, there === 'town' ? at.near || '' : there === CLOSED || data.seat === null ? '' : there); if (mine !== run) return;
      // Too many requests from one address: whoever already has the seat keeps it and asks again a little later.
      if (response.status === 429) { if (seat === null || seat !== held) { seat = you = held = null; people = []; } problem = 'place.busy'; changed(); timer = setTimeout(sync, 15000); return; }
      // The door of this living room was shut meanwhile. Anything else that goes wrong may be right again the next time.
      if (response.status === 404 && place === CLOSED) { const code = room; leave(); shut = code; changed(); return; }
      if (!response.ok) throw new Error();
      for (const { id, note } of [...data.people, ...data.around || []]) { if (note && noted.get(id) !== note && noted.has(id)) words.delete(id); noted.set(id, note); }
      // Whoever stays where they are notices when somebody who sat with them, or spoke to them, has gone.
      const me = where(), stays = stood && me && Math.hypot(me.x - stood.x, me.z - stood.z) < 6 || seat !== null && held === seat; stood = me && { x:me.x, z:me.z };
      if (stays && data.seat === seat) { const still = new Set([...data.people, ...data.around || []].map(one => one.id)); for (const one of [...people, ...around]) if (one.id !== you && one.id !== 'me' && !still.has(one.id) && !quiet.has(one.id) && (seat !== null && people.includes(one) || words.has(one.id) && me && Math.hypot(one.x - me.x, one.z - me.z) < NEARBY) && !(one.id === to && invite.startsWith('home:'))) gone(one); }
      ({ seat, you } = data); people = invited(data.people); held = seat; around = invited(data.around || []); calls = data.calls || []; if (moves === moved) { play(data.relay); sits(data); }
      widely(data.wide); for (const gift of data.gifts || []) if (gift.n > got) { got = gift.n; if (!quiet.has(gift.id)) given(gift); }
      // What was said before the reader came is not theirs to hear.
      // An answer that was overtaken by a later one must not turn the count back; only a new server does.
      const anew = asked !== null && data.last < asked; if (anew) newest = 0;
      if (last !== null) hear(data.messages); else newest = data.last; last = anew ? data.last : Math.max(last ?? 0, data.last); problem = data.taken ? 'place.taken' : '';
    } catch {
      if (mine !== run) return;
      // Without the server the seat still holds, alone.
      if (seat !== null) { you ||= 'me'; people = [{ ...people.find(person => person.id === you), ...carrying(), id:you, seat, name:name(), look:look(), level:level(), status, note, ...doing() }]; } else people = []; around = [];
      problem = 'place.offline';
    }
    changed(); timer = setTimeout(sync, pace());
  }
  // The server counts the minutes; without it they are counted here.
  const doing = () => ({ task, mood, minutes:task ? Math.floor((Date.now() - began) / 60000) : 0 });
  const spot = () => { const at = place === CLOSED ? null : where(); return at ? { x:at.x, z:at.z, turn:at.turn, near:at.near || '' } : {}; };
  function leave() { if (!place) return; clearTimeout(timer); const mine = ++run; if (seat !== null || place === 'town') leaving = post(place, 'leave', {}, { keepalive:true }).then(() => stands(mine, ''), () => {}); place = seat = you = last = held = null; note = task = mood = to = invite = ''; game = null; calls = []; sits(null); status = 'book'; people = []; around = []; words.clear(); newest = 0; problem = ''; }
  globalThis.addEventListener?.('pagehide', () => { if (seat !== null || place === 'town') post(place, 'leave', {}, { keepalive:true }).catch(() => {}); });
  globalThis.addEventListener?.('pageshow', event => { if (event.persisted) sync(); });
  async function atTable(way, body) {
    if (!place || place === CLOSED && !room) return false; const at = place; moved++;
    try { const response = await post(at, way, body); if (at !== place) return false; if (!response.ok) return response.status; sits(await response.json()); changed(); return true; } catch { return false; }
  }
  return {
    enter(next, code = '') {
      if (next === place && code === room) return; shut = '';
      // From the street to a seat and back nobody goes away.
      if (place && place !== CLOSED && next !== CLOSED) { place = next; room = code; seat = null; people = []; game = null; sits(null); to = invite = ''; if (next === 'town') { status = 'book'; task = ''; } } else { leave(); place = next; room = code; }
      return sync();
    }, leave, sync,
    // Sits down in the place the reader is in, or in another one straight from the street.
    sit(next, there = place) { if (there !== place) { place = there; people = []; } seat = next; return sync(); },
    // What is done in the typing relay here; the answer is whether it was, or for somebody who has left meanwhile the game that ended with it.
    async relay(action, more = {}) {
      if (!place || place === CLOSED && !room) return false; const at = place; moved++;
      try {
        const response = await post(at, 'relay', { action, ...more }); if (at !== place) { const over = response.ok && (await response.json()).relay; return over?.phase === 'done' && over; }
        if (!response.ok) { problem = action === 'look' || action === 'type' ? problem : response.status === 409 ? 'relay.cannot' : 'place.offline'; changed(); return false; }
        play((await response.json()).relay); problem = ''; changed(); return true;
      } catch { return false; }
    },
    // Opens a table or sits down at one. The answer is true, or the number of the refusal.
    gather:(action, more) => atTable('gather', { action, ...more }), round:(action, more) => atTable('round', { action, ...more }),
    get table() { return table; }, get tables() { return tables; }, get nearTables() { return near; }, get dropped() { return dropped; },
    // Said aloud: whoever is near hears it, and it is gone after a moment.
    // Or to everybody in the world, which stands in the log alone.
    async speak(text, all = false) {
      const said = [...text.trim()].slice(0, SAID).join(''); if (!said || !place) return false;
      if (place === CLOSED && !room) { note = ''; put({ id:you ||= 'me', name:name(), text:said, mine:true }); words.set(you, { text:said, stays:true, until:Date.now() + HEARD_FOR }); changed(); setTimeout(changed, HEARD_FOR + 100); return true; }
      try {
        const response = await post(place, 'say', { kind:all ? 'world' : 'say', text:said, after:last ?? 0, wide });
        if (!response.ok) { problem = { 403:'talk.muted', 429:all ? 'talk.fastWide' : 'talk.fast', 409:'talk.sit' }[response.status] || 'place.offline'; changed(); return false; }
        const data = await response.json(); hear(data.messages); widely(data.wide); last = Math.max(last ?? 0, data.last); problem = ''; changed(); return true;
      } catch { problem = 'place.offline'; changed(); return false; }
    },
    // Words put in someone's mouth on this page only: people out of books have no server to speak through.
    voice(id, text, name) { put({ id, name, text }); words.set(id, { text, until:Date.now() + HEARD_FOR }); changed(); setTimeout(changed, HEARD_FOR + 100); },
    // Something a person did, told among the words.
    mention(id, name, text, done = false, join = '') {
      // Said again within moments it is the same line; asked again with news, only the latest asking can be answered.
      const same = log.findLast(line => line.did && line.id === id && line.text === text && Date.now() - line.at < 20000); if (same && same.join === join) return;
      for (const line of log) if (join && line.id === id && line.join) line.join = '';
      put({ id, name, text, did:true, done, join });
    },
    said:() => log.filter(line => Date.now() - line.at < LATELY && !quiet.has(line.id)),
    saying(id) { const one = words.get(id); return one && one.until > Date.now() && !quiet.has(id) ? one.text : ''; },
    // Once the bubble is gone the last words stay over the head of whoever said them, for as long as the server keeps them.
    last(id) { const one = words.get(id); return one && one.stays && Date.now() < one.until + 591000 && !quiet.has(id) ? one.text : ''; },
    // An invitation can be answered for as long as it counts as said lately, and no longer than what it leads to is there.
    history:() => log.filter(line => !quiet.has(line.id)).map(line => line.join && Date.now() - line.at >= LATELY ? { ...line, join:'' } : line),
    lapse(key) { const line = log.find(line => line.key === key); if (line?.join) { line.join = ''; changed(); } },
    // What is done is seen at once; the others see it with the next answer.
    // Done towards someone, both turn to each other.
    feel(next, someone = '', page = '') { status = next; invite = page; to = /^[0-9a-f]{16}$/.test(someone) ? someone : ''; people = people.map(person => person.id === you ? { ...person, status, to:someone } : person); changed(); return sync(); },
    say(text) { words.delete(you); note = [...text.trim()].slice(0, NOTE).join(''); return sync(); },
    // What the reader is at, and how that goes. Their figure is seen at it at once.
    work(next, pose) { if (next !== task) began = Date.now(); task = next; status = pose; to = invite = ''; people = people.map(person => person.id === you ? { ...person, status, ...doing() } : person); changed(); return sync(); },
    share(next, text) { mood = next; return this.say(text); },
    // Puts the words away here at once, and tells the server; the answer is whether it has taken the report.
    report(id) { quiet.add(id); changed(); return post(place, 'report', { person:id }).then(response => response.ok, () => false); },
    hush(id) { if (!quiet.delete(id)) quiet.add(id); changed(); }, hushed:id => quiet.has(id),
    get seat() { return seat; }, get you() { return you; }, get status() { return status; }, get note() { return note; }, get task() { return task; }, get mood() { return mood; }, get problem() { return problem; },
    // The living room that was left because its door was shut, until the reader goes somewhere else.
    get shut() { return shut; },
    get place() { return place; }, get game() { return game; }, get calls() { return calls; },
    get asking() { return [to, invite]; },
    get around() { return around.map(person => quiet.has(person.id) ? { ...person, note:'', name:'—' } : person); },
    get people() { return people.map(person => quiet.has(person.id) ? { ...person, note:'', name:'—' } : person); },
    // How many others there are in each place. The reader's own place is known only between two answers,
    // so what was counted while they sat down or went is left aside until the next time.
    async counts() {
      const settled = async () => { let last; do { last = pending; await Promise.all([last, leaving]); } while (last !== pending); };
      try { await settled(); const at = counted, data = await (await fetch('/api/places')).json(); await settled(); if (at !== counted) return {}; return at && data.places?.[at] ? { ...data, places:{ ...data.places, [at]:data.places[at] - 1 } } : data; } catch { return {}; }
    },
  };
}
