// Convert the first graph document from PR 82, then prove that its named
// terms and structural applications have the same operands in the same order.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Link, formatNested } from 'links-notation';
import { catalog, render } from '../../js/src/questions/catalog.js';
import { parseLinks, relation } from '../../js/src/meta/links.js';

const path = 'data/translation/questions.lino';
const fromGit = (file) =>
  execFileSync('git', ['show', file], { encoding: 'utf8' });
const firstGraph = '371f170a0b29d7b7a0c31b0e28903c9ed5657d7c';
const [source] = parseLinks(fromGit(`${firstGraph}:${path}`));
const terms = new Set([source]);
for (const section of source.values) {
  if (section.id === 'definitions') {
    for (const kind of section.values) {
      for (const term of kind.values) {
        terms.add(term);
      }
    }
  } else if (['bindings', 'variants'].includes(section.id)) {
    for (const term of section.values) {
      terms.add(term);
    }
  }
}

function convert(link) {
  if (!link.values.length) {
    return link;
  }
  const args = link.values.map(convert);
  if (terms.has(link)) {
    return new Link(link.id, args);
  }
  return relation(link.id, args);
}

const converted = convert(source);
const text = `${formatNested([converted])}\n`;
assert.deepEqual(parseLinks(text), [converted]);
assert.equal(readFileSync(path, 'utf8'), text);
console.log('Preserved all applications and', terms.size, 'named definitions');

// Both former JSON catalogs are read from this PR's history, so the
// experiment needs a full checkout containing the original graph commit.
function initial(file) {
  return JSON.parse(fromGit(`${firstGraph}^:data/translation/${file}.json`));
}
const original = initial('questions');
const context = initial('question-context');
let count = 0;
function compare(graph, previous, selector = '@m.@f') {
  assert.deepEqual(Object.keys(graph).sort(), Object.keys(previous).sort());
  for (const [id, expected] of Object.entries(previous)) {
    assert.equal(render(graph[id], selector), expected, id);
    count++;
  }
}
compare(catalog.model, original.model);
compare(catalog.queries, original.queries);
compare(catalog.natural, context.natural);
assert.deepEqual(catalog.names, context.names);
for (const [i, binding] of context.bindings.entries()) {
  const current = catalog.bindings[i];
  assert.equal(current.api, binding.api);
  assert.equal(current.path, binding.path);
  assert.equal(current.description, binding.description);
  compare(current.code, binding.code, binding.path);
}
for (const [id, service] of Object.entries(context.services)) {
  assert.equal(catalog.services[id].description, service.description);
  compare(catalog.services[id].code, service.code);
}
assert.equal(count, 106);
console.log(
  count,
  'expressions identical, all titles and descriptions identical'
);
