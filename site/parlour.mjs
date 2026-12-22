// The reader's living room, open to whoever has its link, and the one of a friend being visited.
// The server keeps what guests see: a name, a look, the library books on the shelf and three numbers.
const KEY = 'lingtype-home', CODE = /^[a-z0-9]{8}$/;

export function createParlour({ storage, describe, fetch = (...all) => globalThis.fetch(...all) }) {
  let own = { ownerKey:'', code:'' }, host = null;
  try { const saved = JSON.parse(storage?.getItem(KEY)); if (typeof saved?.ownerKey === 'string' && saved.ownerKey.length >= 32) own = { ownerKey:saved.ownerKey, code:CODE.test(saved.code) ? saved.code : '' }; } catch { /* none kept */ }
  const keep = next => { own = next; try { storage?.setItem(KEY, JSON.stringify(own)); } catch { /* it lasts as long as the page */ } };
  const post = async (path, body) => { const response = await fetch(path, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }); if (!response.ok) throw new Error(); return response.json(); };
  return {
    // The key is kept before the first request, so a lost answer cannot leave a room nobody can close.
    async open() {
      if (!own.ownerKey) keep({ ownerKey:[...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join(''), code:'' });
      const { code } = await post('/api/homes', { ownerKey:own.ownerKey, ...describe() }); if (!CODE.test(code)) throw new Error(); keep({ ...own, code });
    },
    async close() { await post('/api/homes/close', { ownerKey:own.ownerKey }); keep({ ...own, code:'' }); },
    async visit(code) {
      if (code === own.code) { host = null; return true; }
      const response = await fetch(`/api/homes/${code}`); if (!response.ok) return false;
      const found = await response.json(); host = { ...found, books:Array.isArray(found.books) ? found.books : [] }; return true;
    },
    goHome() { host = null; },
    get host() { return host; }, get code() { return own.code; }, get room() { return host ? host.code : own.code; },
    get link() { return `${globalThis.location.origin}/#home-${own.code}`; },
  };
}
