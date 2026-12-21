import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('./machine-stepped-range.py', import.meta.url),
  'utf8'
);
const stdout = observeProgram(source, 'python', {}).stdout;
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const directory = mkdtempSync(join(tmpdir(), 'machine-range-binaries-'));
try {
  for (const writer of engines) {
    const wat = join(directory, 'program.wat');
    const wasm = join(directory, 'program.wasm');
    writeFileSync(wat, writer.translate(source, 'python', 'wat'));
    execFileSync(process.env.WAT2WASM || 'wat2wasm', [wat, '-o', wasm]);
    const binary = readFileSync(wasm);
    assert.equal(observeProgram(binary, 'wasm', {}).stdout, stdout);
    for (const reader of engines) {
      for (const target of ['javascript', 'python', 'typescript']) {
        const output = reader.binary(binary, 'wasm', target);
        reader.assertMeaning(binary, output, 'wasm', target);
        assert.equal(observeProgram(output, target, {}).stdout, stdout);
        console.log(
          `${writer.name} writer and ${reader.name} reader to ${target}`
        );
      }
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
