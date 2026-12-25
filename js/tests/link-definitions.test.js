import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import {
  checkDefinitions,
  formatRecord,
  parseLinks,
  readRelations,
} from '../src/meta/links.js';

it('rejects repeated global IDs under different parents, including quoted spellings', () => {
  const links = parseLinks(`inventory:
  first:
    implementations: js
  second:
    'implementations': rust`);
  assert.throws(
    () => checkDefinitions(links),
    /"implementations".*first.*second/u
  );
  assert.throws(
    () => checkDefinitions(parseLinks('(a: x) (a: x)')),
    /Multiple definitions/u
  );
});

it('allows forward, cyclic and repeated references in each independent graph', () => {
  const text = `inventory:
  first:
    implementations js second
  second:
    implementations rust first first
  implementations: relation implementations`;
  for (const links of [parseLinks(text), parseLinks(text)]) {
    checkDefinitions(links);
    const [first, second] = links[0].values;
    assert.equal(first.values[0].id, null);
    assert.equal(second.values[0].values[0].id, 'implementations');
    assert.equal(readRelations([first])[0].values[0].id, 'implementations');
    assert.equal(first.values[0].id, null);
  }
});

it('writes multiple independent records with the same relation and fields', () => {
  const links = parseLinks(
    ['one', 'two'].map((id) => formatRecord('candidate', { id })).join('\n')
  );
  checkDefinitions(links);
  assert.deepEqual(
    readRelations(links).map((row) => row.values[0].values[0].id),
    ['one', 'two']
  );
});
