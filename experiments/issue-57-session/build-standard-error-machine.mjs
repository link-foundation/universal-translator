import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';

const contractPath = new URL(
  '../../examples/rosetta/1623.json',
  import.meta.url
);
const fixture = (name) =>
  new URL(
    `../../examples/rosetta/hello-standard-error/${name}`,
    import.meta.url
  );
const contract = JSON.parse(await readFile(contractPath, 'utf8'));
const wat = await readFile(fixture('hello.wat'), 'utf8');
const jvm = await readFile(fixture('Main.j'), 'utf8');
const wasm = assembleWat(fileURLToPath(fixture('hello.wat')));
const directory = await mkdtemp(join(tmpdir(), 'rosetta-standard-error-'));
let javaClass;
try {
  const javaSource = join(directory, 'Main.java');
  await writeFile(javaSource, contract.sources.java);
  execFileSync(process.env.JAVAC || 'javac', [
    // Preserve Java 8 bytecode for the fixtures on newer JDKs.
    '-Xlint:-options',
    '--release',
    '8',
    '-g:none',
    '-d',
    directory,
    javaSource,
  ]);
  javaClass = await readFile(join(directory, 'Main.class'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
const binaries = {
  wasm: [wasm.toString('base64')],
  'jvm-class': [javaClass.toString('base64')],
};
if (process.argv.includes('--check')) {
  assert.equal(contract.sources.wat, wat, 'WebAssembly text fixture is stale');
  assert.equal(contract.sources.jvm, jvm, 'Jasmin fixture is stale');
  assert.deepEqual(
    contract.binaries,
    binaries,
    'Machine binary fixtures are stale'
  );
} else {
  Object.assign(contract.sources, { wat, jvm });
  contract.binaries = binaries;
  await writeFile(contractPath, `${JSON.stringify(contract, null, 2)}\n`);
}
