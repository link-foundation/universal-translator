import { equal, throws } from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [rust, selection] = process.argv.slice(2);
const targets = (selection ?? 'arm64,cil,gas,jvm,llvm,nasm,wat').split(',');
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];
const palindrome = readFileSync(
  'examples/programs/palindrome-detection.js',
  'utf8'
);
const slice = readFileSync('examples/programs/substring.js', 'utf8').split(
  'const input ='
)[0];
const boundaryCases = `
const word = "a\\u0000😀e\\u0301";
console.log(ut_scalar_at(word, 1));
console.log(ut_scalar_at(word, 2));
console.log(ut_scalar_at(word, 4));
console.log(ut_scalar_at(word, -1));
console.log(ut_scalar_at(word, 5));
console.log(ut_scalar_at(word, 9007199254740991));
console.log(ut_scalar_compare("😀", "\\uE000"));
console.log(ut_scalar_compare("cat", "catalog"));
console.log(ut_scalar_compare("a\\u0000b", "a\\u0000"));
console.log(ut_scalar_compare(word, word));
console.log(ut_scalar_slice(word, -2, 3));
console.log(ut_scalar_slice(word, 2, 9007199254740991));
console.log(ut_scalar_slice(word, 4, 2));
console.log(ut_scalar_slice(word, 1, -1));
console.log(ut_scalar_slice(word, 9007199254740990, 9007199254740991));
console.log(ut_scalar_slice("", 0, 5));
`;
const source = palindrome + slice + boundaryCases;
const runs = [
  {
    stdout:
      'yes\nno\nyes\n\0\n😀\n\u0301\n\n\n\n1\n-1\n1\n0\na\0😀\n😀e\u0301\n\n\n\n\n',
  },
];
assertBehavior(observeProgram, source, 'javascript', runs);
const words = `
function texts(values) { return values; }
function reals(values) { return values; }
function first(words) {
  if (words.length === 0) { return "-"; }
  const result = texts(words);
  return result[0];
}
function second(values) {
  const decimals = reals(values);
  return decimals[1];
}
console.log(first(["😀", "a"]));
console.log(first([]));
console.log(second([1.5, 2.5]));
`;
const wordRuns = [{ stdout: '😀\n-\n2.5\n' }];
assertBehavior(observeProgram, words, 'javascript', wordRuns);
const arrays = [13386, 18610, 10451, 10580].map((id) =>
  JSON.parse(readFileSync(`examples/rosetta/${id}.json`, 'utf8'))
);
for (const target of targets) {
  for (const engine of engines) {
    verifyPair({ source, runs }, target, engine);
    verifyPair({ source: words, runs: wordRuns }, target, engine);
    for (const data of arrays) {
      verifyPair(data, target, engine);
    }
    console.log(
      `PASS ${engine.name} machine Unicode scalar indexing, slicing, comparison, array parameters, results and bounded append / ${target}`
    );
  }
}

async function checkAllocator(wat) {
  const lines = JSON.parse(
    readFileSync('data/runtime/wasm-array.json', 'utf8')
  );
  writeFileSync(
    wat,
    `(module
    (memory (export "memory") 1 2)
    (global $heap (export "heap") (mut i32) (i32.const 0))
    (export "allocate" (func $new_array))
    ${lines.join('\n')})`
  );
  const { instance } = await globalThis.WebAssembly.instantiate(
    assembleWat(wat)
  );
  const { allocate, heap, memory } = instance.exports;
  equal(allocate(8191n, 42n), 8n);
  equal(memory.buffer.byteLength, 65536);
  equal(allocate(1n, 9n), 65544n);
  equal(memory.buffer.byteLength, 131072);
  const bytes = new DataView(memory.buffer);
  equal(bytes.getBigInt64(65528, true), 42n);
  equal(bytes.getBigInt64(65536, true), 1n);
  equal(bytes.getBigInt64(65544, true), 9n);
  for (const length of [-1n, 2n ** 32n, 8192n]) {
    throws(() => allocate(length, 0n), globalThis.WebAssembly.RuntimeError);
    equal(heap.value, 65552);
  }
  equal(allocate(0n, 0n), 65560n);
  console.log('PASS WebAssembly allocation boundary and failed growth');
}

if (targets.includes('wat')) {
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-machine-scalars-'));
  try {
    const wat = join(directory, 'scalars.wat');
    await checkAllocator(wat);
    const helpers = palindrome.split('function palindrome')[0];
    const boundarySource = helpers + slice + boundaryCases;
    const boundaryRuns = [
      {
        stdout: '\0\n😀\n\u0301\n\n\n\n1\n-1\n1\n0\na\0😀\n😀e\u0301\n\n\n\n\n',
      },
    ];
    assertBehavior(observeProgram, boundarySource, 'javascript', boundaryRuns);
    for (const writer of engines) {
      writeFileSync(wat, writer.translate(boundarySource, 'javascript', 'wat'));
      const binary = assembleWat(wat);
      assertBehavior(observeProgram, binary, 'wasm', boundaryRuns);
      for (const reader of engines) {
        const output = reader.binary(binary, 'wasm');
        reader.assertMeaning(binary, output, 'wasm');
        assertBehavior(observeProgram, output, 'javascript', boundaryRuns);
        console.log(
          `PASS ${writer.name} writer and ${reader.name} reader / WebAssembly binary`
        );
      }
    }

    writeFileSync(
      wat,
      `(module
      (import "env" "text_scalar_at" (func $at (param i64 i64) (result i64)))
      (func (export "main") (drop (call $at (i64.const 0) (i64.const 2)))))`
    );
    const invalid = assembleWat(wat);
    writeFileSync(
      wat,
      `(module
      (import "env" "text_scalar_slice" (func $slice (param i64 i64 i64) (result i64)))
      (func (export "main") (drop (call $slice (i64.const 0) (i64.const 1) (i64.const 2)))))`
    );
    const invalidRange = assembleWat(wat);
    for (const engine of engines) {
      throws(
        () => engine.binary(invalidRange, 'wasm'),
        /expected text and integer and integer operands/
      );
      throws(
        () => engine.binary(invalid, 'wasm'),
        /expected text and integer operands/
      );
      console.log(
        `PASS ${engine.name} rejects an integer as a WebAssembly text handle`
      );
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
