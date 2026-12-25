// Two readers at the long table: a typing relay sentence by sentence, and an invitation to read from the same page.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { reader } from './helpers/reader.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const browsers = await Promise.all([Browser.launch(), Browser.launch()]);
try {
  const [ann, ben] = await Promise.all([reader(browsers[0], 'Ann', 'shiba'), reader(browsers[1], 'Ben', 'cat')]);
  const use = (who, id) => who.page.eval(id => document.querySelector(`[data-thing="${id}"]`).click(), id), press = (who, selector) => who.page.eval(selector => document.querySelector(selector).click(), selector);
  const type = (who, text) => who.page.send('Input.insertText', { text }), panel = who => who.page.eval(() => document.getElementById('relay').innerText);
  // People out of books change seats with the hour, so any free one will do.
  const sit = async (who, first) => {
    await use(who, 'balloon'); await who.wait(() => document.querySelector('[data-thing="ground:cafe"]'), 'the map'); if (first) assert.equal(await who.page.eval(() => [...document.querySelectorAll('.thing')].filter(node => /下一處 \d+ 分後/.test(node.textContent)).length), 1, 'the map says where people meet next');
    await use(who, 'ground:cafe'); await who.wait(() => document.querySelector('.thing.seat[data-thing^="seat:cafe"]'), 'a free seat'); await pause(first ? 0 : 1500); const id = await who.page.eval(() => { const node = document.querySelector('.thing.seat[data-thing^="seat:cafe"]'); node.click(); return node.dataset.thing; }); await who.wait(() => document.querySelector('#world-ring [data-rounds]'), 'seated'); return id;
  };
  const hers = await sit(ann, true); await sit(ben);
  // On a phone the panel of one's own seat is open from sitting down. What waits for an answer shows beside it, once, and leaves its buttons and the line to speak alone.
  const apart = async (selector, what) => {
    const { seen, asks, top, over } = await ben.page.eval(selector => {
      const nodes = [...document.querySelectorAll(selector)].filter(node => node.checkVisibility()), node = nodes.at(-1), box = node?.getBoundingClientRect(), hit = box && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2), line = (node?.closest('li') || node)?.getBoundingClientRect();
      const over = line && [...document.querySelectorAll('#world-ring :is(button,input),#talk,#carried,#nav-world,#lead,#talk-log li')].filter(other => other.checkVisibility() && !other.contains(node)).filter(other => { const at = other.getBoundingClientRect(); return at.left < line.right && line.left < at.right && at.top < line.bottom && line.top < at.bottom; }).map(other => other.outerHTML.slice(0, 80));
      return { seen:Boolean(node) && node.contains(hit) && line.left >= 0 && line.right <= innerWidth, asks:nodes.length, top:line?.bottom, over };
    }, selector);
    assert.ok(seen, `${what}: seen and in reach`); assert.equal(asks, 1, `${what}: once`); assert.deepEqual(over, [], `${what}: covers nothing`); return top;
  };
  await ben.page.setViewport({ width:375, height:667, mobile:true }); await pause(500); assert.equal(await ben.page.eval(() => document.getElementById('world-ring').hidden), false, 'his own panel is open');
  await press(ann, '#world-ring [data-rounds]'); await press(ann, '#world-ring [data-relay]'); await ben.wait(() => /Ann.*打字接力/.test(document.getElementById('lead').textContent) && !document.getElementById('lead').hidden, 'is told of the relay with the panel open'); await apart('#lead', 'the relay'); await ben.shot('r0-told-375');
  assert.ok(await ben.page.eval(() => document.querySelector('#world-ring [data-rounds]')?.checkVisibility()), 'the way to everything played together is beside it');
  await press(ann, '[data-relay-act="quit"]'); await ben.wait(() => document.getElementById('lead').hidden && document.querySelector('#world-ring [data-rounds]').checkVisibility(), 'the relay is over'); await ben.page.setViewport({ width:1440, height:900 }); await use(ann, hers);
  // Ben gets up again: on foot beside the table he is told of the game too, and one press finds him a seat and a turn.
  await press(ben, '#nav-world'); await pause(300); await ben.hold('KeyS', 250); await ben.wait(() => document.querySelector('[data-thing="self"]'), 'on foot');
  // One opens it, everyone in the place hears of it, and it starts with two.
  await press(ann, '#world-ring [data-rounds]'); await press(ann, '#world-ring [data-relay]'); await ann.wait(() => !document.getElementById('relay').hidden, 'the panel'); assert.equal(await ann.page.eval(() => document.querySelector('[data-relay-act="start"]').disabled), true, 'not alone');
  await ben.wait(() => /Ann.*打字接力/.test(document.getElementById('lead').textContent) && !document.getElementById('lead').hidden, 'is told');
  // News that comes while the button is held down does not take the press away.
  const held = await ben.page.eval(() => { const box = document.querySelector('#lead span').getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; }); for (const [type, wait] of [['mouseMoved', 0], ['mousePressed', 2600], ['mouseReleased', 0]]) { await ben.page.send('Input.dispatchMouseEvent', { type, x:held[0], y:held[1], button:type === 'mouseMoved' ? 'none' : 'left', clickCount:type === 'mouseMoved' ? 0 : 1 }); await pause(wait); }
  await ann.wait(() => document.querySelector('[data-relay-act="start"]')?.disabled === false, 'Ben is in'); await ann.shot('r1-lobby'); await press(ann, '[data-relay-act="start"]');
  const at = await ben.page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => /我/.test(node.querySelector('.tag-name')?.textContent) && node.dataset.thing.startsWith('seat:cafe')).dataset.thing);
  const pieces = (await (await fetch(`${base}api/places/cafe/sync`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:'e'.repeat(32), look:'000000', seat:null }) })).json()).relay.pieces.map(piece => piece.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‒–—―]/g, '-').replace(/…/g, '...')); assert.ok(pieces.length > 2);
  // Whose turn it is can type at once; the other sees every letter, and cannot.
  await ann.wait(() => document.activeElement.id === 'relay-text', 'it is her turn'); await type(ann, pieces[0].slice(0, 6)); await ben.wait(text => document.querySelector('.relay-typed')?.textContent === text, 'sees her type', pieces[0].slice(0, 6));
  assert.equal(await ben.page.eval(() => document.getElementById('relay-text').getAttribute('aria-disabled')), 'true'); await ben.shot('r2-watching');
  await type(ann, '#'); assert.equal(await ann.page.eval(() => document.querySelector('.relay-typed').textContent.length), 6, 'a wrong letter stays out'); await ann.shot('r3-typing');
  // Zhuyin on her turn: what to change is said and stays said, nothing is lost by it, and wherever the caret has gone typing goes on at the end.
  const compose = text => ann.page.send('Input.imeSetComposition', { text, selectionStart:text.length, selectionEnd:text.length }), turn = () => ann.page.eval(() => [document.querySelector('.relay-typed').textContent, document.getElementById('relay-text').value, /請切換成英文輸入法/.test(document.getElementById('relay-state').textContent), Boolean(document.querySelector('.relay-caret.slip'))]);
  const begun = pieces[0].slice(0, 6); for (const step of ['ㄘ', 'ㄘㄨ', '粗']) { await compose(step); assert.deepEqual(await turn(), [begun, begun + step, true, false], step); } await pause(1500); assert.equal((await turn())[2], true, 'still said after the panel is drawn again'); await ann.shot('r3-input-method');
  await type(ann, '粗'); assert.deepEqual(await turn(), [begun, begun, true, false], 'taken out once composed'); await ann.page.eval(() => document.getElementById('relay-text').setSelectionRange(0, 0));
  await type(ann, pieces[0][6]); assert.deepEqual(await turn(), [pieces[0].slice(0, 7), pieces[0].slice(0, 7), false, false], 'and on in English');
  await type(ann, pieces[0].slice(7)); await ben.wait(() => document.activeElement.id === 'relay-text', 'his turn');
  // Whoever is not on turn stays at the table whatever they type, and after a word to the others the next letter goes into the game.
  await ann.press('KeyW'); await pause(200); assert.equal(await ann.page.eval(() => document.getElementById('relay').hidden), false, 'nobody walks off by typing on');
  await ben.page.eval(() => { const field = document.getElementById('talk-text'); field.focus(); field.value = 'My turn!'; document.getElementById('talk').requestSubmit(); }); assert.equal(await ben.page.eval(() => document.activeElement.id), 'relay-text', 'back to the game after talking');
  // What is said in the middle of it does not disturb the game.
  await ann.say('Go Ben!'); await ben.wait(() => /Go Ben/.test(document.getElementById('talk-log').textContent), 'hears Ann');
  // On a phone the whole panel is on the window, above the line to speak.
  await ben.page.setViewport({ width:390, height:800, mobile:true }); await pause(800); await ben.shot('r4-phone');
  const [left, right, foot, talk] = await ben.page.eval(() => { const a = document.getElementById('relay').getBoundingClientRect(); return [a.left, a.right, a.bottom, document.getElementById('talk').getBoundingClientRect().top]; }); assert.ok(await ben.page.eval(() => [...document.querySelectorAll('#relay p')].every(node => node.getBoundingClientRect().right <= document.getElementById('relay').getBoundingClientRect().right)), 'no line runs out of the panel'); assert.ok(left >= 0 && right <= 390 && foot <= talk, `${[left, right, foot, talk]}`);
  // A keyboard that covers the foot of the window lifts both.
  await ben.page.eval(() => { Object.defineProperty(visualViewport, 'height', { configurable:true, get:() => 500 }); visualViewport.dispatchEvent(new Event('resize')); }); await pause(200);
  const over = await ben.page.eval(() => ['relay', 'talk'].map(id => document.getElementById(id).getBoundingClientRect().bottom)); assert.ok(Math.max(...over) <= 500, `above the keyboard: ${over}`); await ben.shot('r5-keyboard');
  await ben.page.eval(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); }); await ben.page.setViewport({ width:1440, height:900, mobile:false }); await pause(400);
  for (let i = 1; i < pieces.length; i++) { const who = i % 2 ? ben : ann; await who.wait(n => new RegExp(`第 ${n}／`).test(document.getElementById('relay-head').textContent) && document.getElementById('relay-text').getAttribute('aria-disabled') === 'false', `turn ${i + 1}`, i + 1); await who.page.eval(() => document.getElementById('relay-text').focus());
    // Cut off in the middle of a turn, that is said, and the sentence goes in by itself once the server is heard again.
    const cut = i === 1, network = offline => who.page.send('Network.emulateNetworkConditions', { offline, latency:0, downloadThroughput:-1, uploadThroughput:-1 });
    if (cut) { await who.page.send('Network.enable'); await network(true); } await type(who, pieces[i]);
    if (cut) { await who.wait(() => /連線中斷/.test(document.getElementById('relay-state').textContent), 'the lost connection is said'); await who.shot('r5-offline'); await network(false); await who.wait(() => /第 3／/.test(document.getElementById('relay-head').textContent) && !/連線中斷/.test(document.getElementById('relay-state').textContent), 'the turn is sent once it is back'); } }
  await Promise.all([ann, ben].map(who => who.wait(() => /一起打完/.test(document.getElementById('relay').innerText), 'the end'))); assert.match(await panel(ann), /Ben/); await ann.shot('r6-done');
  assert.ok(await ann.page.eval(() => JSON.parse(localStorage.getItem('lingtype-purse')).coins) >= 10, 'paid once'); for (const who of [ann, ben]) await press(who, '[data-relay-act="close"]');
  // An invitation opens the same book at the same page on the other side.
  await ann.wait(at => /Ben/.test(document.querySelector(`[data-thing="${at}"]`)?.textContent), 'Ben across the table', at);
  await ann.page.eval(() => document.querySelector('.thing.seat, .thing.person')?.blur()); await use(ann, hers); await press(ann, '#world-ring [data-read]'); await ann.wait(() => location.hash === '#practice' && document.getElementById('typing'), 'Ann reads'); await pause(600);
  if (await ann.page.eval(() => document.getElementById('lesson-chooser').hidden === false)) await press(ann, '#preview-start'); await press(ann, '#nav-world'); await pause(500);
  await use(ann, at); await press(ann, '#world-ring [data-together]'); await ben.wait(() => document.querySelector('[data-join]'), 'is asked'); await ben.shot('r7-invited'); await press(ben, '[data-join]');
  await ben.wait(() => location.hash === '#practice' && document.getElementById('typing'), 'reads along'); await press(ann, '#nav-world'); const place = who => who.page.eval(() => document.getElementById('reader-crumb').textContent + document.getElementById('reader-title').textContent);
  assert.equal(await place(ben), await place(ann), 'the same page'); await ben.shot('r8-together');
  // Typing in turns counted as reading, and one press asks somebody home.
  assert.ok(await ann.page.eval(() => Object.values(JSON.parse(localStorage.getItem('lingtype-activity'))).some(day => day.ms > 1000 && day.chars > 0)), 'counted for today');
  await press(ben, '#nav-world'); await pause(500); await use(ann, at); assert.match(await ann.page.eval(() => document.querySelector('#world-ring .ring-from').textContent), /1／3/, 'how far he is is told'); await press(ann, '#world-ring [data-ask-home]'); await ben.wait(() => /客廳/.test([...document.querySelectorAll('[data-join]')].at(-1)?.closest('li').textContent), 'is asked home');
  const mine = await ben.page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => node.querySelector('.tag-name')?.textContent.trim().replace(/Lv \d+$/, '') === '我').dataset.thing);
  const keyboard = height => ben.page.eval(height => { if (height) Object.defineProperty(visualViewport, 'height', { configurable:true, get:() => height }); else delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); }, height), join = '#talk-log [data-join^="' + await ben.page.eval(() => [...document.querySelectorAll('[data-join]')].at(-1).dataset.join) + '"]';
  await use(ben, mine); await ben.wait(() => document.querySelector('#world-ring [data-note]'), 'his own panel');
  for (const [width, height] of [[1024, 768], [1280, 800], [390, 844], [375, 667]]) {
    await ben.page.setViewport({ width, height, mobile:width < 700 }); await pause(500); if (width > 700) { const [right, left] = await ben.page.eval(selector => [document.querySelector(selector).closest('li').getBoundingClientRect(), document.getElementById('world-ring').getBoundingClientRect()].map((box, i) => i ? box.left : box.right), join); if (width > 1180) assert.ok(right < left, `beside the panel: ${right} ${left}`); }
    await apart(join, `asked home at ${width}`); await ben.shot(`r9-asked-${width}`); if (width < 700) { await keyboard(height - 290); await pause(200); assert.ok(await apart(join, `asked home at ${width} over the keyboard`) < height - 290); await ben.shot(`r9-asked-${width}-keyboard`); await keyboard(0); }
  }
  // A call to a relay at the same time stands clear of it, also in two lines.
  await ben.page.eval(() => { const lead = document.getElementById('lead'); lead.innerHTML = '<span>Bartholomew the Second 開了打字接力</span><span>加入 ▶</span>'; lead.hidden = false; }); await apart(join, 'with a relay to join'); await ben.shot('r9-both-375');
  // Later talk does not push an invitation out of sight on a phone, in the world or while reading; there the last one and what was said last are told.
  const told = place => ben.page.eval(place => {
    const root = document.documentElement, ring = document.getElementById('world-ring'), log = document.getElementById('talk-log'), list = log.querySelector('ol,ul') || log, kept = [root.dataset.place, ring.hidden, log.hidden, [...list.childNodes]];
    root.dataset.place = place; ring.hidden = true; log.hidden = false; const line = asks => { const node = document.createElement('li'); node.className = asks ? 'asks' : ''; node.innerHTML = `<b>Bartholomew the Second</b> <span>邀你去客廳坐坐</span>${asks ? ' <button type="button">過去坐坐</button>' : ''}`; return node; };
    const seen = [[1, 0, 0, 0], [1, 1, 0, 0, 0], [0, 0, 0, 0]].map(kinds => { list.replaceChildren(...kinds.map(line)); return [...list.children].map((node, i) => { const box = node.querySelector('button')?.getBoundingClientRect(); return node.checkVisibility() && (!box || box.left >= 0 && box.right <= innerWidth) ? i : ''; }).join(''); });
    [root.dataset.place, ring.hidden, log.hidden] = kept; list.replaceChildren(...kept[3]); return seen;
  }, place);
  assert.deepEqual([await told('world'), await told('reading')], [['0123', '01234', '123'], ['03', '14', '23']]);
  { const [x, y] = await ben.page.eval(selector => { const box = document.querySelector(selector).getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; }, join); await ben.click(x, y); } await ben.wait(() => document.querySelector('[data-thing="case"]'), 'in her living room'); await ben.shot('r9-home'); await ben.page.setViewport({ width:1440, height:900 });
  // The host follows by one press, and both are seen on arriving, without choosing a seat first.
  await ann.wait(() => document.querySelector('[data-join]') && [...document.querySelectorAll('[data-join]')].some(node => /門開著/.test(node.closest('li').textContent)), 'the way home is offered'); await ann.page.eval(() => [...document.querySelectorAll('[data-join]')].find(node => /門開著/.test(node.closest('li').textContent)).click());
  for (const [one, other] of [[ann, 'Ben'], [ben, 'Ann']]) await one.wait(name => [...document.querySelectorAll('[data-thing^="seat:parlour"]')].some(node => node.textContent.includes(name)), `sees ${other} in the living room`, other);
  // Whoever then goes is missed.
  // The browser's Back does what the button in the corner does.
  await ben.page.eval(() => history.back()); await pause(400); if (await ben.page.eval(() => Boolean(document.querySelector('[data-thing="case"]')))) await press(ben, '#nav-world'); await ann.wait(() => /離開了/.test(document.getElementById('talk-log').textContent), 'notices that he has gone');
  assert.deepEqual([...ann.page.consoleErrors, ...ben.page.consoleErrors], []); console.log('relay checks passed');
} finally { await Promise.all(browsers.map(browser => browser.close())); }
