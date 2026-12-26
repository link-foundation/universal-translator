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

function checkClass(source, reference) {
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
        '-g:none',
        '-proc:none',
        'Main.java',
      ],
      { cwd }
    );
    if (!readFileSync(join(cwd, 'Main.class')).equals(reference)) {
      throw new Error('Different javac output');
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function verify(pageid, test) {
  const targets = flags.has('--classes-only') ? [] : [...typedProfiles];
  if (!flags.has('--classes-only') && test.sources.cpp) {
    targets.push('cpp');
  }
  if (test.binaries) {
    targets.push('jvm-class');
  }
  for (const id of targets) {
    try {
      const source =
        test.sources[id] ?? Buffer.from(test.binaries[id][0], 'base64');
      if (id === 'jvm-class' && flags.has('--javac')) {
        checkClass(test.sources.java, source);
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

let total = 0;
for (const pageid of selected.length ? selected : tests.keys()) {
  if (!tests.has(pageid)) {
    throw new Error(`Missing typed page ${pageid}`);
  }
  total += verify(pageid, tests.get(pageid));
}
console.log(`Verified ${total} inputs with ${engine.name}`);
