import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompany } from '../site/company.mjs';

const company = () => createCompany({ visitor:'a'.repeat(32), name:() => 'R', look:() => '000000', carrying:() => ({}), changed() {} });

test('an invitation said twice keeps its one button', () => {
  const here = company(), id = 'b'.repeat(16);
  here.mention(id, '', 'Come in', false, 'home:abcd1234'); here.mention(id, '', 'Come in', false, 'home:abcd1234');
  assert.deepEqual(here.said().map(line => line.join), ['home:abcd1234']);
});

test('only the latest invitation of somebody can be answered', () => {
  const here = company(), id = 'b'.repeat(16);
  here.mention(id, '', 'Read along', false, `${'c'.repeat(32)}:0:1`); here.mention(id, '', 'Come in', false, 'home:abcd1234');
  assert.deepEqual(here.said().map(line => line.join), ['', 'home:abcd1234']);
});
