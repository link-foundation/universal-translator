// Canonicalize executable definitions without touching unrelated literals,
// whitespace or provenance. The two parsers consume the same link trees.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { formatNested } from 'links-notation';
import { parseLinks } from '../js/src/meta/links.js';
import {
  formatRules,
  readRules,
} from '../js/src/translation/rules-notation.js';

const grammars = JSON.parse(readFileSync('data/grammars/sources.json', 'utf8'));
const catalogMappings = 'data/grammars/catalog-mappings.lino';
const reports = Object.keys(grammars).flatMap((language) =>
  ['mapping', 'coverage'].map(
    (name) => `data/grammars/${language}/${name}.lino`
  )
);
const files = [
  ...reports,
  catalogMappings,
  'data/translation/referents.lino',
  'data/ontology/natural-syntax.lino',
  ...['data/natural', 'examples/natural-definitions', 'examples/rules'].flatMap(
    (path) =>
      readdirSync(path)
        .filter((name) => name.endsWith('.lino'))
        .map((name) => `${path}/${name}`)
  ),
];

function indent(file, source) {
  if (file === catalogMappings || reports.includes(file)) {
    return `${formatNested(parseLinks(source))}\n`;
  }
  // Keep the grouping of anonymous expressions in Relative Meta Logic.
  const declarations = source.replace(/^\((.+)\)$/gmu, '$1');
  const inline = /^( *)([\w-]+: +\([\w-]+:.*)$/gmu;
  return declarations.replace(inline, (_, indent, expression) =>
    formatNested(parseLinks(expression))
      .split('\n')
      .map((line) => indent + line)
      .join('\n')
  );
}

let changes = 0;
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  // A legacy grouped rule and a named rule have different link shapes.
  // Compare their decoded stages and field values before writing.
  const rules = file.startsWith('examples/rules/');
  const read = rules ? readRules : parseLinks;
  const nested = rules ? formatRules(read(source)) : indent(file, source);
  if (source !== nested) {
    assert.deepEqual(read(nested), read(source), file);
    console.log(file);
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
