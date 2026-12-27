// Batch the compiler, but run each program and fixture in a fresh JVM and
// working directory. Only reviewed typed recipes are candidates.
import {
  openSync,
  closeSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  typedFile,
  typedInputs,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { run } from '../../examples/programs/native-process.mjs';
import {
  prepareExecution,
  observeFiles,
} from '../../examples/programs/io-fixtures.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const records = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const entries = records(typedFile);
const recipes = new Map(records(controlledFile).map((r) => [r.pageid, r]));
const engine = javascriptEngine();
const selected = new Set(process.argv.slice(2).map(Number));
let verified = 0;

function candidate({ pageid, jvm, cpp, sha256 }) {
  const test = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const recipe = recipes.get(pageid);
  const { sources, entry } = typedInputs(recipe, test, jvm, cpp);
  if (entry.sha256 !== sha256) {
    throw new Error(`Changed fixture ${pageid}`);
  }
  const source = sources.kotlin;
  const js = checkedTranslation(engine, source, 'kotlin', 'javascript');
  assertBehavior(observeProgram, js, 'javascript', test.runs);
  return { source, entry, runs: test.runs };
}

function native(jar, pageid, fixture) {
  const directory = mkdtempSync(join(tmpdir(), 'ut-kt-run-'));
  let fd;
  try {
    const { args, input, stdinFile } = prepareExecution(directory, fixture);
    if (fixture.randomDraws) {
      throw new Error('Requires a specialized runner');
    }
    if (stdinFile) {
      fd = openSync(stdinFile, 'r');
    }
    let stderr;
    const stdout = run(
      'java',
      [
        '-Xmx64m',
        '-XX:ActiveProcessorCount=1',
        '-cp',
        jar,
        `p${pageid}.Page${pageid}Kt`,
        ...args,
      ],
      {
        cwd: directory,
        ...(fd === undefined ? { input } : { stdio: [fd, 'pipe', 'pipe'] }),
        observeStderr: (v) => {
          stderr = v;
        },
      }
    );
    return { stdout, stderr, files: observeFiles(directory, fixture) };
  } finally {
    if (fd !== undefined) {
      closeSync(fd);
    }
    rmSync(directory, { recursive: true, force: true });
  }
}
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
        native(jar, entry.pageid, fixture);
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
const cases = selected.size
  ? entries.filter((e) => selected.has(e.pageid))
  : entries;
if (selected.size && cases.length !== selected.size) {
  throw new Error('Unknown typed fixture');
}
for (let i = 0; i < cases.length; i += 50) {
  checkBatch(cases.slice(i, i + 50).map(candidate));
}
