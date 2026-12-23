// The weather of a place. Most of it lies on the ground; a little of it is still in the air, out in the open and never in front of a room.
import * as THREE from './vendor/three/three.mjs';
import { climate, cube, scatter } from './cubes.mjs';

const COUNT = 80, HIGH = 80;
const kinds = {
  rain:{ count:80, size:[.35, 4, .35], colors:['#5f7db8', '#7290c8'], fall:120, drift:0, lies:'wet' },
  snow:{ count:60, size:[1, 1, 1], colors:['#e8efff', '#cfdcf5'], fall:9, drift:4, lies:'snow' },
  petals:{ count:16, size:[1.5, .5, 1.1], colors:['#ffb3c4', '#f090a6'], fall:7, drift:10, lies:'petals' },
  fireflies:{ count:16, size:[.8, .8, .8], colors:['#ffe27a', '#d8f06a'], fall:0, drift:7 },
  meteors:{ count:1, size:[12, .7, .7], colors:['#fff6dc'], fall:0, drift:0 },
  // Many at once, for whoever looks through the telescope.
  shower:{ count:30, size:[17, 1.5, 1.5], colors:['#fff6dc', '#cfe0ff', '#ffe0a0'], fall:0, drift:0, rate:.2, part:.24 },
};
export function createWeather(right, up, dir) {
  const mesh = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ fog:false }), COUNT), chance = scatter(77), color = new THREE.Color(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const seeds = Array.from({ length:COUNT }, () => [chance(), chance(), chance(), chance()]); mesh.frustumCulled = false; mesh.count = 0;
  const slant = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-right[2], right[0]), -.5));
  const lying = { snow:0, wet:0, petals:0 }; let kind = null, lies = null, area = null, much = 0;
  // Whether a room is behind this point, or around it, as the camera sees it.
  function covers([x0, x1, z0, z1, high], p) {
    let from = 0, to = Infinity;
    for (const [value, way, low, top] of [[p.x, -dir[0], x0, x1], [p.y, -dir[1], -4, high], [p.z, -dir[2], z0, z1]]) { const a = (low - value) / way, b = (top - value) / way; from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b)); }
    return from < to;
  }
  return {
    mesh,
    // `inside` is a room that stays dry: [x0, x1, z0, z1, height]. Without an area nothing is in the air.
    set(name, where) { area = where; if (name !== 'shower') lies = kinds[name]?.lies || null; if (name !== kind) { kind = kinds[name] ? name : null; much = 0; if (kind) { const { colors } = kinds[kind]; seeds.forEach((seed, i) => mesh.setColorAt(i, color.set(colors[Math.floor(seed[3] * colors.length)]))); mesh.instanceColor.needsUpdate = true; } } },
    // It comes and goes over some seconds. Without motion only what lies on the ground is shown.
    animate(time, dt, instant, still) {
      for (const name of Object.keys(lying)) { const goal = lies === name ? 1 : 0; lying[name] = instant ? goal : lying[name] + Math.max(-dt / 8, Math.min(dt / 8, goal - lying[name])); }
      climate.lie(lying.snow, lying.wet, lying.petals, time); much = instant || kind === 'shower' ? 1 : Math.min(1, much + dt / 5); mesh.count = 0;
      if (!kind || !area || still) return lying;
      const { count, fall, drift, size:[w, h, d] } = kinds[kind], { x, z, wide, deep, inside } = area; let n = 0;
      for (let i = 0; i < count * much; i++) {
        const [a, b, c, e] = seeds[i];
        if (kind === 'meteors' || kind === 'shower') {
          // One now and then, far behind everything.
          const { rate = .04, part = .03 } = kinds[kind], pass = time * rate + a, run = pass % 1 / part * .03; if (run > .03) continue;
          const u = (seeds[(Math.floor(pass) + i * 7) % COUNT][0] - (kind === 'shower' ? .72 : .3)) * wide * 1.4 + run * 2400, v = (kind === 'shower' ? -26 - seeds[i][1] * 24 : 105) - run * 1200;
          at.set(x + right[0] * u + up[0] * v, 40 + up[1] * v, z + right[2] * u + up[2] * v - 150); mesh.setMatrixAt(n++, matrix.compose(at, slant, size.set(w * (1 - run * 20), h, d)));
          // The tail: longer, thinner, and a little behind.
          if (kind === 'shower' && n < COUNT) { const back = w * (1 - run * 20) * .95; at.x -= (right[0] * .88 - up[0] * .48) * back; at.y -= (right[1] * .88 - up[1] * .48) * back; at.z -= (right[2] * .88 - up[2] * .48) * back; mesh.setMatrixAt(n++, matrix.compose(at, slant, size.set(w * (1 - run * 20), h * .4, d * .4))); } continue;
        }
        const px = x + (a - .5) * 2 * wide + Math.sin(time * (.4 + e * .5) + b * 9) * drift, pz = z + (b - .5) * 2 * deep + Math.cos(time * (.3 + e * .4) + a * 9) * drift * .7;
        at.set(px, fall ? HIGH - ((c * 100 + time * fall * (.8 + e * .4)) % (HIGH + 4)) : 1 + c * 12 + Math.sin(time * .7 + a * 9) * 3, pz);
        if (inside && covers(inside, at)) continue;
        const shine = kind === 'fireflies' ? Math.max(.05, Math.sin(time * 1.2 + a * 20)) : 1;
        if (kind === 'petals') turn.setFromEuler(new THREE.Euler(time * (1 + e) + a * 6, time + b * 6, 0)); else turn.identity();
        mesh.setMatrixAt(n++, matrix.compose(at, turn, size.set(w * shine, h * shine, d * shine)));
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; return lying;
    },
  };
}
