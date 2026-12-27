// Check independent Fortran programs against the native and translated observations.
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { run } from '../../examples/programs/native-process.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  checkedTranslation,
  assertBehavior,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  typedFile,
  fortranFile,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import { checkNativeBatch } from './typed-batches.mjs';

const records = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((s) => JSON.parse(s));
const recipes = new Map(records(controlledFile).map((r) => [r.pageid, r]));
const engine = javascriptEngine();
const args = process.argv.slice(2);
const selected = new Set(args.filter((v) => !v.startsWith('--')).map(Number));
const write = args.includes('--write');
if (write && selected.size) {
  throw new Error('Only write the complete manifest');
}
const known = new Map(
  write ? [] : records(fortranFile).map((r) => [r.pageid, r.sha256])
);
const entries = records(typedFile).filter(
  (r) => !selected.size || selected.has(r.pageid)
);
if (selected.size && entries.length !== selected.size) {
  throw new Error('Unknown typed fixture');
}
const digest = (data) => createHash('sha256').update(data).digest('hex');
const cwd = mkdtempSync(join(tmpdir(), 'ut-fortran-'));
const accepted = [];
let failed = 0;
try {
  run(
    'cc',
    [
      '-std=c11',
      '-c',
      resolve('common-library/fortran_filesystem.c'),
      '-o',
      'paths.o',
    ],
    { cwd }
  );
  run(
    'gfortran',
    [
      '-c',
      '-std=f2018',
      '-fcheck=all',
      resolve('common-library/common_library.f90'),
      resolve('common-library/fortran_filesystem.f90'),
    ],
    { cwd }
  );
  for (const entry of entries) {
    const { pageid } = entry;
    const test = JSON.parse(
      readFileSync(`examples/rosetta/${pageid}.json`, 'utf8')
    );
    try {
      const recipe = recipes.get(pageid);
      if (
        test.revision !== recipe.revision ||
        digest(test.sources.python) !== recipe.pythonSha256
      ) {
        throw new Error('Stale Python input');
      }
      const source =
        test.sources.fortran ?? typedSource(recipe.rows, 'fortran');
      const sha256 = digest(source);
      if (!write && !test.sources.fortran && known.get(pageid) !== sha256) {
        throw new Error('Unverified Fortran source');
      }
      if (args.includes('--show')) {
        console.log(source);
      }
      const js = checkedTranslation(engine, source, 'fortran', 'javascript');
      assertBehavior(observeProgram, js, 'javascript', test.runs);
      writeFileSync(join(cwd, 'main.f90'), source);
      run(
        'gfortran',
        [
          '-std=f2018',
          '-fcheck=all',
          '-ftrapv',
          'main.f90',
          'common_library.o',
          'fortran_filesystem.o',
          'paths.o',
          '-o',
          'main',
        ],
        { cwd }
      );
      checkNativeBatch(
        [{ source, entry, runs: test.runs }],
        'fortran',
        join(cwd, 'main')
      );
      if (!test.sources.fortran) {
        accepted.push(JSON.stringify({ pageid, sha256 }));
      }
    } catch (error) {
      failed++;
      console.error(
        pageid,
        (error.cause?.message ?? error.message)
          .slice(0, 460)
          .replaceAll('\n', ' ')
      );
    }
  }
  console.log('Verified', entries.length - failed, 'rejected', failed);
  if (write && !failed) {
    writeFileSync(fortranFile, `${accepted.join('\n')}\n`);
  }
  if (failed) {
    process.exitCode = 1;
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
