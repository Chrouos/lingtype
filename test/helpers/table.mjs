// A reader sat down in a place with a book in hand, for the checks of reading together. The translator never leaves the page.
import { reader } from './reader.mjs';
const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8791/', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// `read` is what this reader has read already, `book` the public book in their hands, `voice` whether the device can speak.
export async function guest(browser, name, { read = {}, book = null, shared = true, voice = true, language = 'zh', size = null, seat = 'cafe', store = {} } = {}) {
  const [page] = [await browser.newPage()]; browser.newPage = async () => page; await page.send('Emulation.setFocusEmulationEnabled', { enabled:true });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source:`{ const real = window.fetch; window.asked = 0; window.spoken = [];
    window.fetch = async (url, options) => { if (!String(url).endsWith('/api/translate')) { const answer = await real(url, options); if (!window.forgot || !/\\/(sync|round)$/.test(url) || !answer.ok) return answer; return new Response(JSON.stringify({ ...await answer.json(), round:null, rounds:[], dropped:'' }), { headers:{ 'Content-Type':'application/json' } }); } const { sentences } = JSON.parse(options.body); window.asked += sentences.length; const sum = text => [...text].reduce((n, one) => (n * 31 + one.charCodeAt(0)) % 9973, 7);
      return new Response(JSON.stringify({ translations:sentences.map(one => /\\s/.test(one) ? '這一句的意思，第 ' + sum(one) + ' 號。' : '意思' + sum(one)) }), { headers:{ 'Content-Type':'application/json' } }); };
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } }; Object.defineProperty(window, 'speechSynthesis', { configurable:true, value:${voice} ? { getVoices:() => [{ lang:'en-US', name:'Test', localService:true, default:true }], speak(one) { window.spoken.push(one.text); setTimeout(() => one.onend?.({}), 30); }, cancel() {}, pause() {}, resume() {}, addEventListener() {}, removeEventListener() {} } : { getVoices:() => [], speak() {}, cancel() {}, addEventListener() {}, removeEventListener() {} } }); }` });
  const who = await reader(browser, name, 'cat');
  await page.eval(async (id, shared, read, language, store) => {
    if (id) { const { lesson } = (await (await fetch(`/api/workbooks/${id}`)).json()); localStorage.setItem('lingtype-custom-lessons', JSON.stringify([{ ...lesson, id:'taken', custom:true, ...(shared ? { publicId:id } : {}), translations:lesson.translations || {}, words:lesson.words || [] }])); }
    localStorage.setItem('lingtype-reading', JSON.stringify(Object.fromEntries(Object.entries(read).map(([id, entry], i) => [id, { time:new Date(Date.now() - i * 60000).toISOString(), ...entry }])))); localStorage.setItem('lingtype-language', language); for (const [key, value] of Object.entries(store)) localStorage.setItem(key, value);
  }, book, shared, read, language, store);
  await page.goto(`${base}?${Math.random()}`, { settleMs:500 }); await who.wait(() => document.documentElement.dataset.built, 'the world is built');
  if (size) await page.setViewport(size);
  const press = selector => page.eval(selector => { const node = document.querySelector(selector); if (!node) throw new Error(`Not there: ${selector}`); node.click(); }, selector), use = id => press(`[data-thing="${id}"]`);
  const table = {
    ...who, press, use, pause, type:text => page.send('Input.insertText', { text }), body:() => page.eval(() => document.getElementById('together').innerText), said:() => page.eval(() => document.querySelector('#together [data-is=state]').textContent),
    phase:(phase, n) => who.wait((phase, n) => { const box = document.getElementById('together'); return !box.hidden && box.dataset.phase === phase && (!n || new RegExp(`(^|\\D)${n}／`).test(box.querySelector('[data-is=head]').textContent)); }, `at ${phase} ${n || ''}`, phase, n),
    act:(deed, value) => press(`#together [data-do="${deed}"]${value === undefined ? '' : `[data-value="${value}"]`}`), notes:() => page.eval(() => JSON.parse(localStorage.getItem('lingtype-notebook') || '[]')), marks:() => page.eval(() => JSON.parse(localStorage.getItem('lingtype-margin') || '{"marks":[]}').marks),
    async write(text) { await page.eval(() => document.getElementById('round-write').focus()); await page.send('Input.insertText', { text }); await page.eval(() => document.getElementById('round-write').form.requestSubmit()); },
    async sit(place = 'cafe') {
      await use('balloon'); await who.wait(place => document.querySelector(`[data-thing="ground:${place}"]`), 'the map', place); await use(`ground:${place}`); await who.wait(place => document.querySelector(`.thing.seat[data-thing^="seat:${place}"]`), 'a free seat', place); await pause(1200);
      // Somebody may be quicker at the same chair.
      for (let i = 0; i < 4 && !await page.eval(() => Boolean(document.querySelector('#world-ring [data-rounds]'))); i++) { await page.eval(place => { const free = document.querySelectorAll(`.thing.seat[data-thing^="seat:${place}"]`); free[Math.floor(Math.random() * free.length)]?.click(); }, place); await pause(1500); }
      await who.wait(() => document.querySelector('#world-ring [data-rounds]'), 'seated');
    },
    async group() { await press('#world-ring [data-rounds]'); await who.wait(() => document.querySelector('#world-ring [data-round-open]'), 'the ways to play'); },
  };
  if (seat) await table.sit(seat); return table;
}
