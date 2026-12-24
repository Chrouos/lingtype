import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../site/style.css', import.meta.url), 'utf8');
const luminance = hex => {
  const [r, g, b] = hex.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3').match(/../g).map(part => { const c = parseInt(part, 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b;
};
const ratio = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + .05) / (low + .05); };
// What a rule sets the property to, in the first rule that starts with this text and sets it.
function value(rule, property) {
  for (let at = css.indexOf(rule); at >= 0; at = css.indexOf(rule, at + 1)) {
    const found = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)).match(new RegExp(`(?:^|[;\\s])${property}:([^;]+)`));
    if (found) return found[1].trim();
  }
  assert.fail(`${rule} sets no ${property}`);
}
const atLeast = (least, ink, ground, what) => assert.ok(ratio(ink, ground) >= least, `${what}: ${ink} on ${ground} is ${ratio(ink, ground).toFixed(2)}:1, not ${least}:1`);

const page = ':root[data-place="world"] main>.view:not(.world){color-scheme', dialog = ':root[data-place] dialog:not(.recall){';
const shelf = ':root[data-place="world"] main>:is(#view-shelf,#view-public:has(#public-detail[hidden])){--row', history = ':root[data-place="world"] main>#view-history{';
const board = '.board{--ring', wood = value(board, 'background').match(/linear-gradient\(90deg.*$/)[0].match(/#[0-9a-f]{6}/g);

test('the focus ring shows on every ground it lies on', () => {
  const rings = [...css.matchAll(/:is\(button,input,select,textarea,summary,a\):focus-visible\{outline:3px solid ([^;]+);/g)].map(match => match[1]);
  assert.deepEqual(rings, ['var(--ring,var(--text))']);
  for (const rule of [page, dialog]) atLeast(3, value(rule, '--text'), value(rule, '--ground'), rule);
  atLeast(3, value(shelf, '--text'), value(shelf, 'background'), 'shelf');
  atLeast(3, value('.recall{--key', '--text'), value(':root{--night', '--night'), 'dark dialog');
  atLeast(3, value(page, '--text'), value(history, 'background'), 'backup panel');
  for (const stop of wood) atLeast(3, value(board, '--ring'), stop, 'board');
  assert.equal(value('.quest{', '--ring'), 'var(--text)');
  atLeast(3, value(board, '--text'), value(board, '--surface'), 'notice on the board');
});

test('text on the history board and its backup panel can be read', () => {
  atLeast(4.5, value('#view-history>.panel{', '--muted'), value(history, 'background'), 'backup note');
  assert.equal(wood.length, 3);
  for (const stop of wood) for (const rule of ['.board .message{', '.board .sign-note{']) atLeast(4.5, value(rule, 'color'), stop, rule);
});

test('faint text can be read and stays quieter than muted text', () => {
  for (const rule of [':root{\n  color-scheme:light', ':root{\n  color-scheme:dark', page, dialog, '.turn-stage{--text']) {
    const [faint, muted, ground] = ['--faint', '--muted', '--ground'].map(name => value(rule, name));
    atLeast(4.5, faint, ground, rule);
    assert.ok(ratio(faint, ground) < ratio(muted, ground), rule);
  }
  atLeast(4.5, value(board, '--faint'), value(board, '--surface'), 'board');
});
