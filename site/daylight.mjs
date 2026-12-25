// The world's own day lasts an hour, as in the online games of old: whoever only comes in the evening sees the sun too.
// It follows from the clock alone, so everyone is under the same sky.
export const DAY = 60 * 60000;
const smooth = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
// Minutes of the hour: light from :00, the sun sets from :40, night from :47, and it grows light again from :55.
const SET = 40, DARK = 47, RISE = 55;
export function daylight(now = Date.now()) {
  const at = now % DAY / 60000;
  // `day` is how light it is, and `gold` how low the sun stands.
  const day = at < SET ? 1 : at < DARK ? 1 - smooth((at - SET) / (DARK - SET)) : at < RISE ? 0 : smooth((at - RISE) / (60 - RISE));
  return { day, gold:4 * day * (1 - day), name:at < SET ? 'day' : at < DARK ? 'dusk' : at < RISE ? 'night' : 'dawn' };
}
// What is only seen in the dark stays away by day.
export const under = (weather, day) => day > .4 && ['fireflies', 'meteors'].includes(weather) ? 'clear' : weather;
// The middle of the dark, where one day of the world ends and the next begins. The days are numbered from the clock too.
const MIDNIGHT = (DARK + RISE) / 2 * 60000;
export function nightOf(now = Date.now()) { const since = now - MIDNIGHT; return { number:Math.floor(since / DAY), left:DAY - (since % DAY + DAY) % DAY }; }
