// Every panel, menu, window and page there is, in low and in narrow windows and in the language with the longest words:
// whatever can be pressed or filled in can be brought into the window and is not under something else, there is a way out, and nothing slides sideways.
//   REACH_ONLY=clock,menu  only the panels with that in their name;  REACH_SHOTS=folder  a picture of each
// Not here: a character somebody else has made (the panel of a reader with fewer buttons), what can be done at a table with two (together-table-browser),
// a word asked over the text between two chapters (meet-browser),
// the piece a pawn becomes, a cover or a book being uploaded, and windows an error is told in (dialogs-browser fills each with a page of text).
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';
import { guest } from './helpers/table.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', shots = process.env.REACH_SHOTS, only = process.env.REACH_ONLY?.split(','), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const SIZES = [[667, 375, true], [844, 390, true], [375, 667, true], [1280, 500, false]], found = [], seen = new Set();

// Runs in the page. `outs` are the ways to close it, of which one has to be there; what is hidden on purpose and what cannot be used is left out.
async function look(roots, outs) {
  const bad = [], shown = node => node.checkVisibility({ opacityProperty:true, visibilityProperty:true }), name = node => `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''} "${(node.getAttribute('aria-label') || node.textContent || node.name || '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
  // Kept for the keyboard and for screen readers only: folded into a box of a pixel.
  const tucked = node => { for (let up = node; up; up = up.parentElement) if (up.offsetWidth < 3 && up.offsetHeight < 3 && getComputedStyle(up).overflow !== 'visible') return true; return false; };
  document.activeElement?.blur?.(); for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  for (const one of document.getAnimations()) try { one.finish(); } catch { /* goes on for ever */ }
  const boxes = roots.flatMap(root => [...document.querySelectorAll(root)]).filter(shown); if (!boxes.length) return { bad:['is not open'], n:0 };
  const all = [...new Set([...boxes, ...outs.flatMap(out => [...document.querySelectorAll(out)])].flatMap(box => [box, ...box.querySelectorAll('*')]))]
    .filter(node => node.matches('button,a[href],input,select,textarea,summary') && shown(node) && !node.disabled && !node.closest('[inert]') && !node.matches('.sr-only,.skip-link') && !tucked(node) && node.getClientRects().length);
  const reached = new Set();
  for (const node of all) {
    // A label wrapped round a hidden or small field is what is pressed.
    const at = node.matches('input[type=file],input[type=radio],input[type=checkbox]') && node.closest('label') || node;
    // What stands still while the rest scrolls may lie over it in one position and not in another.
    let where = '';
    for (const block of ['center', 'start', 'end']) {
      at.scrollIntoView({ block, inline:'center', behavior:'instant' });
      // The script can move what a reader cannot: a box that does not scroll by hand is put back.
      for (let up = at.parentElement; up; up = up.parentElement) { const { overflowX, overflowY } = getComputedStyle(up); if (/hidden|clip/.test(overflowY) && up !== document.documentElement && up !== document.body) up.scrollTop = 0; if (/hidden|clip/.test(overflowX) && up !== document.documentElement && up !== document.body) up.scrollLeft = 0; }
      const box = [...at.getClientRects()].sort((a, b) => b.width * b.height - a.width * a.height)[0], x = box.left + box.width / 2, y = box.top + box.height / 2, hit = document.elementFromPoint(x, y);
    if (hit && (at.contains(hit) || hit.closest('label')?.contains(at))) { reached.add(node); break; }
      where ||= (`${name(at)} ${x < 0 || x > innerWidth || y < 0 || y > innerHeight ? `is out of the window at ${Math.round(x)},${Math.round(y)}` : `at ${Math.round(x)},${Math.round(y)} is under ${hit ? `${hit.tagName.toLowerCase()}${hit.id ? `#${hit.id}` : `.${hit.className}`}` : 'nothing'}`}`);
    }
    if (!reached.has(node)) bad.push(where);
  }
  if (outs.length && !outs.some(out => [...document.querySelectorAll(out)].some(node => reached.has(node)))) bad.push(`cannot be closed by ${outs}`);
  const page = document.scrollingElement; if (page.scrollWidth > innerWidth + 1) bad.push(`the page slides sideways: ${page.scrollWidth}`);
  for (const box of boxes) {
    const { left, right, top, bottom } = box.getBoundingClientRect(), fixed = getComputedStyle(box).position === 'fixed';
    // A window over the page begins and ends in sight: its first line is not under the head of the page either.
    if (fixed && (top < -1 || bottom > innerHeight + 1)) bad.push(`stands ${Math.round(top)} to ${Math.round(bottom)} down`);
    if (fixed && getComputedStyle(box).pointerEvents !== 'none') for (const x of [left + 24, right - 24]) { const hit = document.elementFromPoint(x, top + 6); if (hit && !box.contains(hit)) bad.push(`its head is under ${hit.id ? `#${hit.id}` : hit.tagName.toLowerCase()}`); }
    if (left < -1 || right > innerWidth + 1) bad.push(`stands ${Math.round(left)} to ${Math.round(right)} across`); if (box.scrollWidth > box.clientWidth + 1 && box.clientWidth && getComputedStyle(box).overflowX !== 'visible') bad.push(`slides sideways by ${box.scrollWidth - box.clientWidth}`);
  }
  return { bad, n:all.length };
}

const browser = await Browser.launch();
try {
  const books = (await (await fetch(`${base}api/workbooks?q=Wizard`)).json()).books, oz = books.find(book => /Oz/.test(book.title)).id, post = (path, body) => fetch(`${base}api/${path}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }).then(response => response.json());
  const read = { taken:{ section:'16', at:12, read:{ 16:Array.from({ length:12 }, (_, i) => i) } } }, note = (word, meaning, more = {}) => ({ word, translations:{ ja:meaning }, sentences:[{ text:`The ${word} was there before the storm came.`, source:'The Wonderful Wizard of Oz' }], added:1, practiced:0, missed:0, ...more });
  const store = { 'lingtype-notebook':JSON.stringify([note('farmer', '農家'), note('prairie', '大草原'), note('cellar', '地下室'), note('cyclone', '竜巻'), note('kitten', '子猫'), note('chimney', '煙突')]), 'lingtype-purse':JSON.stringify({ coins:900, rest:0, owned:['shiba'], paid:[], pet:'cat', room:{ chairs:'chairs', rug:'rug', wall:'wall' } }) };
  const me = await guest(browser, 'Ann', { book:oz, read, language:'ja', seat:null, store }), { page, press, use, wait } = me, wide = () => page.setViewport({ width:1280, height:800 });
  const has = (selector, what = selector) => wait(selector => [...document.querySelectorAll(selector)].some(node => node.checkVisibility()), what, selector), is = selector => page.eval(selector => Boolean([...document.querySelectorAll(selector)].some(node => node.checkVisibility())), selector);
  // Looks at what is open in every size, and closes it with a press.
  async function panel(name, roots, outs = [], leave = outs[0], sizes = SIZES) {
    if (!only || only.some(part => name.includes(part))) {
      seen.add(name);
      for (const [width, height, mobile] of sizes) {
        await page.setViewport({ width, height, mobile }); if (shots) await pause(200); if (shots) await page.screenshot({ path:`${shots}/${name.replace(/\W+/g, '-')}-${width}.png` });
        const { bad } = await page.eval(look, [roots].flat(), outs); found.push(...bad.map(one => `${name} at ${width}x${height}: ${one}`));
      }
    }
    await wide(); await pause(60);
    if (!leave) return; assert.ok(await is(leave), `${name}: ${leave}`); await press(leave);
    await wait(root => ![...document.querySelectorAll(root)].some(node => node.checkVisibility()), `${name} is closed by ${leave}`, [roots].flat()[0]);
  }
  const ring = (name, leave = '#world-ring [data-away]') => panel(name, beside, ['#world-ring [data-away]'], leave), beside = ['#world-ring', '#purse', '#language', '#talk']; // It leaves the head of the page and the line to speak alone.
  await wide();

  // ---- at the house
  await panel('yard', ['.bar', '#sound-toggle', '#tables-call', '#talk']);
  await press('#plate'); await has('#world-ring'); await ring('ring: hero');
  await press('#carried'); await has('#world-ring'); await panel('ring: carried', '#world-ring', ['#carried']);
  await use('me'); await has('#wardrobe'); await panel('wardrobe', '#wardrobe', ['#nav-world'], ''); await press('[data-cast-add]'); await press('[data-cast-add]'); await panel('wardrobe: a character', '#wardrobe', ['#nav-world'], '#nav-world');
  await pause(300); await use('room'); await has('#world-ring [data-doing]'); for (const part of ['wall', 'furniture', 'place']) { await press(`[data-doing="${part}"]`); await ring(`ring: room ${part}`, ''); } await press('[data-away]');
  for (const [name, view] of [['cat', 'cat'], ['shop', 'shop'], ['shelf', 'shelf'], ['notebook', 'notebook'], ['history', 'history'], ['public', 'public']]) {
    await page.eval(id => document.getElementById(id).click(), `nav-${view}`); await has(`#view-${name}`); await pause(name === 'public' ? 700 : 150);
    if (name === 'public') await page.eval(() => { for (const node of document.querySelectorAll('#view-public details')) node.open = true; });
    if (name === 'shop') for (const counter of ['clothes', 'furniture']) { await press(`[data-counter="${counter}"]`); await panel(`page: shop ${counter}`, '#view-shop', ['#nav-world'], ''); }
    else await panel(`page: ${name}`, `#view-${name}`, ['#nav-world'], '');
    if (name === 'shelf') { await press('#shelf-import'); await has('#view-import'); await panel('page: import', '#view-import', ['#nav-world']); }
    if (name === 'notebook') { await press('[data-remove-note]'); await has('#ask-dialog'); await panel('dialog: ask', '#ask-dialog', ['#ask-no']); }
    if (name === 'public') {
      await press('#public-share'); await has('#share-dialog'); await panel('dialog: share', '#share-dialog', ['#public-share-close'], ''); await page.eval(() => document.querySelector('[name="share-source"][value="shelf"]').click()); await panel('dialog: share from the shelf', '#share-dialog', ['#public-share-close']);
      await page.eval(id => { location.hash = `book-${id}`; }, oz); await has('#public-detail'); await has('#public-comment-form'); await panel('page: a library book', '#public-detail', ['#nav-world']);
    }
    await page.eval(() => { const node = document.getElementById('nav-world'); if (!node.hidden) node.click(); }); await pause(200);
  }
  await page.eval(() => document.querySelector('#nav-shelf').click()); await has('[data-word-check]'); await press('#shelf-check [data-word-check]'); await has('#word-check'); await panel('dialog: how many words', '#word-check', ['#check-foot button:last-child']); await press('#nav-world');
  // The games of the board.
  await pause(200); await use('games'); await has('#tables-dialog'); await panel('boards: list', '#tables-dialog', ['#tables-dialog [data-close]'], ''); await press('[data-open="false"]'); await has('.tables-wait'); await panel('boards: waiting', '#tables-dialog', ['#tables-dialog [data-close]'], ''); await press('[data-go="list"]');
  for (const kind of await page.eval(() => [...document.querySelectorAll('[data-pick]')].map(node => node.dataset.pick))) {
    await has(`[data-pick="${kind}"]`); await press(`[data-pick="${kind}"]`); await press('[data-rival]'); await pause(200); if (await is('#ask-dialog')) await press('#ask-yes'); await has('.tables-board'); await page.eval(() => { for (const node of document.querySelectorAll('.tables-words')) node.open = true; }); await panel(`boards: ${kind}`, '#tables-dialog', ['#tables-dialog [data-close]'], '');
    await press('[data-resign]'); await pause(100); await press('#ask-yes'); await pause(150); if (!await is('[data-pick]')) await press('[data-go="list"]');
  }
  // One with somebody else, who gives up: what is said across the board, and the end.
  await press('[data-open="false"]'); await has('.tables-wait'); const code = (await page.eval(() => fetch('/api/tables/list', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ visitor:localStorage.getItem('lingtype-visitor') }) }).then(answer => answer.json()))).mine[0].code, other = '9'.repeat(32), { version } = await post('tables/join', { visitor:other, code, name:'A rather long name 9' });
  await has('.tables-board'); await page.eval(() => { for (const node of document.querySelectorAll('.tables-words')) node.open = true; }); await panel('boards: with somebody', '#tables-dialog', ['#tables-dialog [data-close]'], ''); await post('tables/resign', { visitor:other, code, version }); await has('#tables-dialog [data-act="rematch"]'); await panel('boards: the end', '#tables-dialog', ['#tables-dialog [data-close]']);

  // ---- in a place with others
  const friend = (seat, more = {}) => ({ level:7, visitor:String(seat).repeat(32), room:'', seat, name:`A rather long name ${seat}`, look:'124103', task:'draw', mood:'happy', note:'a cat with a hat, and a dog that looks at it', x:308, z:-117, after:0, ...more }), crowd = [1, 2, 3, 4, 5], come = (where, seats = crowd) => Promise.all(seats.map(seat => post(`places/${where}/sync`, friend(seat, seat === 2 ? { task:'', at:3, of:40, title:'The Wonderful Wizard of Oz', bookId:oz } : {}))));
  const mine = () => page.eval(() => [...document.querySelectorAll('.thing.person')].find(node => /自分|わたし|私|あなた/.test(node.querySelector('.tag-name')?.textContent)).dataset.thing);
  const travel = async place => { await page.eval(() => { const node = document.getElementById('nav-world'); if (!node.hidden) node.click(); }); await pause(250); if (!await is('[data-thing="balloon"]')) { await page.eval(() => document.getElementById('nav-world').click()); await pause(250); } await use('balloon'); await has(`[data-thing="ground:${place}"]`); };
  await come('classroom'); await use('balloon'); await wait(() => document.querySelector('[data-thing="ground:classroom"]'), 'the map'); await page.setViewport({ width:667, height:375, mobile:true }); await pause(300); await panel('map', ['.bar', '#map-list', '#sound-toggle'], ['#nav-world'], ''); await use('ground:classroom');
  await wait(() => document.querySelector('.thing.seat[data-thing^="seat:classroom"]') && document.querySelector('[data-thing="seat:classroom:1"].person'), 'the classroom'); await pause(800); await page.eval(() => document.querySelector('.thing.seat').click()); await has('#world-ring [data-task]');
  await ring('ring: myself on a seat, what I do', ''); await press('[data-fold="acts"] summary'); await has('#world-ring [data-status]'); await ring('ring: myself on a seat, gestures', '');
  await ring('ring: my seat'); await panel('seated', ['.bar', '#talk', '#sound-toggle', '#focus-clock', '#talk-tabs'], ['#nav-world'], '');
  await press('#focus-clock'); await has('#world-ring'); await ring('ring: clock', ''); await page.eval(() => { document.querySelector('#world-ring details').open = true; }); await ring('ring: clock with its rules', ''); await panel('ring: clock with its rules on a whole screen', beside, ['#world-ring [data-away]'], '#world-ring [data-away]', [[1440, 900, false], [1280, 620, false]]);
  await come('classroom'); await pause(300); await use('seat:classroom:1'); await has('#world-ring [data-status]'); await ring('ring: somebody at work'); await use('seat:classroom:2'); await has('#world-ring [data-status]'); await ring('ring: somebody reading');
  if (await is('.talk-less')) await press('.talk-less'); await panel('seated, the talk put away', ['.bar', '#talk', '#sound-toggle', '#focus-clock', '#talk-log'], ['#nav-world'], '');
  // What stands in the places: signs, the board of the station and what can be tried, and a friend's living room.
  const stand = async (place, thing) => { await travel(place); await use(`ground:${place}`); await has(`[data-thing="${thing}"]`); await pause(500); await use(thing); if (await page.eval(() => document.getElementById('world-ring').hidden)) { await pause(1500); if (!await is('#world-ring')) await use(thing); } await has('#world-ring'); await page.eval(() => { for (const node of document.querySelectorAll('#world-ring details')) node.open = true; }); };
  await stand('market', 'notice:0'); await ring('ring: a sign'); await use('self'); await ring('ring: myself on foot', ''); await press('[data-fold="mood"] summary'); await has('#world-ring [data-mood]'); await ring('ring: myself on foot, how I feel'); await stand('train', 'departures'); await ring('ring: departures'); await stand('greenhouse', 'sight:greenhouse'); await ring('ring: a sight');
  await stand('parlour', 'door2'); await ring('ring: the door', ''); await press('[data-invite]'); await pause(400); await use('door2'); await has('#world-ring [data-shut]'); await ring('ring: the open door');
  const theirs = await post('homes', { ownerKey:'k'.repeat(40), name:'Filby', look:'124103', worn:'', books:books.slice(0, 12).map(book => book.id), stats:{ chars:10, minutes:5, days:2 }, room:{ pet:'cat', chairs:'chairs', rug:'rug', wall:'wall', place:'000000', paint:'0000' } });
  await page.eval(code => { location.hash = `home-${code}`; }, theirs.code); await wait(() => /Filby/.test(document.querySelector('[data-thing="case"]')?.textContent), "a friend's shelf"); await pause(400); await use('case'); await has('#world-ring'); await panel("ring: a friend's shelf", '#world-ring', ['#world-ring [data-away]']);
  // Somebody out of a book, and what is played or read together.
  await travel('cafe'); await use('ground:cafe'); await wait(() => document.querySelector('.thing.seat[data-thing^="seat:cafe"]'), 'a free seat'); await pause(900); await page.eval(() => document.querySelector('.thing.seat').click()); await has('#world-ring [data-rounds]');
  const sit = async () => { if (!await is('#world-ring [data-rounds]')) await use(await mine()); await has('#world-ring [data-rounds]'); };
  await press('#world-ring [data-rounds]'); await has('#world-ring [data-round-open]'); await ring('ring: what to play');
  await sit(); await press('#world-ring [data-rounds]'); await has('#world-ring [data-relay]'); await press('#world-ring [data-relay]'); await has('#relay button'); await pause(300); await panel('relay: waiting', '#relay', ['#relay-acts button'], '');
  if (await page.eval(() => { const node = [...document.querySelectorAll('.thing.resident')][0]; node?.click(); return Boolean(node); })) { await has('#world-ring [data-echo]'); await page.eval(() => { document.querySelector('#world-ring details').open = true; }); await ring('ring: somebody out of a book', ''); await press('#world-ring [data-duel]'); await pause(900); await has('#relay'); await panel('relay: playing', '#relay', ['#relay-acts button']); }
  const over = async name => { await press('#together [data-do="quit"]'); await pause(250); if (await is('#together')) { await panel(`together: ${name} over`, '#together', ['#together [data-do="close"]']); } };
  for (const kind of ['find', 'mend', 'order', 'desk']) {
    await sit(); await press('#world-ring [data-rounds]'); await has(`[data-round-open="${kind}"]`); await press(`[data-round-open="${kind}"]`); await has('#together'); await pause(500); if (await is('#together [data-do="start"]')) { await panel(`together: ${kind} lobby`, '#together', ['#together [data-do="quit"]'], ''); await press('#together [data-do="start"]'); await pause(500); }
    const outs = ['#together [data-do="quit"]', '#together [data-do="leave"]'];
    await panel(`together: ${kind}`, '#together', outs, ''); if (kind === 'find') { await press('#together [data-do="choose"]:not(:disabled)'); await pause(200); await panel('together: find chosen', '#together', outs, ''); } if (kind === 'order') { await press('#together [data-do="next"]'); await pause(300); await panel('together: order ties', '#together', outs, ''); }
    if (kind === 'mend') { for (let i = 0; i < 9 && await is('#together [data-do="give"]'); i++) { await press('#together [data-do="give"]'); await pause(120); } await panel('together: mend whole', '#together', outs, ''); }
    await over(kind);
  }
  // Reading at the table once something has been said: on a phone the talk has a strip along the foot, and no menu ends under it.
  await sit(); await press('#world-ring [data-read]'); await wait(() => location.hash === '#practice', 'a book at the table'); await pause(600); if (await is('#preview-start')) await press('#preview-start'); await wait(() => document.getElementById('typing')?.getClientRects().length, 'the text at the table'); await pause(600);
  await page.eval(() => { document.getElementById('talk-text').value = 'Good evening!'; document.getElementById('talk').requestSubmit(); }); await has('#talk-log li');
  for (const menu of ['mood', 'more']) { await press(`#${menu}-menu summary`); await panel(`reading in company: ${menu}`, `#${menu}-menu .menu-list`, [`#${menu}-menu summary`]);
    // With the page at its top, where it is mostly opened: whole in the window, clear of the talk and of the button that closes it.
    for (const [width, height, mobile] of SIZES) {
      await page.setViewport({ width, height, mobile }); await page.eval(() => scrollTo(0, 0)); await pause(200); await press(`#${menu}-menu summary`); await pause(150);
      const wrong = await page.eval(menu => { const list = document.querySelector(`#${menu}-menu .menu-list`).getBoundingClientRect(), knob = document.querySelector(`#${menu}-menu summary`), at = knob.getBoundingClientRect(), log = document.getElementById('talk-log'), strip = log.checkVisibility({ visibilityProperty:true }) && innerWidth <= 900 ? innerHeight - 114 : innerHeight; return [!knob.contains(document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2)) && 'its button is covered', list.bottom > strip + 1 && `it ends at ${Math.round(list.bottom)}, past ${strip}`, document.querySelector('.focus-veil')?.checkVisibility({ visibilityProperty:true }) && 'the call to type lies over it', list.height < 180 && `only ${Math.round(list.height)} high`].filter(Boolean); }, menu);
      found.push(...wrong.map(one => `reading in company: ${menu} at the top at ${width}x${height}: ${one}`)); await press(`#${menu}-menu summary`); }
    await wide(); }

  // ---- with a book
  const day = 86400000, open = async () => { await page.goto(`${base}?${Math.random()}#practice`, { settleMs:300 }); await has('#lesson-chooser'); };
  await page.eval(() => localStorage.setItem('lingtype-last-practice', JSON.stringify({ id:'taken', mode:'article', section:'16', passage:'full' })));
  await open(); await panel('book: shut', '#lesson-chooser', ['#nav-world', '#preview-back'], ''); if (await is('#book-open')) { await press('#book-open'); await pause(900); }
  await panel('book: open', '#lesson-chooser', ['#nav-world', '#book-shut', '#preview-back'], ''); await press('#book-menu summary'); await has('#book-rename'); await panel('book: menu', '#book-menu .menu-list', ['#book-menu summary'], ''); await press('#book-rename'); await has('#rename-dialog'); await panel('dialog: rename', '#rename-dialog', ['#rename-cancel']);
  await press('#book-contents'); await pause(500); await panel('book: contents', '#lesson-chooser', ['#nav-world', '#book-shut', '#preview-back'], '');
  await press('#preview-start'); await wait(() => document.getElementById('typing')?.getClientRects().length, 'the text'); await pause(600);
  await panel('reading', '.workspace', ['#choose-lesson'], ''); await press('#mood-menu summary'); await panel('reading: mood', '#mood-menu .menu-list', ['#mood-menu summary']); await press('#more-menu summary'); await panel('reading: more', '#more-menu .menu-list', ['#more-menu summary'], ''); await press('#edit-lesson'); await has('#lesson-edit-dialog'); await panel('dialog: edit a text', '#lesson-edit-dialog', ['#lesson-edit-cancel']);
  if (await is('#share-quote')) { await press('#share-quote'); await has('#quote-dialog'); await panel('dialog: share a sentence', '#quote-dialog', ['#quote-cancel']); }
  if (await is('#edit-translation')) { await press('#edit-translation'); await has('#translation-dialog'); await panel('dialog: a translation', '#translation-dialog', ['#translation-cancel']); }
  await page.eval(() => { const box = document.getElementById('figure-dialog'); document.getElementById('figure-dialog-title').textContent = 'Figure 1: The house in the prairie, before the storm'; document.getElementById('figure-original').href = '/icon.svg'; document.getElementById('figure-dialog-body').innerHTML = '<img src="icon.svg" alt="">'; box.showModal(); }); await panel('dialog: a figure', '#figure-dialog', ['#figure-close']);
  // The first sentence is typed, so that something can be left beside it.
  const line = await page.eval(() => document.querySelector('.current-sentence').textContent.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')); await page.eval(() => document.getElementById('typing').focus()); await page.send('Input.insertText', { text:`${line.trim()} ` }); await pause(300);
  if (await is('#margin [data-write]')) { await panel('margin', '#margin', [], ''); await press('#margin [data-write]'); await has('#margin-panel'); await panel('margin: a note', '#margin-panel', ['#margin [data-close]']); }
  await page.eval(() => { document.getElementById('word-picker').open = true; }); await panel('words of the chapter', '#word-picker'); await page.eval(() => { document.getElementById('word-picker').open = false; scrollTo(0, 0); });
  // The card closes when the text is laid out anew, so it is asked for again in every size.
  if (!only || only.some(part => 'look-up card'.includes(part))) { seen.add('look-up card'); for (const [width, height, mobile] of SIZES) {
    await page.setViewport({ width, height, mobile }); await pause(250); if (!await is('#word-card')) { await page.eval(() => document.getElementById('typing').focus()); await page.send('Input.dispatchKeyEvent', { type:'rawKeyDown', key:'ArrowDown', windowsVirtualKeyCode:40, modifiers:8 }); } await has('#word-card'); await pause(150); if (shots) await page.screenshot({ path:`${shots}/look-up-card-${width}.png` });
    found.push(...(await page.eval(look, ['#word-card'], [])).bad.map(one => `look-up card at ${width}x${height}: ${one}`)); } await wide(); }
  // In a low window the bar at the top comes back when a press takes the keyboard from the text. The first press on a button in the row below counts all the same.
  for (const id of ['mood-menu', 'more-menu']) for (const [width, height, mobile] of [[667, 375, true], [1280, 500, false]]) {
    await page.setViewport({ width, height, mobile }); await page.eval(() => { document.activeElement?.blur(); scrollTo(0, 0); document.getElementById('typing').focus({ preventScroll:true }); }); await page.send('Input.insertText', { text:'x' }); await pause(900); await page.eval(() => scrollTo(0, 0)); await pause(200);
    const at = await page.eval(id => { const box = document.querySelector(`#${id} summary`).getBoundingClientRect(); return { x:box.x + box.width / 2, y:box.y + box.height / 2 }; }, id); for (const type of ['mousePressed', 'mouseReleased']) { await page.send('Input.dispatchMouseEvent', { type, ...at, button:'left', clickCount:1 }); await pause(60); }
    await pause(200); if (!await page.eval(id => document.getElementById(id).open, id)) found.push(`the first press on #${id} while typing at ${width}x${height} does nothing`); await page.eval(id => { document.getElementById(id).open = false; }, id); }
  // Drawn off before it is let go, a press is taken back, whether the row has moved meanwhile or not.
  for (const [width, height, mobile, typing] of [[667, 375, true, true], [1280, 500, false, true], [1440, 900, false, false]]) {
    await page.setViewport({ width, height, mobile }); await page.eval(typing => { document.activeElement?.blur(); scrollTo(0, 0); if (typing) document.getElementById('typing').focus({ preventScroll:true }); }, typing); if (typing) await page.send('Input.insertText', { text:'x' }); await pause(900); await page.eval(() => scrollTo(0, 0)); await pause(200);
    const at = await page.eval(() => { const box = document.querySelector('#more-menu summary').getBoundingClientRect(); return { x:box.x + box.width / 2, y:box.y + box.height / 2 }; }); await page.send('Input.dispatchMouseEvent', { type:'mousePressed', ...at, button:'left', clickCount:1 }); await page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:at.x, y:at.y + 120, button:'left', buttons:1 }); await page.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:at.x, y:at.y + 120, button:'left', clickCount:1 });
    await pause(200); if (await page.eval(() => document.getElementById('more-menu').open)) found.push(`a press drawn off the button still counts at ${width}x${height}`); await page.eval(() => { document.getElementById('more-menu').open = false; }); }
  await wide();
  await page.eval(() => document.getElementById('typing').focus()); await page.send('Input.dispatchKeyEvent', { type:'rawKeyDown', key:'Backspace', code:'Backspace', windowsVirtualKeyCode:8 }); await pause(200);
  await press('#finish-now'); await has('#result'); await pause(400); await panel('result', '#result', ['#nav-world', '#choose-lesson'], '');
  // Words by themselves, and what is asked from memory.
  await page.goto(`${base}?${Math.random()}#notebook`, { settleMs:400 }); await has('#notebook-words'); await press('#notebook-words'); await wait(() => document.querySelector('.word-stage'), 'the words'); await pause(300); await panel('words', '.workspace', ['#nav-world', '#choose-lesson'], '');
  await page.eval(day => { const notes = JSON.parse(localStorage.getItem('lingtype-notebook')); for (const one of notes) Object.assign(one, { recognised:1, metAt:Date.now() - 9 * day, metDue:Date.now() - day }); notes[0].recognised = 0; localStorage.setItem('lingtype-notebook', JSON.stringify(notes)); }, day);
  await page.goto(`${base}?${Math.random()}#notebook`, { settleMs:400 }); await has('#notebook-due:not(:disabled)'); await press('#notebook-due'); await wait(() => document.querySelector('dialog[open]'), 'a review'); await pause(300);
  await panel('review: what does it mean', '#meet-dialog', ['#meet-dialog .meet-foot button:last-child'], ''); await page.eval(() => [...document.querySelectorAll('#meet-dialog .meet-choices button')].find(node => !/農家/.test(node.textContent)).click()); await pause(300);
  for (const name of ['answered', 'what was met']) { await has('#meet-dialog .meet-foot button'); await panel(`review: ${name}`, '#meet-dialog', ['#meet-dialog .meet-foot button'], ''); await press('#meet-dialog .meet-foot button'); await pause(300); }
  await has('#recall-dialog'); await pause(300); await panel('review: from memory', '#recall-dialog', ['#recall-skip'], ''); await press('#recall-skip'); await pause(300); await panel('review: over', '#recall-dialog', ['#recall-skip']);
  console.log(`${seen.size} panels: ${[...seen].join(", ")}`);
  assert.deepEqual(page.consoleErrors.filter(text => !/WebGL/.test(text)), []); 
} finally { await browser.close(); console.log([...new Set(found)].join('\n')); }
assert.equal(found.length, 0, 'everything can be reached');
