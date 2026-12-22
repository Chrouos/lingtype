// Momo, the ink cat, in cubes half the size of everything else so there is room for a face.
import * as THREE from './vendor/three/three.mjs';
import { outline, scatter, stack as blocks } from './cubes.mjs';

const FUR = '#57506f', DARK = '#453f5a', CREAM = '#f1e8d8', PINK = '#f0a0a8';
const wearing = {
  scarf:s => s.fill(-5, 5, 0, 1, -4, 4, '#d9534f').fill(2, 4, -5, 0, 5, 5, '#c24440').fill(2, 4, -6, -6, 5, 5, CREAM),
  glasses:s => { for (const x of [-3, 2]) s.fill(x - 2, x + 2, 3, 7, 6, 6, '#e0b04a').fill(x - 1, x + 1, 4, 6, 6, 6, null); s.fill(-1, 0, 5, 5, 6, 6, '#e0b04a'); },
  bow:s => s.fill(2, 3, 11, 14, 2, 3, '#e8759a').fill(6, 7, 11, 14, 2, 3, '#e8759a').fill(4, 5, 12, 13, 2, 3, '#c95580'),
  nightcap:s => { s.fill(-5, 4, 10, 11, -3, 4, '#eef2fb'); for (let i = 0; i < 6; i++) s.fill(-4 + i, 4 - Math.floor(i / 3), 12 + i, 12 + i, -2 + Math.floor(i / 2), 3 - Math.floor(i / 2), '#5d7fc4'); s.fill(5, 7, 15, 17, 0, 2, '#ffe08a'); },
  flower:s => { for (const [x, y] of [[-5, 11], [-3, 11], [-4, 12], [-4, 10]]) s.set(x, y, 4, '#fff3f6'); s.set(-4, 11, 4, '#ffd36e'); },
  crown:s => { s.fill(-4, 3, 10, 11, -2, 4, '#f2c14e').fill(-3, 2, 11, 11, -1, 3, null); for (const x of [-4, -1, 3]) s.fill(x, x, 12, 13, 4, 4, '#f2c14e'); s.set(-1, 11, 4, '#e9695c'); },
};
export function createCat(away) {
  const stack = () => blocks(scatter(9)), group = new THREE.Group(), body = new THREE.Group(); group.scale.setScalar(.62); group.add(body);
  const part = (parent, at, make, shadow = true) => { const s = stack(); make(s); const one = s.build(shadow, away.map(value => value * .8)); one.position.set(...at); parent.add(one); return one; };
  part(body, [0, 0, 0], s => s.fill(-4, 3, 0, 8, -4, 3, FUR).fill(-2, 1, 1, 7, 4, 4, CREAM).fill(-5, 4, 0, 3, -5, 1, FUR));
  const paws = [-4, 1].map(x => part(body, [x, 0, 4], s => s.fill(0, 2, 0, 1, 0, 2, CREAM)));
  const tail = part(body, [4, 1, -4], s => s.fill(0, 1, 0, 1, -1, 0, DARK).fill(2, 5, 0, 1, -1, 0, DARK).fill(5, 6, 1, 7, -1, 0, DARK).fill(5, 6, 8, 9, -1, 0, CREAM));
  const head = part(body, [0, 8, 0], s => {
    s.fill(-6, 5, 1, 9, -4, 5, FUR).fill(-6, -4, 10, 12, 0, 1, FUR).fill(3, 5, 10, 12, 0, 1, FUR).fill(-5, -5, 10, 11, 2, 2, PINK).fill(4, 4, 10, 11, 2, 2, PINK);
    s.fill(-2, 1, 1, 3, 6, 6, CREAM).fill(-1, 0, 3, 3, 7, 7, PINK).fill(-6, -5, 2, 2, 6, 6, PINK).fill(4, 5, 2, 2, 6, 6, PINK).fill(-1, 0, 9, 9, 6, 6, DARK);
  });
  const open = part(head, [0, 0, 0], s => { for (const x of [-4, 2]) s.fill(x, x + 1, 4, 6, 6, 6, '#d8f06a', true).fill(x + 1, x + 1, 4, 5, 7, 7, '#1d1828').set(x, 6, 7, '#ffffff', true); }, false);
  const shut = part(head, [0, 0, 0], s => { for (const x of [-4, 2]) s.fill(x, x + 1, 5, 5, 6, 6, '#1d1828'); }, false);
  let present = null, worn = '', mood = 'idle', until = 0, now = 0, paw = 0;
  return {
    group,
    dress(name) { if (name === worn) return; worn = name; group.userData.shells = null; if (present) present.parent.remove(present); present = wearing[name] ? part(name === 'scarf' ? body : head, name === 'scarf' ? [0, 8, 0] : [0, 0, 0], wearing[name]) : null; },
    face(angle) { group.rotation.y = angle; },
    // happy, oops, type, or sleep
    feel(name, seconds = 1.6) { mood = name; until = now + seconds; if (name === 'type') paw ^= 1; },
    animate(time) {
      if (now < until && time >= until) mood = 'idle'; now = time;
      const sleepy = mood === 'idle' && time - until > 40, blink = (time % 4.2) < .14, joy = mood === 'happy';
      open.visible = !sleepy && !blink && !joy; shut.visible = !open.visible;
      tail.rotation.y = Math.sin(time * (joy ? 7 : 1.6)) * .4; body.position.y = joy ? Math.abs(Math.sin(time * 8)) * 5 : mood === 'oops' ? 2 : 0;
      head.rotation.z = joy ? Math.sin(time * 8) * .12 : sleepy ? .12 : Math.sin(time * .7) * .05; head.rotation.x = sleepy ? .3 + Math.sin(time * 1.2) * .03 : mood === 'oops' ? -.22 : 0;
      head.position.y = 8 + Math.sin(time * 1.8) * .2; paws.forEach((one, i) => { one.position.y = mood === 'type' && i === paw ? 2.5 : 0; }); outline(group);
    },
  };
}
