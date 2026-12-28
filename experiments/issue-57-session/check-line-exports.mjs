// Probe the public API from outside the generated module. Plain JS records
// carry a nonnegative slot count, optional result and optional text array.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as actual from '../../js/src/formal/machine-wasm-abi.js';
import { readSource } from './module-bindings.mjs';
import { translateTextModule } from './text-functions.mjs';

const path = 'js/src/formal/machine-wasm-abi.js';
const { output } = translateTextModule(readSource(path), 'javascript', path);
assert.deepEqual(Object.keys(actual).sort(), [
  'stripWasmTextSignature',
  'wasmTextSignatureLines',
  'wasmTextSignatureMarker',
]);
const checks = [
  `assert_eq!(lines::WASM_TEXT_SIGNATURE_MARKER, ${actual.wasmTextSignatureMarker}i64);`,
];
const optional = (value, prefix = '') =>
  value === undefined ? 'None' : `Some(${prefix}${JSON.stringify(value)})`;
let count = 0;
for (const parameterCount of [0, 1, 4]) {
  for (const returnType of [undefined, 'text', 'integer']) {
    for (const slotTypes of [
      undefined,
      [],
      ['text'],
      ['integer', 'text', 'text', 'other', 'text'],
    ]) {
      const input = { parameterCount, returnType, slotTypes };
      const header = actual.wasmTextSignatureLines(input);
      const suffixes = [];
      for (const lines of [
        [],
        header,
        [...header, 'tail'],
        header.slice(0, -1),
        [...header.slice(0, -1), 'other'],
        ['other', ...header],
      ]) {
        const result = actual.stripWasmTextSignature(lines, input);
        suffixes.push(
          `(&${JSON.stringify(lines)}, &${JSON.stringify(result)}, ${result === lines})`
        );
        count += 1;
      }
      checks.push(
        `check((${parameterCount}, ${optional(returnType)}, ${optional(slotTypes, '&')}), &${JSON.stringify(header)}, &[${suffixes.join(',')}]);`
      );
    }
  }
}
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const directory = mkdtempSync(join(tmpdir(), 'line-exports-'));
  try {
    const binary = join(directory, 'probe');
    const input = `pub mod lines {\n${output}}
fn check(input: (usize, Option<&str>, Option<&[&str]>), header: &[&str], cases: &[(&[&str], &[&str], bool)]) {
    assert_eq!(lines::wasm_text_signature_lines(input), header);
    for &(raw, expected, borrowed) in cases {
        let data = raw.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let result = lines::strip_wasm_text_signature(&data, input);
        assert_eq!(result.as_ref(), expected);
        assert_eq!(matches!(result, std::borrow::Cow::Borrowed(_)), borrowed);
    }
}
fn main(){\n${checks.join('\n')}\n}\n`;
    execFileSync('rustc', ['--edition=2021', '-Dwarnings', '-', '-o', binary], {
      input,
      timeout: 30000,
    });
    execFileSync(binary, [], { timeout: 30000 });
    console.log(
      `Matched marker, ${count / 6} line expansions and ${count} suffix and ownership checks against JavaScript.`
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
