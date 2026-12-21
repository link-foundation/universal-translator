import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('./machine-stepped-range.py', import.meta.url),
  'utf8'
);
const stdout =
  '42\n17\n15\n13\n11\n-4\n-3\n-1\n0\n9007199254740990\n-9007199254740990\n';
assert.equal(observeProgram(source, 'python', {}).stdout, stdout);

const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
for (const engine of engines) {
  for (const target of machineTargetIds) {
    const written = engine.translate(source, 'python', target);
    assert.equal(
      observeProgram(written, target, {}).stdout,
      stdout,
      `${engine.name} ${target}`
    );
    engine.assertMeaning(source, written, 'python', target);
    console.log(
      `${engine.name} ${target} verified native output and recursive read-back`
    );
  }
}
