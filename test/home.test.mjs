// The world without its pictures: a page made of bare nodes, a clock moved by hand, and a server that answers as told.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCompany } from '../site/company.mjs';
import { createHome } from '../site/home.mjs';
import { createNight } from '../site/night.mjs';

const YOU = 'a'.repeat(16), BOB = 'b'.repeat(16), bob = { id:BOB, seat:null, name:'Bob', look:'000000', x:10, z:10, turn:0, status:'book', to:'', note:'', place:'town' };
async function world(context, answer = () => ({}), more = {}) {
  context.mock.timers.enable({ apis:['setTimeout', 'setInterval', 'Date'], now:1.76e12 });
  const nodes = {}, kept = Object.fromEntries(['document', 'fetch', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'innerWidth', 'innerHeight'].map(name => [name, globalThis[name]])); context.after(() => Object.assign(globalThis, kept));
  const node = id => nodes[id] ||= { id, on:{}, dataset:{}, style:{ setProperty() {} }, classList:{ toggle() {}, add() {}, contains:() => false }, children:[], hidden:false, innerHTML:'', textContent:'', addEventListener(name, run) { (this.on[name] ||= []).push(run); }, querySelector:() => null, querySelectorAll:() => [], setAttribute() {}, insertAdjacentHTML() {}, replaceChildren() {}, append() {}, prepend() {}, remove() {}, focus() {}, blur() {}, getBoundingClientRect:() => ({ left:0, right:0, top:0, bottom:0 }), scrollHeight:0, scrollTop:0, clientHeight:0 };
  const page = node('document'); Object.assign(page, { documentElement:node('html'), activeElement:null, createElement:() => ({ ...node(`made${Object.keys(nodes).length}`), firstChild:node('button') }) });
  const asked = [], told = [], steered = [], doors = []; let visits = 0;
  Object.assign(globalThis, { document:page, requestAnimationFrame:() => 0, cancelAnimationFrame() {}, getComputedStyle:() => ({ opacity:1 }), innerWidth:1200, innerHeight:800, fetch:async (path, options) => {
    const body = options && JSON.parse(options.body), action = path.split('/').at(-1); asked.push({ action, path, ...body });
    const { status = 200, ...data } = answer(action, body, path) || {}; return { ok:status < 400, status, json:async () => ({ you:YOU, seat:body?.seat ?? null, people:body?.seat == null ? [] : [{ ...bob, id:YOU, seat:body.seat }], around:path.includes('/town/') ? [bob] : [], messages:[], last:1, calls:[], relay:null, places:{}, ...data }) };
  } });
  const anything = more => new Proxy(more, { get:(object, key) => key in object ? object[key] : key === 'then' ? undefined : () => {} });
  const drawn = anything({ homely:false, homelike:() => false, gliding:false, cottages:[], far:id => id === 'folk:0' ? 10 : 500, at:() => ({ x:0, z:0, turn:0, moving:false }), seatAt:() => ({ x:0, z:0, turn:0 }), top:() => [0, 0], steer:(x, y) => steered.push([x, y]), host:(room, pet, worn, open) => doors.push(open) }); for (const key of Reflect.ownKeys(more)) Object.defineProperty(drawn, key, { get:() => { const one = more[key]; return typeof one === 'function' ? one.bind(more) : one; }, configurable:true });
  const parlour = { host:null, code:'', get room() { return this.host ? this.host.code : this.code; }, goHome() { this.host = null; }, async open() { this.code = 'abcd1234'; }, async close() { this.code = ''; }, link:'', visit:async code => { visits++; parlour.host = { code, name:'Filby', books:[], stats:{} }; return true; } };
  let home; const company = createCompany({ visitor:'a'.repeat(32), name:() => 'A', look:() => '000000', carrying:() => ({}), where:() => home.where(), changed:() => home.changed() });
  home = createHome({ get:node, t:key => key, language:() => 'zh', company, parlour, atmosphere:anything({ world:async () => drawn, reading:() => false, aloud:() => false }), cast:anything({ here:() => [], look:() => '000000' }),
    acts:anything({ signed:() => [], hand:() => null, story:() => null, firstBook:() => null, owned:() => [], handCover:() => null, room:() => ({ den:'00011' }), petName:() => 'cat', hero:() => ({ name:'', look:'000000', level:1, have:0, need:100, rank:4, coins:0, days:0, minutes:0 }), trying:() => null, meaning:async () => null, announce:key => told.push(key), page() {} }) });
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
  await settle(); home.visit('world'); home.paint({ entries:[], share:0, active:false, minutes:0, due:0, books:0, title:'' });
  return { home, company, asked, told, steered, doors, settle, page, node,
    pass:async seconds => { for (let i = 0; i < seconds; i++) { context.mock.timers.tick(1000); await settle(); } }, message:() => node('home-message').textContent,
    press:id => node('world-things').on.click[0]({ target:{ closest:() => ({ dataset:{ thing:id } }) } }),
    choose:(name, value = '') => node('view-world').on.click[0]({ target:{ closest:query => query === `[data-${name}]` ? { dataset:{ [name]:value } } : null } }),
    fire:(name, event) => { for (const run of page.on[name] || []) run({ preventDefault() {}, stopPropagation() {}, target:{ closest:() => null }, ...event }); } };
}

