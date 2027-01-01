// Regenerate from the reviewed instruction producer, never from translator
// output. Use --write after checking changes to the recipe or assembler.
import { binarySelection } from './binary-selection.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, delimiter, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { typedFile } from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  jvmFile,
  jvmInput,
  typedJasmin,
} from '../../examples/rosetta/priority/jvm-inputs.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { runJvmInput } from './managed-native.mjs';

const records = (file) =>
  readFileSync(file, 'utf8').trimEnd().split('\n').map(JSON.parse);
const existing = new Set(
  records(typedFile)
    .filter((row) => row.jvm)
    .map((row) => row.pageid)
);
if (process.argv.includes('--add') && !process.argv.includes('--write')) {
  throw new Error('Use --add with --write to extend the JVM manifest');
}
const selection = binarySelection(jvmFile);
const eligible = records(controlledFile).filter(
  ({ pageid }) =>
    profiles.jvm.reviewed.includes(pageid) && !existing.has(pageid)
);
const rows = eligible.filter(({ pageid }) => selection.needsBuild(pageid));
const assembler = fileURLToPath(
  new URL('AssembleClasses.java', import.meta.url)
);
const inputs = rows.map(({ rows: body }) =>
  Buffer.from(typedJasmin(body)).toString('base64')
);
const config = ['-XX:ActiveProcessorCount=1', '-Xmx128m', '-cp'];
const output = rows.length
  ? execFileSync(
      'java',
      [
        ...config,
        process.env.JASMIN_CLASSPATH ??
          '/usr/share/java/jasmin-sable.jar:/usr/share/java/cup.jar',
        assembler,
      ],
      {
        input: `${inputs.join('\n')}\n`,
        encoding: 'utf8',
        maxBuffer: 4 * 1024 * 1024,
      }
    )
  : '';
const bytes = output ? output.trimEnd().split('\n') : [];
assert.equal(bytes.length, inputs.length);
const dir = mkdtempSync(join(tmpdir(), 'ut-classes-'));
const entries = [];
let runs = 0;
try {
  const host = process.env.UT_MACHINE_HOST_DIR
    ? resolve(process.env.UT_MACHINE_HOST_DIR)
    : dir;
  if (host === dir) {
    execFileSync('javac', [
      '-J-Xmx96m',
      '-d',
      dir,
      fileURLToPath(
        new URL('../../common-library/CommonLibrary.java', import.meta.url)
      ),
      fileURLToPath(
        new URL('../../common-library/MachineHostIO.java', import.meta.url)
      ),
      fileURLToPath(
        new URL(
          '../../examples/programs/drivers/ReplayJvmRandom.java',
          import.meta.url
        )
      ),
    ]);
  }
  const command = [...config, [dir, host].join(delimiter), 'Program'];
  for (const [index, row] of rows.entries()) {
    const test = JSON.parse(
      readFileSync(new URL(`../${row.pageid}.json`, controlledFile), 'utf8')
    );
    const entry = jvmInput(row, test, bytes[index]);
    const source = Buffer.from(entry.jvm, 'base64');
    writeFileSync(join(dir, 'Program.class'), source);
    if (process.env.ROSETTA_VERBOSE) {
      console.log(`Checking JVM page ${row.pageid}`);
    }
    assertBehavior(
      (_, _id, io) => runJvmInput(io, command),
      source,
      'jvm-class',
      test.runs
    );
    runs += test.runs.length;
    entries.push(JSON.stringify(entry));
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const manifest = selection.manifest(
  entries,
  eligible.map((row) => row.pageid)
);
if (process.argv.includes('--write')) {
  writeFileSync(jvmFile, manifest);
} else {
  assert.ok(
    manifest === readFileSync(jvmFile, 'utf8'),
    'Rebuilt JVM inputs differ from manifest'
  );
}
console.log(`Verified ${entries.length} classes across ${runs} JVM runs.`);
