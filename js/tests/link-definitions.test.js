import { readFileSync } from 'node:fs';
import { resolveReferences } from 'links-notation';
import { parseGrammarLinks, renderGrammarLinks } from '../src/grammar/links.js';
import { checkLinkDocument } from '../../scripts/link-policy.mjs';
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

it('resolves both inventory links and rejects a second definition with both locations', () => {
  const correct =
    'inventory:\n  first:\n    implementations js\n  second:\n    implementations rust\n';
  const broken = correct.replaceAll('implementations ', 'implementations: ');
  assert.deepEqual(checkLinkDocument('inventory.lino', correct), []);
  const { roots, nodes, byId } = resolveReferences(parseLinks(correct));
  const [first, second] = nodes[roots[0]].values;
  const relation = byId.get('implementations');
  for (const [record, language] of [
    [first, 'js'],
    [second, 'rust'],
  ]) {
    const [edge] = nodes[record].values;
    assert.deepEqual(nodes[edge].values, [relation, byId.get(language)]);
  }
  for (const path of ['inventory.lino', 'docs/case-studies/inventory.lino']) {
    const [issue] = checkLinkDocument(path, broken);
    assert.equal(issue.severity, 'error');
    assert.equal(issue.rule, 'duplicate-definition');
    assert.equal(issue.id, 'implementations');
    assert.deepEqual(
      [
        issue.start.line,
        issue.start.column,
        issue.first.line,
        issue.first.column,
      ],
      [5, 5, 3, 5]
    );
  }
  assert.throws(() => resolveReferences(parseLinks(broken)));
});

it('preserves the grammar codec without accepting escaped prose or duplicate grammar IDs', () => {
  const file = 'data/grammar-links.lino';
  const source = readFileSync(file, 'utf8');
  assert.deepEqual(checkLinkDocument(file, source), []);
  assert.equal(renderGrammarLinks(parseGrammarLinks(source)), source);
  assert.throws(
    () => parseGrammarLinks(source.replaceAll('literal %20', "literal ' '")),
    /unescaped character/u
  );
  assert.equal(
    checkLinkDocument('other.lino', 'literal %20')[0].rule,
    'percent-encoding'
  );
  const [issue] = checkLinkDocument(file, `${source}  word: x\n  word: y\n`);
  assert.equal(issue.rule, 'duplicate-definition');
});

it('checks grammar fragments without treating encoded character terminals as prose', () => {
  const file = 'data/grammars/scalar/rattle-antt.lino';
  const source = readFileSync(file, 'utf8');
  assert.deepEqual(checkLinkDocument(file, source), []);
  assert.equal(
    checkLinkDocument(file, `${source}  note %20\n`)[0].rule,
    'percent-encoding'
  );
  assert.equal(
    checkLinkDocument('other.lino', source)[0].rule,
    'percent-encoding'
  );
});