test('a word with somebody of the town does not send a greeting for ever', async context => {
  const { home, company, settle, pass, press, choose, asked } = await world(context); home.out(); await settle();
  press(`walker:${BOB}`); choose('status', 'wave'); await settle(); assert.deepEqual([company.status, company.asking[0]], ['wave', BOB]);
  await pass(2); press('folk:0'); await pass(3); assert.equal(company.status, 'wave', 'as long as it would have been'); await pass(8);
  assert.deepEqual([company.status, ...company.asking], ['book', '', '']); await pass(5); const last = asked.findLast(one => one.action === 'sync'); assert.deepEqual([last.status, last.to], ['book', '']);
  // What the reader does for themselves goes on.
  company.feel('tea'); press('folk:0'); await pass(10); assert.equal(company.status, 'tea');
});
test('a report that was not taken is not said to be sent', async context => {
  let status = 409; const { home, company, settle, press, choose, message } = await world(context, action => action === 'report' ? { status } : null); home.out(); await settle();
  press(`walker:${BOB}`); choose('report'); await settle(); assert.equal(message(), 'person.reportFail'); assert.equal(company.hushed(BOB), true, 'put away here all the same');
  status = 200; press(`walker:${BOB}`); choose('report'); await settle(); assert.equal(message(), 'person.reported');
});
test('a guest is led out when the door is shut', async context => {
  let status = 200; const { home, company, settle, pass, message, asked } = await world(context, (action, body, path) => path.includes('/home/') ? { status } : null);
  await home.call('abcd1234'); await settle(); assert.deepEqual([company.place, company.seat], ['home', 0]);
  status = 500; await pass(9); assert.deepEqual([company.place, company.seat], ['home', 0], 'a server in trouble shuts no door');
  status = 404; await pass(5); assert.equal(company.place, null); assert.equal(message(), 'parlour.gone'); asked.length = 0; await pass(60); assert.equal(asked.filter(one => one.path.includes('/home/')).length, 0); assert.ok(asked.some(one => one.path === '/api/places'), 'on the map');
});
test('a game that waited too long is told of, one that was left is not', async context => {
  let game = null; const { home, company, settle, pass, message } = await world(context, action => ['relay', 'sync'].includes(action) ? { relay:game } : null), lobby = { id:'g', version:1, title:'T', phase:'lobby', pieces:['Hello there.', 'Good night.'], turn:0, typed:0, who:0, me:0, seconds:0, left:null, players:[{ id:YOU, name:'A', letters:0 }], gone:[] };
  await home.call('abcd1234'); await settle(); game = lobby; await pass(5); assert.equal(company.game?.id, 'g'); game = null; await pass(3); assert.equal(message(), 'relay.lapsed');
  await pass(8); game = { ...lobby, id:'h' }; await pass(5); assert.equal(company.game?.id, 'h'); home.out(); game = null; await settle(); await pass(2); assert.notEqual(message(), 'relay.lapsed');
});
test('a relay the server no longer has is told of where it was, and not to whoever went elsewhere', async context => {
  let game = null; const { home, settle, pass, message, company, node } = await world(context, action => ['relay', 'sync'].includes(action) ? { relay:game } : null), played = { id:'g', version:1, title:'T', phase:'play', pieces:['Hello there.', 'Good night.'], turn:0, typed:0, who:0, me:0, seconds:0, left:60, players:[{ id:YOU, name:'A', letters:0 }], gone:[] };
  await home.call('abcd1234'); await settle(); game = played; await pass(5); assert.equal(node('relay').hidden, false); game = null; await pass(3); assert.equal(message(), 'relay.broken'); assert.equal(node('relay').hidden, true);
  await pass(10); game = { ...played, id:'h' }; await pass(5); assert.equal(company.game?.id, 'h'); game = null; await home.call('dcba4321'); await settle(); await pass(2); assert.notEqual(message(), 'relay.broken', 'another living room');
  await pass(10); game = { ...played, id:'i' }; await pass(5); assert.equal(company.game?.id, 'i'); game = null; home.out(); await settle(); await pass(2); assert.notEqual(message(), 'relay.broken', 'up and out');
});
test('a relay that is over leaves the way to the next one open', async context => {
  let game = null; const { home, settle, pass, press, node } = await world(context, action => ['relay', 'sync'].includes(action) ? { relay:game } : null), offered = () => /data-rounds/.test(node('world-ring').innerHTML);
  const played = { id:'g', version:1, title:'T', phase:'play', pieces:['Hello there.'], turn:0, typed:0, who:0, me:0, seconds:0, left:60, players:[{ id:YOU, name:'A', letters:0 }], gone:[] };
  await home.call('abcd1234'); await settle(); game = played; await pass(5); press('seat:parlour:0'); await settle(); assert.equal(offered(), false, 'not while it is played');
  game = { ...played, version:2, phase:'done', seconds:9 }; await pass(5); press('seat:parlour:0'); await settle(); assert.equal(offered(), true, 'though the server still tells the result');
});
test('where most people are is asked again on the way, by one clock and not in the background', async context => {
  const { home, settle, pass, asked, page } = await world(context), counts = () => asked.filter(one => one.path === '/api/places').length;
  home.out(); home.visit('world'); home.out(); await settle(); const first = counts(); await pass(180); assert.equal(counts() - first, 4);
  page.hidden = true; await pass(100); assert.equal(counts() - first, 4); page.hidden = false; await pass(46); assert.equal(counts() - first, 5); home.visit('practice'); await pass(100); assert.equal(counts() - first, 5);
});
test('nobody walks on by a key whose release was not heard', async context => {
  const { home, settle, steered, fire, page } = await world(context); home.out(); await settle();
  const walk = () => { fire('keydown', { code:'KeyW', key:'w' }); assert.deepEqual(steered.at(-1), [0, 1]); }, stands = why => assert.deepEqual(steered.at(-1), [0, 0], why);
  walk(); fire('keydown', { code:'MetaLeft', key:'Meta', metaKey:true }); stands('Command pressed');
  walk(); fire('keyup', { code:'MetaLeft', key:'Meta' }); stands('Command let go'); walk(); page.hidden = true; fire('visibilitychange'); stands('out of sight'); page.hidden = false;
  walk(); fire('focusin', { target:{ closest:query => query.includes('input') ? {} : null } }); stands('a field to type in'); walk(); fire('focusin', { target:{ closest:query => query === 'dialog' ? {} : null } }); stands('a dialog'); walk(); fire('focusin'); assert.deepEqual(steered.at(-1), [0, 1], 'anything else changes nothing');
});
const IME = [{ isComposing:true }, { keyCode:229 }];
test('keys of an input method leave neither the line to speak nor the book', async context => {
  const { home, node, fire } = await world(context); let left = 0, stopped = 0, spoke = 0; Object.assign(node('talk-text'), { blur() { left++; }, focus() { spoke++; } });
  const escape = event => { for (const run of node('talk-text').on.keydown) run({ key:'Escape', target:node('talk-text'), stopPropagation() { stopped++; }, ...event }); };
  for (const event of IME) escape(event); assert.deepEqual([left, stopped], [0, 0]); escape({}); assert.deepEqual([left, stopped], [1, 1]);
  home.visit('practice'); node('talk').hidden = false; const answer = event => fire('keydown', { key:'Enter', shiftKey:true, target:{ id:'typing', closest:() => true }, ...event }); for (const event of IME) answer(event); assert.equal(spoke, 0); answer({}); assert.equal(spoke, 1);
});
test('a line said after somebody with an input method on tells what to change', async context => {
  const { home, node, settle, press } = await world(context, action => action === 'sync' ? { around:[{ ...bob, line:'Hello there.' }] } : null); home.out(); await settle(); press(`walker:${BOB}`);
  const parts = { b:{}, span:{}, '[role=status]':{ textContent:'' } }, form = { querySelector:name => parts[name], classList:{ toggle(name, on) { form.slip = on; } } }, field = { id:'echo-text', value:'', closest:() => form };
  const tell = (type, value, isComposing = false) => { field.value = value; for (const run of node('view-world').on[type]) run({ target:field, isComposing }); return [parts.b.textContent, field.value, parts['[role=status]'].textContent, form.slip]; };
  assert.deepEqual(tell('input', 'hel'), ['Hel', 'hel', '', false]); for (const step of ['helㄘ', 'hel粗']) assert.deepEqual(tell('input', step, true), ['Hel', step, 'hint.ime', false]);
  assert.deepEqual(tell('compositionend', 'hel粗'), ['Hel', 'hel', 'hint.ime', false]); assert.deepEqual(tell('input', 'hell', true), ['Hell', 'hell', '', false], 'English as a phone composes it');
  tell('input', 'hello there'); assert.equal(node('world-ring').hidden, true, 'said to the end');
});
// ---- the questions of a night
function night(context) {
  const kept = globalThis.document, nodes = {}, made = id => Object.assign(new EventTarget(), { id, value:'', textContent:'', innerHTML:'', placeholder:'', hidden:false, open:false, dataset:{}, style:{}, focus() {}, select() {}, append() {}, prepend() {}, querySelector:() => made(''), querySelectorAll:() => [], showModal() { this.open = true; }, close() { this.open = false; this.dispatchEvent(new Event('close')); } }), get = id => nodes[id] ||= made(id); let clock = 1000; context.mock.method(performance, 'now', () => clock); context.after(() => { globalThis.document = kept; });
  const kinds = [], one = createNight({ get, t:key => key, atmosphere:{ house:() => null, chime() {}, asks:() => true }, lesson:() => null, notebook:() => [], language:() => 'zh', meaning:word => word, explain:async () => {}, translation:async () => '', keep:(item, how) => kinds.push([item.word, how]), ready:() => true });
  const answer = get('recall-answer'), fire = (node, type, event = {}) => { const sent = Object.assign(new Event(type, { cancelable:true }), event); get(node).dispatchEvent(sent); return sent; };
  return { one, get, answer, fire, kinds, later:ms => { clock += ms; }, note:() => get('recall-note').textContent, input:(value, isComposing = false) => { answer.value = value; fire('recall-answer', 'input', { isComposing }); } };
}
test('an answer in another alphabet is no wrong answer', async context => {
  const { one, answer, fire, kinds, note, input, later } = night(context); one.round([{ word:'paradox', sentences:[] }, { word:'lantern', sentences:[] }]); later(500);
  for (const step of ['paㄘ', 'pa粗']) { input(step, true); assert.deepEqual([note(), answer.value], ['hint.ime', step]); } fire('recall-answer', 'compositionend'); assert.deepEqual([note(), answer.value], ['hint.ime', 'pa']);
  input('par'); assert.equal(note(), ''); input('산', true); fire('recall-form', 'submit'); assert.deepEqual([note(), answer.value, kinds], ['hint.ime', '', []], 'sent before it was whole');
  // English composed by a phone counts as soon as the word is whole.
  input('paradox', true); assert.deepEqual([note(), kinds], ['', []]); fire('recall-answer', 'compositionend'); assert.deepEqual(kinds, [['paradox', 'alone']]);
});
test('keys of an input method neither ask for a hint nor leave the question', context => {
  const { one, get, fire, later, input } = night(context), kind = () => get('recall-dialog').dataset.kind; one.round([{ word:'paradox', sentences:[] }]); later(500);
  for (const event of IME) { input('ㄘ', true); assert.equal(fire('recall-answer', 'keydown', { key:'Tab', ...event }).defaultPrevented, false); assert.equal(get('recall-answer').value, 'ㄘ'); fire('recall-answer', 'keydown', { key:'Escape', ...event }); fire('recall-dialog', 'cancel'); assert.equal(kind(), 'round'); later(500); }
  assert.equal(fire('recall-answer', 'keydown', { key:'Tab' }).defaultPrevented, true); fire('recall-dialog', 'cancel'); assert.equal(kind(), 'end');
});
test('the door in the living room is drawn as it is, for the host and for a guest', async context => {
  const { home, settle, choose, press, doors } = await world(context), last = () => doors.at(-1); assert.equal(last(), false, 'never opened');
  press('balloon'); await settle(); press('ground:parlour'); await settle(); assert.equal(last(), false);
  choose('invite'); await settle(); assert.equal(last(), true); choose('shut'); await settle(); assert.equal(last(), false);
  await home.call('wxyz1234'); await settle(); assert.equal(last(), true, 'whoever is let in finds it open');
});

