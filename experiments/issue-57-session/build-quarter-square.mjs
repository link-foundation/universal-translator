#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { quarterMachines } from './quarter-machines.mjs';
import { quarterPrograms } from './quarter-programs.mjs';
import { binaries } from './fixture-binaries.mjs';

const root = new URL('../../examples/rosetta/', import.meta.url);
const fixture = new URL('22873.json', root);
const program = (ext) =>
  readFile(new URL(`quarter-square/product.${ext}`, root), 'utf8');
const task = (await readCatalog()).find(({ pageid }) => pageid === 22873);
assert.equal(task.revision, 422831);
const values = [
  0, 0, 255, 255, 1, 255, 255, 0, 128, 127, 13, 22, 47, 83, 115, 96, 7, 217,
  200, 45,
];
const lines = [];
for (let i = 0; i < values.length; i += 2) {
  const [a, b] = values.slice(i, i + 2);
  lines.push([a, b, a * b, a * b].join(' '));
}
const source = await program('js');
const python = await program('py');
const ruby = await program('rb');
const binaryInputs = await binaries(
  {
    java: await readFile(new URL('quarter-square/Main.java', root), 'utf8'),
    wat: await program('wat'),
  },
  { machineHost: true }
);
const existing = await readFile(fixture, 'utf8').then(JSON.parse, (error) => {
  if (error.code !== 'ENOENT') {
    throw error;
  }
  return {};
});
const test = {
  ...existing,
  revision: task.revision,
  source,
  sources: {
    ...existing.sources,
    python,
    ruby,
    sql: await program('sql'),
    ...quarterPrograms(python),
    ...quarterMachines(),
  },
  binaries: binaryInputs,
  runs: [
    { randomDraws: { bound: 256, values }, stdout: [...lines, ''].join('\n') },
  ],
};
if (process.argv.includes('--check')) {
  assert.deepEqual(existing, test);
} else {
  const { format } = await import('prettier');
  await writeFile(
    fixture,
    await format(JSON.stringify(test), { parser: 'json' })
  );
}
