import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presents, readCompanion, saveCompanion, validCompanion, feed, nextPresent, strokeOf, runAfter, isRunMilestone } from '../site/companion.mjs';
import { recordActivity } from '../site/activity.mjs';
import { readMood, saveMood, validMood, defaultMood } from '../site/mood.mjs';
import { renderAmbience, places } from '../site/sound.mjs';

const memory = (data = {}) => ({ data, getItem:key => data[key] ?? null, setItem(key, value) { data[key] = String(value); } });

test('a companion that arrives later starts from the practice already recorded', () => {
  const storage = memory();
  recordActivity(storage, { ms:60000, chars:450 });
  assert.equal(readCompanion(storage).chars, 450);
  saveCompanion(storage, { chars:900, worn:'scarf', goal:20 });
  assert.deepEqual(readCompanion(storage), { chars:900, worn:'scarf', goal:20 });
});

test('a damaged companion record is replaced, and one wearing a present not yet earned is refused', () => {
  assert.deepEqual(readCompanion(memory({ 'lingtype-companion':'{broken' })), { chars:0, worn:'', goal:10 });
  assert.equal(validCompanion({ chars:10, worn:'crown', goal:10 }), false);
  assert.equal(validCompanion({ chars:10, worn:'', goal:7 }), false);
});

test('typing brings presents once, and the newest is put on', () => {
  const start = { chars:0, worn:'', goal:10 };
  const first = feed(start, presents[0].at);
  assert.deepEqual(first.arrived.map(present => present.id), ['scarf']);
  assert.equal(first.companion.worn, 'scarf');
  const undressed = { ...first.companion, worn:'' };
  assert.deepEqual(feed(undressed, 5), { companion:{ ...undressed, chars:presents[0].at + 5 }, arrived:[] });
  assert.equal(feed(start, presents.at(-1).at).companion.worn, 'crown');
  assert.deepEqual(nextPresent(start), { id:'scarf', left:presents[0].at, percent:0 });
  assert.equal(nextPresent({ chars:presents.at(-1).at }), null);
});

test('each change of the text is one kind of stroke', () => {
  assert.equal(strokeOf('Hi you', '', 'H'), 'key');
  assert.equal(strokeOf('Hi you', 'Hi', 'Hi '), 'space');
  assert.equal(strokeOf('Hi you', 'H', 'Ho'), 'error');
  assert.equal(strokeOf('Hi you', 'Ho', 'H'), 'erase');
  assert.equal(strokeOf('Hi you', 'H', 'H'), 'none');
  // An earlier mistake left in place does not make later correct keys wrong.
  assert.equal(strokeOf('Hi you', 'Ho ', 'Ho y'), 'key');
});

test('a run of correct keys ends with a mistake, not with a correction', () => {
  assert.equal(['key', 'space', 'erase', 'key'].reduce(runAfter, 0), 3);
  assert.equal(runAfter(80, 'error'), 0);
  assert.deepEqual([0, 29, 30, 60, 100, 150, 300].filter(isRunMilestone), [30, 60, 100, 300]);
});

test('the chosen mood is kept, and unknown values fall back one by one', () => {
  const storage = memory();
  saveMood(storage, { ...defaultMood, scene:'train', keys:'music' });
  assert.equal(readMood(storage).scene, 'train');
  // A scene that has been retired gives way to the world; whoever read in the house was asked, and still is.
  assert.equal(readMood(memory({ 'lingtype-mood':JSON.stringify({ ...defaultMood, scene:'rain' }) })).scene, 'house');
  assert.equal(readMood(memory({ 'lingtype-mood':JSON.stringify({ ...defaultMood, scene:'house', recall:undefined }) })).recall, true);
  assert.deepEqual(readMood(memory({ 'lingtype-mood':JSON.stringify({ scene:'space', keys:'bubble', keyVolume:900 }) })), { ...defaultMood, keys:'bubble' });
  assert.equal(validMood({ scene:'train' }), false);
});

test('every place has a sound of its own that is audible, never clips and joins its own start', () => {
  let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const scene of ['train', 'rain', ...places]) {
    const loop = renderAmbience(scene, 8000, random);
    let peak = 0, power = 0;
    for (const sample of loop) { peak = Math.max(peak, Math.abs(sample)); power += sample * sample; }
    const level = Math.sqrt(power / loop.length);
    assert.ok(peak < 1, `${scene} peaks at ${peak}`);
    assert.ok(level > .01 && level < .25, `${scene} level ${level}`);
    let step = 0; for (let i = 1; i < loop.length; i++) step = Math.max(step, Math.abs(loop[i] - loop[i - 1]));
    assert.ok(Math.abs(loop[0] - loop.at(-1)) <= step, `${scene} joins`);
  }
  assert.equal(renderAmbience('paper'), null);
});
