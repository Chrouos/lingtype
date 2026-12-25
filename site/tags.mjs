// Names over heads, kept legible however many stand about: none lies over another, and none strays far from its owner.
const GAP = 2, UNDER = 12;
// How far up a name may be moved out of another's way before it is left out until somebody points at its owner.
export const LIFT = 60;
const over = (a, foot, b) => Math.abs(a.left - b.left) < a.half + b.half && foot > b.foot - b.high - GAP && foot - a.high < b.foot + GAP;
// Each tag has a middle `left`, half its width, a `foot` and its height, and a `roof` it stays under. `first` ones choose their
// place before the others and are never left out; a `person` may be, and a `thing`, which can be pressed without its name,
// where only names of others would be left under the roof beside it. The answer is in the order asked.
export function arrange(tags) {
  const placed = [], found = new Map();
  for (const tag of [...tags].sort((a, b) => Boolean(b.first) - Boolean(a.first) || b.foot - a.foot)) {
    const top = foot => foot - tag.high - UNDER; let foot = tag.foot, blocked;
    for (let i = 0; i <= placed.length && (blocked = placed.find(other => over(tag, foot, other))); i++) foot = blocked.foot - blocked.high - GAP;
    const strayed = top(foot) < tag.roof || tag.foot - foot > LIFT;
    // Of many signs close together only those with room by their own stand are named.
    if (strayed && (tag.person || tag.sign && tag.foot - foot > LIFT) && !tag.first) { found.set(tag, { foot:tag.foot, out:true }); continue; }
    if (top(foot) < tag.roof) {
      foot = tag.roof + tag.high + UNDER;
      // With no room above it goes down instead.
      let pushed = false; for (let i = 0; i <= placed.length && (blocked = placed.find(other => over(tag, foot, other))); i++) { foot = blocked.foot + tag.high + GAP; pushed = true; }
      if (pushed && tag.thing && !tag.first && foot - tag.foot > LIFT) { found.set(tag, { foot:tag.foot, out:true }); continue; }
    }
    placed.push({ ...tag, foot }); found.set(tag, { foot, out:false });
  }
  return tags.map(tag => found.get(tag));
}
// In a crowd only a few at a time show all they have to tell, each in turn.
export function turns(ids, many, now = Date.now()) {
  if (ids.length <= many) return new Set(ids);
  const from = Math.floor(now / 6000) * many; return new Set(Array.from({ length:many }, (_, i) => ids[(from + i) % ids.length]));
}
// People who stopped on the same spot stand beside each other. It comes out the same however often it is asked.
export function spread(people, me = null, gap = 13) {
  const taken = me ? [{ x:me.x, z:me.z }] : [], found = new Map();
  for (const one of [...people].sort((a, b) => a.id < b.id ? -1 : 1)) {
    let { x, z } = one;
    for (let i = 0; i < 12; i++) {
      const near = taken.find(other => Math.hypot(other.x - x, other.z - z) < gap - .01); if (!near) break;
      let dx = x - near.x, dz = z - near.z, far = Math.hypot(dx, dz);
      // On the very same spot, or pushed to and fro, the way out follows from who it is.
      if (far < .5 || i > 3) { const turn = [...one.id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 628, i * 97) / 100; dx = Math.cos(turn); dz = Math.sin(turn); far = 1; }
      x = near.x + dx / far * gap; z = near.z + dz / far * gap;
    }
    taken.push({ x, z }); found.set(one, { ...one, x, z });
  }
  return people.map(one => found.get(one));
}
