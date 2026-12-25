// Doing one's own things in company: what somebody is at, how they feel, and the clock everyone works by.
// The clock follows from the time of day alone, so whoever comes in is in the middle of the same round as everybody else.
export const TASKS = ['work', 'study', 'draw', 'read', 'rest'];
export const MOODS = ['happy', 'calm', 'fired', 'tired', 'stuck', 'sad', 'sleepy', 'proud'];
const MINUTE = 60000, FOCUS = 25 * MINUTE;
export const ROUND = 30 * MINUTE;
export function roundAt(now = Date.now()) {
  const past = now % ROUND, focus = past < FOCUS;
  return { round:Math.floor(now / ROUND), focus, left:(focus ? FOCUS : ROUND) - past };
}
// Whoever came in a little late has still done the round; whoever came for its end has not.
export const didRound = (since, now = Date.now()) => since !== null && now - since >= 20 * MINUTE;
export const clockFace = left => { const seconds = Math.ceil(left / 1000); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; };
// How somebody holds themselves while at it. In the break everyone stretches.
const HELD = { work:'write', study:'write', draw:'write', read:'book', rest:'tea' };
export const poseOf = (task, focus) => !task ? 'book' : focus ? HELD[task] : 'stretch';
