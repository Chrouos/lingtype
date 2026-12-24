// Just enough of a page to run the site's own modules in Node: elements by id, storage, and the keys pressed on the document.
export const elements = new Map(), saved = {}, listeners = {}, tick = (ms = 10) => new Promise(resolve => setTimeout(resolve, ms));
class Element extends EventTarget {
  constructor() { super(); this.value = ''; this.dataset = {}; this.style = {}; this.open = false; this.classList = { toggle() {}, add() {}, remove() {}, contains:() => false }; }
  append() {} focus() {} blur() {} setAttribute() {} getAttribute() { return null; } removeAttribute() {} insertAdjacentHTML() {}
  querySelector() { return new Element(); } querySelectorAll() { return []; } closest() { return null; } matches() { return false; }
  click() { this.dispatchEvent(new Event('click')); } showModal() { this.open = true; } close() { this.open = false; }
  set innerHTML(html) { this.html = html; const odd = /[\w-]+="(?:undefined|null|NaN)"/.exec(html); if (odd) throw new Error(`An attribute without a value: ${odd[0]}`); for (const id of ['typing', 'typing-stage', 'article-text', 'article-translation', 'word-text', 'add-public-book', 'public-back', 'public-detail-message', 'public-cover-box']) if (html.includes(`id="${id}"`)) elements.set(id, new Element()); }
  get innerHTML() { return this.html || ''; }
}
for (const id of ['lesson', 'language', 'exercise', 'result', 'word-mode', 'article-mode', 'restart', 'pause', 'progress', 'hint', 'passage-label', 'passage-mode', 'section-label', 'section-mode', 'source-info', 'import-form', 'import-title', 'import-text', 'import-translation', 'import-message', 'arxiv-form', 'arxiv-submit', 'arxiv-message', 'arxiv-url', 'delete-lesson', 'board', 'notebook-list', 'notebook-message', 'translation-dialog', 'translation-form', 'translation-input', 'translation-original', 'translation-error', 'share-dialog', 'live-time', 'live-wpm', 'live-accuracy', 'live-accuracy-label', 'live-progress', 'progress-bar', 'view-practice']) elements.set(id, new Element());
elements.get('language').value = 'zh'; elements.get('passage-mode').value = 'full';
export async function open(hash, translations) {
  globalThis.localStorage = { getItem:key => saved[key] ?? null, setItem(key, value) { if (saved.full === key) throw new Error('quota'); saved[key] = String(value); }, removeItem(key) { delete saved[key]; } };
  globalThis.document = { getElementById:id => elements.get(id), createElement:() => new Element(), createTextNode:text => text, addEventListener(type, act) { (listeners[type] ??= []).push(act); }, querySelector:query => query === 'dialog[open]' ? [...elements.values()].find(one => one.open) || null : null, querySelectorAll:() => [], documentElement:new Element(), body:new Element() };
  globalThis.location = { hash, href:'http://x/', origin:'http://x', hostname:'x' };
  globalThis.fetch = async (url, options) => { if (!String(url).includes('/api/translate')) throw new Error('offline'); return { ok:true, json:async () => ({ translations:await translations(JSON.parse(options.body).sentences) }) }; };
  await import('../../site/app.mjs'); await tick();
}
export function key(name) { const event = Object.assign(new Event('keydown', { cancelable:true }), { key:name }); for (const act of listeners.keydown) act(event); return event; }
export function tell(name) { for (const act of listeners[name] || []) act(new Event(name)); }
export function type(value) { const field = elements.get('typing'); field.value = value; field.dispatchEvent(new Event('input')); }
export const read = name => JSON.parse(saved[`lingtype-${name}`] || 'null');
