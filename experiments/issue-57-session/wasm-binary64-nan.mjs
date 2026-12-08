import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { createTranslator } from '../../js/src/index.js';

// Replace the final eight data bytes with a signaling NaN. Its sign and
// payload are observable through the fixture's last integer load.
const bytes = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-f64-memory.wasm',
    import.meta.url
  )
);
bytes.writeBigUInt64LE(0xfff0000100000005n, bytes.length - 8);
const translator = createTranslator();
const outputs = { native: await runWasm(bytes) };
assert.equal(outputs.native, '-1717986918\n1069128089\n0.1\n-1048575\n');
const diagnostic = 'binary64 NaN payload preservation is unsupported';
for (const target of ['javascript', 'python', 'typescript']) {
  const translation = translator.translateWasm(bytes, target);
  try {
    outputs[target] = observeProgram(translation, target, {}).stdout;
  } catch (error) {
    if (!error.message.includes(diagnostic)) {
      throw error;
    }
    outputs[target] = diagnostic;
  }
  assert.equal(outputs[target], diagnostic, target);
}
process.stdout.write(`${JSON.stringify(outputs, null, 2)}\n`);
