// Execute the recovered JavaScript for each independent text input of a page.
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { loadContracts } from '../../scripts/rosetta-contracts.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  rosettaTargets,
} from '../../scripts/check-rosetta.mjs';

const pageid = Number(process.argv[2] ?? 21766);
const tasks = await readCatalog();
const contracts = await loadContracts(tasks, { selected: [{ pageid }] });
const { source, sources, runs } = contracts.get(pageid);
const reader = javascriptEngine();
const observe = fixtureObserver();
let passed = 0;
const missing = [];
for (const id of rosettaTargets) {
  const input = id === 'javascript' ? source : sources[id];
  if (!input) {
    missing.push(id);
    continue;
  }
  try {
    const recovered = checkedTranslation(reader, input, id, 'javascript');
    assertBehavior(observe, recovered, 'javascript', runs);
    passed++;
  } catch (error) {
    process.exitCode = 1;
    console.error(id, error.message.slice(0, 350));
  }
}
console.log(
  pageid,
  passed,
  'readbacks passed on',
  runs.length,
  'runs. Missing inputs',
  missing.join(', ')
);
