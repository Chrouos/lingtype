import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRelay } from '../site/relay.mjs';

const nodes = {}, get = id => nodes[id] ||= { id, dataset:{}, hidden:true, value:'', setAttribute() {}, focus() {}, blur() {}, addEventListener(name, run) { this.on = run; } };
globalThis.document = { activeElement:null };
const game = (phase, more = {}) => ({ id:'g', version:1, title:'T', phase, pieces:['Hello there.', 'Good night.'], turn:phase === 'done' ? 2 : 1, typed:0, who:1, me:0, seconds:20, left:30, players:[{ id:'a', name:'A', letters:12 }, { id:'b', name:'B', letters:11 }], gone:[], ...more });
function table(context, more = {}) {
  context.mock.timers.enable({ apis:['setInterval'] }); const heard = [], relay = createRelay({ get, t:key => key, send:async () => true, reward:(id, letters) => heard.push(`paid ${letters}`), sound:name => { if (name === 'done') heard.push('sound'); }, done:() => heard.push('cheer'), away:() => heard.push('away'), lapsed:() => heard.push('lapsed'), ...more }); context.after(() => relay.paint(null, false)); return { relay, heard };
}

test('a finished game pays once, also behind another page, and is cheered when it is seen', context => {
  const { relay, heard } = table(context); relay.paint(game('play'), true); relay.paint(game('done'), false); assert.deepEqual(heard, ['paid 12']);
  relay.paint(game('done'), false); relay.paint(game('done'), true); relay.paint(game('done'), true); assert.deepEqual(heard, ['paid 12', 'sound', 'cheer']);
});
test('whoever typed nothing is not paid', context => {
  const { relay, heard } = table(context); relay.paint(game('done', { players:[{ id:'a', name:'A', letters:0 }, { id:'b', name:'B', letters:23 }] }), true); assert.deepEqual(heard, ['sound', 'cheer']);
});
test('the end is paid to whoever has just left the place', async context => {
  const { relay, heard } = table(context, { send:async () => game('done'), lapsed() {} }); relay.paint(game('play'), true); context.mock.timers.tick(700); relay.paint(null, false); await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(heard, ['paid 12']);
});
test('a lobby that is put away is told of, a game that goes on is not', context => {
  const { relay, heard } = table(context); relay.paint(game('lobby', { me:null }), true); relay.paint(null, true); assert.deepEqual(heard, [], 'not in it');
  relay.paint(game('lobby'), false); relay.paint(null, false); relay.paint(null, false); assert.deepEqual(heard, ['lapsed']); relay.paint(game('lobby'), true); relay.paint(game('play'), true); assert.deepEqual(heard, ['lapsed']);
});
test('a game that is gone in the middle is told of, not one that was finished or left', context => {
  const { relay, heard } = table(context), press = act => get('relay').on({ target:{ closest:() => ({ dataset:{ relayAct:act } }) } }), only = () => heard.filter(one => one === 'lapsed').length;
  relay.paint(game('play'), true); relay.paint(null, true); relay.paint(null, true); assert.equal(only(), 1);
  relay.paint(game('play', { id:'h' }), true); relay.paint(game('done', { id:'h' }), true); relay.paint(null, true); assert.equal(only(), 1, 'finished');
  relay.paint(game('play', { id:'i' }), true); press('quit'); relay.paint(null, true); assert.equal(only(), 1, 'left');
});
test('a lost connection is said for as long as it lasts, and what was typed is sent once it is back', async context => {
  let answer = true; const sent = [], { field, relay } = typing(context, { send:async (action, more) => { sent.push({ action, ...more }); return answer; } }), state = () => get('relay-state').innerHTML, pass = async times => { for (let i = 0; i < times; i++) { context.mock.timers.tick(700); await new Promise(resolve => setImmediate(resolve)); } };
  relay.reset(); relay.paint(game('play', { id:'cut', who:0 }), true); await pass(3); assert.equal(state(), 'relay.yours');
  answer = false; await pass(1); assert.equal(state(), 'relay.yours', 'one answer can go missing'); field.value = 'Good night.'; field.dispatchEvent(new Event('input')); await pass(3); assert.equal(state(), 'relay.lost relay.kept');
  relay.paint(game('play', { id:'cut', who:0 }), true); assert.equal(field.value, 'Good night.'); sent.length = 0; answer = true; await pass(1); assert.deepEqual(sent, [{ action:'type', turn:1, typed:11, done:true }]); assert.equal(state(), 'relay.yours');
  // A server that is just not heard from is as good as none.
  relay.paint(game('play', { id:'cut', version:2 }), true); answer = new Promise(() => {}); await pass(12); assert.equal(state(), 'relay.lost', 'nothing of one\'s own is waiting');
});
test('being out of a game is told once, though telling it paints again', context => {
  let told = 0; const out = game('play', { me:null }), { relay } = table(context, { away() { if (++told < 5) relay.paint(out, true); } }); relay.paint(game('play'), true); relay.paint(out, true); assert.equal(told, 1);
});
// The field as a browser has it: a value, a selection, and the focus.
function typing(context, more = {}) {
  const field = Object.assign(new EventTarget(), { value:'', dataset:{}, selectionStart:0, selectionEnd:0, setAttribute() {}, setSelectionRange(from, to) { this.selectionStart = from; this.selectionEnd = to; }, focus() { document.activeElement = field; }, blur() { document.activeElement = null; } });
  const had = nodes['relay-text'], talk = get('talk-text'), focus = talk.focus; nodes['relay-text'] = field; talk.focus = () => { document.activeElement = talk; }; context.after(() => { nodes['relay-text'] = had; talk.focus = focus; document.activeElement = null; });
  const { relay } = table(context, more), sounds = [], fire = (type, event = {}) => { const one = Object.assign(new Event(type, { cancelable:true }), event); field.dispatchEvent(one); return one; };
  const turn = (id, more = {}) => relay.paint(game('play', { id, who:0, turn:0, left:30, ...more }), true); turn('one');
  // What a key does: it is pressed, the text goes in where the caret is, and the field tells.
  const put = text => { const at = field.selectionStart; field.value = field.value.slice(0, at) + text + field.value.slice(field.selectionEnd); field.setSelectionRange(at + text.length, at + text.length); };
  return { relay, field, talk, turn, fire, put, compose:(value, isComposing = true) => { field.value = value; fire('input', { isComposing }); }, commit:value => { field.value = value; fire('input', { isComposing:true }); fire('compositionend'); },
    press:key => { fire('keydown', { key }); put(key); fire('input'); }, state:() => get('relay-state').innerHTML, typed:() => /relay-typed">([^<]*)/.exec(get('relay-line').innerHTML)[1], slip:() => /relay-caret slip/.test(get('relay-line').innerHTML) };
}
test('an input method on one\'s turn is told of until a letter is taken or the turn is over', context => {
  const { turn, compose, commit, press, state, typed, slip, field } = typing(context); for (const key of 'He') press(key); assert.equal(state(), 'relay.yours');
  for (const step of ['ㄘ', 'ㄘㄨ', '粗']) { compose(`He${step}`); assert.deepEqual([state(), typed(), slip()], ['hint.ime', 'He', false], step); }
  commit('He粗'); assert.deepEqual([state(), field.value, slip()], ['hint.ime', 'He', false]); turn('one', { left:9 }); assert.equal(state(), 'hint.ime · relay.left', 'beside the time that is left');
  press('x'); assert.deepEqual([state(), slip()], ['hint.ime · relay.left', true]); press('l'); assert.deepEqual([state(), typed()], ['relay.yours · relay.left', 'Hel']);
  compose('Hel산'); assert.match(state(), /hint\.ime/); turn('one', { who:1 }); assert.equal(state(), 'relay.theirs'); turn('one', { who:0 }); assert.equal(state(), 'relay.yours');
});
test('English a phone composes, and its curly quotes, are no other input method', context => {
  const { compose, commit, state, typed, turn, fire } = typing(context); fire('compositionstart'); for (const part of ['H', 'He', 'Hello']) { compose(part); assert.deepEqual([state(), typed()], ['relay.yours', part]); }
  commit('Hello'); commit('Hello there.'); assert.equal(typed(), 'Hello there.'); turn('two', { pieces:["It's café.", 'Good night.'] }); compose('It’s cafe', false); assert.deepEqual([state(), typed()], ['relay.yours', 'It&#39;s café']);
});
test('keys of an input method are not taken as commands in the relay', context => {
  const { field, talk, fire } = typing(context);
  for (const key of ['Enter', 'Escape']) for (const event of [{ isComposing:true }, { keyCode:229 }]) { assert.equal(fire('keydown', { key, ...event }).defaultPrevented, false); assert.equal(document.activeElement, field, key); }
  fire('keydown', { key:'Enter' }); assert.equal(document.activeElement, talk); field.focus(); fire('keydown', { key:'Escape' }); assert.equal(document.activeElement, null);
});
test('typing goes on at the end wherever the caret was put', context => {
  const { field, press, fire, put, typed, slip } = typing(context); for (const key of 'Hel') press(key);
  field.setSelectionRange(0, 0); press('l'); assert.deepEqual([typed(), slip()], ['Hell', false]);
  field.setSelectionRange(1, 1); fire('beforeinput'); put('o'); fire('input'); assert.equal(typed(), 'Hello', 'without a key before it');
  field.setSelectionRange(2, 2); fire('keydown', { key:'Process', keyCode:229 }); assert.equal(field.selectionStart, 5, 'before a composition begins');
  field.setSelectionRange(2, 2); fire('compositionstart'); fire('beforeinput', { isComposing:true }); fire('keydown', { key:'a', isComposing:true }); assert.equal(field.selectionStart, 2, 'not in the middle of one'); fire('compositionend');
  field.setSelectionRange(0, 5); for (const event of [{ key:'ArrowLeft' }, { key:'c', metaKey:true }]) fire('keydown', event); assert.equal(field.selectionStart, 0, 'what is selected can be copied');
});
test('whoever left a game and came back to it is told again when it breaks off or goes on without them', context => {
  const { relay, heard } = table(context), out = game('play', { me:null }), back = () => { relay.paint(game('play'), true); get('relay').on({ target:{ closest:() => ({ dataset:{ relayAct:'quit' } }) } }); relay.paint(out, true); relay.paint(game('play'), true); };
  back(); assert.deepEqual(heard, []); relay.paint(null, true); assert.deepEqual(heard, ['lapsed']); back(); relay.paint(out, true); assert.deepEqual(heard, ['lapsed', 'away']);
});
test('where translations come after the sentence, the meaning waits for it or for a press', async context => {
  const { relay } = table(context, { seen:() => 'after', meaning:async text => `m:${text}` }), line = () => get('relay-line').innerHTML;
  relay.paint(game('play', { id:'v', turn:0, who:0 }), true); await Promise.resolve(); await Promise.resolve(); relay.paint(game('play', { id:'v', turn:0, who:0 }), true);
  assert.doesNotMatch(line(), /m:Hello/); assert.match(line(), /data-relay-act="peek"/);
  get('relay').on({ target:{ closest:() => ({ dataset:{ relayAct:'peek' } }) } }); assert.match(line(), /m:Hello/);
  relay.paint(game('play', { id:'v' }), true); await Promise.resolve(); assert.match(line(), /past.*m:Hello/, 'the one just done'); assert.doesNotMatch(line(), /m:Good/);
});
