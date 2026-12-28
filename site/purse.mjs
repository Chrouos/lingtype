// Coins earned by reading, sharing and writing, and what they have bought. Kept in this browser, like the reading record.
import { FREE, DEN, PAINT, PLACE, PLAIN_DEN, PLAIN_SET, SET, codeOf, pieceOf, placeOf, put } from './decor.mjs';

export const LOOK = /^[0-7][0-9a-k][0-9a-f]{3}[0-9a-i]$/;
const KEY = 'lingtype-purse', CHARS_PER_COIN = 20, PAID_KEPT = 500;
export const REWARDS = { goal:20, note:15, share:50, relay:10, sign:5, well:3, focus:5 };
// So that sharing for its own sake does not pay.
const PER_DAY = { goal:1, note:5, share:3, relay:3, sign:24, well:1, focus:4 };
// `kind` says what a thing is used for. Whatever costs nothing is there from the start.
// `digit` is how a piece of clothing is written in a look.
export const WARES = [
  ['cat', 'pet', 0], ['shiba', 'pet', 150], ['rabbit', 'pet', 150], ['fox', 'pet', 250], ['penguin', 'pet', 300], ['owl', 'pet', 400],
  ['stripes', 'top', 80, '8'], ['overalls', 'top', 100, '9'], ['knit', 'top', 120, 'a'], ['robe', 'top', 200, 'b'],
  ['ears', 'hat', 80, 'a'], ['tophat', 'hat', 120, '9'], ['halo', 'hat', 160, 'b'], ['goldcrown', 'hat', 300, '8'],
  ['chairs', 'chairs', 0], ['chairs-forest', 'chairs', 120], ['chairs-navy', 'chairs', 120], ['chairs-honey', 'chairs', 120],
  ['rug', 'rug', 0], ['rug-ocean', 'rug', 100], ['rug-moss', 'rug', 100], ['rug-stars', 'rug', 180],
  ['wall', 'wall', 0], ['wall-rose', 'wall', 150], ['wall-sage', 'wall', 150], ['wall-dusk', 'wall', 150],
  ['petbed', 'piece', 120], ['corner-globe', 'piece', 150], ['telescope', 'piece', 240], ['corner-tank', 'piece', 260], ['clock', 'piece', 280], ['corner-gramophone', 'piece', 320],
].map(([id, kind, price, digit]) => ({ id, kind, price, digit }));
export const ROOM = ['chairs', 'rug', 'wall'];
// Hair goes from short to long, and hats of a kind are side by side.
const FREE_LOOKS = { skin:'01234567', hair:'01ghijk6a7f29b3d5e4c8', dye:'0123456789abcdef', legs:'0123456789abcdef', top:'01234567cdef', hat:'07gh4i1c26f53ed' };
// A look for somebody new, out of what is free.
export const anyLook = () => ['skin', 'hair', 'dye', 'top', 'legs', 'hat'].map(part => FREE_LOOKS[part][Math.floor(Math.random() * FREE_LOOKS[part].length)]).join('');
const wareOf = id => WARES.find(ware => ware.id === id), isKind = (id, kind) => wareOf(id)?.kind === kind;
const whole = value => Number.isSafeInteger(value) && value >= 0;

// Everything bought that stands in the room is owned, and stands there once.
const stands = (place, has) => [...place].every((code, i) => parseInt(code, 16) < FREE || has(pieceOf(code)) && place.indexOf(code) === i);
export function validPurse(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !whole(value.coins) || !whole(value.rest) || value.rest >= CHARS_PER_COIN) return false;
  if (![value.owned, value.paid].every(list => Array.isArray(list) && list.length <= PAID_KEPT && list.every(id => typeof id === 'string' && id.length < 200)) || !value.owned.every(id => wareOf(id))) return false;
  const has = id => wareOf(id)?.price === 0 || value.owned.includes(id);
  return isKind(value.pet, 'pet') && has(value.pet) && Boolean(value.room) && typeof value.room === 'object' && ROOM.every(kind => isKind(value.room[kind], kind) && has(value.room[kind])) && (value.room.paint === undefined || PAINT.test(value.room.paint)) && (value.room.place === undefined || PLACE.test(value.room.place) && stands(value.room.place, has)) && (value.room.set === undefined || SET.test(value.room.set)) && (value.room.den === undefined || DEN.test(value.room.den));
}
const pick = ({ coins, rest, owned, paid, pet, room }, paint, place) => ({ coins, rest, owned:[...owned], paid:[...paid], pet, room:{ ...Object.fromEntries(ROOM.map(kind => [kind, room[kind]])), paint:room.paint || paint, place:placeOf(room, place), set:room.set || PLAIN_SET, den:room.den || PLAIN_DEN } });

