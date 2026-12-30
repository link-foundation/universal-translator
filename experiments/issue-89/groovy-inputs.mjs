// Compile the independent scripts together, then run one script per JVM.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, delimiter } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { native, checkBatches } from './typed-batches.mjs';

if (!process.env.GROOVY_JAR) {
  throw new Error('Set GROOVY_JAR to the Groovy runtime jar');
}
const jar = resolve(process.env.GROOVY_JAR);
const limits = [
  '-XX:ActiveProcessorCount=1',
  '-XX:+UseSerialGC',
  '-XX:MaxMetaspaceSize=128m',
  '-XX:ReservedCodeCacheSize=48m',
];
let verified = 0;
checkBatches(['groovy'], 50, (batch) => {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-groovy-'));
  try {
    const files = batch.map(({ entry: { pageid }, source }) => {
      const file = join(cwd, `Page${pageid}.groovy`);
      writeFileSync(file, source);
      return file;
    });
    run(
      'java',
      [
        ...limits,
        '-Xmx256m',
        '-cp',
        jar,
        'org.codehaus.groovy.tools.FileSystemCompiler',
        '-d',
        cwd,
        resolve('common-library/CommonLibrary.groovy'),
        ...files,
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
          ...limits,
          '-Xmx256m',
          '-cp',
          cwd + delimiter + jar,
          `Page${pageid}`,
        ]);
      try {
        assertBehavior(observe, source, 'groovy', runs);
      } catch (cause) {
        console.error(`Groovy page ${pageid}`, cause);
        process.exitCode = 1;
        continue;
      }
      verified++;
    }
    console.log('Verified', verified);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
