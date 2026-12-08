import { throws } from 'node:assert/strict';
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
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const palindrome = readFileSync(
  'examples/programs/palindrome-detection.js',
  'utf8'
);
const boundaryCases = String.raw`
const word = "a\u0000😀e\u0301";
console.log(ut_scalar_at(word, 1));
console.log(ut_scalar_at(word, 2));
console.log(ut_scalar_at(word, 4));
console.log(ut_scalar_at(word, -1));
console.log(ut_scalar_at(word, 5));
console.log(ut_scalar_at(word, 9007199254740991));
console.log(ut_scalar_compare("😀", "\uE000"));
console.log(ut_scalar_compare("cat", "catalog"));
console.log(ut_scalar_compare("a\u0000b", "a\u0000"));
console.log(ut_scalar_compare(word, word));
`;
const source = palindrome + boundaryCases;
const runs = [{ stdout: 'yes\nno\nyes\n\0\n😀\n\u0301\n\n\n\n1\n-1\n1\n0\n' }];
assertBehavior(observeProgram, source, 'javascript', runs);
for (const target of targets) {
  for (const engine of engines) {
    verifyPair({ source, runs }, target, engine);
    console.log(
      `PASS ${engine.name} machine Unicode scalar indexing and comparison / ${target}`
    );
  }
}

if (targets.includes('wat')) {
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-machine-scalars-'));
  try {
    const wat = join(directory, 'scalars.wat');
    const helpers = palindrome.split('function palindrome')[0];
    const boundarySource = helpers + boundaryCases;
    const boundaryRuns = [{ stdout: '\0\n😀\n\u0301\n\n\n\n1\n-1\n1\n0\n' }];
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
    for (const engine of engines) {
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
