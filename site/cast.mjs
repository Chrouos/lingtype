// The characters a reader makes. One of them is out in the world, where it does its own thing, whether or not its maker is there.
// They are kept in this browser and shown to others only once they are sent out.
import { escapeHtml } from './data.mjs';
import { NOTE, STATUSES } from './company.mjs';
import { anyLook, LOOK } from './purse.mjs';

const KEY = 'lingtype-cast', MOST = 5, AGAIN = 60000, BOOK = /^[0-9a-f]{32}$/;
const text = (value, most) => typeof value === 'string' ? [...value].slice(0, most).join('') : '';

// Each keeps a number of its own, by which the server knows it, so the others stay who they were when one is deleted.
const freeNumber = list => Array.from({ length:MOST }, (_, number) => number).find(number => list.every(one => one.number !== number));
function numbered(list, sent = []) {
  const kept = []; list.forEach((one, index) => { if (Number.isInteger(one.number) && one.number >= 0 && one.number < MOST && !kept.some(other => other?.number === one.number)) kept[index] = one; });
  // Those kept from before there were numbers are looked for in what was sent, as they are or else by name: one deleted then may still be out.
  for (const like of [one => JSON.stringify({ ...one, number:0 }), one => one.name]) list.forEach((one, index) => { const same = !kept[index] && sent.find(each => like(each) === like(one) && !kept.some(other => other?.number === each.number)); if (same) kept[index] = { ...one, number:same.number }; });
  // The others went by their place in the list.
  list.forEach((one, index) => { if (!kept[index]) { const others = kept.filter(Boolean); kept[index] = { ...one, number:others.some(other => other.number === index) ? freeNumber(others) : index }; } });
  return kept;
}
function numberedSent(sent) {
  try { const { characters, chosen } = JSON.parse(sent); return JSON.stringify({ characters:numbered(characters), chosen }); } catch { return ''; }
}
export function cleanCast(saved) {
  const sent = typeof saved?.sent === 'string' ? numberedSent(saved.sent) : '';
  const list = numbered((Array.isArray(saved?.list) ? saved.list : []).filter(one => LOOK.test(one?.look)).slice(0, MOST).map(one => {
    const does = (Array.isArray(one.does) ? one.does : []).filter(name => STATUSES.includes(name)).slice(0, 2);
    return { name:text(one.name, 40), look:one.look, line:text(one.line, NOTE), does:does.length ? does : ['book'], bookId:BOOK.test(one.bookId) ? one.bookId : null, number:one.number };
  }), sent ? JSON.parse(sent).characters : []);
  return {
    ownerKey:typeof saved?.ownerKey === 'string' && saved.ownerKey.length >= 32 ? saved.ownerKey : '', list,
    chosen:Number.isInteger(saved?.chosen) && saved.chosen >= 0 && saved.chosen < list.length ? saved.chosen : null,
    ids:(Array.isArray(saved?.ids) ? saved.ids : []).filter(id => /^[0-9a-f]{16}$/.test(id)), sent,
  };
}

