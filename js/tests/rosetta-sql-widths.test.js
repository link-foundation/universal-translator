import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { vectorWidths } from '../../examples/rosetta/priority/recipe-sql-projection.mjs';

const offsets = ['name', 'offsets'];
const count = ['name', 'count'];
const left = ['length', { array: offsets }];
const right = ['number', '1'];
const value = ['subtract', { left, right }];
const declaration = { kind: 'declare', name: count, value, body: [] };

it('subtracts a sentinel from each offset table length', () => {
  const inputs = new Map([['offsets', { lengths: [4, 1, 0, 1026] }]]);
  const widths = vectorWidths(count, [declaration], inputs);
  assert.deepEqual(widths, [3, 0, -1, 1025]);
});

it('declines to infer a difference after the count changes', () => {
  const inputs = new Map([['offsets', { lengths: [4] }]]);
  const assignment = { kind: 'assign', name: count, value: right, body: [] };
  const items = [declaration, assignment];
  assert.equal(vectorWidths(count, items, inputs), undefined);
});