// Whoever read before there were coins starts with some for what they have typed.
export function createPurse({ storage, chars = 0, today, paint = '0000', place = '000000' }) {
  let state;
  try { const saved = JSON.parse(storage?.getItem(KEY)); if (validPurse(saved)) state = pick(saved, paint, place); } catch { /* a new purse */ }
  const fresh = !state;
  state ||= pick({ coins:Math.min(500, Math.floor(chars / CHARS_PER_COIN)), rest:0, owned:[], paid:[], pet:'cat', room:Object.fromEntries(ROOM.map(kind => [kind, kind])) }, paint, place);
  // What cannot be kept does not happen: the purse stays as it was, and whoever asked is told by a false.
  const save = next => { try { storage?.setItem(KEY, JSON.stringify(next)); } catch { return false; } state = next; return true; };
  // Letters typed while nothing could be kept. They are counted as soon as it can.
  let owed = 0;
  if (fresh && state.coins) save(state);
  const owns = id => wareOf(id)?.price === 0 || state.owned.includes(id);
  return {
    get coins() { return state.coins; },
    // All that was ever earned, counted in letters.
    get xp() { return (state.coins + state.owned.reduce((sum, id) => sum + wareOf(id).price, 0)) * CHARS_PER_COIN + state.rest; },
    get pet() { return state.pet; }, get room() { return { ...state.room }; }, owns,
    typed(count) {
      owed += Math.max(0, Math.round(count) || 0); if (!owed) return 0;
      const total = state.rest + owed, coins = Math.floor(total / CHARS_PER_COIN);
      if (!save({ ...state, coins:state.coins + coins, rest:total % CHARS_PER_COIN })) return 0;
      owed = 0; return coins;
    },
    // Paid once for each thing, and a few times a day.
    reward(kind, id) {
      const day = today(), name = `${kind}:${id}`, paid = state.paid.map(entry => entry.split('@'));
      if (paid.some(([key]) => key === name) || paid.filter(([key, when]) => key.startsWith(`${kind}:`) && when === day).length >= PER_DAY[kind]) return 0;
      return save({ ...state, coins:state.coins + REWARDS[kind], paid:[...state.paid, `${name}@${day}`].slice(-PAID_KEPT) }) ? REWARDS[kind] : 0;
    },
    buy(id) {
      const ware = wareOf(id); if (!ware || owns(id) || ware.price > state.coins) return false;
      return save({ ...state, coins:state.coins - ware.price, owned:[...state.owned, id] });
    },
    use(id) {
      const ware = wareOf(id); if (!ware || !owns(id)) return false;
      if (ware.kind === 'pet') return save({ ...state, pet:id });
      if (ROOM.includes(ware.kind)) return save({ ...state, room:{ ...state.room, [ware.kind]:id } });
      return ware.kind !== 'piece' || this.arrange(put(state.room.place, codeOf(id)));
    },
    arrange(place) { return PLACE.test(place) && stands(place, owns) && save({ ...state, room:{ ...state.room, place } }); },
    // The furniture of the house itself: put away, brought out, or in another colour.
    fit(set) { return SET.test(set) && save({ ...state, room:{ ...state.room, set } }); },
    // The large things at the far end, and the pot and the lantern.
    fill(den) { return DEN.test(den) && save({ ...state, room:{ ...state.room, den } }); },
    // Paint costs nothing. It goes over a wallpaper, which stays owned.
    paint(value, wall = false) { return PAINT.test(value) && save({ ...state, room:{ ...state.room, paint:value, ...(wall ? { wall:'wall' } : {}) } }); },
    // What a part of the reader's look can be: what is free, and then what was bought.
    choices:part => [...FREE_LOOKS[part], ...WARES.filter(ware => ware.kind === part && owns(ware.id)).map(ware => ware.digit)],
  };
}
