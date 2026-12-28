// How a room can be done up: what is painted, and what was bought for it. The house and the living room friends see share this.
export const CHAIRS = { chairs:['#7b3f4d', '#96505a'], 'chairs-forest':['#3f7a5c', '#5a9a72'], 'chairs-navy':['#3f5490', '#5f78b8'], 'chairs-honey':['#b9792f', '#dba04a'] };
export const RUGS = { rug:['#d2b184', '#c48a5c', '#9c4a52', '#86404b'], 'rug-ocean':['#cfe3e6', '#5f9fb8', '#3f6f9a', '#35608c'], 'rug-moss':['#e0dcb0', '#9ab06a', '#5f8a52', '#527a48'], 'rug-stars':['#f0d9a4', '#8a78c8', '#ffe08a', '#3a3470'] };
// A wallpaper covers the paint; `wall` itself is the painted wall.
const PAPERS = { 'wall-rose':['#c98a94', '#a9626e'], 'wall-sage':['#93ad7c', '#6f8c5e'], 'wall-dusk':['#8f7cc0', '#5b4a8f'] };
// A picture is drawn from its colour at u across and v up, both from 0 to 1.
const PICTURES = [
  (u, v) => v < .3 ? '#2f5a4a' : v < .5 ? '#3f6f8a' : Math.hypot(u - .68, v - .76) < .1 ? '#f1e9c9' : '#22345a',
  (u, v) => v < .75 - Math.abs(u - .4) * 1.3 ? v > .5 ? '#f4f1ea' : '#6f7fa8' : v < .55 - Math.abs(u - .82) * 1.4 ? '#54648c' : '#f0b98a',
  (u, v) => Math.hypot(u - .5, v - .68) < .1 ? '#ffd36e' : Math.hypot(u - .5, v - .68) < .26 ? '#e9695c' : Math.abs(u - .5) < .05 && v < .5 || Math.hypot(u - .68, v - .28) < .1 ? '#4f9a5f' : '#efe4cf',
  (u, v) => (Math.abs(u - .36) < .07 || Math.abs(u - .64) < .07) && v > .4 && v < .52 ? '#ffd36e' : v < .66 && Math.abs(u - .5) < .3 || v < .86 && (Math.abs(u - .28) < .08 || Math.abs(u - .72) < .08) ? '#2c2a40' : '#c98a94',
  (u, v) => v < .22 ? '#d8b982' : v < .5 ? '#4f9fb8' : Math.hypot(u - .5, v - .5) < .24 ? '#ffb04a' : '#f28a6a',
  (u, v) => ['#d9604f', '#e9b44f', '#5b86c4', '#f0dcb4', '#5f8f63', '#a27bc0'][(Math.floor(u * 3.99) * 5 + Math.floor(v * 2.99) * 2) % 6],
];
// Each part of a room that is painted or hung, with its choices. One digit for each part, like a reader's look.
export const PARTS = {
  wall:[['#55838f', '#3f6470'], ['#e2c7a0', '#d6b88e'], ['#c98f86', '#b97a72'], ['#8fae8a', '#7a9c78'], ['#7f93bd', '#6b80ad'], ['#b7a0cb', '#a48bbb'], ['#e0b05c', '#cf9c48'], ['#c96f55', '#b55e48'], ['#ece3d6', '#dfd4c4'], ['#4a4f7c', '#3c4069'], ['#5f9a8c', '#4c877a']],
  trim:[['#6a4a40', '#5d4038', '#9a6f58'], ['#efe4cf', '#dccdb2', '#fff6e2'], ['#4f6b5a', '#435c4d', '#7f9c86'], ['#3f4a6b', '#35405e', '#6f7ca3'], ['#9a6a42', '#865a36', '#c08c5e'], ['#7a4452', '#693a47', '#a96a78']],
  floor:[['#8a5f48', '#7f5642', '#93684e', '#86593f'], ['#c79a6a', '#bd9061', '#d0a475', '#c3955f'], ['#5c4238', '#543b32', '#654a3e', '#573f35'], ['#a9a3b4', '#9e98aa', '#b3adbd', '#a49eb0'], ['#b8755a', '#ad6b51', '#c27f63', '#b27055']],
  picture:PICTURES,
};
export const PAINT = /^[0-9a][0-5][0-4][0-5]$/;
const NAMES = Object.keys(PARTS), PLAIN = { chairs:'chairs', rug:'rug', wall:'wall', paint:'0000' };
// Until it is painted, a house follows from its reader's own number, so that no street looks the same.
export const firstPaint = number => NAMES.map((name, i) => (parseInt(String(number).slice(8 + i * 2, 10 + i * 2), 16) || 0) % PARTS[name].length).map(n => n.toString(16)).join('');
export const painted = (paint, part, choice) => [...paint].map((digit, i) => NAMES[i] === part ? choice.toString(16) : digit).join('');
export const choiceOf = (paint, part) => parseInt(paint[NAMES.indexOf(part)], 16);
// Before there were six places there was only the one under the window.
const earlier = (room, rest = '000000') => `${codeOf(room?.corner) || '0'}${rest.slice(1)}`;
export const placeOf = (room, rest) => PLACE.test(room?.place || '') ? room.place : earlier(room, rest);
// A room as it was sent, with the plain one in place of anything unknown.
export function roomOf(value) {
  const known = { chairs:Object.keys(CHAIRS), rug:Object.keys(RUGS), wall:['wall', ...Object.keys(PAPERS)] };
  return { ...Object.fromEntries(Object.keys(known).map(kind => [kind, known[kind].includes(value?.[kind]) ? value[kind] : PLAIN[kind]])), paint:PAINT.test(value?.paint || '') ? value.paint : PLAIN.paint, den:DEN.test(value?.den || '') ? value.den : PLAIN_DEN, place:placeOf(value), set:SET.test(value?.set || '') ? value.set : PLAIN_SET };
}
// `seats` are the chairs at the back, in front and the reader's own; one that is put away is null.
export const colours = room => ({ seats:['back', 'front', 'own'].map(part => fixed(room.set, part) ? seatOf(room, fixed(room.set, part)) : null), table:TABLES[Math.max(0, fixed(room.set, 'table') - 1)], lamp:LAMPS[Math.max(0, fixed(room.set, 'lamp') - 1)], curtain:CURTAINS[Math.max(0, fixed(room.set, 'curtain') - 1)],
  chairs:CHAIRS[room.chairs], rug:fixed(room.set, 'rug') > 1 ? PLAIN_RUGS[fixed(room.set, 'rug') - 2] : RUGS[room.rug], wall:PAPERS[room.wall] || PARTS.wall[choiceOf(room.paint, 'wall')], trim:PARTS.trim[choiceOf(room.paint, 'trim')], floor:PARTS.floor[choiceOf(room.paint, 'floor')], picture:PICTURES[choiceOf(room.paint, 'picture')] });
