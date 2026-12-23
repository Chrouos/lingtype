import assert from 'node:assert/strict';
import test from 'node:test';
import { residents } from '../site/moment.mjs';
import { faceHtml } from '../site/faces.mjs';
import { createDuel, echo, folk, readSigned, sign, signaturesHtml, validSigned } from '../site/village.mjs';
import { bestVoice, createVoice } from '../site/voice.mjs';
import { recordPractice } from '../site/notebook.mjs';

const memory = () => { const held = {}; return { getItem:key => held[key] ?? null, setItem(key, value) { held[key] = value; } }; };

test('every townsperson speaks plain typeable English, explained in three languages', () => {
  assert.equal(folk.length, 5);
  for (const { name, lines } of folk) { assert.equal(name.length, 3); assert.ok(lines.length > 2); for (const [line, means] of lines) { assert.match(line, /^[ -~]+$/); assert.equal(means.filter(Boolean).length, 3, line); } }
});
test('a line is said after someone without minding capitals, commas or curly quotes', () => {
  assert.deepEqual(echo('Curiouser and curiouser!', 'curi'), { at:4, wrong:false, done:false });
  assert.equal(echo('Curiouser and curiouser!', 'curious and').wrong, true);
  assert.equal(echo('Curiouser and curiouser!', 'curiouser and curiouser').done, true);
  assert.equal(echo('Don’t you think so, sir?', 'dont you think so sir').done, true);
  assert.equal(echo('There I object', '').done, false); assert.equal(echo('There I object', 'there i objects').done, false);
  for (const { line } of residents) assert.equal(echo(line, line).done, true, line);
});
test('everyone signs once, and only those who are in a book', () => {
  const storage = memory(); assert.equal(sign(storage, 'alice'), true); assert.equal(sign(storage, 'alice'), false); assert.equal(sign(storage, 'nobody'), false);
  assert.deepEqual(readSigned(storage), ['alice']); assert.equal(validSigned(['alice', 'alice']), false); assert.equal(validSigned(['x']), false);
  const html = signaturesHtml({ signed:['alice'], face:faceHtml, t:key => key, index:0 }); assert.equal(html.split('class="signed"').length, 2); assert.match(html, /愛麗絲/); assert.ok(!html.includes('福爾摩斯'));
  for (const { look } of residents) assert.ok(!faceHtml(look).includes('undefined'), look);
});
test('a relay with somebody out of a book goes back and forth to the end', () => {
  let clock = 0; const pieces = ['One more page.', 'And then to bed.', 'Good night, all.'], duel = createDuel({ title:'T', pieces, me:{ id:'me', name:'Me' }, other:{ id:'alice', name:'Alice' }, now:() => clock });
  duel.tick(); assert.equal(duel.state().who, 0); duel.type(1, 3, true); assert.equal(duel.state().turn, 0, 'only the sentence that is due');
  clock = 5000; duel.type(0, pieces[0].length, true); assert.equal(duel.state().who, 1); duel.type(1, 5, true); assert.equal(duel.state().turn, 1, 'not out of turn');
  clock = 7000; duel.tick(); assert.ok(duel.state().typed > 0 && duel.state().typed < pieces[1].length); clock = 20000; duel.tick(); assert.equal(duel.state().who, 0);
  duel.type(2, pieces[2].length, true); const end = duel.state(); assert.deepEqual([end.phase, end.seconds, end.players.map(one => one.letters)], ['done', 20, [pieces[0].length + pieces[2].length, pieces[1].length]]);
});
test('English is read aloud only by a voice of the device itself', () => {
  assert.equal(bestVoice([{ name:'Far', lang:'en-US', localService:false }, { name:'Mei', lang:'zh-TW', localService:true }]), null);
  assert.equal(bestVoice([{ name:'Bells', lang:'en-US', localService:true }, { name:'Samantha', lang:'en-US', localService:true }]).name, 'Samantha');
  const said = [], speech = { getVoices:() => [{ name:'Samantha', lang:'en-US', localService:true }], cancel() {}, speak:words => said.push(words.text) };
  let told = null; const voice = createVoice(speech, class { constructor(text) { this.text = text; } }, ready => { told = ready; }); assert.equal(told, true); assert.equal(voice.say('Good\n evening'), true); assert.deepEqual(said, ['Good evening']);
  assert.equal(createVoice(undefined, undefined).ready(), false);
});
test('a slip while typing does not take back a word that was remembered', () => {
  const now = Date.UTC(2026, 0, 1), word = { word:'harbour', sentences:[], translations:{}, seen:3, missed:0, recalled:2, reviewIntervalDays:14, reviewDue:now + 14 * 86400000 };
  const next = recordPractice([{ ...word, practiced:1 }], new Set(['harbour']), new Set(['harbour']), now)[0]; assert.equal(next.missed, 1); assert.equal(next.reviewIntervalDays, 14); assert.equal(next.reviewDue, word.reviewDue);
});
