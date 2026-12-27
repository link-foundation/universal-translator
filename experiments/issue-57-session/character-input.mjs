// Alternate input operations. A 4096-byte prefetch ends after the leading
// byte of the emoji. The remaining bytes have to come from the same stream.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import {
  assembleJvm,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [
  rust,
  targets = 'ada,pascal,fortran,javascript,typescript,javascript@es5,python,python@2,go,rust,ruby,c,cpp,java,java@1.4,php,php@5,perl,nasm,gas,arm64,llvm,jvm,cil,wat',
] = process.argv.slice(2);
const source = `import { readCharacter, readLine } from './common-library.mjs';
const a = readCharacter();
const b = readLine();
const c = readCharacter();
const d = readCharacter();
const e = readCharacter();
const f = readCharacter();
const g = readLine();
const h = readCharacter();
const i = readCharacter();
console.log(a);
console.log(b);
console.log(c);
console.log(d);
console.log(e);
console.log(f);
console.log(g);
console.log(h);
console.log(i);
`;
const prefixes = [4093, 4094].map((length) => 'x'.repeat(length));
const runs = [
  {
    input: 'é\r\n😀\0\r\nlast\n終',
    stdout: 'é\n\n😀\n\0\n\r\n\n\nlast\n終\n\n',
  },
  ...prefixes.map((prefix) => ({
    input: `a${prefix}\n😀e\u0301🦊next\r\n`,
    stdout: `a\n${prefix}\n😀\ne\n\u0301\n🦊\nnext\n\n\n`,
  })),
  { input: '', stdout: '\n'.repeat(9) },
];
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];
for (const engine of engines) {
  for (const target of targets.split(',')) {
    try {
      verifyPair({ source, runs }, target, engine);
      console.log('PASS', engine.name, target);
    } catch (error) {
      console.error('FAIL', engine.name, target, error.stderr || error.message);
      process.exitCode = 1;
    }
  }
}

for (const [target, format] of [
  ['wat', 'wasm'],
  ['jvm', 'jvm-class'],
]) {
  if (!targets.split(',').includes(target)) {
    continue;
  }
  for (const writer of engines) {
    const directory = mkdtempSync(join(tmpdir(), 'character-input-'));
    try {
      const file = join(
        directory,
        target === 'wat' ? 'input.wat' : 'Program.j'
      );
      writeFileSync(file, writer.translate(source, 'javascript', target));
      let bytes;
      if (target === 'wat') {
        bytes = assembleWat(file);
      } else {
        assembleJvm(file, directory);
        bytes = readFileSync(join(directory, 'Program.class'));
      }
      assertBehavior(observeProgram, bytes, format, runs);
      for (const reader of engines) {
        const result = reader.binary(bytes, format);
        reader.assertMeaning(bytes, result, format);
        assertBehavior(observeProgram, result, 'javascript', runs);
        console.log('PASS', writer.name, format, reader.name);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
}
