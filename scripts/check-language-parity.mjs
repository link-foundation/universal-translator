// Compare the merge preview with the PR base. Translating each fixture is
// covered by the JS and Rust tests. This catches weakening the fixtures too.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { referencePrograms } from '../examples/programs/native-programs.mjs';
import { createTranslator } from '../js/src/index.js';
import { essence } from '../js/src/meta/tree.js';

const affectsTranslation = /^(?:(?:js|rust)\/src\/|data\/|common-library\/)/u;
const contractFolder = 'data/conformance/';

function refusalMap({ refusals = {} } = {}) {
  const map = new Map();
  for (const [concept, profiles] of Object.entries(refusals)) {
    for (const id of profiles) {
      assert.ok(!map.has(id), `Duplicate refusal for ${id}`);
      map.set(id, concept);
    }
  }
  return map;
}

// Compare both suites together. A reference copied into the portable set
// (or the reverse) does not exercise a new program.
function addsCoverage(base, next) {
  const translator = createTranslator();
  const signature = (source, language) =>
    JSON.stringify(essence(translator.toMeta(source, language)));
  const programs = new Map(
    referencePrograms().map((program) => [
      program.file.replaceAll('\\', '/'),
      program,
    ])
  );
  function reference(file) {
    const program = programs.get(file);
    assert.ok(program, `Unknown reference program ${file}`);
    return signature(readFileSync(program.path, 'utf8'), program.language);
  }
  const seen = new Set([
    ...Object.values(base.portable).map((source) =>
      signature(source, 'javascript')
    ),
    ...Object.keys(base.reference.programs).map(reference),
  ]);
  return (
    Object.entries(next.portable).some(
      ([name, source]) =>
        !Object.hasOwn(base.portable, name) &&
        !seen.has(signature(source, 'javascript'))
    ) ||
    Object.keys(next.reference.programs).some(
      (file) =>
        !Object.hasOwn(base.reference.programs, file) &&
        !seen.has(reference(file))
    )
  );
}

export function checkParity(base, next, changed, initial = false) {
  for (const id of base.reference.profiles) {
    assert.ok(next.reference.profiles.includes(id), `Removed profile ${id}`);
  }
  const changedFiles = new Set(changed);
  for (const [file, { language }] of Object.entries(base.reference.programs)) {
    assert.ok(
      initial || !changedFiles.has(`examples/programs/${file}`),
      `Changed reference source ${file}. Keep the regression and add a separate program.`
    );
    assert.equal(
      next.reference.programs[file]?.language,
      language,
      `Changed or removed reference ${file}`
    );
  }
  let closedGap = false;
  for (const [file, entry] of Object.entries(next.reference.programs)) {
    const previous = base.reference.programs[file];
    const before = refusalMap(previous);
    const after = refusalMap(entry);
    for (const [id, concept] of after) {
      assert.equal(
        before.get(id),
        concept,
        `New or changed refusal for ${file} → ${id}: ${concept}`
      );
    }
    if (!after.size && before.size) {
      closedGap = true;
    }
  }
  for (const [name, source] of Object.entries(base.portable)) {
    assert.equal(
      next.portable[name],
      source,
      `Changed or removed portable example ${name}`
    );
  }
  if (
    !closedGap &&
    changed.some(
      (path) =>
        affectsTranslation.test(path) && !path.startsWith(contractFolder)
    )
  ) {
    assert.ok(
      addsCoverage(base, next),
      'Add a distinct portable or reference program for cross-language regression testing, or bring a reference to full coverage.'
    );
  }
}

function run(sha) {
  assert.match(sha, /^[a-f0-9]{40}$/u, 'Expected the PR base commit');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  const files = git('ls-tree', '-r', '--name-only', sha, '--', contractFolder)
    .trim()
    .split('\n');
  const load = (read) => ({
    reference: read(`${contractFolder}reference.json`),
    portable: read(`${contractFolder}portable.json`),
  });
  const next = load((path) => JSON.parse(readFileSync(path, 'utf8')));
  // The first PR introducing the contract establishes its initial refusal
  // inventory. A missing file after that is a failure, even on the base.
  const initial = !files.some(Boolean);
  const base = initial
    ? { reference: next.reference, portable: {} }
    : load((path) => JSON.parse(git('show', `${sha}:${path}`)));
  checkParity(
    base,
    next,
    git('diff', '--no-renames', '--name-only', '-z', sha, 'HEAD', '--').split(
      '\0'
    ),
    initial
  );
  console.log(
    `Reviewed ${next.reference.profiles.length} profiles and ${Object.keys(next.reference.programs).length} reference programs.`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run(process.env.BASE_SHA);
}
