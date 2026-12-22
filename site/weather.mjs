// What falls or drifts over a place: rain, snow, petals, fireflies, shooting stars, or nothing.
import * as THREE from './vendor/three/three.mjs';
import { cube, scatter } from './cubes.mjs';

const COUNT = 260;
const kinds = {
  rain:{ count:260, size:[.45, 6, .45], colors:['#8fb4f0', '#a9c8ff'], fall:120, drift:0 },
  snow:{ count:200, size:[1.3, 1.3, 1.3], colors:['#ffffff', '#dfe9ff'], fall:14, drift:5 },
  petals:{ count:90, size:[1.8, .5, 1.3], colors:['#ffb3c4', '#ffd0da', '#ff9fb4'], fall:11, drift:12 },
  fireflies:{ count:46, size:[1, 1, 1], colors:['#ffe27a', '#d8f06a'], fall:0, drift:9 },
  meteors:{ count:3, size:[16, .8, .8], colors:['#fff6dc'], fall:0, drift:0 },
};
export function createWeather(right, up) {
  const mesh = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ fog:false }), COUNT), chance = scatter(77), color = new THREE.Color(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const seeds = Array.from({ length:COUNT }, () => [chance(), chance(), chance(), chance()]); mesh.frustumCulled = false; mesh.count = 0;
  const slant = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-right[2], right[0]), -.5));
  let kind = null, area = null;
  return {
    mesh,
    // `inside` is a box that stays dry: [x0, x1, z0, z1, height].
    set(name, where) { area = where; if (name !== kind) { kind = kinds[name] ? name : null; if (kind) { const { colors } = kinds[kind]; seeds.forEach((seed, i) => mesh.setColorAt(i, color.set(colors[Math.floor(seed[3] * colors.length)]))); mesh.instanceColor.needsUpdate = true; } } },
    animate(time) {
      if (!kind || !area) { mesh.count = 0; return; }
      const { count, fall, drift, size:[w, h, d] } = kinds[kind], { x, z, wide, deep, inside } = area; let n = 0;
      for (let i = 0; i < count; i++) {
        const [a, b, c, e] = seeds[i];
        if (kind === 'meteors') {
          const run = (time * .11 + i / count + a * .1) % 1; if (run > .1) continue;
          const u = (seeds[(Math.floor(time * .11 + i / count) + i) % COUNT][0] - .3) * wide * 1.6 + run * 900, v = 105 - run * 480;
          at.set(x + right[0] * u + up[0] * v, 40 + up[1] * v, z + right[2] * u + up[2] * v - 150); mesh.setMatrixAt(n++, matrix.compose(at, slant, size.set(w * (1 - run * 6), h, d))); continue;
        }
        const px = x + (a - .5) * 2 * wide + Math.sin(time * (.4 + e * .5) + b * 9) * drift, pz = z + (b - .5) * 2 * deep + Math.cos(time * (.3 + e * .4) + a * 9) * drift * .7;
        const py = fall ? 92 - ((c * 100 + time * fall * (.8 + e * .4)) % 100) : 4 + c * 26 + Math.sin(time * .7 + a * 9) * 4;
        if (inside && px > inside[0] && px < inside[1] && pz > inside[2] && pz < inside[3] && py < inside[4]) continue;
        const shine = kind === 'fireflies' ? Math.max(.05, Math.sin(time * 1.7 + a * 20)) : 1;
        if (kind === 'petals') turn.setFromEuler(new THREE.Euler(time * (1 + e) + a * 6, time + b * 6, 0)); else turn.identity();
        mesh.setMatrixAt(n++, matrix.compose(at.set(px, py, pz), turn, size.set(w * shine, h * shine, d * shine)));
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
