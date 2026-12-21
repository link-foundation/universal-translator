import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assembleJvm,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('../../examples/programs/binary/jvm-text-host.j', import.meta.url),
  'utf8'
);
const runs = [
  { input: 'a\0😀\r\n', stdout: '3\n\0\n-1\n\0😀' },
  { input: '😀x\n', stdout: '2\nx\n1\nx' },
  { input: 'z', stdout: '1\n\n0\n' },
  { input: 'a😀\n', stdout: '2\n😀\n-1\n😀' },
];
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const directory = mkdtempSync(join(tmpdir(), 'jvm-text-host-'));
const assembly = join(directory, 'text-host.j');

function compile(program) {
  writeFileSync(assembly, program);
  assembleJvm(assembly, directory);
  return readFileSync(join(directory, 'TextHost.class'));
}

try {
  const independent = compile(source);
  assertBehavior(observeProgram, independent, 'jvm-class', runs);
  const numberAsText = compile(
    source.replace(
      'lload_1\n    invokestatic MachineHostIO/text_scalar_length',
      'lconst_0\n    invokestatic MachineHostIO/text_scalar_length'
    )
  );
  const textAsEnd = compile(source.replace('ldc2_w 3', 'lload_1'));
  const textAsIndex = compile(source.replace('lconst_1', 'lload_1'));
  for (const engine of engines) {
    const output = engine.binary(independent, 'jvm-class');
    engine.assertMeaning(independent, output, 'jvm-class');
    assertBehavior(observeProgram, output, 'javascript', runs);
    assert.throws(
      () => engine.binary(numberAsText, 'jvm-class'),
      /expected text[ -]handle/
    );
    assert.throws(
      () => engine.binary(textAsIndex, 'jvm-class'),
      /expected long/
    );
    assert.throws(() => engine.binary(textAsEnd, 'jvm-class'), /expected long/);
    console.log(
      `PASS ${engine.name} independent JVM text handles and type checks`
    );
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
