// Re-encode the local Tree-sitter imports with references. Validate the
// complete grammar and node arrays before replacing either source.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { formatNested, Link } from 'links-notation';
import {
  importTreeSitterData,
  readTreeSitterData,
} from '../../js/src/grammar/tree-sitter-data.js';
import {
  checkDefinitions,
  parseLinks,
  readRelations,
  relation,
} from '../../js/src/meta/links.js';

const root = 'data/grammars';
const read = (file) => readFileSync(file, 'utf8');
function save(path, text) {
  checkDefinitions(parseLinks(text));
  if (process.argv.includes('--write')) {
    writeFileSync(path, text);
  } else {
    assert.equal(text, read(path), path);
  }
}
function report(path) {
  if (!existsSync(path)) {
    return;
  }
  const [document] = readRelations(parseLinks(read(path)));
  const heads = new Set([
    'means',
    'surface',
    'count',
    'production',
    'language',
  ]);
  function convert({ id, values }, depth) {
    const children = values.map((child) => convert(child, depth + 1));
    if (values.length && heads.has(id) && (depth > 1 || id === 'language')) {
      return relation(id, children);
    }
    return new Link(id, children);
  }
  const text = `${formatNested([convert(document, 0)])}\n`;
  assert.deepEqual(readRelations(parseLinks(text)), [document], path);
  save(path, text);
}
for (const name of readdirSync(root)) {
  const dir = `${root}/${name}`;
  const types = `${dir}/node-types.lino`;
  if (!existsSync(types)) {
    continue;
  }
  const path = `${dir}/grammar.lino`;
  const original = readTreeSitterData(read(path), read(types));
  const encode = (value) =>
    JSON.stringify(value, (key, item) =>
      Object.is(item, -0) ? JSON.rawJSON('-0') : item
    );
  const links = importTreeSitterData(
    encode(original.grammar),
    encode(original.nodeTypes)
  );
  assert.deepEqual(
    readTreeSitterData(links.grammar, links.nodeTypes),
    original,
    name
  );
  save(path, links.grammar);
  save(types, links.nodeTypes);
  report(`${dir}/coverage.lino`);
  report(`${dir}/mapping.lino`);
  console.log(
    name,
    Object.keys(original.grammar.rules).length,
    original.nodeTypes.length
  );
}
