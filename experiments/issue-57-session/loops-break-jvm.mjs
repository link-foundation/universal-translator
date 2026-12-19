import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import {
  assembleJvm,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('../../examples/rosetta/loops-break/DrawUntilTen.j', import.meta.url),
  'utf8'
);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const directory = mkdtempSync(join(tmpdir(), 'rosetta-jvm-break-'));
try {
  const file = join(directory, 'program.j');
  const compile = (text, name = 'DrawUntilTen') => {
    writeFileSync(file, text);
    assembleJvm(file, directory);
    const output = join(directory, `${name}.class`);
    const bytes = readFileSync(output);
    rmSync(output);
    return bytes;
  };
  assert.equal(source, task.sources.jvm);
  const binary = compile(source);
  const failures = [];
  verifyContract(
    task,
    { title: 'Loops/Break' },
    engines,
    (failure) => failures.push(failure),
    ['jvm'],
    { formats: ['jvm-class'] }
  );
  assert.deepEqual(failures, [], failures.join('\n'));

  for (const { bound, values, error } of [
    { bound: 19, values: [10], error: /bound differs/u },
    { bound: 20, values: [0], error: /fixture exhaustion/u },
    { bound: 20, values: [10, 0], error: /unused random draws/u },
  ]) {
    assert.throws(
      () =>
        observeProgram(binary, 'jvm-class', { randomDraws: { bound, values } }),
      error
    );
  }
  const zeroBound = source.replaceAll('ldc2_w 20', 'lconst_0');
  const zeroBoundBinary = compile(zeroBound);
  const wrongExitBinary = compile(
    source.replace('goto finished\ndraw_again:', 'goto draw_again\ndraw_again:')
  );
  assert.throws(
    () => observeProgram(zeroBoundBinary, 'jvm-class', {}),
    /Invalid JVM random draw bound/u
  );
  for (const writer of engines) {
    const jasmin = writer.translate(task.source, 'javascript', 'jvm');
    const compiled = compile(jasmin, 'Program');
    assertBehavior(observeProgram, compiled, 'jvm-class', task.runs);
    for (const reader of engines) {
      const readBack = reader.binary(compiled, 'jvm-class');
      reader.assertMeaning(compiled, readBack, 'jvm-class');
      assertBehavior(observeProgram, readBack, 'javascript', task.runs);
      console.log(
        `PASS ${writer.name} writer and ${reader.name} JVM class reader`
      );
    }
  }
  for (const reader of engines) {
    const readBack = reader.binary(binary, 'jvm-class');
    reader.assertMeaning(binary, readBack, 'jvm-class');
    assertBehavior(observeProgram, readBack, 'javascript', task.runs);
    assert.throws(() => reader.binary(zeroBoundBinary, 'jvm-class'), /bound/u);
    assert.throws(
      () => reader.binary(wrongExitBinary, 'jvm-class'),
      /branch target has no stack map frame/u
    );
    console.log(
      `PASS ${reader.name} independent JVM binary and rejection cases`
    );
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
