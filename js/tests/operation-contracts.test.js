import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { contracts } from '../../scripts/operation-contracts.mjs';

const data = new URL('../../data/', import.meta.url);
const read = (path) => readFileSync(new URL(path, data), 'utf8');
const source = read('definitions/operations.lino');

it('projects both ordered runtime tables from the ontology and operation links', () => {
  for (const [family, entries] of Object.entries(contracts(source))) {
    const expected = JSON.parse(read(`${family}-operations.json`));
    assert.deepEqual(Object.entries(entries), Object.entries(expected));
  }
});

it('rejects dangling operation, type, argument and ownership links', () => {
  for (const [from, to] of [
    ['library-read-file:', 'missing:'],
    ['result: tcp-stream', 'result: tcp-unknown'],
    ['parameters: path destination', 'parameters: path'],
    ['borrows: stream text', 'borrows: stream content'],
    ['stores: 2', 'stores: 3'],
    ['access: write', 'acces: write'],
  ]) {
    assert.throws(() => contracts(source.replace(from, to)), {
      name: 'AssertionError',
    });
  }
});
