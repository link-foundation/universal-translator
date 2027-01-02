import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { selectShard } from '../../scripts/shard-selection.mjs';
import { readJvmClass } from '../src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachJvm,
  jvmFile,
} from '../../examples/rosetta/priority/jvm-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const manifest = readFileSync(jvmFile, 'utf8');
const recipes = readFileSync(controlledFile, 'utf8').trimEnd().split('\n');
const ids = manifest
  .trimEnd()
  .split('\n')
  .map((line) => JSON.parse(line).pageid);
const contract = (id) =>
  JSON.parse(readFileSync(new URL(`../${id}.json`, controlledFile), 'utf8'));
const cases = new Map(ids.map((id) => [id, contract(id)]));
attachJvm(cases, recipes, manifest);
const engine = javascriptEngine();
const rust = process.env.JVM_RUST_TRANSLATOR
  ? rustEngine(process.env.JVM_RUST_TRANSLATOR)
  : undefined;
it('binds each Jasmin class to a unique priority page and its runs', () => {
  assert.equal(cases.size, 514);
  assert.equal(cases.size, ids.length);
  const line = manifest.split('\n')[0];
  const row = JSON.parse(line);
  const test = contract(row.pageid);
  const one = new Map([[row.pageid, test]]);
  assert.throws(
    () => attachJvm(one, recipes, JSON.stringify({ ...row, jvm: 'yv66vg==' })),
    /Changed JVM/u
  );
  test.revision += 1;
  assert.throws(() => attachJvm(one, recipes, line), /Stale JVM/u);
  test.revision -= 1;
  attachJvm(one, recipes, line);
  assert.throws(() => attachJvm(one, recipes, line), /Unexpected JVM/u);
});
const selected = selectShard([...cases], 'jvm', process.env.UT_BINARY_SHARD);
for (const [id, test] of selected) {
  it(`checks the assembled JVM input and observed results on page ${id}`, () => {
    const values = test.binaries['jvm-class'];
    assert.deepEqual(
      values,
      test.runs.map(() => values[0])
    );
    const bytes = Buffer.from(values[0], 'base64');
    const observe = fixtureObserver(observeProgram);
    const js = checkedTranslation(engine, bytes, 'jvm-class', 'javascript');
    assertBehavior(observe, js, 'javascript', test.runs);
    if (rust) {
      const paired = checkedTranslation(rust, bytes, 'jvm-class', 'javascript');
      engine.assertMeaning(bytes, paired, 'jvm-class', 'javascript');
      assertBehavior(observe, paired, 'javascript', test.runs);
    }
  });
}
it('rejects corrupted slot hints, branches, stack effects and allocator instructions', () => {
  for (const [id, pattern, offset, replacement, error] of [
    [423, [0x94, 0x9c, 0, 28], 3, 29, /instruction boundaries/u],
    [423, [0x94, 0x9c, 0, 28], 3, 30, /nonempty operand stack/u],
    [423, [0x94, 0x9c, 0, 28], 0, 0x61, /operand stack mismatch/u],
    [423, [0xb8, 0, 34], 0, 0xb6, /wrong invocation kind/u],
    [423, [0x16, 2, 0xad], 2, 0xb0, /incorrect typed return/u],
    [10805, [0x12, 28, 0x57], 2, 0x59, /discarded type marker/u],
    [10805, 'array<text>', 0, 120, /slot layout or type hint/u],
    [10805, [0, 0, 0, 55, 0, 33], 3, 54, /partial typed local scope/u],
    [10805, [0x3a, 1, 0x19, 1], 3, 2, /wrong typed local slot/u],
    [10805, [0, 128, 0, 2, 0, 0, 0, 55], 1, 3, /stack limit exceeded/u],
    [10805, [0x59, 0x16, 2, 0xb8], 2, 0, /invalid typed array allocator/u],
    [2257, [0x88, 0x31], 1, 0x2f, /typed operand stack mismatch/u],
    [2257, [0x59, 0x18, 2, 0xb8], 1, 0x16, /wrong typed local slot/u],
    [2257, [0xbc, 7, 0x59], 1, 11, /typed operand stack mismatch/u],
  ]) {
    const bytes = Buffer.from(cases.get(id).binaries['jvm-class'][0], 'base64');
    assert.deepEqual(
      bytes,
      readFileSync(
        new URL(`../../rust/tests/fixtures/jvm/${id}.class`, import.meta.url)
      )
    );
    const start = bytes.indexOf(Buffer.from(pattern));
    assert.ok(start >= 0);
    bytes[start + offset] = replacement;
    assert.throws(() => readJvmClass(bytes), error);
  }
});
