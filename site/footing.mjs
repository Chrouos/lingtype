// Where one can walk: the ground of every island, the bridges between them, and whatever stands in the way.
// One grid for the whole world, so walking, finding a way round and later games all agree on it.
import { HOUSE } from './decor.mjs';
import { GROUNDS, arrival, floorOf, streetAt } from './grounds.mjs';

export const EDGE = 540, CELL = 4;
const N = EDGE * 2 / CELL, BODY = 2, TOWN = [0, 15, 247, 188], BRIDGE = 6;
const cell = value => Math.floor((value + EDGE) / CELL), middle = i => (i + .5) * CELL - EDGE;
const within = ([x0, x1, z0, z1], x, z, room = 0) => x >= x0 - room && x <= x1 + room && z >= z0 - room && z <= z1 + room;
const rooms = Object.keys(GROUNDS).map(floorOf).filter(Boolean);

// The room with walls round it that a point lies in, if any.
const roomAt = (x, z) => [HOUSE, ...rooms].find(room => within(room, x, z));
// Floors of rooms are a step above the grass.
export const heightAt = (x, z) => roomAt(x, z) ? 0 : -3.5;
// The place whose island this is, if any.
export function placeAt(x, z, room = 1) {
  let best = null, near = room;
  for (const [name, { at }] of Object.entries(GROUNDS)) { const far = name === 'library' ? Math.hypot((x - at[0]) / 62, (z - at[1] - 24) / 50) : Math.hypot((x - at[0]) / 84, (z - at[1] - 2) / 66); if (far < near) { near = far; best = name; } }
  return best;
}
function ground(x, z, shore) {
  if (Math.hypot((x - TOWN[0]) / TOWN[2], (z - TOWN[1]) / TOWN[3]) < .95 || shore(x, z) < .93) return true;
  for (const [name, { at:[gx, gz] }] of Object.entries(GROUNDS)) if (name !== 'library' && ((x - gx) / 84) ** 2 + ((z - gz - 2) / 66) ** 2 < (streetAt(x, z, 'way') < 18 ? .95 : .86)) return true;
  return rooms.some(room => within(room, x, z, 9)) || streetAt(x, z, 'way') < BRIDGE;
}

