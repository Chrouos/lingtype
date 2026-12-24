// How much was practised each day: typing time, correctly typed characters and finished runs.
// Kept apart from the recent results, which hold only the last ten, so the history page can show
// daily practice, a streak and the WPM trend.
const KEY = 'lingtype-activity';
const DAYS_KEPT = 400;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const count = value => Number.isFinite(value) && value >= 0;

// The reader's own calendar day, not UTC.
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
const shift = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export function validActivity(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(value).every(([day, entry]) => DAY.test(day) && entry && typeof entry === 'object' && count(entry.ms) && count(entry.chars) && count(entry.runs));
}

export function readActivity(storage) {
  try {
    const value = JSON.parse(storage?.getItem(KEY) || '{}');
    return validActivity(value) ? value : {};
  } catch { return {}; }
}

// Adds typing to its day. Nothing typed adds nothing. `run` says whether this begins a run that the day does not count yet:
// what follows after a pause belongs to the same one.
export function recordActivity(storage, { ms, chars, run = true, date = new Date() }) {
  const time = Math.max(0, Math.round(Number(ms) || 0)), typed = Math.max(0, Math.round(Number(chars) || 0));
  if (!time && !typed) return true;
  const data = readActivity(storage), day = dayKey(date), entry = data[day] || { ms:0, chars:0, runs:0 };
  data[day] = { ms:entry.ms + time, chars:entry.chars + typed, runs:entry.runs + (run ? 1 : 0) };
  const kept = Object.keys(data).sort().slice(-DAYS_KEPT);
  try { storage?.setItem(KEY, JSON.stringify(Object.fromEntries(kept.map(key => [key, data[key]])))); return true; } catch { return false; }
}

const wpmOf = (chars, ms) => ms > 0 ? Math.round(chars / 5 / (ms / 60000) * 10) / 10 : null;
const total = days => {
  const ms = days.reduce((sum, day) => sum + day.ms, 0), chars = days.reduce((sum, day) => sum + day.chars, 0);
  return { ms, chars, wpm:wpmOf(chars, ms) };
};

// The last `span` days up to today, the streak of days with practice, and this week against the one before.
export function activitySummary(data, today = new Date(), span = 14) {
  const day = offset => { const key = dayKey(shift(today, offset)), entry = data[key] || { ms:0, chars:0, runs:0 }; return { date:key, ...entry, wpm:wpmOf(entry.chars, entry.ms) }; };
  const days = Array.from({ length:span }, (_, i) => day(i - span + 1));
  const practised = offset => (data[dayKey(shift(today, offset))]?.ms || 0) > 0;
  // A streak not yet extended today is still alive until the day ends.
  const active = practised(0);
  let streak = 0;
  for (let offset = active ? 0 : -1; practised(offset); offset--) streak++;
  return {
    days, today:days.at(-1), streak, active,
    week:total(Array.from({ length:7 }, (_, i) => day(-i))),
    previousWeek:total(Array.from({ length:7 }, (_, i) => day(-7 - i))),
  };
}

// The most days in a row there have ever been.
export function longestStreak(data) {
  let best = 0, run = 0, last = null;
  for (const day of Object.keys(data).filter(key => data[key].ms > 0).sort()) { const [y, m, d] = day.split('-').map(Number); run = last !== null && dayKey(new Date(y, m - 1, d - 1)) === last ? run + 1 : 1; last = day; best = Math.max(best, run); }
  return best;
}
