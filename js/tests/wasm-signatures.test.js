import { translationOnly, itNative } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import wabt from 'wabt';
import { createTranslator, readWasmBinary } from '../src/index.js';
import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';

const translator = createTranslator();
const assembler = translationOnly ? undefined : wabt();
async function compile(wat) {
  const mod = (await assembler).parseWat('array.wat', wat);
  try {
    mod.validate();
    return Buffer.from(mod.toBinary({}).buffer);
  } finally {
    mod.destroy();
  }
}

const integerInput =
  'function getFirst(items) { return items[0]; }\nconsole.log(getFirst([17, 21]));\n';
const fixture = readFileSync(
  new URL('../../rust/tests/fixtures/wasm-private-array.wasm', import.meta.url)
);

for (const [source, kind, result, stdout] of [
  [integerInput, 'array', undefined, '17\n'],
  [
    integerInput.replace('[17, 21]', '["left", "right"]'),
    'array<text>',
    'text',
    'left\n',
  ],
  [
    'function echo(items) { return items; }\nconst copy = echo([17, 21]);\nconsole.log(copy[0]);\n',
    'array',
    'array',
    '17\n',
  ],
]) {
  it(`preserves a private ${kind} argument with ${result ?? 'integer'} result after assembly`, async () => {
    const wat = translator.translate(source, 'javascript', 'wat');
    const translated = translator.translate(wat, 'wat', 'javascript');
    if (translationOnly) {
      assert.ok(translated);
      return;
    }
    const bytes = await compile(wat);
    if (source === integerInput) {
      assert.deepEqual(bytes, fixture);
    }
    const fn = readWasmBinary(bytes).functions[0];
    assert.equal(fn.slotTypes[0], kind);
    assert.equal(fn.returnType, result);
    assert.equal(await runWasm(bytes), stdout);
    for (const js of [
      translated,
      translator.translateWasm(bytes, 'javascript'),
    ]) {
      assertBehavior(observeProgram, js, 'javascript', [{ stdout }]);
    }
  });
}

it('preserves both operands of a packed real division through assembly', async () => {
  const source =
    'function ratio(x, y) { while (x > y) { x = x - y; } return x / y; }\nconsole.log(ratio(3.75, 1.5));\n';
  const bytes = readFileSync(
    new URL('../../rust/tests/fixtures/wasm-private-real.wasm', import.meta.url)
  );
  const fn = readWasmBinary(bytes).functions[0];
  assert.deepEqual(fn.slotTypes.slice(0, 2), ['real', 'real']);
  assert.equal(fn.returnType, 'real');
  const js = translator.translateWasm(bytes, 'javascript');
  const wat = translator.translate(source, 'javascript', 'wat');
  if (!translationOnly) {
    assert.deepEqual(await compile(wat), bytes);
    assert.equal(await runWasm(bytes), '0.5\n');
    assertBehavior(observeProgram, js, 'javascript', [{ stdout: '0.5\n' }]);
  }
  // Both local instructions must address an otherwise unused i64 slot.
  const at = bytes.indexOf(Uint8Array.of(0x21, 3, 0xbf, 0x20, 3, 0xbf));
  assert.ok(at >= 0);
  const changed = Buffer.from(bytes);
  changed[at + 1] = 0;
  changed[at + 4] = 0;
  assert.ok(globalThis.WebAssembly.validate(changed));
  assert.throws(
    () => readWasmBinary(changed),
    /invalid WebAssembly real temporary/u
  );
});

it('rejects out-of-range slots and forged handle tags in valid WebAssembly', () => {
  const offset = fixture.indexOf(
    Uint8Array.of(0x41, 1, 0x1a, 0x41, 1, 0x1a, 0x41, 2, 0x1a)
  );
  assert.ok(offset >= 0);
  for (const [index, value, message] of [
    [4, 2, /invalid text signature slot/u],
    [7, 0, /invalid private handle kind/u],
    [7, 3, /unexpected values on the function stack/u],
  ]) {
    const bytes = Buffer.from(fixture);
    bytes[offset + index] = value;
    assert.ok(globalThis.WebAssembly.validate(bytes));
    assert.throws(() => readWasmBinary(bytes), message);
  }
});

itNative(
  'bounds uninterrupted expressions even in large flat functions',
  async () => {
    const code = 'i64.const 1\ni64.add\n'.repeat(260);
    const bytes = await compile(
      `(module (func (export "main") i64.const 0 ${code} drop))`
    );
    assert.throws(
      () => readWasmBinary(bytes),
      /too many instructions in an expression/u
    );
  }
);

it('keeps a live text handle across integer negation and formatting', async () => {
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/wasm-dispatched-text.wasm',
      import.meta.url
    )
  );
  const js = createTranslator().translateWasm(bytes, 'javascript');
  if (!translationOnly) {
    const stdout = await runWasm(bytes);
    assert.equal(stdout, '42-75');
    assertBehavior(observeProgram, js, 'javascript', [{ stdout }]);
  }

  // A different increment cannot be lifted as unary negation.
  const invalid = Buffer.from(bytes);
  const offset = invalid.indexOf(Uint8Array.of(0x85, 0x42, 1, 0x7c));
  assert.ok(offset >= 0);
  invalid[offset + 2] = 2;
  assert.ok(globalThis.WebAssembly.validate(invalid));
  assert.throws(() => readWasmBinary(invalid), /unsupported opcode 0x85/);
});

for (const [source, from, field, row] of [
  ['SELECT age FROM people;', 'sql', 'age', 'row'],
  ['from person in people select person.Name;', 'csharp', 'Name', 'person'],
]) {
  it(`executes and lifts the ${from} projection with null and exhaustion distinct`, async () => {
    const wat = translator.translate(source, from, 'wat');
    const bytes = readFileSync(
      new URL(
        `../../rust/tests/fixtures/selection-${from}.wasm`,
        import.meta.url
      )
    );
    if (!translationOnly) {
      assert.deepEqual(await compile(wat), bytes);
      const rows = [0, 42];
      const reads = [],
        out = [];
      const { instance } = await globalThis.WebAssembly.instantiate(bytes, {
        table_people: {
          [field]: (index) => {
            reads.push(index);
            return rows[index];
          },
        },
        ut: { emit: (cell) => out.push(cell) },
      });
      const project = instance.exports[`project_${row}`];
      assert.equal(project(0, 0), 0);
      assert.deepEqual(reads, []);
      if (from === 'sql') {
        assert.equal(project(2), 2);
        rows[1] = 17;
        assert.deepEqual(out, [0, 42]);
      } else {
        assert.equal(project(2, 0), 1);
        assert.deepEqual(reads, [0]);
        rows[1] = 17;
        assert.equal(project(2, 1), 1);
        assert.equal(project(2, 2), 0);
        assert.equal(project(2, -1), 0);
        assert.deepEqual(out, [0, 17]);
      }
      assert.deepEqual(reads, [0, 1]);
    }
    const meta = translator.toMeta(source, from);
    assert.deepEqual(translator.toMeta(wat.replaceAll('\n', ' '), 'wat'), meta);
    assert.deepEqual(translator.toMetaWasm(bytes), meta);
    const changed = wat.replace('i32.ge_u', 'i32.gt_u');
    assert.throws(() => translator.toMeta(changed, 'wat'));
    if (translationOnly) {
      return;
    }
    const altered = await compile(changed);
    assert.throws(
      () => translator.toMetaWasm(altered),
      /Invalid WebAssembly selection/u
    );
  });
}
