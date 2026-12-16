import { naturalLanguageIds } from '../../js/src/natural/catalog.js';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pinned from '../../examples/rosetta/1541.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import {
  compileJvmHostFixture,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

// The controlled-tasks group exercises these profiles via JavaScript.
const controlled = new Set(naturalLanguageIds());
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const directory = new URL(
  '../../examples/rosetta/palindrome/',
  import.meta.url
);
const fixture = (name) => new URL(name, directory);
const wasm = readFileSync(fixture('compare.wasm'));
const jvm = readFileSync(fixture('Palindrome.class'));
assert.deepEqual(assembleWat(fileURLToPath(fixture('compare.wat'))), wasm);

const binaries = [
  ['wasm', wasm],
  ['jvm-class', jvm],
];
for (const [format, bytes] of binaries) {
  assert.deepEqual(
    pinned.binaries[format],
    pinned.runs.map(() => bytes.toString('base64'))
  );
  assertBehavior(observeProgram, bytes, format, pinned.runs);
}

const javaSource = readFileSync(fixture('Palindrome.java'), 'utf8');
const outputDirectory = mkdtempSync(join(tmpdir(), 'rosetta-palindrome-'));
function compileJava(source) {
  const file = join(outputDirectory, 'Palindrome.java');
  writeFileSync(file, source);
  compileJvmHostFixture(file, outputDirectory);
  return readFileSync(join(outputDirectory, 'Palindrome.class'));
}

let recompiled;
let narrowing;
try {
  recompiled = compileJava(javaSource);
  narrowing = compileJava(
    javaSource.replace(
      '(int) MachineHostIO.text_scalar_length(text)',
      '(int) (MachineHostIO.text_scalar_length(text) + 2147483648L)'
    )
  );
} finally {
  rmSync(outputDirectory, { recursive: true, force: true });
}
if (!recompiled.equals(jvm)) {
  // javac versions can produce different class files for the same source.
  binaries.push(['jvm-class', recompiled]);
  assertBehavior(observeProgram, recompiled, 'jvm-class', pinned.runs);
}

assertBehavior(observeProgram, narrowing, 'jvm-class', [
  { input: 'ab\n', stdout: 'yes\n' },
]);

for (const [target, file, source] of [
  ['javascript', 'compare.js', pinned.source],
  ['python', 'compare.py', pinned.sources.python],
  ['ruby', 'compare.rb', pinned.sources.ruby],
  ['wat', 'compare.wat', pinned.sources.wat],
  ['jvm', 'compare.j', pinned.sources.jvm],
]) {
  assert.equal(readFileSync(fixture(file), 'utf8'), source);
  assertBehavior(observeProgram, source, target, pinned.runs);
}

for (const engine of engines) {
  for (const target of [
    'javascript',
    ...Object.keys(pinned.sources).filter((id) => !controlled.has(id)),
  ]) {
    try {
      verifyPair(pinned, target, engine);
      if (target !== 'javascript') {
        verifySource(pinned, target, engine);
      }
      console.log(`PASS ${engine.name} palindrome → ${target}`);
    } catch (error) {
      console.error(`${engine.name} → ${target}: ${error.message}`);
      process.exitCode = 1;
    }
  }
  for (const [format, bytes] of binaries) {
    try {
      const output = engine.binary(bytes, format);
      engine.assertMeaning(bytes, output, format);
      assertBehavior(observeProgram, output, 'javascript', pinned.runs);
      console.log(`PASS ${engine.name} independent palindrome ${format}`);
    } catch (error) {
      console.error(`${engine.name} ${format}: ${error.message}`);
      process.exitCode = 1;
    }
  }
  assert.throws(
    () => engine.binary(narrowing, 'jvm-class'),
    /l2i requires a proven signed 32-bit value/
  );
  console.log(`PASS ${engine.name} rejects lossy JVM narrowing`);
}
