// The reading companion's record: characters typed so far, the present it wears
// and the reader's daily goal. Presents come at fixed totals, so the total alone
// says which ones have arrived.
import { readActivity } from './activity.mjs';

const KEY = 'lingtype-companion';
const count = value => Number.isFinite(value) && value >= 0;
export const goals = [5, 10, 20, 30];
export const presents = [
  { id:'scarf', at:300 },
  { id:'glasses', at:2000 },
  { id:'bow', at:6000 },
  { id:'nightcap', at:15000 },
  { id:'flower', at:40000 },
  { id:'crown', at:100000 },
];

export function validCompanion(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && count(value.chars)
    && goals.includes(value.goal) && (value.worn === '' || presents.some(present => present.id === value.worn && present.at <= value.chars));
}

// Someone who was already practising before the companion arrived starts with what the daily record holds.
export function readCompanion(storage) {
  try {
    const value = JSON.parse(storage?.getItem(KEY) || 'null');
    if (validCompanion(value)) return { chars:value.chars, worn:value.worn, goal:value.goal };
  } catch { /* start again from the daily record */ }
  return { chars:Object.values(readActivity(storage)).reduce((sum, day) => sum + day.chars, 0), worn:'', goal:10 };
}

export function saveCompanion(storage, value) {
  try { storage?.setItem(KEY, JSON.stringify(value)); return true; } catch { return false; }
}

// Adds typed characters; a present that arrives is put on at once.
export function feed(companion, chars) {
  const total = companion.chars + Math.max(0, Math.round(chars) || 0);
  const arrived = presents.filter(present => present.at > companion.chars && present.at <= total);
  return { companion:{ ...companion, chars:total, worn:arrived.at(-1)?.id ?? companion.worn }, arrived };
}

export function nextPresent({ chars }) {
  const index = presents.findIndex(present => present.at > chars);
  if (index < 0) return null;
  const from = presents[index - 1]?.at || 0, { id, at } = presents[index];
  return { id, left:at - chars, percent:Math.floor((chars - from) / (at - from) * 100) };
}

// What one change of the typed text was, for the sounds and the companion.
export function strokeOf(target, previous, next) {
  if (next === previous) return 'none';
  if (next.length < previous.length) return 'erase';
  let at = 0;
  while (at < previous.length && previous[at] === next[at]) at++;
  for (; at < next.length; at++) if (next[at] !== target[at]) return 'error';
  return /\s/.test(next.at(-1)) ? 'space' : 'key';
}

// Correct keys in a row. Correcting a mistake neither adds to the run nor ends it.
export function runAfter(run, stroke) {
  return stroke === 'error' ? 0 : stroke === 'key' || stroke === 'space' ? run + 1 : run;
}
export const isRunMilestone = run => [30, 60].includes(run) || (run > 0 && run % 100 === 0);
