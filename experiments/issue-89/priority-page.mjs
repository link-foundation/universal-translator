// Inspect a bounded selection of controlled pages without expanding the
// entire catalog. The repository inventory remains the full coverage gate.
import { readFileSync } from 'node:fs';
import {
  attachControlled,
  controlledFile,
} from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachEditions,
  editionFile,
} from '../../examples/rosetta/priority/python-editions.mjs';
import { priorityInputs } from '../../examples/rosetta/priority/supplemental.mjs';
import {
  attachTyped,
  typedFile,
  fortranFile,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  attachJvm,
  jvmFile,
} from '../../examples/rosetta/priority/jvm-inputs.mjs';
import {
  attachWasm,
  wasmFile,
} from '../../examples/rosetta/priority/wasm-inputs.mjs';
import {
  caseProblems,
  fixtureObserver,
  javascriptEngine,
  rosettaTargets,
  verifyContract,
  verifySource,
} from '../../scripts/check-rosetta.mjs';
import { sourceFor } from '../../scripts/rosetta-contract.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';

const args = process.argv.slice(2);
const pages = new Set(args.filter((arg) => arg !== '--readback').map(Number));
if (!pages.size) {
  throw new Error('Pass controlled page IDs');
}
const tasks = new Map((await readCatalog()).map((task) => [task.pageid, task]));
function selected(file) {
  return new Map(
    readFileSync(file, 'utf8')
      .trimEnd()
      .split('\n')
      .flatMap((line) => {
        const { pageid } = JSON.parse(line);
        return pages.has(pageid) ? [[pageid, line]] : [];
      })
  );
}
const controlled = selected(controlledFile);
const editions = selected(editionFile);
const typed = selected(typedFile);
const fortran = selected(fortranFile);
const jvm = selected(jvmFile);
const wasm = selected(wasmFile);
for (const pageid of pages) {
  if (!controlled.has(pageid) || !tasks.has(pageid)) {
    throw new Error(`Missing controlled page ${pageid}`);
  }
  const fixture = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const tests = new Map([[pageid, fixture]]);
  const lines = [controlled.get(pageid)];
  attachControlled(tests, lines);
  attachEditions(tests, [editions.get(pageid)]);
  Object.assign(
    fixture.sources,
    priorityInputs(JSON.parse(lines[0]).rows, pageid)
  );
  if (typed.has(pageid) || fortran.has(pageid)) {
    attachTyped(tests, lines, typed.get(pageid), fortran.get(pageid));
  }
  if (jvm.has(pageid)) {
    attachJvm(tests, lines, jvm.get(pageid));
  }
  if (wasm.has(pageid)) {
    attachWasm(tests, lines, wasm.get(pageid));
  }
  const issues = caseProblems(fixture, tasks.get(pageid));
  if (issues.length && process.env.ROSETTA_VERBOSE) {
    const missing = rosettaTargets.filter(
      (profile) => typeof sourceFor(fixture, profile) !== 'string'
    );
    if (missing.length) {
      console.error(pageid, 'missing profiles', missing.join(', '));
    }
  }
  console.log(pageid, issues.length ? issues.join(', ') : 'populated');
  if (issues.length) {
    process.exitCode = 1;
  } else if (args.includes('--readback')) {
    const engine = javascriptEngine();
    const observe = fixtureObserver();
    const report = (error) => {
      console.error(error);
      process.exitCode = 1;
    };
    verifyContract(fixture, tasks.get(pageid), [engine], report, [], {
      observe,
      formats: [],
      readbackTargets: rosettaTargets,
    });
    for (const profile of rosettaTargets) {
      try {
        verifySource(fixture, profile, engine, observe);
      } catch (error) {
        report(`${pageid} ${profile} independent source: ${error.message}`);
      }
    }
    console.log(
      pageid,
      'checked generated and independent readbacks for',
      rosettaTargets.length,
      'profiles'
    );
  }
}
