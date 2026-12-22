// How the reading page looks and sounds, as chosen by the reader.
const KEY = 'lingtype-mood';
export const scenes = ['paper', 'house', 'train', 'rain', 'fire', 'forest', 'sea'];
export const keySounds = ['soft', 'typewriter', 'bubble', 'music', 'off'];
export const defaultMood = { scene:'rain', keys:'soft', keyVolume:60, sceneVolume:40, companion:true };

const volume = value => Number.isInteger(value) && value >= 0 && value <= 100;
const valid = {
  scene:value => scenes.includes(value), keys:value => keySounds.includes(value),
  keyVolume:volume, sceneVolume:volume, companion:value => typeof value === 'boolean',
};
export function validMood(value) {
  return Boolean(value) && typeof value === 'object' && Object.entries(valid).every(([field, check]) => check(value[field]));
}
export function readMood(storage) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(KEY) || 'null'); } catch { saved = null; }
  return Object.fromEntries(Object.entries(valid).map(([field, check]) => [field, check(saved?.[field]) ? saved[field] : defaultMood[field]]));
}
export function saveMood(storage, mood) {
  try { storage?.setItem(KEY, JSON.stringify(mood)); return true; } catch { return false; }
}