// What a choice looks like on a button.
export function swatch(part, i) {
  const cell = part === 'picture' ? (x, y) => PICTURES[i]((x + .5) / 12, 1 - (y + .5) / 8) : part === 'floor' ? (x, y) => PARTS.floor[i][(Math.floor(y / 2) + (x === y * 5 % 12 ? 1 : 0)) % 4] : part === 'trim' ? (x, y) => PARTS.trim[i][y < 1 ? 2 : x % 4 ? 0 : 1] : (x, y) => PARTS.wall[i][x % 4 === 1 && y % 4 === 1 ? 0 : 1];
  return `<svg class="pixels" viewBox="0 0 12 8" aria-hidden="true" shape-rendering="crispEdges">${Array.from({ length:96 }, (_, n) => `<path fill="${cell(n % 12, Math.floor(n / 12))}" d="M${n % 12} ${Math.floor(n / 12)}h1v1h-1z"/>`).join('')}</svg>`;
}
// ---- the furniture that comes with the house
// One digit for each: 0 is put away, 1 is as it came, and the rest are other colours. The reader's own chair always stays, to be read in.
const FABRICS = [['#8a8598', '#a8a3b5'], ['#c9b48c', '#e2d2b0'], ['#b9657f', '#d98aa0'], ['#6a5496', '#8a74b8'], ['#2f7a78', '#4a9c96']];
const TABLES = [['#a8683c', '#7a4a3a'], ['#5c4238', '#3f2c26'], ['#efe4cf', '#c4b596'], ['#5f8fa8', '#44708a']], LAMPS = ['#c9c6dc', '#e9b44f', '#57546e'];
const PLAIN_RUGS = [['#d9d4e2', '#a8a3b5', '#8a8598', '#77728a'], ['#f6e2dc', '#e0a3ac', '#c97f8e', '#b96f80'], ['#e6efe0', '#7fb8a8', '#4a8f88', '#3f827c']], CURTAINS = ['#a8484a', '#3f7a5c', '#3f5490', '#d8a24e', '#e6dac2', '#7b5ea8'];
export const FIXTURES = { back:FABRICS.length + 1, front:FABRICS.length + 1, own:FABRICS.length + 1, table:TABLES.length, lamp:LAMPS.length, rug:PLAIN_RUGS.length + 1, books:1, curtain:CURTAINS.length };
const FIXED = Object.keys(FIXTURES);
// A house starts with one chair for a guest, so that there is room to walk.
export const SET = /^[0-6]{2}[1-6][0-4][0-3][0-4][01][0-6]$/, PLAIN_SET = '01111101';
export const optionsOf = part => Array.from({ length:FIXTURES[part] + 1 }, (_, i) => i).slice(part === 'own' ? 1 : 0);
export const fixed = (set, part) => Number(set[FIXED.indexOf(part)]);
export const refit = (set, part, i) => [...set].map((digit, at) => FIXED[at] === part ? String(i) : digit).join('');
export const mixedSet = () => FIXED.map(part => { const all = optionsOf(part); return all[Math.floor(Math.random() * all.length)]; }).join('');
// The guests of a story sit somewhere, by the table and under the lamp.
export const forGuests = set => ['back', 'front', 'table', 'lamp'].reduce((all, part) => fixed(all, part) ? all : refit(all, part, 1), set);
const seatOf = (room, i) => i < 2 ? CHAIRS[room.chairs] : FABRICS[i - 2];
const LOOKS = {
  chair:['...ddddd...', '..dfffffd..', '..dfffffd..', 'dd.fffff.dd', 'dddfffffddd', 'ddddddddddd', '.d.......d.'], table:['.fffffffff.', 'fffffffffff', '.ddddddddd.', '....ddd....', '....ddd....', '....ddd....', '..ddddddd..'],
  lamp:['..y..y..y..', '..y..y..y..', '..fffffff..', '.....f.....', '.....f.....', '.....f.....', '...fffff...'], rug:['fffffffffff', 'fdddddddddf', 'fdaaaaaaadf', 'fdaaaaaaadf', 'fdaaaaaaadf', 'fdddddddddf', 'fffffffffff'],
  books:['...........', '..rrrrrrr..', '...bbbbbbb.', '..yyyyyyy..', '...gggggggg', '.pppppppp..', '...........'], curtain:['nnnnnnnnnnn', '.fff...fff.', '.fff...fff.', '.fff...fff.', '.fff...fff.', '.fff...fff.', '.fff...fff.'],
};
// A piece of furniture on a button, in the colours of a choice.
export function fixtureLook(part, i, room) {
  const seat = ['back', 'front', 'own'].includes(part), [f, d, , a] = seat ? seatOf(room, i) : part === 'table' ? TABLES[i - 1] : part === 'lamp' ? [LAMPS[i - 1]] : part === 'rug' ? i === 1 ? RUGS[room.rug] : PLAIN_RUGS[i - 2] : part === 'curtain' ? [CURTAINS[i - 1]] : [];
  const ink = { f:seat ? d : f, d:seat ? f : d, a, y:'#fff1c9', n:'#d0804f', r:'#d9604f', b:'#5b86c4', g:'#7fae6a', p:'#a27bc0' }; ink.y = part === 'books' ? '#e9b44f' : ink.y;
  return `<svg class="pixels" viewBox="0 0 11 7" aria-hidden="true" shape-rendering="crispEdges">${LOOKS[seat ? 'chair' : part].flatMap((row, y) => [...row].map((dot, x) => dot === '.' ? '' : `<path fill="${ink[dot]}" d="M${x} ${y}h1v1h-1z"/>`)).join('')}</svg>`;
}
// ---- what stands about the room
// Six places can each hold one thing, written as one digit a place. The first is under the window.
export const PLACE = /^[0-9ab]{6}$/, SPOTS = 6;
// From nothing at all to a stool with tea: these are free, and there may be several of each. From FREE on they are bought, one of each.
export const FREE = 6;
const BOUGHT = { 'corner-globe':'6', 'corner-tank':'7', 'corner-gramophone':'8', clock:'9', telescope:'a', petbed:'b' };
export const codeOf = id => BOUGHT[id], pieceOf = code => Object.keys(BOUGHT).find(id => BOUGHT[id] === code);
// Half the places start empty.
export const firstPlace = number => `0${Array.from({ length:SPOTS - 1 }, (_, i) => { const code = (parseInt(String(number).slice(16 + i * 2, 18 + i * 2), 16) || 0) % (FREE * 2); return code < FREE ? code : 0; }).join('')}`;
// Puts a thing somewhere: where it is asked for, else where it stands, else the first empty place. What was bought is only in one place at a time.
export function put(place, code, spot = place.includes(code) ? place.indexOf(code) : Math.max(0, place.indexOf('0'))) {
  return [...place].map((old, i) => i === spot ? code : old === code && parseInt(code, 16) >= FREE ? '0' : old).join('');
}
// Where the places are, from the middle of each: in the house, and in the living room friends come to.
export const HOUSE_SPOTS = [[88, 7], [18, 7], [12, 56], [30, 20], [72, 28], [104, 55]], PARLOUR_SPOTS = [[46, -34], [-49, -30], [-51, 37], [52, 23], [-4, -14], [52, 40]];
// ---- the house itself, and the garden round it
// The floor from corner to corner, the ground it stands on as an oval, and where the balloon is tied up.
export const HOUSE = [-3, 161, -3, 65], GARDEN = { x:74, z:40, rx:120, rz:76 }, BERTH = [152, -52];
// Beyond the window there is room for large things: three places, a digit for each, 0 for nothing. Every kind comes in three colours.
// After them stand the paint pot and the lantern, which can only be there or not. Friends never come in here, so none of this leaves the browser.
export const LARGE = ['bed', 'desk', 'wardrobe', 'table'], LARGE_COLOURS = 3, LARGE_SPOTS = [[119, 11], [146, 11], [133, 49]], EXTRAS = ['pot', 'lantern'];
export const DEN = /^[0-9a-c]{3}[01]{2}$/, PLAIN_DEN = '41a11';
export const largeCodes = () => Array.from({ length:LARGE.length * LARGE_COLOURS + 1 }, (_, i) => i.toString(16));
export const largeOf = code => { const i = parseInt(code, 16) - 1; return i < 0 ? null : { kind:LARGE[Math.floor(i / LARGE_COLOURS)], colour:i % LARGE_COLOURS }; };
export const putLarge = (den, spot, code) => [...den].map((old, i) => i === spot ? code : old).join('');
export const extra = (den, part) => Number(den[LARGE_SPOTS.length + EXTRAS.indexOf(part)]);
export const putExtra = (den, part, i) => putLarge(den, LARGE_SPOTS.length + EXTRAS.indexOf(part), String(i));
export const mixedDen = den => { const kinds = [...LARGE]; return LARGE_SPOTS.map(() => (LARGE.indexOf(kinds.splice(Math.floor(Math.random() * kinds.length), 1)[0]) * LARGE_COLOURS + 1 + Math.floor(Math.random() * LARGE_COLOURS)).toString(16)).join('') + den.slice(LARGE_SPOTS.length); };
// How one rests on a thing: where, turned which way, and doing what. A wardrobe is only opened.
const RESTS = { bed:{ at:[10, 8, 0], turn:Math.PI / 2, doing:'lie' }, desk:{ at:[0, 6, -6], turn:0, doing:'book', reads:true }, table:{ at:[-11, 6, 0], turn:Math.PI / 2, doing:'tea' } };
export function restOf(den, i) { const rest = RESTS[largeOf(den[i])?.kind], [x, z] = LARGE_SPOTS[i]; return rest ? { ...rest, i, at:[x + rest.at[0], rest.at[1], z + rest.at[2]] } : null; }
// Each is drawn around the middle of its place, at most seven to either side and five to the back and front.
const WOOD = '#7a4a3a', OAK = '#a8683c', COPPER = '#d0804f', IRON = '#3c3a52', DARK = '#29283d', CREAM = '#efe4cf', GOLD = '#e9b44f', GREENS = ['#4f9a5f', '#3f8458', '#6bb06a', '#2f6e50'];
const speck = (x, y, z) => Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5) % 1;
const ball = (s, cx, cy, cz, r, color) => { const n = Math.ceil(r); for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) if (Math.hypot(x, y, z) <= r) { const c = color(x, y, z); if (c) s.set(cx + x, cy + y, cz + z, c); } };
const PIECES = [
  () => {},
  s => { s.fill(-3, 3, 0, 5, -3, 3, '#b5654a').fill(-4, 4, 5, 6, -4, 4, '#cf7d58').fill(0, 0, 7, 12, 0, 0, '#5d4038'); ball(s, 0, 16, 0, 5.6, (x, y, z) => speck(x, y, z) < .72 ? GREENS[Math.floor(speck(z, x, y) * 4)] : null); },
  s => { s.fill(-3, 3, 0, 3, -3, 3, '#5b86c4').fill(-2, 2, 4, 6, -2, 2, '#7ea2d8').fill(-3, 3, 7, 7, -3, 3, '#5b86c4'); for (const [x, z, h, c] of [[-3, 0, 13, '#e9695c'], [0, -2, 16, '#ffd36e'], [3, 1, 12, '#ff9fb4'], [0, 3, 11, '#fff1dc'], [-1, 1, 14, '#b9a2f2']]) s.fill(x, x, 8, h, z, z, GREENS[1]).fill(x - 1, x + 1, h, h + 1, z - 1, z + 1, c).set(x, h + 1, z, GOLD); },
  s => ['#d9604f', '#5b86c4', GOLD, '#7fae6a', '#a27bc0', '#f0dcb4', '#c97a4a'].forEach((color, i) => s.fill(-5 + i * 3 % 4, 3 + i * 3 % 4, i * 2, i * 2 + 1, -3 + i % 2, 2 + i % 2, (x, y, z) => z === 2 + i % 2 && y % 2 === 0 ? CREAM : color)),
  s => { s.fill(-7, 2, 0, 3, -4, 4, '#a27bc0').fill(-6, 1, 4, 4, -3, 3, '#b993d4').fill(-1, 7, 0, 2, -1, 5, GOLD).fill(0, 6, 3, 3, 0, 4, '#f3c878').fill(-4, 3, 5, 7, -3, 2, '#5f9a8c').fill(-3, 2, 8, 8, -2, 1, '#7cb5a7'); },
  s => { s.fill(-5, 5, 7, 8, -4, 4, OAK); for (const x of [-4, 4]) for (const z of [-3, 3]) s.fill(x, x, 0, 6, z, z, WOOD); s.fill(-4, 1, 9, 12, -2, 2, CREAM).fill(-3, 0, 13, 13, -1, 1, CREAM).set(-1, 14, 0, '#d9604f').fill(2, 2, 11, 12, 0, 0, CREAM).fill(3, 5, 9, 10, 1, 3, '#d9604f').set(4, 10, 2, WOOD); },
  s => { s.fill(-4, 4, 0, 0, -3, 3, WOOD).fill(0, 0, 1, 5, 0, 0, WOOD).fill(-7, -7, 8, 14, 0, 0, COPPER); ball(s, 0, 12, 0, 6.3, (x, y, z) => Math.sin(x * .8 + y * .5) + Math.cos(z * .7 - y * .6) > .5 ? '#6bb06a' : '#4f86c4'); },
  s => {
    s.fill(-7, 7, 0, 5, -3, 3, WOOD).fill(-6, 6, 6, 7, -3, 3, '#e0c38f').fill(-6, 6, 8, 15, -3, 3, '#6fb6d8').fill(-7, 7, 16, 16, -3, 3, IRON).fill(-7, 7, 6, 6, -3, 3, IRON);
    for (const [x, y, c] of [[-5, 13, '#ff9a4a'], [0, 10, '#ffd36e'], [2, 14, '#ff7a8a']]) s.fill(x, x + 2, y, y + 1, 4, 4, c, true).set(x + 3, y + 1, 4, c, true).set(x + 3, y, 4, c, true); for (const [x, h] of [[-5, 4], [-1, 2], [5, 5]]) s.fill(x, x, 8, 7 + h, 4, 4, GREENS[0]);
  },
  s => { s.fill(-5, 5, 0, 8, -4, 4, WOOD).fill(-4, 4, 2, 6, 5, 5, OAK).fill(-4, 4, 9, 9, -4, 4, DARK).set(0, 10, 0, '#d9604f').fill(4, 4, 10, 14, -1, -1, COPPER); for (let i = 0; i < 6; i++) { const r = i * .85; for (let y = -5; y <= 5; y++) for (let z = -5; z <= 5; z++) { const far = Math.hypot(y, z); if (far <= r + .5 && (far > r - .8 || i === 0)) s.set(3 - i, 17 + y, z, i === 5 ? '#ffd36e' : '#e0a83c'); } } },
  s => { s.fill(-5, 5, 0, 3, -3, 3, WOOD).fill(-4, 4, 4, 20, -2, 2, OAK).fill(-5, 5, 21, 31, -3, 3, WOOD).fill(-3, 3, 32, 33, -2, 2, WOOD).fill(-2, 2, 6, 18, 3, 3, DARK).fill(0, 0, 9, 18, 4, 4, GOLD).fill(-1, 1, 7, 9, 4, 4, GOLD).fill(-3, 3, 23, 29, 4, 4, CREAM).fill(0, 0, 26, 28, 5, 5, DARK).fill(0, 2, 26, 26, 5, 5, DARK); },
  s => { for (let i = 0; i <= 12; i++) { const k = 1 - i / 12; for (const [x, z] of [[-5, 3], [5, 3], [0, -5]]) s.set(Math.round(x * k), i, Math.round(z * k), OAK); } for (let i = -6; i <= 6; i++) { const wide = i > 2 ? 2 : 1; s.fill(i, i, 15 + Math.round(i * .7) - wide, 15 + Math.round(i * .7) + wide, -wide, wide, i === 6 ? '#9fd0f0' : i % 4 === 3 ? GOLD : '#3f5490'); } },
  s => { s.fill(-7, 7, 0, 4, -5, 5, (x, y, z) => { const far = Math.hypot(x / 7.4, z / 5.4); return far > 1 ? null : far > .72 ? y > 3 ? '#c98f5c' : OAK : y < 2 ? '#f0dcb4' : null; }).fill(-3, 1, 2, 3, -1, 2, '#e9695c'); },
];
// Something to draw on whose middle is somewhere else.
const moved = (s, dx, dz) => { const at = { set(x, y, z, ...rest) { s.set(x + dx, y, z + dz, ...rest); return at; }, fill(x0, x1, y0, y1, z0, z1, color, lit) { s.fill(x0 + dx, x1 + dx, y0, y1, z0 + dz, z1 + dz, typeof color === 'function' ? (x, y, z) => color(x - dx, y, z - dz) : color, lit); return at; } }; return at; };
export function furniture(s, place, spots) { spots.forEach(([x, z], i) => PIECES[parseInt(place[i], 16)](moved(s, x, z))); }
// The large ones reach at most thirteen to either side and nine to the back and front. The wood, its dark side, and the cloth.
const LARGE_LOOKS = { bed:[[OAK, WOOD, '#5b86c4', '#7ea2d8'], ['#efe4cf', '#c4b596', '#c97f8e', '#e0a3ac'], ['#5c4238', '#3f2c26', '#4a8f68', '#6bb088']], desk:[[OAK, WOOD, '#3f7a5c'], ['#efe4cf', '#c4b596', '#5b86c4'], ['#5c4238', '#3f2c26', '#a8484a']],
  wardrobe:[[OAK, WOOD, '#c98f5c'], ['#efe4cf', '#c4b596', '#fff6e2'], ['#5f8fa8', '#44708a', '#7fb0c8']], table:[[OAK, WOOD, '#a8484a'], ['#efe4cf', '#c4b596', '#5b86c4'], ['#5c4238', '#3f2c26', '#e9b44f']] };
