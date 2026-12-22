// Sitting down with others: who is in this place, what they brought, how far they are, what they do and say.
// One request both says where the reader is and brings back everyone else.
export const STATUSES = { book:'📖', tea:'🍵', think:'💭', write:'✏️', music:'🎧', stretch:'🙆', wave:'👋', heart:'❤️', laugh:'😆', cheer:'🎉', dance:'💃', sleep:'💤' };
export const NOTE = 60;

export function createCompany({ visitor, name, look, carrying, changed }) {
  let place = null, room = '', seat = null, status = 'book', note = '', to = '', people = [], you = null, problem = '', timer, run = 0;
  // People whose words the reader would rather not see, for as long as they sit there.
  const quiet = new Set();
  const post = (where, action, body, more) => fetch(`/api/places/${where}/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor, room, ...body }), ...more });
  async function sync() {
    clearTimeout(timer); if (!place) return;
    const mine = ++run;
    // A living room whose door is shut is the reader's alone.
    if (place === 'home' && !room) { you = 'me'; people = seat === null ? [] : [{ ...carrying(), id:you, seat, name:name(), look:look(), status, note, to }]; problem = ''; changed(); return; }
    try {
      const response = await post(place, 'sync', { seat, name:name(), look:look(), status, note, to, ...carrying() }); if (mine !== run) return;
      if (response.status === 429) { seat = you = null; people = []; problem = 'place.busy'; changed(); timer = setTimeout(sync, 15000); return; }
      if (!response.ok) throw new Error();
      const data = await response.json(); if (mine !== run) return;
      ({ seat, you, people } = data); problem = data.taken ? 'place.taken' : '';
    } catch {
      if (mine !== run) return;
      // Without the server the seat still holds, alone.
      if (seat !== null) { you ||= 'me'; people = [{ ...people.find(person => person.id === you), ...carrying(), id:you, seat, name:name(), look:look(), status, note }]; } else people = [];
      problem = 'place.offline';
    }
    changed(); timer = setTimeout(sync, seat === null ? 7000 : 4000);
  }
  function leave() { if (!place) return; if (seat !== null) post(place, 'leave', {}, { keepalive:true }).catch(() => {}); clearTimeout(timer); run++; place = seat = you = null; note = to = ''; status = 'book'; people = []; problem = ''; quiet.clear(); }
  globalThis.addEventListener?.('pagehide', () => { if (seat !== null) post(place, 'leave', {}, { keepalive:true }).catch(() => {}); });
  globalThis.addEventListener?.('pageshow', event => { if (event.persisted) sync(); });
  return {
    enter(next, code = '') { if (next === place && code === room) return; leave(); place = next; room = code; sync(); }, leave, sync,
    sit(next) { seat = next; return sync(); },
    // What is done is seen at once; the others see it with the next answer.
    // Done towards someone, both turn to each other.
    feel(next, someone = '') { status = next; to = /^[0-9a-f]{16}$/.test(someone) ? someone : ''; people = people.map(person => person.id === you ? { ...person, status, to:someone } : person); changed(); return sync(); },
    say(text) { note = [...text.trim()].slice(0, NOTE).join(''); return sync(); },
    // Tells the server, and puts the words away here at once.
    report(id) { quiet.add(id); changed(); return post(place, 'report', { person:id }).catch(() => {}); },
    hush(id) { if (!quiet.delete(id)) quiet.add(id); changed(); }, hushed:id => quiet.has(id),
    get seat() { return seat; }, get you() { return you; }, get status() { return status; }, get note() { return note; }, get problem() { return problem; },
    get people() { return people.map(person => quiet.has(person.id) ? { ...person, note:'', name:'—' } : person); },
    counts:() => fetch('/api/places').then(response => response.json()).then(data => data.places).catch(() => ({})),
  };
}
