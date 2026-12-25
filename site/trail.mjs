// The browser's Back button, and a phone's gesture for it, go the way 返回 does: a page above the house is an entry of its own in
// the history, so there is always one to go back to, and at the house Back leaves the site. The page tells how many steps from
// the house it is; the entries follow that. `state.at` is the number of an entry, and the house is 0.
export function createTrail({ scope = globalThis, steps, back, open }) {
  const { history } = scope, able = typeof history?.pushState === 'function', number = () => Number.isInteger(history.state?.at) ? history.state.at : null;
  let here = 'world', at = 0, started = false, queued = false, waiting = null, bare = false, known = '', held = false;
  const keep = () => { if (number() !== at) history.replaceState({ at }, ''); };
  // An address without a page is the house's too, and is left as it is until the reader has been somewhere.
  function mark() { if (`#${here}` !== scope.location.hash && !(bare && !at)) history.replaceState({ at }, '', `#${here}`); else keep(); }
  function follow() {
    queued = false; if (!started || waiting !== null) return;
    // An address was just followed and is not opened yet: it is not to be written over. Its hashchange comes next.
    if (number() === null && scope.location.hash !== known) return;
    const far = steps();
    // Nearer to the house than the browser thinks: the entries above are left. It tells when it is there, and if it does not, it is asked.
    if (at > far) { waiting = setTimeout(() => { waiting = null; at = number() ?? 0; follow(); }, 1000); history.go(far - at); return; }
    // The entries below keep the address they have until they are gone back to, so a page loaded again in between is the one shown.
    // An entry pushed in answer to Back or Forward, without a click or a key in between, is one Chrome's button jumps over: the next Back would leave
    // the site. So whatever is still open then gets its entry when the reader does something.
    if (at === far || held) mark(); else keep();
    if (held) { known = scope.location.hash; return; }
    while (at < far) { at++; history.pushState({ at }, '', `#${here}`); }
    known = scope.location.hash;
  }
  // Several things change for one step, so it is looked at when all of them have.
  function soon() { if (able && started && !queued) { queued = true; queueMicrotask(follow); } }
  if (able) {
    scope.addEventListener('popstate', event => {
      const to = event.state?.at; if (!Number.isInteger(to)) return;
      const from = at, own = waiting !== null; at = to; known = scope.location.hash;
      if (own) { clearTimeout(waiting); waiting = null; } else if (to < from) { for (let i = to; i < from && (i === to || steps() > to); i++) back(); } else if (to > from) open(scope.location.hash.slice(1) || 'world');
      held ||= !own; soon();
    });
    for (const deed of ['pointerdown', 'keydown', 'click']) scope.addEventListener(deed, () => { if (held) { held = false; soon(); } }, true);
    // An address typed or a link followed makes an entry by itself. Going back and forth changes the address too, but between numbered ones.
    scope.addEventListener('hashchange', () => { if (number() !== null) return; at++; held = false; history.replaceState({ at }, ''); known = scope.location.hash; open(scope.location.hash.slice(1) || 'world'); soon(); });
  }
  return {
    soon,
    // The address of what is shown now.
    to(hash) { here = hash; bare = false; if (able) soon(); else history?.replaceState?.(null, '', `#${hash}`); },
    // `hash` is the address the page was opened for; another one may have been given while it was loading.
    start(hash) {
      here = hash; started = true; if (!able) return; bare = !scope.location.hash; known = scope.location.hash;
      at = number() ?? 0; keep(); if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      const now = scope.location.hash.slice(1) || 'world'; if (now !== hash) open(now);
      follow();
    },
  };
}
