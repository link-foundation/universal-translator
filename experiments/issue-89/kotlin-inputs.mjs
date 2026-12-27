// Batch the compiler, but run each program and fixture in a fresh JVM and
// working directory. Only reviewed typed recipes are candidates.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { native, checkBatches } from './typed-batches.mjs';

let verified = 0;
function checkBatch(batch) {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-kt-compile-'));
  try {
    const jar = join(cwd, 'test.jar');
    const files = batch.map(({ source, entry: { pageid } }) => {
      const file = `Page${pageid}.kt`;
      const imports = [...new Set(source.match(/\but[A-Z]\w*(?=\()/gu))].map(
        (id) => `import ${id}`
      );
      writeFileSync(
        join(cwd, file),
        [`package p${pageid}`, ...imports, source].join('\n')
      );
      return file;
    });
    run(
      'kotlinc',
      [
        '-J-Xmx256m',
        '-J-XX:ActiveProcessorCount=1',
        '-J-XX:+UseSerialGC',
        '-J-XX:MaxMetaspaceSize=160m',
        '-J-XX:ReservedCodeCacheSize=48m',
        resolve('common-library/CommonLibrary.kt'),
        ...files,
        '-include-runtime',
        '-d',
        jar,
      ],
      { cwd }
    );
    for (const { source, runs, entry } of batch) {
      const observe = (code, target, fixture) =>
        native(fixture, 'java', [
          '-Xmx64m',
          '-XX:ActiveProcessorCount=1',
          '-cp',
          jar,
          `p${entry.pageid}.Page${entry.pageid}Kt`,
        ]);
      try {
        assertBehavior(observe, source, 'kotlin', runs);
      } catch (cause) {
        throw new Error(`Kotlin page ${entry.pageid}`, { cause });
      }
      verified++;
    }
    console.log('Verified', verified);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
checkBatches(['kotlin'], 50, checkBatch);