test('only what one does oneself is shown as on or off', async context => {
  const { home, company, settle, press, node } = await world(context); home.out(); await settle();
  press(`walker:${BOB}`); await settle(); const acts = () => node('world-ring').innerHTML; assert.match(acts(), /data-status="wave"/); assert.doesNotMatch(acts(), /aria-pressed/);
  company.feel('tea'); press('self'); await settle(); assert.match(acts(), /data-status="tea" aria-pressed="true"/); assert.match(acts(), /data-status="[a-z]+" aria-pressed="false"/); assert.doesNotMatch(acts(), /="(?:undefined|null|NaN)"/);
});
test('an invitation home stays through later talk, and goes once the door is shut', async context => {
  let shut = false; const { home, company, settle, pass, asked } = await world(context, (action, body, path) => path.startsWith('/api/homes/') && shut ? { status:404 } : {}); home.out(); await settle();
  const code = 'abcd1234', offered = () => company.history().some(line => line.join === `home:${code}`), looked = () => asked.filter(one => one.path === `/api/homes/${code}`).length;
  company.mention(BOB, '', 'Come in', false, `home:${code}`); for (let i = 0; i < 6; i++) company.mention(BOB, 'Bob', `line ${i}`); home.heard(); await pass(15);
  assert.equal(looked(), 1, 'looked after although six lines came later'); assert.equal(offered(), true); shut = true; await pass(15); assert.equal(offered(), false);
  const before = looked(); await pass(20); assert.equal(looked(), before, 'nobody goes on asking');
});

test('a book begun on foot in the garden is read in the chair of the house, however often, and one begun further off right there', async context => {
  const went = [], where = { hearth:true, get homely() { return went.at(-1) === 'town' && this.hearth; }, go:name => { went.push(name); } }, { home, settle } = await world(context, undefined, where);
  await settle(); home.visit('world'); home.out(); await settle(); assert.equal(went.at(-1), 'town');
  for (let i = 0; i < 3; i++) { home.visit('practice'); home.tell('walk.out'); for (let k = 0; k < 3; k++) { home.changed(); home.moved(); assert.equal(went.at(-1), 'home'); } home.visit('world'); await settle(); assert.equal(went.at(-1), 'town'); }
  where.hearth = false; home.visit('practice'); home.moved(); assert.equal(went.at(-1), 'town'); home.moved(); assert.equal(went.at(-1), 'town');
});
