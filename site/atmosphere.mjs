// The world's scene, sounds and cat, and the menu that sets them.
// The app reports what happened (a key, a finished sentence); this decides what is seen and heard.
import { readMood, saveMood } from './mood.mjs';
import { createSound } from './sound.mjs';
import { runAfter, isRunMilestone } from './companion.mjs';
import { rideOf, slotOf, weatherOf } from './moment.mjs';
import { daylight, under } from './daylight.mjs';
import { createVoice } from './voice.mjs';
import { meaningFor } from './veil.mjs';

export function setupAtmosphere({ get, storage, t, returnToText = () => {}, onScene = () => {} }) {
  const root = globalThis.document?.documentElement, menu = get('mood-menu'), sound = createSound(), toggle = get('sound-toggle');
  const worlds = {}, stacked = {
    house:() => import('./house.mjs').then(module => module.createHouse(get('house'))),
    train:() => import('./journey.mjs').then(module => module.createJourney(get('journey'))),
  };
  const voice = createVoice(undefined, undefined, ready => root?.toggleAttribute?.('data-voice', ready));
  let mood = readMood(storage), tonight = null, reading = false, place = null, run = 0, friends = 0, friendsTimer, bubbleTimer, worn = '', kept = null, level = 0;
  const house = change => worlds.house?.then(world => world && change(world)), light = () => Date.now() < starry ? { day:0, gold:0, name:'night' } : daylight(), sky = () => Date.now() < starry ? 'shower' : under(weatherOf(slotOf()), light().day); let starry = 0;

  // What a night of reading asks for goes before what is kept, as long as that night lasts. It is never saved.
  const chosen = field => field === 'meaning' ? meaningFor(mood.meaning, level) : tonight?.[field] ?? mood[field];

  function paintMenu() {
    for (const button of menu?.querySelectorAll?.('[data-mood]') || []) button.setAttribute('aria-pressed', String(String(chosen(button.dataset.mood)) === button.dataset.value));
    for (const slider of menu?.querySelectorAll?.('[data-volume]') || []) slider.value = String(mood[slider.dataset.volume]);
    toggle?.setAttribute?.('aria-pressed', String(mood.sound && mood.sceneVolume > 0));
  }
  // Reading has the scene the reader chose. Everywhere else is the world itself.
  function apply() {
    const shown = reading ? chosen('scene') : 'house';
    if (root?.dataset) { root.dataset.scene = shown; root.dataset.place = reading ? 'reading' : 'world'; }
    // The scenes have canvases of their own, and are loaded by the first reader who sees them.
    if (shown in stacked) worlds[shown] ||= stacked[shown]().catch(() => null);
    for (const [name, world] of Object.entries(worlds)) world.then(made => { made?.stand?.(reading); made?.show(shown === name); });
    shine(); house(world => { world.weather(sky()); world.momo.show(mood.companion); world.momo.dress(worn); if (kept) { world.momo.become(kept.pet); world.furnish(kept.room); } });
    sound.setVolumes({ keys:mood.keyVolume / 100, scene:mood.sceneVolume / 100 });
    // Every place has a sound of its own, and rain is heard wherever it falls.
    const heard = shown === 'house' ? [!place || place === 'parlour' ? 'house' : place === 'train' && !rideOf().riding ? 'station' : place, ...(sky() === 'rain' ? ['rain'] : [])] : shown === 'train' ? ['train'] : [];
    sound.setScene(mood.sound && mood.sceneVolume && !globalThis.document?.hidden ? heard : []);
    paintMenu();
  }
  // The light moves on while nothing else happens.
  function shine() { const { day, gold, name } = light(); if (root?.style?.setProperty) { root.style.setProperty('--day', `${Math.round(day * 100)}%`); root.style.setProperty('--gold', `${Math.round(gold * 100)}%`); root.dataset.time = name; } house(world => world.sun?.({ day, gold })); }
  if (root) { const timer = setInterval(shine, 5000); timer.unref?.(); }
  function change(next) {
    mood = { ...mood, ...next, ...(next.meaning ? { told:true } : {}) }; saveMood(storage, mood);
    // What the reader sets in the menu holds at once, tonight too.
    if (tonight) tonight = Object.fromEntries(Object.entries(tonight).filter(([field]) => !(field in next)));
    apply(); if (['scene', 'recall', 'around', 'meaning'].some(field => field in next)) onScene();
  }
  function say(text, time = 2600) {
    const bubble = get('cat-says'); if (!bubble) return;
    clearTimeout(bubbleTimer); bubble.textContent = text; bubble.hidden = !text || !mood.companion;
    bubble.style.left = bubble.style.top = '';
    // The words go along with the cat, wherever it or the view moves meanwhile.
    if (root?.dataset.scene === 'house') house(world => { const follow = () => { if (bubble.hidden || bubble.textContent !== text) return; const [x, y] = world.top('cat'), seen = x > 0 && x < innerWidth && y > 60 && y < innerHeight; bubble.style.left = seen ? `${Math.min(innerWidth - 110, Math.max(110, x))}px` : ''; bubble.style.top = seen ? `${y}px` : ''; requestAnimationFrame(follow); }; follow(); });
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, time);
  }
  let showering; const feel = (name, seconds) => house(world => world.momo.feel(name, seconds));

  menu?.addEventListener?.('click', event => {
    const button = event.target.closest?.('[data-mood]');
    if (!button) return;
    const { mood:field, value } = button.dataset;
    change({ [field]:typeof mood[field] === 'boolean' ? !chosen(field) : value });
    sound.unlock();
    if (field === 'keys') for (const [i, name] of ['key', 'key', 'space', 'key'].entries()) setTimeout(() => sound.play(mood.keys, name), i * 110);
  });
  menu?.addEventListener?.('input', event => {
    const field = event.target.dataset?.volume;
    if (field) { change({ [field]:Number(event.target.value), ...(field === 'sceneVolume' && Number(event.target.value) ? { sound:true } : {}) }); sound.unlock(); }
  });
  menu?.addEventListener?.('change', event => { if (event.target.dataset?.volume === 'keyVolume') sound.play(mood.keys, 'key'); });
  toggle?.addEventListener?.('click', () => { const on = !(mood.sound && mood.sceneVolume); change({ sound:on, ...(on && !mood.sceneVolume ? { sceneVolume:40 } : {}) }); sound.unlock(); });
  globalThis.document?.addEventListener?.('pointerdown', event => {
    // A click elsewhere closes the menu, like any other. The first one also lets the world be heard.
    if (menu?.open && !menu.contains(event.target)) menu.open = false;
  });
  globalThis.document?.addEventListener?.('click', () => sound.unlock());
  globalThis.document?.addEventListener?.('visibilitychange', apply);
  // The weather turns with the clock.
  if (globalThis.document?.addEventListener) { const turn = setInterval(() => { if (!document.hidden) apply(); }, 60000); turn.unref?.(); }
  get('mood-fullscreen')?.addEventListener?.('click', async () => {
    try { await (globalThis.document.fullscreenElement ? globalThis.document.exitFullscreen() : root.requestFullscreen()); } catch { /* the browser declined */ }
    menu.open = false; returnToText();
  });
  if (get('mood-fullscreen')) get('mood-fullscreen').hidden = !globalThis.document?.fullscreenEnabled;

  root?.toggleAttribute?.('data-voice', voice.ready());
  apply();
  return {
    // English said aloud: at a press, by itself for every sentence if the reader asked for that, or as an answer remembered.
    hear:(text, rate) => voice.say(text, rate), hush() { voice.stop(); }, aloud:() => mood.voice && voice.ready(), answered(word) { if (mood.keys !== 'off') voice.say(word); },
    pet() { sound.unlock(); sound.play(mood.keys, 'purr'); feel('happy', 2.6); say(t('cat.petted')); },
    // Whether sentences read tonight come back to be remembered.
    asks:() => reading && chosen('scene') === 'house' && chosen('recall'),
    reading:() => reading, sky, around:() => mood.around,
    // When translations are seen in a text of this level. The menu shows it for the text that is open.
    meaning:(of = level) => meaningFor(mood.meaning, of), level(of) { if (of !== level) { level = of; paintMenu(); } },
    // True the first time: whoever finds a translation hidden is told once where that is set.
    tell() { if (mood.told) return false; mood = { ...mood, told:true }; saveMood(storage, mood); return true; },
    // The place of the world the reader is in, if not the house.
    at(name, again = false) { if (place !== name || again) { place = name; apply(); } },
    world:() => worlds.house || null,
    // One book is read by night: in the house, with its sentences coming back. It is over when that book is left.
    night() { tonight = { scene:'house', recall:true }; apply(); onScene(); }, dawn() { if (tonight) { tonight = null; apply(); } },
    house:() => reading && chosen('scene') === 'house' ? worlds.house : null,
    // For a while the sky is full of falling stars; then it is the weather's again.
    shower() { starry = Date.now() + 14000; apply(); clearTimeout(showering); showering = setTimeout(apply, 14050); },
    chime(name) { sound.play(mood.keys, name); },
    setReading(value) {
      if (reading === value) return;
      reading = value; run = 0; if (!value && menu) menu.open = false;
      apply();
      // Opening the book was a click, which already allows sound: get ready now, so the first key does not wait for it.
      if (value && globalThis.navigator?.userActivation?.isActive) setTimeout(() => sound.unlock(), 0);
    },
    stroke(kind) {
      if (kind === 'none') return;
      sound.unlock(); sound.play(mood.keys, kind);
      run = runAfter(run, kind);
      if (kind === 'error') { feel('oops', .9); return; }
      if (kind === 'erase') return;
      worlds.train?.then(train => train?.drive()); feel('type', 1.2);
      if (isRunMilestone(run)) { sound.play(mood.keys, 'run'); feel('happy', 2.6); if (!place) say(t('cat.run', { n:run })); }
    },
    sentence() { sound.play(mood.keys, 'sentence'); },
    finished() { feel('happy', 3); say(t('cat.done')); },
    present() { sound.play(mood.keys, 'present'); feel('happy', 3); },
    // Which companion lives in the house, and how its room is done up.
    keep(next) { kept = next; house(world => { world.momo.become(next.pet); world.furnish(next.room); }); },
    dress(present) { worn = present; house(world => world.momo.dress(present)); },
    // How many others have the same book open.
    friends(count = friends) {
      // Company is known for as long as the server counts a reader, then has to be heard of again.
      if (count !== friends || count) { clearTimeout(friendsTimer); if (count) friendsTimer = setTimeout(() => this.friends(0), 90000); }
      friends = count;
      const box = get('reading-friends'); if (!box) return;
      box.hidden = !count; box.textContent = count ? t('cat.friends', { n:count }) : '';
    },
  };
}
