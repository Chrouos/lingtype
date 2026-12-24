import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, readActivity, recordActivity, activitySummary, validActivity } from '../site/activity.mjs';

const memory = (initial = {}) => {
  const data = { ...initial };
  return { getItem:key => key in data ? data[key] : null, setItem:(key, value) => { data[key] = String(value); }, removeItem:key => { delete data[key]; }, data };
};

test('runs add up by the local calendar day', () => {
  const storage = memory();
  assert.equal(recordActivity(storage, { ms:60000, chars:200, date:new Date(2026, 11, 10, 8) }), true);
  assert.equal(recordActivity(storage, { ms:30000, chars:100, date:new Date(2026, 11, 10, 23, 59) }), true);
  assert.equal(recordActivity(storage, { ms:10000, chars:40, date:new Date(2026, 11, 11, 0, 1) }), true);
  assert.deepEqual(readActivity(storage), { '2026-12-10':{ ms:90000, chars:300, runs:2 }, '2026-12-11':{ ms:10000, chars:40, runs:1 } });
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('a run with nothing typed is not counted', () => {
  const storage = memory();
  assert.equal(recordActivity(storage, { ms:0, chars:0 }), true);
  assert.equal(storage.getItem('lingtype-activity'), null);
});

test('only the most recent 400 days are kept', () => {
  const storage = memory();
  for (let i = 0; i < 405; i++) recordActivity(storage, { ms:1000, chars:5, date:new Date(2025, 0, 1 + i) });
  const days = Object.keys(readActivity(storage)).sort();
  assert.equal(days.length, 400);
  assert.equal(days[0], dayKey(new Date(2025, 0, 6)));
});

test('damaged data reads as empty and a failed save reports false', () => {
  assert.deepEqual(readActivity(memory({ 'lingtype-activity':'{"2026-12-10":{"ms":-1,"chars":0,"runs":0}}' })), {});
  assert.deepEqual(readActivity(memory({ 'lingtype-activity':'not json' })), {});
  assert.equal(validActivity({ 'yesterday':{ ms:1, chars:1, runs:1 } }), false);
  const full = { getItem:() => null, setItem:() => { throw new Error('full'); } };
  assert.equal(recordActivity(full, { ms:1000, chars:5 }), false);
});

test('the summary lists the last 14 days, the streak and this week against the last', () => {
  const today = new Date(2026, 11, 10, 12);
  const data = {
    '2026-12-10':{ ms:120000, chars:1200, runs:2 }, // 120 WPM over 2 minutes
    '2026-12-09':{ ms:60000, chars:300, runs:1 },
    '2026-12-08':{ ms:60000, chars:300, runs:1 },
    '2026-12-06':{ ms:60000, chars:300, runs:1 },   // a gap on the 7th ends the streak
    '2026-12-01':{ ms:60000, chars:250, runs:1 },   // the week before
  };
  const summary = activitySummary(data, today);
  assert.equal(summary.days.length, 14);
  assert.equal(summary.days[0].date, '2026-11-27');
  assert.equal(summary.today.date, '2026-12-10');
  assert.equal(summary.today.wpm, 120);
  assert.equal(summary.days[10].wpm, null, 'a day without practice has no WPM');
  assert.equal(summary.streak, 3);
  assert.equal(summary.active, true);
  assert.deepEqual(summary.week, { ms:300000, chars:2100, wpm:84 });
  assert.deepEqual(summary.previousWeek, { ms:60000, chars:250, wpm:50 });
});

test('a streak not yet extended today still counts until the day ends', () => {
  const data = { '2026-12-09':{ ms:1000, chars:5, runs:1 }, '2026-12-08':{ ms:1000, chars:5, runs:1 } };
  const summary = activitySummary(data, new Date(2026, 11, 10));
  assert.equal(summary.streak, 2);
  assert.equal(summary.active, false);
  assert.equal(activitySummary(data, new Date(2026, 11, 11)).streak, 0);
});

test('what follows after a pause adds time and characters to the same run', () => {
  const storage = memory(), date = new Date(2026, 11, 10, 8);
  for (let i = 0; i < 3; i++) recordActivity(storage, { ms:8000, chars:40, run:!i, date });
  recordActivity(storage, { ms:0, chars:0, date });
  assert.deepEqual(readActivity(storage), { '2026-12-10':{ ms:24000, chars:120, runs:1 } });
});
