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
// Cubes by their place on a grid. Only those that can be seen are kept.
export function stack(chance) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const api = {
    set(x, y, z, color, lit = false) { if (color === null) cells.delete(key(x, y, z)); else cells.set(key(x, y, z), [x, y, z, color, lit]); return api; },
    fill(x0, x1, y0, y1, z0, z1, color, lit) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) api.set(x, y, z, typeof color === 'function' ? color(x, y, z) : color, lit); return api; },
    // `fixed` things never turn, so sides that face away from the camera for good are left out.
    build(shadow = true, away = null, fixed = false) {
      const seen = [...cells.values()].filter(([x, y, z]) => (fixed ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]).some(([a, b, c]) => !cells.has(key(x + a, y + b, z + c))));
      const group = new THREE.Group(), matrix = new THREE.Matrix4(), color = new THREE.Color();
      for (const lit of [false, true]) {
        const list = seen.filter(cell => cell[4] === lit); if (!list.length) continue;
        const mesh = new THREE.InstancedMesh(cube, lit ? new THREE.MeshBasicMaterial({ fog:false }) : new THREE.MeshLambertMaterial(), list.length);
        // A little unevenness from cube to cube keeps large surfaces from looking like plastic.
        list.forEach(([x, y, z, hex], i) => { mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z)); mesh.setColorAt(i, color.set(hex).multiplyScalar(lit ? 1 : .93 + chance() * .14)); });
        mesh.castShadow = mesh.receiveShadow = !lit && shadow; group.add(mesh);
      }
      // A slightly larger dark copy, moved straight away from the camera, shows as an edge around every form.
      if (away) {
        const shell = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color:'#17122b' }), seen.length);
        seen.forEach(([x, y, z], i) => shell.setMatrixAt(i, matrix.makeScale(1.8, 1.8, 1.8).setPosition(x, y, z)));
        shell.position.set(...away); shell.userData.away = new THREE.Vector3(...away); group.add(shell);
      }
      return group;
    },
  };
  return api;
}
