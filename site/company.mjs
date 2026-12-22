// Sitting down with others: who is in this place, what they brought, how far they are and how they feel.
// One request both says where the reader is and brings back everyone else.
export const STATUSES = { book:'📖', tea:'🍵', heart:'❤️', laugh:'😆', wave:'👋', sleep:'💤' };

export function createCompany({ visitor, name, look, carrying, changed }) {
  let place = null, seat = null, status = 'book', people = [], you = null, problem = '', timer, run = 0;
  const post = (where, action, body, more) => fetch(`/api/places/${where}/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor, ...body }), ...more });
  async function sync() {
    clearTimeout(timer); if (!place) return;
    const mine = ++run;
    try {
      const response = await post(place, 'sync', { seat, name:name(), look:look(), status, ...carrying() }); if (!response.ok) throw new Error();
      const data = await response.json(); if (mine !== run) return;
      ({ seat, you, people } = data); problem = data.taken ? 'place.taken' : '';
    } catch {
      if (mine !== run) return;
      // Without the server the seat still holds, alone.
      people = people.filter(person => person.id === you); problem = 'place.offline';
    }
    changed(); timer = setTimeout(sync, seat === null ? 7000 : 4000);
  }
  function leave() { if (!place) return; if (seat !== null) post(place, 'leave', {}, { keepalive:true }).catch(() => {}); clearTimeout(timer); run++; place = seat = you = null; people = []; problem = ''; }
  globalThis.addEventListener?.('pagehide', () => { if (seat !== null) post(place, 'leave', {}, { keepalive:true }).catch(() => {}); });
  globalThis.addEventListener?.('pageshow', event => { if (event.persisted) sync(); });
  return {
    enter(next) { if (next === place) return; leave(); place = next; sync(); }, leave, sync,
    sit(next) { seat = next; return sync(); },
    feel(next) { status = next; return sync(); },
    get seat() { return seat; }, get you() { return you; }, get people() { return people; }, get problem() { return problem; },
    counts:() => fetch('/api/places').then(response => response.json()).then(data => data.places).catch(() => ({})),
  };
}
