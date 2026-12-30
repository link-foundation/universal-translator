// Compile independent Scala inputs in small batches. Every fixture runs
// in a separate JVM with its own streams and filesystem.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, delimiter } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { native, checkBatches } from './typed-batches.mjs';

const classpath = process.env.SCALA_CLASSPATH;
let verified = 0;
function checkBatch(batch) {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-scala-'));
  try {
    const file = join(cwd, 'Pages.scala');
    const objects = batch.map(({ entry: { pageid }, source }) =>
      source.replace('object Main {', `object Page${pageid} {`)
    );
    writeFileSync(file, objects.join('\n'));
    run(
      'java',
      [
        '-XX:ActiveProcessorCount=1',
        '-XX:+UseSerialGC',
        '-Xmx256m',
        '-XX:MaxMetaspaceSize=175m',
        '-XX:ReservedCodeCacheSize=48m',
        '-cp',
        classpath,
        'scala.tools.nsc.Main',
        '-usejavacp',
        '-d',
        cwd,
        resolve('common-library/CommonLibrary.scala'),
        file,
      ],
      { cwd }
    );
    for (const {
      entry: { pageid },
      runs,
      source,
    } of batch) {
      const observe = (code, id, fixture) =>
        native(fixture, 'java', [
          // Page 11037 uses 7,750,001 Longs (59 MiB) before JVM overhead.
          '-Xmx128m',
          '-XX:ActiveProcessorCount=1',
          '-cp',
          cwd + delimiter + classpath,
          `Page${pageid}`,
        ]);
      try {
        assertBehavior(observe, source, 'scala', runs);
      } catch (cause) {
        throw new Error(`Scala page ${pageid}`, { cause });
      }
      verified++;
    }
    console.log('Verified', verified);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
if (!classpath) {
  throw new Error(
    'Set SCALA_CLASSPATH to the Scala 2 compiler, reflect and library jars'
  );
}
checkBatches(['scala', 'scala@2.9'], 50, checkBatch);
