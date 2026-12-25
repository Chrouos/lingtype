import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, saved, tick, open, tell, type } from './helpers/page.mjs';
import { lessons } from '../site/data.mjs';
import { dayKey } from '../site/activity.mjs';

// The house as a list, and a clock that can be put forward.
const Element = elements.get('lesson').constructor;
Object.assign(Element.prototype, { replaceChildren() {}, prepend() {}, remove() {}, scrollIntoView() {}, getBoundingClientRect:() => ({ left:0, right:0, top:0, bottom:0, width:0, height:0 }) });
Object.defineProperty(Element.prototype, 'firstChild', { get() { return this.first ??= new Element(); } });
Object.defineProperty(Element.prototype, 'children', { get:() => [] }); Object.defineProperty(Element.prototype, 'options', { get:() => [] });
elements.get = function (id) { if (!this.has(id)) this.set(id, Object.assign(new Element(), { id })); return Map.prototype.get.call(this, id); };
const real = Date; let ahead = 0; globalThis.Date = class extends real { constructor(...all) { if (all.length) super(...all); else super(real.now() + ahead); } static now() { return real.now() + ahead; } };
const fire = () => /data-thing="fire"[^>]*>(.*?)<\/button>/.exec(elements.get('world-things').innerHTML)[1], see = hidden => { document.hidden = hidden; document.visibilityState = hidden ? 'hidden' : 'visible'; tell('visibilitychange'); };
const word = (name, due) => ({ word:name, translations:{ zh:'字' }, sentences:[{ text:`One ${name} is here for us.`, source:'x' }], added:1, practiced:1, missed:0, reviewDue:due, reviewIntervalDays:1 });

test('a house left open goes on with the clock', async () => {
  // From noon, so that no midnight comes in between.
  const noon = new real(); noon.setHours(12, 0, 0, 0); ahead = noon.getTime() - real.now();
  saved['lingtype-activity'] = JSON.stringify({ [dayKey(new Date())]:{ ms:720000, chars:3000, runs:2 } });
  saved['lingtype-notebook'] = JSON.stringify([word('coffee', Date.now() + 5000), word('garden', Date.now() + 40 * 3600000)]);
  await open('#world', async words => words.map(() => '')); assert.match(fire(), /今天讀了 12 分鐘/);
  // Long enough for a busy computer to have opened the house first.
  for (let i = 0; i < 100 && !/該複習了/.test(fire()); i++) await tick(100); assert.match(fire(), /1 個字該複習了/, 'a word falls due while the house is shown');
  // Closed for the night and seen again the next evening.
  saved['lingtype-notebook'] = ''; see(true); ahead += 46 * 3600000; const before = fire(); await tick(50); assert.equal(fire(), before, 'nothing is done unseen'); see(false); assert.match(fire(), /2 個字該複習了/);
});

test('letters that could not be kept bring no present, and are counted when they can be', async () => {
  const toast = elements.get('session-toast'), text = lessons.find(item => item.id === 'coffee').text.slice(0, 40); toast.hidden = true; toast.textContent = '';
  saved['lingtype-companion'] = JSON.stringify({ chars:297, worn:'', goal:5 }); saved.full = 'lingtype-companion';
  elements.get('nav-practice').click(); type(text); elements.get('nav-world').click(); await tick(); assert.doesNotMatch(toast.textContent, /收到禮物/); assert.match(toast.textContent, /無法儲存/); assert.equal(JSON.parse(saved['lingtype-companion']).chars, 297);
  delete saved.full; elements.get('nav-practice').click(); elements.get('pause').click(); type(lessons.find(item => item.id === 'coffee').text.slice(0, 60)); elements.get('nav-world').click(); await tick(); assert.match(toast.textContent, /收到禮物/); assert.ok(JSON.parse(saved['lingtype-companion']).chars > 301);
});
