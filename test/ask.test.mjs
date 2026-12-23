import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAsk } from '../site/ask.mjs';

function setup() {
  class Node extends EventTarget { textContent = ''; hidden = false; open = false; click() { this.dispatchEvent(new Event('click')); } showModal() { this.open = true; } close() { this.open = false; queueMicrotask(() => this.dispatchEvent(new Event('close'))); } }
  const nodes = Object.fromEntries(['ask-dialog', 'ask-text', 'ask-yes', 'ask-no'].map(id => [id, new Node()]));
  return { nodes, ...createAsk({ get:id => nodes[id], t:key => key }) };
}
test('a yes does the action over once, with its checks made again', () => {
  const { nodes, sure } = setup(); let open = true, done = 0;
  const act = () => { if (!open || !sure('Sure?', act)) return; done++; };
  act(); assert.equal(done, 0); assert.equal(nodes['ask-text'].textContent, 'Sure?'); nodes['ask-yes'].click(); assert.equal(done, 1); assert.equal(nodes['ask-dialog'].open, false);
  act(); nodes['ask-no'].click(); assert.equal(done, 1, 'no is no'); act(); open = false; nodes['ask-yes'].click(); assert.equal(done, 1, 'what no longer holds is not done');
  open = true; act(); assert.equal(done, 1, 'one yes does not answer the next question');
});
test('Escape means no, and does not answer a question that came after', async () => {
  const { nodes, ask, sure } = setup();
  const first = ask('One?'); nodes['ask-dialog'].close(); assert.equal(await first, false);
  let second = 0; const next = () => { if (sure('Two?', next)) second++; };
  const again = ask('One?'); again.then(() => {}); nodes['ask-yes'].click(); next(); await new Promise(resolve => setTimeout(resolve)); assert.equal(nodes['ask-dialog'].open, true); nodes['ask-yes'].click(); assert.equal(second, 1);
});
