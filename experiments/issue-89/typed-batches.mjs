import {
  openSync,
  closeSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { join } from 'node:path';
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

function candidate({ pageid, jvm, cpp, sha256 }, profiles) {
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
  for (const id of profiles) {
    const js = checkedTranslation(engine, sources[id], id, 'javascript');
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
  return { source: sources[profiles[0]], entry, runs: test.runs };
}

export function native(fixture, command, prefix = [], env = process.env) {
  const directory = mkdtempSync(join(tmpdir(), 'ut-native-run-'));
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
    const stdout = run(command, [...prefix, ...args], {
      env,
      cwd: directory,
      ...(fd === undefined ? { input } : { stdio: [fd, 'pipe', 'pipe'] }),
      observeStderr: (v) => {
        stderr = v;
      },
    });
    return { stdout, stderr, files: observeFiles(directory, fixture) };
  } finally {
    if (fd !== undefined) {
      closeSync(fd);
    }
    rmSync(directory, { recursive: true, force: true });
  }
}

export function checkBatches(profiles, size, checkBatch) {
  const cases = selected.size
    ? entries.filter((e) => selected.has(e.pageid))
    : entries;
  if (selected.size && cases.length !== selected.size) {
    throw new Error('Unknown typed fixture');
  }
  for (let i = 0; i < cases.length; i += size) {
    checkBatch(
      cases.slice(i, i + size).map((entry) => candidate(entry, profiles))
    );
  }
}
