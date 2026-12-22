import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createParlour } from '../site/parlour.mjs';

const memory = () => { const kept = {}; return { getItem:key => kept[key] ?? null, setItem(key, value) { kept[key] = value; } }; };
const answer = (body, ok = true) => ({ ok, json:async () => body });

test('a room is opened, found again after a reload, and closed with the same key', async () => {
  const storage = memory(), sent = [], fetch = async (path, { body }) => { sent.push([path, JSON.parse(body)]); return answer({ code:'abcd1234' }); };
  const parlour = createParlour({ storage, describe:() => ({ name:'Ann' }), fetch }); assert.equal(parlour.room, '');
  await parlour.open(); assert.equal(parlour.room, 'abcd1234');
  const again = createParlour({ storage, describe:() => ({}), fetch }); assert.equal(again.code, 'abcd1234');
  await again.close(); assert.equal(again.code, ''); assert.equal(sent[1][0], '/api/homes/close'); assert.equal(sent[1][1].ownerKey, sent[0][1].ownerKey); assert.equal(sent[0][1].name, 'Ann');
});
test('the key outlives an answer that never came', async () => {
  const storage = memory(), keys = []; let fail = true;
  const fetch = async (path, { body }) => { keys.push(JSON.parse(body).ownerKey); if (fail) throw new Error('offline'); return answer({ code:'abcd1234' }); };
  await assert.rejects(createParlour({ storage, describe:() => ({}), fetch }).open()); fail = false;
  await createParlour({ storage, describe:() => ({}), fetch }).open(); assert.equal(keys[0], keys[1]);
});
test('a friend is visited until the reader goes home; a closed room is not entered', async () => {
  const parlour = createParlour({ storage:memory(), describe:() => ({}), fetch:async path => path.endsWith('friend01') ? answer({ code:'friend01', name:'Bo', books:[] }) : answer({}, false) });
  assert.equal(await parlour.visit('nobody00'), false); assert.equal(parlour.host, null);
  assert.equal(await parlour.visit('friend01'), true); assert.equal(parlour.room, 'friend01'); parlour.goHome(); assert.equal(parlour.room, '');
});
