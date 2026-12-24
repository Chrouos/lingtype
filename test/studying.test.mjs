import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MOODS, TASKS, clockFace, poseOf, roundAt } from '../site/studying.mjs';
import { STATUSES } from '../site/company.mjs';
import { messages } from '../site/i18n.mjs';

const at = (minutes, seconds = 0) => roundAt(Date.UTC(2026, 11, 24, 9, minutes, seconds));
test('everyone is in the same round: twenty-five minutes at it and five of rest', () => {
  assert.deepEqual(at(0), { focus:true, left:25 * 60000 }); assert.deepEqual(at(24, 59), { focus:true, left:1000 });
  assert.deepEqual(at(25), { focus:false, left:5 * 60000 }); assert.deepEqual(at(29, 59), { focus:false, left:1000 });
  assert.deepEqual(at(30), at(0));
  assert.deepEqual([25 * 60000, 61000, 9001, 0].map(clockFace), ['25:00', '1:01', '0:10', '0:00']);
});
test('whatever somebody is at has a pose, and a name in every language', () => {
  for (const task of ['', ...TASKS]) for (const focus of [true, false]) assert.ok(STATUSES.includes(poseOf(task, focus)));
  assert.deepEqual(TASKS.map(task => poseOf(task, false)), TASKS.map(() => 'stretch'));
  for (const code of ['zh', 'ja', 'ko']) for (const key of [...TASKS.map(name => `task.${name}`), ...MOODS.map(name => `mood.${name}`)]) assert.ok(messages[code][key], `${code} ${key}`);
});
test('the server knows the same tasks and moods', async () => {
  const server = await readFile(new URL('../places.py', import.meta.url), 'utf8'), known = name => [...server.match(new RegExp(`^${name} = \\((.*)\\)$`, 'm'))[1].matchAll(/'(\w+)'/g)].map(([, word]) => word);
  assert.deepEqual(known('TASKS'), TASKS); assert.deepEqual(known('MOODS'), MOODS);
});
