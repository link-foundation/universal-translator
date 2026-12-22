// Canonicalize executable definitions without touching unrelated literals,
// whitespace or provenance. The two parsers consume the same link trees.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { formatNested } from 'links-notation';
import { parseLinks } from '../js/src/meta/links.js';

const files = [
  'data/ontology/natural-syntax.lino',
  ...['data/natural', 'examples/natural-definitions', 'examples/rules'].flatMap(
    (path) =>
      readdirSync(path)
        .filter((name) => name.endsWith('.lino'))
        .map((name) => `${path}/${name}`)
  ),
];

const inline = /^( *)([\w-]+: +\([\w-]+:.*)$/gmu;
let changes = 0;
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const nested = source.replace(inline, (_, indent, expression) =>
    formatNested(parseLinks(expression))
      .split('\n')
      .map((line) => indent + line)
      .join('\n')
  );
  if (source !== nested) {
    assert.deepEqual(parseLinks(nested), parseLinks(source), file);
    if (process.argv.includes('--write')) {
      writeFileSync(file, nested);
    }
    changes++;
  }
}
console.log(
  `${files.length} files checked, ${changes} with inline definitions`
);
if (changes && !process.argv.includes('--write')) {
  console.error('Run node scripts/indent-definitions.mjs --write');
  process.exitCode = 1;
}
