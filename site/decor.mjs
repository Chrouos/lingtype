// How a room can be done up: what is painted, and what was bought for it. The house and the living room friends see share this.
export const CHAIRS = { chairs:['#7b3f4d', '#96505a'], 'chairs-forest':['#3f7a5c', '#5a9a72'], 'chairs-navy':['#3f5490', '#5f78b8'], 'chairs-honey':['#b9792f', '#dba04a'] };
export const RUGS = { rug:['#d2b184', '#c48a5c', '#9c4a52', '#86404b'], 'rug-ocean':['#cfe3e6', '#5f9fb8', '#3f6f9a', '#35608c'], 'rug-moss':['#e0dcb0', '#9ab06a', '#5f8a52', '#527a48'], 'rug-stars':['#f0d9a4', '#8a78c8', '#ffe08a', '#3a3470'] };
// A wallpaper covers the paint; `wall` itself is the painted wall.
const PAPERS = { 'wall-rose':['#c98a94', '#a9626e'], 'wall-sage':['#93ad7c', '#6f8c5e'], 'wall-dusk':['#8f7cc0', '#5b4a8f'] };
const CORNERS = ['corner', 'corner-globe', 'corner-tank', 'corner-gramophone'];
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
const NAMES = Object.keys(PARTS), PLAIN = { chairs:'chairs', rug:'rug', wall:'wall', corner:'corner', paint:'0000' };
// Until it is painted, a house follows from its reader's own number, so that no street looks the same.
export const firstPaint = number => NAMES.map((name, i) => (parseInt(String(number).slice(8 + i * 2, 10 + i * 2), 16) || 0) % PARTS[name].length).map(n => n.toString(16)).join('');
export const painted = (paint, part, choice) => [...paint].map((digit, i) => NAMES[i] === part ? choice.toString(16) : digit).join('');
export const choiceOf = (paint, part) => parseInt(paint[NAMES.indexOf(part)], 16);
// A room as it was sent, with the plain one in place of anything unknown.
export function roomOf(value) {
  const known = { chairs:Object.keys(CHAIRS), rug:Object.keys(RUGS), wall:['wall', ...Object.keys(PAPERS)], corner:CORNERS };
  return { ...Object.fromEntries(Object.keys(known).map(kind => [kind, known[kind].includes(value?.[kind]) ? value[kind] : PLAIN[kind]])), paint:PAINT.test(value?.paint || '') ? value.paint : PLAIN.paint };
}
export const colours = room => ({ chairs:CHAIRS[room.chairs], rug:RUGS[room.rug], wall:PAPERS[room.wall] || PARTS.wall[choiceOf(room.paint, 'wall')], trim:PARTS.trim[choiceOf(room.paint, 'trim')], floor:PARTS.floor[choiceOf(room.paint, 'floor')], picture:PICTURES[choiceOf(room.paint, 'picture')] });
// What a choice looks like on a button.
export function swatch(part, i) {
  const cell = part === 'picture' ? (x, y) => PICTURES[i]((x + .5) / 12, 1 - (y + .5) / 8) : part === 'floor' ? (x, y) => PARTS.floor[i][(Math.floor(y / 2) + (x === y * 5 % 12 ? 1 : 0)) % 4] : part === 'trim' ? (x, y) => PARTS.trim[i][y < 1 ? 2 : x % 4 ? 0 : 1] : (x, y) => PARTS.wall[i][x % 4 === 1 && y % 4 === 1 ? 0 : 1];
  return `<svg class="pixels" viewBox="0 0 12 8" aria-hidden="true" shape-rendering="crispEdges">${Array.from({ length:96 }, (_, n) => `<path fill="${cell(n % 12, Math.floor(n / 12))}" d="M${n % 12} ${Math.floor(n / 12)}h1v1h-1z"/>`).join('')}</svg>`;
}
// Under the window there is room for one more thing. Drawn into cubes, moved by dx and dz.
export function corner(s, name, dx = 0, dz = 0) {
  const WOOD = '#7a4a3a', OAK = '#a8683c', COPPER = '#d0804f', IRON = '#3c3a52', DARK = '#29283d';
  const at = { set(x, y, z, ...rest) { s.set(x + dx, y, z + dz, ...rest); return at; }, fill(x0, x1, y0, y1, z0, z1, ...rest) { s.fill(x0 + dx, x1 + dx, y0, y1, z0 + dz, z1 + dz, ...rest); return at; } };
  ({
    'corner-globe'(s) { s.fill(83, 91, 0, 0, 3, 9, WOOD).fill(87, 87, 1, 5, 6, 6, WOOD).fill(80, 80, 8, 14, 6, 6, COPPER); for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) for (let z = -6; z <= 6; z++) if (Math.hypot(x, y, z) < 6.3) s.set(87 + x, 12 + y, 8 + z, Math.sin(x * .8 + y * .5) + Math.cos(z * .7 - y * .6) > .5 ? '#6bb06a' : '#4f86c4'); },
    'corner-tank'(s) {
      s.fill(79, 97, 0, 5, 3, 9, WOOD).fill(80, 96, 6, 7, 3, 9, '#e0c38f').fill(80, 96, 8, 15, 3, 9, '#6fb6d8').fill(79, 97, 16, 16, 3, 9, IRON).fill(79, 97, 6, 6, 3, 9, IRON);
      for (const [x, y, c] of [[83, 13, '#ff9a4a'], [90, 10, '#ffd36e'], [93, 14, '#ff7a8a']]) s.fill(x, x + 2, y, y + 1, 10, 10, c, true).set(x + 3, y + 1, 10, c, true).set(x + 3, y, 10, c, true); for (const [x, h] of [[81, 4], [87, 3], [95, 5]]) s.fill(x, x, 8, 7 + h, 10, 10, '#4f9a5f');
    },
    'corner-gramophone'(s) { s.fill(82, 92, 0, 8, 3, 10, WOOD).fill(83, 91, 2, 6, 11, 11, OAK).fill(83, 91, 9, 9, 3, 10, DARK).set(87, 10, 6, '#d9604f').fill(91, 91, 10, 14, 5, 5, COPPER); for (let i = 0; i < 6; i++) { const r = i * .85; for (let y = -5; y <= 5; y++) for (let z = -5; z <= 5; z++) { const far = Math.hypot(y, z); if (far <= r + .5 && (far > r - .8 || i === 0)) s.set(90 - i, 17 + y, 6 + z, i === 5 ? '#ffd36e' : '#e0a83c'); } } },
  })[name]?.(at);
}
