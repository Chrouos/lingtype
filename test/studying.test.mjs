import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MOODS, TASKS, clockFace, didRound, poseOf, roundAt } from '../site/studying.mjs';
import { STATUSES } from '../site/company.mjs';
import { createPurse } from '../site/purse.mjs';
import { messages } from '../site/i18n.mjs';

const at = (minutes, seconds = 0) => { const { focus, left } = roundAt(Date.UTC(2026, 11, 24, 9, minutes, seconds)); return { focus, left }; };
test('everyone is in the same round: twenty-five minutes at it and five of rest', () => {
  assert.deepEqual(at(0), { focus:true, left:25 * 60000 }); assert.deepEqual(at(24, 59), { focus:true, left:1000 });
  assert.deepEqual(at(25), { focus:false, left:5 * 60000 }); assert.deepEqual(at(29, 59), { focus:false, left:1000 });
  assert.deepEqual(at(30), at(0));
  assert.deepEqual([25 * 60000, 61000, 9001, 0].map(clockFace), ['25:00', '1:01', '0:10', '0:00']);
});
test('a round counts for whoever was at it for twenty minutes, four times a day', () => {
  assert.deepEqual([null, 0, 1].map(since => didRound(since, 20 * 60000)), [false, true, false]);
  const [one, next] = [29, 30].map(minutes => roundAt(Date.UTC(2026, 11, 24, 9, minutes)).round); assert.equal(next, one + 1);
  const purse = createPurse({ storage:null, today:() => '2026-12-24' });
  assert.deepEqual([1, 1, 2, 3, 4, 5].map(round => purse.reward('focus', String(round))), [5, 0, 5, 5, 5, 0]);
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
