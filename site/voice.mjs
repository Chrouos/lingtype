// Reads English aloud with a voice that lives on the reader's own device, so no text is sent anywhere for it.
// Where there is no such voice, nothing offers to speak.
const GOOD = ['Ava', 'Samantha', 'Allison', 'Aria', 'Jenny', 'Zira', 'Mark', 'David', 'Daniel', 'Karen'];
export function bestVoice(voices) {
  const own = voices.filter(voice => voice.localService !== false && /^en([-_]|$)/i.test(voice.lang || ''));
  const worth = voice => { const named = GOOD.findIndex(name => String(voice.name).includes(name)); return (named < 0 ? 0 : 40 - named) + (/^en[-_]us/i.test(voice.lang) ? 10 : 0) + (voice.default ? 5 : 0); };
  return own.reduce((best, voice) => !best || worth(voice) > worth(best) ? voice : best, null);
}
export function createVoice(speech = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance, changed = () => {}) {
  let voice = null;
  // Browsers find their voices a moment after the page has opened.
  const look = () => { const had = Boolean(voice); try { voice = bestVoice(speech?.getVoices?.() || []); } catch { voice = null; } if (Boolean(voice) !== had) changed(Boolean(voice)); };
  look(); speech?.addEventListener?.('voiceschanged', look);
  // Some never say that they have them.
  if (speech && !voice) for (const wait of [500, 2000, 6000]) setTimeout(() => { if (!voice) look(); }, wait).unref?.();
  return {
    ready:() => Boolean(voice && Utterance),
    say(text, rate = .88) {
      if (!voice || !Utterance || !text) return false;
      speech.cancel(); const words = new Utterance(String(text).replace(/\s+/g, ' ').trim()); words.voice = voice; words.lang = voice.lang; words.rate = rate; speech.speak(words); return true;
    },
    stop() { if (voice) speech.cancel(); },
  };
}
