// Questions and notices in a window of the game's own, in place of the browser's.
export function createAsk({ get, t }) {
  const box = get('ask-dialog'), can = typeof box?.showModal === 'function'; let settle = null, granted = false;
  const done = answer => { const next = settle; settle = null; if (box.open) box.close(); next?.(answer); };
  function show(message, yes, only, next) {
    settle?.(false); settle = next;
    get('ask-text').textContent = message; get('ask-yes').textContent = yes; get('ask-no').hidden = only;
    if (!box.open) box.showModal();
  }
  if (can) {
    get('ask-yes').addEventListener('click', () => done(true)); get('ask-no').addEventListener('click', () => done(false));
    // Escape, and a click beside the window, mean no.
    box.addEventListener('close', () => { if (settle && !box.open) done(false); }); let from = null; box.addEventListener('pointerdown', event => { from = event.target; }); box.addEventListener('click', event => { if (event.target === box && from === box) done(false); });
  }
  // A browser without dialogs asks in its own way, and one that cannot ask at all goes ahead.
  const plainly = message => typeof globalThis.confirm !== 'function' || globalThis.confirm(message);
  return {
    ask:(message, yes = t('ask.yes')) => can ? new Promise(resolve => show(message, yes, false, resolve)) : Promise.resolve(plainly(message)),
    tell(message) { if (can) show(message, t('ask.ok'), true, () => {}); else globalThis.alert?.(message); },
    // For what must happen in one go: it stops here, and after a yes it is done over from the start, so every check is made again.
    sure(message, again, yes = t('ask.yes')) {
      if (granted) { granted = false; return true; }
      if (!can) return plainly(message);
      show(message, yes, false, answer => { if (!answer) return; granted = true; try { again(); } finally { granted = false; } });
      return false;
    },
  };
}
