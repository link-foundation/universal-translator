// Migrate field declarations to relations and check every projected link
// against the input, including glosses, indentation and capture order.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseLinks, readRelations } from '../../js/src/meta/links.js';

const project = (source) => readRelations(parseLinks(source));

function migrate(file, source) {
  const lines = source.split('\n');
  const output = lines.map((line, i) => {
    const field = /^( +)([^ :]+):( .*)?$/u.exec(line);
    if (!field) {
      return line;
    }
    const [, spaces, key, tail = ''] = field;
    // Term and set IDs name declarations. A production or derivation also
    // has its own global name. Support rows refer to existing capabilities.
    if (file === 'natural-syntax') {
      if (spaces.length === 4 && !tail) {
        return line;
      }
    } else if (file !== 'support' && spaces.length === 2) {
      return line;
    }
    const children = lines[i + 1]?.startsWith(`${spaces} `);
    const relation = tail || children ? key + tail : `(${key})`;
    return spaces + relation;
  });
  return output.join('\n');
}

for (const name of ['concepts', 'definitions', 'natural-syntax', 'support']) {
  const path = `data/ontology/${name}.lino`;
  const source = readFileSync(path, 'utf8');
  const result = migrate(name, source);
  assert.deepEqual(project(result), project(source), path);
  assert.equal(migrate(name, result), result);
  if (process.argv.includes('--write') && result !== source) {
    writeFileSync(path, result);
  }
  console.log(
    `${path} verified, ${result === source ? 'current' : 'converted'}`
  );
}
