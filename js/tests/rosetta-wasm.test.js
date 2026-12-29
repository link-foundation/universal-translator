import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { selectShard } from '../../scripts/shard-selection.mjs';
import wabt from 'wabt';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachWasm,
  wasmFile,
} from '../../examples/rosetta/priority/wasm-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const manifest = readFileSync(wasmFile, 'utf8');
const entries = manifest
  .trimEnd()
  .split('\n')
  .map((line) => JSON.parse(line));
const ids = entries.map(({ pageid }) => pageid);
const stack = new Set(
  entries.filter(({ layout }) => layout === 'stack').map(({ pageid }) => pageid)
);
const recipes = readFileSync(controlledFile, 'utf8')
  .trimEnd()
  .split('\n')
  .filter((line) => ids.includes(JSON.parse(line).pageid));
function contract(id) {
  return JSON.parse(
    readFileSync(new URL(`../${id}.json`, controlledFile), 'utf8')
  );
}
const cases = new Map(ids.map((id) => [id, contract(id)]));
attachWasm(cases, recipes, manifest);
const assemblerReady = translationOnly ? undefined : wabt();
const engine = javascriptEngine();
const rust = process.env.WASM_RUST_TRANSLATOR
  ? rustEngine(process.env.WASM_RUST_TRANSLATOR)
  : undefined;
it('has a unique pair of WebAssembly inputs for each selected page', () => {
  assert.equal(cases.size, 439);
  assert.equal(stack.size, 290);
  assert.equal(cases.size, ids.length);
});
const selected = selectShard([...cases], 'wasm', process.env.UT_BINARY_SHARD);
for (const [id, test] of selected) {
  it(`assembles, executes and reads both WebAssembly inputs for page ${id}`, async () => {
    const wat = test.sources.wat;
    const bytes = Buffer.from(test.binaries.wasm[0], 'base64');
    const observe = fixtureObserver(observeProgram);
    if (!translationOnly) {
      const assembler = await assemblerReady;
      const mod = assembler.parseWat(`${id}.wat`, wat);
      mod.validate();
      const assembled = Buffer.from(mod.toBinary({}).buffer);
      mod.destroy();
      assert.deepEqual(
        test.binaries.wasm,
        test.runs.map(() => assembled.toString('base64'))
      );
      if (stack.has(id)) {
        assertBehavior(observe, bytes, 'wasm', test.runs);
      } else {
        const output = await runWasm(bytes);
        for (const run of test.runs) {
          assert.equal(output, run.stdout);
        }
      }
    }
    for (const [language, source] of [
      ['wat', wat],
      ['wasm', bytes],
    ]) {
      const js = checkedTranslation(engine, source, language, 'javascript');
      assert.ok(js);
      assertBehavior(observe, js, 'javascript', test.runs);
      if (rust) {
        const output = checkedTranslation(rust, source, language, 'javascript');
        engine.assertMeaning(source, output, language, 'javascript');
        assertBehavior(observe, output, 'javascript', test.runs);
      }
    }
  });
}
it('rejects changed binary inputs, duplicate sources and stale WebAssembly recipes', () => {
  const line = manifest.split('\n')[0];
  const entry = JSON.parse(line);
  const test = contract(entry.pageid);
  const tests = new Map([[entry.pageid, test]]);
  assert.throws(
    () =>
      attachWasm(
        tests,
        recipes,
        JSON.stringify({ ...entry, wasm: 'AGFzbQ==' })
      ),
    /Changed WebAssembly/u
  );
  assert.throws(
    () =>
      attachWasm(
        tests,
        recipes,
        JSON.stringify({ ...entry, layout: 'unknown' })
      ),
    /Unknown WebAssembly layout/u
  );
  attachWasm(tests, recipes, line);
  assert.throws(
    () => attachWasm(tests, recipes, line),
    /Duplicate WebAssembly/u
  );
  test.sources.python += '\n';
  assert.throws(() => attachWasm(tests, recipes, line), /Stale WebAssembly/u);
});
