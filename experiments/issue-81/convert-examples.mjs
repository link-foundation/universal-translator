// Convert independent examples and the original profile order. Reject
// changes to any source character or to the order used by the digests.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { parseLinks, references } from '../../js/src/meta/links.js';

const quote = (line) =>
  !line ? 'blank-line' : `'${line.replaceAll("'", "''")}'`;
const read = (file) =>
  JSON.parse(
    execFileSync('git', ['show', `${process.argv[2] ?? 'fd1a93c0a'}:${file}`], {
      encoding: 'utf8',
    })
  );
const scalar = 'examples/scalar/functions';
const profiles = 'examples/rosetta/priority/controlled-profiles';
const functions = read(`${scalar}.json`);
const ids = read(`${profiles}.json`);
const programs = Object.entries(functions)
  .map(([id, source]) => {
    const lines = source.split('\n').slice(0, -1);
    return `  ${id}:\n${lines.map((line) => `    ${quote(line)}`).join('\n')}`;
  })
  .join('\n');
const samples = `functions:\n${programs}\n`;
const order = `controlled-profiles:\n${ids.map((id) => `  ${id}`).join('\n')}\n`;
const decoded = parseLinks(samples)[0].values.map(({ id, values }) => [
  id,
  `${references(values)
    .map((line) => (line === 'blank-line' ? '' : line))
    .join('\n')}\n`,
]);
assert.deepEqual(decoded, Object.entries(functions));
assert.deepEqual(references(parseLinks(order)[0].values), ids);
writeFileSync(`${scalar}.lino`, samples);
writeFileSync(`${profiles}.lino`, order);
