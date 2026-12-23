// Whoever keeps the reader company, Momo the ink cat to begin with, in cubes half the size of everything else so there is room for a face.
import * as THREE from './vendor/three/three.mjs';
import { outline, scatter, stack as blocks } from './cubes.mjs';

const CREAM = '#f1e8d8', PINK = '#f0a0a8', BEAK = '#f0a03c';
// They share a body and a head, so whatever one can wear fits them all. Ears, tail and colours make the difference.
const both = make => s => { for (const side of [-1, 1]) make((x0, x1, ...rest) => side < 0 ? s.fill(x0, x1, ...rest) : s.fill(-1 - x1, -1 - x0, ...rest)); };
const kinds = {
  cat:{ fur:'#57506f', dark:'#453f5a', pale:CREAM, eye:'#d8f06a', ears:both(fill => { fill(-6, -4, 10, 12, 0, 1, '#57506f'); fill(-5, -5, 10, 11, 2, 2, PINK); }), tail:s => s.fill(0, 1, 0, 1, -1, 0, '#453f5a').fill(2, 5, 0, 1, -1, 0, '#453f5a').fill(5, 6, 1, 7, -1, 0, '#453f5a').fill(5, 6, 8, 9, -1, 0, CREAM) },
  shiba:{ fur:'#d9924e', dark:'#b8733a', pale:'#fff1dc', eye:'#6b3f24', ears:both(fill => { fill(-6, -4, 10, 11, 0, 1, '#b8733a'); fill(-5, -5, 12, 12, 0, 1, '#b8733a'); }), tail:s => s.fill(-4, -1, 6, 9, -2, 0, '#d9924e').fill(-3, -2, 7, 8, 1, 1, '#fff1dc').fill(-2, -1, 4, 5, -1, 0, '#d9924e') },
  rabbit:{ fur:'#e9e2ee', dark:'#c9bfd6', pale:'#ffffff', eye:'#d9607a', ears:both(fill => { fill(-5, -3, 10, 18, 0, 1, '#e9e2ee'); fill(-4, -4, 11, 17, 2, 2, PINK); }), tail:s => s.fill(-5, -2, 1, 4, -3, -1, '#ffffff') },
  fox:{ fur:'#e0703a', dark:'#3a2a35', pale:'#fff1dc', eye:'#f2c14e', nose:'#1d1828', ears:both(fill => { fill(-6, -3, 10, 11, 0, 1, '#e0703a'); fill(-6, -4, 12, 13, 0, 1, '#e0703a'); fill(-6, -5, 14, 14, 0, 1, '#3a2a35'); }), tail:s => s.fill(0, 4, 0, 3, -2, 1, '#e0703a').fill(4, 8, 1, 8, -2, 1, '#e0703a').fill(5, 8, 9, 12, -2, 1, '#fff1dc') },
  penguin:{ fur:'#3c4560', dark:'#2c3348', pale:'#f6f2ea', eye:'#ffffff', beak:true, belly:true, paws:BEAK, ears:() => {}, tail:s => s.fill(-4, -2, 0, 1, -2, 0, '#2c3348') },
  owl:{ fur:'#9a7350', dark:'#6f5038', pale:'#f0dcb4', eye:'#ffcf5c', beak:true, belly:true, paws:BEAK, ears:both(fill => { fill(-6, -5, 10, 12, 1, 2, '#6f5038'); fill(-4, -4, 10, 10, 1, 2, '#6f5038'); }), tail:s => s.fill(-4, -1, 0, 1, -4, 0, '#6f5038') },
};
const wearing = {
  scarf:s => s.fill(-5, 5, 0, 1, -4, 4, '#d9534f').fill(2, 4, -5, 0, 5, 5, '#c24440').fill(2, 4, -6, -6, 5, 5, CREAM),
  glasses:s => { for (const x of [-3, 2]) s.fill(x - 2, x + 2, 3, 7, 6, 6, '#e0b04a').fill(x - 1, x + 1, 4, 6, 6, 6, null); s.fill(-1, 0, 5, 5, 6, 6, '#e0b04a'); },
  bow:s => s.fill(2, 3, 11, 14, 2, 3, '#e8759a').fill(6, 7, 11, 14, 2, 3, '#e8759a').fill(4, 5, 12, 13, 2, 3, '#c95580'),
  nightcap:s => { s.fill(-5, 4, 10, 11, -3, 4, '#eef2fb'); for (let i = 0; i < 6; i++) s.fill(-4 + i, 4 - Math.floor(i / 3), 12 + i, 12 + i, -2 + Math.floor(i / 2), 3 - Math.floor(i / 2), '#5d7fc4'); s.fill(5, 7, 15, 17, 0, 2, '#ffe08a'); },
  flower:s => { for (const [x, y] of [[-5, 11], [-3, 11], [-4, 12], [-4, 10]]) s.set(x, y, 4, '#fff3f6'); s.set(-4, 11, 4, '#ffd36e'); },
  crown:s => { s.fill(-4, 3, 10, 11, -2, 4, '#f2c14e').fill(-3, 2, 11, 11, -1, 3, null); for (const x of [-4, -1, 3]) s.fill(x, x, 12, 13, 4, 4, '#f2c14e'); s.set(-1, 11, 4, '#e9695c'); },
};
export function createCat(away) {
  const stack = () => blocks(scatter(9)), group = new THREE.Group(), body = new THREE.Group(); group.scale.setScalar(.5); group.add(body);
  const part = (parent, at, make, shadow = true) => { const s = stack(); make(s); const one = s.build(shadow, away.map(value => value * .8)); one.position.set(...at); parent.add(one); return one; };
  let paws, tail, head, open, shut, kind = '';
  const free = root => root.traverse(one => { if (one.isMesh) { one.dispose?.(); one.material.dispose(); } });
  function build(name) {
    const { fur, dark, pale, eye, nose = PINK, beak, belly, paws:feet = pale, ears, tail:behind } = kinds[name]; kind = name; free(body); body.clear(); group.userData.shells = null;
    part(body, [0, 0, 0], s => { s.fill(-4, 3, 0, 8, -4, 3, fur).fill(-2, 1, 1, 7, 4, 4, pale).fill(-5, 4, 0, 3, -5, 1, fur); if (belly) s.fill(-3, 2, 0, 7, 4, 4, pale).fill(-6, -5, 2, 7, -2, 1, dark).fill(4, 5, 2, 7, -2, 1, dark); });
    paws = [-4, 1].map(x => part(body, [x, 0, 4], s => s.fill(0, 2, 0, 1, 0, 2, feet)));
    tail = part(body, [4, 1, -4], behind);
    head = part(body, [0, 8, 0], s => {
      s.fill(-6, 5, 1, 9, -4, 5, fur); ears(s);
      if (beak) s.fill(-5, 4, 2, 7, 6, 6, pale).fill(-1, 0, 2, 3, 7, 8, BEAK); else s.fill(-2, 1, 1, 3, 6, 6, pale).fill(-1, 0, 3, 3, 7, 7, nose).fill(-6, -5, 2, 2, 6, 6, PINK).fill(4, 5, 2, 2, 6, 6, PINK).fill(-1, 0, 9, 9, 6, 6, dark);
    });
    open = part(head, [0, 0, 0], s => { for (const x of [-4, 2]) s.fill(x, x + 1, 4, 6, 6, 6, eye, true).fill(x + 1, x + 1, 4, 5, 7, 7, '#1d1828').set(x, 6, 7, '#ffffff', true); }, false);
    shut = part(head, [0, 0, 0], s => { for (const x of [-4, 2]) s.fill(x, x + 1, 5, 5, beak ? 7 : 6, beak ? 7 : 6, '#1d1828'); }, false);
  }
  build('cat');
  let present = null, worn = '', mood = 'idle', until = 0, now = 0, paw = 0;
  return {
    group,
    // Another companion, in the same clothes.
    become(name) { if (name === kind || !kinds[name]) return; const clothes = worn; build(name); present = null; worn = ''; this.dress(clothes); },
    dress(name) { if (name === worn) return; worn = name; group.userData.shells = null; if (present) { free(present); present.parent.remove(present); } present = wearing[name] ? part(name === 'scarf' ? body : head, name === 'scarf' ? [0, 8, 0] : [0, 0, 0], wearing[name]) : null; },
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
