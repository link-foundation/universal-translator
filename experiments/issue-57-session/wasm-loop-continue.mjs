import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import task from '../../examples/rosetta/1185.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('../../examples/rosetta/loops-continue/list.wat', import.meta.url),
  'utf8'
);
const nested = source.replace(
  '          br $iterate\n',
  '          i64.const 0\n          i64.eqz\n          if\n            br 2\n          end\n'
);
const outerExit = source.replace('          br $iterate\n', '          br 2\n');
assert.notEqual(nested, source);
assert.notEqual(outerExit, source);

const directory = mkdtempSync(join(tmpdir(), 'rosetta-wasm-continue-'));
try {
  const file = join(directory, 'list.wat');
  const compile = (text) => {
    writeFileSync(file, text);
    return assembleWat(file);
  };
  const binary = compile(source);
  assert.equal(binary.toString('base64'), task.binaries.wasm[0]);
  const nestedBinary = compile(nested);
  const outerExitBinary = compile(outerExit);
  const rust = process.argv[2];
  const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
  for (const [wat, wasm] of [
    [source, binary],
    [nested, nestedBinary],
  ]) {
    assertBehavior(observeProgram, wasm, 'wasm', task.runs);
    for (const engine of engines) {
      for (const [input, id, javascript] of [
        [wat, 'wat', engine.translate(wat, 'wat', 'javascript')],
        [wasm, 'wasm', engine.binary(wasm, 'wasm')],
      ]) {
        assert.match(javascript, /\bcontinue;/u);
        engine.assertMeaning(input, javascript, id);
        assertBehavior(observeProgram, javascript, 'javascript', task.runs);
      }
    }
  }
  for (const engine of engines) {
    assert.throws(
      () => engine.translate(outerExit, 'wat', 'javascript'),
      /unsupported structured control instruction/u
    );
    assert.throws(
      () => engine.binary(outerExitBinary, 'wasm'),
      /an unconditional branch must only skip block ends/u
    );
    console.log(
      `PASS ${engine.name} named and nested numeric WebAssembly loop restarts`
    );
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
