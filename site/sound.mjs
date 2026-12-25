// Typing sounds and the sound of each scene, made here with Web Audio so there
// are no recordings to download or license. Nothing plays before a key is
// pressed: browsers only allow sound after the reader has done something.

// A short loop of each scene, as samples. The last second is blended into the
// first so the loop has no audible seam.
const LOOP_SECONDS = 12, BLEND_SECONDS = 1, LOOP_RATE = 32000;
const lowpass = (rate, cutoff) => { const k = 1 - Math.exp(-2 * Math.PI * cutoff / rate); let y = 0; return x => y += k * (x - y); };
// Many short sounds at random moments: raindrops, sparks.
function scatter(samples, rate, random, perSecond, make) {
  for (let i = 0; i < samples.length / rate * perSecond; i++) {
    const start = Math.floor(random() * samples.length), grain = make();
    for (let n = 0; n < grain.length; n++) samples[(start + n) % samples.length] += grain(n);
  }
}
const grain = (length, value) => Object.defineProperty(value, 'length', { value:Math.floor(length) });
// Short sounds put at one moment: a knock, a pencil stroke, a page turned, a cup.
function knock(samples, rate, random, at, pitch, loud) { const start = Math.floor(at * rate); for (let n = 0; n < rate * .03 && start + n < samples.length; n++) samples[start + n] += Math.sin(2 * Math.PI * pitch * n / rate) * loud * Math.exp(-n / rate * 220); }
function stroke(samples, rate, random, at, long, pitch, loud) { const start = Math.floor(at * rate), high = lowpass(rate, pitch), low = lowpass(rate, pitch / 3); for (let n = 0; n < rate * long && start + n < samples.length; n++) { const x = high(random() * 2 - 1); samples[start + n] += (x - low(x)) * loud * Math.sin(Math.PI * n / (rate * long)); } }
function pages(samples, rate, random, every, loud) { for (let time = 1; time < samples.length / rate - 1; time += every * (.6 + random() * .8)) { stroke(samples, rate, random, time, .28, 3600, loud); stroke(samples, rate, random, time + .24, .12, 2200, loud * 1.2); } }
function clinks(samples, rate, random, perSecond, pitches, loud) { scatter(samples, rate, random, perSecond, () => { const pitch = pitches[Math.floor(random() * pitches.length)] * (.97 + random() * .06), high = loud * (.4 + random() * .6); return grain(rate * .5, n => (Math.sin(2 * Math.PI * pitch * n / rate) + .4 * Math.sin(2 * Math.PI * pitch * 2.7 * n / rate)) * high * Math.exp(-n / rate * 14)); }); }
export const places = ['house', 'map', 'library', 'classroom', 'cafe', 'bookstore', 'beach', 'camp', 'stars', 'greenhouse', 'aquarium', 'pavilion', 'train', 'station', 'market'];
const ambience = {
  // The inside of a night train: a low rumble, and wheels over a joint in the rails twice every one and a half seconds.
  train(samples, rate, random) {
    const rumble = lowpass(rate, 120), air = lowpass(rate, 700);
    for (let i = 0; i < samples.length; i++) { const x = random() * 2 - 1; samples[i] = rumble(x) * .75 + air(x) * .035; }
    for (let time = 0; time < samples.length / rate - .3; time += 1.5) for (const [after, loud] of [[0, .13], [.17, .1]]) {
      const start = Math.floor((time + after) * rate), tone = lowpass(rate, 520);
      for (let n = 0; n < rate * .09; n++) samples[start + n] += tone(random() * 2 - 1) * loud * 4 * Math.exp(-n / rate * 55);
    }
  },
  rain(samples, rate, random) {
    const soft = lowpass(rate, 2600), low = lowpass(rate, 320);
    for (let i = 0; i < samples.length; i++) { const x = random() * 2 - 1; samples[i] = (x - low(x)) * .03 + soft(x) * .1; }
    scatter(samples, rate, random, 26, () => {
      const pitch = 900 + random() * 2600, loud = .015 + random() * .05;
      return grain(rate * .03, n => Math.sin(2 * Math.PI * pitch * n / rate) * loud * Math.exp(-n / rate * 190));
    });
  },
  fire(samples, rate, random) {
    const rumble = lowpass(rate, 170), breath = lowpass(rate, 1.2);
    for (let i = 0; i < samples.length; i++) samples[i] = rumble(random() * 2 - 1) * (.75 + breath(random() * 2 - 1) * 14);
    scatter(samples, rate, random, 9, () => {
      const loud = .03 + random() ** 3 * .3, tone = lowpass(rate, 1500 + random() * 5000);
      return grain(rate * .025, n => tone(random() * 2 - 1) * loud * Math.exp(-n / rate * 260));
    });
  },
  // Voices too far off to follow, and now and then a cup set down.
  cafe(samples, rate, random) {
    const voices = Array.from({ length:7 }, (_, i) => ({ body:lowpass(rate, 260 + i * 70), rough:lowpass(rate, 900 + i * 160), pace:.23 + i * .11, beat:i * 1.7, talk:lowpass(rate, 5) })), room = lowpass(rate, 500);
    for (let i = 0; i < samples.length; i++) { const time = i / rate; let sum = room(random() * 2 - 1) * .1; for (const v of voices) { const x = random() * 2 - 1, r = v.rough(x), open = Math.max(0, Math.sin(time * v.pace * 6.28 + v.beat)) * (.5 + 28 * Math.abs(v.talk(random() * 2 - 1))); sum += (r - v.body(r)) * open * .16; } samples[i] = sum; }
    clinks(samples, rate, random, .7, [2300, 3100, 3700], .045);
  },
  // A clock, pencils, and the hush of a room at work.
  classroom(samples, rate, random) {
    const hush = lowpass(rate, 600); for (let i = 0; i < samples.length; i++) samples[i] = hush(random() * 2 - 1) * .12;
    for (let tick = 0; tick < samples.length / rate - .1; tick++) knock(samples, rate, random, tick, tick % 2 ? 2100 : 1700, .09);
    for (let time = .4; time < samples.length / rate - 1.4; time += 1.1 + random() * 1.4) for (let k = 0; k < 3 + random() * 4; k++) stroke(samples, rate, random, time + k * .16, .11, 3200, .09);
  },
  library(samples, rate, random) { const hush = lowpass(rate, 340); for (let i = 0; i < samples.length; i++) samples[i] = hush(random() * 2 - 1) * .2; pages(samples, rate, random, 4.5, .1); for (let tick = 0; tick < samples.length / rate - .1; tick += 2) knock(samples, rate, random, tick, 700, .07); },
  bookstore(samples, rate, random) { const hush = lowpass(rate, 480); for (let i = 0; i < samples.length; i++) samples[i] = hush(random() * 2 - 1) * .16; pages(samples, rate, random, 2.4, .13); clinks(samples, rate, random, .12, [1568, 2093], .06); },
  beach(samples, rate, random) { ambience.sea(samples, rate, random); },
  camp(samples, rate, random) { const wood = new Float32Array(samples.length); ambience.forest(wood, rate, random); ambience.fire(samples, rate, random); for (let i = 0; i < samples.length; i++) samples[i] = samples[i] * .8 + wood[i] * .45; },
  // High ground at night: slow wind, one far cricket.
  stars(samples, rate, random) { const wind = lowpass(rate, 260), air = lowpass(rate, 1300); for (let i = 0; i < samples.length; i++) { const time = i / rate, x = random() * 2 - 1, gust = .55 + .45 * Math.sin(2 * Math.PI * time / 12), at = time % 1.5; samples[i] = wind(x) * .5 * gust + air(x) * .03 * gust + (at < .3 ? Math.sin(2 * Math.PI * 4100 * time) * Math.max(0, Math.sin(2 * Math.PI * 24 * at)) * Math.sin(Math.PI * at / .3) * .009 : 0); } },
  greenhouse(samples, rate, random) {
    const water = lowpass(rate, 1500), low = lowpass(rate, 300); for (let i = 0; i < samples.length; i++) { const x = random() * 2 - 1, w = water(x); samples[i] = (w - low(w)) * .13; }
    scatter(samples, rate, random, 5, () => { const pitch = 700 + random() * 900, loud = .03 + random() * .04; return grain(rate * .09, n => Math.sin(2 * Math.PI * pitch * (1 + n / rate * 6) * n / rate) * loud * Math.exp(-n / rate * 45)); });
    // Small birds, three or four notes at a time.
    for (let time = 1; time < samples.length / rate - 2; time += 2.2 + random() * 2) { const pitch = 2600 + random() * 1500; for (let k = 0; k < 3 + random() * 2; k++) { const start = Math.floor((time + k * .15) * rate); for (let n = 0; n < rate * .09; n++) { const u = n / rate / .09; samples[start + n] += Math.sin(2 * Math.PI * (pitch + 500 * Math.sin(u * 3)) * n / rate) * Math.sin(Math.PI * u) * .028; } } }
  },
  aquarium(samples, rate, random) {
    const deep = lowpass(rate, 150), soft = lowpass(rate, 420); for (let i = 0; i < samples.length; i++) { const x = random() * 2 - 1; samples[i] = deep(x) * (.6 + .2 * Math.sin(2 * Math.PI * i / rate / 6)) + soft(x) * .08; }
    for (let time = .5; time < samples.length / rate - 1; time += .5 + random() * 1.3) for (let k = 0; k < 2 + random() * 5; k++) { const start = Math.floor((time + k * .07) * rate), pitch = 260 + random() * 420; for (let n = 0; n < rate * .06; n++) samples[start + n] += Math.sin(2 * Math.PI * pitch * (1 + n / rate * 9) * n / rate) * Math.exp(-n / rate * 60) * .06; }
  },
  // A park at night: crickets, stones set down on a board, and a bamboo pipe that fills and tips over.
  pavilion(samples, rate, random) {
    const wood = new Float32Array(samples.length), water = lowpass(rate, 1900), low = lowpass(rate, 500); ambience.forest(wood, rate, random);
    for (let i = 0; i < samples.length; i++) { const x = random() * 2 - 1, w = water(x); samples[i] = wood[i] * .42 + (w - low(w)) * .035; }
    for (let time = .5; time < samples.length / rate - .4; time += .7 + random() * 1.9) { knock(samples, rate, random, time, 1250 + random() * 500, .2); knock(samples, rate, random, time + .004, 420, .16); }
    for (const time of [3, 9]) { const start = Math.floor(time * rate); for (let n = 0; n < rate * .35; n++) samples[start + n] += (Math.sin(2 * Math.PI * 330 * n / rate) + .5 * Math.sin(2 * Math.PI * 845 * n / rate)) * .15 * Math.exp(-n / rate * 24); }
  },
  // The train at rest: steam let go in long breaths, an engine that ticks over, steps on the stones.
  station(samples, rate, random) {
    const deep = lowpass(rate, 130), steam = lowpass(rate, 5200), low = lowpass(rate, 1500);
    for (let i = 0; i < samples.length; i++) { const at = i / rate % 4 / 4, x = random() * 2 - 1, s = steam(x), beat = Math.max(0, Math.sin(2 * Math.PI * i / rate)) ** 6; samples[i] = deep(x) * (.28 + .4 * beat) + (s - low(s)) * (at < .4 ? Math.sin(Math.PI * at / .4) ** 2 * .1 : .006); }
    for (let time = 1.4; time < samples.length / rate - 1.6; time += 3.1 + random()) for (let k = 0; k < 3; k++) knock(samples, rate, random, time + k * .46, 240 + k % 2 * 40, .13);
  },
  // Voices, something frying, dishes, and a tune from a far stall.
  market(samples, rate, random) {
    ambience.cafe(samples, rate, random); const fat = lowpass(rate, 6500), low = lowpass(rate, 2600);
    for (let i = 0; i < samples.length; i++) { const x = random() * 2 - 1, f = fat(x); samples[i] = samples[i] * .85 + (f - low(f)) * (.045 + .03 * Math.sin(2 * Math.PI * i / rate / 4)); }
    scatter(samples, rate, random, 14, () => { const loud = .02 + random() ** 2 * .06, tone = lowpass(rate, 4200); return grain(rate * .012, n => tone(random() * 2 - 1) * loud * 3 * Math.exp(-n / rate * 320)); });
    [0, 7, 4, 9, 12, 9, 7, 4, 2, 4, 7, 0, 2, 9, 7, 4].forEach((step, i) => { const start = Math.floor((.3 + i * .72) * rate), pitch = 392 * 2 ** (step / 12); for (let n = 0; n < rate * .6 && start + n < samples.length; n++) samples[start + n] += (Math.sin(2 * Math.PI * pitch * n / rate) + .35 * Math.sin(4 * Math.PI * pitch * n / rate)) * .022 * Math.min(1, n / rate * 90) * Math.exp(-n / rate * 7); });
  },
  // The road runs through the open sky.
  map(samples, rate, random) { ambience.stars(samples, rate, random); },
  // The house has a hearth.
  house(samples, rate, random) { ambience.fire(samples, rate, random); },
  forest(samples, rate, random) {
    const wind = lowpass(rate, 420);
    for (let i = 0; i < samples.length; i++) {
      const time = i / rate; let chirps = 0;
      // Three crickets, each with its own pitch and rhythm; whole cycles per loop keep them in step.
      for (const [pitch, every, offset] of [[4300, 1.2, 0], [4750, 1.5, .5], [3900, 2, 1.1]]) {
        const at = (time + offset) % every;
        if (at < .36) chirps += Math.sin(2 * Math.PI * pitch * time) * Math.max(0, Math.sin(2 * Math.PI * 25 * at)) * Math.sin(Math.PI * at / .36) * .016;
      }
      samples[i] = wind(random() * 2 - 1) * (.28 + .12 * Math.sin(2 * Math.PI * time / 6)) + chirps;
    }
  },
  sea(samples, rate, random) {
    const deep = lowpass(rate, 380), foam = lowpass(rate, 2400);
    for (let i = 0; i < samples.length; i++) {
      // A wave rolls in every six seconds: quick to rise, slow to draw back.
      const at = (i / rate % 6) / 6, swell = at < .3 ? Math.sin(at / .3 * Math.PI / 2) : Math.cos((at - .3) / .7 * Math.PI / 2);
      const x = random() * 2 - 1;
      samples[i] = deep(x) * (.18 + .4 * swell) + foam(x) * .17 * swell ** 2;
    }
  },
};
export function renderAmbience(scene, rate = LOOP_RATE, random = Math.random) {
  if (!ambience[scene]) return null;
  const length = LOOP_SECONDS * rate, blend = BLEND_SECONDS * rate, long = new Float32Array(length + blend);
  ambience[scene](long, rate, random);
  const loop = long.slice(0, length);
  for (let i = 0; i < blend; i++) { const k = i / blend; loop[i] = long[i] * Math.sqrt(k) + long[length + i] * Math.sqrt(1 - k); }
  return loop;
}

