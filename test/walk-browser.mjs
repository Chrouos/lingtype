// Two readers out walking: by keys and by clicking the ground, seeing each other's pets, talking, sitting down and getting up again.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { reader } from './helpers/reader.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browsers = await Promise.all([Browser.launch(), Browser.launch()]);
// Where the server says someone is, as a third person standing by would see them.
const seen = async (x = 31, z = 100) => (await (await fetch(`${base}api/places/town/sync`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:'e'.repeat(32), look:'000000', name:'Watcher', x, z }) })).json()).around;
const find = async (name, ...at) => (await seen(...at)).find(one => one.name === name);
try {
  const [ann, ben] = await Promise.all([reader(browsers[0], 'Ann', 'shiba'), reader(browsers[1], 'Ben', 'cat')]);
  // A key is enough to leave the house, and walking moves the reader.
  await ann.hold('KeyD', 200); await ben.hold('KeyD', 120); await pause(1300);
  // In the house and the garden whoever is there is seen, and nothing of the town; a few steps on the road and its places are.
  const abroad = who => who.things().then(all => all.filter(name => /^(ground:|cottage|seat:|library)/.test(name))); assert.deepEqual([await abroad(ann), await abroad(ben)], [[], []], 'at home, on foot too');
  await ann.wait(() => /Ben/.test(document.getElementById('world-things').innerText), 'sees Ben in the garden'); await ann.shot('0-home');
  // With few pictures a second a key takes one less far, so each goes on until well past the garden.
  await Promise.all([ann, ben].map(async who => { for (let i = 0; i < 15 && !((await find(who.name))?.z > 140); i++) { await who.hold('KeyS', 400); await pause(1200); } })); await Promise.all([ann, ben].map(who => who.wait(() => document.querySelector('[data-thing^="ground:"]'), 'the road and the places round it'))); await pause(1300);
  const start = await find('Ann'); assert.ok(start, 'Ann is out'); assert.deepEqual([start.place, start.seat, start.pet], ['town', null, 'shiba']);
  await ann.hold('KeyD', 900); await pause(1300); const moved = await find('Ann'); assert.ok(Math.hypot(moved.x - start.x, moved.z - start.z) > 25, `she walked: ${JSON.stringify([start.x, start.z, moved.x, moved.z])}`);
  // On a busy computer a key is held for longer and they drift apart, so Ben goes after her until he is near.
  for (let i = 0; i < 20; i++) {
    const a = await find('Ann'), b = await find('Ben'), dx = a.x - b.x, dz = a.z - b.z; if (Math.hypot(dx, dz) < 45) break;
    const across = dx * Math.cos(.52) - dz * Math.sin(.52), down = dx * Math.sin(.52) + dz * Math.cos(.52); await ben.hold(Math.abs(across) > Math.abs(down) ? across > 0 ? 'KeyD' : 'KeyA' : down > 0 ? 'KeyS' : 'KeyW', 250); await pause(1200);
  }
  await ann.wait(() => [...document.querySelectorAll('[data-thing^="walker:"]')].some(node => /Ben/.test(node.innerText)), 'sees Ben'); await ben.wait(() => [...document.querySelectorAll('[data-thing^="walker:"]')].some(node => /Ann/.test(node.innerText)), 'sees Ann');
  await ann.shot('1-street');
  // The ground can be clicked, and the way there is walked. Ann may be standing just there, and a click on her would be for her.
  const hers = await ben.page.eval(() => { const box = [...document.querySelectorAll('[data-thing^="walker:"]')].find(node => /Ann/.test(node.innerText)).getBoundingClientRect(); return box.left + box.width / 2; });
  const before = await find('Ben'); await ben.click(Math.abs(hers - 1000) < 120 ? 1240 : 1000, 560); let went = 0; for (let i = 0; i < 24 && went <= 20; i++) { await pause(500); const now = await find('Ben'); went = Math.hypot(now.x - before.x, now.z - before.z); } assert.ok(went > 20, `Ben walked to where he clicked: ${went}`); await pause(1500);
  // What is said is heard by whoever is near, and does not stay.
  await ann.say('Hello Ben'); await ann.wait(() => /Hello Ben/.test(document.querySelector('[data-thing="self"] .tag-said')?.textContent), 'her own words'); await ben.wait(() => /Hello Ben/.test(document.querySelector('[data-thing^="walker:"] .tag-said')?.textContent), 'hears Ann'); await ben.shot('2-hello');
  await ben.say('<b>Hi!</b>'); await ann.wait(() => document.querySelector('[data-thing^="walker:"] .tag-said')?.textContent === '<b>Hi!</b>', 'hears Ben, as text');
  await ann.press('KeyD'); await pause(9500); assert.equal(await ben.page.eval(() => document.querySelectorAll('.tag-said').length), 0, 'words fade');
  // The last of them stays over the head, small, and all of them are kept in the corner.
  assert.equal(await ben.page.eval(() => document.querySelector('[data-thing^="walker:"] .tag-note')?.textContent), 'Hello Ben');
  const lines = tab => ben.page.eval(tab => { document.querySelector(`[data-tab="${tab}"]`).click(); return [...document.querySelectorAll('#talk-log li:not(.past,.empty) span')].map(node => node.textContent); }, tab);
  assert.deepEqual(await lines('all'), ['Hello Ben', '<b>Hi!</b>']); await ben.shot('2b-history'); assert.deepEqual(await lines('world'), []); assert.ok(await ben.page.eval(() => document.querySelector('#talk-log .empty')), 'an empty channel says so');
  // To the whole world: the tab chose the channel. It stands in the log, and over no head.
  await ben.say('Hello <i>world</i>'); await ann.wait(() => /Hello <i>world/.test(document.querySelector('#talk-log .to-world')?.textContent), 'the world hears'); assert.equal(await ann.page.eval(() => document.querySelectorAll('.tag-said').length), 0);
  assert.deepEqual(await lines('near'), ['Hello Ben', '<b>Hi!</b>']); assert.equal(await ben.page.eval(() => document.getElementById('talk-channel').dataset.channel), 'near'); await lines('all');
  // Put away and opened again.
  await ben.page.eval(() => document.querySelector('#talk-tabs [data-past]').click()); assert.equal(await ben.page.eval(() => document.getElementById('talk-tabs').hidden), true); await ben.page.eval(() => document.querySelector('#talk-log [data-past]').click()); assert.equal(await ben.page.eval(() => document.getElementById('talk-tabs').hidden), false);
  // A greeting on the street reaches the other one.
  await ben.page.eval(() => document.querySelector('[data-thing^="walker:"]').click()); await pause(100); await ben.page.eval(() => document.querySelector('.world-ring [data-status="wave"]').click()); await ann.wait(() => /Ben/.test(document.getElementById('home-message').textContent), 'is greeted');
  // To the library on foot, onto a bench with E, and up again as the same person.
  const id = (await find('Ann')).id; await ann.wait(() => document.querySelector('[data-thing="ground:library"].sign'), 'the library says its name'); await ann.page.eval(() => document.querySelector('[data-thing="ground:library"]').click()); await ann.wait(() => document.querySelector('[data-thing^="seat:library"]'), 'led to the library'); await pause(400);
  assert.ok((await ann.things()).some(name => name.startsWith('seat:library')), 'the benches are at hand'); await ann.shot('3-library');
  await ann.page.eval(() => document.querySelector('.thing.seat[data-thing^="seat:library"]').click()); await ann.wait(() => document.querySelector('#world-ring [data-read]'), 'is seated'); await pause(1500);
  const sat = await find('Ann', -100, 0); assert.deepEqual([sat.id, sat.place, typeof sat.seat], [id, 'library', 'number']); await ann.shot('4-seated');
  await ann.page.eval(() => document.getElementById('nav-world').click()); await pause(300); await ann.hold('KeyS', 400); await pause(1200); const up = await find('Ann', -100, 0); assert.deepEqual([up.id, up.place, up.seat], [id, 'town', null]);
  // Someone out of a book answers when no reader does.
  await ann.wait(() => document.querySelector('.thing.resident'), 'somebody from a book is there'); await ann.say('Hello'); await ann.wait(() => document.querySelector('.thing.resident .tag-said'), 'an answer'); await pause(1200); assert.equal(await ann.page.eval(() => getComputedStyle(document.querySelector('.thing.resident .tag-said')).opacity), '1', 'the answer can be read'); await ann.shot('5-answer');
  // A page finished nearby is seen, and one press on the reader is a cheer for them.
  const reads = at => fetch(`${base}api/places/library/sync`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:'f'.repeat(32), look:'123456', name:'Weena', seat:9, x:-78, z:6, at, of:52, typing:true }) }).then(response => response.json());
  await reads(3); await ann.wait(() => /Weena/.test(document.getElementById('world-things').innerText), 'sees a reader'); await reads(4); await ann.wait(() => document.querySelector('.thing.done .tag-done'), 'sees the page finished'); await ann.shot('6-done');
  await ann.page.eval(() => document.querySelector('.thing.done').click()); await pause(1500); const cheered = await reads(4), by = cheered.around.find(one => one.name === 'Ann'); assert.deepEqual([by.status, by.to], ['cheer', cheered.you]);
  // A seat clicked from afar is walked to and sat on, with nothing more to press. Too far off to see the library, one is led to where the others are.
  // Where the others are can change between looking and pressing, so both are done at once, and he presses only what leads to the library.
  // A press that is taken must set him walking: one that does nothing is a fault, and is not covered up by pressing again.
  const there = () => ben.page.eval(() => Boolean(document.querySelector('.thing.seat[data-thing^="seat:library"]')));
  for (let i = 0; i < 12 && !await there(); i++) {
    const from = await find('Ben'), taken = await ben.page.eval(() => { const own = document.querySelector('[data-thing="ground:library"]'), lead = document.getElementById('lead'), it = own || (!lead.hidden && /公共圖書館/.test(lead.innerText) ? lead : null); it?.click(); return it && (own ? 'the name of the library' : 'the lead'); });
    // From his own garden the library is not in sight, so he goes on down to the road.
    if (!taken) { await ben.hold('KeyS', 400); await pause(1000); continue; }
    let to = from; for (let n = 0; n < 20 && Math.hypot(to.x - from.x, to.z - from.z) < 1 && !await there(); n++) { await pause(500); to = await find('Ben'); }
    assert.ok(Math.hypot(to.x - from.x, to.z - from.z) >= 1 || await there(), `Ben: ${taken} sets him walking`);
    // He is left to walk until he stands still.
    for (let last = from; Math.hypot(to.x - last.x, to.z - last.z) >= 1 && !await there();) { last = to; await pause(2000); to = await find('Ben'); }
  }
  await ben.wait(() => document.querySelector('.thing.seat[data-thing^="seat:library"]'), 'comes to the library too'); await pause(2500);
  await ben.page.eval(() => document.querySelector('.thing.seat[data-thing^="seat:library"]').click()); await ben.wait(() => document.querySelector('#world-ring [data-read]'), 'sits');
  // With the book open one is still spoken to, and can answer without closing it.
  await ben.page.eval(() => document.querySelector('#world-ring [data-read]').click()); await ben.wait(() => document.getElementById('typing') && !document.getElementById('talk').hidden, 'reads, with the line to speak beside the text'); await pause(1200);
  await ben.page.eval(() => document.getElementById('typing').focus()); await ben.page.send('Input.insertText', { text:'Could I' });
  await ann.say('Good book?'); await ben.wait(() => /Good book/.test(document.getElementById('talk-log').textContent), 'hears Ann over the book'); await ben.shot('7-reading');
  assert.ok(await ben.page.eval(() => document.querySelector('.beside.after')?.textContent.length > 40), 'the page goes on after the sentence');
  await ben.page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Enter', code:'Enter', windowsVirtualKeyCode:13, modifiers:8 }); assert.equal(await ben.page.eval(() => document.activeElement.id), 'talk-text');
  await ben.page.send('Input.insertText', { text:'Very!' }); await ben.page.eval(() => document.getElementById('talk').requestSubmit()); await ann.wait(() => /Very!/.test(document.getElementById('talk-log').textContent), 'hears the answer');
  assert.deepEqual(await ben.page.eval(() => [document.activeElement.id, document.getElementById('typing').value]), ['typing', 'Could I'], 'back at the same letter');
  // Enter stands for the space that is due, and is never a mistake.
  const enter = async () => { await ben.page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'Enter', code:'Enter', windowsVirtualKeyCode:13, text:'\r' }); await ben.page.send('Input.dispatchKeyEvent', { type:'keyUp', key:'Enter', code:'Enter', windowsVirtualKeyCode:13 }); await pause(150); return ben.page.eval(() => document.getElementById('typing').value); };
  assert.equal(await enter(), 'Could I '); assert.equal(await enter(), 'Could I ', 'nothing where a letter is due');
  // On a phone what is said has its own strip, and the line being typed stays above it.
  await ben.page.setViewport({ width:390, height:800, mobile:true }); await pause(900); await ben.shot('8-phone-reading');
  const [strip, caret] = await ben.page.eval(() => [innerHeight - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--strip')), document.querySelector('#article-text .cursor').getBoundingClientRect().bottom]); assert.ok(strip < 700 && caret < strip, `caret ${caret}, strip ${strip}`);
  assert.ok(await ben.page.eval(strip => document.getElementById('talk-log').getBoundingClientRect().top >= strip, strip), 'the words said stay in their strip');
  await ben.page.setViewport({ width:1440, height:900, mobile:false }); await pause(600);
  // Back at the house everything is where it was.
  await ann.page.eval(() => document.getElementById('nav-world').click()); await pause(500); assert.ok((await ann.things()).includes('shelf')); assert.equal(await find('Ann', -100, 0), undefined, 'she has gone in');
  // A Mac tells of no key let go while Command is held: she stops all the same.
  await ann.hold('KeyD', 200); await ann.key('keyDown', 'KeyD'); await pause(300); for (const type of ['keyDown', 'keyUp']) await ann.page.send('Input.dispatchKeyEvent', { type, code:'MetaLeft', key:'Meta', windowsVirtualKeyCode:91, modifiers:type === 'keyDown' ? 4 : 0 });
  await pause(1300); const stopped = await find('Ann'); await pause(1500); const later = await find('Ann'); assert.ok(Math.hypot(later.x - stopped.x, later.z - stopped.z) < 1, `she stands: ${JSON.stringify([stopped.x, stopped.z, later.x, later.z])}`); await ann.key('keyUp', 'KeyD');
  // Up from a friend's seat one is in one's own living room, where furniture may stand on that very spot.
  const { code } = await (await fetch(`${base}api/homes`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ ownerKey:'w'.repeat(40), name:'Filby', look:'000000', worn:'scarf', books:[], stats:{ chars:1, minutes:1, days:1 }, room:{ pet:'fox', chairs:'chairs', rug:'rug', wall:'wall', place:'000000', paint:'0000' } }) })).json();
  await ben.page.eval(() => { const purse = JSON.parse(localStorage.getItem('lingtype-purse')); purse.room = { ...purse.room, place:'234512' }; localStorage.setItem('lingtype-purse', JSON.stringify(purse)); });
  await ben.page.goto(`${base}?friend#home-${code}`, { settleMs:500 }); await ben.wait(() => document.querySelector('[data-thing="case"]') && !document.getElementById('talk').hidden, 'sits in the living room of a friend'); await ben.shot('9-friend');
  await ben.press('KeyW'); await ben.wait(() => document.querySelector('[data-thing="self"]'), 'on foot'); const friends = [-240, 140], spots = []; for (const code of ['KeyA', 'KeyS', 'KeyD', 'KeyW']) { await pause(1100); spots.push(await find('Ben', ...friends)); await ben.hold(code, 350); } await pause(1100); spots.push(await find('Ben', ...friends));
  assert.ok(spots.slice(1).some((one, i) => Math.hypot(one.x - spots[i].x, one.z - spots[i].z) > 6), `he can walk: ${JSON.stringify(spots.map(({ x, z }) => [x, z]))}`); await ben.shot('10-up');
  assert.deepEqual([...ann.page.consoleErrors, ...ben.page.consoleErrors], []); console.log('walk checks passed');
} finally { await Promise.all(browsers.map(browser => browser.close())); }
