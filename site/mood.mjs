// How the reading page looks and sounds, as chosen by the reader.
import { meanings } from './veil.mjs';
const KEY = 'lingtype-mood';
export const scenes = ['house', 'train', 'paper'];
export const keySounds = ['soft', 'typewriter', 'bubble', 'music', 'off'];
// `recall` lets sentences come back with a word missing; `sound` is the sound of the place;
// `around` shows the sentences before and after the one being typed; `voice` reads each new sentence aloud;
// `meaning` is when translations are seen, empty until the reader chooses, and `told` whether they know that they can.
export const defaultMood = { scene:'house', recall:false, keys:'soft', keyVolume:60, sceneVolume:40, sound:true, companion:true, around:true, voice:false, meaning:'', told:false };

const volume = value => Number.isInteger(value) && value >= 0 && value <= 100, flag = value => typeof value === 'boolean';
const valid = { scene:value => scenes.includes(value), recall:flag, keys:value => keySounds.includes(value), keyVolume:volume, sceneVolume:volume, sound:flag, companion:flag, around:flag, voice:flag, meaning:value => value === '' || meanings.includes(value), told:flag };
// A backup made before a field existed is still a good one, and so is one that names a scene since retired.
export function validMood(value) {
  return Boolean(value) && typeof value === 'object' && typeof value.scene === 'string' && Object.entries(valid).every(([field, check]) => field === 'scene' || value[field] === undefined && ['recall', 'sound', 'around', 'voice', 'meaning', 'told'].includes(field) || check(value[field]));
}
export function readMood(storage) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(KEY) || 'null'); } catch { saved = null; }
  // The house used to ask always.
  if (saved?.scene === 'house' && saved.recall === undefined) saved.recall = true;
  return Object.fromEntries(Object.entries(valid).map(([field, check]) => [field, check(saved?.[field]) ? saved[field] : defaultMood[field]]));
}
export function saveMood(storage, mood) {
  try { storage?.setItem(KEY, JSON.stringify(mood)); return true; } catch { return false; }
}
