// Run from the checkout root. --write converts only unchanged originals.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { Link, formatBinaryDocument } from 'links-notation';
import {
  checkDefinitions,
  parseLinks,
  readRelations,
  relation,
} from '../../js/src/meta/links.js';

const ref = process.argv[2] ?? 'a76b81c1e';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const files = git('ls-tree', '-r', '--name-only', ref, 'docs/case-studies')
  .split('\n')
  .filter((path) => path.endsWith('.lino'));
function convert({ id, values }) {
  return values.length ? relation(id, values.map(convert)) : new Link(id);
}
function migrate(source, links) {
  const [document] = links;
  if (document.id === 'snapshot') {
    return `${formatBinaryDocument([
      new Link('snapshot', document.values.map(convert)),
    ])}\n`;
  }
  if (document.id === 'phrase-frequency') {
    return `${formatBinaryDocument(links.map(convert))}\n`;
  }
  return source.replaceAll(/^( +[\w-]+):/gmu, '$1');
}
let changed = 0;
for (const path of files) {
  const source = git('show', `${ref}:${path}`);
  if (path.endsWith('/upstream-bootstrap.lino')) {
    assert.equal(readFileSync(`${path}.txt`, 'utf8'), source);
    continue;
  }
  const original = parseLinks(source);
  let expected = source;
  try {
    checkDefinitions(original);
  } catch (error) {
    assert.match(error.message, /Multiple definitions/u);
    expected = migrate(source, original);
    changed++;
  }
  const raw = parseLinks(expected);
  checkDefinitions(raw);
  assert.deepEqual(
    expected === source ? raw : readRelations(raw),
    original,
    path
  );
  const current = readFileSync(path, 'utf8');
  if (
    process.argv.includes('--write') &&
    current === source &&
    expected !== source
  ) {
    writeFileSync(path, expected);
  } else {
    assert.equal(current, expected, path);
  }
}
console.log(
  `Verified ${files.length} historical documents, including ${changed} converted networks and one verbatim archive`
);
