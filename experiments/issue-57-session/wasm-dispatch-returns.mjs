import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = `
function tally(limit) {
  let total = 0;
  for (let index = 0; index < limit; index++) {
    if (index === 3) {
      return total;
    }
    total = total + index;
  }
  return total + 7;
}
console.log(tally(0));
console.log(tally(3));
console.log(tally(5));
`;
const runs = [{ stdout: '7\n10\n3\n' }];
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const directory = mkdtempSync(join(tmpdir(), 'rosetta-wasm-dispatch-returns-'));
try {
  assertBehavior(observeProgram, source, 'javascript', runs);
  const wat = join(directory, 'tally.wat');
  for (const writer of engines) {
    const translated = writer.translate(source, 'javascript', 'wat');
    writeFileSync(wat, translated);
    const binary = assembleWat(wat);
    assertBehavior(observeProgram, binary, 'wasm', runs);
    const changed = translated.replace(
      /(end ;; dispatch\s+)unreachable/u,
      '$1nop\n    unreachable'
    );
    assert.notEqual(changed, translated);
    writeFileSync(wat, changed);
    const unexpectedEpilogue = assembleWat(wat);
    assertBehavior(observeProgram, unexpectedEpilogue, 'wasm', runs);
    for (const reader of engines) {
      const output = reader.binary(binary, 'wasm');
      reader.assertMeaning(binary, output, 'wasm');
      assertBehavior(observeProgram, output, 'javascript', runs);
      assert.throws(
        () => reader.binary(unexpectedEpilogue, 'wasm'),
        /invalid result dispatcher epilogue/u
      );
      console.log(
        `PASS ${writer.name} writer and ${reader.name} binary reader`
      );
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
