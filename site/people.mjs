// Readers built from cubes, with parts that move: what someone is doing can be seen, not only read.
import * as THREE from './vendor/three/three.mjs';
import { outline, scatter, stack as blocks } from './cubes.mjs';
import { DYES, SKINS, TOPS } from './faces.mjs';

const IRON = '#3c3a52', BOOKS = ['#d9604f', '#e9b44f', '#5b86c4', '#7fae6a', '#a27bc0', '#f0dcb4', '#c97a4a', '#4f8f8a'];
export const bookColor = title => title ? BOOKS[[...title].reduce((sum, char) => sum + char.codePointAt(0), 0) % BOOKS.length] : null;
// A look is six digits, each up to f, and further into the alphabet for hair and hats: skin, hair, its colour, top, trousers, and what is on the head.
const looks = {
  skin:SKINS, dye:DYES,
  top:[...TOPS,
    // From the shop: patterns, by the place of each cube.
    (x, y) => y & 1 ? '#f6ecd6' : '#5b86c4', (x, y) => y <= 5 && Math.abs(x) <= 2 || Math.abs(x) === 2 ? '#4a6fa8' : '#f6ecd6', (x, y) => y === 5 ? '#f6ecd6' : y === 3 ? '#6bb06a' : '#b5423f', (x, y, z) => (x * 3 + y * 5 + z) % 11 === 0 ? '#ffcf5c' : '#4a3d8a',
    // A checked shirt, a suit with a tie, a robe that crosses over with a sash, and a jacket with bright bands.
    (x, y) => x % 3 === 0 && y % 3 === 0 ? '#5a1f2c' : x % 3 === 0 || y % 3 === 0 ? '#8f2f3d' : '#d9604f', (x, y, z) => z < 2 || Math.abs(x) > 2 || y < 3 ? '#3a4058' : x === 0 ? '#d9604f' : Math.abs(x) < y - 5 ? '#f6ecd6' : '#3a4058',
    (x, y, z) => y === 2 || y === 3 ? '#e9b44f' : z === 2 && (x === y - 6 || x === 6 - y && y > 5) ? '#f6ecd6' : '#8f4f7f', (x, y) => y === 4 ? '#f6ecd6' : y > 4 ? '#e8762c' : '#2f5a6b'], legs:['#4a4868', '#4a5a7a', '#6d4738', '#7a7568', '#2f5a4a', '#7b3f4d', '#b9a587', '#34324a',
    // Shorts in two colours, stripes, turned-up jeans, and four skirts: short ones show the knee.
    (x, y) => y < -3 ? 'skin' : '#5b86c4', (x, y) => y < -3 ? 'skin' : '#c9a86a', x => x & 1 ? '#f1e8d8' : '#5a5f7a', (x, y) => y < -6 || y === -5 ? '#c3d3ea' : '#3f5f94',
    (x, y) => y < -5 ? '#2a2738' : 'skin', () => '#27406b', (x, y) => y < -5 ? '#f6ecd6' : 'skin', () => '#3f7a5c'],
};
// By the digit of the legs: colour, a second one for the pattern, and how far down it goes.
const SKIRTS = { 12:['#b5423f', '#6d2430', 4], 13:['#2f4f86', '#27406b', 7], 14:['#e79ab4', '#f3bccd', 4], 15:['#4f9a6a', '#3f7a5c', 7] };
// What the sleeves of a patterned top are made of, where the pattern itself would not do.
const SLEEVES = { 13:'#3a4058', 14:'#8f4f7f', 15:'#e8762c' };
const WHOLE = 16, cropped = (s, c) => s.fill(-2, 2, 3, 5, 0, 0, c).fill(-2, -2, 4, 5, 1, 2, c).fill(2, 2, 4, 5, 1, 2, c);
const hairs = [
  () => {}, (s, c) => s.fill(-2, -2, 2, 5, 0, 2, c).fill(2, 2, 2, 5, 0, 2, c),
  (s, c) => s.fill(-3, -3, 0, 5, 0, 3, c).fill(3, 3, 0, 5, 0, 3, c).fill(-2, 2, -1, 5, -1, -1, c), (s, c) => s.fill(-3, -3, -5, 5, -1, 2, c).fill(3, 3, -5, 5, -1, 2, c).fill(-2, 2, -5, 5, -1, -1, c),
  (s, c) => s.fill(-1, 1, 7, 9, 0, 2, c), (s, c) => s.fill(-1, 1, -4, 4, -2, -1, c), (s, c) => { for (const [x, z] of [[-2, 0], [0, 1], [2, 0], [-1, 3], [1, 3]]) s.fill(x, x, 7, 8, z, z, c); },
  (s, c) => { for (let x = -3; x <= 3; x++) for (let y = 2; y <= 8; y++) for (let z = -1; z <= 3; z++) if ((x + y + z) & 1 && (y > 5 || Math.abs(x) === 3 || z < 0)) s.set(x, y, z, c); },
  // Two plaits, a bob with a fringe, a crest, a long side parting, two buns, waves to the waist, a high tail, and a round cloud of curls.
  (s, c) => { for (const x of [-3, 3]) s.fill(x, x, 2, 5, 0, 2, c).fill(x, x, -4, 1, 1, 2, c).set(x, -3, 1, '#d9604f').set(x, -3, 2, '#d9604f'); },
  (s, c) => s.fill(-3, -3, 1, 6, 0, 4, c).fill(3, 3, 1, 6, 0, 4, c).fill(-2, 2, 1, 5, -1, -1, c).fill(-2, -2, 4, 4, 4, 4, c).fill(2, 2, 4, 4, 4, 4, c),
  (s, c) => s.fill(0, 0, 7, 9, 0, 4, c).fill(0, 0, 5, 8, -1, -1, c).fill(0, 0, 7, 8, 5, 5, c),
  (s, c) => s.fill(3, 3, -4, 6, 0, 3, c).fill(-3, -3, 3, 6, 0, 3, c).fill(1, 2, 4, 4, 4, 4, c).fill(-2, 2, 0, 5, -1, -1, c),
  (s, c) => { for (const x of [-4, 2]) s.fill(x, x + 2, 6, 8, 0, 2, c); s.fill(-3, -3, 3, 5, 0, 2, c).fill(3, 3, 3, 5, 0, 2, c); },
  (s, c) => { for (let y = -7; y <= 6; y++) for (let x = -3; x <= 3; x++) if (Math.abs(x) < 3 || y > -6 && (y & 3) !== 1) { s.set(x, y, -1, c); if ((x + y) & 1) s.set(x, y, -2, c); if (Math.abs(x) === 3) s.set(x, y, 0, c).set(x, y, 1, c); } },
  (s, c) => s.fill(-1, 1, 6, 8, -1, 0, c).fill(-1, 1, 6, 6, -1, -1, '#e9b44f').fill(-1, 1, 0, 7, -3, -2, c).fill(0, 0, -3, -1, -3, -2, c),
  (s, c) => { for (let x = -5; x <= 5; x++) for (let y = 0; y <= 10; y++) for (let z = -3; z <= 5; z++) if (Math.hypot(x, y - 5.5, z - 1.5) < 4.9 && (z < 4 || y > 6) && (z < 0 || y > 5 || Math.abs(x) > 2)) s.set(x, y, z, c); },
  // From here on the whole head of hair, close at the neck: a crew cut, a side parting, spikes, a quiff, and curtains.
  (s, c) => cropped(s, c).fill(-2, 2, 6, 6, 0, 3, c),
  (s, c) => cropped(s, c).fill(-2, 2, 6, 6, 0, 4, c).fill(-1, 2, 7, 7, 0, 4, c).fill(0, 2, 5, 5, 4, 4, c).fill(3, 3, 5, 6, 1, 4, c),
  (s, c) => { cropped(s, c).fill(-2, 2, 6, 6, 0, 4, c); for (const [x, z, y] of [[-2, 1, 7], [0, 0, 7], [2, 1, 7], [-1, 2, 8], [1, 2, 8], [-2, 4, 7], [0, 4, 8], [2, 4, 7]]) s.fill(x, x, 7, y, z, z, c); for (const x of [-2, 0, 2]) s.set(x, 5, 4, c); },
  (s, c) => cropped(s, c).fill(-2, 2, 6, 6, 0, 4, c).fill(-2, 2, 7, 7, 1, 5, c).fill(-1, 2, 8, 8, 3, 5, c),
  (s, c) => cropped(s, c).fill(-2, 2, 6, 6, 0, 4, c).fill(-2, 2, 7, 7, 1, 3, c).fill(-3, -3, 4, 6, 1, 4, c).fill(3, 3, 4, 6, 1, 4, c).fill(-2, -1, 5, 5, 4, 4, c).fill(1, 2, 5, 5, 4, 4, c).set(-2, 4, 4, c).set(2, 4, 4, c),
];
// Hats that cover the top of the head: no hair stands up through them.
const COVERS = '126789cfgh', HEADPHONES = [4, 18];
const headphones = s => s.fill(-3, 3, 7, 7, 1, 1, IRON).fill(-3, -3, 2, 6, 1, 2, '#e9695c').fill(3, 3, 2, 6, 1, 2, '#e9695c');
const hats = [
  () => {}, s => s.fill(-3, 3, 7, 8, -1, 4, '#d9604f').set(0, 9, 1, '#d9604f'), s => s.fill(-4, 4, 7, 7, -2, 5, '#e0c38f').fill(-2, 2, 8, 9, 0, 3, '#e0c38f').fill(-2, 2, 8, 8, 4, 4, '#d9604f'),
  s => { for (const x of [-2, 1]) s.fill(x, x + 1, 7, 12, 1, 1, '#f6f0ea').fill(x, x, 8, 11, 2, 2, '#f0a9b4'); }, headphones,
  s => { for (const [x, z, c] of [[-2, 4, '#ff9fb4'], [0, 4, '#ffd36e'], [2, 4, '#8fa8f2'], [-3, 2, '#ffd36e'], [3, 2, '#ff9fb4']]) s.set(x, 6, z, c); }, s => { for (let i = 0; i < 6; i++) { const r = Math.round((5 - i) / 1.7); s.fill(-r, r, 7 + i, 7 + i, 1 - r, 1 + r, '#5b4a8f'); } s.fill(-4, 4, 6, 6, -3, 5, '#5b4a8f'); }, s => s.fill(-3, 3, 7, 8, -1, 3, '#5b86c4').fill(-3, 3, 7, 7, 4, 6, '#3f6d9f'),
  // From the shop.
  s => { s.fill(-3, 3, 7, 7, -1, 4, '#f2c14e'); for (const [x, z] of [[-3, -1], [0, -1], [3, -1], [-3, 2], [3, 2], [-3, 4], [0, 4], [3, 4]]) s.fill(x, x, 8, 9, z, z, '#f2c14e'); s.set(0, 7, 4, '#d9604f').set(-2, 7, 4, '#5b86c4').set(2, 7, 4, '#5b86c4'); },
  s => s.fill(-4, 4, 7, 7, -2, 5, '#3c3a52').fill(-2, 2, 8, 13, 0, 3, '#3c3a52').fill(-2, 2, 8, 8, 0, 3, '#d9604f'),
  s => { for (const x of [-3, 2]) s.fill(x, x + 1, 7, 8, 1, 2, '#57506f').set(x < 0 ? x : x + 1, 9, 1, '#57506f').set(x < 0 ? x + 1 : x, 7, 2, '#f0a0a8'); s.fill(-3, 3, 6, 6, 1, 1, '#57506f'); },
  s => { for (let x = -3; x <= 3; x++) for (let z = -1; z <= 5; z++) { const far = Math.hypot(x, z - 2); if (far > 2.2 && far < 3.5) s.set(x, 11, z, '#ffe08a'); } },
  // A knitted cap with a bobble, dark glasses, a large bow, and a green hat with a feather.
  s => s.fill(-3, 3, 6, 6, -1, 5, '#f6ecd6').fill(-3, 3, 7, 7, -1, 4, '#4f8f8a').fill(-2, 2, 8, 8, 0, 3, '#4f8f8a').fill(-1, 1, 9, 10, 1, 2, '#f6ecd6'),
  s => s.fill(-2, -1, 3, 3, 5, 5, '#2a2030').fill(1, 2, 3, 3, 5, 5, '#2a2030').set(0, 3, 5, '#e9b44f'),
  s => s.fill(-4, -2, 7, 10, 1, 2, '#e0567a').fill(2, 4, 7, 10, 1, 2, '#e0567a').fill(-1, 1, 7, 8, 1, 2, '#e0567a').set(0, 8, 3, '#f7b2c4').set(0, 7, 3, '#f7b2c4'),
  s => s.fill(-4, 4, 7, 7, -2, 5, '#3f7a4c').fill(-3, 3, 8, 8, -1, 4, '#4f9a5c').fill(-2, 2, 9, 9, -1, 3, '#4f9a5c').fill(-1, 1, 10, 10, -1, 2, '#4f9a5c').fill(4, 4, 8, 9, 0, 0, '#d9604f').fill(4, 4, 10, 12, -1, -1, '#f0c27a'),
  // A baseball cap, the same worn backwards, and large headphones.
  s => s.fill(-3, 3, 6, 7, -1, 4, '#c23b4e').fill(-2, 2, 8, 8, 0, 3, '#c23b4e').fill(-1, 1, 7, 7, 5, 5, '#f6ecd6').fill(-3, 3, 6, 6, 5, 7, '#8a2637').set(0, 9, 1, '#f6ecd6'),
  s => s.fill(-3, 3, 6, 7, -1, 4, '#2f4f86').fill(-2, 2, 8, 8, 0, 3, '#2f4f86').fill(-3, 3, 6, 6, -4, -2, '#27406b').fill(-1, 1, 6, 6, 4, 4, '#f6ecd6').set(0, 9, 1, '#f6ecd6'),
  s => { s.fill(-3, 3, 8, 8, 1, 2, '#f6ecd6'); for (const x of [-1, 1]) s.fill(x * 3, x * 3, 6, 7, 1, 2, '#f6ecd6').fill(x * 3, x * 3, 1, 5, 0, 3, '#3c3a52').fill(x * 4, x * 4, 2, 4, 0, 3, '#5fc4b8'); },
];
const SIGNS = {
  heart:['#ff6f7d', '.#.#.', '#####', '#####', '.###.', '..#..'], sleep:['#bcd0ff', '####', '..#.', '.#..', '####'], think:['#ffe08a', '.##.', '#..#', '..#.', '....', '..#.'],
  music:['#9fe0c8', '..##', '..#.', '..#.', '###.', '##..'], laugh:['#ffd66e', '#.#.#', '.###.', '#####', '.###.', '#.#.#'], cheer:['#ffb05a', '..#..', '.###.', '#####', '.#.#.'],
};
SIGNS.dance = SIGNS.music;
const turn = { x:0, y:0, z:0 }, still = { body:turn, head:turn, left:turn, right:turn, lift:0, sway:0 };
// Where each part is while someone is doing something, at a time t.
const DOING = {
  book:t => ({ head:{ x:.22 + Math.sin(t * .7) * .06, y:Math.sin(t * .45) * .16 }, right:{ x:(t % 6) < .5 ? -.5 * Math.sin((t % 6) * 6.28) : 0 }, body:{ x:.03 * Math.sin(t * 1.2) } }),
  // Someone whose page is being typed right now: the hand moves along the lines and turns the page.
  typing:t => ({ head:{ x:.3, y:Math.sin(t * 1.8) * .14 }, right:{ x:-.25 - Math.max(0, Math.sin(t * 2.1)) * .7, z:Math.sin(t * 1.8) * .3 }, left:{ x:-.12 }, body:{ x:.06 } }),
  tea:t => { const sip = Math.max(0, Math.sin(t * 1.1)); return { right:{ x:-1.25 * sip, z:.25 * sip }, head:{ x:-.16 * sip } }; },
  heart:t => ({ lift:Math.abs(Math.sin(t * 3)) * 1.6, head:{ z:Math.sin(t * 3) * .16 }, left:{ x:-.7, z:-.3 }, right:{ x:-.7, z:.3 } }),
  laugh:t => ({ head:{ x:-.3 + Math.sin(t * 16) * .07 }, body:{ x:-.1 + Math.sin(t * 16) * .05 }, lift:Math.abs(Math.sin(t * 16)) * .5, left:{ x:.2 }, right:{ x:.2 } }),
  wave:t => ({ right:{ x:-2.2, z:.35 + Math.sin(t * 8) * .45 }, head:{ z:.14 }, body:{ z:-.05 } }),
  sleep:t => ({ head:{ x:.55 + Math.sin(t * 1.3) * .06, z:.2 }, body:{ x:.12 + Math.sin(t * 1.3) * .03 } }),
  think:t => ({ right:{ x:-1.15, z:.5 }, head:{ x:-.14, z:-.18, y:.3 * Math.sin(t * .6) } }),
  write:t => ({ right:{ x:-.1 + Math.sin(t * 9) * .07, z:Math.sin(t * 6) * .13 }, head:{ x:.32 }, body:{ x:.1 } }),
  music:t => ({ body:{ z:Math.sin(t * 2.6) * .16 }, head:{ z:Math.sin(t * 2.6) * .2, x:Math.abs(Math.sin(t * 5.2)) * .15 } }),
  dance:t => ({ lift:Math.abs(Math.sin(t * 5)) * 1.8, sway:Math.sin(t * 2.5) * 1.6, body:{ y:Math.sin(t * 2.5) * .7, z:Math.sin(t * 5) * .1 }, left:{ x:-1.9 + Math.sin(t * 5) * .6 }, right:{ x:-1.9 - Math.sin(t * 5) * .6 }, head:{ z:Math.sin(t * 5) * .16 } }),
  stretch:t => { const up = .5 + .5 * Math.sin(t * .9); return { left:{ x:-2.6 * up, z:-.2 * up }, right:{ x:-2.6 * up, z:.2 * up }, body:{ x:-.14 * up }, head:{ x:-.25 * up }, lift:up }; },
  cheer:t => ({ lift:Math.abs(Math.sin(t * 6)) * 3, left:{ x:-2.4, z:-.4 + Math.sin(t * 12) * .15 }, right:{ x:-2.4, z:.4 - Math.sin(t * 12) * .15 }, head:{ x:-.2 } }),
  // Flat on the back, breathing.
  lie:t => ({ body:{ x:Math.sin(t * 1.3) * .02 }, head:{ y:Math.sin(t * .3) * .2 }, left:{ x:.35 }, right:{ x:.35 } }),
  stand:t => ({ body:{ x:0 }, head:{ y:Math.sin(t * .8) * .25 }, lift:Math.max(0, Math.sin(t * 1.6)) * .3 }),
  walk:t => ({ lift:Math.abs(Math.sin(t * 9)) * 1.4, left:{ x:Math.sin(t * 9) * .7 }, body:{ z:Math.sin(t * 9) * .05 } }),
};
// How large people are beside the things around them; small enough not to hide one another.
export const FIGURE = .8;
export function buildReader(look, book, away, { floor = false } = {}) {
  const [skin, hair, dye, top, legs, hat] = [...look].map(digit => parseInt(digit, 36)), plain = name => looks[name][{ skin, dye, top, legs }[name]], bare = looks.skin[skin],
    // Where trousers end the skin shows.
    color = name => { const one = plain(name); return name === 'legs' && typeof one === 'function' ? (x, y, z) => { const c = one(x, y, z); return c === 'skin' ? bare : c; } : one; }, sleeve = SLEEVES[top] || color('top'), stack = () => blocks(scatter(5));
  const root = new THREE.Group(), body = new THREE.Group(), all = {}; root.scale.setScalar(FIGURE);
  const part = (parent, at, make) => { const s = stack(); make(s); const group = s.build(true, away); group.position.set(...at); parent.add(group); return group; };
  root.add(body);
  part(body, [0, 0, 0], s => s.fill(-3, 3, 0, 8, 0, 2, color('top')).fill(-1, 1, 9, 9, 0, 1, color('skin')).fill(-1, 1, 8, 8, 2, 2, '#f6ecd6'));
  const head = part(body, [0, 9, 1], s => {
    s.fill(-2, 2, 1, 5, -1, 3, color('skin')).set(-1, 3, 3, '#2a2030').set(1, 3, 3, '#2a2030').set(-2, 2, 3, '#e79a8c').set(2, 2, 3, '#e79a8c');
    const shifted = { fill(x0, x1, y0, y1, z0, z1, c) { s.fill(x0, x1, y0, y1, z0 - 1, z1 - 1, c); return shifted; }, set(x, y, z, c) { s.set(x, y, z - 1, c); return shifted; } };
    if (hair && hair < WHOLE) shifted.fill(-2, 2, 6, 6, 0, 4, color('dye')).fill(-2, 2, 1, 5, 0, 0, color('dye')).fill(-2, 2, 5, 5, 4, 4, color('dye'));
    const under = COVERS.includes(look[5]), flat = { fill(x0, x1, y0, y1, ...rest) { if (!under || y0 < 7) shifted.fill(x0, x1, y0, under ? Math.min(6, y1) : y1, ...rest); return flat; }, set(x, y, ...rest) { if (!under || y < 7) shifted.set(x, y, ...rest); return flat; } };
    hairs[hair](flat, color('dye')); hats[hat](shifted);
  });
  const arm = side => part(body, [side * 4, 7, 1], s => s.fill(0, 0, -3, 0, 0, 1, sleeve).fill(0, 0, -4, -3, 2, 4, sleeve).fill(0, 0, -4, -3, 5, 5, color('skin')));
  const left = arm(-1), right = arm(1);
  const leg = (s, x) => s.fill(x, x + 2, 0, 1, 2, 6, color('legs')), sitting = part(root, [0, 0, 0], s => { for (const x of [-3, 1]) floor ? leg(s, x).fill(x, x + 2, 0, 1, 7, 10, color('legs')).fill(x, x + 2, 0, 2, 11, 11, '#2a2738') : leg(s, x).fill(x, x + 2, -5, 1, 7, 8, color('legs')).fill(x, x + 2, -6, -6, 7, 9, '#2a2738'); });
  const standing = [-3, 1].map(x => part(root, [0, 0, 1], s => s.fill(x, x + 2, -8, 0, -1, 1, color('legs')).fill(x, x + 2, -9, -9, -1, 3, '#2a2738')));
  // A skirt lies over the knees of whoever sits, and hangs round whoever stands.
  const skirt = SKIRTS[legs], cloth = skirt && ((x, y, z) => (x + z) % 3 === 0 || y === -skirt[2] ? skirt[1] : skirt[0]);
  if (skirt) { const down = part(sitting, [0, 0, 0], s => { s.fill(-4, 4, 0, 2, 1, 8, cloth); if (skirt[2] > 5) s.fill(-4, 4, -4, 2, 9, 9, cloth); }); down.position.set(0, 0, 0); }
  const hem = skirt && part(root, [0, 0, 1], s => s.fill(-3, 3, -1, 0, -2, 2, cloth).fill(-4, 4, -skirt[2], -2, -2, 2, cloth).fill(-3, 3, -skirt[2], -2, 3, 3, cloth));
  if (book) all.book = part(body, [0, 0, 0], s => s.fill(-3, 3, 3, 7, 6, 6, '#fff6e2').fill(-4, 4, 3, 8, 7, 7, book).fill(0, 0, 3, 8, 7, 7, '#fff1c9'));
  all.tea = part(right, [0, 0, 0], s => s.fill(-1, 1, -3, -1, 6, 8, '#f6ecd6').set(0, -1, 7, '#8a5f48').set(2, -2, 7, '#f6ecd6'));
  all.write = part(body, [0, 0, 0], s => s.fill(-3, 3, 2, 2, 3, 7, '#fff6e2').fill(3, 3, 4, 6, 6, 6, '#e9b44f'));
  if (!HEADPHONES.includes(hat)) { all.music = new THREE.Group(); head.add(all.music); const s = stack(); headphones(s); all.music.add(s.build(true, away)); all.music.position.z = -1; all.dance = all.music; }
  // Little signs rise from the head while a feeling lasts.
  const signs = {}, facing = Math.atan2(-away[0], -away[2]);
  for (const [name, [hex, ...rows]] of Object.entries(SIGNS)) { signs[name] = [0, 1].map(() => { const s = stack(); rows.forEach((row, y) => [...row].forEach((cell, x) => { if (cell === '#') s.set(x - 2, rows.length - y, 0, hex, true); })); const sign = s.build(false); sign.rotation.y = facing; sign.visible = false; root.add(sign); return sign; }); }
  const beat = [...look].reduce((sum, digit) => sum * 3 + parseInt(digit, 36), 0) % 40;
  let doing = null, now = null;
  function animate(status, time, instant) {
    const t = time + beat, up = status === 'dance' || status === 'walk' || status === 'stand' || status === 'lie', next = { ...still, ...(DOING[status] || DOING.book)(t) };
    if (doing !== status) {
      doing = status; sitting.visible = !up; for (const one of standing) one.visible = up; if (hem) hem.visible = up;
      for (const [name, prop] of Object.entries(all)) if (prop !== all.dance) prop.visible = name === status || (name === 'book' && ['book', 'typing', 'walk', 'stand', 'think', 'sleep'].includes(status));
      if (all.dance) all.dance.visible = status === 'music' || status === 'dance';
    }
    const k = instant || !now ? 1 : .22; now ||= {};
    for (const [name, group] of [['body', body], ['head', head], ['left', left], ['right', right]]) for (const axis of ['x', 'y', 'z']) { const id = name + axis; now[id] = (now[id] ?? 0) + ((next[name][axis] || 0) - (now[id] ?? 0)) * k; group.rotation[axis] = now[id]; }
    standing.forEach((one, i) => { one.rotation.x = status === 'walk' ? Math.sin(t * 9 + i * Math.PI) * .6 : 0; });
    body.position.y = next.lift + (up ? 9 : 0); body.position.x = next.sway; for (const one of standing) one.position.set(next.sway, 9 + next.lift, 1); if (hem) hem.position.set(next.sway, 9 + next.lift, 1);
    for (const [name, pair] of Object.entries(signs)) pair.forEach((sign, i) => {
      sign.visible = name === status; if (!sign.visible) return;
      const at = (t * .45 + i * .5) % 1; sign.position.set((i ? 5 : -4) + Math.sin(at * 6) * 1.2, 17 + at * 12 + (up ? 9 : 0), 2); sign.scale.setScalar(.45 + .55 * Math.sin(at * Math.PI)); sign.rotation.y = facing - root.rotation.y;
    });
    outline(root);
  }
  animate('book', 0, true);
  return Object.assign(root, { animate });
}
