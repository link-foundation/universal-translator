// Recheck independently constructed fixtures. No product translation is
// used to choose a source, a class file or an expected observation.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachTyped,
  typedFile,
  typedInputs,
  typedProfiles,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const flags = new Set(process.argv.slice(2));
const selected = [...flags].filter((arg) => /^\d+$/u.test(arg)).map(Number);
const lines = readFileSync(controlledFile, 'utf8').trimEnd().split('\n');
const manifest = readFileSync(typedFile, 'utf8');
const tests = new Map(
  manifest
    .trimEnd()
    .split('\n')
    .map((line) => {
      const { pageid } = JSON.parse(line);
      const file = new URL(
        `../../examples/rosetta/${pageid}.json`,
        import.meta.url
      );
      const {
        revision,
        sources: { python },
        runs,
      } = JSON.parse(readFileSync(file, 'utf8'));
      return [pageid, { revision, sources: { python }, runs }];
    })
);
attachTyped(tests, lines, manifest);
const engine = process.env.UT_RUST
  ? rustEngine(process.env.UT_RUST)
  : javascriptEngine();

function compileClass(source) {
  const cwd = mkdtempSync(join(tmpdir(), 'typed-classes-'));
  try {
    // The bytecode reader recognizes the private static method convention.
    const code = source.replaceAll(/^ {2}static /gmu, '  private static ');
    writeFileSync(join(cwd, 'Main.java'), code);
    execFileSync(
      'javac',
      [
        '-J-Xmx96m',
        '-J-XX:ActiveProcessorCount=1',
        '--release',
        '8',
        '-Xlint:-options',
        '-g:none',
        '-proc:none',
        'Main.java',
      ],
      { cwd }
    );
    return readFileSync(join(cwd, 'Main.class'));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function verify(pageid, test) {
  const targets = flags.has('--classes-only') ? [] : [...typedProfiles];
  if (test.binaries) {
    targets.push('jvm-class');
  }
  for (const id of targets) {
    try {
      const source =
        test.sources[id] ?? Buffer.from(test.binaries[id][0], 'base64');
      if (id === 'jvm-class' && flags.has('--javac')) {
        if (!compileClass(test.sources.java).equals(source)) {
          throw new Error('Different javac output');
        }
      }
      if (flags.has('--native')) {
        assertBehavior(observeProgram, source, id, test.runs);
      }
      const code = checkedTranslation(engine, source, id, 'javascript');
      assertBehavior(observeProgram, code, 'javascript', test.runs);
    } catch (error) {
      throw new Error(`Page ${pageid} from ${id}: ${error.message}`, {
        cause: error,
      });
    }
  }
  return targets.length;
}

function addClasses() {
  if (!selected.length) {
    throw new Error('Specify the reviewed page IDs to compile');
  }
  const recipes = new Map(
    lines.map((line) => {
      const recipe = JSON.parse(line);
      return [recipe.pageid, recipe];
    })
  );
  const entries = new Map(
    manifest
      .trimEnd()
      .split('\n')
      .map((line) => [JSON.parse(line).pageid, line])
  );
  for (const id of selected) {
    const test = tests.get(id);
    if (!test || test.binaries) {
      throw new Error(`Expected a typed page without a binary fixture: ${id}`);
    }
    const bytes = compileClass(test.sources.java);
    const code = checkedTranslation(engine, bytes, 'jvm-class', 'javascript');
    assertBehavior(observeProgram, bytes, 'jvm-class', test.runs);
    assertBehavior(observeProgram, code, 'javascript', test.runs);
    const { entry } = typedInputs(
      recipes.get(id),
      test,
      bytes.toString('base64')
    );
    entries.set(id, JSON.stringify(entry));
  }
  writeFileSync(typedFile, [...entries.values(), ''].join('\n'));
}

if (flags.has('--add-classes')) {
  addClasses();
  console.log('Added', selected.length, 'class files');
} else {
  let total = 0;
  for (const pageid of selected.length ? selected : tests.keys()) {
    if (!tests.has(pageid)) {
      throw new Error(`Missing typed page ${pageid}`);
    }
    total += verify(pageid, tests.get(pageid));
  }
  console.log(`Verified ${total} inputs with ${engine.name}`);
}
