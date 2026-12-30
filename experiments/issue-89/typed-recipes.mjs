// Recheck independently constructed fixtures. No product translation is
// used to choose a source, a class file or an expected observation.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachTyped,
  fortranFile,
  typedFile,
  typedInputs,
  typedProfiles,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  prepareChecked,
  rustEngine,
  selectTaskShard,
} from '../../scripts/check-rosetta.mjs';

const flags = new Set(process.argv.slice(2));
const profiles = [...typedProfiles, 'fortran'];
const selection = [...flags].filter((arg) => arg.startsWith('--profile='));
const profile = selection[0]?.slice('--profile='.length);
if (
  selection.length > 1 ||
  (profile !== undefined &&
    (!profiles.includes(profile) || flags.has('--classes-only')))
) {
  throw new Error('Provide one typed profile or use --classes-only');
}
const inputs = flags.has('--classes-only')
  ? []
  : profile
    ? [profile]
    : profiles;
if (flags.has('--paired') && !process.env.UT_RUST) {
  throw new Error('--paired requires the UT_RUST translator path');
}
const selected = [...flags].filter((arg) => /^\d+$/u.test(arg)).map(Number);
const shards = [...flags].filter((arg) => arg.startsWith('--shard='));
if (shards.length > 1 || (shards.length && flags.has('--add-classes'))) {
  throw new Error('Provide one --shard=INDEX/COUNT for verification only');
}
const shard = shards[0]?.slice('--shard='.length);
const lines = readFileSync(controlledFile, 'utf8').trimEnd().split('\n');
const manifest = readFileSync(typedFile, 'utf8');
const fortran = readFileSync(fortranFile, 'utf8');
const pageIds = (text) =>
  text
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line).pageid);
const typed = new Set(pageIds(manifest));
const pagesWithInput = new Set([...typed, ...pageIds(fortran)]);
const tests = new Map(
  [...pagesWithInput]
    .sort((a, b) => a - b)
    .map((pageid) => {
      const file = new URL(
        `../../examples/rosetta/${pageid}.json`,
        import.meta.url
      );
      const { revision, sources, runs } = JSON.parse(
        readFileSync(file, 'utf8')
      );
      return [pageid, { revision, sources, runs }];
    })
);
attachTyped(tests, lines, manifest, fortran);
const engine = process.env.UT_RUST
  ? rustEngine(process.env.UT_RUST)
  : javascriptEngine();
const engines = flags.has('--paired') ? [javascriptEngine(), engine] : [engine];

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
  const targets = typed.has(pageid) ? [...inputs] : ['fortran'];
  if (!profile && test.binaries?.['jvm-class']) {
    targets.push('jvm-class');
  }
  // Check the independent inputs directly. No generated source can stand in
  // for a missing input. Binary classes keep the byte-preserving CLI path.
  const readers = engines.map((reader) =>
    prepareChecked(
      reader,
      test,
      [],
      false,
      typed.has(pageid) ? inputs : targets
    )
  );
  const observe = fixtureObserver();
  let passed = 0;
  for (const id of targets) {
    let stage = 'input';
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
      for (const reader of readers) {
        stage = reader.name;
        const code = checkedTranslation(reader, source, id, 'javascript');
        assertBehavior(observe, code, 'javascript', test.runs);
      }
      passed++;
    } catch (error) {
      const detail = error.stderr?.toString().trim() || error.message;
      console.error(
        `Page ${pageid} from ${id} (${stage}): ${detail.slice(0, 400)}`
      );
      process.exitCode = 1;
    }
  }
  return passed;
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
    if (!typed.has(id) || !test || test.binaries) {
      throw new Error(`Expected a typed page without a binary fixture: ${id}`);
    }
    const bytes = compileClass(test.sources.java);
    const code = checkedTranslation(engine, bytes, 'jvm-class', 'javascript');
    assertBehavior(observeProgram, bytes, 'jvm-class', test.runs);
    assertBehavior(observeProgram, code, 'javascript', test.runs);
    const { entry } = typedInputs(
      recipes.get(id),
      test,
      bytes.toString('base64'),
      JSON.parse(entries.get(id)).wide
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
  // Keep all inputs of a page together so both readers share its observations.
  const eligible = inputs.includes('fortran') ? tests : typed;
  const pages = selectTaskShard(
    selected.length ? selected : [...eligible.keys()],
    shard
  );
  if (shard) {
    console.log(`Checking shard ${shard} with ${pages.length} typed pages`);
  }
  for (const pageid of pages) {
    if (!eligible.has(pageid)) {
      throw new Error(`Missing typed page ${pageid}`);
    }
    if (process.env.ROSETTA_VERBOSE === '1') {
      console.log('Checking typed inputs for page', pageid);
    }
    total += verify(pageid, tests.get(pageid));
  }
  const readers = engines.map((e) => e.name).join(' and ');
  const scope = shard ? ` on shard ${shard}` : '';
  console.log(`Verified ${total} inputs with ${readers}${scope}`);
}
