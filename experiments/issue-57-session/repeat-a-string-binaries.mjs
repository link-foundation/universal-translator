import assert from 'node:assert/strict';
import task from '../../examples/rosetta/2710.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

for (const run of task.runs) {
  for (const format of ['wasm', 'jvm-class']) {
    for (const fixture of task.binaries[format]) {
      const bytes = Buffer.from(fixture, 'base64');
      assert.equal(observeProgram(bytes, format, run).stdout, run.stdout);
      console.log(`PASS native ${format} repeated string`);
      for (const engine of engines) {
        for (const target of ['javascript', 'python', 'typescript']) {
          const output = engine.binary(bytes, format, target);
          engine.assertMeaning(bytes, output, format, target);
          assert.equal(observeProgram(output, target, run).stdout, run.stdout);
          console.log(`PASS ${engine.name} ${format} to ${target}`);
        }
      }
    }
  }
}
