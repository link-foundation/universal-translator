import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  javascriptRuntime,
  javascriptStdinArgs,
} from '../examples/programs/javascript-runtime.mjs';
import { runWasm, runWat } from '../examples/programs/run-wasm.mjs';
import { observeProgram } from '../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../scripts/check-rosetta.mjs';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const cli = path('../bin/universal-translator.js');

const fixtures = [
  ['wasm-stack', '0\n9\n137\n-3\n-1\n0\n0\n'],
  [
    'wasm-integer-widths',
    '0\n-2147483648\n2147483647\n1099511627776\n1099511627776\n17\n-17\ntext\n',
  ],
  ['wasm-structured-control', '1\n2\n-1\n3\n4\n99\n'],
  ['wasm-i32-add', '-2147483648\n2147483647\n0\n-2\n-1\n42\n'],
  [
    'wasm-i32-comparisons',
    '1\n0\n1\n0\n1\n0\n1\n0\n1\n0\n1\n1\n0\n1\n0\n0\n1\n0\n1\n0\n1\n1\n0\n1\n0\n1\n',
  ],
  [
    'wasm-i64-conditions',
    '1\n1\n1\n1\n0\n0\n1\n0\n1\n1\n0\n1\n42\n-1\n1\n0\n0\n',
  ],
  ['wasm-i32-memory', '0\n305397880\n305419896\n1193046\n-2147483648\n-1\n'],
  ['wasm-numeric-signatures', '42\n1099511627789\n'],
  ['wasm-real-arithmetic', '21.0625\n-2.625\n'],
  ['wasm-f64-comparisons', '1\n1\n0\n1\n1\n0\n'],
  ['wasm-f64-memory', '-1717986918\n1069128089\n0.1\n-2147483648\n'],
  ['wasm-globals', '1\n6\n-19\n11\n11\n1099511627776\n'],
  [
    'wasm-i32-arithmetic',
    '2147483647\n-2147483648\n1\n-2147483648\n1\n-91\n91\n-2147483648\n0\n-17\n0\n-2147483648\n1073741827\n7\n',
  ],
  ['wasm-memory-copy', '33620481\n100992003\n67305985\n100992517\n'],
  ['wasm-shared-memory', '17\n6\n17\n'],
  ['wasm-memory-text', '\uFEFFcafé 🌍�\0\n\uFEFFcafé 🌍�\0\nOK\n'],
];

const translators = [[javascriptRuntime, [cli]]];
if (process.env.WASM_RUST_TRANSLATOR) {
  translators.push([process.env.WASM_RUST_TRANSLATOR, []]);
}
const targets = [
  ['javascript', javascriptRuntime, javascriptStdinArgs()],
  ['python', process.env.PYTHON || 'python3', ['-']],
];
for (const [name, output] of fixtures) {
  const fixture = path(`../examples/programs/binary/${name}.wasm`);
  const textFixture = path(`../examples/programs/binary/${name}.wat`);
  const bytes = readFileSync(fixture);
  assert.equal(await runWasm(bytes), output);
  assert.equal(await runWat(textFixture), output);

  for (const [binary, args] of translators) {
    for (const [target, executor, executionArgs] of targets) {
      const translated = execFileSync(
        binary,
        [...args, 'translate', 'wasm', target, fixture],
        { encoding: 'utf8' }
      );
      assert.equal(
        execFileSync(binary, [...args, 'translate', 'wasm', target, '-'], {
          input: bytes,
          encoding: 'utf8',
        }),
        translated
      );
      assert.equal(
        execFileSync(executor, executionArgs, {
          input: translated,
          encoding: 'utf8',
        }),
        output
      );
      execFileSync(
        binary,
        [...args, 'check-equivalence', 'wasm', target, fixture, '--json'],
        { encoding: 'utf8' }
      );
      process.stdout.write(`PASS ${name}.wasm → ${target} using ${binary}\n`);
    }
  }
}

const sumOfSquares = JSON.parse(
  readFileSync(path('../examples/rosetta/780.json'), 'utf8')
);
assert.equal(
  sumOfSquares.sources.wat,
  readFileSync(
    path('../examples/rosetta/sum-of-squares/sum-of-squares.wat'),
    'utf8'
  )
);
assertBehavior(
  observeProgram,
  sumOfSquares.sources.wat,
  'wat',
  sumOfSquares.runs
);
const engines = [javascriptEngine()];
if (process.env.WASM_RUST_TRANSLATOR) {
  engines.push(rustEngine(process.env.WASM_RUST_TRANSLATOR));
}
const sumBinary = readFileSync(
  path('../examples/rosetta/sum-of-squares/sum-of-squares.wasm')
);
assert.equal(sumBinary.toString('base64'), sumOfSquares.binaries.wasm[0]);
assert.equal(
  await runWat(
    path('../examples/rosetta/sum-of-squares/sum-of-squares-binary.wat')
  ),
  sumOfSquares.runs[0].stdout
);
assertBehavior(observeProgram, sumBinary, 'wasm', sumOfSquares.runs);
for (const engine of engines) {
  verifyPair(sumOfSquares, 'wat', engine);
  verifySource(sumOfSquares, 'wat', engine);
  process.stdout.write(
    `PASS Sum of squares WebAssembly text using ${engine.name}\n`
  );
  for (const target of ['javascript', 'python']) {
    const output = engine.binary(sumBinary, 'wasm', target);
    engine.assertMeaning(sumBinary, output, 'wasm', target);
    assertBehavior(observeProgram, output, target, sumOfSquares.runs);
    process.stdout.write(
      `PASS Sum of squares WebAssembly binary to ${target} using ${engine.name}\n`
    );
  }
}
