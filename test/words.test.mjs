import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('words kept in several files never go by the same name', async () => {
  const main = new Set([...readFileSync(new URL('../site/i18n.mjs', import.meta.url), 'utf8').matchAll(/'([\w.]+)':'/g)].map(one => one[1])), from = {};
  for (const file of readdirSync(new URL('../site', import.meta.url)).filter(name => name.endsWith('-words.mjs'))) for (const [language, words] of Object.entries((await import(`../site/${file}`)).default)) for (const key of Object.keys(words)) {
    assert.ok(!main.has(key), `${key} of ${file} is in i18n.mjs too`); assert.ok(!from[key] || from[key] === file, `${key} is in ${from[key]} and ${file} (${language})`); from[key] = file;
  }
  assert.ok(Object.keys(from).length > 50);
});