// The music box walks through this phrase, one note per key, in a pentatonic scale so any rhythm sounds right.
const PHRASE = [0, 4, 7, 9, 7, 4, 2, 4, 7, 12, 9, 7, 4, 2, 0, 2, 4, 9, 12, 14, 12, 9, 7, 4];
const semitones = (base, steps) => base * 2 ** (steps / 12);

export function createSound(AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext) {
  let context = null, keys, scene, noise, note = 0, wanted = [], volumes = { keys:.6, scene:.4 };
  const loops = new Map(), playing = new Map();

  function open() {
    if (!AudioContextClass) return false;
    if (!context) {
      try { context = new AudioContextClass({ latencyHint:'interactive' }); } catch { AudioContextClass = null; return false; }
      const limiter = context.createDynamicsCompressor(); limiter.connect(context.destination);
      keys = context.createGain(); keys.connect(limiter);
      scene = context.createGain(); scene.connect(limiter);
      setVolumes(volumes);
      noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    // Safari also reports "interrupted", after a call for example.
    if (context.state !== 'running') context.resume().catch(() => {});
    return true;
  }
  function envelope(at, loud, length, attack = .001) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, loud), at + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, at + attack + length);
    gain.connect(keys);
    return gain;
  }
  function tone({ from, to = from, loud, length, type = 'sine', delay = 0, attack }) {
    const at = context.currentTime + delay, wave = context.createOscillator();
    wave.type = type; wave.frequency.setValueAtTime(from, at);
    if (to !== from) wave.frequency.exponentialRampToValueAtTime(to, at + length);
    wave.connect(envelope(at, loud, length, attack)); wave.start(at); wave.stop(at + length + .05);
  }
  function click({ pitch, loud, length, width = 1, type = 'bandpass', delay = 0 }) {
    const at = context.currentTime + delay, source = context.createBufferSource(), filter = context.createBiquadFilter();
    source.buffer = noise; filter.type = type; filter.frequency.value = pitch; filter.Q.value = width;
    source.connect(filter); filter.connect(envelope(at, loud, length));
    source.start(at, Math.random() * .4, length + .05);
  }
  // No two presses of a real key sound the same.
  const vary = (value, by = .08) => value * (1 + (Math.random() * 2 - 1) * by);
  const chime = steps => steps.forEach((step, i) => tone({ from:semitones(659.26, step), loud:.09, length:.5, delay:i * .07, attack:.004 }));
  const common = {
    error() { tone({ from:170, to:110, loud:.22, length:.09, type:'triangle' }); },
    erase() { click({ pitch:vary(900), loud:.16, length:.03 }); },
    sentence() { chime([0, 7]); },
    run() { chime([0, 4, 7, 12]); },
    present() { chime([0, 4, 7, 12, 16, 19]); },
    // Things to be tried out in the world: a tune on the piano, water, and wood in a fire.
    tune() { PHRASE.slice(0, 12).forEach((step, i) => { const pitch = semitones(392, step), delay = i * .19; tone({ from:pitch, loud:.15, length:.7, delay, attack:.004 }); tone({ from:pitch * 2, loud:.04, length:.3, delay }); }); },
    splash() { for (let i = 0; i < 7; i++) { click({ pitch:vary(1900, .5), loud:.2, length:.05, delay:i * .06 }); tone({ from:vary(700, .4), to:1500, loud:.05, length:.07, delay:i * .07 }); } },
    crackle() { for (let i = 0; i < 12; i++) click({ pitch:vary(2400, .6), loud:.32, length:.012, width:3, delay:i * .11 * (.6 + Math.random() * .8) }); click({ pitch:260, loud:.5, length:.9, type:'lowpass' }); },
    clack() { for (const [delay, pitch] of [[0, 1500], [.16, 1250], [.5, 1700]]) { click({ pitch, loud:.5, length:.03, width:5, delay }); tone({ from:pitch / 3, loud:.14, length:.05, delay }); } },
    whistle() { for (const [delay, length] of [[0, .28], [.42, .8]]) for (const pitch of [587, 740, 880]) tone({ from:pitch * .97, to:pitch, loud:.05, length, delay, attack:.05, type:'triangle' }); click({ pitch:5200, loud:.12, length:.9, width:.5 }); },
    purr() { for (let i = 0; i < 14; i++) click({ pitch:120, loud:.5, length:.03, delay:i * .042, type:'lowpass' }); },
  };
  const voices = {
    soft: { ...common,
      key() { click({ pitch:vary(1500), loud:.5, length:.022, width:.8 }); tone({ from:vary(190), to:85, loud:.34, length:.05 }); },
      space() { click({ pitch:vary(800), loud:.5, length:.03, width:.7 }); tone({ from:vary(125), to:60, loud:.45, length:.08 }); },
    },
    typewriter: { ...common,
      key() { click({ pitch:vary(3400), loud:.7, length:.014, width:.6 }); click({ pitch:vary(1300), loud:.55, length:.03, width:4, delay:.004 }); tone({ from:vary(240), to:130, loud:.16, length:.03, type:'triangle' }); },
      space() { click({ pitch:vary(1000), loud:.6, length:.03, width:2 }); tone({ from:vary(150), to:80, loud:.25, length:.05, type:'triangle' }); },
      // The bell at the end of a line.
      sentence() { for (const [ratio, loud] of [[1, .1], [2.76, .045], [5.4, .02]]) tone({ from:2093 * ratio, loud, length:1.1 / ratio ** .5, attack:.002 }); },
    },
    bubble: { ...common,
      key() { const base = semitones(420, PHRASE[Math.floor(Math.random() * PHRASE.length)] / 2); tone({ from:base, to:base * 2.1, loud:.24, length:.06 }); },
      space() { tone({ from:260, to:620, loud:.26, length:.09 }); },
    },
    music: { ...common,
      key() { const pitch = semitones(523.25, PHRASE[note++ % PHRASE.length]); tone({ from:pitch, loud:.17, length:.55, attack:.003 }); tone({ from:pitch * 4, loud:.03, length:.14 }); },
      space() { tone({ from:semitones(261.63, [0, 7, 9, 5][Math.floor(note / 8) % 4]), loud:.13, length:.8, attack:.006 }); },
      sentence() { chime([0, 5, 9]); },
    },
  };
  // Making a loop takes a moment, so it happens while the page is idle, not on a key press.
  const later = globalThis.requestIdleCallback ?? (run => setTimeout(run, 0));
  function prepare(name) {
    if (loops.has(name)) return;
    loops.set(name, null);
    later(() => { loops.set(name, [0, 1].map(() => renderAmbience(name, LOOP_RATE))); syncScene(); });
  }
  function bufferOf(name) {
    const channels = loops.get(name), buffer = context.createBuffer(2, channels[0].length, LOOP_RATE);
    channels.forEach((samples, i) => buffer.getChannelData(i).set(samples));
    return buffer;
  }
  function fade(gain, to, seconds) {
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(to, now + seconds);
  }
  function syncScene() {
    if (!context) return;
    for (const [name, { gain, source }] of playing) if (!wanted.includes(name)) { fade(gain, 0, .8); source.stop(context.currentTime + .9); playing.delete(name); }
    for (const name of wanted) {
      if (playing.has(name) || !loops.get(name)) continue;
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = bufferOf(name); source.loop = true; gain.gain.value = 0;
      source.connect(gain); gain.connect(scene); source.start();
      playing.set(name, { source, gain }); fade(gain, 1, 2.5);
    }
  }
  function setVolumes(next) {
    volumes = next;
    if (!context) return;
    // Loudness is heard on a curve, so half way along the slider sounds like half.
    keys.gain.value = volumes.keys ** 1.7 * 1.6; scene.gain.value = volumes.scene ** 1.7 * 1.6;
  }
  return {
    // Called from a key press or click, which is what allows sound to begin.
    unlock() { if (open()) syncScene(); },
    play(voice, name) { if (voices[voice] && volumes.keys && open()) voices[voice][name]?.(); },
    // What to hear from now on, all at once; nothing for silence. It waits for unlock.
    setScene(names) { wanted = AudioContextClass ? names.filter(name => ambience[name]) : []; wanted.forEach(prepare); syncScene(); },
    setVolumes,
  };
}
