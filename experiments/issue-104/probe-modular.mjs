import assert from 'node:assert/strict';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { loadContracts } from '../../scripts/rosetta-contracts.mjs';
import {
  fixtureObserver,
  verifySource,
  caseProblems,
  javascriptEngine,
  rosettaTargets,
  verifyContract,
  checkDirections,
} from '../../scripts/check-rosetta.mjs';

const all = await readCatalog();
const requested = process.argv.slice(2).map(Number);
const ids = requested.length ? requested : [9114, 9892, 12690];
const selected = all.filter(({ pageid }) => ids.includes(pageid));
assert.equal(selected.length, ids.length, 'Unknown or duplicate page ID');
const fixtures = await loadContracts(all, { selected });
const engine = javascriptEngine();
function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

for (const task of selected) {
  const test = fixtures.get(task.pageid);
  const observe = fixtureObserver();
  assert.ok(observe, 'Unset UT_TRANSLATION_ONLY to check behavior');
  assert.deepEqual(caseProblems(test, task), []);
  for (const id of rosettaTargets) {
    verifySource(test, id, engine, observe);
  }
  console.log(task.pageid, rosettaTargets.length, 'independent sources passed');
  verifyContract(test, task, [engine], fail, ['javascript', 'python', 'sql'], {
    readbackTargets: rosettaTargets,
    record: (id, name, ok) => console.log(task.pageid, id, name, ok),
  });
}
console.log(checkDirections(selected, fixtures, engine, fail).summary);
