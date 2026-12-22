// The reading page's scene, sounds and companion, and the menu that sets them.
// The app reports what happened (a key, a finished sentence); this decides what is seen and heard.
import { readMood, saveMood } from './mood.mjs';
import { createSound } from './sound.mjs';
import { createScene } from './scenes.mjs';
import { createCat, catFace } from './companion-view.mjs';
import { runAfter, isRunMilestone } from './companion.mjs';

export function setupAtmosphere({ get, storage, t, returnToText = () => {}, onScene = () => {} }) {
  const root = globalThis.document?.documentElement, menu = get('mood-menu');
  const sound = createSound(), scene = createScene(get('scene')), cat = createCat(get('companion'));
  const worlds = {}, stacked = {
    house:() => import('./house.mjs').then(module => module.createHouse(get('house'))),
    train:() => import('./journey.mjs').then(module => module.createJourney(get('journey'))),
  };
  let mood = readMood(storage), reading = false, place = null, run = 0, friends = 0, friendsTimer;

  function paintMenu() {
    for (const button of menu?.querySelectorAll?.('[data-mood]') || []) button.setAttribute('aria-pressed', String(String(mood[button.dataset.mood]) === button.dataset.value));
    for (const slider of menu?.querySelectorAll?.('[data-volume]') || []) slider.value = String(mood[slider.dataset.volume]);
  }
  // Reading has the scene the reader chose. Everywhere else is the world of the house, without its sound.
  function apply() {
    const shown = reading ? mood.scene : 'house';
    if (root?.dataset) { root.dataset.scene = shown; root.dataset.place = reading ? 'reading' : 'world'; }
    // The scenes built from cubes have canvases of their own, and are loaded by the first reader who chooses them.
    scene.show(shown in stacked ? 'paper' : shown);
    if (shown in stacked) worlds[shown] ||= stacked[shown]().catch(() => null);
    for (const [name, world] of Object.entries(worlds)) world.then(made => { made?.stand?.(reading); made?.show(shown === name); });
    sound.setVolumes({ keys:mood.keyVolume / 100, scene:mood.sceneVolume / 100 });
    sound.setScene(reading && mood.sceneVolume && !globalThis.document?.hidden ? (shown === 'house' && place === 'beach' ? 'sea' : shown) : null);
    if (get('companion')) get('companion').hidden = !mood.companion;
    paintMenu();
  }
  function change(next) { mood = { ...mood, ...next }; saveMood(storage, mood); apply(); if (next.scene) onScene(next.scene); }

  menu?.addEventListener?.('click', event => {
    const button = event.target.closest?.('[data-mood]');
    if (!button) return;
    const { mood:field, value } = button.dataset;
    change({ [field]:field === 'companion' ? !mood.companion : value });
    sound.unlock();
    if (field === 'keys') for (const [i, name] of ['key', 'key', 'space', 'key'].entries()) setTimeout(() => sound.play(mood.keys, name), i * 110);
  });
  menu?.addEventListener?.('input', event => {
    const field = event.target.dataset?.volume;
    if (field) { change({ [field]:Number(event.target.value) }); sound.unlock(); }
  });
  menu?.addEventListener?.('change', event => { if (event.target.dataset?.volume === 'keyVolume') sound.play(mood.keys, 'key'); });
  // A click elsewhere closes the menu, like any other.
  globalThis.document?.addEventListener?.('pointerdown', event => { if (menu?.open && !menu.contains(event.target)) menu.open = false; });
  globalThis.document?.addEventListener?.('visibilitychange', apply);
  get('mood-fullscreen')?.addEventListener?.('click', async () => {
    try { await (globalThis.document.fullscreenElement ? globalThis.document.exitFullscreen() : root.requestFullscreen()); } catch { /* the browser declined */ }
    menu.open = false; returnToText();
  });
  if (get('mood-fullscreen')) get('mood-fullscreen').hidden = !globalThis.document?.fullscreenEnabled;

  const petted = get('companion')?.querySelector?.('.companion-cat');
  // Petting the cat does not take the keyboard away from the text.
  petted?.addEventListener('pointerdown', event => event.preventDefault());
  function pet() { sound.unlock(); sound.play(mood.keys, 'purr'); cat.pose('happy'); cat.say(t('cat.petted')); }
  petted?.addEventListener('click', pet);

  apply();
  return {
    pet,
    scene:() => reading ? mood.scene : 'paper',
    reading:() => reading,
    // The place of the world the reader is in, if not the house.
    at(name) { if (place !== name) { place = name; apply(); } },
    world:() => worlds.house || null,
    choose(name) { change({ scene:name }); },
    house:() => reading && mood.scene === 'house' ? worlds.house : null,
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
      sound.unlock(); sound.play(mood.keys, kind); cat.stroke(kind);
      run = runAfter(run, kind);
      if (kind !== 'error' && kind !== 'erase') worlds.train?.then(train => train?.drive());
      if (kind !== 'error' && kind !== 'erase' && isRunMilestone(run)) { sound.play(mood.keys, 'run'); cat.pose('happy'); cat.say(t('cat.run', { n:run })); }
    },
    sentence() { sound.play(mood.keys, 'sentence'); },
    finished() { cat.pose('happy'); cat.say(t('cat.done')); },
    present() { sound.play(mood.keys, 'present'); cat.pose('happy'); },
    dress(present) { cat.dress(present); },
    // Other readers of the same book sit beside the cat.
    friends(count = friends) {
      // Company is known for as long as the server counts a reader, then has to be heard of again.
      if (count !== friends || count) { clearTimeout(friendsTimer); if (count) friendsTimer = setTimeout(() => this.friends(0), 90000); }
      friends = count;
      const box = get('companion-friends'); if (!box?.querySelector) return;
      box.hidden = !count;
      box.innerHTML = count ? `${Array.from({ length:Math.min(3, count) }, (_, i) => catFace(`friend ${i}`)).join('')}<span></span>` : '';
      if (count) box.querySelector('span').textContent = t('cat.friends', { n:count });
    },
  };
}
