// Run with --write to migrate legacy files. Use --baseline=<revision>
// to compare every decoded link against the version before migration.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { Link, formatNested } from 'links-notation';
import {
  parseLinks,
  readRelations,
  relation,
  checkDefinitions,
} from '../../js/src/meta/links.js';

function convert(root) {
  const identities = new Set([root]);
  if (['vocabulary', 'semantic-primes'].includes(root.id)) {
    for (const concept of root.values) {
      identities.add(concept);
    }
  }
  for (const section of root.values) {
    if (section.id === 'definitions') {
      for (const group of section.values) {
        for (const term of group.values) {
          identities.add(term);
        }
      }
    }
  }
  function visit(link) {
    if (!link.values.length) {
      return link;
    }
    const values = link.values.map(visit);
    return identities.has(link)
      ? new Link(link.id, values)
      : relation(link.id, values);
  }
  return visit(root);
}
const baseline = process.argv
  .find((arg) => arg.startsWith('--baseline='))
  ?.slice('--baseline='.length);
let count = 0;
for (const folder of ['data/natural', 'examples/natural-definitions']) {
  for (const file of readdirSync(folder).filter((name) =>
    name.endsWith('.lino')
  )) {
    const path = `${folder}/${file}`;
    const raw = parseLinks(readFileSync(path, 'utf8'));
    const original = readRelations(raw);
    if (baseline) {
      const previous = execFileSync(
        'git',
        ['show', '--end-of-options', `${baseline}:${path}`],
        { encoding: 'utf8' }
      );
      assert.deepEqual(original, readRelations(parseLinks(previous)), path);
    }
    const converted = original.map(convert);
    const text = `${formatNested(converted)}\n`;
    const parsed = parseLinks(text);
    checkDefinitions(parsed);
    assert.deepEqual(parsed, converted, path);
    assert.deepEqual(readRelations(parsed), original, path);
    if (process.argv.includes('--write')) {
      writeFileSync(path, text);
    } else {
      assert.deepEqual(raw, converted, path);
    }
    count++;
  }
}
console.log(count, 'documents preserved all decoded links');