export function createCast({ get, t, storage, look, visitor, books, changed, ask = async () => true, fetch = (...all) => globalThis.fetch(...all), now = Date.now }) {
  let mine, picked = -1, places = {}, asked = -Infinity, problem = '', busy = null;
  try { mine = cleanCast(JSON.parse(storage?.getItem(KEY))); } catch { mine = cleanCast(null); }
  const unwanted = new Set(), say = (key, values) => escapeHtml(t(key, values));
  const keep = change => { mine = { ...mine, ...change }; try { storage?.setItem(KEY, JSON.stringify(mine)); } catch { /* it lasts as long as the page */ } };
  const pack = (characters, chosen) => JSON.stringify({ characters, chosen }), packed = () => pack(mine.list, mine.chosen);
  // A list with one gone. If that one was chosen to go out, any of the others may.
  const without = (list, chosen, gone) => [list.filter((_, index) => index !== gone), chosen === null || chosen === gone ? null : chosen - (chosen > gone)];
  const post = async (path, body) => { const response = await fetch(path, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }); if (!response.ok) throw new Error(); return response.json(); };

  async function refresh() {
    if (now() - asked < AGAIN) return; asked = now();
    try { const response = await fetch('/api/characters'); if (response.ok) { ({ places } = await response.json()); status(); changed(); } } catch { /* the place is as it was */ }
  }
  // The key is kept before the first request, so a lost answer cannot leave a character nobody can call back.
  function send(characters, chosen = null) { return busy ||= deliver(characters, chosen).finally(() => { busy = null; paint(); changed(); }); }
  async function deliver(characters, chosen) {
    problem = '';
    if (!mine.ownerKey) keep({ ownerKey:[...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('') });
    const sent = characters.length ? pack(characters, chosen) : '';
    try { const answer = await post('/api/characters', { ownerKey:mine.ownerKey, characters, chosen }); places = answer.places; asked = now(); keep({ ids:answer.ids, sent }); return true; }
    catch { problem = 'cast.fail'; return false; }
  }
  function publish() {
    const nameless = mine.list.findIndex(one => !one.name.trim());
    if (nameless < 0) return send(mine.list, mine.chosen);
    picked = nameless; problem = 'cast.needName'; paint(); changed(); get('cast-form')?.querySelector('[name="name"]')?.focus();
  }
  // Where a character is in what was last sent out, or -1.
  function sentAt(one) {
    return mine.sent ? JSON.parse(mine.sent).characters.findIndex(each => each.number === one.number) : -1;
  }
  // Gone for good, so it is asked first. It leaves the world as well, and changes not sent out yet stay here.
  async function remove() {
    const one = mine.list[picked]; if (!one) return;
    if (!await ask(`${t('cast.removeAsk', { name:one.name.trim() || t('cast.nameless') })}${sentAt(one) >= 0 ? `\n${t('cast.removeOut')}` : ''}`, t('cast.remove'))) return;
    await busy; const gone = mine.list.indexOf(one), out = sentAt(one); if (gone < 0) return;
    if (out >= 0) { const { characters, chosen } = JSON.parse(mine.sent); if (!await send(...without(characters, chosen, out))) { problem = 'cast.removeFail'; return status(); } }
    const [list, chosen] = without(mine.list, mine.chosen, gone); keep({ list, chosen }); picked = picked === gone ? -1 : picked - (picked > gone); paint(); changed(); get('cast-tabs')?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll:true });
  }
  function whereabouts() {
    if (problem) return t(problem);
    if (!mine.sent) return t('cast.public');
    if (mine.sent !== packed()) return t('cast.changed');
    // Where everyone is has not been heard yet.
    if (!Object.keys(places).length) return '';
    const place = Object.keys(places).find(name => places[name].some(one => mine.ids.includes(one.id)));
    return place ? t('cast.now', { name:places[place].find(one => mine.ids.includes(one.id)).name, place:t(`place.${place}`) }) : t('cast.away');
  }
  function status() { if (get('cast-status')) get('cast-status').textContent = whereabouts(); const button = get('cast-form')?.querySelector('[data-cast-send]'); if (button) button.disabled = busy || mine.sent === packed(); }
  function paint() {
    const tabs = get('cast-tabs'), form = get('cast-form'); if (!tabs || !form) return;
    const one = mine.list[picked], tab = (index, name) => `<button type="button" data-cast="${index}" aria-pressed="${picked === index}">${escapeHtml(name)}</button>`;
    tabs.innerHTML = [tab(-1, t('cast.me')), ...mine.list.map((each, index) => tab(index, each.name || t('cast.nameless'))), ...(mine.list.length < MOST ? [`<button type="button" data-cast-add>${say('cast.add')}</button>`] : [])].join('');
    get('look-own').hidden = Boolean(one);
    const pick = (name, label, options) => `<label><span>${say(label)}</span><select name="${name}">${options}</select></label>`, option = (value, label, on) => `<option value="${escapeHtml(value)}"${on ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    const doing = chosen => STATUSES.map(name => option(name, t(`status.${name}`), name === chosen)).join('');
    const shelf = books(), group = (label, list) => list.length ? `<optgroup label="${say(label)}">${list.map(book => option(book.id, book.title, book.id === one.bookId)).join('')}</optgroup>` : '';
    form.hidden = !mine.list.length && !mine.sent;
    form.innerHTML = `${one ? `<label><span>${say('cast.name')}</span><input name="name" maxlength="40" autocomplete="off" value="${escapeHtml(one.name)}"></label><label><span>${say('cast.line')}</span><input name="line" maxlength="${NOTE}" autocomplete="off" value="${escapeHtml(one.line)}" placeholder="${say('cast.lineHint')}"></label>
<div class="cast-pair">${pick('often', 'cast.often', doing(one.does[0]))}${pick('sometimes', 'cast.sometimes', doing(one.does[1] || one.does[0]))}</div>
${pick('book', 'cast.book', option('', t('cast.noBook'), !one.bookId) + group('cast.shared', shelf.filter(book => book.own)) + group('cast.library', shelf.filter(book => !book.own)))}` : ''}
${mine.list.length > 1 ? pick('chosen', 'cast.who', option('', t('cast.random'), mine.chosen === null) + mine.list.map((each, index) => option(String(index), each.name || t('cast.nameless'), mine.chosen === index)).join('')) : ''}
<p id="cast-status" role="status"></p><div class="ring-row">${mine.list.length ? `<button type="button" class="main" data-cast-send>${say(mine.sent ? 'cast.update' : 'cast.send')}</button>` : ''}${mine.sent ? `<button type="button" data-cast-back>${say('cast.back')}</button>` : ''}${one ? `<button type="button" data-cast-remove>${say('cast.remove')}</button>` : ''}</div>`;
    status();
  }
  const edit = change => { keep({ list:mine.list.map((one, index) => index === picked ? { ...one, ...change } : one) }); problem = ''; status(); };

  get('cast-tabs')?.addEventListener?.('click', event => {
    const chosen = event.target.closest('[data-cast]');
    if (chosen) picked = Number(chosen.dataset.cast);
    else if (event.target.closest('[data-cast-add]')) { keep({ list:[...mine.list, { name:'', look:anyLook(), line:'', does:['book', 'tea'], bookId:null, number:freeNumber(mine.list) }] }); picked = mine.list.length - 1; }
    else return;
    problem = ''; paint(); changed(); if (picked >= 0 && !mine.list[picked].name) get('cast-form').querySelector('[name="name"]').focus();
  });
  get('cast-form')?.addEventListener?.('input', event => { const { name, value } = event.target; if (name === 'name' || name === 'line') { edit({ [name]:value }); if (name === 'name') get('cast-tabs').querySelector(`[data-cast="${picked}"]`).textContent = value || t('cast.nameless'); } });
  get('cast-form')?.addEventListener?.('change', event => {
    const { name, value } = event.target, does = mine.list[picked]?.does || [];
    if (name === 'often') edit({ does:[value, does[1] || does[0]] }); else if (name === 'sometimes') edit({ does:[does[0], value] }); else if (name === 'book') edit({ bookId:value || null });
    else if (name === 'chosen') { keep({ chosen:value === '' ? null : Number(value) }); problem = ''; status(); }
  });
  get('cast-form')?.addEventListener?.('submit', event => event.preventDefault());
  get('cast-form')?.addEventListener?.('click', event => {
    if (event.target.closest('[data-cast-send]')) publish();
    else if (event.target.closest('[data-cast-back]')) send([]);
    else if (event.target.closest('[data-cast-remove]')) remove();
  });
  return {
    refresh, paint,
    // Whoever is being dressed: the reader, or one of the characters.
    look:() => mine.list[picked]?.look || look.read(),
    dress(value) { if (mine.list[picked]) edit({ look:value }); else look.save(value); },
    done() { if (picked >= 0) { picked = -1; problem = ''; } },
    here:place => (places[place] || []).filter(one => !unwanted.has(one.id)),
    // Put away here at once; the answer is whether the report has been taken.
    report(id) { unwanted.add(id); changed(); return post('/api/characters/report', { id, visitor }).then(() => true, () => false); },
  };
}
