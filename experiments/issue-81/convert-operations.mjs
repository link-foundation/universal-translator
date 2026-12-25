// One-time import. Validate against both shipped views before writing.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { ontology } from '../../js/src/meta/ontology.js';
import { contracts } from '../../scripts/operation-contracts.mjs';

const read = (file) =>
  JSON.parse(readFileSync(`data/${file}-operations.json`, 'utf8'));
const io = read('io');
const collection = read('collection');
const lines = ['operations:'];
const emit = (name, fields) => {
  lines.push(`  library-${name}:`);
  for (const [key, value] of Object.entries(fields)) {
    const literal = Array.isArray(value) ? value.join(' ') : String(value);
    if (literal) {
      lines.push(
        `    ${key}: ${literal.includes(':') ? `'${literal}'` : literal}`
      );
    }
  }
};
for (const [kind, { name, ...row }] of Object.entries(io)) {
  if (
    ontology()
      .get(kind)
      .keys.some((entry) => entry.key === 'yields')
  ) {
    delete row.result;
  }
  if (row.borrows) {
    row.borrows = row.borrows.length
      ? row.borrows.map((n) => row.parameters[n])
      : 'none';
  }
  emit(name, row);
}
for (const [name, row] of Object.entries(collection)) {
  emit(name, row);
}
const source = `${lines.join('\n')}\n`;
assert.deepEqual(contracts(source), { io, collection });
writeFileSync('data/definitions/operations.lino', source);
console.log(
  `Matched ${Object.keys(io).length} I/O and ${Object.keys(collection).length} collection contracts`
);
