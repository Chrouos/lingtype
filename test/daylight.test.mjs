import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, daylight, under } from '../site/daylight.mjs';

test('most of an hour is day, and every hour has a night', () => {
  const all = Array.from({ length:360 }, (_, i) => daylight(7 * DAY + i * 10000)); const share = name => all.filter(one => one.name === name).length / 360;
  assert.ok(share('day') > .6); assert.ok(share('night') > .1); for (const name of ['dawn', 'dusk']) assert.ok(share(name) > .05);
  assert.equal(daylight(DAY * 3).day, 1); assert.equal(daylight(DAY * 3 + 50 * 60000).day, 0);
});
test('the light never jumps, not even on the hour', () => {
  for (let i = 0; i < 3600; i++) { const a = daylight(DAY * 5 + i * 1000), b = daylight(DAY * 5 + i * 1000 + 1000); assert.ok(Math.abs(a.day - b.day) < .01, `${i}`); assert.ok(a.gold >= 0 && a.gold <= 1); }
});
test('fireflies and shooting stars wait for the dark', () => {
  assert.equal(under('fireflies', 1), 'clear'); assert.equal(under('meteors', 0), 'meteors'); assert.equal(under('rain', 1), 'rain');
});
