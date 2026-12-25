// Models stacked from small cubes, shared by the scenes that are built in three dimensions.
import * as THREE from './vendor/three/three.mjs';

export const cube = new THREE.BoxGeometry(1, 1, 1);
// The same scatter on every visit.
export function scatter(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }
// Keeps the edges of things that turn behind them, wherever they face.
export function outline(root) {
  const turn = new THREE.Quaternion(), shells = root.userData.shells ||= (() => { const list = []; root.traverse(one => { if (one.userData.away) list.push(one); }); return list; })();
  for (const shell of shells) shell.position.copy(shell.userData.away).applyQuaternion(shell.parent.getWorldQuaternion(turn).invert());
}
// The weather as it lies on whatever stands in the open: snow that settles, rain that wets and gathers in puddles, fallen petals.
// `dry` boxes, seen from above, are rooms. The shader has room for this many.
export const DRY = 8;
const sky = { lying:{ value:new THREE.Vector3() }, beat:{ value:0 }, dry:{ value:new Float32Array(DRY * 4) } };
export const climate = {
  dry(boxes) { sky.dry.value.set(boxes.slice(0, DRY).flat()); },
  lie(snow, wet, petals, time) { sky.lying.value.set(snow, wet, petals); sky.beat.value = time % 1000; },
};
function lies(shader) {
  Object.assign(shader.uniforms, sky);
  shader.vertexShader = `varying vec3 vAt; varying float vTop;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
    vAt = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vTop = normal.y;`);
  shader.fragmentShader = `varying vec3 vAt; varying float vTop; uniform vec3 lying; uniform float beat; uniform vec4 dry[${DRY}];
    float speck(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float patchy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + 1.), f.x), f.y); }
    ${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
    if (lying.x + lying.y + lying.z > .001) {
      float open = 1.; for (int i = 0; i < ${DRY}; i++) if (vAt.x > dry[i].x + .6 && vAt.x < dry[i].y + .6 && vAt.z > dry[i].z + .6 && vAt.z < dry[i].w + .6 && vAt.y < 45.) open = 0.;
      vec2 cell = floor(vAt.xz); float grain = speck(cell), wide = patchy(cell / 13.), top = step(.5, vTop) * open;
      diffuseColor.rgb *= 1. - .26 * lying.y * open;
      float pool = top * step(vAt.y, -2.) * lying.y * step(.7, wide + grain * .05);
      vec2 around = floor(cell / 9.); float drop = fract(beat * .8 + speck(around + 7.)), ring = abs(distance(cell, around * 9. + 4.) - drop * 5.);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .29, .5) + .22 * step(ring, .6) * (1. - drop), pool * .75);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .86, .97), top * step(grain * .35 + wide * .6, lying.x * .72) * .92);
      diffuseColor.rgb = mix(diffuseColor.rgb, grain > .985 ? vec3(1., .66, .74) : vec3(1., .38, .54), top * step(1. - .075 * lying.z * wide, grain));
    }`);
}
export function weathered(material) { material.onBeforeCompile = lies; return material; }
// Cubes by their place on a grid. Only those that can be seen are kept.
export function stack(chance) {
  const cells = new Map(), key = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512; // whole numbers, within 512 of the middle
  const api = {
    set(x, y, z, color, lit = false) { if (color === null) cells.delete(key(x, y, z)); else cells.set(key(x, y, z), [x, y, z, color, lit]); return api; },
    fill(x0, x1, y0, y1, z0, z1, color, lit) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) api.set(x, y, z, typeof color === 'function' ? color(x, y, z) : color, lit); return api; },
    // What stands between two heights, as points seen from above.
    solid(low, high) { const seen = new Map(); for (const [x, y, z] of cells.values()) if (y >= low && y <= high) seen.set(x * 4096 + z, [x, z]); return [...seen.values()]; },
    // `fixed` things never turn, so sides that face away from the camera for good are left out.
    // `glow` tells how much lamplight is painted on a cube, by where it is.
    build(shadow = true, away = null, fixed = false, glow = null) {
      const seen = [], near = fixed ? [1048576, 1024, 1] : [1048576, 1024, 1, -1048576, -1024, -1]; for (const [at, cell] of cells) if (near.some(step => !cells.has(at + step))) seen.push(cell);
      const group = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color();
      for (const lit of [false, true]) {
        const list = seen.filter(cell => cell[4] === lit); if (!list.length) continue;
        const mesh = new THREE.InstancedMesh(cube, lit ? new THREE.MeshBasicMaterial({ fog:false }) : fixed ? weathered(new THREE.MeshLambertMaterial()) : new THREE.MeshLambertMaterial(), list.length);
        // A little unevenness from cube to cube keeps large surfaces from looking like plastic.
        list.forEach(([x, y, z, hex], i) => { mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z)); color.set(hex).multiplyScalar(lit ? 1 : .93 + chance() * .14); mesh.setColorAt(i, glow && !lit ? glow(color, x, z) : color); });
        mesh.castShadow = mesh.receiveShadow = !lit && shadow; group.add(mesh);
      }
      // A slightly larger dark copy, moved straight away from the camera, shows as an edge around every form.
      if (away) {
        // In the middle of a flat side the cubes round it cover it whole, seen from where the camera of a fixed thing always is.
        const flat = ([x, y, z]) => { const at = key(x, y, z); return [[1048576, 1024], [1024, 1], [1048576, 1]].some(([a, b]) => cells.has(at + a) && cells.has(at - a) && cells.has(at + b) && cells.has(at - b) && cells.has(at + a + b) && cells.has(at + a - b) && cells.has(at - a + b) && cells.has(at - a - b)); };
        const edge = fixed ? seen.filter(cell => !flat(cell)) : seen, shell = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color:'#17122b' }), edge.length);
        edge.forEach(([x, y, z], i) => shell.setMatrixAt(i, matrix.makeScale(1.8, 1.8, 1.8).setPosition(x, y, z)));
        shell.position.set(...away); shell.userData.away = new THREE.Vector3(...away); group.add(shell);
      }
      return group;
    },
  };
  return api;
}
