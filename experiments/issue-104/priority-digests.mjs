// Refresh one reviewed four-language task without rebuilding the native suite.
// Run from the repository root after build-priority.mjs. Compiled classes
// and WebAssembly are generated separately with the existing native tools.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  controlledFile,
  expand,
} from '../../examples/rosetta/priority/controlled.mjs';
import {
  editionFile,
  editionInputs,
} from '../../examples/rosetta/priority/python-editions.mjs';
import {
  fortranFile,
  typedFile,
  typedInputs,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import {
  attachSupplement,
  supplementFile,
} from '../../examples/rosetta/priority/supplemental.mjs';

const pageid = Number(process.argv[2]);
assert(Number.isSafeInteger(pageid) && pageid > 0);
const read = (file) => readFileSync(file, 'utf8');
const test = JSON.parse(read(`examples/rosetta/${pageid}.json`));
assert.equal(test.scope, 'priority');
const python = (...args) =>
  JSON.parse(execFileSync('python3', args, { encoding: 'utf8' }));
const dir = 'experiments/issue-57-session';
const recipe = python(`${dir}/controlled-python.py`, String(pageid));
assert(!recipe.unsupported, recipe.unsupported);
recipe.sha256 = expand(recipe.rows).sha256;
const editions = python(
  '-c',
  `import json, runpy, sys
lib = runpy.run_path(sys.argv[1])
fixture = json.load(open(sys.argv[2]))
print(json.dumps(lib["editions"](fixture["sources"]["python"])))`,
  `${dir}/build-python-editions.py`,
  `examples/rosetta/${pageid}.json`
);
const entry = { pageid, revision: test.revision, ...editions };
editionInputs(test, entry);
const changes = new Map();
function add(file, row) {
  const lines = read(file).trimEnd().split('\n');
  const ids = lines.map((line) => JSON.parse(line).pageid);
  const before = ids.findIndex((id) => id > pageid);
  const existing = ids.indexOf(pageid);
  const index = existing >= 0 ? existing : before < 0 ? lines.length : before;
  if (file === typedFile && existing >= 0) {
    const { jvm, wide } = JSON.parse(lines[index]);
    row = typedInputs(recipe, test, jvm, wide).entry;
  }
  lines.splice(index, Number(existing >= 0), JSON.stringify(row));
  changes.set(file, `${lines.join('\n')}\n`);
  return lines[index + 1] && JSON.parse(lines[index + 1]).pageid;
}
const next = add(controlledFile, recipe);
add(editionFile, entry);
add(typedFile, typedInputs(recipe, test, undefined).entry);
const fortran = typedSource(recipe.rows, 'fortran');
add(fortranFile, {
  pageid,
  sha256: createHash('sha256').update(fortran).digest('hex'),
});
const digest = attachSupplement(
  new Map([[pageid, test]]),
  [JSON.stringify(recipe)],
  [],
  undefined,
  new Set([pageid])
);
const lines = read(supplementFile)
  .trimEnd()
  .split('\n')
  .filter((line) => !line.endsWith(`  ${pageid}`));
assert(next, 'Use the full generator to append to the priority section');
const index = lines.findIndex((line) => line.endsWith(`  ${next}`));
assert(index >= 0);
lines.splice(index, 0, digest.trimEnd());
changes.set(supplementFile, `${lines.join('\n')}\n`);
for (const [file, text] of changes) {
  if (process.argv.includes('--write')) {
    writeFileSync(file, text);
  } else {
    assert(read(file) === text, `Stale ${file.pathname}`);
  }
}
console.log(pageid, 'verified', changes.size, 'input manifests');
