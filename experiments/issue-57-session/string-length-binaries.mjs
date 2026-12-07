import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import task from '../../examples/rosetta/832.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = new URL(
  '../../examples/rosetta/string-length/length.wat',
  import.meta.url
);
const wasm = readFileSync(new URL('length.wasm', source));
const assembled = execFileSync(process.env.WAT2WASM || 'wat2wasm', [
  fileURLToPath(source),
  '-o',
  '-',
]);
assert.deepEqual(assembled, wasm);
assert.equal(
  readFileSync(new URL('Main.java', source), 'utf8'),
  task.sources.java
);
const jvm = readFileSync(new URL('Main.class', source));

const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}
for (const [format, bytes] of [
  ['wasm', wasm],
  ['jvm-class', jvm],
]) {
  assert.deepEqual(task.binaries[format], [bytes.toString('base64')]);
  assertBehavior(observeProgram, bytes, format, task.runs);
  console.log(`PASS native ${format} String length`);
  for (const engine of engines) {
    for (const target of ['javascript', 'python', 'typescript']) {
      const output = engine.binary(bytes, format, target);
      engine.assertMeaning(bytes, output, format, target);
      assertBehavior(observeProgram, output, target, task.runs);
      console.log(`PASS ${engine.name} ${format} String length to ${target}`);
    }
  }
}

for (const [sequence, replacement, message] of [
  [Buffer.from('UTF-8'), Buffer.from('UTF-7'), /explicit UTF-8 literal/u],
  [
    Buffer.from([0x2a, 0x03, 0x2a, 0xb6]),
    Buffer.from([0x2a, 0x04, 0x2a, 0xb6]),
    /full range of the same string/u,
  ],
  [
    Buffer.from([0xb6, 0, 9, 0xbe]),
    Buffer.from([0xb6, 0, 9, 0x57]),
    /immediate arraylength/u,
  ],
]) {
  const offset = jvm.indexOf(sequence);
  assert.ok(offset > 0 && jvm.indexOf(sequence, offset + 1) === -1);
  const input = Buffer.from(jvm);
  replacement.copy(input, offset);
  for (const engine of engines) {
    assert.throws(() => engine.binary(input, 'jvm-class'), message);
    console.log(
      `PASS ${engine.name} rejects JVM String length variant with ${message.source}`
    );
  }
}
