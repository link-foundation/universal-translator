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

it('checks later rebindings after lowered statements without a body', () => {
  const inputs = new Map([['offsets', { lengths: [4] }]]);
  const leaf = { kind: 'print-line', value: right };
  assert.deepEqual(vectorWidths(count, [declaration, leaf], inputs), [3]);
  const write = { kind: 'assign', name: count, value: right };
  assert.equal(
    vectorWidths(
      count,
      [declaration, leaf, { kind: 'if', body: [write] }],
      inputs
    ),
    undefined
  );
});

it('uses a copied numeric field only at entry and while unchanged', () => {
  const field = {
    ...declaration,
    value: ['element', { array: offsets, index: ['number', '0'] }],
  };
  const inputs = new Map([
    [
      'offsets',
      {
        rows: [
          [7, 1],
          [5, 2],
        ],
      },
    ],
  ]);
  const write = { kind: 'assign', name: count, value: right };
  assert.deepEqual(vectorWidths(count, [field], inputs), [7, 5]);
  assert.equal(vectorWidths(count, [field, write], inputs), undefined);
  assert.equal(
    vectorWidths(count, [{ kind: 'print-line', value: right }, field], inputs),
    undefined
  );
  assert.equal(
    vectorWidths(count, [field], new Map([['offsets', { rows: [[]] }]])),
    undefined
  );
});