// `solids` are the points, seen from above, where something stands at the height of a body.
export function createFooting(solids, shore) {
  const open = new Uint8Array(N * N);
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) if (ground(middle(i), middle(k), shore)) open[i * N + k] = 1;
  const taken = new Uint8Array(N * N);
  for (const [x, z] of solids) for (const a of [-BODY, BODY]) for (const b of [-BODY, BODY]) { const i = cell(x + a), k = cell(z + b); if (i >= 0 && k >= 0 && i < N && k < N) taken[i * N + k] = 1; }
  const at = (i, k) => i >= 0 && k >= 0 && i < N && k < N && open[i * N + k] === 1 && taken[i * N + k] === 0;
  // Only ground that can be reached from the front of the house counts, so nobody is ever shut in behind something.
  const reached = new Uint8Array(N * N), queue = [];
  const start = nearest(...HOME, at); if (start) { queue.push(start); reached[start[0] * N + start[1]] = 1; }
  while (queue.length) { const [i, k] = queue.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(i + a, k + b) && !reached[(i + a) * N + k + b]) { reached[(i + a) * N + k + b] = 1; queue.push([i + a, k + b]); } }
  const can = (i, k) => i >= 0 && k >= 0 && i < N && k < N && reached[i * N + k] === 1;
  function nearest(x, z, ok = can) {
    const i = cell(x), k = cell(z); let best = null, near = Infinity;
    for (let r = 0; r < 40 && r * CELL <= near + CELL; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && ok(i + a, k + b)) { const far = Math.hypot(middle(i + a) - x, middle(k + b) - z); if (far < near) { near = far; best = [i + a, k + b]; } }
    return best;
  }
  const free = (x, z) => can(cell(x), cell(z));
  function clear([x0, z0], [x1, z1]) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 2); for (let j = 0; j <= n; j++) if (!free(x0 + (x1 - x0) * j / (n || 1), z0 + (z1 - z0) * j / (n || 1))) return false; return true; }
  return {
    free,
    near(x, z) { if (free(x, z)) return [x, z]; const found = nearest(x, z); return found ? [middle(found[0]), middle(found[1])] : [...HOME]; },
    // The same, but not through a wall as long as there is ground on this side of it.
    beside(x, z) { if (free(x, z)) return [x, z]; const room = roomAt(x, z), found = nearest(x, z, (i, k) => can(i, k) && roomAt(middle(i), middle(k)) === room); return found ? [middle(found[0]), middle(found[1])] : this.near(x, z); },
    // A step that slides along what is in the way instead of stopping at it.
    step(x, z, dx, dz) { return free(x + dx, z + dz) ? [x + dx, z + dz] : free(x + dx, z) ? [x + dx, z] : free(x, z + dz) ? [x, z + dz] : [x, z]; },
    // The way there, as corners to walk to; a goal nobody can stand on is taken to be the ground beside it.
    path(from, to) {
      const a = nearest(...from), b = nearest(...to); if (!a || !b) return [];
      const end = free(...to) ? to : [middle(b[0]), middle(b[1])]; if (free(...from) && clear(from, end)) return [end];
      const goal = b[0] * N + b[1], cost = new Float32Array(N * N).fill(Infinity), came = new Int32Array(N * N).fill(-1), heap = [[0, a[0] * N + a[1]]]; cost[heap[0][1]] = 0;
      const push = item => { let i = heap.push(item) - 1; while (i) { const up = i - 1 >> 1; if (heap[up][0] <= heap[i][0]) break; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let low = i; for (const next of [2 * i + 1, 2 * i + 2]) if (next < heap.length && heap[next][0] < heap[low][0]) low = next; if (low === i) break; [heap[low], heap[i]] = [heap[i], heap[low]]; i = low; } } return top; };
      while (heap.length) {
        const [, here] = pop(); if (here === goal) break; const i = Math.floor(here / N), k = here % N;
        for (let s = -1; s <= 1; s++) for (let t = -1; t <= 1; t++) if ((s || t) && can(i + s, k + t) && (!s || !t || can(i + s, k) && can(i, k + t))) { const next = (i + s) * N + k + t, far = cost[here] + Math.hypot(s, t); if (far < cost[next]) { cost[next] = far; came[next] = here; push([far + Math.hypot(i + s - b[0], k + t - b[1]), next]); } }
      }
      const cells = []; for (let one = goal; one >= 0; one = came[one]) cells.push([middle(Math.floor(one / N)), middle(one % N)]); cells.reverse(); if (free(...from)) cells[0] = from; cells[cells.length - 1] = end;
      const way = []; let here = cells[0], i = 0; while (i < cells.length - 1) { let j = Math.min(cells.length - 1, i + 60); while (j > i + 1 && !clear(here, cells[j])) j--; way.push(here = cells[j]); i = j; } return way;
    },
  };
}
// Where there was floor a table may stand by now. Whoever was there is put beside it, and the way they were on is looked for again.
export function clearOf(footing, one) { [one.x, one.z] = footing.beside(one.x, one.z); if (one.way.length) one.way = footing.path([one.x, one.z], one.way.at(-1)); }
export const HOME = [31, 100];
export const front = name => name === 'home' ? HOME : arrival(name);
// How far somebody is from the block of ground a place has in the world.
const outside = (name, [x, z], [a, b] = GROUNDS[name].at) => Math.hypot(Math.max(a - 62 - x, 0, x - a - 62), Math.max(b - 42 - z, 0, z - b - 48));
// Whoever comes to a place stands in front of it, where most of it is in the picture. If somebody is there already they spread out, each on ground
// of their own, but never so far aside that they are no longer counted as being there.
export function roomFor(name, near, others = [], random = Math.random) {
  const [x, z] = front(name), clear = at => Math.min(99, ...others.map(one => Math.hypot(one.x - at[0], one.z - at[1]))); let best = [x, z], room = clear(best); if (name === 'home') return best;
  for (let i = 0; i < 12 && room < 18; i++) {
    const at = near(x + (random() - .5) * 52, z - random() * 26); if (Math.hypot(at[0] - x, at[1] - z) > 40 || outside(name, at) > 10) continue;
    const far = clear(at); if (far > room) { room = far; best = at; }
  }
  return best;
}
