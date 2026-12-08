import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pinned from '../../examples/rosetta/469.json' with { type: 'json' };
import {
  compileJvmHostFixture,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = new URL(
  '../../examples/rosetta/integer-comparison/IntegerComparison.java',
  import.meta.url
);
const independent = readFileSync(new URL('IntegerComparison.class', source));
assert.deepEqual(
  pinned.binaries['jvm-class'],
  pinned.runs.map(() => independent.toString('base64'))
);

const directory = mkdtempSync(join(tmpdir(), 'rosetta-integer-comparison-'));
let compiled;
try {
  compileJvmHostFixture(fileURLToPath(source), directory);
  compiled = readFileSync(join(directory, 'IntegerComparison.class'));
} finally {
  rmSync(directory, { recursive: true, force: true });
}

const samples = compiled.equals(independent)
  ? [independent]
  : [independent, compiled];
const runs = [
  ...pinned.runs,
  { input: '-0003\n-4\n', stdout: 'greater\n' },
  { input: '-900719925474099300\n-900719925474099299\n', stdout: 'less\n' },
];
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
for (const sample of samples) {
  assertBehavior(observeProgram, sample, 'jvm-class', runs);
  for (const engine of engines) {
    const output = engine.binary(sample, 'jvm-class');
    engine.assertMeaning(sample, output, 'jvm-class');
    assertBehavior(observeProgram, output, 'javascript', runs);
    console.log(`PASS ${engine.name} independent JVM integer comparison`);
  }
}