const LARGE_PIECES = {
  bed(s, [wood, dark, cloth, light]) {
    s.fill(-13, -12, 0, 14, -8, 8, (x, y, z) => y === 14 && Math.abs(z) > 6 ? null : y === 13 || Math.abs(z) > 6 ? dark : wood).fill(12, 12, 0, 8, -8, 8, dark).fill(-11, 11, 2, 3, -8, 8, wood);
    for (const z of [-8, 8]) for (const x of [-11, 11]) s.fill(x, x, 0, 1, z, z, dark);
    s.fill(-11, 11, 4, 6, -7, 7, CREAM).fill(-10, -6, 7, 7, -5, 5, '#fff6e2').fill(-3, 11, 4, 7, -8, 8, (x, y, z) => x < -1 ? CREAM : (x + z + 40) % 6 === 0 ? light : cloth);
  },
  desk(s, [wood, dark, cloth]) {
    s.fill(-12, 12, 10, 11, 0, 8, (x, y) => y === 11 ? wood : dark); for (const x of [-12, 12]) for (const z of [0, 8]) s.fill(x, x, 0, 9, z, z, dark);
    s.fill(6, 11, 3, 9, 1, 8, wood).fill(7, 10, 8, 8, 8, 8, dark).fill(7, 10, 5, 5, 8, 8, dark);
    s.fill(-3, 3, 5, 5, -9, -3, wood).fill(-3, 3, 6, 15, -9, -9, (x, y) => y > 8 && y < 14 && Math.abs(x) < 3 ? cloth : dark); for (const x of [-3, 3]) for (const z of [-9, -3]) s.fill(x, x, 0, 4, z, z, dark);
    s.fill(-10, -8, 12, 12, 3, 5, IRON).fill(-9, -9, 13, 17, 4, 4, IRON).fill(-11, -7, 18, 19, 2, 6, cloth).fill(-9, -9, 17, 17, 4, 4, '#ffe7b8', true);
    s.fill(7, 11, 12, 12, 2, 6, '#d9604f').fill(6, 10, 13, 13, 2, 6, '#5b86c4').fill(-3, 1, 12, 12, 4, 7, CREAM).set(3, 12, 5, GOLD);
  },
  wardrobe(s, [wood, dark, panel]) {
    s.fill(-9, 9, 0, 1, -7, 1, dark).fill(-9, 9, 2, 26, -7, 1, wood).fill(-10, 10, 27, 28, -8, 2, dark);
    s.fill(-8, -1, 8, 25, 2, 2, (x, y) => x === -8 || x === -1 || y === 8 || y === 25 ? dark : panel).fill(1, 8, 8, 25, 2, 2, (x, y) => x === 1 || x === 8 || y === 8 || y === 25 ? dark : panel).fill(-8, 8, 3, 6, 2, 2, panel);
    for (const x of [-2, 2]) s.fill(x, x, 15, 17, 3, 3, GOLD); s.fill(-4, -3, 5, 5, 3, 3, GOLD).fill(3, 4, 5, 5, 3, 3, GOLD);
  },
  table(s, [wood, dark, cloth]) {
    s.fill(-6, 6, 9, 10, -8, 8, (x, y, z) => y === 9 ? dark : Math.abs(x) < 3 ? cloth : wood); for (const x of [-5, 5]) for (const z of [-7, 7]) s.fill(x, x, 0, 8, z, z, dark);
    for (const x of [-11, 11]) { s.fill(x - 2, x + 2, 5, 5, -2, 2, wood); for (const a of [-2, 2]) for (const z of [-2, 2]) s.fill(x + a, x + a, 0, 4, z, z, dark); }
    s.fill(-2, 2, 11, 11, -2, 2, CREAM).fill(-1, 1, 12, 12, -1, 1, '#d9604f').set(0, 13, 0, GOLD); for (const x of [-4, 4]) s.fill(x, x + 1, 11, 12, 3, 4, '#fff6e2');
  },
};
export function largeThings(s, den) { LARGE_SPOTS.forEach(([x, z], i) => { const one = largeOf(den[i]); if (one) LARGE_PIECES[one.kind](moved(s, x, z), LARGE_LOOKS[one.kind][one.colour]); }); }
const LARGE_ICONS = {
  bed:['...........', 'd..........', 'd..........', 'dwwffffff..', 'dwwfffffffd', 'aaaaaaaaaaa', 'd.........d'], desk:['.f.........', 'fff........', '.d....rrr..', 'aaaaaaaaaaa', 'd.....aaaad', 'd.....addad', 'd.....aaaad'],
  wardrobe:['.ddddddddd.', '.afffafffa.', '.afffafffa.', '.affyayffa.', '.afffafffa.', '.aaaaaaaaa.', '.ddddddddd.'], table:['.....r.....', '....www....', '.aafffffaa.', '.ddddddddd.', 'aad.....daa', 'd.d.....d.d', 'd.d.....d.d'],
};
const dots = (rows, ink) => `<svg class="pixels" viewBox="0 0 11 7" aria-hidden="true" shape-rendering="crispEdges">${rows.flatMap((row, y) => [...row].map((dot, x) => dot === '.' ? '' : `<path fill="${ink[dot]}" d="M${x} ${y}h1v1h-1z"/>`)).join('')}</svg>`;
export function largeLook(code) { const { kind, colour } = largeOf(code), [a, d, f] = LARGE_LOOKS[kind][colour]; return dots(LARGE_ICONS[kind], { a, d, f, w:'#fff6e2', r:'#d9604f', y:GOLD }); }
const EXTRA_ICONS = { pot:['.....a.....', '.....a.....', '..fffafff..', '..ddfffdd..', '..ddfdddd..', '..ddddddd..', '...ddddd...'], lantern:['.....d.....', '...ddddd...', '...dyyyd...', '...dyyyd...', '...dyyyd...', '...dyyyd...', '...ddddd...'] };
export const extraLook = part => dots(EXTRA_ICONS[part], part === 'pot' ? { a:OAK, f:'#55838f', d:'#c9c6dc' } : { d:'#57546e', y:'#ffd98a' });
